import { engineFrame } from './siegeEngineArt.js';
import { previewRoomPlan } from './roomPlans.js';
import { roomCutaway, drawRoomCovers, drawDoorSign, roomWallSkin, floorJoins } from './roofArt.js';
import { drawGrid as drawShieldGrid } from './shieldGrid.js';
import { arbalestFrame, drawBolt, drawSentryRange } from './defenseArt.js';
import { drawPatient } from './infirmaryArt.js';
import { drawHills } from './hillArt.js';
import { titanPose } from './titanArt.js';
import { riverEdgeMask, bridgeEdgeMask } from './waterwayArt.js';
import { drawOutlands } from './vergeArt.js';
import { drawFieldText } from './fieldSignals.js';
import { drawArsenalGrip, drawFieldShot, drawDuelCue, drawFlightBlade, drawFormGauge, drawArmsGauge } from './armoryArt.js';
import { formReadout } from './duelRealm.js';
import { armsGauge } from './duelArms.js';
import { isTrophy, drawTrophy, drawTrophyHint } from './duelSpoils.js';
import { trophyHint } from './duelForge.js';
import { drawSiegeLandmarks, siegeDefenseSprite } from './siegeView.js';
import { drawCavernTrials } from './cavernArt.js';
import { isCavernChest } from './cavernTrials.js';
import { tramOf, tramMoving } from './mineTram.js';
import { drawRail, drawTrolley } from './tramArt.js';
import { strata, cavernFloor } from './strataArt.js';
import { drawBearing } from './fieldAtlas.js';
import { megastructurePowerRatio, visibleMegastructures } from './megastructures.js';
import { drawBelt, finishBelts, isWorkshopMachine, machineSprite, machineWorking } from './machineArt.js';
import { drydockSprite } from './portArt.js';
import { treeSprite, FieldLight, buildingPreview } from './landscapeArt.js';
import { isOldTree, cupState, undergrowth } from './forestry.js';
import { districtPaving } from './districtArt.js';
import { groundPattern } from './meadowArt.js';
import { animalPose, animalLift, recentPrints } from './wildlifeArt.js';
import { encounterStride } from './encounterArt.js';
import { trail } from './wildlife.js';
import { trailSteps } from './animalTrails.js';
// 像素风 2D 主画布渲染器 + 灵能电网连线 + 奇观胜景 + 可走入废墟 + 术法重炮特效 + 游商NPC + 顶部Boss血条 + 动态光照 + 小地图
import { TILE_SIZE, FELLABLE_TREE_TYPES, DEFAULT_CAMERA_ZOOM, BUILDINGS, SEASONS, BEAST_SPECIES, BIOMES, EQUIPMENT, CROPS, TECHS, getBuildingFootprint } from './config.js';
import { DIR_DX, DIR_DY, getAssemblerRecipe, isValidDrillVein } from './factory.js';
import { showsBossBar, scrollSight } from './entities.js';
import { drawScrollSight, drawScrollShot, drawScrollPrompt } from './duelScrolls.js';
import { drawLandmarks, drawResidentNpc } from './landmarks.js';
import { companionId, companionPose } from './companionArt.js';
import { discipleMotion } from './dutyArt.js';
import { drawTownDistricts, roomOpening } from './townDistricts.js';
import { counterDistance, townShopSign } from './townFavors.js';
import {
  renderEcologyTelegraphs,
  renderWonderSanctuaryOverlay,
} from './worldDepthAndAi.js';
import * as FormationMod from './formation.js';
import * as BlueprintsMod from './blueprints.js';
import * as WorldMod from './world.js';
import * as RealmPowersMod from './realmPowers.js';
import * as BossPatterns from './bossPatterns.js';
import * as CharAppearance from './characterAppearance.js';
import * as CoreRegistry from './coreRegistry.js';
import { warehouseCounts } from './coreOverhaul.js';
import { binAt } from './workshopFreight.js';
import { drawHand, held as raisedItem } from './workshopHands.js';
import * as CombatAnim from './combatAnim.js';
import { getToolSweepOffsets, getToolTier, resolveHarvestTarget, TOOL_REACH, UPGRADEABLE_TOOLS } from './sandboxFusion.js';
import { GpuWorldRenderer } from './gpuRenderer.js';
import {
  renderLogisticsOverlay,
  renderTacticalOrderLines,
  isLogisticsOverlayActive,
  getPowerBranchState,
} from './logisticsOverlay.js';

const POWER_GEN_IDS = new Set(['wind_gen', 'solar_bagua', 'spirit_reactor', 'wonder_taiji']);
const SPRINKLER_PULSE_MAX_R = Object.freeze({
  sprinkler_basic: TILE_SIZE * 1.15,
  sprinkler_quality: TILE_SIZE * 1.55,
  sprinkler_jade: TILE_SIZE * 2.55,
});
const ARTISAN_PROGRESS_COLORS = Object.freeze({
  artisan_keg: '#f59e0b',
  artisan_jar: '#fb7185',
  artisan_press: '#facc15',
  bee_house: '#fbbf24',
  lightning_collector: '#38bdf8',
  seed_extractor: '#4ade80',
});
const FEMALE_DISCIPLE_RE = /苏清秋|白芷柔|叶轻眉|唐小棠|程灵素|林霜|柳如烟|花映雪|江月白|云霓|沈璃|谢清欢|青瑶|墨璃|苏婉儿|颜如玉|霓裳|云渺/;
const CANVAS_EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu;

function stripCanvasEmoji(text) {
  if (text == null) return '';
  return String(text).replace(CANVAS_EMOJI_RE, '').replace(/\s{2,}/g, ' ').trim();
}

function isDiscipleVisibleOnLayer(d, activeLayer) {
  if (!d || d.hp <= 0 || d.dead) return false;
  if (d._isAllyReinforcement && activeLayer !== 'surface') return false;
  if (d.layer && d.layer !== activeLayer) return false;
  if (activeLayer === 'siege' && d.role !== 'soldier' && !d.drafted && !d.isSiegeEngine && d.unitClass !== 'siege_cannon' && d.unitClass !== 'siege_ram') return false;
  return true;
}

function posMod(n, m) {
  return ((n % m) + m) % m;
}

function snapWorldCoord(v, spr) {
  return (spr && spr.hdScale >= 2) ? (Math.round(v * 2) * 0.5) : Math.floor(v);
}

function tileHash(tx, ty) {
  let n = Math.imul(tx | 0, 374761393) + Math.imul(ty | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return (n ^ (n >>> 16)) >>> 0;
}

// 零GC 低频宏观生态斑块 2D 平滑值噪声（每 7 格一控制点，跨区块完全连续！）
function macroNoise2D(tx, ty) {
  const gx = Math.floor(tx / 7);
  const gy = Math.floor(ty / 7);
  const fx = (tx - gx * 7) / 7;
  const fy = (ty - gy * 7) / 7;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const n00 = (tileHash(gx, gy) & 1023) / 1023;
  const n10 = (tileHash(gx + 1, gy) & 1023) / 1023;
  const n01 = (tileHash(gx, gy + 1) & 1023) / 1023;
  const n11 = (tileHash(gx + 1, gy + 1) & 1023) / 1023;
  const ix0 = n00 + (n10 - n00) * sx;
  const ix1 = n01 + (n11 - n01) * sx;
  return ix0 + (ix1 - ix0) * sy;
}

function hasMountainRock(tile) {
  if (!tile) return false;
  if (typeof WorldMod.hasMountainRock === 'function') return WorldMod.hasMountainRock(tile);
  return !!(tile.rock && typeof tile.rock === 'object' && tile.rock.type);
}

const CANONICAL_PASS_NAMES = {
  north: '北关·听雪关',
  west: '西关·铸岳关',
  east: '东关·归墟关',
  south: '南关·渡云关',
};

function getRockType(tile) {
  const r = tile?.rock;
  const raw = (typeof r === 'string' ? r : r?.type) || tile?.resource?.rockType || 'granite';
  if (raw === 'slate' || raw === 'marble' || raw === 'iron_seam' || raw === 'copper_seam' || raw === 'coal_seam' || raw === 'crystal_seam') return raw;
  return 'granite';
}

const WALL_CONNECT_IDS = new Set([
  'stone_wall', 'brick_wall', 'auto_door', 'wood_wall', 'wood_door', 'fortress_gate', 'arrow_turret', 'tesla_turret',
  'spirit_pillar', 'pass_gatehouse', 'warning_bell',
]);

const FENCE_CONNECT_IDS = new Set([
  'wood_fence', 'ranch_fence', 'brick_wall', 'auto_door', 'fortress_gate', 'pass_gatehouse',
  'wood_wall', 'stone_wall', 'jade_wall', 'iron_wall', 'wood_gate', 'iron_gate',
]);

function isFenceConnectNeighbor(tile) {
  if (!tile) return false;
  if (hasMountainRock(tile) || tile.ground === 'ruin_wall') return true;
  if (tile.building && !tile.building.blueprint && FENCE_CONNECT_IDS.has(tile.building.id)) return true;
  if (tile.buildingPartOf && tile.buildingPartOf.id === 'beast_pen') return true;
  if (tile.building && !tile.building.blueprint && tile.building.id === 'beast_pen') return true;
  return false;
}

// 视口采用当前帧实际的设备像素变换，含镜头抖动和取整。未挂载画布时不剔除。
function fieldBounds(renderer) {
  const eff = renderer._frameEff;
  if (!(eff > 0 && renderer._viewW && renderer._viewH)) return null;
  const left = -renderer._frameWorldTx / eff, top = -renderer._frameWorldTy / eff;
  const scale = (renderer._dpr || 1) / eff;
  return { left, top, right: left + renderer._viewW * scale, bottom: top + renderer._viewH * scale, scale };
}

// 图纸上的字使用固定屏幕尺寸，贴近屋脊。顶边放不下时改放在基座下沿。
function previewLabel(ctx, bounds, text, center, top, bottom, color, ink, avoid=null) {
  const s = bounds?.scale || 1;
  ctx.save();
  if (s !== 1) ctx.scale(s, s);
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const width = Math.min(Math.ceil(ctx.measureText(text).width) + 16,
    bounds ? Math.max(32, (bounds.right - bounds.left) / s - 12) : Infinity);
  let x = center / s - width / 2, y = top / s - 26;
  if (bounds) {
    x = Math.max(bounds.left / s + 6, Math.min(x, bounds.right / s - width - 6));
    if (y < bounds.top / s + 6) y = bottom / s + 6;
    y = Math.max(bounds.top / s + 6, Math.min(y, bounds.bottom / s - 26));
  }
  if (avoid?.length && bounds) {
    const fits = at => at>=bounds.top/s+4 && at+22<bounds.bottom/s &&
      !avoid.some(r=>x*s<r.right && (x+width)*s>r.left && at*s<r.bottom && (at+20)*s>r.top);
    const next=[y,bottom/s+6,top/s-52,bottom/s+32].find(fits);
    if (next!=null) y=next;
  }
  x = Math.round(x);
  y = Math.round(y);
  avoid?.push({left:x*s,right:(x+width)*s,top:y*s,bottom:(y+20)*s});
  ctx.fillStyle = 'rgba(14,24,28,.94)';
  ctx.fillRect(x, y, width, 20);
  ctx.lineWidth = 1;
  ctx.strokeStyle = color;
  ctx.strokeRect(x + .5, y + .5, width - 1, 19);
  ctx.fillStyle = ink;
  ctx.fillText(text, x + width / 2, y + 10, width - 12);
  ctx.restore();
}

function resolveBuildingFootprint(bId, bObj = null) {
  if (bObj && Number.isInteger(bObj.bWidth) && bObj.bWidth > 0 && Number.isInteger(bObj.bHeight) && bObj.bHeight > 0) {
    return { w: bObj.bWidth, h: bObj.bHeight };
  }
  if (typeof getBuildingFootprint === 'function') {
    return getBuildingFootprint(bId);
  }
  const def = BUILDINGS[bId];
  return {
    w: (Number.isInteger(def?.sizeW) && def.sizeW > 0) ? def.sizeW : 1,
    h: (Number.isInteger(def?.sizeH) && def.sizeH > 0) ? def.sizeH : 1,
  };
}

// v2.9 六种山岩材质专属碎屑色板（凿山飞溅颗粒与晶脉闪芒！）
const ROCK_CHIP_PALETTES = {
  granite:      { base: '#78716c', hi: '#d6d3d1', glint: null },
  slate:        { base: '#475569', hi: '#94a3b8', glint: null },
  marble:       { base: '#cbd5e1', hi: '#ffffff', glint: '#f8fafc' },
  iron_seam:    { base: '#64748b', hi: '#e2e8f0', glint: '#ffffff' },
  copper_seam:  { base: '#c2410c', hi: '#fdba74', glint: '#fef08a' },
  coal_seam:    { base: '#1e293b', hi: '#475569', glint: '#fb923c' },
  crystal_seam: { base: '#06b6d4', hi: '#a5f3fc', glint: '#38f9d7' },
};
function isSolidWallNeighbor(tile) {
  if (!tile) return false;
  if (hasMountainRock(tile)) return true;
  if (tile.ground === 'ruin_wall') return true;
  return !!(tile.building && !tile.building.blueprint && WALL_CONNECT_IDS.has(tile.building.id));
}

function isFlatFloorBuilding(bId) {
  return bId === 'belt' || bId === 'stone_floor' || bId === 'spike_trap' || bId === 'auto_door' || bId === 'wood_door' || bId === 'spirit_arena';
}

function getTerrainKind(tile) {
  if (!tile) return 'grass';
  if (tile.tilled) return 'tilled';
  if (tile.isBridge || tile.isEnergyBridge) return 'bridge';
  if (tile.isCourtyard || tile.ground === 'courtyard' || tile.ground === 'stone_path' || tile.ground === 'path') return 'courtyard';
  if (tile.ground === 'water') return 'water';
  if (tile.ground === 'lava_moat' || tile.ground === 'poison_moat' || tile.ground === 'void_space') return 'hazard';
  if (tile.ground === 'stone_floor' || tile.ground === 'siege_stone') return 'stone_floor';
  if (tile.ground === 'cave_stone') return 'cave_stone';
  if (tile.ground === 'ruins' || tile.ground === 'ruins_plain' || tile.ground === 'ruin_floor') return 'ruins';
  if (tile.ground === 'tundra') return 'tundra';
  if (tile.ground === 'mountain') return 'mountain';
  if (tile.ground === 'cursed') return 'cursed';
  if (tile.ground === 'glassed_crater') return 'glassed_crater';
  if (tile.ground === 'reclaimed_land') return 'reclaimed_land';
  if (tile.ground === 'spirit_rift') return 'spirit_rift';
  if (tile.ground === 'rich_loam') return 'rich_loam';
  if (tile.ground === 'jungle_moss') return 'jungle_moss';
  if (tile.ground === 'swamp_mud') return 'swamp_mud';
  if (tile.ground === 'savanna') return 'savanna';
  if (tile.ground === 'desert_sand') return 'desert_sand';
  if (tile.ground === 'red_sandstone') return 'red_sandstone';
  if (tile.ground === 'taiga_floor') return 'taiga_floor';
  if (tile.ground === 'glacier_ice') return 'glacier_ice';
  if (tile.ground === 'volcanic_ash') return 'volcanic_ash';
  if (tile.ground === 'beach_sand') return 'beach_sand';
  if (tile.ground === 'grass') return 'grass';
  return 'other';
}

function getSunShadowVec(game) {
  if (game.activeLayer === 'cavern' || game.activeLayer === 'cavern_z2' || game.activeLayer === 'cavern_z3' || (game.activeLayer === 'siege' && game.worlds?.siege?.isSpaceSiege)) {
    return { dx: 2.4, dy: 2.4, alpha: 0.25 };
  }
  const h = game.timeOfDay ?? 12;
  if (h >= 6 && h <= 18.5) {
    // 统一自然斜阳投影：6:00 晨光向左偏斜 -> 正午稳健向右下微偏（保持扎实接地感）-> 18:00 暮光向右舒展拉长！
    const t = (h - 11.5) / 7.0; // 约 -0.78 .. +1.0
    return { dx: 2.4 + t * 7.8, dy: 3.0 + Math.abs(t) * 2.2, alpha: 0.30 - Math.abs(t) * 0.04 };
  }
  return { dx: 2.0, dy: 2.4, alpha: 0.19 };
}

const TERRAIN_CHUNK_TILES = 16;
const TERRAIN_CHUNK_PX = TERRAIN_CHUNK_TILES * TILE_SIZE; // 512×512px 世界逻辑地形块
const TERRAIN_CHUNK_HD = 2; // 2× 高密离屏烘焙（1024×1024px 真实 64×64/格，zoom=2.0 下 1:1 锐利！）
const TERRAIN_CHUNK_MAX = 36; // LRU 缓存上限 36 块

const GROUND_CODE = Object.assign(Object.create(null), {
  grass: 1, water: 2, courtyard: 3, stone_path: 3, path: 3,
  stone_floor: 4, cave_stone: 5, ruins: 6, ruins_plain: 7,
  ruin_floor: 8, ruin_wall: 9, mountain: 10, cursed: 11,
  tundra: 12, cavern: 13, siege_stone: 14, lava_moat: 15,
  poison_moat: 16, void_space: 17, glassed_crater: 18,
  reclaimed_land: 19, spirit_rift: 20, space_deck: 21,
  fungus_floor: 22, lava: 23, basalt: 24, magma_tile: 25,
  rich_loam: 26, jungle_moss: 27, swamp_mud: 28, savanna: 29,
  desert_sand: 30, red_sandstone: 31, taiga_floor: 32,
  glacier_ice: 33, volcanic_ash: 34, beach_sand: 35,
});

const PASS_A1_GROUNDS = new Set([
  'grass', 'mountain', 'tundra', 'rich_loam', 'jungle_moss', 'swamp_mud',
  'savanna', 'desert_sand', 'red_sandstone', 'taiga_floor', 'glacier_ice',
  'volcanic_ash', 'beach_sand',
]);

const ROCK_CODE = Object.assign(Object.create(null), {
  granite: 1, slate: 2, marble: 3,
  iron_seam: 4, copper_seam: 5, coal_seam: 6, crystal_seam: 7,
});

function packTileCoord(tx, ty) {
  return (tx + 16384) * 32768 + (ty + 16384);
}

function fetchTile(world, tx, ty, create = true) {
  if (!world) return null;
  if (!world.isInfinite && world.tiles) {
    const row = world.tiles[ty];
    return row ? (row[tx] || null) : null;
  }
  if (typeof WorldMod.getTile === 'function') {
    return WorldMod.getTile(world, tx, ty, create);
  }
  return world.tiles?.[ty]?.[tx] || null;
}

export class PixelRenderer {
  constructor(canvas, minimapCanvas, spriteBank) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.minimap = minimapCanvas;
    this.mctx = minimapCanvas ? minimapCanvas.getContext('2d') : null;
    this.sprites = spriteBank;

    // 独立离屏光照层（黑夜篝火与霓虹符灯动态挖空光晕）
    this.lightCanvas = document.createElement('canvas');
    this.lctx = this.lightCanvas.getContext('2d');

    // 预分配零 GC 夜间自发光像素队列（严格于 lightCanvas 之后、Boss 预警与 HUD 之前以 source-over 绘制）
    this._emissiveQueue = Array.from({ length: 256 }, () => ({
      spr: null, x: 0, y: 0, w: 0, h: 0, alpha: 1, rot: 0, cx: 0, cy: 0,
    }));
    this._emissiveCount = 0;
    this._frameDarkness = 0;
    this._frameEff = DEFAULT_CAMERA_ZOOM;
    this._frameWorldTx = 0;
    this._frameWorldTy = 0;
    this._frameCamX = 0;
    this._frameCamY = 0;
    this._frameShakeX = 0;
    this._frameShakeY = 0;

    // 复用离屏受击轮廓闪白缓存（零每帧内存分配，精确贴合角色/树木/矿石轮廓）
    this._flashCanvas = document.createElement('canvas');
    this._flashCanvas.width = 128;
    this._flashCanvas.height = 128;
    this._fctx = this._flashCanvas.getContext('2d');
    this._fctx.imageSmoothingEnabled = false;
    this._lastWalkAnim = 0;

    // Boss 血条缓冲残影值（击中掉血的戏剧化拖尾效果）
    this._bossTrail = new Map();

    // 天气像素雨雪粒子
    this.weatherDrops = Array.from({ length: 85 }, () => ({
      x: Math.random() * 1600,
      y: Math.random() * 900,
      spd: 140 + Math.random() * 180,
    }));

    // v2.0 深空星海背景星点（零GC预分配）
    const starCols = ['#ffffff', '#bae6fd', '#fde68a', '#c4b5fd', '#38f9d7'];
    this._spaceStars = Array.from({ length: 115 }, (_, i) => ({
      x: Math.random() * 2000,
      y: Math.random() * 1200,
      sz: i % 11 === 0 ? 3 : i % 4 === 0 ? 2 : 1,
      col: starCols[i % starCols.length],
      phase: Math.random() * Math.PI * 2,
      spd: 1.6 + Math.random() * 2.8,
      par: i % 3 === 0 ? 0.24 : 0.10,
    }));

    // v2.0 自然生态活景粒子池（夜萤火虫 / 春夏粉蝶 / 秋日飘枫，零每帧内存分配）
    this._fireflies = Array.from({ length: 28 }, () => ({
      wx: 0, wy: 0, phase: Math.random() * Math.PI * 2,
      driftSpd: 0.7 + Math.random() * 0.9, rad: 14 + Math.random() * 22,
      warm: Math.random() > 0.35, init: false,
    }));
    const bfCols = [
      ['#f9a8d4', '#fbcfe8'], ['#fde047', '#fef9c3'],
      ['#67e8f9', '#cffafe'], ['#c4b5fd', '#ede9fe'],
    ];
    this._butterflies = Array.from({ length: 16 }, (_, i) => ({
      wx: 0, wy: 0, vx: (Math.random() - 0.5) * 26, vy: (Math.random() - 0.5) * 18,
      c1: bfCols[i % bfCols.length][0], c2: bfCols[i % bfCols.length][1],
      phase: Math.random() * Math.PI * 2, turnT: Math.random() * 2, init: false,
    }));
    const leafCols = ['#dc2626', '#ea580c', '#f59e0b', '#e11d48', '#d97706'];
    this._autumnLeaves = Array.from({ length: 30 }, (_, i) => ({
      wx: 0, wy: 0, vx: -22 - Math.random() * 24, vy: 14 + Math.random() * 18,
      col: leafCols[i % leafCols.length], phase: Math.random() * Math.PI * 2, init: false,
    }));
    this._fireflyAnchors = [];
    this._lastFireflyScan = -10;

    // v2.2 雷雨天远空闪电与六大势力攻城主题氛围粒子池（零每帧分配）
    this._thunderTimer = 14 + Math.random() * 8;
    this._thunderFlash = 0;
    this._thunderBoltX = 0.35;
    this._siegeAmbient = Array.from({ length: 34 }, () => ({
      wx: 0, wy: 0, vx: 0, vy: 0,
      phase: Math.random() * Math.PI * 2,
      sz: Math.random() > 0.55 ? 3 : 2,
      init: false,
    }));
    // v2.4 引导废墟目标缓存（低开销复用）
    this._cachedTutorialRuin = null;
    this._lastRuinScan = -10;
    // v3.2 连斩狂热弹性缩放状态（零每帧分配）
    this._lastComboCount = 0;
    this._comboPopTimer = 0;
    // v3.2.3 奇观调色板柔和化缓存（WeakMap 零内存泄漏）+ 极轻量氛围空气微尘池（< 0.1ms/帧）
    this._lmHarmonizedCache = new WeakMap();
    this._airMotes = Array.from({ length: 22 }, (_, i) => ({
      nx: Math.random(),
      ny: Math.random(),
      spd: 0.75 + (i % 5) * 0.25,
      size: i % 5 === 0 ? 3 : 2,
      phase: Math.random() * Math.PI * 2,
      kind: i % 3,
    }));

    // v3.2.3 性能总攻：16×16（512×512px）离屏静态地形区块 LRU 缓存（上限 36 块 + 可复用画布池，零 GC / 零亚像素格缝！）
    this._worldIdMap = new WeakMap();
    this._nextWorldId = 1;
    this._chunkRevSeq = 1;
    this._terrainChunkCache = new Map();
    this._terrainChunkPool = [];
    this._terrainChunkWorldCounts = new Map();

    // v3.3.0 PixiJS v8 WebGL2 GPU 混合加速管线（默认开启，无 WebGL 时无缝回退至 512px Canvas2D 区块缓存）
    this.gpu = null;
    this.gpuCanvas = null;
    this.gpuEnabled = true;
    this._gpuInitPromise = null;
    this._gpuActiveThisFrame = false;
    this._gpuWasUsed = false;
    this._lastGpuBg = '';

    // v3.3.0 金丹御剑凌波青玉尾迹环形缓冲（零 GC）+ landmarks 零渐变代理存根
    this._swordFlightTrail = Array.from({ length: 10 }, () => ({ x: 0, y: 0, active: false }));
    this._swordFlightTrailIdx = 0;
    this._swordFlightTrailTimer = 0;
    this._lmPendingGlow = false;
    this._lmGradStub = {
      x: 0, y: 0, r: 0, col: '', alpha: 0,
      addColorStop(off, col) {
        if (off === 0 && typeof col === 'string') {
          this.col = col;
          const m = col.match(/rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*([\d.]+)\s*\)/);
          this.alpha = m ? Math.min(1, parseFloat(m[1]) || 0.25) : 0.28;
        }
      },
    };

    // v3.2.3 性能总攻：一次性预烘焙 128×128 / 256×256 径向柔光与暗角贴图库（运行时 0 次 createRadialGradient！）
    this._glowSprites = this._buildGlowSprites();

    // v3.2.3 小地图底图缓存 & 电网回退扫描缓存（杜绝每帧 8,464 格/4,000 格空扫！）
    this._minimapBgCanvas = null;
    this._minimapBgCtx = null;
    this._minimapCacheKey = '';
    this._minimapLastBuild = -10;
    this._powerScanCache = null;
    this._powerScanTime = -10;
    this._powerScanKey = '';

    // v2.5 GOTY HD-2D 活态天象与庆典粒子池（白鹤 / 漂浮云影 / 水下锦鲤 / 孔明灯 / 烟花，零每帧分配）
    this._clouds = Array.from({ length: 4 }, (_, i) => ({
      wx: 0, wy: 0, rx: 72 + i * 18, ry: 34 + i * 8,
      vx: 10 + i * 2.5, vy: 3.5 + i * 0.8, init: false,
    }));
    this._cranes = Array.from({ length: 2 }, (_, i) => ({
      wx: 0, wy: 0, vx: i === 0 ? 44 : 38, vy: i === 0 ? -12 : 10,
      count: i === 0 ? 4 : 3, phase: i * 2.7, cooldown: i * 9, active: false,
    }));
    this._waterKoi = Array.from({ length: 10 }, (_, i) => ({
      wx: 0, wy: 0, ang: Math.random() * Math.PI * 2,
      spd: 9 + (i % 4) * 3, turnT: 1 + Math.random() * 2,
      phase: Math.random() * Math.PI * 2, gold: i % 3 === 0, init: false,
    }));
    this._koiAnchors = [];
    this._lastKoiScan = -10;
    this._festivalLanterns = Array.from({ length: 18 }, (_, i) => ({
      x: Math.random() * 1600, y: 120 + Math.random() * 900,
      vy: 14 + (i % 5) * 4, sway: Math.random() * Math.PI * 2,
      sz: i % 3 === 0 ? 2 : 1, warm: i % 4 !== 0,
    }));
    this._fireworks = Array.from({ length: 4 }, () => ({
      active: false, x: 0, y: 0, targetY: 0, vy: 0,
      stage: 0, life: 0, maxLife: 1.1, col1: '#facc15', col2: '#fb7185', seed: 0,
    }));
    this._fireworkTimer = 1.2;

    // v2.7 动作重心物理状态、急停/转身像素扬尘池与城头剑舞月光花雨特效池（零每帧内存分配）
    this._playerKin = {
      init: false, lastX: 0, lastY: 0, vx: 0, vy: 0, prevVx: 0, prevVy: 0,
      leanAngle: 0, stretchX: 1, stretchY: 1, turnSquash: 0, stopDustCd: 0,
      prevFaceLeft: false, dashWasActive: false,
    };
    this._stepDust = Array.from({ length: 18 }, () => ({
      active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 0.28, sz: 3, col: '#d6d3d1',
    }));
    this._bondCeremonyFade = 0;
    this._bondCeremonyLastTheme = 'su_qingqiu';
    this._bondPetals = Array.from({ length: 56 }, (_, i) => ({
      x: Math.random() * 1600, y: Math.random() * 900,
      vx: -36 - (i % 7) * 8, vy: 22 + (i % 5) * 6,
      phase: Math.random() * Math.PI * 2, spin: 2.8 + (i % 4) * 1.1,
      kind: i % 3, scale: i % 4 === 0 ? 1.85 : i % 2 === 0 ? 1.45 : 1.18,
    }));
    this._bondLanterns = Array.from({ length: 24 }, (_, i) => ({
      x: ((i + 0.5) / 24) * 1400, y: 140 + (i % 8) * 90 + Math.random() * 70,
      vy: 30 + (i % 6) * 6, sway: Math.random() * Math.PI * 2,
      scale: i % 4 === 0 ? 1.55 : i % 3 === 0 ? 1.32 : 1.08,
      phase: Math.random() * Math.PI * 2, litBoost: i >= 14,
      initDone: false,
    }));
    this._bondSwordArcs = [
      { cx: 0.52, cy: 0.44, rx: 220, ry: 88, spd: 1.55, phase: 0.2, dir: 1, tilt: -0.22 },
      { cx: 0.62, cy: 0.36, rx: 175, ry: 72, spd: 2.05, phase: 2.1, dir: -1, tilt: 0.28 },
      { cx: 0.42, cy: 0.54, rx: 195, ry: 68, spd: 1.75, phase: 4.0, dir: 1, tilt: -0.14 },
      { cx: 0.68, cy: 0.52, rx: 150, ry: 60, spd: 2.35, phase: 5.2, dir: -1, tilt: 0.18 },
      { cx: 0.50, cy: 0.32, rx: 260, ry: 95, spd: 1.32, phase: 1.2, dir: 1, tilt: 0.08 },
    ];
    this._bondSparks = Array.from({ length: 32 }, (_, i) => ({
      x: Math.random() * 1600, y: Math.random() * 900,
      vy: 18 + (i % 5) * 6, phase: Math.random() * Math.PI * 2,
      gold: i % 3 !== 0,
    }));

    // v2.8 灵雨后小水洼滞留湿度状态 & 视口瓦片邻格缓存池（零GC加速！）
    this._afterRainPuddleAlpha = 0;
    this._wasRaining = false;
    this._visTileCache = [];
    this._passCacheRef = null;
    this._passCacheWorld = null;
    this._passCacheRef = null;
    this._passCacheCount = -1;
    this._passCacheResolved = false;
    this._passCacheData = { tileSet: new Set(), gateSet: new Set(), tileNumSet: new Set(), gateNumSet: new Set(), markers: [] };

    // v2.9 流域生态微景青萤池 + 太古山灵苏醒轻震波纹池 + 洞府暖光溢出缓存（零每帧分配）
    this._cavernWarmCenters = [];
    this._cavernMouthTiles = [];
    this._ecoWisps = Array.from({ length: 24 }, (_, i) => ({
      x: Math.random() * 1600,
      y: Math.random() * 900,
      phase: Math.random() * Math.PI * 2,
      spd: 12 + (i % 5) * 4,
      sz: i % 4 === 0 ? 3 : 2,
      jade: i % 3 !== 0,
    }));
    this._guardianRipples = Array.from({ length: 6 }, (_, i) => ({
      phase: i / 6,
    }));
  }

  // 解析关隘动态铭牌名称（若因《南关一夜》冠守将之名，实时显示新关名并标记金边！）
  _resolvePassDisplayName(game, world, mk) {
    const id = mk?.id || '';
    const psState = game?.passSiege?.passes?.[id] || game?.passSiege?.[id] || null;
    const namedMap = game?.passSiege?.namedPasses || game?.passSiege?.honoredNames || null;
    const wPass = world?.passes?.[id] || (Array.isArray(world?.passes) ? world.passes.find(x => x && x.id === id) : null);
    const honored = psState?.honoredName || psState?.customName || psState?.displayName
      || (namedMap && namedMap[id])
      || wPass?.honoredName || wPass?.customName || null;
    const defaultName = wPass?.name || mk?.name || CANONICAL_PASS_NAMES[id] || '天然关隘';
    const name = honored || psState?.name || defaultName;
    const commander = psState?.commanderName || psState?.commander?.name || wPass?.commanderName || null;
    const activeSiege = game?.passSiege?.activeSiege || null;
    const southActive = id === 'south' && (
      game?.passSiege?.southPassSlice?.status === 'combat' ||
      game?.passSiege?.southPassSlice?.status === 'awaiting_choice'
    );
    const siegeActive = !!(
      (activeSiege && activeSiege.passId === id && activeSiege.phase !== 'rebuild') ||
      southActive ||
      (psState && (
        psState.siegeActive || psState.underSiege ||
        (psState.stage && psState.stage !== 'idle' && psState.stage !== 'peace' && psState.stage !== 'rebuild_done')
      ))
    );
    return {
      name,
      isHonored: !!(honored || (name && defaultName && name !== defaultName && name !== CANONICAL_PASS_NAMES[id])),
      commander,
      siegeActive,
    };
  }

  // ===== v2.8.9 对齐 world.passes / World.getPass 四大规范关隘（北关·听雪关 / 西关·铸岳关 / 东关·归墟关 / 南关·渡云关）=====
  _getPassVisuals(world) {
    const passes = world?.passes || null;
    const passCount = passes
      ? (Array.isArray(passes) ? passes.length : (typeof passes === 'object' ? Object.keys(passes).length : 0))
      : 0;
    const hasGetPass = typeof WorldMod.getPass === 'function';
    if (
      this._passCacheWorld === world &&
      this._passCacheRef === passes &&
      this._passCacheCount === passCount &&
      (passCount > 0 || !hasGetPass || this._passCacheResolved)
    ) {
      return this._passCacheData;
    }
    this._passCacheWorld = world;
    this._passCacheRef = passes;
    this._passCacheCount = passCount;
    this._passCacheResolved = false;
    const tileSet = new Set();
    const gateSet = new Set();
    const tileNumSet = new Set();
    const gateNumSet = new Set();
    const markers = [];

    let list = [];
    if (passes && passCount > 0) {
      list = Array.isArray(passes) ? passes : Object.values(passes);
    } else if (world && hasGetPass) {
      for (const pid of ['north', 'west', 'east', 'south']) {
        const ps = WorldMod.getPass(world, pid);
        if (ps) list.push(ps);
      }
      if (list.length > 0) this._passCacheResolved = true;
    }

    if (list.length > 0) {
      const readPt = (pt) => {
        if (!pt) return null;
        const rawX = Array.isArray(pt) ? pt[0] : (pt.tx ?? pt.x);
        const rawY = Array.isArray(pt) ? pt[1] : (pt.ty ?? pt.y);
        const tx = Math.round(rawX);
        const ty = Math.round(rawY);
        if (!Number.isFinite(tx) || !Number.isFinite(ty)) return null;
        return { tx, ty };
      };
      const addPt = (set, numSet, pt) => {
        const p0 = readPt(pt);
        if (!p0) return null;
        set.add(`${p0.tx},${p0.ty}`);
        numSet.add(packTileCoord(p0.tx, p0.ty));
        return p0;
      };
      const stampCorridor = (cx, cy, horiz, neg, pos) => {
        for (let off = -neg; off <= pos; off++) {
          const sx = horiz ? cx : cx + off;
          const sy = horiz ? cy + off : cy;
          tileSet.add(`${sx},${sy}`);
          tileNumSet.add(packTileCoord(sx, sy));
        }
      };

      for (const ps of list) {
        if (!ps || typeof ps !== 'object') continue;
        const id = ps.id || '';
        const name = ps.name || CANONICAL_PASS_NAMES[id] || '天然关隘';
        const width = Math.max(2, Math.round(ps.minimumWidth || 4));
        const neg = Math.floor((width - 1) / 2);
        const pos = Math.ceil((width - 1) / 2);
        const pts = [];

        // 1) 若提供显式走廊地块集合直接纳入
        const explicitTiles = ps.tiles || ps.corridorTiles;
        if (Array.isArray(explicitTiles)) {
          for (const pt of explicitTiles) addPt(tileSet, tileNumSet, pt);
        }
        // 2) 按 centerline 逐段插值延展关隘古道宽度（兼容逐格序列与稀疏折线，覆盖东关等跨生态走廊！）
        if (Array.isArray(ps.centerline) && ps.centerline.length > 0) {
          const clPts = [];
          for (let i = 0; i < ps.centerline.length; i++) {
            const p0 = readPt(ps.centerline[i]);
            if (p0) clPts.push(p0);
          }
          if (clPts.length === 1) {
            const c = clPts[0];
            pts.push(c);
            const horiz = id === 'east' || id === 'west';
            stampCorridor(c.tx, c.ty, horiz, neg, pos);
          } else {
            for (let i = 0; i < clPts.length - 1; i++) {
              const a = clPts[i];
              const b = clPts[i + 1];
              const steps = Math.max(1, Math.ceil(Math.hypot(b.tx - a.tx, b.ty - a.ty)));
              const horiz = Math.abs(b.tx - a.tx) >= Math.abs(b.ty - a.ty);
              for (let s = 0; s <= steps; s++) {
                if (i > 0 && s === 0) continue;
                const cx = Math.round(a.tx + (b.tx - a.tx) * (s / steps));
                const cy = Math.round(a.ty + (b.ty - a.ty) * (s / steps));
                pts.push({ tx: cx, ty: cy });
                stampCorridor(cx, cy, horiz, neg, pos);
              }
            }
          }
        } else if (ps.innerAnchor && ps.outerAnchor) {
          // 兜底：若仅提供内外锚点则平滑插值连线
          const a = addPt(tileSet, tileNumSet, ps.innerAnchor);
          const b = addPt(tileSet, tileNumSet, ps.outerAnchor);
          if (a && b) {
            const steps = Math.max(1, Math.ceil(Math.hypot(b.tx - a.tx, b.ty - a.ty)));
            const horiz = Math.abs(b.tx - a.tx) >= Math.abs(b.ty - a.ty);
            for (let s = 0; s <= steps; s++) {
              const cx = Math.round(a.tx + (b.tx - a.tx) * (s / steps));
              const cy = Math.round(a.ty + (b.ty - a.ty) * (s / steps));
              pts.push({ tx: cx, ty: cy });
              stampCorridor(cx, cy, horiz, neg, pos);
            }
          }
        }

        // 3) 关口设防卡口位 (gateSockets) 与关隘铭牌坐标
        const gPts = [];
        if (Array.isArray(ps.gateSockets)) {
          for (const gs of ps.gateSockets) {
            const gp = addPt(gateSet, gateNumSet, gs);
            if (gp) {
              tileSet.add(`${gp.tx},${gp.ty}`);
              tileNumSet.add(packTileCoord(gp.tx, gp.ty));
              gPts.push(gp);
            }
          }
        }
        let mTx = null, mTy = null;
        if (gPts.length > 0) {
          mTx = Math.round(gPts.reduce((s, q) => s + q.tx, 0) / gPts.length);
          mTy = Math.round(gPts.reduce((s, q) => s + q.ty, 0) / gPts.length);
        } else if (pts.length > 0) {
          const mid = pts[Math.floor(pts.length / 2)];
          mTx = mid.tx; mTy = mid.ty;
        }
        if (mTx !== null && mTy !== null) {
          markers.push({ id, name, tx: mTx, ty: mTy });
        }
      }
    }

    this._passCacheData = { tileSet, gateSet, tileNumSet, gateNumSet, markers };
    return this._passCacheData;
  }

  // ===== v3.2.3 启动一次性预烘焙 128×128 / 256×256 柔光径向贴图库（彻底消除运行时全部 createRadialGradient！） =====
  _buildGlowSprites() {
    if (typeof document === 'undefined') return {};
    const mkRadial = (size, stops, innerFrac = 0.05, clipCircle = true) => {
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const g = c.getContext('2d');
      const half = size * 0.5;
      const grad = g.createRadialGradient(half, half, half * innerFrac, half, half, half);
      for (const [off, col] of stops) grad.addColorStop(off, col);
      g.fillStyle = grad;
      if (clipCircle) {
        g.beginPath();
        g.arc(half, half, half - 0.5, 0, Math.PI * 2);
        g.fill();
      } else {
        g.fillRect(0, 0, size, size);
      }
      return c;
    };
    const mkVignette = (size, stops) => {
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const g = c.getContext('2d');
      const half = size * 0.5;
      const grad = g.createRadialGradient(half, half, size * 0.28, half, half, half * 1.15);
      for (const [off, col] of stops) grad.addColorStop(off, col);
      g.fillStyle = grad;
      g.fillRect(0, 0, size, size);
      return c;
    };
    return {
      // 1) 暖火金（篝火/灵灯/大殿/祭碑/长明灯/洞口暖光）
      warmGold: mkRadial(128, [[0, 'rgba(255,214,132,1)'], [0.48, 'rgba(242,174,84,0.42)'], [1, 'rgba(232,158,72,0)']]),
      // 2) 炽火橘（超频共鸣炉/熔岩护城河）
      warmOrange: mkRadial(128, [[0, 'rgba(255,172,72,1)'], [0.5, 'rgba(234,88,12,0.42)'], [1, 'rgba(234,88,12,0)']]),
      // 3) 灵青玉（灵泉/电网/冰晶/青玉灯）
      jadeCyan: mkRadial(128, [[0, 'rgba(92,238,214,1)'], [0.48, 'rgba(56,189,248,0.40)'], [1, 'rgba(56,189,248,0)']]),
      // 4) 暗红预警（受击/血月/红圈柔光）
      crimsonWarn: mkRadial(128, [[0, 'rgba(220,38,38,1)'], [0.52, 'rgba(185,28,28,0.44)'], [1, 'rgba(185,28,28,0)']]),
      // 5) 圣白月华（满月/圣洁微光）
      holyWhite: mkRadial(128, [[0, 'rgba(242,248,255,1)'], [0.45, 'rgba(206,228,248,0.40)'], [1, 'rgba(206,228,248,0)']]),
      // 6) 紫微星辉（星云/秘境/紫微威压）
      sovereignPurple: mkRadial(128, [[0, 'rgba(176,102,248,1)'], [0.5, 'rgba(124,58,237,0.40)'], [1, 'rgba(124,58,237,0)']]),
      // 7) 黑夜挖空光照软圆遮罩 (destination-out)
      cutoutMask: mkRadial(128, [[0, 'rgba(0,0,0,1)'], [1, 'rgba(0,0,0,0)']], 0.15),
      // 8) 草甸宏观柔阳光斑 / 林荫冷翠暗斑（烘焙进 512px 区块，零方块台阶！）
      sunPatch: mkRadial(128, [[0, 'rgba(235,222,174,1)'], [0.55, 'rgba(230,218,168,0.42)'], [1, 'rgba(230,218,168,0)']]),
      shadePatch: mkRadial(128, [[0, 'rgba(15,42,42,1)'], [0.55, 'rgba(15,42,42,0.44)'], [1, 'rgba(15,42,42,0)']]),
      // 9) 战斗预警外凝内透柔光贴图（ring/circle/cone 裁剪复用，0 createRadialGradient！）
      warnAmberRim: mkRadial(128, [[0, 'rgba(180,83,9,0.28)'], [0.68, 'rgba(217,119,6,0.58)'], [1, 'rgba(245,158,11,1)']], 0.04),
      warnCrimsonRim: mkRadial(128, [[0, 'rgba(185,28,28,0.24)'], [0.68, 'rgba(205,30,45,0.58)'], [1, 'rgba(225,29,72,1)']], 0.04),
      warnIceRim: mkRadial(128, [[0, 'rgba(80,160,185,0.24)'], [0.68, 'rgba(96,178,198,0.56)'], [1, 'rgba(145,212,226,1)']], 0.04),
      warnWaveGlow: mkRadial(128, [[0, 'rgba(255,228,185,0.08)'], [0.76, 'rgba(251,191,36,0.52)'], [1, 'rgba(254,240,138,1)']], 0.06),
      warnWaveCrimson: mkRadial(128, [[0, 'rgba(220,38,38,0.08)'], [0.76, 'rgba(220,38,38,0.55)'], [1, 'rgba(255,222,208,1)']], 0.06),
      // 10) 护山大阵 / 星穹塔柔和外聚穹顶贴图
      domeJade: mkRadial(128, [[0, 'rgba(56,249,215,0.06)'], [0.76, 'rgba(56,249,215,0.22)'], [0.95, 'rgba(56,249,215,0.68)'], [1, 'rgba(56,249,215,1)']], 0.15),
      domeGold: mkRadial(128, [[0, 'rgba(250,204,21,0.06)'], [0.76, 'rgba(250,204,21,0.22)'], [0.95, 'rgba(250,204,21,0.68)'], [1, 'rgba(250,204,21,1)']], 0.15),
      domeCrimson: mkRadial(128, [[0, 'rgba(244,63,94,0.06)'], [0.76, 'rgba(244,63,94,0.22)'], [0.95, 'rgba(244,63,94,0.68)'], [1, 'rgba(244,63,94,1)']], 0.15),
      domeCyan: mkRadial(128, [[0, 'rgba(56,189,248,0)'], [0.78, 'rgba(56,189,248,0.28)'], [0.95, 'rgba(56,249,215,0.92)'], [1, 'rgba(56,249,215,0)']], 0.55),
      // 11) 屏幕全幅暗角与深空背景（256×256，全屏绘制 0 createRadialGradient！）
      vignetteInk: mkVignette(256, [[0, 'rgba(10,18,22,0)'], [0.64, 'rgba(10,18,22,0.09)'], [1, 'rgba(8,14,18,0.34)']]),
      vignetteRed: mkVignette(256, [[0, 'rgba(180,20,30,0)'], [0.65, 'rgba(165,18,28,0.38)'], [1, 'rgba(195,22,32,0.92)']]),
      vignetteJade: mkVignette(256, [[0, 'rgba(6,78,59,0)'], [0.72, 'rgba(6,78,59,0.16)'], [1, 'rgba(2,44,34,0.44)']]),
      vignetteRift: mkVignette(256, [[0, 'rgba(30,12,68,0)'], [0.74, 'rgba(76,29,149,0.24)'], [1, 'rgba(15,23,42,0.62)']]),
      spaceBg: mkRadial(256, [[0, '#130b2c'], [0.55, '#09061b'], [1, '#04040c']], 0.08, false),
    };
  }

  _drawGlowTex(ctx, key, cx, cy, radius, alpha = 1, worldSpace = true) {
    if (!Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(radius) || radius <= 0 || alpha <= 0.004) return;
    if (worldSpace && this._gpuActiveThisFrame && this.gpu) {
      const tintHex = key === 'jadeCyan' ? 0x62f2dc
        : key === 'warmOrange' ? 0xff9a3c
        : key === 'crimsonWarn' ? 0xe12d48
        : key === 'sovereignPurple' ? 0xb46ef8
        : key === 'holyWhite' ? 0xf2f8ff
        : 0xffd280;
      this.gpu.pushGlow(cx, cy, radius, tintHex, Math.min(0.85, alpha));
      return;
    }
    const spr = this._glowSprites?.[key];
    if (!spr) return;
    const prevA = ctx.globalAlpha;
    const prevS = ctx.imageSmoothingEnabled;
    ctx.globalAlpha = prevA * Math.min(1, alpha);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(spr, cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.globalAlpha = prevA;
    ctx.imageSmoothingEnabled = prevS;
  }

  // ===== v3.3.0 PixiJS v8 WebGL2 GPU 混合加速管线初始化与热开关（无 WebGL 自动静默降级至 512px Canvas2D！） =====
  async initGpu(gpuCanvas = null) {
    const target = gpuCanvas || (typeof document !== 'undefined' ? document.getElementById('gpuCanvas') : null);
    if (!target) return false;
    if (this.gpu && this.gpu.isActive() && this.gpuCanvas === target) return true;
    if (this._gpuInitPromise) return this._gpuInitPromise;
    this._gpuInitPromise = (async () => {
      try {
        const gpu = this.gpu || new GpuWorldRenderer({ maxChunks: 48, chunkPixelSize: TERRAIN_CHUNK_PX });
        const ok = await gpu.init(target, {
          width: this.canvas?.width || (typeof window !== 'undefined' ? window.innerWidth : 1280),
          height: this.canvas?.height || (typeof window !== 'undefined' ? window.innerHeight : 720),
          resolution: 1,
        });
        if (ok) {
          this.gpu = gpu;
          this.gpuCanvas = target;
          this.gpu.resize(this.canvas?.width || 1280, this.canvas?.height || 720);
          return true;
        }
        return false;
      } catch (_e) {
        return false;
      } finally {
        this._gpuInitPromise = null;
      }
    })();
    return this._gpuInitPromise;
  }

  setGpuEnabled(enabled) {
    this.gpuEnabled = Boolean(enabled);
    if (!this.gpuEnabled && this.gpu?.isActive()) {
      this.gpu.clear();
      this._gpuWasUsed = false;
    }
    return this.isGpuActive();
  }

  isGpuActive() {
    return Boolean(this.gpuEnabled && this.gpu && this.gpu.isActive());
  }

  getGpuStats() {
    if (this.gpu && this.gpu.isActive()) {
      const s = this.gpu.getStats();
      return { ...s, gpuEnabled: this.gpuEnabled, active: this.gpuEnabled && s.active };
    }
    return { active: false, gpuEnabled: this.gpuEnabled, backend: 'canvas2d', chunksCached: this._terrainChunkCache.size };
  }

  _pickLightGlowInfo(cStr) {
    // 零正则热路径分类：根据灯源色字符串直接匹配预烘焙贴图键与默认基础透明度
    if (!cStr) return { key: 'warmGold', baseA: 0.18 };
    const s = String(cStr);
    if (s.includes('56,249') || s.includes('56, 249') || s.includes('56,189') || s.includes('34,211') || s.includes('145,235')) {
      return { key: 'jadeCyan', baseA: 0.22 };
    }
    if (s.includes('249,115') || s.includes('234,88') || s.includes('255,148')) {
      return { key: 'warmOrange', baseA: 0.24 };
    }
    if (s.includes('192,132') || s.includes('168,85') || s.includes('132,204')) {
      return { key: 'sovereignPurple', baseA: 0.20 };
    }
    if (s.includes('239,68') || s.includes('220,38') || s.includes('244,63')) {
      return { key: 'crimsonWarn', baseA: 0.20 };
    }
    return { key: 'warmGold', baseA: 0.20 };
  }

  // ===== v3.2.3 16×16（512×512px）离屏静态地形区块烘焙与 LRU 缓存引擎 =====
  _getWorldId(world) {
    let wid = this._worldIdMap.get(world);
    if (!wid) {
      wid = this._nextWorldId++;
      this._worldIdMap.set(world, wid);
    }
    return wid;
  }

  _getWorldTileDirect(world, tx, ty, isInf, create = false) {
    if (!isInf) {
      const row = world.tiles?.[ty];
      return row ? (row[tx] || null) : null;
    }
    const cx = Math.floor(tx / TERRAIN_CHUNK_TILES);
    const cy = Math.floor(ty / TERRAIN_CHUNK_TILES);
    const ch = world.chunks?.get(`${cx},${cy}`);
    if (ch && ch.tiles) {
      const lx = tx - cx * TERRAIN_CHUNK_TILES;
      const ly = ty - cy * TERRAIN_CHUNK_TILES;
      return ch.tiles[(ly << 4) + lx] || null;
    }
    return fetchTile(world, tx, ty, create);
  }

  _computeChunkSig(world, cx, cy, isInf, lowFx, isSnowingNow, passCount) {
    const baseTx = cx * TERRAIN_CHUNK_TILES;
    const baseTy = cy * TERRAIN_CHUNK_TILES;
    let sig = (lowFx ? 1 : 0) | (isSnowingNow ? 2 : 0) | ((passCount & 1023) << 2);
    const centerChunk = isInf ? (world.chunks?.get(`${cx},${cy}`) || null) : null;
    const centerTiles = centerChunk?.tiles || null;

    for (let ly = -1; ly <= TERRAIN_CHUNK_TILES; ly++) {
      const ty = baseTy + ly;
      const inY = ly >= 0 && ly < TERRAIN_CHUNK_TILES;
      const finRow = (!isInf && world.tiles) ? world.tiles[ty] : null;
      const cRowOff = ly << 4;
      for (let lx = -1; lx <= TERRAIN_CHUNK_TILES; lx++) {
        const tx = baseTx + lx;
        let t;
        if (centerTiles && inY && lx >= 0 && lx < TERRAIN_CHUNK_TILES) {
          t = centerTiles[cRowOff + lx];
        } else if (!isInf) {
          t = finRow ? finRow[tx] : null;
        } else {
          t = this._getWorldTileDirect(world, tx, ty, true, false);
        }
        let code = 0;
        if (t) {
          // 保留 6 bit (0..63) 给全部 35+ 种地表编码，所有状态位从 bit 6 (64) 起严格不重叠
          code = GROUND_CODE[t.ground] || 0;
          if (t.tilled) code |= 64;
          if (t.watered) code |= 128;
          if (t.isCourtyard) code |= 256;
          if (t.isBridge) code |= 512;
          if (t.isEnergyBridge) code |= 1024;
          if (t.overheadMountain) code |= 2048;
          if (t.isMountainPass) code |= 4096;
          if (t.ruinBuilding) code |= 8192;
          const b = t.building;
          if (b && !b.blueprint && WALL_CONNECT_IDS.has(b.id)) code |= 16384;
          if (hasMountainRock(t)) {
            code |= 32768 | ((ROCK_CODE[getRockType(t)] || 1) << 16);
          }
          if (t.engraving || t.engraved) code |= 524288;
        }
        sig = (Math.imul(sig, 31) + code) | 0;
      }
    }
    return sig;
  }

  _acquireTerrainChunkEntry(wid, key, cx, cy) {
    let canvas;
    let cctx;
    if (this._terrainChunkCache.size >= TERRAIN_CHUNK_MAX) {
      const oldestKey = this._terrainChunkCache.keys().next().value;
      const oldest = this._terrainChunkCache.get(oldestKey);
      this._terrainChunkCache.delete(oldestKey);
      if (oldest) {
        const prevCnt = this._terrainChunkWorldCounts.get(oldest.wid) || 1;
        if (prevCnt <= 1) this._terrainChunkWorldCounts.delete(oldest.wid);
        else this._terrainChunkWorldCounts.set(oldest.wid, prevCnt - 1);
        canvas = oldest.canvas;
        cctx = oldest.cctx;
      }
    }
    if (!canvas) {
      canvas = this._terrainChunkPool.pop() || document.createElement('canvas');
      canvas.width = TERRAIN_CHUNK_PX * TERRAIN_CHUNK_HD;
      canvas.height = TERRAIN_CHUNK_PX * TERRAIN_CHUNK_HD;
      cctx = canvas.getContext('2d');
    }
    const entry = {
      wid, key, cx, cy, canvas, cctx,
      sig: 0,
      rev: 0,
      hasTransparentLiquid: false,
      animTiles: [],
      specialTiles: [],
      puddleTiles: [],
      ruinBuildings: [],
      cavernMouths: [],
    };
    this._terrainChunkCache.set(key, entry);
    this._terrainChunkWorldCounts.set(wid, (this._terrainChunkWorldCounts.get(wid) || 0) + 1);
    return entry;
  }

  _bakeTerrainChunk(entry, world, cx, cy, isInf, lowFx, isSnowingNow, passTileNums, passGateNums, edges, aoSprites, sig) {
    const cctx = entry.cctx;
    cctx.setTransform(TERRAIN_CHUNK_HD, 0, 0, TERRAIN_CHUNK_HD, 0, 0);
    cctx.clearRect(0, 0, TERRAIN_CHUNK_PX, TERRAIN_CHUNK_PX);
    cctx.imageSmoothingEnabled = false;

    entry.sig = sig;
    entry.rev = ++this._chunkRevSeq;
    entry.hasTransparentLiquid = false;
    entry.animTiles.length = 0;
    entry.specialTiles.length = 0;
    entry.puddleTiles.length = 0;
    entry.ruinBuildings.length = 0;
    entry.cavernMouths.length = 0;

    const baseTx = cx * TERRAIN_CHUNK_TILES;
    const baseTy = cy * TERRAIN_CHUNK_TILES;

    // 一次性拉取本区块 18×18 局部格表（保证 chunk 已生成且零重复查表）
    const grid = this._chunkBakeGrid || (this._chunkBakeGrid = new Array(18 * 18));
    if (isInf && typeof WorldMod.ensureChunk === 'function') {
      WorldMod.ensureChunk(world, cx, cy);
    }
    for (let gy = 0; gy < 18; gy++) {
      const ty = baseTy + gy - 1;
      const inY = gy >= 1 && gy <= 16;
      const rowOff = gy * 18;
      for (let gx = 0; gx < 18; gx++) {
        const tx = baseTx + gx - 1;
        const inCore = inY && gx >= 1 && gx <= 16;
        grid[rowOff + gx] = this._getWorldTileDirect(world, tx, ty, isInf, inCore);
      }
    }

    // Pass A1: 绘草地/山地/雪原基底层，随后 Pass B 叠柔和宏观光斑（零 32×32 方块台阶！），再 Pass A2 绘青石/耕地/桥/建筑地面
    for (let ly = 0; ly < TERRAIN_CHUNK_TILES; ly++) {
      const ty = baseTy + ly;
      const py = ly * TILE_SIZE;
      const rowOff = (ly + 1) * 18;
      for (let lx = 0; lx < TERRAIN_CHUNK_TILES; lx++) {
        const tx = baseTx + lx;
        const px = lx * TILE_SIZE;
        const tile = grid[rowOff + lx + 1];
        if (!tile) continue;
        if (tile.ruinBuilding) entry.ruinBuildings.push({ tx, ty, rb: tile.ruinBuilding });
        if (tile.tilled || tile.isBridge || tile.isEnergyBridge || tile.isCourtyard) continue;
        const g = tile.ground;
        if (!PASS_A1_GROUNDS.has(g)) continue;
        const tHash = tileHash(tx, ty);
        const gSpr = g === 'grass'
          ? (this.sprites.tiles[`grass_${groundPattern(tx, ty, tileHash, tHash)}`] || this.sprites.tiles.grass_0)
          : (this.sprites.tiles[`${g}_${tHash % 6}`] || this.sprites.tiles[g] || this.sprites.tiles.grass_0);
        if (gSpr) cctx.drawImage(gSpr, px, py, TILE_SIZE, TILE_SIZE);
      }
    }

    // Pass B: 柔和无接缝宏观生态光影（以 64px 间距轻叠预烘焙羽化柔光贴图，覆盖全部 13 种自然地表，彻底消灭 32×32 方块台阶！）
    if (!lowFx && this._glowSprites?.sunPatch && this._glowSprites?.shadePatch) {
      cctx.save();
      cctx.imageSmoothingEnabled = true;
      for (let ly = 0; ly < TERRAIN_CHUNK_TILES; ly += 2) {
        const ty = baseTy + ly;
        const rowOff = (ly + 1) * 18;
        for (let lx = 0; lx < TERRAIN_CHUNK_TILES; lx += 2) {
          const tile = grid[rowOff + lx + 1];
          if (!tile || tile.tilled || tile.isCourtyard || tile.isBridge || tile.isEnergyBridge || hasMountainRock(tile)) continue;
          const g = tile.ground;
          if (!PASS_A1_GROUNDS.has(g)) continue;
          const tx = baseTx + lx;
          const mn = macroNoise2D(tx, ty);
          const mnWide = macroNoise2D(Math.floor(tx * 0.55) + 19, Math.floor(ty * 0.55) - 11);
          const shade = mn * 0.62 + mnWide * 0.38;
          const cxP = (lx + 1) * TILE_SIZE;
          const cyP = (ly + 1) * TILE_SIZE;
          if (g === 'grass' || g === 'rich_loam' || g === 'jungle_moss' || g === 'swamp_mud' || g === 'taiga_floor') {
            if (shade > 0.56) {
              cctx.globalAlpha = Math.min(0.17, (shade - 0.56) * 0.40);
              cctx.drawImage(this._glowSprites.sunPatch, cxP - 76, cyP - 76, 152, 152);
            } else if (shade < 0.44) {
              cctx.globalAlpha = Math.min(0.19, (0.44 - shade) * 0.44);
              cctx.drawImage(this._glowSprites.shadePatch, cxP - 76, cyP - 76, 152, 152);
            }
          } else if (g === 'mountain' || g === 'savanna' || g === 'desert_sand' || g === 'red_sandstone' || g === 'beach_sand') {
            if (shade > 0.55) {
              cctx.globalAlpha = Math.min(0.14, (shade - 0.55) * 0.30);
              cctx.drawImage(this._glowSprites.sunPatch, cxP - 68, cyP - 68, 136, 136);
            } else if (shade < 0.43) {
              cctx.globalAlpha = Math.min(0.13, (0.43 - shade) * 0.30);
              cctx.drawImage(this._glowSprites.shadePatch, cxP - 68, cyP - 68, 136, 136);
            }
          } else if ((g === 'tundra' || g === 'glacier_ice' || g === 'volcanic_ash') && shade < 0.45) {
            cctx.globalAlpha = Math.min(0.14, (0.45 - shade) * 0.32);
            cctx.drawImage(this._glowSprites.shadePatch, cxP - 68, cyP - 68, 136, 136);
          }
        }
      }
      cctx.restore();
      cctx.imageSmoothingEnabled = false;
    }

    // Pass A2 + Pass C: 其余静态地表 + 四邻生态融合边 + 水岸斜坡 + 崖影 AO + 2.5D 静态山岩 + 动态索引收集
    for (let ly = 0; ly < TERRAIN_CHUNK_TILES; ly++) {
      const ty = baseTy + ly;
      const py = ly * TILE_SIZE;
      const rowOff = (ly + 1) * 18;
      for (let lx = 0; lx < TERRAIN_CHUNK_TILES; lx++) {
        const tx = baseTx + lx;
        const px = lx * TILE_SIZE;
        const gx = lx + 1;
        const tile = grid[rowOff + gx];
        if (!tile) continue;

        const tHash = tileHash(tx, ty);
        const v6 = tHash % 6;
        const selfKind = getTerrainKind(tile);
        const selfRock = hasMountainRock(tile);
        const nTile = grid[rowOff - 18 + gx];
        const eTile = grid[rowOff + gx + 1];
        const sTile = grid[rowOff + 18 + gx];
        const wTile = grid[rowOff + gx - 1];

        const isLiquidAnim = !tile.tilled && !tile.isBridge && !tile.isEnergyBridge && !tile.isCourtyard && (
          tile.ground === 'water' || tile.ground === 'lava_moat' || tile.ground === 'poison_moat' || tile.ground === 'void_space'
        );

        if (isLiquidAnim) {
          entry.hasTransparentLiquid = true;
          const shore = tile.ground === 'water' ? riverEdgeMask(grid,rowOff+gx) : -1;
          const waves = shore >= 0 ? this.sprites.riverTiles?.[shore*3+(shore<16?tHash%3:0)] : null;
          entry.animTiles.push({ tx, ty, ground: tile.ground, waves });
        } else {
          // 非 grass/mountain/tundra 静态地面（grass/mountain/tundra 已于 Pass A1 绘完）
          let gSpr = null;
          if (tile.tilled) {
            const tKey = tile.watered ? `tilled_wet_${v6}` : `tilled_dry_${v6}`;
            gSpr = this.sprites.tiles[tKey] || (tile.watered ? this.sprites.tiles.tilled_wet : this.sprites.tiles.tilled_dry);
          } else if (tile.isEnergyBridge || (world.isSpaceSiege && tile.isBridge)) {
            gSpr = this.sprites.tiles.energy_bridge || this.sprites.tiles.bridge;
            entry.specialTiles.push({ tx, ty, kind: 'energy_bridge' });
          } else if (tile.isBridge) {
            const edgeMask = bridgeEdgeMask(nTile,eTile,sTile,wTile);
            gSpr = this.sprites.tiles['planks_'+edgeMask+'v'+tHash%3] || this.sprites.tiles.bridge || this.sprites.tiles.siege_stone;
          } else if (world.layerType === 'cavern' && (tile.ground === 'cavern' || tile.ground === 'siege_stone')) {
            gSpr = cavernFloor(this.sprites.tiles,tHash,tile.ground,nTile,eTile,sTile,wTile) || this.sprites.tiles[tile.ground];
          } else if (world.siegeTheme && (tile.ground === 'stone_floor' || tile.ground === 'siege_stone' || tile.ground === 'space_deck' || tile.ground === 'meadow')) {
            const key = districtPaving(world.siegeTheme, tx, ty, tile.ground, tHash);
            gSpr = this.sprites.tiles[key] || this.sprites.tiles[tile.ground] || this.sprites.tiles.stone_floor;
          } else if (tile.isCourtyard || tile.ground === 'courtyard' || tile.ground === 'stone_path' || tile.ground === 'path') {
            gSpr = this.sprites.tiles[`courtyard_${groundPattern(tx, ty, tileHash, tHash, true)}`] || this.sprites.tiles.courtyard;
          } else if (tile.ground === 'ruin_wall') {
            const rwMask = (nTile?.ground === 'ruin_wall' ? 1 : 0)
              | (eTile?.ground === 'ruin_wall' ? 2 : 0)
              | (sTile?.ground === 'ruin_wall' ? 4 : 0)
              | (wTile?.ground === 'ruin_wall' ? 8 : 0);
            gSpr = this.sprites.walls?.[`ruin_wall_${rwMask}`] || this.sprites.tiles.ruin_wall;
          } else if (!PASS_A1_GROUNDS.has(tile.ground)) {
            if (tile.ground === 'cave_stone') gSpr = this.sprites.tiles[`cave_stone_${v6}`] || this.sprites.tiles.cave_stone;
            else if (tile.ground === 'stone_floor') gSpr = this.sprites.tiles[`stone_floor_${v6}`] || this.sprites.tiles.stone_floor;
            else if (tile.ground === 'ruins') gSpr = this.sprites.tiles[`ruins_${v6}`] || this.sprites.tiles.ruins;
            else if (tile.ground === 'ruins_plain') gSpr = this.sprites.tiles[`ruins_plain_${v6}`] || this.sprites.tiles.ruins_plain;
            else if (tile.ground === 'ruin_floor') gSpr = this.sprites.tiles[`ruin_floor_${tHash % 4}`] || this.sprites.tiles.ruin_floor;
            else if (tile.ground === 'cursed') gSpr = this.sprites.tiles[`cursed_${v6}`] || this.sprites.tiles.cursed;
            else if (tile.ground === 'cavern') gSpr = this.sprites.tiles[`cavern_${v6}`] || this.sprites.tiles.cavern;
            else if (tile.ground === 'siege_stone') gSpr = this.sprites.tiles[`siege_stone_${v6}`] || this.sprites.tiles.siege_stone;
            else if (tile.ground === 'glassed_crater') {
              gSpr = this.sprites.tiles[`glassed_crater_${tHash % 4}`] || this.sprites.tiles.glassed_crater;
              entry.specialTiles.push({ tx, ty, kind: 'glassed_crater' });
            } else if (tile.ground === 'reclaimed_land') {
              gSpr = this.sprites.tiles[`reclaimed_land_${tHash % 4}`] || this.sprites.tiles.reclaimed_land;
            } else if (tile.ground === 'spirit_rift') {
              gSpr = this.sprites.tiles[`spirit_rift_${tHash % 4}`] || this.sprites.tiles.spirit_rift;
              entry.specialTiles.push({ tx, ty, kind: 'spirit_rift' });
            } else if (tile.ground === 'fungus_floor') {
              gSpr = this.sprites.tiles.fungus_floor || this.sprites.tiles.cave_stone;
            } else if (tile.ground === 'lava' || tile.ground === 'magma_tile') {
              gSpr = this.sprites.tiles.magma_tile || this.sprites.tiles.lava || this.sprites.tiles.lava_moat;
            } else if (tile.ground === 'basalt') {
              gSpr = this.sprites.tiles.basalt || this.sprites.tiles.cave_stone;
            } else {
              gSpr = this.sprites.tiles[tile.ground] || this.sprites.tiles.grass_0;
            }
          }
          if (gSpr) cctx.drawImage(gSpr, px, py, TILE_SIZE, TILE_SIZE);
          if ((tile.engraving || tile.engraved) && this.sprites.tiles.engraved_overlay) {
            cctx.drawImage(this.sprites.tiles.engraved_overlay, px, py, TILE_SIZE, TILE_SIZE);
          }

          // 4 大天然峡谷关隘静态踏石烘焙（零每帧字符串！）
          const pKey = packTileCoord(tx, ty);
          const isCanonPass = !!(tile.isMountainPass || (passTileNums && passTileNums.size > 0 && passTileNums.has(pKey)));
          if (
            isCanonPass && !tile.tilled && !tile.isCourtyard && !tile.isBridge && !tile.isEnergyBridge &&
            !selfRock && tile.ground !== 'water' && tile.ground !== 'ruin_wall' && tile.ground !== 'ruin_floor' &&
            tile.ground !== 'lava_moat' && tile.ground !== 'poison_moat'
          ) {
            const pStone = edges[`pass_stone_${tHash % 4}`];
            if (pStone) cctx.drawImage(pStone, px, py, TILE_SIZE, TILE_SIZE);
            if (passGateNums && passGateNums.has(pKey)) {
              entry.specialTiles.push({ tx, ty, kind: 'pass_gate' });
            }
          }

          // 掏山洞厅天然石顶冷峻荫蔽 + 洞口记录
          if (tile.overheadMountain && !selfRock) {
            cctx.fillStyle = 'rgba(12, 16, 28, 0.20)';
            cctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
            if (!lowFx) {
              const openN = nTile && !nTile.overheadMountain && !hasMountainRock(nTile);
              const openS = sTile && !sTile.overheadMountain && !hasMountainRock(sTile);
              const openW = wTile && !wTile.overheadMountain && !hasMountainRock(wTile);
              const openE = eTile && !eTile.overheadMountain && !hasMountainRock(eTile);
              if (openN || openS || openW || openE) {
                entry.cavernMouths.push({
                  px: tx * TILE_SIZE,
                  py: ty * TILE_SIZE,
                  dx: (openE ? 1 : 0) - (openW ? 1 : 0),
                  dy: (openS ? 1 : 0) - (openN ? 1 : 0),
                });
              }
            }
          }
          if (tile.subterraneanSpring && !selfRock) {
            entry.specialTiles.push({ tx, ty, kind: 'spring' });
          }

          // 1C) 非水域静态生态四邻边缘融合
          if (!selfRock && tile.ground !== 'ruin_wall' && !tile.isBridge && !tile.isEnergyBridge && selfKind !== 'hazard') {
            const nKind = getTerrainKind(nTile);
            const eKind = getTerrainKind(eTile);
            const sKind = getTerrainKind(sTile);
            const wKind = getTerrainKind(wTile);
            if (selfKind === 'courtyard' || selfKind === 'stone_floor') {
              if (nKind !== selfKind && edges.curb_N) cctx.drawImage(edges.curb_N, px, py, TILE_SIZE, TILE_SIZE);
              if (sKind !== selfKind && edges.curb_S) cctx.drawImage(edges.curb_S, px, py, TILE_SIZE, TILE_SIZE);
              if (wKind !== selfKind && edges.curb_W) cctx.drawImage(edges.curb_W, px, py, TILE_SIZE, TILE_SIZE);
              if (eKind !== selfKind && edges.curb_E) cctx.drawImage(edges.curb_E, px, py, TILE_SIZE, TILE_SIZE);
            }
            if (selfKind !== 'grass') {
              const gN = nKind === 'grass' && !hasMountainRock(nTile);
              const gE = eKind === 'grass' && !hasMountainRock(eTile);
              const gS = sKind === 'grass' && !hasMountainRock(sTile);
              const gW = wKind === 'grass' && !hasMountainRock(wTile);
              if (gN && edges.grass_N) cctx.drawImage(edges.grass_N, px, py, TILE_SIZE, TILE_SIZE);
              if (gE && edges.grass_E) cctx.drawImage(edges.grass_E, px, py, TILE_SIZE, TILE_SIZE);
              if (gS && edges.grass_S) cctx.drawImage(edges.grass_S, px, py, TILE_SIZE, TILE_SIZE);
              if (gW && edges.grass_W) cctx.drawImage(edges.grass_W, px, py, TILE_SIZE, TILE_SIZE);
              if (gN && gW && edges.grass_NW) cctx.drawImage(edges.grass_NW, px, py, TILE_SIZE, TILE_SIZE);
              if (gN && gE && edges.grass_NE) cctx.drawImage(edges.grass_NE, px, py, TILE_SIZE, TILE_SIZE);
              if (gS && gW && edges.grass_SW) cctx.drawImage(edges.grass_SW, px, py, TILE_SIZE, TILE_SIZE);
              if (gS && gE && edges.grass_SE) cctx.drawImage(edges.grass_SE, px, py, TILE_SIZE, TILE_SIZE);
            }
            if (selfKind !== 'tundra') {
              if (nKind === 'tundra' && edges.tundra_N) cctx.drawImage(edges.tundra_N, px, py, TILE_SIZE, TILE_SIZE);
              if (eKind === 'tundra' && edges.tundra_E) cctx.drawImage(edges.tundra_E, px, py, TILE_SIZE, TILE_SIZE);
              if (sKind === 'tundra' && edges.tundra_S) cctx.drawImage(edges.tundra_S, px, py, TILE_SIZE, TILE_SIZE);
              if (wKind === 'tundra' && edges.tundra_W) cctx.drawImage(edges.tundra_W, px, py, TILE_SIZE, TILE_SIZE);
            }
            if (selfKind === 'grass') {
              if (nKind === 'mountain' && edges.mountain_N) cctx.drawImage(edges.mountain_N, px, py, TILE_SIZE, TILE_SIZE);
              if (eKind === 'mountain' && edges.mountain_E) cctx.drawImage(edges.mountain_E, px, py, TILE_SIZE, TILE_SIZE);
              if (sKind === 'mountain' && edges.mountain_S) cctx.drawImage(edges.mountain_S, px, py, TILE_SIZE, TILE_SIZE);
              if (wKind === 'mountain' && edges.mountain_W) cctx.drawImage(edges.mountain_W, px, py, TILE_SIZE, TILE_SIZE);
              if (nKind === 'cursed' && edges.cursed_N) cctx.drawImage(edges.cursed_N, px, py, TILE_SIZE, TILE_SIZE);
              if (eKind === 'cursed' && edges.cursed_E) cctx.drawImage(edges.cursed_E, px, py, TILE_SIZE, TILE_SIZE);
              if (sKind === 'cursed' && edges.cursed_S) cctx.drawImage(edges.cursed_S, px, py, TILE_SIZE, TILE_SIZE);
              if (wKind === 'cursed' && edges.cursed_W) cctx.drawImage(edges.cursed_W, px, py, TILE_SIZE, TILE_SIZE);
            }
          }

          // 雨后小水洼候选格预索引（仅 ~15 格/块，雨停零全屏扫描）
          if (
            tile.ground === 'grass' && !selfRock && !tile.tilled && !tile.isCourtyard && !tile.isBridge &&
            posMod(tx * 29 + ty * 43 + tx * ty * 7, 17) === 0
          ) {
            entry.puddleTiles.push({ tx, ty });
          }
        }

        // 1D) 静态山体与厚墙向邻格投射的接触暗影 (Contact AO & 悬崖长影)
        if (!selfRock && tile.ground !== 'ruin_wall' && !(tile.building && !tile.building.blueprint && tile.building.id === 'brick_wall')) {
          if (isSolidWallNeighbor(nTile) && aoSprites.cliff_shadow_S) cctx.drawImage(aoSprites.cliff_shadow_S, px, py, TILE_SIZE, TILE_SIZE);
          if (isSolidWallNeighbor(wTile) && aoSprites.cliff_shadow_E) cctx.drawImage(aoSprites.cliff_shadow_E, px, py, TILE_SIZE, TILE_SIZE);
          if (isSolidWallNeighbor(sTile) && aoSprites.cliff_ao_N) cctx.drawImage(aoSprites.cliff_ao_N, px, py, TILE_SIZE, TILE_SIZE);
        }

        // 1E) 静态 2.5D 连绵自然山体与嵌山矿脉整块烘焙！（动态震动/受击/裂纹/矿芒仅按需叠绘）
        if (selfRock) {
          const rType = getRockType(tile);
          const rMask = (hasMountainRock(nTile) ? 1 : 0)
            | (hasMountainRock(eTile) ? 2 : 0)
            | (hasMountainRock(sTile) ? 4 : 0)
            | (hasMountainRock(wTile) ? 8 : 0);
          const mSpr = (rMask === 15 && this.sprites.mountains?.[`${rType}_15_${tHash % 4}`])
            || this.sprites.mountains?.[`${rType}_${rMask}`]
            || this.sprites.mountains?.granite_0;
          if (mSpr) {
            cctx.drawImage(mSpr, px, py, TILE_SIZE, TILE_SIZE);
            if (!lowFx && rMask === 15) {
              const rmn = macroNoise2D(tx, ty);
              if (rmn > 0.58) {
                cctx.fillStyle = `rgba(220, 215, 200, ${((rmn - 0.58) * 0.16).toFixed(3)})`;
                cctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
              } else if (rmn < 0.42) {
                cctx.fillStyle = `rgba(14, 16, 24, ${((0.42 - rmn) * 0.22).toFixed(3)})`;
                cctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
              }
            }
          }
          if (isSnowingNow && !lowFx && this.sprites.fx?.rock_snow_top && (rMask !== 15 || (v6 % 2 === 0))) {
            cctx.drawImage(this.sprites.fx.rock_snow_top, px, py, TILE_SIZE, TILE_SIZE);
          }
          if (rType === 'crystal_seam' || rType === 'iron_seam' || rType === 'copper_seam' || rType === 'coal_seam') {
            entry.specialTiles.push({ tx, ty, kind: 'rock_glint', rType, v6 });
          }
        }
      }
    }
  }

  invalidateAllTerrainChunks() {
    this._terrainChunkCache?.clear?.();
    this._terrainChunkWorldCounts?.clear?.();
    if (this.gpu && typeof this.gpu.clear === 'function') {
      try { this.gpu.clear(); } catch (_) {}
    }
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    const bw = Math.max(1, Math.round(w * dpr));
    const bh = Math.max(1, Math.round(h * dpr));
    this._viewW = w;
    this._viewH = h;
    this._dpr = dpr;
    if (this.canvas.width !== bw || this.canvas.height !== bh) {
      this.canvas.width = bw;
      this.canvas.height = bh;
      this.canvas.style.width = `${w}px`;
      this.canvas.style.height = `${h}px`;
      this.lightCanvas.width = Math.max(1, Math.floor(w / 2));
      this.lightCanvas.height = Math.max(1, Math.floor(h / 2));
      if (this.gpu && this.gpu.isActive()) {
        this.gpu.resize(w, h);
      }
    } else if (this.gpu && this.gpu.isActive() && (this.gpu.width !== w || this.gpu.height !== h)) {
      this.gpu.resize(w, h);
    }
  }

  _computeDarkness(game) {
    let darkness = 0;
    const layer = game?.activeLayer || 'surface';
    if (layer === 'cavern' || layer === 'cavern_z2' || layer === 'cavern_z3') {
      darkness = layer === 'cavern' ? 0.63 : 0.78;
    } else if (layer === 'siege' && game.worlds?.siege?.isSpaceSiege) {
      darkness = 0.31;
    } else if (layer === 'surface' || layer === 'siege') {
      const h = game?.timeOfDay ?? 10;
      if (h >= 19 || h < 5) darkness = 0.74;
      else if (h >= 17.5) darkness = ((h - 17.5) / 1.5) * 0.74;
      else if (h < 6.5) darkness = ((6.5 - h) / 1.5) * 0.74;
      // 街巷保留轮廓对比度，防止地面预警被夜色吞掉。
      if (layer === 'siege') darkness *= 0.77;
    }
    if (darkness > 0 && this._isNightVisionActive(game)) {
      darkness *= 0.26;
    }
    return darkness;
  }

  _enqueueEmissive(spr, x, y, w, h, alpha = 1, rot = 0, cx = 0, cy = 0, viaGpu = false) {
    if (this._frameDarkness <= 0.03 || !spr || !spr._emissiveCanvas) return;
    if (viaGpu && this._gpuActiveThisFrame && this.gpu && typeof this.gpu.pushEmissive === 'function') {
      const emA = Math.min(0.92, this._frameDarkness * 1.18) * alpha;
      this.gpu.pushEmissive(spr._emissiveCanvas, x, y, w, h, emA, rot ? { rotation: rot } : null);
      return;
    }
    const idx = this._emissiveCount;
    if (idx >= this._emissiveQueue.length) {
      if (idx >= 2048) return;
      this._emissiveQueue.push({ spr: null, x: 0, y: 0, w: 0, h: 0, alpha: 1, rot: 0, cx: 0, cy: 0 });
    }
    const slot = this._emissiveQueue[idx];
    slot.spr = spr._emissiveCanvas;
    slot.x = x;
    slot.y = y;
    slot.w = w;
    slot.h = h;
    slot.alpha = alpha;
    slot.rot = rot;
    slot.cx = cx;
    slot.cy = cy;
    this._emissiveCount = idx + 1;
  }

  render(game, dt = 0.016) {
    this._animFrameToken = (this._animFrameToken || 0) + 1;
    this.resize();
    const ctx = this.ctx;
    const dpr = this._dpr || 1;
    const W = this._viewW || window.innerWidth;
    const H = this._viewH || window.innerHeight;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;

    const world = game && typeof game.getCurrentWorld === 'function'
      ? game.getCurrentWorld()
      : (game?.worlds?.surface || null);
    if (!world || (!world.tiles && !world.chunks)) return;

    const rawCam = game.camera;
    const defCamX = Number.isFinite(game.player?.x) ? game.player.x : (world.spawnX || 44) * TILE_SIZE;
    const defCamY = Number.isFinite(game.player?.y) ? game.player.y : (world.spawnY || 44) * TILE_SIZE;
    const cam = {
      x: Number.isFinite(rawCam?.x) ? rawCam.x : defCamX,
      y: Number.isFinite(rawCam?.y) ? rawCam.y : defCamY,
      zoom: (Number.isFinite(rawCam?.zoom) && rawCam.zoom > 0) ? rawCam.zoom : DEFAULT_CAMERA_ZOOM,
    };
    const zoom = cam.zoom;
    const elapsed = game.elapsed || 0;
    const animFrame2 = Math.floor(elapsed * 3) % 2;
    const animFrame4 = Math.floor(elapsed * 5) % 4;
    const beltPowerState = getPowerBranchState(game, 'belt');
    const poweredIndustry = beltPowerState.poweredIndustry;
    // v3.5.0 权威供电冻结：工业断电或低于 25% 门槛时传送带动画彻底静止（绝不断电空转！）
    // 累计行程以格计，直段及弯轨分别按履片节距换算帧。
    const beltDistance = poweredIndustry ? elapsed * 1.65 * beltPowerState.industryRatio : 0;
    const clock = ((game.day || 1) - 1) * 96 + (game.timeOfDay || 0) * 4;
    const windFrame = Math.floor(clock * 10) % 12;
    const powerRatio = game.power?.ratio ?? 1;
    const poweredOn = powerRatio >= 0.25;
    const a11y = game.a11y || {};
    this._a11y = a11y;
    const lowFx = !!a11y.lowFx;
    const reducedFlash = !!a11y.reducedFlash;

    // v2.8 灵雨后小水洼湿度渐进演变（雨天润湿，雨停后柔和留存约 50 秒自然蒸发）
    const isRainingNow = game.activeLayer === 'surface' && !!game.weather?.rain;
    const isSnowingNow = game.activeLayer === 'surface' && (game.seasonIdx === 3 || !!game.weather?.snow);
    if (isRainingNow) {
      this._afterRainPuddleAlpha = Math.min(0.95, this._afterRainPuddleAlpha + (dt || 0.016) * 0.45);
      this._wasRaining = true;
    } else if (game.afterRainTimer > 0 || game.weather?.afterRain) {
      this._afterRainPuddleAlpha = Math.max(this._afterRainPuddleAlpha, 0.78);
    } else if (this._afterRainPuddleAlpha > 0) {
      this._afterRainPuddleAlpha = Math.max(0, this._afterRainPuddleAlpha - (dt || 0.016) * (isSnowingNow ? 0.12 : 0.018));
    }
    const puddleAlpha = (game.activeLayer === 'surface' && !lowFx && !isSnowingNow) ? this._afterRainPuddleAlpha : 0;

    const useGpu = Boolean(this.gpuEnabled && this.gpu && this.gpu.isActive() && !world.isSpaceSiege);
    this._gpuActiveThisFrame = useGpu;
    this._emissiveCount = 0;
    this._frameDarkness = this._computeDarkness(game);
    const shake = a11y.noScreenShake ? 0 : Math.max(0, game.screenShake || 0);
    const shakeX = shake > 0.05 ? Math.round((Math.random() - 0.5) * 2 * shake) : 0;
    const shakeY = shake > 0.05 ? Math.round((Math.random() - 0.5) * 2 * shake) : 0;

    // 统一设备像素对齐镜头量化（1 / (zoom * dpr) 消除慢速相机停靠 2px 阶梯抖动，并与 GPU 地形块零漂移对齐）
    const eff = zoom * dpr;
    const camSnapInv = (useGpu && this.gpu) ? (zoom * (this.gpu.resolution || 1)) : eff;
    const snapCamX = Math.round(cam.x * camSnapInv) / camSnapInv;
    const snapCamY = Math.round(cam.y * camSnapInv) / camSnapInv;
    const worldTx = Math.round((Math.floor(W * 0.5) + shakeX) * dpr) - Math.round(snapCamX * eff);
    const worldTy = Math.round((Math.floor(H * 0.5) + shakeY) * dpr) - Math.round(snapCamY * eff);
    this._frameEff = eff;
    this._frameWorldTx = worldTx;
    this._frameWorldTy = worldTy;
    this._frameCamX = snapCamX;
    this._frameCamY = snapCamY;
    this._frameShakeX = shakeX;
    this._frameShakeY = shakeY;

    if (useGpu) {
      // GPU 混合模式：#gpuCanvas 在底层以 WebGL2 满帧绘制地形/水体/浪沫/阴影/加法光晕，#gameCanvas 顶层全透明！
      ctx.clearRect(0, 0, W, H);
      if (this.gpuCanvas && this._lastGpuBg !== '#090e16') {
        this.gpuCanvas.style.background = '#090e16';
        this._lastGpuBg = '#090e16';
      }
      this.gpu.beginFrame(snapCamX, snapCamY, zoom, shakeX, shakeY);
      this._gpuWasUsed = true;
    } else {
      if (this._gpuWasUsed && this.gpu && this.gpu.isActive()) {
        this.gpu.clear();
        this._gpuWasUsed = false;
      }
      ctx.fillStyle = world.isSpaceSiege ? '#060412' : '#090e16';
      ctx.fillRect(0, 0, W, H);
      if (world.isSpaceSiege) {
        this._renderDeepSpaceBackdrop(ctx, W, H, cam, elapsed);
      }
    }

    ctx.save();
    ctx.setTransform(eff, 0, 0, eff, worldTx, worldTy);
    ctx.imageSmoothingEnabled = false;

    if (world.layerType === 'siege') {
      drawOutlands(ctx, this.sprites, world, {
        width: Math.round(W * dpr), height: Math.round(H * dpr), eff, tx: worldTx, ty: worldTy,
      });
    }
    const halfW = W / (2 * zoom) + TILE_SIZE * 2;
    const halfH = H / (2 * zoom) + TILE_SIZE * 2;
    const isInf = !!world.isInfinite;
    const minTx = isInf ? Math.floor((cam.x - halfW) / TILE_SIZE) : Math.max(0, Math.floor((cam.x - halfW) / TILE_SIZE));
    const maxTx = isInf ? Math.ceil((cam.x + halfW) / TILE_SIZE) : Math.min(world.width - 1, Math.ceil((cam.x + halfW) / TILE_SIZE));
    const minTy = isInf ? Math.floor((cam.y - halfH) / TILE_SIZE) : Math.max(0, Math.floor((cam.y - halfH) / TILE_SIZE));
    const maxTy = isInf ? Math.ceil((cam.y + halfH) / TILE_SIZE) : Math.min(world.height - 1, Math.ceil((cam.y + halfH) / TILE_SIZE));

    const lightSources = [];
    const ruinBuildings = [];
    const p = game.player || null;
    const sunShadow = getSunShadowVec(game);
    // Optional presentation is deliberately local to this canvas. No second world or input mode.
    if (this._fieldLight === undefined && game.running && this.canvas?.ownerDocument?.defaultView) {
      try { this._fieldLight = new FieldLight(this.canvas.ownerDocument); }
      catch (err) { this._fieldLight = null; console.warn('[澄光] 原画回退', err); }
    }
    this._fieldLight?.begin(game, cam, elapsed, sunShadow, lowFx, reducedFlash);
    const lit = this._fieldLight?.active ? this._fieldLight : null;
    const edges = this.sprites.terrainEdges || {};
    const aoSprites = this.sprites.ao || {};
    const passVis = game.activeLayer === 'surface' ? this._getPassVisuals(world) : null;
    const passTileNums = passVis?.tileNumSet || null;
    const passGateNums = passVis?.gateNumSet || null;
    const passCount = passTileNums ? passTileNums.size : 0;
    const showDefenseGuides = !!(game.controlMode === 'colony' || (typeof game.buildSelection === 'string' && WALL_CONNECT_IDS.has(game.buildSelection)));
    this._cavernWarmCenters.length = 0;
    this._cavernMouthTiles.length = 0;

    // 1. v3.2.3 16×16（512×512px）离屏静态地形区块 LRU 缓存：单帧 6~12 次 drawImage 完绘整屏静态地表、宏观光影、四邻融合边与 2.5D 山崖！
    //    采用整数设备像素对齐落位，彻底根除任意缩放比下的 32×32 亚像素暗缝；冷启后每帧最多懒重建 2 块杜绝移动尖峰！
    const wid = this._getWorldId(world);
    const minCx = Math.floor(minTx / TERRAIN_CHUNK_TILES);
    const maxCx = Math.floor(maxTx / TERRAIN_CHUNK_TILES);
    const minCy = Math.floor(minTy / TERRAIN_CHUNK_TILES);
    const maxCy = Math.floor(maxTy / TERRAIN_CHUNK_TILES);
    const isColdWorld = (this._terrainChunkWorldCounts.get(wid) || 0) === 0;
    let chunkBakeBudget = isColdWorld ? 64 : 2;
    const sigTick = (this._sigTick = ((this._sigTick || 0) + 1) | 0);
    const pCx = p && Number.isFinite(p.x) ? Math.floor(p.x / TERRAIN_CHUNK_PX) : Math.floor(cam.x / TERRAIN_CHUNK_PX);
    const pCy = p && Number.isFinite(p.y) ? Math.floor(p.y / TERRAIN_CHUNK_PX) : Math.floor(cam.y / TERRAIN_CHUNK_PX);
    const visibleChunks = this._visChunksBuf || (this._visChunksBuf = []);
    visibleChunks.length = 0;

    for (let cy = minCy; cy <= maxCy; cy++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const cKey = `${wid}:${cx}:${cy}`;
        let entry = this._terrainChunkCache.get(cKey);
        if (entry) {
          // LRU 刷新至尾部；玩家所在区块每帧即时检脏，外围块每 3 帧轮询检脏（削减 67% 哈希 CPU 开销！）
          this._terrainChunkCache.delete(cKey);
          this._terrainChunkCache.set(cKey, entry);
          const isOwnChunk = cx === pCx && cy === pCy;
          const nearPlayer = !isOwnChunk && Math.abs(cx - pCx) <= 1 && Math.abs(cy - pCy) <= 1;
          const shouldCheckSig = isOwnChunk
            || (nearPlayer ? (((cx + cy * 3 + sigTick) % 3) === 0) : (((cx + cy * 3 + sigTick) & 7) === 0));
          if (shouldCheckSig && chunkBakeBudget > 0) {
            const sig = this._computeChunkSig(world, cx, cy, isInf, lowFx, isSnowingNow, passCount);
            if (entry.sig !== sig) {
              this._bakeTerrainChunk(entry, world, cx, cy, isInf, lowFx, isSnowingNow, passTileNums, passGateNums, edges, aoSprites, sig);
              chunkBakeBudget--;
            }
          }
          visibleChunks.push(entry);
        } else if (chunkBakeBudget > 0) {
          const sig = this._computeChunkSig(world, cx, cy, isInf, lowFx, isSnowingNow, passCount);
          entry = this._acquireTerrainChunkEntry(wid, cKey, cx, cy);
          this._bakeTerrainChunk(entry, world, cx, cy, isInf, lowFx, isSnowingNow, passTileNums, passGateNums, edges, aoSprites, sig);
          chunkBakeBudget--;
          visibleChunks.push(entry);
        } else {
          visibleChunks.push({ cx, cy, pending: true });
        }
      }
    }

    // 1A) 双通路地形与水体批绘：GPU 开启时直通 WebGL2 显存区块纹理（0 网格缝、< 0.3ms）；否则走整数像素对齐 Canvas2D 回退！
    const waterSpr = this.sprites.tiles[`water_${animFrame4}`] || this.sprites.tiles[`water_${animFrame2}`];
    const lavaSpr = this.sprites.tiles[`lava_moat_${animFrame4}`] || this.sprites.tiles.lava_moat;
    const poisonSpr = this.sprites.tiles[`poison_moat_${animFrame4}`] || this.sprites.tiles.poison_moat;
    const voidSpr = this.sprites.tiles.void_space;

    if (useGpu) {
      const gpu = this.gpu;
      for (let ci = 0; ci < visibleChunks.length; ci++) {
        const entry = visibleChunks[ci];
        if (entry.pending) continue;
        const anims = entry.animTiles;
        for (let ai = 0; ai < anims.length; ai++) {
          const at = anims[ai];
          if (at.tx < minTx || at.tx > maxTx || at.ty < minTy || at.ty > maxTy) continue;
          const wSpr = at.ground === 'water' ? (at.waves?.[animFrame4] || waterSpr)
            : (at.ground === 'lava_moat' ? lavaSpr : (at.ground === 'poison_moat' ? poisonSpr : voidSpr));
          if (!wSpr) continue;
          if (at.ground === 'void_space') {
            gpu.pushSprite(0, wSpr, at.tx * TILE_SIZE, at.ty * TILE_SIZE, TILE_SIZE, TILE_SIZE, { alpha: 0.72 });
          } else {
            gpu.pushSprite(0, wSpr, at.tx * TILE_SIZE, at.ty * TILE_SIZE, TILE_SIZE, TILE_SIZE);
          }
        }
        gpu.drawChunkTexture(entry.key, entry.rev, entry.canvas, entry.cx * TERRAIN_CHUNK_PX, entry.cy * TERRAIN_CHUNK_PX, TERRAIN_CHUNK_PX, TERRAIN_CHUNK_PX);
      }
    } else {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingEnabled = false;
      for (let ci = 0; ci < visibleChunks.length; ci++) {
        const entry = visibleChunks[ci];
        const dx0 = Math.round(worldTx + entry.cx * TERRAIN_CHUNK_PX * eff);
        const dy0 = Math.round(worldTy + entry.cy * TERRAIN_CHUNK_PX * eff);
        const dx1 = Math.round(worldTx + (entry.cx + 1) * TERRAIN_CHUNK_PX * eff);
        const dy1 = Math.round(worldTy + (entry.cy + 1) * TERRAIN_CHUNK_PX * eff);
        if (entry.pending) {
          ctx.fillStyle = '#517a54';
          ctx.fillRect(dx0, dy0, dx1 - dx0, dy1 - dy0);
          continue;
        }
        const anims = entry.animTiles;
        for (let ai = 0; ai < anims.length; ai++) {
          const at = anims[ai];
          if (at.tx < minTx || at.tx > maxTx || at.ty < minTy || at.ty > maxTy) continue;
          const wSpr = at.ground === 'water' ? (at.waves?.[animFrame4] || waterSpr)
            : (at.ground === 'lava_moat' ? lavaSpr : (at.ground === 'poison_moat' ? poisonSpr : voidSpr));
          if (!wSpr) continue;
          const wx0 = Math.round(worldTx + at.tx * TILE_SIZE * eff);
          const wy0 = Math.round(worldTy + at.ty * TILE_SIZE * eff);
          const wx1 = Math.round(worldTx + (at.tx + 1) * TILE_SIZE * eff);
          const wy1 = Math.round(worldTy + (at.ty + 1) * TILE_SIZE * eff);
          if (at.ground === 'void_space') {
            ctx.globalAlpha = 0.72;
            ctx.drawImage(wSpr, wx0, wy0, wx1 - wx0, wy1 - wy0);
            ctx.globalAlpha = 1;
          } else {
            ctx.drawImage(wSpr, wx0, wy0, wx1 - wx0, wy1 - wy0);
          }
        }
        ctx.drawImage(entry.canvas, dx0, dy0, dx1 - dx0, dy1 - dy0);
      }
      ctx.restore();
    }

    // 1B) 仅遍历块内轻量预索引动态地表叠层（浪沫、水光、浮萍、倒影、地脉裂隙、矿脉闪芒、雨后水洼、洞口收集）
    for (let ci = 0; ci < visibleChunks.length; ci++) {
      const entry = visibleChunks[ci];
      if (entry.pending) continue;

      // 收集本块山腹洞口 & 废墟招牌锚点（免去 2,800 格二次扫描！）
      const cMouths = entry.cavernMouths;
      for (let mi = 0; mi < cMouths.length; mi++) this._cavernMouthTiles.push(cMouths[mi]);
      const cRuins = entry.ruinBuildings;
      for (let ri = 0; ri < cRuins.length; ri++) ruinBuildings.push(cRuins[ri]);

      // 岸边 4 帧呼吸浪沫线（GPU 开启时直出 ground 层！）
      const anims = entry.animTiles;
      for (let ai = 0; ai < anims.length; ai++) {
        const at = anims[ai];
        const tx = at.tx, ty = at.ty;
        if (tx < minTx || tx > maxTx || ty < minTy || ty > maxTy) continue;
        const px = tx * TILE_SIZE, py = ty * TILE_SIZE;
        if (at.ground === 'water') {
          lit?.ripple(ctx, tx, ty);
          if (!lowFx) {
            const waveSh = Math.sin(elapsed * 2.1 + tx * 0.9 + ty * 1.3);
            if (waveSh > 0.62 && posMod(tx * 7 + ty * 11, 4) === 0) {
              const sxW = px + 5 + posMod(tx * 11 + ty * 5, 16);
              const syW = py + 8 + posMod(tx * 3 + ty * 13, 14);
              ctx.fillStyle = 'rgba(224, 240, 236, 0.22)';
              ctx.fillRect(sxW, syW, 5, 1);
              ctx.fillRect(sxW + 2, syW + 2, 3, 1);
            }
            if (posMod(tx * 13 + ty * 7, 6) === 0) {
              const lx = px + 6 + posMod(tx * 5 + ty * 11, 16);
              const ly = py + 7 + posMod(tx * 9 + ty * 3, 15) + Math.round(Math.sin(elapsed * 2.2 + tx) * 0.8);
              ctx.fillStyle = '#234e3b';
              ctx.fillRect(lx, ly, 5, 3);
              ctx.fillStyle = '#629c68';
              ctx.fillRect(lx + 1, ly, 3, 2);
              if (posMod(tx + ty, 3) === 0) {
                ctx.fillStyle = '#e8b8c2';
                ctx.fillRect(lx + 2, ly - 1, 2, 1);
              }
            }
          }
          this._renderWaterReflection(ctx, game, world, tx, ty, px, py, elapsed, poweredOn);
          // v3.3.0 真实雨滴 1px 扩散像素水纹涟漪（同心椭圆水环 + 二次微荡回波！）
          if (isRainingNow && !lowFx) {
            const seedR = posMod(tx * 13 + ty * 7, 17);
            const cycle = Math.floor(elapsed * 2.1 + seedR * 0.23);
            const phase = (elapsed * 2.1 + seedR * 0.23) - cycle;
            if (phase < 0.72 && posMod(tx * 3 + ty * 5 + cycle, 3) === 0) {
              const prog = phase / 0.72;
              const rx0 = px + 6 + posMod(tx * 7 + ty * 11 + cycle * 5, 20);
              const ry0 = py + 6 + posMod(tx * 5 + ty * 13 + cycle * 3, 20);
              const radX = 1.8 + prog * 7.2;
              const radY = 0.9 + prog * 3.4;
              const aRim = (1 - prog) * 0.62;
              ctx.strokeStyle = aRim > 0.34 ? 'rgba(218, 244, 255, 0.56)' : 'rgba(186, 230, 253, 0.30)';
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.ellipse(Math.floor(rx0), Math.floor(ry0), radX, radY, 0, 0, Math.PI * 2);
              ctx.stroke();
              if (prog > 0.22 && prog < 0.85) {
                const p2 = (prog - 0.22) / 0.63;
                ctx.strokeStyle = 'rgba(224, 242, 254, 0.26)';
                ctx.beginPath();
                ctx.ellipse(Math.floor(rx0), Math.floor(ry0), 1.2 + p2 * 4.2, 0.6 + p2 * 2.0, 0, 0, Math.PI * 2);
                ctx.stroke();
              }
            }
          }
        } else if (at.ground === 'lava_moat') {
          if (posMod(tx + ty, 2) === 0) {
            lightSources.push({ x: px + 16, y: py + 16, r: 66 + Math.sin(elapsed * 6 + tx) * 8, color: 'rgba(249,115,22,0.22)' });
          }
          if (posMod(animFrame4 + tx * 3 + ty * 5, 7) === 0) {
            const ey = posMod(Math.floor(elapsed * 18 + tx * 5), 14);
            ctx.fillStyle = ey < 7 ? '#fef08a' : '#f97316';
            ctx.fillRect(px + 8 + posMod(tx * 7 + ty * 3, 16), py + 18 - ey, 2, 2);
          }
        } else if (at.ground === 'poison_moat') {
          if (posMod(tx + ty, 2) === 0) {
            lightSources.push({ x: px + 16, y: py + 16, r: 58 + Math.sin(elapsed * 4 + ty) * 6, color: 'rgba(132,204,22,0.18)' });
          }
          if (posMod(animFrame4 + tx * 5 + ty * 3, 6) === 0) {
            const pyOff = posMod(Math.floor(elapsed * 14 + ty * 7), 12);
            ctx.fillStyle = posMod(tx + ty, 2) === 0 ? '#a3e635' : '#c084fc';
            ctx.fillRect(px + 6 + posMod(tx * 11, 18), py + 18 - pyOff, 2, 2);
          }
        } else if (at.ground === 'void_space' && posMod(animFrame4 + tx * 3 + ty * 7, 11) === 0) {
          ctx.fillStyle = posMod(tx + ty, 2) === 0 ? '#38f9d7' : '#fde68a';
          ctx.fillRect(px + posMod(tx * 11 + ty * 5, 26) + 2, py + posMod(tx * 7 + ty * 13, 26) + 2, 2, 2);
        }
      }

      // 特殊微动态地表（地脉裂隙 / 焦熔坑 / 暗泉 / 能量桥 / 关口设防角标 / 矿脉闪芒）
      const specs = entry.specialTiles;
      for (let si = 0; si < specs.length; si++) {
        const sp = specs[si];
        const tx = sp.tx, ty = sp.ty;
        if (tx < minTx || tx > maxTx || ty < minTy || ty > maxTy) continue;
        const px = tx * TILE_SIZE, py = ty * TILE_SIZE;
        const k = sp.kind;
        if (k === 'rock_glint') {
          const rType = sp.rType;
          if (rType === 'crystal_seam') {
            if (posMod(animFrame4 + tx * 3 + ty * 5, 5) === 0) {
              ctx.fillStyle = '#a5f3fc';
              ctx.fillRect(px + 10 + (sp.v6 % 10), py + 7 + (sp.v6 % 6), 2, 2);
            }
            if (posMod(tx + ty, 2) === 0) {
              lightSources.push({ x: px + 16, y: py + 16, r: 64, color: 'rgba(56,249,215,0.16)' });
            }
          } else if (posMod(animFrame4 + tx + ty * 3, 6) === 0) {
            ctx.fillStyle = rType === 'copper_seam' ? '#fde68a' : (rType === 'coal_seam' ? '#f59e0b' : '#f1f5f9');
            ctx.fillRect(px + 9 + (sp.v6 % 12), py + 8 + (sp.v6 % 5), 2, 1);
          }
        } else if (k === 'spirit_rift' && !lowFx) {
          const rp = 0.5 + 0.5 * Math.sin(elapsed * 3.2 + tx * 0.9 + ty * 0.7);
          ctx.fillStyle = rp > 0.5 ? 'rgba(56, 249, 215, 0.20)' : 'rgba(56, 249, 215, 0.11)';
          ctx.fillRect(px + 8, py + 8, 16, 16);
          if (posMod(tx + ty, 3) === 0) lightSources.push({ x: px + 16, y: py + 16, r: 58, color: 'rgba(56,249,215,0.16)' });
        } else if (k === 'glassed_crater' && !lowFx && posMod(animFrame4 + tx * 5 + ty * 3, 9) === 0) {
          ctx.fillStyle = '#fb923c';
          ctx.fillRect(px + 10 + posMod(tx * 7, 12), py + 10 + posMod(ty * 5, 12), 2, 2);
        } else if (k === 'energy_bridge') {
          const flowX = posMod(Math.floor(elapsed * 26 + tx * 9), 24);
          ctx.fillStyle = 'rgba(165, 243, 252, 0.55)';
          ctx.fillRect(px + flowX, py + 14, 6, 4);
        } else if (k === 'pass_gate' && showDefenseGuides) {
          const gt = this._getWorldTileDirect(world, tx, ty, isInf, false);
          if (gt && !gt.building) {
            ctx.fillStyle = 'rgba(56, 249, 215, 0.16)';
            ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 4);
            ctx.fillStyle = 'rgba(56, 249, 215, 0.72)';
            ctx.fillRect(px + 2, py + 2, 5, 1); ctx.fillRect(px + 2, py + 2, 1, 5);
            ctx.fillRect(px + TILE_SIZE - 7, py + 2, 5, 1); ctx.fillRect(px + TILE_SIZE - 3, py + 2, 1, 5);
            ctx.fillRect(px + 2, py + TILE_SIZE - 3, 5, 1); ctx.fillRect(px + 2, py + TILE_SIZE - 7, 1, 5);
            ctx.fillRect(px + TILE_SIZE - 7, py + TILE_SIZE - 3, 5, 1); ctx.fillRect(px + TILE_SIZE - 3, py + TILE_SIZE - 7, 1, 5);
          }
        } else if (k === 'spring') {
          const st = this._getWorldTileDirect(world, tx, ty, isInf, false);
          if (st && !st.building) {
            ctx.fillStyle = 'rgba(14, 165, 233, 0.42)';
            ctx.fillRect(px + 6, py + 8, 20, 16);
            ctx.fillStyle = 'rgba(56, 249, 215, 0.56)';
            ctx.fillRect(px + 9, py + 11, 14, 10);
            ctx.fillStyle = '#e0f2fe';
            ctx.fillRect(px + 12 + (animFrame4 % 2) * 3, py + 13, 3, 2);
            lightSources.push({ x: px + 16, y: py + 16, r: 72, color: 'rgba(56,249,215,0.20)' });
          }
        }
      }

      // 雨后小水洼（仅雨后 puddleAlpha > 0.04 且仅遍历 ~15 候选格/块！）
      if (puddleAlpha > 0.04) {
        const puds = entry.puddleTiles;
        for (let pi = 0; pi < puds.length; pi++) {
          const pd = puds[pi];
          const tx = pd.tx, ty = pd.ty;
          if (tx < minTx || tx > maxTx || ty < minTy || ty > maxTy) continue;
          const pt = this._getWorldTileDirect(world, tx, ty, isInf, false);
          if (!pt || pt.building || pt.resource || pt.ruin) continue;
          const px = tx * TILE_SIZE, py = ty * TILE_SIZE;
          const pSeed = posMod(tx * 7 + ty * 13, 10);
          const wx = px + 6 + (pSeed % 7);
          const wy = py + 11 + ((pSeed * 3) % 8);
          const pw = 11 + (pSeed % 4);
          const ph = 5 + (pSeed % 2);
          const glint = 0.5 + 0.5 * Math.sin(elapsed * 3.2 + tx * 1.1 + ty * 0.7);
          ctx.globalAlpha = puddleAlpha;
          ctx.fillStyle = 'rgba(30, 88, 138, 0.34)';
          ctx.fillRect(wx - 1, wy + 1, pw + 2, ph - 1);
          ctx.fillRect(wx + 1, wy, pw - 2, ph + 1);
          ctx.fillStyle = 'rgba(125, 211, 252, 0.38)';
          ctx.fillRect(wx + 1, wy + 1, pw - 2, Math.max(2, ph - 2));
          ctx.fillStyle = 'rgba(224, 242, 254, 0.65)';
          ctx.fillRect(wx + 3 + Math.floor(glint * 2), wy + 1, 3, 1);
          if (isRainingNow && posMod(Math.floor(elapsed * 5) + tx + ty, 4) === 0) {
            ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
            ctx.lineWidth = 1;
            ctx.strokeRect(wx + 3.5, wy + 1.5, 4, 2);
          }
          ctx.globalAlpha = 1;
        }
      }
    }

    // 1B.5) v3.3.1 自由围墙封闭房间/牧场氛围微光 + 四角聚灵大阵发光阵线与旋转青玉法阵纹（每帧零洪泛、零 createRadialGradient！）
    this._coveredRooms?.clear();
    this._roofWork?.clear();
    if (this._roomEntrances) this._roomEntrances.length = 0;
    const deferredRoomLabels = this._renderMultiBlockRoomsAndArrays(
      ctx, game, world, minTx, maxTx, minTy, maxTy, elapsed, useGpu, lightSources
    ) || [];

    // 1B.6) v3.4.0 殖民地拖拽划区柔和叠加层 + v5.0.0 温泉蒸汽 / 框选指令徽标 / 远古威胁密室碑记
    if (game.activeLayer === 'surface') {
      this._renderColonyZones(ctx, game, world, minTx, maxTx, minTy, maxTy, elapsed, deferredRoomLabels);
      this._renderColonySimOverlays(ctx, game, world, minTx, maxTx, minTy, maxTy, elapsed);
      drawTownDistricts(this,ctx,game,world,minTx,maxTx,minTy,maxTy,elapsed,lightSources,false);
    }

    // 1C) 极速动态实体瓦片遍历（仅处理含 农作物/摇晃受损山岩/资源植被/废墟/建筑/新手灵田 的地块，85%+ 纯草地空水格单次判空跳过！）
    // 外扩 2 格扫描边缘，确保 3×3 真多格宗门大殿与 44×58px 跨格古松翠竹平滑出入镜头零跳闪！
    const showStarterFarmGuide = game.activeLayer === 'surface' && !game.tutorialDone && (game.tutorialProgress?.id === 'ch1_farm' || game.tutorialStep === 0);
    const scanMinTx = isInf ? (minTx - 2) : Math.max(0, minTx - 2);
    const scanMinTy = isInf ? (minTy - 2) : Math.max(0, minTy - 2);
    const scanMaxTx = isInf ? (maxTx + 1) : Math.min(world.width - 1, maxTx + 1);
    const scanMaxTy = isInf ? (maxTy + 2) : Math.min(world.height - 1, maxTy + 2);
    const tram = tramOf(game);
    if (game.activeLayer==='cavern' && tram) drawRail(ctx,this.sprites,tram.points);
    const yTallProps = [];
    const beltPaint = {links:[],cargo:[],flags:[]};
    drawShieldGrid(ctx,game,scanMinTx,scanMinTy,scanMaxTx,scanMaxTy);
    if(game.hoverTile&&game.activeLayer==='surface'&&!game.ui?.currentModal){
      const {tx,ty}=game.hoverTile;
      const preview=!!game.buildSelection;
      const b=preview?null:fetchTile(world,tx,ty,false)?.building;
      const id=preview?game.buildSelection:b?.id;
      if(!b?.hostile&&(id==='arrow_turret'||id==='tesla_turret')){
        const thunder=id==='tesla_turret';
        const online=!b?.dormant&&(!thunder||getPowerBranchState(game,id).poweredDefense);
        drawSentryRange(ctx,(tx+.5)*TILE_SIZE,(ty+.5)*TILE_SIZE,BUILDINGS[id].range,thunder,online,preview);
      }
    }
    for (let ty = scanMinTy; ty <= scanMaxTy; ty++) {
      const finRow = (!isInf && world.tiles) ? world.tiles[ty] : null;
      const chunkRowY = Math.floor(ty / TERRAIN_CHUNK_TILES);
      const localYOff = (ty - chunkRowY * TERRAIN_CHUNK_TILES) << 4;
      let cachedChunkX = 0x7fffffff;
      let cachedChunkTiles = null;
      for (let tx = scanMinTx; tx <= scanMaxTx; tx++) {
        let tile;
        if (!isInf) {
          tile = finRow ? finRow[tx] : null;
        } else {
          const cx0 = Math.floor(tx / TERRAIN_CHUNK_TILES);
          if (cx0 !== cachedChunkX) {
            cachedChunkX = cx0;
            cachedChunkTiles = world.chunks?.get(`${cx0},${chunkRowY}`)?.tiles || null;
          }
          tile = cachedChunkTiles ? cachedChunkTiles[localYOff + (tx - cx0 * TERRAIN_CHUNK_TILES)] : null;
        }
        if (!tile) continue;
        // 单分支瞬间跳过 85%+ 空草地/水面/道路/完好静态山岩格！（含施肥微粒格）
        if (!tile.building && !tile.resource && !tile.crop && !tile.rock && !tile.ruin && !tile.fertilized && !(showStarterFarmGuide && tile.tilled)) continue;

        const px = tx * TILE_SIZE;
        const py = ty * TILE_SIZE;
        const selfRock = hasMountainRock(tile);
        const tHash = tileHash(tx, ty);
        const v6 = tHash % 6;

        // 黄金 180 秒第 1 步视觉引导：未播种时对出生点东南侧湿润灵田绘制柔和脉动金色虚线框
        if (showStarterFarmGuide && tile.tilled && !tile.crop) {
          const sx0 = world.spawnX ?? 44;
          const sy0 = world.spawnY ?? 44;
          if (tx >= sx0 - 1 && tx <= sx0 + 5 && ty >= sy0 && ty <= sy0 + 6) {
            if (tile.watered && !tile.building && !tile.resource) lit?.row(px+16, py+16, p);
            const gPulse = 0.5 + 0.5 * Math.sin(elapsed * 4.5 + tx * 0.7 + ty * 0.9);
            ctx.save();
            ctx.fillStyle = gPulse > 0.5 ? 'rgba(250, 204, 21, 0.22)' : 'rgba(250, 204, 21, 0.13)';
            ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 4);
            ctx.strokeStyle = 'rgba(254, 240, 138, 0.82)';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([4, 3]);
            ctx.lineDashOffset = -elapsed * 11;
            ctx.strokeRect(px + 1.5, py + 1.5, TILE_SIZE - 3, TILE_SIZE - 3);
            const syDot = Math.floor(Math.sin(elapsed * 5 + tx) * 2);
            ctx.fillStyle = '#fef08a';
            ctx.fillRect(px + 14, py + 13 + syDot, 4, 4);
            ctx.fillStyle = '#22c55e';
            ctx.fillRect(px + 15, py + 11 + syDot, 2, 2);
            ctx.restore();
          }
        }

        // v3.4.0 / v3.7.0 已施四类灵肥的田垄：克制 4 点像素灵肥微尘（按基础/催芽/蕴灵/锁水分色，一眼分辨！）
        if (tile.tilled && (tile.fertilized || tile.fertType || tile.crop?.fertilized)) {
          const ft = tile.fertType || 'basic';
          ctx.fillStyle = ft === 'retain' ? '#38bdf8' : (ft === 'speed' ? '#4ade80' : (ft === 'quality' ? '#facc15' : '#fde68a'));
          ctx.fillRect(px + 5, py + 6, 2, 1);
          ctx.fillRect(px + 22, py + 15, 2, 1);
          ctx.fillStyle = ft === 'retain' ? '#bae6fd' : (ft === 'speed' ? '#fbbf24' : (ft === 'quality' ? '#fef08a' : '#86efac'));
          ctx.fillRect(px + 13, py + 23, 2, 1);
          ctx.fillRect(px + 24, py + 25, 1, 1);
        }

        // 农作物（v3.7.0 全 32 种作物 5 阶段生长贴图 0..4 + 复收作物 regrowing 锁定茂盛阶段 3 + 银星/金星品质微芒）
        if (tile.crop) {
          const ratio = tile.crop.growth / Math.max(1, tile.crop.maxGrowth || 1);
          const cropId = typeof tile.crop.id === 'string' ? tile.crop.id : 'rice';
          const hasStage4 = Boolean(this.sprites.crops[`${cropId}_4`]);
          const maxStage = hasStage4 ? 4 : 3;
          const baseStage = ratio >= 1
            ? maxStage
            : (maxStage === 4
              ? (ratio >= 0.72 ? 3 : ratio >= 0.44 ? 2 : ratio >= 0.16 ? 1 : 0)
              : (ratio >= 0.65 ? 2 : ratio >= 0.3 ? 1 : 0));
          const regrowFloor = maxStage === 4 ? 3 : Math.max(1, maxStage - 1);
          const stage = (tile.crop.regrowing && ratio < 1) ? Math.max(regrowFloor, baseStage) : baseStage;
          const isRipe = ratio >= 1 || stage >= maxStage;
          const cropColor = CROPS[cropId]?.color || '#facc15';
          const cSpr = this.sprites.crops[`${cropId}_${stage}`]
            || (this.sprites.getCropSprite ? this.sprites.getCropSprite(cropId, stage, cropColor) : null);

          if (tile.spiritInfused && !isRipe) {
            const infPulse = 0.5 + 0.5 * Math.sin(elapsed * 3.8 + tx * 0.8 + ty);
            ctx.fillStyle = 'rgba(56, 249, 215, 0.12)';
            ctx.fillRect(px + 3, py + 4, TILE_SIZE - 6, TILE_SIZE - 6);
            if (posMod(Math.floor(elapsed * 4) + tx + ty, 4) === 0) {
              ctx.fillStyle = '#a5f3fc';
              ctx.fillRect(px + 8 + posMod(tx * 5, 14), py + 6 - Math.floor(infPulse * 4), 2, 2);
            }
          }
          if (isRipe) {
            const pulse = 0.5 + 0.5 * Math.sin(elapsed * 4.2 + tx * 0.7 + ty * 1.1);
            ctx.fillStyle = pulse > 0.5 ? 'rgba(250, 224, 100, 0.22)' : 'rgba(250, 224, 100, 0.13)';
            ctx.fillRect(px + 2, py + 4, TILE_SIZE - 4, TILE_SIZE - 6);
            ctx.strokeStyle = 'rgba(250, 214, 92, 0.46)';
            ctx.lineWidth = 1;
            ctx.strokeRect(px + 2.5, py + 2.5, TILE_SIZE - 5, TILE_SIZE - 5);
          }
          if (cSpr) {
            // v3.3.0 活体草木弹性摇曳（掠过灵田作物时柔韧弯曲回弹！）
            const cropSwayRaw = Number.isFinite(tile._swayAngle) ? tile._swayAngle : (Number.isFinite(tile.crop?._swayAngle) ? tile.crop._swayAngle : 0);
            if (Math.abs(cropSwayRaw) > 0.004) {
              const angC = Math.max(-0.45, Math.min(0.45, cropSwayRaw));
              ctx.save();
              ctx.translate(px + 16, py + TILE_SIZE - 2);
              ctx.rotate(angC);
              ctx.drawImage(cSpr, -16, -(TILE_SIZE - 2), TILE_SIZE, TILE_SIZE);
              ctx.restore();
            } else {
              ctx.drawImage(cSpr, px, py, TILE_SIZE, TILE_SIZE);
            }
          }
          if (isRipe) {
            const sparkY = Math.floor(Math.sin(elapsed * 5 + tx + ty) * 3);
            if (posMod(Math.floor(elapsed * 4) + tx + ty, 3) !== 0) {
              ctx.fillStyle = '#fef9c3';
              ctx.fillRect(px + 14, py + 2 + sparkY, 3, 3);
              ctx.fillStyle = '#fde047';
              ctx.fillRect(px + 6, py + 6 - sparkY, 2, 2);
            }
            // v3.4.0 银星 / 金星高品质成熟作物：在熟穗右上角轻点一枚 5×5 像素银/金星微芒！
            const rawQual = tile.crop.quality || tile.crop.grade || null;
            const starCount = Number.isFinite(tile.crop.stars) ? tile.crop.stars : 0;
            const isGoldQ = rawQual === 'gold' || rawQual === 2 || starCount >= 2 || (tile.crop.qualityScore >= 0.85);
            const isSilverQ = !isGoldQ && (rawQual === 'silver' || rawQual === 1 || starCount === 1 || (tile.crop.qualityScore >= 0.55) || !!(tile.fertilized || tile.crop.fertilized));
            if (isGoldQ || isSilverQ) {
              const sx = px + 26;
              const sy = py + 5 + Math.round(Math.sin(elapsed * 3.8 + tx * 0.7) * 0.8);
              // 极简暗描边 + 四角像素星芒
              ctx.fillStyle = isGoldQ ? '#3b2406' : '#1e293b';
              ctx.fillRect(sx - 3, sy - 1, 7, 3);
              ctx.fillRect(sx - 1, sy - 3, 3, 7);
              ctx.fillStyle = isGoldQ ? '#facc15' : '#cbd5e1';
              ctx.fillRect(sx - 2, sy, 5, 1);
              ctx.fillRect(sx, sy - 2, 1, 5);
              ctx.fillStyle = isGoldQ ? '#fef9c3' : '#ffffff';
              ctx.fillRect(sx, sy, 1, 1);
            }
          }
        }

        // 动态山岩反馈（静态 2.5D 山岩已烘焙进 512px 区块，此处仅处理正在挖掘抖动/闪白/裂纹/标记态！）
        if (selfRock) {
          const rock = (tile.rock && typeof tile.rock === 'object') ? tile.rock : (tile.resource || {});
          if (rock.shakeTimer > 0) rock.shakeTimer = Math.max(0, rock.shakeTimer - dt);
          if (rock.hitFlash > 0) rock.hitFlash = Math.max(0, rock.hitFlash - dt);
          const shaking = (rock.shakeTimer || 0) > 0;
          const flashing = (rock.hitFlash || 0) > 0;
          const rHp = rock.hp ?? tile.resource?.hp;
          const rMaxHp = rock.maxHp ?? tile.resource?.maxHp;
          const damaged = Number.isFinite(rHp) && Number.isFinite(rMaxHp) && rMaxHp > 0 && rHp < rMaxHp;
          if (shaking || flashing || damaged || rock.markedForMine) {
            const jx = shaking ? Math.round(Math.sin((rock.shakeTimer || 0) * 56) * Math.min(1, rock.shakeTimer / 0.22) * 2.5) : 0;
            if (shaking || flashing) {
              const rType = getRockType(tile);
              const rMask = (hasMountainRock(this._getWorldTileDirect(world, tx, ty - 1, isInf, false)) ? 1 : 0)
                | (hasMountainRock(this._getWorldTileDirect(world, tx + 1, ty, isInf, false)) ? 2 : 0)
                | (hasMountainRock(this._getWorldTileDirect(world, tx, ty + 1, isInf, false)) ? 4 : 0)
                | (hasMountainRock(this._getWorldTileDirect(world, tx - 1, ty, isInf, false)) ? 8 : 0);
              const mSpr = (rMask === 15 && this.sprites.mountains?.[`${rType}_15_${tHash % 4}`])
                || this.sprites.mountains?.[`${rType}_${rMask}`]
                || this.sprites.mountains?.granite_0;
              if (mSpr) {
                ctx.drawImage(mSpr, px + jx, py, TILE_SIZE, TILE_SIZE);
                if (flashing) {
                  this._drawHitFlashSprite(ctx, mSpr, px + jx, py, TILE_SIZE, TILE_SIZE, '#ffffff', Math.min(0.75, (rock.hitFlash / 0.12) * 0.65));
                }
              }
            }
            if (damaged) {
              const dmgFrac = rHp / rMaxHp;
              const cStage = dmgFrac < 0.34 ? 2 : dmgFrac < 0.66 ? 1 : 0;
              const cSpr = this.sprites.fx?.[`rock_crack_${cStage}`];
              if (cSpr) ctx.drawImage(cSpr, px + jx, py, TILE_SIZE, TILE_SIZE);
              this._drawHpBar(ctx, px + 4, py - 4, 24, dmgFrac, '#e9c46a');
            }
            if (rock.markedForMine) {
              ctx.save();
              ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
              ctx.lineWidth = 1.5;
              ctx.setLineDash([4, 3]);
              ctx.strokeRect(px + 2.5, py + 2.5, TILE_SIZE - 5, TILE_SIZE - 5);
              ctx.restore();
            }
          }
        }

        if (world===game.worlds?.surface && game.forestry && !tile.resource && !selfRock) {
          const stage=undergrowth(game,tile);
          const prop=stage && this.sprites.props['woodland_'+stage];
          if (prop) ctx.drawImage(prop,px+16-prop.drawW/2,py+32-prop.drawH,prop.drawW,prop.drawH);
        }
        // 资源点（灵竹、古松、浆果灵草、矿脉与脉动原灵矿 + 接地接触阴影与日照方向影；跳过山体占位绝不重影！）
        if (tile.resource && !selfRock && !tile.resource.isMountainRock && tile.resource.type !== 'mountain_rock') {
          const res = tile.resource;
          if (res.shakeTimer > 0) res.shakeTimer = Math.max(0, res.shakeTimer - dt);
          if (res.hitFlash > 0) res.hitFlash = Math.max(0, res.hitFlash - dt);

          const rType = res.type;
          const isShroom = typeof rType === 'string' && /shroom|mush/i.test(rType);
          const seam = world.layerType === 'cavern' && strata(this.sprites.props,rType,world,tx,ty,tHash,fetchTile);
          const rSpr = seam || (rType === 'spirit_ore'
            ? (this.sprites.props[`spirit_ore_${animFrame4}`] || this.sprites.props.spirit_ore)
            : (treeSprite(this.sprites.props,rType,tx,ty,game.seasonIdx,isOldTree(game,tile)) || (isShroom ? this.sprites.props.wild_shroom : null)));

          if (rType === 'spirit_ore') {
            const pulse = Math.sin(elapsed * 2.2 + tx + ty);
            lightSources.push({ x: px + 16, y: py + 12, r: 58 + 6*pulse, color: 'rgba(56,249,215,0.14)' });
          }

          if (rSpr) {
            // v3.3.1 跨格 44×58 古松 / 40×58 墨竹以格子底部中心为锚点向上自然探出 + 接地接触阴影与日照斜影！
            const isTallProp = rType === 'bamboo' || rType === 'pine' || rType === 'tree' || rType === 'spirit_tree'
              || rType === 'blossom_tree' || rType === 'giant_glow_shroom' || rType === 'obsidian_spire'
              || rType === 'frost_pine' || rType === 'palm_tree' || rType === 'fungus_tree' || rType === 'oak';
            if (aoSprites.tree_ao) {
              if (isTallProp) {
                ctx.drawImage(aoSprites.tree_ao, px - 1, py + 21, 34, 14);
              } else {
                ctx.drawImage(aoSprites.tree_ao, px + 2, py + 22, 28, 12);
              }
            }
            if (!lowFx && (isTallProp || rType === 'berry' || rType === 'berry_bush' || rType === 'wild_herb' || rType === 'herb' || res.vein)) {
              const sRx = isTallProp ? (rType === 'bamboo' ? 16 : 20) : 10.5;
              const sRy = isTallProp ? (rType === 'bamboo' ? 5.8 : 7.4) : 3.6;
              const sxO = Math.floor(px + 16 + Math.max(-10, Math.min(11, sunShadow.dx * (isTallProp ? 0.92 : 0.7))));
              const syO = Math.floor(py + TILE_SIZE - 2 + Math.max(2, sunShadow.dy * 0.52));
              const sAlpha = Math.max(0.16, sunShadow.alpha * (isTallProp ? 0.92 : 0.72));
              if (useGpu) {
                if (isTallProp) {
                  // 外层广幅林荫凉斑 + 内层树冠实影，营造立体松竹树荫层次！
                  this.gpu.pushShadow(sxO + 1, syO + 1, sRx * 1.32, sRy * 1.28, sAlpha * 0.42, { rotation: 0.18 });
                }
                this.gpu.pushShadow(sxO, syO, sRx, sRy, sAlpha, { rotation: 0.22 });
              } else {
                ctx.save();
                if (isTallProp) {
                  ctx.fillStyle = `rgba(10, 24, 24, ${(sAlpha * 0.36).toFixed(2)})`;
                  ctx.beginPath();
                  ctx.ellipse(sxO + 1, syO + 1, sRx * 1.34, sRy * 1.28, 0.18, 0, Math.PI * 2);
                  ctx.fill();
                }
                ctx.fillStyle = `rgba(9, 20, 22, ${(sAlpha * 0.78).toFixed(2)})`;
                ctx.beginPath();
                ctx.ellipse(sxO, syO, sRx, sRy, 0.22, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
              }
            }

            if (isTallProp) {
              // 跨格高挑古松/翠竹并入 Layer 2 Y 轴排序：角色走树前稳居前方、绕树后自然钻入枝冠下并微透显形！
              yTallProps.push({
                y: py + TILE_SIZE - 4,
                kind: 'tall_prop',
                tile,
                res,
                rType,
                rSpr,
                tx,
                ty,
                px,
                py,
              });
            } else {
              const w = rSpr.drawW || rSpr.width;
              const h = rSpr.drawH || rSpr.height;
              const dx = snapWorldCoord(px + (TILE_SIZE - w) / 2, rSpr);
              const dy = snapWorldCoord(py + TILE_SIZE - h + (seam ? 2 : 0), rSpr);
              const shaking = res.shakeTimer > 0;
              const flashing = res.hitFlash > 0;
              const physSway = Number.isFinite(tile._swayAngle) ? tile._swayAngle : (Number.isFinite(res._swayAngle) ? res._swayAngle : 0);

              if (shaking || flashing) {
                const s = Math.min(1, (res.shakeTimer || 0) / 0.26);
                const osc = Math.sin((res.shakeTimer || 0) * 52) * s;
                const jx = shaking ? Math.round(osc * 4) : 0;
                const jy = shaking ? Math.round(Math.abs(osc) * 1.5) : 0;
                ctx.save();
                ctx.drawImage(rSpr, dx + jx, dy + jy, w, h);
                if (flashing) {
                  this._drawHitFlashSprite(ctx, rSpr, dx + jx, dy + jy, w, h, '#ffffff', Math.min(0.85, (res.hitFlash / 0.12) * 0.78));
                }
                ctx.restore();
                if (rSpr._emissiveCanvas) this._enqueueEmissive(rSpr, dx + jx, dy + jy, w, h, 1);
              } else if (Math.abs(physSway) > 0.004) {
                const swayAng = Math.max(-0.48, Math.min(0.48, physSway));
                ctx.save();
                ctx.translate(px + 16, py + TILE_SIZE);
                ctx.rotate(swayAng);
                ctx.drawImage(rSpr, dx - (px + 16), dy - (py + TILE_SIZE), w, h);
                ctx.restore();
                if (rSpr._emissiveCanvas) this._enqueueEmissive(rSpr, dx - (px + 16), dy - (py + TILE_SIZE), w, h, 1, swayAng, px + 16, py + TILE_SIZE);
              } else {
                ctx.drawImage(rSpr, dx, dy, w, h);
                if (rSpr._emissiveCanvas) this._enqueueEmissive(rSpr, dx, dy, w, h, 1);
              }
            }
          }

          if (!seam && tile.resource.vein && posMod(animFrame4 + tx + ty, 4) === 0) {
            ctx.fillStyle = rType === 'spirit_ore' ? '#a5f3fc' : '#fde047';
            ctx.fillRect(px + 11, py + 9, 3, 3);
          } else if ((tile.resource.forage || isShroom) && posMod(animFrame4 + tx + ty, 3) === 0) {
            ctx.fillStyle = isShroom ? '#fef08a' : (rType === 'wild_herb' ? '#38f9d7' : '#fda4af');
            ctx.fillRect(px + 13, py + 5, 2, 2);
          }
          if (tile.resource.hp < tile.resource.maxHp && !FELLABLE_TREE_TYPES.has(rType)) {
            this._drawHpBar(ctx, px + 4, py - 4, 24, tile.resource.hp / tile.resource.maxHp, '#e9c46a');
          }
          // 矿脉接近枯竭时才闪烁角标，井下小矿不沿用地表警戒线。
          if (tile.resource.vein && typeof tile.resource.reserves === 'number' && tile.resource.reserves <= (world.seamVersion === 1 ? 4 : 29) && animFrame2 === 0) {
            ctx.fillStyle = '#f97316';
            ctx.fillRect(px + TILE_SIZE - 6, py + 2, 4, 4);
          }
        }

        // 现代废墟 POI（兼容多格可走入室内货架家具 + 旧版单格独立废墟）
        if (tile.ruin) {
          const isUnlooted = !tile.ruin.looted;
          if (tile.ruin.interior) {
            // 室内可搜刮家具货架 (32×32 贴合室内地砖)
            let shKey = 'shelf_mart';
            if (tile.ruin.kind === 'ruin_pharm' || tile.ruin.kind === 'shelf_pharm') shKey = 'shelf_pharm';
            else if (tile.ruin.kind === 'ruin_hardware' || tile.ruin.kind === 'shelf_hardware') shKey = 'shelf_hardware';
            else if (tile.ruin.kind === 'ruin_lab' || tile.ruin.kind === 'shelf_lab') shKey = 'shelf_lab';
            const shSpr = tile.ruin.looted
              ? (this.sprites.props.shelf_empty || this.sprites.props.ruin_looted)
              : (this.sprites.props[shKey] || this.sprites.props.shelf_mart);

            if (isUnlooted) {
              const glow = 0.5 + 0.5 * Math.sin(elapsed * 3.8 + tx * 0.9 + ty);
              const neonCol = shKey === 'shelf_pharm' ? '239,68,68'
                : shKey === 'shelf_hardware' ? '245,158,11'
                : shKey === 'shelf_mart' ? '34,197,94'
                : '56,249,215';
              ctx.fillStyle = `rgba(${neonCol}, ${(0.10 + glow * 0.12).toFixed(3)})`;
              ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 4);
              lightSources.push({ x: px + 16, y: py + 16, r: 62, color: `rgba(${neonCol},0.14)` });
            }
            if (shSpr) {
              ctx.drawImage(shSpr, px, py, TILE_SIZE, TILE_SIZE);
              if (shSpr._emissiveCanvas) this._enqueueEmissive(shSpr, px, py, TILE_SIZE, TILE_SIZE, 1);
            }

            // v3.1 室内货架仅在极近或鼠标悬停时轻显极简短签，告别文字汤！
            if (isUnlooted && this._shouldShowWorldLabel(game, px + 16, py + 16, { nearTiles: 3.2, hoverTiles: 2.2 })) {
              const bob = Math.floor(Math.sin(elapsed * 4 + tx) * 1.5);
              const cleanName = (tile.ruin.name || '货架').replace(/^废墟[·•・\-\s]*/, '').slice(0, 6);
              const label = `[F] ${cleanName}`;
              ctx.font = 'bold 9px Microsoft YaHei';
              ctx.textAlign = 'center';
              const pillW = Math.ceil(ctx.measureText(label).width) + 8;
              const pillX = Math.floor(px + 16 - pillW / 2);
              const pillY = py - 15 + bob;
              ctx.fillStyle = 'rgba(24, 18, 14, 0.90)';
              ctx.fillRect(pillX, pillY, pillW, 12);
              ctx.strokeStyle = '#57c4ad';
              ctx.lineWidth = 1;
              ctx.strokeRect(pillX + 0.5, pillY + 0.5, pillW - 1, 11);
              ctx.fillStyle = '#7de8d2';
              ctx.fillText(label, px + 16, pillY + 9);
            }
          } else {
            // 兼容旧存档单格现代废墟建筑 (40×40)
            if (isUnlooted) {
              const glow = 0.5 + 0.5 * Math.sin(elapsed * 3.6 + tx * 0.9);
              const neonCol = tile.ruin.kind === 'ruin_pharm' ? '239,68,68'
                : tile.ruin.kind === 'ruin_hardware' ? '245,158,11'
                : tile.ruin.kind === 'ruin_mart' ? '34,197,94'
                : '56,249,215';
              ctx.fillStyle = `rgba(${neonCol}, ${(0.12 + glow * 0.14).toFixed(3)})`;
              ctx.fillRect(px - 6, py - 8, 44, 42);
              ctx.strokeStyle = `rgba(${neonCol}, ${(0.45 + glow * 0.4).toFixed(3)})`;
              ctx.lineWidth = 1.5;
              ctx.strokeRect(px - 5.5, py - 7.5, 43, 41);

              lightSources.push({ x: px + 16, y: py + 12, r: 95, color: `rgba(${neonCol},0.16)` });
            }

            const rSpr = tile.ruin.looted
              ? this.sprites.props.ruin_looted
              : (this.sprites.props[tile.ruin.kind] || this.sprites.props.ruin_mart);
            if (rSpr) {
              ctx.drawImage(rSpr, px - 4, py - 8, 40, 40);
            }

            // v3.1 单格废墟默认隐藏悬浮字，仅在鼠标悬停 2.5 格或走近 4.5 格时轻显极简短名！
            if (isUnlooted && this._shouldShowWorldLabel(game, px + 16, py + 16, { nearTiles: 4.5, hoverTiles: 2.5 })) {
              const bob = Math.floor(Math.sin(elapsed * 4 + tx) * 1.5);
              const cleanName = ((tile.ruin.name || '废墟').replace(/^废墟[·•・\-\s]*/, '') || '废墟').slice(0, 6);
              const label = `[F] ${cleanName}`;
              ctx.font = 'bold 9px Microsoft YaHei';
              ctx.textAlign = 'center';
              const pillW = Math.ceil(ctx.measureText(label).width) + 10;
              const pillX = Math.floor(px + 16 - pillW / 2);
              const pillY = py - 24 + bob;
              ctx.fillStyle = 'rgba(24, 18, 14, 0.90)';
              ctx.fillRect(pillX, pillY, pillW, 13);
              ctx.strokeStyle = '#57c4ad';
              ctx.lineWidth = 1;
              ctx.strokeRect(pillX + 0.5, pillY + 0.5, pillW - 1, 12);
              ctx.fillStyle = '#7de8d2';
              ctx.fillText(label, px + 16, pillY + 10);
            }
          }
        }

        // 建筑、施工蓝图与天工自动化传送带（v3.3.1 真多格建筑仅在主锚点渲染一次，副占位格 buildingPartOf 自动跳过！）
        if (tile.building && !tile.buildingPartOf) {
          const b = tile.building;
          const bDef = BUILDINGS[b.id];
          const isBlueprint = !!b.blueprint;
          const fp = resolveBuildingFootprint(b.id, b);
          const bW = fp.w;
          const bH = fp.h;
          const isMultiTile = bW > 1 || bH > 1;
          const fpW = bW * TILE_SIZE;
          const fpH = bH * TILE_SIZE;
          const centerX = px + fpW * 0.5;
          const centerY = py + fpH * 0.5;
          const footBottomY = py + fpH;
          const basket=game.activeLayer==='surface' && b.id==='storage_chest' && binAt(game,tile);
          const workshop = isWorkshopMachine(b.id);
          const inProduction = workshop && machineWorking(b, poweredIndustry, tile);
          if (!isBlueprint && !b.dormant && this._coveredRooms?.size && (inProduction || b.artisan || b.opStatus==='running')) {
            const room=world._roomByTile?.get?.(tx+','+ty);
            if (this._coveredRooms.has(room)) {
              const jobs=this._roofWork??=new Map();
              if (!jobs.has(room)) jobs.set(room,[]);
              const job=b.artisan;
              const item=job?.outputId || (b.id==='alchemy_stove' ? b.billOutput : null);
              const progress=job ? job.progress/job.duration : b.workProgress;
              const tick=job?.ready?12:Math.floor(Math.min(11,Math.max(0,(progress||0)*12)));
              const transport=job?.ready && game.orchardWorks?.lines?.[tx+','+ty]?.plan?.bin &&
                game.logisticsDrones?.some(d=>d.workshopTrip?.delivery && d.workshopTrip.stage>0 && d.workshopTrip.station===tx+','+ty);
              if (!transport) jobs.get(room).push({x:tx,y:ty,item,tick,fire:inProduction});
            }
          }

          if (isBlueprint) {
            // 门人自动施工蓝图：支持 1×1 与 2×2 / 3×2 / 3×3 真多格建筑完整占地虚影 + 蓝金虚线围栏 + 实时施工进度条
            const bpSpr = buildingPreview(this.sprites, b.id, world.operation ? null : lit, b, fpW, fpH);
            const isLegacy1x1Palace = (b.id === 'sect_palace' || b.id === 'palace') && !isMultiTile;
            const bw = bpSpr?.drawW || (isMultiTile ? (bpSpr ? bpSpr.width : fpW) : (isLegacy1x1Palace ? 56 : (bpSpr ? bpSpr.width : TILE_SIZE)));
            const bh = bpSpr?.drawH || (isMultiTile ? (bpSpr ? bpSpr.height : fpH) : (isLegacy1x1Palace ? 56 : (bpSpr ? bpSpr.height : TILE_SIZE)));
            const dx = Math.floor(px + (fpW - bw) / 2);
            const dy = Math.floor(isLegacy1x1Palace ? (py + TILE_SIZE - 52) : (footBottomY - bh));

            ctx.save();
            ctx.fillStyle = 'rgba(56, 249, 215, 0.14)';
            ctx.fillRect(px + 1, py + 1, fpW - 2, fpH - 2);
            if (bpSpr) {
              ctx.globalAlpha = 0.52;
              ctx.drawImage(bpSpr, dx, dy, bw, bh);
              ctx.globalAlpha = 1;
            }
            // 动态蓝金施工虚线框与四角木桩
            ctx.strokeStyle = '#38f9d7';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([4, 3]);
            ctx.lineDashOffset = -elapsed * 14;
            ctx.strokeRect(px + 1.5, py + 1.5, fpW - 3, fpH - 3);
            ctx.setLineDash([]);
            ctx.fillStyle = '#e9c46a';
            ctx.fillRect(px, py, 3, 3);
            ctx.fillRect(px + fpW - 3, py, 3, 3);
            ctx.fillRect(px, py + fpH - 3, 3, 3);
            ctx.fillRect(px + fpW - 3, py + fpH - 3, 3, 3);
            ctx.restore();

            // 实时施工进度条 (b.buildProgress / 100)
            const bpRatio = Math.max(0, Math.min(1, (b.buildProgress || 0) / 100));
            this._drawPixelProgressBar(ctx, px + 3, footBottomY - 6, fpW - 6, bpRatio, bpRatio > 0.6 ? '#38f9d7' : '#facc15');
            if (bpRatio > 0.01 && animFrame2 === 0) {
              ctx.fillStyle = '#fef08a';
              ctx.fillRect(Math.floor(centerX) - 2, py + 6, 3, 3);
            }
          } else if (b.id === 'belt') {
            drawBelt(ctx, this.sprites, world, tile, px, py, beltDistance, poweredIndustry, fetchTile, beltPaint);
          } else {
            // 选取多帧动画贴图
            let bSpr = null;
            if (b.id === 'campfire') {
              bSpr = this.sprites.buildings[`campfire_${animFrame4}`] || this.sprites.buildings.campfire_0;
            } else if (b.id==='mine_shaft' && tramMoving(tram) &&
                (game.activeLayer==='surface' ? (tx===tram.rx && ty===tram.ry) :
                 game.activeLayer==='cavern' && tx===world.spawnX && ty===world.spawnY)) {
              bSpr=this.sprites.buildings['hoist_'+(lowFx?0:Math.floor(elapsed*8)%8)] || this.sprites.buildings.mine_shaft;
            } else if (b.id === 'surface_shipyard' || b.id === 'solar_bagua') {
              const frame = b.id === 'surface_shipyard' ? (poweredOn ? animFrame4 : 0) : animFrame2;
              const hangar = game.starportIndustry;
              if (b.id === 'surface_shipyard' && hangar?.fleet?.length) {
                bSpr = drydockSprite(hangar.activeDrydockBlueprint, frame);
              }
              bSpr ||= this.sprites.buildings[b.id + '_' + frame] || this.sprites.buildings[b.id];
            } else if (b.id === 'wind_gen') {
              bSpr = (b.dormant && this.sprites.buildings.wind_gen_dormant) ||
                this.sprites.buildings[`wind_gen_${b.dormant ? 0 : windFrame}`] || this.sprites.buildings.wind_gen;
            } else if (b.id === 'arrow_turret') {
              bSpr = this.sprites.buildings[arbalestFrame(b,game.overclockTimer>0)] || this.sprites.buildings.arrow_turret;
            } else if (b.id === 'tesla_turret') {
              const f = !b.dormant && (b.hostile || (game.power?.poweredDefense ?? poweredOn)) ? animFrame4 : 'idle';
              bSpr = this.sprites.buildings[`tesla_turret_${f}`] || this.sprites.buildings.tesla_turret;
            } else if (b.id === 'spirit_reactor') {
              bSpr = this.sprites.buildings[`spirit_reactor_${animFrame4}`] || this.sprites.buildings.spirit_reactor;
            } else if (b.id === 'spirit_pillar') {
              const f = poweredOn ? animFrame4 : 0;
              bSpr = this.sprites.buildings[`spirit_pillar_${f}`] || this.sprites.buildings.spirit_pillar;
            } else if (workshop) {
              bSpr = machineSprite(this.sprites.buildings, b, elapsed, inProduction, lowFx);
            } else if (b.id === 'drone_hub') {
              const f = poweredOn && !b.dormant && b.opStatus !== 'no_power' ? Math.floor(clock*8) % 8 : 'dormant';
              bSpr = this.sprites.buildings['drone_hub_'+f] || this.sprites.buildings.drone_hub;
            } else if (b.id === 'research_bench') {
              const f = game.research?.activeTechId && !b.dormant ? [0,1,2,3,2,1][Math.floor(clock*6) % 6] : 0;
              bSpr = this.sprites.buildings['research_bench_'+f] || this.sprites.buildings.research_bench;
            } else if ((b.id === 'storage_chest' || b.id === 'grand_warehouse') && !b.townOwned && !b.hostile) {
              if (this._shelvesGame !== game || this._shelvesStock !== game.coreOverhaul ||
                  Math.abs(elapsed - this._shelvesTime) > 0.28) {
                const {ratio} = warehouseCounts(game);
                this._shelvesGame = game;
                this._shelvesStock = game.coreOverhaul;
                this._shelvesTime = elapsed;
                this._shelvesFill = Math.min(4,Math.max(0,Math.ceil(ratio * 4)));
              }
              bSpr = this.sprites.buildings[b.id+'_'+this._shelvesFill] || this.sprites.buildings[b.id];
              if (basket) bSpr=this.sprites.props?.street_prop_baskets||bSpr;
            } else if (b.id === 'med_bed') {
              bSpr = this.sprites.buildings[`med_bed_${animFrame2}`] || this.sprites.buildings.med_bed;
            } else if (b.id === 'auto_door' || b.id === 'wood_door') {
              const doorOpen = this._isAutoDoorOpen(game, b, px + 16, py + 16);
              bSpr = doorOpen
                ? (this.sprites.buildings[b.id+'_open'] || this.sprites.buildings[b.id])
                : this.sprites.buildings[b.id];
            } else if (b.id === 'tomb_chest') {
              bSpr = (b.opened || b.looted)
                ? (this.sprites.buildings.tomb_chest_open || this.sprites.buildings.tomb_chest)
                : this.sprites.buildings.tomb_chest;
            } else if (b.id === 'pass_gatehouse') {
              bSpr = this.sprites.buildings[`pass_gatehouse_${animFrame4}`] || this.sprites.buildings.pass_gatehouse;
            } else if (b.id === 'warning_bell') {
              const activeSiege = game.passSiege?.activeSiege || null;
              let bellPassId = b.passId || null;
              if (!bellPassId && world) {
                const dxB = tx - (world.spawnX ?? 44);
                const dyB = ty - (world.spawnY ?? 44);
                bellPassId = Math.abs(dxB) >= Math.abs(dyB)
                  ? (dxB >= 0 ? 'east' : 'west')
                  : (dyB >= 0 ? 'south' : 'north');
              }
              const siegeAlertHere = !!(
                (activeSiege && activeSiege.passId === bellPassId && (activeSiege.phase === 'warning' || activeSiege.phase === 'muster' || activeSiege.phase === 'assault')) ||
                (bellPassId === 'south' && (game.passSiege?.southPassSlice?.status === 'combat' || game.passSiege?.southPassSlice?.status === 'awaiting_choice'))
              );
              const bellRinging = !!((b.ringTimer || 0) > 0 || b.ringing || b.alertActive || siegeAlertHere);
              const bf = bellRinging ? posMod(Math.floor(elapsed * 12), 4) : animFrame4;
              bSpr = this.sprites.buildings[`warning_bell_${bf}`] || this.sprites.buildings.warning_bell;
            } else if (b.id === 'resonance_furnace') {
              const isOverclock = b.mode === 'overclock' || !!b.overclocked || b.furnaceMode === 'overclock';
              const rf = poweredOn ? animFrame4 : 0;
              bSpr = isOverclock
                ? (this.sprites.buildings[`resonance_furnace_overclock_${rf}`] || this.sprites.buildings.resonance_furnace)
                : (this.sprites.buildings[`resonance_furnace_${rf}`] || this.sprites.buildings.resonance_furnace);
            } else if (b.id === 'memorial_stele') {
              bSpr = this.sprites.buildings[`memorial_stele_${animFrame4}`] || this.sprites.buildings.memorial_stele;
            } else if (b.id === 'brick_wall' || b.id === 'stone_wall' || b.id === 'wood_wall') {
              // 16-Bitmask 2.5D 无缝连片青砖阵法厚墙（仅实际城墙格按需查四邻！）
              const bwMask = (isSolidWallNeighbor(this._getWorldTileDirect(world, tx, ty - 1, isInf, false)) ? 1 : 0)
                | (isSolidWallNeighbor(this._getWorldTileDirect(world, tx + 1, ty, isInf, false)) ? 2 : 0)
                | (isSolidWallNeighbor(this._getWorldTileDirect(world, tx, ty + 1, isInf, false)) ? 4 : 0)
                | (isSolidWallNeighbor(this._getWorldTileDirect(world, tx - 1, ty, isInf, false)) ? 8 : 0);
              bSpr = b.id === 'wood_wall' ? this.sprites.buildings['wood_wall_joint_'+bwMask+'a'] || this.sprites.buildings.wood_wall
                : b.id === 'stone_wall'
                ? this.sprites.buildings[`stone_wall_link_${bwMask}a`] || this.sprites.buildings.stone_wall
                : this.sprites.walls?.[`brick_wall_${bwMask}`] || this.sprites.buildings.brick_wall;
            } else if (b.id === 'wood_fence' || b.id === 'ranch_fence') {
              // v3.3.1 / v3.8.0 16-Bitmask 自动咬合牧场围栏（灵木护栏 / 木制牧栏）
              const fwMask = (isFenceConnectNeighbor(this._getWorldTileDirect(world, tx, ty - 1, isInf, false)) ? 1 : 0)
                | (isFenceConnectNeighbor(this._getWorldTileDirect(world, tx + 1, ty, isInf, false)) ? 2 : 0)
                | (isFenceConnectNeighbor(this._getWorldTileDirect(world, tx, ty + 1, isInf, false)) ? 4 : 0)
                | (isFenceConnectNeighbor(this._getWorldTileDirect(world, tx - 1, ty, isInf, false)) ? 8 : 0);
              bSpr = this.sprites.walls?.[`${b.id}_${fwMask}`] || this.sprites.buildings[b.id];
            } else if (b.id === 'array_pillar') {
              bSpr = this.sprites.buildings[`array_pillar_${animFrame4}`] || this.sprites.buildings.array_pillar;
            } else if (b.id === 'spirit_sluice') {
              const sluiceOpen = !(b.closed || b.open === false);
              bSpr = sluiceOpen
                ? (this.sprites.buildings.spirit_sluice_open || this.sprites.buildings.spirit_sluice)
                : (this.sprites.buildings.spirit_sluice_closed || this.sprites.buildings.spirit_sluice);
            } else if (b.id === 'ferment_barrel') {
              const brewing = !!(b.inputItem || b.brewing || (b.workProgress || 0) > 0.01);
              bSpr = this.sprites.buildings[`ferment_barrel_${brewing ? animFrame2 : 0}`] || this.sprites.buildings.ferment_barrel;
            } else if (b.id === 'alchemy_hall') {
              bSpr = this.sprites.buildings[`alchemy_hall_${animFrame2}`] || this.sprites.buildings.alchemy_hall;
            } else if (b.id === 'spirit_arena') {
              bSpr = this.sprites.buildings[`spirit_arena_${animFrame2}`] || this.sprites.buildings.spirit_arena;
            } else if (b.id === 'armory') {
              bSpr = this.sprites.buildings?.armory
                || (this.sprites.getBuildingSprite ? this.sprites.getBuildingSprite('armory', animFrame4, false) : null);
            } else if (b.id === 'drawbridge') {
              bSpr = b.raised
                ? (this.sprites.buildings.drawbridge_raised || this.sprites.buildings.drawbridge)
                : this.sprites.buildings.drawbridge;
            } else if (b.id === 'mech_lever') {
              bSpr = b.pulled
                ? (this.sprites.buildings.mech_lever_on || this.sprites.buildings.mech_lever)
                : this.sprites.buildings.mech_lever;
              const links = Array.isArray(b.linkedTargets) ? b.linkedTargets : (b.linkedTarget ? [b.linkedTarget] : []);
              const isSelectedLever = game.colonyHud?.state?.selectedEntity?.ref === b || (game.hoverTile?.tx === tx && game.hoverTile?.ty === ty);
              if (links.length > 0 && isSelectedLever) {
                ctx.save();
                ctx.strokeStyle = 'rgba(200, 164, 100, 0.72)';
                ctx.lineWidth = 1.5;
                ctx.setLineDash([4, 3]);
                for (const lt of links) {
                  if (!lt || !Number.isFinite(lt.tx) || !Number.isFinite(lt.ty)) continue;
                  ctx.beginPath();
                  ctx.moveTo(centerX, centerY);
                  ctx.lineTo((lt.tx + 0.5) * TILE_SIZE, (lt.ty + 0.5) * TILE_SIZE);
                  ctx.stroke();
                }
                ctx.restore();
              }
            } else if (b.id === 'magma_smelter' || b.id === 'magma_forge') {
              bSpr = this.sprites.buildings[b.id];
              lightSources.push({ x: centerX, y: centerY, r: b.id === 'magma_forge' ? 115 : 85, color: 'rgba(249,115,22,0.22)' });
            } else if (b.id === 'stone_floor') {
              bSpr = this.sprites.tiles[`stone_floor_${v6}`] || this.sprites.tiles.stone_floor || this.sprites.buildings.stone_floor;
            } else if (b.id === 'alchemy_stove' && (lowFx || reducedFlash || b.dormant)) {
              bSpr = this.sprites.buildings.alchemy_stove;
            } else if (this.sprites.getBuildingSprite) {
              bSpr = this.sprites.getBuildingSprite(b.id, animFrame4, bDef?.cat === 'wonder');
            } else {
              bSpr = this.sprites.buildings[b.id];
            }

            // 太初宗门大殿：登座统筹时的璀璨宗主金辉光环（兼容 3×3 真多格与老存档 1×1！）
            if (world.operation) bSpr = siegeDefenseSprite(world,tile,this.sprites) || bSpr;
            // Only replace the drawing. Keep the original for towns, enemies, older
            // footprints or absent art. Working frames follow the existing power/job flags.
            if (lit && bSpr && !world.operation && !b.hostile && !b.townOwned) {
              const resonant = b.id === 'resonance_furnace';
              const hot = resonant && (b.mode === 'overclock' || b.overclocked || b.furnaceMode === 'overclock');
              const busy = !b.dormant && b.opStatus !== 'no_power' && (inProduction ||
                (resonant && machineWorking(b, poweredIndustry, tile)) ||
                (b.id === 'spirit_reactor' && b.hp > 0) ||
                (b.id === 'spirit_pillar' && poweredOn && b.hp > 0) ||
                (b.id === 'drone_hub' && poweredOn) ||
                (b.id === 'hi_tech_research_bench' && poweredOn && game.research?.activeTechId));
              const phase = !busy ? 0 : lowFx || reducedFlash ? 1 : 1 + (Math.floor(clock * 6) & 3);
              bSpr = lit.fixture(this.sprites.buildings, hot ? 'resonance_furnace_overclock' : b.id, fpW, fpH, phase) || bSpr;
            }
            const isPalace = b.id === 'sect_palace' || b.id === 'palace';
            const isLegacy1x1Palace = isPalace && !isMultiTile;
            const seatedHere = isPalace && !!game.player?.seatedAtPalace;
            if (seatedHere) {
              const sPulse = 0.5 + 0.5 * Math.sin(elapsed * 3.6);
              const auraR = isMultiTile ? 56 : 34;
              ctx.save();
              ctx.fillStyle = `rgba(233, 196, 106, ${(0.10 + sPulse * 0.12).toFixed(3)})`;
              ctx.beginPath();
              ctx.arc(centerX, centerY, auraR + sPulse * 4, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = `rgba(250, 204, 21, ${(0.55 + sPulse * 0.4).toFixed(3)})`;
              ctx.lineWidth = 2.5;
              ctx.beginPath();
              ctx.arc(centerX, centerY, auraR - 2 + sPulse * 3, 0, Math.PI * 2);
              ctx.stroke();
              ctx.strokeStyle = `rgba(56, 249, 215, ${(0.35 + sPulse * 0.35).toFixed(3)})`;
              ctx.lineWidth = 1.5;
              ctx.beginPath();
              ctx.arc(centerX, centerY, auraR + 3 + sPulse * 2, 0, Math.PI * 2);
              ctx.stroke();
              // 旋转金色宗主星尘
              for (let k = 0; k < 4; k++) {
                const a = elapsed * 1.6 + (k * Math.PI) / 2;
                ctx.fillStyle = k % 2 === 0 ? '#fef08a' : '#38f9d7';
                ctx.fillRect(Math.floor(centerX + Math.cos(a) * (auraR + 1)) - 1, Math.floor(centerY + Math.sin(a) * (auraR * 0.72)) - 1, 3, 3);
              }
              ctx.restore();
            } else if (bDef?.cat === 'wonder' || b.id === 'wonder_taiji' || b.id === 'wonder_stargate') {
              const wPulse = 0.5 + 0.5 * Math.sin(elapsed * 2.8);
              ctx.strokeStyle = b.id === 'wonder_stargate'
                ? `rgba(192, 132, 252, ${(0.35 + wPulse * 0.4).toFixed(3)})`
                : `rgba(233, 196, 106, ${(0.35 + wPulse * 0.4).toFixed(3)})`;
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.arc(centerX, centerY, 28 + wPulse * 3, 0, Math.PI * 2);
              ctx.stroke();
            }

            if (b.id === 'wood_wall' && !b.blueprint && game.activeLayer==='surface') {
              bSpr=roomWallSkin(world,this._coveredRooms,tx,ty,bSpr,this.sprites.buildings);
            }
            if ((b.id === 'wood_door'||b.id==='auto_door') && !b.blueprint && game.activeLayer==='surface') {
              (this._roomEntrances ??= []).push(tx,ty);
            }
            if (bSpr) {
              const bw = bSpr.drawW || (isMultiTile ? bSpr.width : (isLegacy1x1Palace ? 56 : bSpr.width));
              const bh = bSpr.drawH || (isMultiTile ? bSpr.height : (isLegacy1x1Palace ? 56 : bSpr.height));
              const drawX = snapWorldCoord(px + (fpW - bw) / 2, bSpr);
              const drawY = snapWorldCoord(isLegacy1x1Palace ? (py + TILE_SIZE - 52) : (footBottomY - bh), bSpr);

              // 建筑贴地接触阴影 (Contact AO) 与柔和羽化日照斜影（彻底告别生硬黑方块，支持 2×2 / 3×2 / 3×3 多格大殿！）
              if (!isFlatFloorBuilding(b.id) && b.id !== 'brick_wall' && b.id !== 'stone_wall' && b.id !== 'wood_fence' && b.id !== 'ranch_fence') {
                if (!lowFx) {
                  const shRx = Math.round(Math.max(bw, fpW) * 0.48);
                  const shRy = isMultiTile ? 11.5 : (isPalace || bw >= 44 ? 9.5 : 6.2);
                  const shCx = Math.floor(px + fpW * 0.5 + sunShadow.dx * (isMultiTile ? 0.90 : 0.76));
                  const shCy = Math.floor(footBottomY - 1 + sunShadow.dy * 0.48);
                  const shAlpha = Math.min(0.32, sunShadow.alpha * 0.88);
                  if (useGpu) {
                    this.gpu.pushShadow(shCx, shCy, shRx * 1.08, shRy * 1.12, shAlpha * 0.55, { rotation: 0.08 });
                    this.gpu.pushShadow(shCx, shCy, shRx * 0.84, shRy * 0.78, shAlpha * 0.72, { rotation: 0.06 });
                  } else {
                    ctx.save();
                    ctx.fillStyle = `rgba(10, 19, 24, ${(shAlpha * 0.46).toFixed(2)})`;
                    ctx.beginPath();
                    ctx.ellipse(shCx, shCy, shRx * 1.08, shRy * 1.12, 0.08, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.fillStyle = `rgba(8, 16, 22, ${(shAlpha * 0.62).toFixed(2)})`;
                    ctx.beginPath();
                    ctx.ellipse(shCx, shCy, shRx * 0.82, shRy * 0.76, 0.06, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.restore();
                  }
                }
                const aoSpr = (isMultiTile || isPalace || bw >= 44) ? aoSprites.building_48 : aoSprites.building_32;
                if (aoSpr) {
                  const aoW = isMultiTile ? (fpW + 8) : aoSpr.width;
                  const aoH = isMultiTile ? Math.max(18, Math.round(aoSpr.height * 1.15)) : aoSpr.height;
                  ctx.drawImage(aoSpr, Math.floor(px + (fpW - aoW) / 2), footBottomY - aoH + 4, aoW, aoH);
                }
              }

              if (b.id==='stone_wall' && bSpr.height===64) {
                ctx.drawImage(bSpr,0,0,bSpr.width,63,drawX,drawY,bw,bh);
              } else ctx.drawImage(bSpr, drawX, drawY, bw, bh);
              if (!b.dormant && bSpr._emissiveCanvas) {
                if (!this._coveredRooms?.size || !this._coveredRooms.has(world._roomByTile?.get?.(tx+','+ty))) {
                  this._enqueueEmissive(bSpr, drawX, drawY, bw, bh, 1);
                }
              }
              if (!b.dormant && bSpr.lamplights && this._frameDarkness>.03) {
                const wick=this.sprites.props?.siege_quarter_wick;
                for(const [x,y] of bSpr.lamplights) {
                  const lx=drawX+x/2,ly=drawY+y/2;
                  if(wick?._emissiveCanvas)this._enqueueEmissive(wick,lx-8,ly-10.5,16,16,1);
                  lightSources.push({x:lx,y:ly,r:34,color:'rgba(255,148,62,0.18)'});
                }
              }
              // v2.8/v2.9 冬季屋檐微覆薄雪（篝火/熔炉/聚灵炉/地脉共鸣炉暖热不积雪，飞檐青瓦覆霜洁雅！）
              if (
                isSnowingNow && !lowFx && !workshop &&
                b.id !== 'campfire' && b.id !== 'spirit_reactor' && b.id !== 'resonance_furnace' &&
                b.id !== 'stone_floor' && b.id !== 'auto_door' && b.id !== 'training_dummy' && b.id !== 'tomb_chest' &&
                b.id !== 'spirit_arena' && b.id !== 'wood_fence' && b.id !== 'ranch_fence' && b.id !== 'feeding_trough' && b.id !== 'feed_trough' && b.id !== 'array_pillar'
              ) {
                this._drawWinterRoofSnow(ctx, drawX, drawY, bw, bh, b.id, tx, ty);
              }
            } else if (b.id === 'armory') {
              // v3.5.0 2×2 宗门军械库精致矢量像素兜底（绝不出现缺图黑块）
              this._drawArmoryFallback(ctx, px, py, fpW, fpH, elapsed);
            }

            if (CoreRegistry.hasBuildingBehavior(b.id)) {
              CoreRegistry.renderRegisteredBuildingOverlay(ctx, game, {
                world,
                tile,
                building: b,
                tx,
                ty,
                px,
                py,
                fpW,
                fpH,
                centerX,
                centerY,
                footBottomY,
                elapsed,
                poweredOn,
                lowFx,
              });
            }

            // v2.9 镇山关楼：直连 Formation.getGatehouseDefenseState 联网关口能量护盾弧光 + 护山大阵共鸣金环 + 守将战旗！
            if (b.id === 'pass_gatehouse') {
              let gPassId = b.passId || null;
              if (!gPassId && world) {
                const dxP = tx - (world.spawnX ?? 44);
                const dyP = ty - (world.spawnY ?? 44);
                gPassId = Math.abs(dxP) >= Math.abs(dyP)
                  ? (dxP >= 0 ? 'east' : 'west')
                  : (dyP >= 0 ? 'south' : 'north');
              }
              let gateState = null;
              if (typeof FormationMod.getGatehouseDefenseState === 'function' && gPassId) {
                gateState = FormationMod.getGatehouseDefenseState(game, gPassId);
              }
              const curShield = gateState ? (gateState.shield ?? gateState.shieldHp ?? 0) : 0;
              const maxShield = gateState ? (gateState.maxShield ?? gateState.maxShieldHp ?? 0) : 0;
              const linked = !!gateState?.linkedToFormation;
              const shieldActive = gateState
                ? !!(gateState.active && (curShield > 0 || gateState.powered))
                : poweredOn;
              if (shieldActive) {
                const gp = 0.5 + 0.5 * Math.sin(elapsed * 3.8 + tx * 0.7);
                ctx.save();
                ctx.strokeStyle = `rgba(56, 249, 215, ${(0.46 + gp * 0.34).toFixed(3)})`;
                ctx.lineWidth = linked ? 2.5 : 2;
                ctx.beginPath();
                ctx.arc(px + 16, py + 18, 21 + gp * 1.5, Math.PI * 1.08, Math.PI * 1.92);
                ctx.stroke();
                ctx.strokeStyle = linked
                  ? `rgba(250, 204, 21, ${(0.45 + gp * 0.35).toFixed(3)})`
                  : `rgba(250, 204, 21, ${(0.28 + gp * 0.22).toFixed(3)})`;
                ctx.lineWidth = linked ? 1.5 : 1;
                ctx.beginPath();
                ctx.arc(px + 16, py + 18, 24 + gp * 1.5, Math.PI * 1.12, Math.PI * 1.88);
                ctx.stroke();
                ctx.restore();
                if (maxShield > 0 && curShield < maxShield) {
                  this._drawPixelProgressBar(ctx, px + 3, py - 9, TILE_SIZE - 6, curShield / maxShield, linked ? '#facc15' : '#38f9d7');
                }
              }
              // 若关隘已任命守将，关楼顶飘扬朱金战旗
              const psInfo = gPassId ? (game.passSiege?.passes?.[gPassId] || null) : null;
              if (b.commanderId || psInfo?.commanderId || psInfo?.commanderName) {
                const flagWave = animFrame2 === 0 ? 0 : 1;
                ctx.fillStyle = '#e9c46a';
                ctx.fillRect(px + 25, py - 6, 1, 9);
                ctx.fillStyle = '#dc2626';
                ctx.fillRect(px + 26, py - 6, 5, 4);
                ctx.fillStyle = '#facc15';
                ctx.fillRect(px + 27 + flagWave, py - 5, 3, 2);
              }
              lightSources.push({ x: px + 16, y: py + 14, r: shieldActive ? 116 : 86, color: shieldActive ? 'rgba(145,235,195,0.22)' : 'rgba(255,180,82,0.20)' });
            } else if (b.id === 'warning_bell') {
              // v2.9 警世灵钟：鸣钟或所属关隘遭遇来犯示警时，向外扩散柔和青铜金声波圈！
              const activeSiege = game.passSiege?.activeSiege || null;
              let bellPassId = b.passId || null;
              if (!bellPassId && world) {
                const dxB = tx - (world.spawnX ?? 44);
                const dyB = ty - (world.spawnY ?? 44);
                bellPassId = Math.abs(dxB) >= Math.abs(dyB)
                  ? (dxB >= 0 ? 'east' : 'west')
                  : (dyB >= 0 ? 'south' : 'north');
              }
              const siegeAlertHere = !!(
                (activeSiege && activeSiege.passId === bellPassId && (activeSiege.phase === 'warning' || activeSiege.phase === 'muster' || activeSiege.phase === 'assault')) ||
                (bellPassId === 'south' && (game.passSiege?.southPassSlice?.status === 'combat' || game.passSiege?.southPassSlice?.status === 'awaiting_choice'))
              );
              const ringing = !!((b.ringTimer || 0) > 0 || b.ringing || b.alertActive || siegeAlertHere);
              if (ringing && !lowFx) {
                for (let ri = 0; ri < 2; ri++) {
                  const rp = (elapsed * 1.35 + ri * 0.5) % 1;
                  const rad = 10 + rp * 34;
                  ctx.strokeStyle = `rgba(250, 204, 21, ${((1 - rp) * 0.68).toFixed(3)})`;
                  ctx.lineWidth = 1.5;
                  ctx.beginPath();
                  ctx.arc(px + 16, py + 16, rad, 0, Math.PI * 2);
                  ctx.stroke();
                }
              }
              lightSources.push({ x: px + 16, y: py + 15, r: ringing ? 96 : 66, color: 'rgba(250,204,21,0.18)' });
            } else if (b.id === 'resonance_furnace') {
              // v2.9 地脉共鸣炉：洞府工坊暖光溢出 + 静默/超频双态灵辉 + 共鸣微粒！
              const isOverclock = b.mode === 'overclock' || !!b.overclocked || b.furnaceMode === 'overclock';
              const rfPulse = 0.5 + 0.5 * Math.sin(elapsed * (isOverclock ? 7.5 : 3.4) + tx * 0.8 + ty);
              if (!lowFx) {
                const spillR = isOverclock ? (54 + rfPulse * 8) : (44 + rfPulse * 5);
                this._drawGlowTex(ctx, isOverclock ? 'warmOrange' : 'warmGold', px + 16, py + 17, spillR, isOverclock ? (0.34 + rfPulse * 0.14) : (0.26 + rfPulse * 0.10));
              }
              // 上升共鸣炉火微粒
              const ry0 = posMod(Math.floor(elapsed * (isOverclock ? 24 : 13) + tx * 5), 14);
              ctx.fillStyle = isOverclock ? (ry0 < 7 ? '#fef08a' : '#f97316') : (ry0 < 7 ? '#a5f3fc' : '#38f9d7');
              ctx.fillRect(px + 14 + posMod(tx + animFrame4, 4), py + 8 - ry0, 2, 2);
              if (tile.overheadMountain) {
                this._cavernWarmCenters.push({ x: px + 16, y: py + 16, overclock: isOverclock });
              }
              lightSources.push({
                x: px + 16,
                y: py + 16,
                r: isOverclock ? 156 : 124,
                color: isOverclock ? 'rgba(255,148,54,0.30)' : 'rgba(255,212,118,0.25)',
              });
            } else if (b.id === 'memorial_stele') {
              // v2.9 英烈功德碑：暖灯香火光晕 + 祭灯流萤缓缓升腾！
              const mp = 0.5 + 0.5 * Math.sin(elapsed * 2.8 + tx * 1.1);
              if (!lowFx) {
                this._drawGlowTex(ctx, 'warmGold', px + 16, py + 18, 34 + mp * 4, 0.26 + mp * 0.10);
                // 3 点悠然流萤在石碑与暖灯间盘旋升起
                for (let fi = 0; fi < 3; fi++) {
                  const tF = elapsed * 0.65 + fi * 2.1 + tx * 0.4;
                  const fx0 = Math.floor(px + 16 + Math.sin(tF * 1.7 + fi) * 11);
                  const fy0 = Math.floor(py + 22 - ((tF * 9) % 24));
                  ctx.fillStyle = fi === 1 ? '#fef08a' : '#fbbf24';
                  ctx.fillRect(fx0, fy0, 2, 2);
                }
              }
              lightSources.push({ x: px + 16, y: py + 16, r: 86, color: 'rgba(255,204,112,0.24)' });
            }

            // v3.4.0 灵泉水闸开闸水流向指示 + 仙酿木桶/烘干架加工进度条
            if (b.id === 'spirit_sluice') {
              const sluiceOpen = !(b.closed || b.open === false);
              const sd = b.dir ?? 1;
              const sdx = DIR_DX[sd] ?? 1;
              const sdy = DIR_DY[sd] ?? 0;
              if (sluiceOpen && !lowFx) {
                // 清晰流动碧水波纹与方向导流箭，一眼识别引流灌溉走向！
                const shift = posMod(Math.floor(elapsed * 22), 14);
                ctx.fillStyle = 'rgba(56, 189, 248, 0.72)';
                for (let k = 0; k < 3; k++) {
                  const stepD = 6 + ((shift + k * 5) % 16);
                  const wx0 = Math.floor(px + 16 + sdx * (stepD - 4));
                  const wy0 = Math.floor(py + 16 + sdy * (stepD - 4));
                  ctx.fillRect(wx0 - 1, wy0 - 1, 3, 2);
                }
                const ax = Math.floor(px + 14 + sdx * 12);
                const ay = Math.floor(py + 14 + sdy * 12);
                ctx.fillStyle = '#0c2334';
                ctx.fillRect(ax - 1, ay - 1, 6, 6);
                ctx.fillStyle = '#7dd3fc';
                ctx.fillRect(ax, ay, 4, 4);
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(ax + 1, ay + 1, 2, 2);
              }
            } else if (b.id === 'ferment_barrel' || b.id === 'drying_rack') {
              const artProg = Number.isFinite(b.workProgress) ? b.workProgress
                : (Number.isFinite(b.progress) ? b.progress : 0);
              if (artProg > 0.02 && artProg < 1) {
                this._drawPixelProgressBar(ctx, px + 3, py + TILE_SIZE - 6, TILE_SIZE - 6, artProg, b.id === 'ferment_barrel' ? '#f59e0b' : '#4ade80');
              } else if (b.readyOutput || artProg >= 1) {
                const rBob = Math.floor(Math.sin(elapsed * 5 + tx) * 1.5);
                ctx.fillStyle = '#fef08a';
                ctx.fillRect(px + 14, py - 2 + rBob, 4, 4);
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(px + 15, py - 1 + rBob, 2, 2);
              }
            } else if (Object.hasOwn(SPRINKLER_PULSE_MAX_R, b.id)) {
              // v3.7.0 三阶灵泉洒水器喷水脉冲水雾波纹与四向/八向细水珠（纯矢量与像素块，零径向渐变）
              const pulseAt = Number(b.lastWaterPulseAt);
              const pulseAge = Number.isFinite(pulseAt) ? (elapsed - pulseAt) : -1;
              if (pulseAge >= 0 && pulseAge <= 1.6) {
                const pt = Math.min(1, pulseAge / 1.6);
                const fade = Math.max(0, 1 - pt);
                const maxR = SPRINKLER_PULSE_MAX_R[b.id];
                const isJade = b.id === 'sprinkler_jade';
                const r1 = 6 + pt * maxR;
                ctx.save();
                ctx.strokeStyle = isJade
                  ? `rgba(56, 249, 215, ${(fade * 0.72).toFixed(3)})`
                  : `rgba(103, 232, 249, ${(fade * 0.70).toFixed(3)})`;
                ctx.lineWidth = isJade ? 1.8 : 1.4;
                ctx.beginPath();
                ctx.arc(px + 16, py + 16, r1, 0, Math.PI * 2);
                ctx.stroke();
                if (pt > 0.22) {
                  const r2 = 4 + (pt - 0.22) * maxR * 0.96;
                  ctx.strokeStyle = `rgba(186, 230, 253, ${(fade * 0.46).toFixed(3)})`;
                  ctx.lineWidth = 1;
                  ctx.beginPath();
                  ctx.arc(px + 16, py + 16, r2, 0, Math.PI * 2);
                  ctx.stroke();
                }
                if (!lowFx) {
                  const rays = b.id === 'sprinkler_basic' ? 4 : 8;
                  const dropR = 5 + pt * maxR * 0.88;
                  ctx.fillStyle = isJade
                    ? `rgba(167, 243, 208, ${(fade * 0.85).toFixed(3)})`
                    : `rgba(186, 230, 253, ${(fade * 0.85).toFixed(3)})`;
                  for (let ri = 0; ri < rays; ri++) {
                    const ang = (ri * Math.PI * 2) / rays + (rays === 4 ? 0 : Math.PI / 8);
                    const dx = Math.round(px + 15 + Math.cos(ang) * dropR);
                    const dy = Math.round(py + 15 + Math.sin(ang) * dropR - Math.sin(pt * Math.PI) * 3);
                    ctx.fillRect(dx, dy, 2, 2);
                  }
                }
                ctx.restore();
              }
            } else if (b.id === 'scarecrow_ward' && !lowFx) {
              // 镇田灵偶：护田符箓微芒
              const wp = Math.floor(Math.sin(elapsed * 3.4 + tx * 0.7 + ty) * 1.4);
              ctx.fillStyle = '#fde047';
              ctx.fillRect(px + 15, py + 5 + wp, 2, 2);
            } else if (b.id === 'feed_trough') {
              // v3.8.0 木制草料槽底边极细草料余量微条（哑光古铜金 #c8a464，零噪音）
              const troughCap = Math.max(1, Number(b.maxFeed || b.capacity || b.feedCapacity || bDef?.feedCapacity || 24));
              const rawFeedRatio = Number.isFinite(b.feedRatio)
                ? b.feedRatio
                : (Number.isFinite(b.hay) && Number.isFinite(b.maxHay) && b.maxHay > 0)
                  ? (b.hay / b.maxHay)
                  : (Number.isFinite(b.feed) && Number.isFinite(b.maxFeed) && b.maxFeed > 0)
                    ? (b.feed / b.maxFeed)
                    : (Number.isFinite(b.storedFeed))
                      ? (b.storedFeed / troughCap)
                      : (Number.isFinite(b.feed))
                        ? (b.feed / troughCap)
                        : (Number.isFinite(b.hay))
                          ? (b.hay / troughCap)
                          : (Number.isFinite(b.stock))
                            ? (b.stock / Math.max(1, Number(b.maxStock || troughCap)))
                            : 0.65;
              const feedRatio = Math.max(0, Math.min(1, rawFeedRatio));
              const barX = px + 5;
              const barY = py + TILE_SIZE - 4;
              const barW = TILE_SIZE - 10;
              ctx.fillStyle = 'rgba(21, 23, 26, 0.85)';
              ctx.fillRect(barX - 1, barY - 1, barW + 2, 4);
              if (feedRatio > 0.01) {
                ctx.fillStyle = feedRatio < 0.25 ? '#b85d56' : '#c8a464';
                ctx.fillRect(barX, barY, Math.max(1, Math.round(barW * feedRatio)), 2);
              }
            } else if (basket) {
              const cargo=this.sprites.items?.[basket];
              if (cargo) ctx.drawImage(cargo,px+10,py-10,12,12);
            } else if (Object.hasOwn(ARTISAN_PROGRESS_COLORS, b.id)) {
              // v3.7.0 六大田园工坊加工进度条与成品上浮像素气泡（直接绘制 16×16 真实物品贴图，零 Emoji）
              const job = b.artisan;
              const lifted=job?.ready && game.orchardWorks?.lines?.[tx+','+ty]?.plan?.bin &&
                game.logisticsDrones?.some(d=>d.workshopTrip?.delivery && d.workshopTrip.stage>0 && d.workshopTrip.station===tx+','+ty);
              if (job?.ready && !lifted) {
                const bx = px + 6;
                const by = Math.floor(py - 22 + Math.sin(elapsed * 4.2 + tx * 0.7 + ty * 0.9) * 2.2);
                const isGoldOut = job.quality === 'gold';
                const isSilverOut = job.quality === 'silver';
                ctx.fillStyle = 'rgba(18, 15, 22, 0.92)';
                ctx.fillRect(bx, by, 20, 20);
                ctx.strokeStyle = isGoldOut ? '#facc15' : (isSilverOut ? '#cbd5e1' : '#e9c46a');
                ctx.lineWidth = 1;
                ctx.strokeRect(bx + 0.5, by + 0.5, 19, 19);
                // 气泡底部像素小尖角
                ctx.fillStyle = 'rgba(18, 15, 22, 0.92)';
                ctx.fillRect(bx + 8, by + 20, 4, 2);
                ctx.fillStyle = isGoldOut ? '#facc15' : '#e9c46a';
                ctx.fillRect(bx + 9, by + 22, 2, 1);
                const outSpr = job.outputId ? this.sprites.items?.[job.outputId] : null;
                if (outSpr) {
                  ctx.drawImage(outSpr, bx + 2, by + 2, 16, 16);
                } else {
                  ctx.fillStyle = '#fde047';
                  ctx.fillRect(bx + 7, by + 7, 6, 6);
                }
                if (isGoldOut || isSilverOut) {
                  ctx.fillStyle = isGoldOut ? '#facc15' : '#e2e8f0';
                  ctx.fillRect(bx + 15, by + 2, 3, 3);
                  ctx.fillStyle = '#ffffff';
                  ctx.fillRect(bx + 16, by + 3, 1, 1);
                }
              } else if (!lifted && job && Number.isFinite(job.duration) && job.duration > 0 && Number.isFinite(job.progress) && job.progress > 0) {
                const artProg = Math.max(0, Math.min(1, job.progress / job.duration));
                this._drawPixelProgressBar(ctx, px + 3, py + TILE_SIZE - 6, TILE_SIZE - 6, artProg, ARTISAN_PROGRESS_COLORS[b.id]);
                if (!lowFx) {
                  if (b.id === 'bee_house') {
                    const bAng = elapsed * 3.8 + tx;
                    const beeX = Math.round(px + 16 + Math.cos(bAng) * 9);
                    const beeY = Math.round(py + 9 + Math.sin(bAng * 1.6) * 4);
                    ctx.fillStyle = '#facc15';
                    ctx.fillRect(beeX, beeY, 2, 2);
                  } else if (b.id === 'lightning_collector' && animFrame2 === 0) {
                    ctx.fillStyle = '#7dd3fc';
                    ctx.fillRect(px + 15, py + 2, 2, 4);
                  } else if (posMod(Math.floor(elapsed * 5) + tx + ty, 3) === 0) {
                    ctx.fillStyle = ARTISAN_PROGRESS_COLORS[b.id];
                    ctx.fillRect(px + 14 + posMod(tx + animFrame4, 4), py + 4 - posMod(Math.floor(elapsed * 8), 5), 2, 2);
                  }
                }
              }
            }

            // 护山阵基灵柱：通电聚灵脚环与夜色青金光晕
            if (b.id === 'spirit_pillar') {
              const pActive = poweredOn && (b.hp > 0);
              if (pActive) {
                const sp = 0.5 + 0.5 * Math.sin(elapsed * 4.5 + tx * 0.9 + ty);
                ctx.fillStyle = `rgba(56, 249, 215, ${(0.12 + sp * 0.14).toFixed(3)})`;
                ctx.fillRect(px + 6, py + 24, 20, 6);
                lightSources.push({ x: px + 16, y: py + 12, r: 92, color: 'rgba(56,249,215,0.20)' });
              }
            }

            // 太初宗门大殿状态牌匾提示（登座统筹中 / 靠近显示登座提示 — 0 系统 Emoji！）
            if (isPalace) {
              const nearPalace = p && Math.hypot(p.x - centerX, p.y - centerY) < (isMultiTile ? 148 : 110);
              if (seatedHere || nearPalace) {
                const pLabel = seatedHere ? '宗主登座 · 统筹规划中' : '[F] 登座开启统筹规划';
                ctx.font = 'bold 9px Microsoft YaHei';
                ctx.textAlign = 'center';
                const pw = Math.ceil(ctx.measureText(pLabel).width) + 12;
                const plX = Math.floor(centerX - pw / 2);
                const plY = isMultiTile ? (py - 16) : (py - 34);
                ctx.fillStyle = 'rgba(24, 17, 13, 0.92)';
                ctx.fillRect(plX, plY, pw, 13);
                ctx.strokeStyle = seatedHere ? '#facc15' : '#e9c46a';
                ctx.lineWidth = 1;
                ctx.strokeRect(plX + 0.5, plY + 0.5, pw - 1, 12);
                ctx.fillStyle = seatedHere ? '#fef08a' : '#f3e8d2';
                ctx.fillText(pLabel, centerX, plY + 10);
              }
            }

            // 篝火、灵灯、丹坊、聚灵阵柱、演武坛与主殿温润光晕（复用预烘焙柔光贴图，0 createRadialGradient！）
            if (!b.dormant && (b.id === 'campfire' || b.id === 'lamp' || b.id === 'spirit_lamp' || (b.id === 'furnace' && inProduction) || isPalace || b.id === 'alchemy_hall')) {
              const glowR = isPalace ? (isMultiTile ? 88 : 58) : (b.id === 'alchemy_hall' ? 66 : (b.id === 'campfire' ? 48 : 42));
              const gPulse = 0.5 + 0.5 * Math.sin(elapsed * 3.4 + tx * 0.9 + ty);
              if (!lowFx) {
                const gx = centerX, gy = isPalace ? (centerY + 4) : centerY;
                const warmA = b.id === 'campfire' ? (0.14 + gPulse * 0.04)
                  : (isPalace || b.id==='alchemy_hall') ? 0.025 : 0.08+gPulse*0.035;
                this._drawGlowTex(ctx, 'warmGold', gx, gy, glowR + gPulse * 4, warmA);
              }
            } else if ((b.id === 'array_pillar' || b.id === 'spirit_arena') && !lowFx) {
              const jp = 0.5 + 0.5 * Math.sin(elapsed * 3.0 + tx * 0.8 + ty * 0.6);
              const jr = b.id === 'spirit_arena' ? 62 : 28;
              this._drawGlowTex(ctx, 'jade', centerX, b.id === 'array_pillar' ? (py + 9) : centerY, jr + jp * 4, (b.id === 'spirit_arena' ? 0.16 : 0.22) + jp * 0.07);
            }
            if (b.id === 'campfire') {
              const ey = posMod(Math.floor(elapsed * 20 + tx * 7), 14);
              ctx.fillStyle = ey < 7 ? '#fde047' : '#f97316';
              ctx.fillRect(px + 14 + posMod(tx + animFrame4, 3) - 1, py + 10 - ey, 2, 2);
              if (tile.overheadMountain) {
                this._cavernWarmCenters.push({ x: px + 16, y: py + 16, overclock: false });
              }
            } else if (b.id === 'tomb_chest' && !b.relicSite && !(b.opened || b.looted) && !isCavernChest(game,tile)) {
              // 上古地宫金箱脉动宝光 + 靠近交互提示牌
              const cPulse = 0.5 + 0.5 * Math.sin(elapsed * 4.2 + tx);
              ctx.fillStyle = `rgba(250, 204, 21, ${(0.12 + cPulse * 0.16).toFixed(3)})`;
              ctx.fillRect(px + 2, py + 4, TILE_SIZE - 4, TILE_SIZE - 6);
              if (animFrame2 === 0) {
                ctx.fillStyle = '#fef08a';
                ctx.fillRect(px + 8 + posMod(tx * 5, 14), py + 2 - Math.floor(cPulse * 3), 2, 2);
              }
              lightSources.push({ x: px + 16, y: py + 16, r: 86, color: 'rgba(250,204,21,0.22)' });
              if (p && Math.hypot(p.x - (px + 16), p.y - (py + 16)) < 98) {
                const cLabel = b.chamberName ? `[F] 开启·${b.chamberName}` : '[F] 开启上古金箱';
                ctx.font = 'bold 9px Microsoft YaHei';
                ctx.textAlign = 'center';
                const cw = Math.ceil(ctx.measureText(cLabel).width) + 10;
                const cx0 = Math.floor(px + 16 - cw / 2);
                const cy0 = py - 15 + Math.floor(Math.sin(elapsed * 4) * 1.5);
                ctx.fillStyle = 'rgba(24, 17, 13, 0.92)';
                ctx.fillRect(cx0, cy0, cw, 12);
                ctx.strokeStyle = '#facc15';
                ctx.lineWidth = 1;
                ctx.strokeRect(cx0 + 0.5, cy0 + 0.5, cw - 1, 11);
                ctx.fillStyle = '#fef08a';
                ctx.fillText(cLabel, px + 16, cy0 + 9);
              }
            } else if (b.id === 'drone_hub' && poweredOn) {
              lightSources.push({ x: px + 16, y: py + 16, r: 78, color: 'rgba(56,249,215,0.16)' });
            } else if (b.id === 'med_bed') {
              const my = posMod(Math.floor(elapsed * 12 + tx * 3), 12);
              ctx.fillStyle = 'rgba(74, 222, 128, 0.78)';
              ctx.fillRect(px + 11, py + 16 - my, 2, 2);
              ctx.fillRect(px + 19, py + 19 - posMod(my + 6, 12), 2, 2);
              lightSources.push({ x: px + 16, y: py + 16, r: 62, color: 'rgba(74,222,128,0.15)' });
            } else if (b.id === 'auto_door') {
              lightSources.push({ x: px + 16, y: py + 16, r: 52, color: 'rgba(56,249,215,0.12)' });
            }

            // 自动化机器输出方向小箭头 + 状态LED + 像素工作进度条
            if (bDef?.isMachine) {
              // 机身已有出口、压力表和作业灯。检视时再展开配方和准确进度。
              const inspect = !workshop || game.controlMode === 'colony' || !!game.buildSelection
                || game.colonyHud?.state?.selectedEntity?.ref === b || (game.hoverTile?.tx === tx && game.hoverTile?.ty === ty);
              if (b.id !== 'collector' && !workshop) {
                const d = b.dir ?? 1;
                const ax = px + 14 + DIR_DX[d] * 11;
                const ay = py + 14 + DIR_DY[d] * 11;
                ctx.fillStyle = '#090e16';
                ctx.fillRect(ax - 1, ay - 1, 6, 6);
                ctx.fillStyle = poweredOn ? '#38f9d7' : '#f97316';
                ctx.fillRect(ax, ay, 4, 4);
              }

              // 右上角工厂诊断徽标（b.opStatus: no_power / no_ore / jammed）优先显示，正常态保留精巧绿灯
              const opSt = workshop && !poweredIndustry ? 'no_power' : b.opStatus || (!workshop && bDef.powerUse && !poweredOn ? 'no_power' : null);
              if (opSt === 'no_power' || opSt === 'no_ore' || opSt === 'jammed') {
                this._drawMachineDiagBadge(ctx, px + TILE_SIZE - 11, py + 1, opSt, animFrame2, elapsed);
              } else if (bDef.powerUse && !workshop) {
                const ledCol = poweredOn ? '#4ade80' : (animFrame2 === 0 ? '#ef4444' : '#7f1d1d');
                ctx.fillStyle = '#090e16';
                ctx.fillRect(px + TILE_SIZE - 7, py + 2, 5, 5);
                ctx.fillStyle = ledCol;
                ctx.fillRect(px + TILE_SIZE - 6, py + 3, 3, 3);
              }

              // 装配机角落配方产出小图标（动态对接 factory.js 全部配方含军备与破城套件）
              if (inspect && b.id === 'assembler') {
                const rec = typeof getAssemblerRecipe === 'function' ? getAssemblerRecipe(b.recipeIdx || 0) : null;
                const recItem = rec?.outItem || 'ammo';
                const rIcon = this.sprites.items[recItem];
                if (rIcon) {
                  ctx.fillStyle = 'rgba(9, 14, 22, 0.8)';
                  ctx.fillRect(px + 1, py + 1, 10, 10);
                  ctx.drawImage(rIcon, px + 2, py + 2, 8, 8);
                }
              }

              // 清晰像素进度条 (支持 factory.js 写入的 workProgress，也自动兼容 timer 回退)
              const prog = inspect ? this._getMachineProgress(b) : 0;
              if (prog > 0.02) {
                const isResOverclock = b.mode === 'overclock' || !!b.overclocked || b.furnaceMode === 'overclock';
                const barCol = b.id === 'furnace' ? '#f97316'
                  : b.id === 'resonance_furnace' ? (isResOverclock ? '#f97316' : '#38f9d7')
                  : b.id === 'assembler' ? '#38f9d7'
                  : '#facc15';
                this._drawPixelProgressBar(ctx, px + 3, py + TILE_SIZE - 6, TILE_SIZE - 6, prog, barCol);
              }
            } else if (b.id === 'resonance_furnace') {
              const rProg = this._getMachineProgress(b);
              if (rProg > 0.02) {
                const isOc = b.mode === 'overclock' || !!b.overclocked || b.furnaceMode === 'overclock';
                this._drawPixelProgressBar(ctx, px + 3, py + TILE_SIZE - 6, TILE_SIZE - 6, rProg, isOc ? '#f97316' : '#38f9d7');
              }
            } else if (b.id === 'alchemy_stove') {
              const aProg = typeof b.workProgress === 'number'
                ? b.workProgress
                : (b.timer > 0 ? Math.min(1, b.timer / 28) : 0);
              if (aProg > 0.02) {
                this._drawPixelProgressBar(ctx, px + 3, py + TILE_SIZE - 6, TILE_SIZE - 6, aProg, '#c084fc');
              }
            }

            // 受损血条（支持多格建筑居中横跨！）
            if (b.hp < b.maxHp) {
              const barW = isMultiTile ? Math.min(fpW - 12, 72) : 28;
              this._drawHpBar(ctx, Math.floor(centerX - barW / 2), py - 6, barW, b.hp / b.maxHp, b.hostile ? '#ef4444' : '#38f9d7');
            }

            // 收集光源（含太初大殿、天工丹坊、演武聚灵坛、聚灵阵柱与弟子居的光晕）
            if (bDef?.light) {
              const isLit = b.id === 'furnace' ? inProduction : (!bDef.powerUse || poweredOn);
              if (isLit) {
                lightSources.push({
                  x: centerX,
                  y: centerY,
                  r: bDef.light + (b.id === 'campfire' ? Math.sin(elapsed * 9) * 8 : 0),
                  color: (b.id === 'campfire' || b.id === 'furnace' || b.id === 'alchemy_hall') ? 'rgba(255,170,70,0.24)'
                    : (isPalace || b.id === 'bed_house' || b.id === 'beast_pen' || b.id === 'grand_warehouse' || b.id === 'armory') ? 'rgba(255,204,102,0.22)'
                    : 'rgba(56,249,215,0.18)',
                });
              }
            } else if (isPalace || b.id === 'bed_house') {
              lightSources.push({
                x: centerX,
                y: centerY - 2,
                r: isPalace ? (isMultiTile ? 186 : 148) : 84,
                color: 'rgba(255,200,96,0.22)',
              });
            }
          }
        }
      }
    }

    // 1.35 水下红金锦鲤剪影（在桥梁与单位之下缓缓游曳，低特效模式关闭保极致帧率）
    finishBelts(ctx,this.sprites,beltPaint);
    if (game.activeLayer === 'surface' && !lowFx) {
      this._renderUnderwaterKoi(ctx, world, minTx, maxTx, minTy, maxTy, elapsed, dt);
    }

    // 1.4 废墟招牌横幅已由 512px 区块烘焙缓存直接索引；仅补采西北 1 格宽跨块大废墟锚点（零 2,800 格全屏空扫！）
    const extraMinCx = Math.floor((minTx - 7) / TERRAIN_CHUNK_TILES);
    const extraMinCy = Math.floor((minTy - 6) / TERRAIN_CHUNK_TILES);
    if (extraMinCx < minCx || extraMinCy < minCy) {
      for (let cy = extraMinCy; cy <= maxCy; cy++) {
        for (let cx = extraMinCx; cx <= maxCx; cx++) {
          if (cx >= minCx && cy >= minCy) continue;
          const eEntry = this._terrainChunkCache.get(`${wid}:${cx}:${cy}`);
          if (eEntry && !eEntry.pending && eEntry.ruinBuildings.length > 0) {
            for (let ri = 0; ri < eEntry.ruinBuildings.length; ri++) ruinBuildings.push(eEntry.ruinBuildings[ri]);
          }
        }
      }
    }
    if (ruinBuildings.length > 0) {
      this._renderRuinStorefrontSigns(ctx, game, ruinBuildings, elapsed, lightSources);
    }
    drawTownDistricts(this,ctx,game,world,minTx,maxTx,minTy,maxTy,elapsed,lightSources,true);

    // 1.5 灵能电网动态能量连线（物流图层关闭时由基础电网层绘制，开启时由 logisticsOverlay 统一接管防重绘！）
    const logisticsOverlayOn = game.activeLayer === 'surface' && isLogisticsOverlayActive(game);
    // 走动时给工作台让出视野。建造、统筹、物流检视仍显示线路，停机诊断徽记始终保留。
    const walking = lit && game.controlMode === 'rpg' && !game.buildSelection && !game.buildMode && !world.operation;
    if (game.activeLayer === 'surface' && !logisticsOverlayOn && !walking) {
      this._renderPowerLines(ctx, game, world, minTx, maxTx, minTy, maxTy, elapsed, powerRatio);
    }

    // 1.54 v2.9 洞府工坊洞口暖光溢出（复用预烘焙柔光贴图，0 createRadialGradient！）
    if (!lowFx && this._cavernWarmCenters.length > 0 && this._cavernMouthTiles.length > 0) {
      const mPulse = 0.88 + 0.12 * Math.sin(elapsed * 3.1);
      for (let i = 0; i < this._cavernMouthTiles.length; i++) {
        const mt = this._cavernMouthTiles[i];
        const mx = mt.px + 16 + mt.dx * 12;
        const my = mt.py + 16 + mt.dy * 12;
        let closestOc = false;
        let bestD = 192;
        for (let j = 0; j < this._cavernWarmCenters.length; j++) {
          const wc = this._cavernWarmCenters[j];
          const d = Math.hypot(wc.x - (mt.px + 16), wc.y - (mt.py + 16));
          if (d < bestD) { bestD = d; closestOc = wc.overclock; }
        }
        if (bestD < 192) {
          const strength = (1 - bestD / 192) * mPulse;
          this._drawGlowTex(ctx, closestOc ? 'warmOrange' : 'warmGold', mx, my, 36, (closestOc ? 0.30 : 0.26) * strength);
        }
      }
    }

    // 1.545 v3.5.0 宗门安全区灵脉结界（仅玩家靠近边界 <= 9 格或开启 [F3] 物流/划区视图时极淡雅显现，平时零干扰！）
    if (game.activeLayer === 'surface') {
      this._renderSafeZoneBoundary(ctx, game, world, minTx, maxTx, minTy, maxTy, elapsed, logisticsOverlayOn);
    }

    // 1.55 九州奇观胜景与常驻故事NPC（v3.1 默认隐藏远距悬浮字，仅靠近 4.5 格/悬停 2.5 格/规划态轻现！）
    const residents=[];
    if (game.activeLayer === 'surface' && Array.isArray(world.landmarks) && world.landmarks.length > 0) {
      drawLandmarks(this._getLandmarkQuietCtx(ctx, game), world, minTx, maxTx, minTy, maxTy, elapsed, game, residents, lightSources);
    }

    // 1.56 四大天然关隘城楼铭牌（v3.1 默认隐藏，仅靠近 4.5 格 / 鼠标悬停 2.5 格 / 城防建造或攻关态轻显精简短名！）
    if (game.activeLayer === 'surface' && passVis && passVis.markers.length > 0) {
      for (const mk of passVis.markers) {
        if (mk.tx < minTx - 1 || mk.tx > maxTx + 1 || mk.ty < minTy - 1 || mk.ty > maxTy + 1) continue;
        const wx = mk.tx * TILE_SIZE + 16;
        const wy = mk.ty * TILE_SIZE + 16;
        const pMeta = this._resolvePassDisplayName(game, world, mk);
        if (!this._shouldShowWorldLabel(game, wx, wy, { nearTiles: 4.5, hoverTiles: 2.5, allowBuild: true, force: pMeta.siegeActive })) continue;
        const hoveredNear = !!(game.mouse && Number.isFinite(game.mouse.worldX) && Math.hypot(game.mouse.worldX - wx, game.mouse.worldY - wy) <= 80);
        const pLabel = pMeta.commander && (hoveredNear || showDefenseGuides)
          ? `${pMeta.name}·${pMeta.commander}`
          : pMeta.name;
        ctx.font = 'bold 9px Microsoft YaHei';
        ctx.textAlign = 'left';
        const textW = Math.ceil(ctx.measureText(pLabel).width);
        const pw = textW + 20;
        const plX = Math.floor(wx - pw / 2);
        const plY = Math.floor(wy - 28);
        const borderCol = pMeta.siegeActive ? '#fb7185' : pMeta.isHonored ? '#facc15' : '#a3d96c';
        ctx.fillStyle = pMeta.isHonored ? 'rgba(28, 20, 10, 0.90)' : 'rgba(20, 18, 14, 0.86)';
        ctx.fillRect(plX, plY, pw, 13);
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 1;
        ctx.strokeRect(plX + 0.5, plY + 0.5, pw - 1, 12);
        // 像素关隘牌楼徽章（纯像素绘制，绝不使用系统 Emoji）
        const gx = plX + 4;
        const gy = plY + 3;
        ctx.fillStyle = pMeta.isHonored ? '#fef08a' : '#e9c46a';
        ctx.fillRect(gx, gy, 7, 1);
        ctx.fillRect(gx + 1, gy + 2, 5, 1);
        ctx.fillStyle = borderCol;
        ctx.fillRect(gx + 1, gy + 1, 1, 6);
        ctx.fillRect(gx + 5, gy + 1, 1, 6);
        ctx.fillStyle = pMeta.isHonored ? '#fef08a' : '#dcfce7';
        ctx.fillText(pLabel, plX + 14, plY + 10);
        ctx.textAlign = 'center';
      }
    }

    // 1.565 v3.8.0 选中宗门畜牧牌（pen_marker）时，在地面绘制淡淡哑光古铜金闭合牧场边界高亮
    if (game.activeLayer === 'surface') {
      this._renderSelectedPenOverlay(ctx, game, world, elapsed);
    } else if (world?.operation && game.activeLayer === 'siege') {
      drawSiegeLandmarks(ctx, game, world, this.sprites, elapsed, this, lightSources);
    } else if (game.activeLayer === 'cavern') {
      drawCavernTrials(ctx, game, this.sprites, elapsed, this, lightSources);
      if (tram) drawTrolley(ctx,this.sprites,tram,lightSources);
    }

    // 1.57 v3.0 真多格分阶段巨构奇观（3×3 / 5×3）+ 3×3 星舰坠骸 + 周天护界星穹光幕 + 破穹运载火箭升空！
    if (game.activeLayer === 'surface') {
      this._renderMegastructures(ctx, game, world, elapsed, animFrame2, lightSources);
      // 1.58 v3.2 出生点附近旋转发光【上古秘境传送阵】（常态零文字墙，靠近/悬停轻现短名！）
      if (game.riftPortalPos || game.expeditions?.portalPos) {
        this._renderRiftPortal(ctx, game, elapsed, lightSources);
      }
    }

    // 1.6 RTS 战术行军线与攻城集火指示线（宗门模式或实时攻城战）
    // 1.6 RTS 战术行军线已于 v3.5.0 统一升级至 Layer 3.95 renderTacticalOrderLines（绘制在实体之上避免被墙体/单位遮挡）

    // 1.65 雪地与泥泞渐隐足迹 (game.footprints，绘制在所有角色脚下)
    if (Array.isArray(game.footprints) && game.footprints.length > 0) {
      this._renderFootprints(ctx, game.footprints);
    }
    const trackTime = game.simElapsed ?? elapsed;
    const animalMarks = recentPrints(game, trackTime, !!this._a11y?.lowFx);
    if (animalMarks.length) {
      const focus = game.ui?._trackedSpecies;
      ctx.save();
      for (const mark of animalMarks) {
        const tracked = focus === mark.species;
        const life = 1 - (trackTime-mark.born)/(tracked ? 6 : 3.5);
        if (life<=0 || (!tracked && this._a11y?.lowFx) ||
            Math.abs(cam.x-mark.x)>halfW || Math.abs(cam.y-mark.y)>halfH) continue;
        const img = this.sprites.items?.[mark.key];
        if (!img) continue;
        const tile = WorldMod.getTile(world,Math.floor(mark.x/TILE_SIZE),Math.floor(mark.y/TILE_SIZE),false);
        if (!tile || tile.building || tile.rock || tile.buildingPartOf) continue;
        const size = tracked ? 14 : 10;
        ctx.globalAlpha = (tracked ? .82 : .49) * Math.min(1,life*1.5);
        ctx.drawImage(img,mark.x-size/2,mark.y-size/2,size,size);
      }
      ctx.restore();
    }

    // 1.66 主角急停/急转/冲刺脚下像素扬尘（重心物理反馈！）
    this._renderStepDust(ctx, dt);

    // 1.67 v3.0 真实声波传播扩散虚线环 (game.scavengeMod.soundWaves)
    if (game.scavengeMod?.soundWaves?.length > 0 || game.soundWaves?.length > 0) {
      this._renderSoundWaves(ctx, game, elapsed);
    }

    // 1.68 v3.0 可驾驶陆行灵能战车实体（多模块网格车体 + 探照灯光锥 + 车载自动炮塔火线！）
    if (game.activeLayer === 'surface' && game.vehicles) {
      this._renderGroundVehicles(ctx, game, elapsed, lightSources);
    }

    // 1.69 v3.1 发光旧世军火补给箱 + 物理爆落战利品、稀有度光柱与磁吸飞向主角星光弧线 (game.starterCrates + game.lootDrops[])
    drawRoomCovers(ctx,this.sprites.props,this._coveredRooms,this._roofWork,this.sprites.items,clock,lowFx||reducedFlash);
    for (let i=0;i<(this._roomEntrances?.length||0);i+=2) {
      drawDoorSign(ctx,world,this.sprites.props,this._roomEntrances[i],this._roomEntrances[i+1]);
    }
    this._renderLootDrops(ctx, game, elapsed, lightSources);
    const showAim=p && !p.downed && game.controlMode==='rpg' && game.mouse &&
      !game.hasBlockingModal && !game.ui?.currentModal && !game.ui?.radialWheelOpen && !game.activeEvent &&
      !game.npcDialogueOpen && !game.buildSelection && !game.activeZoneTool && !game.boxSelect &&
      !game.fishing?.active && !game.fishingMini?.active && !p.inVehicleId && !game._gunnerVehiclePeer;
    const aimSlot=showAim && game.getActiveSlot?.();
    const spell=aimSlot?.type==='item'?scrollSight(game,aimSlot):null;
    if (spell) drawScrollSight(ctx,this.sprites,p,spell);

    // 1.695 v3.2 肉鸽赐福【闪避留雷】地面高爆灵雷实体 + 脉冲感应引爆圈 (game.dashMines[])
    if (Array.isArray(game.dashMines) && game.dashMines.length > 0) {
      this._renderDashMines(ctx, game, elapsed, lightSources);
    }

    // 1.7 主角疾风身法与 Space 灵气闪避翻滚青金残影 (game.afterimages + player.dashTrail)
    if ((Array.isArray(game.afterimages) && game.afterimages.length > 0) || (Array.isArray(p?.dashTrail) && p.dashTrail.length > 0)) {
      this._renderAfterimages(ctx, game);
    }

    // 1.72 v3.3.0 砍树定向倾倒与抖落像素绿叶动画 (game.fallingTrees[])
    if (Array.isArray(game.fallingTrees) && game.fallingTrees.length > 0) {
      this._renderFallingTrees(ctx, game, elapsed);
    }

    // 2. 实体按 Y 轴排序渲染（主角、门人、青云游商NPC、山海灵兽、敌人与Boss）
    const drawables = residents;
    // 兽踪只给大致方位。步印随目标实时变化，靠近后收束，避免遮挡捕捉动作。
    const trackId = game.ui?._trackedSpecies;
    const paw = this.sprites.items?.trail_print;
    if (p && paw && trackId && game.activeLayer === 'surface') {
      const guide = trail(game, trackId, game.ui?._trackedBeastId);
      if (guide?.target && guide.distance > 2) {
        const marks = trailSteps(game, guide.target);
        for (let i = 0; i < marks.length; i++) {
          const mark = marks[i];
          ctx.save();
          ctx.translate(mark.x, mark.y);
          ctx.rotate(mark.angle + Math.PI / 2);
          ctx.globalAlpha = .62 + .25 * Math.cos((game.simElapsed ?? elapsed) * 4 - i * 1.4);
          ctx.drawImage(paw, -7, -7, 14, 14);
          ctx.restore();
        }
      }
    }

    // 门人（预计算选中数与鼠标悬停单位，攻城防文字扎堆重叠！）
    if (game.activeLayer==='surface' && game.infirmary?.rows?.length) {
      for(const r of game.infirmary.rows)drawables.push({y:r.y,kind:'patient',obj:r});
    }
    const livingDisciples = [];
    let selectedDiscipleCount = 0;
    let hoveredDisciple = null;
    let bestHoverDist = 26;
    const mwx = game.mouse?.worldX;
    const mwy = game.mouse?.worldY;
    for (const d of (game.disciples || [])) {
      if (d._podLanding) continue;
      if (!isDiscipleVisibleOnLayer(d, game.activeLayer)) continue;
      livingDisciples.push(d);
      if (d.selected) selectedDiscipleCount++;
      if (typeof mwx === 'number' && typeof mwy === 'number') {
        const hd = Math.hypot(d.x - mwx, d.y - mwy);
        if (hd < bestHoverDist) { bestHoverDist = hd; hoveredDisciple = d; }
      }
      drawables.push({ y: d.y, kind: 'disciple', obj: d });
      // 黄昏/黑夜门人手持微弱提灯火光，让夜色宗门生动温暖
      const todNow = game.timeOfDay ?? 10;
      if (game.activeLayer === 'surface' && (todNow >= 17.5 || todNow < 6.2)) {
        lightSources.push({ x: d.x, y: d.y - 4, r: 52, color: 'rgba(255,196,105,0.16)' });
      }
    }
    const discipleUiCtx = { livingDisciples, selectedCount: selectedDiscipleCount, hoveredDisciple };
    // 友方青云游商 NPC 与到访实体行商车队（若 game.merchants / game.visitingCaravan 存在）
    if (Array.isArray(game.merchants)) {
      for (const m of game.merchants) {
        if (!m || (m.hp !== undefined && m.hp <= 0)) continue;
        if (m.layer && m.layer !== game.activeLayer) continue;
        if (!m.layer && game.activeLayer !== 'surface') continue;
        drawables.push({ y: m.y, kind: 'merchant', obj: m });
        lightSources.push({ x: m.x, y: m.y - 6, r: 78, color: 'rgba(233,196,106,0.18)' });
      }
    }
    // v4.1.0 聚落与城池差异化 NPC（城主/总管/药师/都尉/港主/巡城守卫/镇民）
    let shopHint = null;
    const markView = fieldBounds(this);
    const markCover = [];
    if (markView && game.colonyHud?.labelBounds) {
      const {left,top,scale}=markView;
      for (const r of game.colonyHud.labelBounds) markCover.push({
        left:left+(r.left-5)*scale,right:left+(r.right+5)*scale,
        top:top+(r.top-4)*scale,bottom:top+(r.bottom+6)*scale,
      });
    }
    if (game.activeLayer === 'surface' && Array.isArray(game.townNpcs)) {
      const view = markView;
      const room = view ? Math.max(96,104*view.scale) : 0;
      for (const npc of game.townNpcs) {
        if (!npc || !Number.isFinite(npc.x) || !Number.isFinite(npc.y)) continue;
        // 柜台留在实址，不能因摊主上街、走出画面一起消失。
        if (npc.counter) shopHint = this._drawTownShopSign(ctx,game,npc,view,markCover) || shopHint;
        if (view && (npc.x < view.left-room || npc.x > view.right+room ||
          npc.y < view.top-room || npc.y > view.bottom+room)) {
          // 远城只推进出招，不对一屏外的全城镇民烘焙四向小人。
          const rig=CombatAnim.getAnimRig(npc);
          if (rig.strike || rig.hurt || rig.comboTimer>0 || rig.vfxList.length) {
            CombatAnim.stepAndSampleRig(npc,dt,this._animFrameToken || elapsed);
          }
          continue;
        }
        drawables.push({
          y: npc.y, kind: 'merchant',
          obj: npc, // 保留同名居民各自的外貌、朝向与出手姿势。
        });
        if (npc.isLeader) lightSources.push({ x: npc.x, y: npc.y - 6, r: 78, color: 'rgba(233,196,106,0.20)' });
      }
    }
    if (game.activeLayer === 'surface' && game.visitingCaravan?.active && typeof game.visitingCaravan.x === 'number') {
      const cv = game.visitingCaravan;
      const dupM = Array.isArray(game.merchants) && game.merchants.some(m => m && Math.hypot(m.x - cv.x, m.y - cv.y) < 12);
      if (!dupM) {
        drawables.push({ y: cv.y, kind: 'merchant', obj: { x: cv.x, y: cv.y, name: stripCanvasEmoji(cv.name || '行商车队') || '行商车队' } });
        lightSources.push({ x: cv.x, y: cv.y - 6, r: 92, color: 'rgba(250,204,21,0.22)' });
      }
    }
    // 山海灵兽
    for (const b of (game.beasts || [])) {
      if (b.hp <= 0 || b._podLanding) continue;
      if (game.activeLayer !== 'surface' && !b.tamed) continue;
      if (p && p.mountId === b.id && b.tamed) continue; // 骑乘时与主角合并渲染
      drawables.push({ y: b.y, kind: 'beast', obj: b });
    }
    // 敌人与Boss
    const currentEnemies = typeof game.getCurrentEnemies === 'function' ? game.getCurrentEnemies() : [];
    let combatAim=!!spell || (aimSlot?.type==='weapon' && !!game.mouse.down);
    for (const en of currentEnemies) {
      if (en.hp <= 0) continue;
      if (!combatAim && aimSlot?.type==='weapon' && (en.x-mwx)**2+(en.y-mwy)**2<=128**2) combatAim=true;
      drawables.push({ y: en.y, kind: 'enemy', obj: en });
      if (en.typeId === 'boss_crystal_dragon') {
        lightSources.push({ x: en.x, y: en.y - 6, r: 135, color: 'rgba(56,189,248,0.22)' });
      } else if (en.typeId === 'boss_cosmic_deity') {
        lightSources.push({ x: en.x, y: en.y - 6, r: 155, color: 'rgba(168,85,247,0.24)' });
      }
    }
    // 联机队友（Y 轴穿插排序，真实融入世界纵深！）
    const remotePlayers = this._getRemotePlayersList(game);
    for (const rp of remotePlayers) {
      drawables.push({ y: rp.y, kind: 'remote', obj: rp });
      if (rp.downed) {
        lightSources.push({ x: rp.x, y: rp.y - 2, r: 118, color: 'rgba(239,68,68,0.28)' });
      } else {
        lightSources.push({ x: rp.x, y: rp.y - 4, r: 84, color: 'rgba(56,249,215,0.14)' });
      }
    }
    // 主角
    if (p) {
      drawables.push({ y: p.y, kind: 'player', obj: p });
    }
    // v3.3.1 跨格 44×58 古松 / 40×58 墨竹加入 Y 轴排序（前遮树干、后穿冠下，层次真实自然！）
    for (let ti = 0; ti < yTallProps.length; ti++) {
      drawables.push(yTallProps[ti]);
    }

    drawables.sort((a, b) => a.y - b.y);

    lit?.ground(ctx, yTallProps, p, fieldBounds(this));
    if (game.hillSigils?.target) drawHills(ctx,game,this.sprites);
    for (const item of drawables) {
      if (item.kind === 'player') this._drawPlayer(ctx, game, item.obj, elapsed, dt);
      else if (item.kind === 'tall_prop') this._drawTallProp(ctx, game, item, elapsed, lowFx);
      else if (item.kind === 'remote') this._drawRemotePlayer(ctx, game, item.obj, elapsed, dt);
      else if (item.kind === 'patient') {
        const d=game.disciples?.find(person=>person.lifeId===item.obj.key);
        drawPatient(ctx,game,this.sprites,item.obj,d,elapsed,
          person=>CharAppearance.getCharacterMapSprite(person,0,{dir:'south'}));
      }
      else if (item.kind === 'disciple') this._drawDisciple(ctx, game, item.obj, elapsed, dt, discipleUiCtx);
      else if (item.kind === 'wonder_host') drawResidentNpc(this._getLandmarkQuietCtx(ctx,game),game,item,elapsed);
      else if (item.kind === 'merchant') this._drawMerchant(ctx, game, item.obj, elapsed, dt, combatAim,markCover,markView);
      else if (item.kind === 'beast') this._drawBeast(ctx, game, item.obj, elapsed, dt);
      else if (item.kind === 'enemy') this._drawEnemy(ctx, item.obj, elapsed, dt, world,
        game.multiplayer?.connected && !game.multiplayer.isHost ? item.obj._netHints : null);
    }

    if (shopHint && !combatAim) {
      const {view,x,y,sign,npc} = shopHint;
      const {offer,state,place,status}=sign;
      const item=sign.itemName;
      const name=stripCanvasEmoji(npc.name||'').split('·').pop().slice(0,10);
      const line=[place+' · '+name,item && (item+(offer.qty>1?' ×'+offer.qty:'')),status].filter(Boolean).join('   ');
      previewLabel(ctx,view,line,x,y-16,y+17,state==='ready'?'#66ecbd':'#eac681','#fff5c4',markCover);
    }

    // 2.2 v3.3.1 封闭房间/牧场 & 四角聚灵大阵悬停/身处名牌（渲染在建筑与实体之上，永不被屋檐遮挡！）
    if (deferredRoomLabels && deferredRoomLabels.length > 0) {
      this._renderDeferredRoomLabels(ctx, deferredRoomLabels);
    }

    // 主角微弱随身气场光（保证黑夜可见自身，濒死倒地时散发红金求救辉光）
    if (p) {
      if (p.downed) {
        lightSources.push({ x: p.x, y: p.y, r: 124, color: 'rgba(239,68,68,0.28)' });
      } else {
        lightSources.push({ x: p.x, y: p.y, r: p.stealth ? 68 : 98, color: 'rgba(56,249,215,0.08)' });
      }
    }

    // 3. 弹道、剑气特效、闪电、冲击波、光束、粒子与飘字
    this._renderProjectilesAndEffects(ctx, game, elapsed);

    // 3.2 灵能物流无人机编队（凌空巡航搬运实体物品 + 青玉尾焰）
    if (game.activeLayer === 'surface' && Array.isArray(game.logisticsDrones) && game.logisticsDrones.length > 0) {
      this._renderLogisticsDrones(ctx, game, elapsed, lightSources);
    }

    // 3.25 v2.8 宗门物理护山大阵（灵柱流光八卦金链 + 半透明脉冲护罩穹顶 + 破损扇区断裂电弧 + 局部受击波纹裂纹！）
    if (game.activeLayer === 'surface' && game.sectFormation) {
      this._renderSectFormation(ctx, game, world, elapsed, lightSources);
    }

    // 3.5 生机自然生态活景（低特效模式跳过高密度氛围装饰，攻城主题粒子按 lowFx 减半）
    if (game.activeLayer === 'surface' && !lowFx) {
      this._renderLivingNatureWorld(ctx, game, world, minTx, maxTx, minTy, maxTy, elapsed, dt);
      this._renderSkyCranesAndClouds(ctx, game, minTx, maxTx, minTy, maxTy, elapsed, dt);
    } else if (game.activeLayer === 'siege' && world.siegeTheme) {
      this._renderSiegeThemeAmbient(ctx, world, minTx, maxTx, minTy, maxTy, elapsed, dt);
    }

    // 3.9 v3.0 宇宙舰队临凡 × 移山填海实景特效（遮天母舰日蚀巨影 + 碎岳/蒸海擎天光矛 + 拒止巨炮对天反击 + 空投舱！）
    if (game.activeLayer === 'surface' && (game.orbitalDescent || game.raidDirector)) {
      this._renderOrbitalDescentWorldFx(ctx, game, world, elapsed, W, H, cam, lightSources);
    }
    // 3.92 开局灵舟坠降火流星空投舱与着陆焦痕余烟
    if (game.activeLayer === 'surface' && (game.openingDropPods?.length || game.openingScorchMarks?.length)) {
      this._renderOpeningDropPods(ctx, game, elapsed, lightSources);
    }

    // 3.95 v3.5.0 工业物流图层（[F3] 或工厂检视卡开启时绘制，关闭态 O(1) 零开销）与五令战术指令线
    const overlayViewBounds = { minTx, maxTx, minTy, maxTy };
    if (logisticsOverlayOn) {
      renderLogisticsOverlay(ctx, game, world, overlayViewBounds, elapsed);
    }
    renderTacticalOrderLines(ctx, game, overlayViewBounds, elapsed);

    // 4. 建造/规划/划区/自定义蓝图态下才在光标附近浮现克制淡金辅助网格 + 悬停预览（平时画面 100% 无缝零网格线！）
    const activeZoneDrag = game.zoneDrag || game.colonyZoneDrag || game.colony?.dragPreview || null;
    const activeBp = game.activeBlueprint || game.customBlueprint || game.blueprintPreview || game.selectedBlueprint || (game.buildSelection && typeof game.buildSelection === 'object' ? game.buildSelection : null);
    const inBuildOrPlanMode = !!(game.buildSelection || activeBp || game.blueprintCaptureBox || game.blueprintDrag || activeZoneDrag || game.activeZoneTool || game.controlMode === 'colony');
    if (inBuildOrPlanMode && game.hoverTile && game.activeLayer !== 'siege') {
      const htx = game.hoverTile.tx, hty = game.hoverTile.ty;
      const gRad = activeBp ? 7 : 5;
      ctx.save();
      ctx.lineWidth = 1;
      for (let dy = -gRad; dy <= gRad; dy++) {
        for (let dx = -gRad; dx <= gRad; dx++) {
          const dist = Math.hypot(dx, dy);
          if (dist > gRad + 0.2) continue;
          const a = Math.max(0, (1 - dist / (gRad + 0.5)) * 0.18);
          ctx.strokeStyle = `rgba(233, 196, 106, ${a.toFixed(3)})`;
          ctx.strokeRect((htx + dx) * TILE_SIZE + 0.5, (hty + dy) * TILE_SIZE + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
        }
      }
      ctx.restore();
    }
    if (activeZoneDrag && game.activeLayer === 'surface') {
      this._renderZoneDragPreview(ctx, activeZoneDrag, elapsed);
    }
    if (game.hoverTile && game.activeLayer !== 'siege') {
      const { tx, ty } = game.hoverTile;
      const activeEdict = game.activeEdict || game.terraformingEdict || game.edictSelection || null;
      const megaSelection = (typeof game.buildSelection === 'string' && this.sprites.megastructures?.[game.buildSelection])
        ? game.buildSelection : null;
      if (activeEdict) {
        this._renderTerraformingEdictPreview(ctx, game, activeEdict, tx, ty, elapsed);
      } else if (megaSelection) {
        this._renderMegastructureBuildPreview(ctx, game, world, megaSelection, tx, ty, elapsed);
      } else if (activeBp && (Array.isArray(activeBp.items) || Array.isArray(activeBp.entries) || Array.isArray(activeBp.buildings) || Array.isArray(activeBp.tiles))) {
        this._renderCustomBlueprintPreview(ctx, game, world, activeBp, tx, ty, elapsed);
      } else if ((!combatAim || inBuildOrPlanMode) &&
            (isInf || (tx >= 0 && ty >= 0 && tx < world.width && ty < world.height))) {
        const hx = tx * TILE_SIZE, hy = ty * TILE_SIZE;
        if (game.buildSelection && typeof game.buildSelection === 'string') {
          const bSelId = game.buildSelection;
          const bDef = BUILDINGS[bSelId];
          const canAfford = typeof game.canAffordBuilding === 'function' ? game.canAffordBuilding(bSelId) : true;
          const hTile = fetchTile(world, tx, ty, false);
          const fp = bSelId === '__demolish__' ? { w: 1, h: 1 } : resolveBuildingFootprint(bSelId, null);
          const fpW = fp.w * TILE_SIZE;
          const fpH = fp.h * TILE_SIZE;

          let canPlace = true;
          if (hTile && bSelId !== '__demolish__') {
            if (typeof WorldMod.canPlaceStructure === 'function') {
              const pRes = WorldMod.canPlaceStructure(hTile, bSelId, world);
              canPlace = typeof pRes === 'boolean' ? pRes : !!(pRes && (pRes.ok ?? pRes.valid ?? true));
            } else if (
              hasMountainRock(hTile) || hTile.ground === 'water' || hTile.ground === 'void_space' ||
              hTile.ground === 'lava_moat' || hTile.ground === 'poison_moat' || hTile.ground === 'ruin_wall'
            ) {
              canPlace = false;
            }
            // #17 钻机放置预览严格共用带 world 参数的权威 Factory.isValidDrillVein(tile, world)！
            if (canPlace && bSelId === 'drill' && typeof isValidDrillVein === 'function') {
              canPlace = !hTile.building && isValidDrillVein(hTile, world);
            }
          } else if (!hTile && bSelId !== '__demolish__') {
            canPlace = false;
          }
          const canBuildHere = canAfford && canPlace;

          // v3.3.1 按 sizeW × sizeH 逐格绘制完整多格绿/红占地预检，障碍格单独亮红标出！
          for (let oy = 0; oy < fp.h; oy++) {
            for (let ox = 0; ox < fp.w; ox++) {
              const cx = hx + ox * TILE_SIZE;
              const cy = hy + oy * TILE_SIZE;
              let cellOk = canBuildHere;
              if (bSelId !== '__demolish__' && (fp.w > 1 || fp.h > 1)) {
                const cTile = fetchTile(world, tx + ox, ty + oy, false);
                const cBlocked = !cTile ||
                  hasMountainRock(cTile) || cTile.ground === 'water' || cTile.ground === 'void_space' ||
                  cTile.ground === 'lava_moat' || cTile.ground === 'poison_moat' || cTile.ground === 'ruin_wall' ||
                  !!cTile.building || !!cTile.buildingPartOf || !!cTile.ruin || !!cTile.crop || !!cTile.resource;
                cellOk = canAfford && !cBlocked;
              }
              ctx.fillStyle = cellOk ? 'rgba(56, 249, 215, 0.24)' : 'rgba(239, 68, 68, 0.34)';
              ctx.fillRect(cx, cy, TILE_SIZE, TILE_SIZE);
              if (fp.w > 1 || fp.h > 1) {
                ctx.strokeStyle = cellOk ? 'rgba(56, 249, 215, 0.55)' : 'rgba(248, 113, 113, 0.85)';
                ctx.lineWidth = 1;
                ctx.strokeRect(cx + 0.5, cy + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
                if (!cellOk) {
                  ctx.strokeStyle = 'rgba(254, 202, 202, 0.9)';
                  ctx.lineWidth = 1.5;
                  ctx.beginPath();
                  ctx.moveTo(cx + 8, cy + 8); ctx.lineTo(cx + TILE_SIZE - 8, cy + TILE_SIZE - 8);
                  ctx.moveTo(cx + TILE_SIZE - 8, cy + 8); ctx.lineTo(cx + 8, cy + TILE_SIZE - 8);
                  ctx.stroke();
                }
              }
            }
          }

          // 预览建筑半透明合并大精灵（完整居中贴合 sizeW × sizeH 占地！）
          let roofY = hy;
          if (bSelId !== '__demolish__') {
            const pSpr = buildingPreview(this.sprites, bSelId, world.operation ? null : lit, {dir: game.buildDir}, fpW, fpH);
            if (pSpr) {
              ctx.save();
              ctx.globalAlpha = canBuildHere ? 0.68 : 0.42;
              const bw = pSpr.drawW || pSpr.width;
              const bh = pSpr.drawH || pSpr.height;
              roofY = Math.min(hy, hy + fpH - bh);
              ctx.drawImage(pSpr, Math.floor(hx + (fpW - bw) / 2), Math.floor(hy + fpH - bh), bw, bh);
              ctx.restore();
            } else if (bSelId === 'armory') {
              ctx.save();
              ctx.globalAlpha = canBuildHere ? 0.68 : 0.42;
              this._drawArmoryFallback(ctx, hx, hy, fpW, fpH, elapsed);
              ctx.restore();
            }
          }

          // 多格/单格整体外框
          ctx.strokeStyle = canBuildHere ? '#38f9d7' : '#ef4444';
          ctx.lineWidth = 2;
          ctx.strokeRect(hx + 1, hy + 1, fpW - 2, fpH - 2);

          // 多格建筑尺寸提示胶囊（纯中文 + 尺寸如 3×3 / 3×2 / 2×2，0 系统 Emoji！）
          if (fp.w > 1 || fp.h > 1) {
            const fpTag = `${stripCanvasEmoji(bDef?.name || bSelId)} · ${fp.w}×${fp.h}`;
            previewLabel(ctx, fieldBounds(this), fpTag, hx + fpW / 2, roofY, hy + fpH,
              canBuildHere ? '#38f9d7' : '#ef4444', canBuildHere ? '#a5f3fc' : '#fecaca');
          }

          // 放置聚灵阵柱时，自动轻显周边 2~4 格齐平的已有阵柱青玉对齐虚线，方便手工结出 3×3~5×5 四角聚灵大阵！
          if (bSelId === 'array_pillar') {
            ctx.save();
            ctx.strokeStyle = 'rgba(56, 249, 215, 0.62)';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([4, 3]);
            for (const step of [2, 3, 4]) {
              for (const [ox, oy] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
                const nt = fetchTile(world, tx + ox, ty + oy, false);
                if (nt?.building && !nt.building.blueprint && nt.building.id === 'array_pillar') {
                  ctx.beginPath();
                  ctx.moveTo(hx + 16, hy + 16);
                  ctx.lineTo((tx + ox) * TILE_SIZE + 16, (ty + oy) * TILE_SIZE + 16);
                  ctx.stroke();
                }
              }
            }
            ctx.setLineDash([]);
            ctx.restore();
          }

          // 方向预览箭头
          if (bDef?.isBelt || (bDef?.isMachine && bSelId !== 'collector' && bSelId !== 'grand_warehouse' && bSelId !== 'armory')) {
            const d = game.buildDir ?? 1;
            ctx.fillStyle = '#090e16';
            ctx.fillRect(hx + 12 + DIR_DX[d] * 10, hy + 12 + DIR_DY[d] * 10, 8, 8);
            ctx.fillStyle = '#facc15';
            ctx.fillRect(hx + 13 + DIR_DX[d] * 10, hy + 13 + DIR_DY[d] * 10, 6, 6);
          }
        } else {
          const activeSlot = game.getActiveSlot?.();
          if (activeSlot?.type === 'tool' && UPGRADEABLE_TOOLS.includes(activeSlot.id) && game.player && game.controlMode === 'rpg' && !game.activeZoneTool) {
            const hoe = activeSlot.id === 'tool_hoe';
            const aim = hoe ? null : resolveHarvestTarget(world, game.player, activeSlot.id, tx, ty, game.mouse);
            const ax = aim?.x ?? tx, ay = aim?.y ?? ty;
            const offsets = getToolSweepOffsets(game, activeSlot.id, game.player.x, game.player.y, ax, ay);
            const distOk = hoe ? Math.hypot(hx + 16 - game.player.x, hy + 16 - game.player.y) <= TOOL_REACH : !!aim;
            const strokeCol = distOk
              ? (activeSlot.id === 'tool_hoe' ? 'rgba(74, 222, 128, 0.85)' : activeSlot.id === 'tool_axe' ? 'rgba(251, 191, 36, 0.85)' : 'rgba(56, 189, 248, 0.85)')
              : 'rgba(248, 113, 113, 0.45)';
            const fillCol = distOk
              ? (activeSlot.id === 'tool_hoe' ? 'rgba(74, 222, 128, 0.14)' : activeSlot.id === 'tool_axe' ? 'rgba(251, 191, 36, 0.14)' : 'rgba(56, 189, 248, 0.14)')
              : 'rgba(248, 113, 113, 0.08)';
            ctx.save();
            ctx.lineWidth = 1.5;
            for (const [ox, oy] of offsets) {
              const cx = (ax + ox) * TILE_SIZE;
              const cy = (ay + oy) * TILE_SIZE;
              if (offsets.length === 1 && !aim) continue;
              if (!hoe && (ox || oy) && Math.hypot(cx + 16 - game.player.x, cy + 16 - game.player.y) > TOOL_REACH) continue;
              ctx.fillStyle = fillCol;
              ctx.fillRect(cx + 1, cy + 1, TILE_SIZE - 2, TILE_SIZE - 2);
              ctx.strokeStyle = strokeCol;
              ctx.strokeRect(cx + 1, cy + 1, TILE_SIZE - 2, TILE_SIZE - 2);
            }
            ctx.restore();
          }
          // 非建造态取消整格方框线：仅对可交互目标（灵田/矿脉/山岩/建筑/废墟）轻绘四角极细金角标！
          const hTile = fetchTile(world, tx, ty, false);
          if (hTile && (hTile.crop || hTile.tilled || hTile.building || hTile.resource || hTile.ruin || hasMountainRock(hTile))) {
            ctx.fillStyle = 'rgba(233, 196, 106, 0.62)';
            ctx.fillRect(hx + 1, hy + 1, 5, 1); ctx.fillRect(hx + 1, hy + 1, 1, 5);
            ctx.fillRect(hx + TILE_SIZE - 6, hy + 1, 5, 1); ctx.fillRect(hx + TILE_SIZE - 2, hy + 1, 1, 5);
            ctx.fillRect(hx + 1, hy + TILE_SIZE - 2, 5, 1); ctx.fillRect(hx + 1, hy + TILE_SIZE - 6, 1, 5);
            ctx.fillRect(hx + TILE_SIZE - 6, hy + TILE_SIZE - 2, 5, 1); ctx.fillRect(hx + TILE_SIZE - 2, hy + TILE_SIZE - 6, 1, 5);
          }
          if (hTile?.crop) {
            const crop = hTile.crop;
            const cdef = CROPS[crop.id];
            const cName = cdef?.name || '灵植';
            const maxG = Math.max(1, crop.maxGrowth || 1);
            const ratio = crop.growth / maxG;
            let cLabel, borderCol, textCol;
            if (ratio >= 1) {
              cLabel = `${cName} · 已成熟`;
              borderCol = '#4ade80';
              textCol = '#dcfce7';
            } else {
              const season = SEASONS[game.seasonIdx || 0];
              const inSeason = !cdef?.seasons || cdef.seasons.includes(season?.id) ? 1.0 : 0.45;
              const waterBoost = hTile.watered ? 1.4 : 0.45;
              const infusedBoost = hTile.spiritInfused ? 1.35 : 1.0;
              const rate = Math.max(0.12, (season?.cropMult || 1) * inSeason * waterBoost * infusedBoost);
              const secs = Math.max(1, Math.ceil((maxG - crop.growth) / rate));
              cLabel = hTile.watered ? `${cName} · ${secs}s` : `${cName} · 缺水 ${secs}s`;
              borderCol = hTile.watered ? '#38f9d7' : '#f59e0b';
              textCol = hTile.watered ? '#e0f2fe' : '#fde68a';
            }
            ctx.font = 'bold 9px Microsoft YaHei';
            ctx.textAlign = 'center';
            const cw = Math.ceil(ctx.measureText(cLabel).width) + 10;
            const cx0 = Math.floor(hx + 16 - cw / 2);
            const cy0 = hy - 17;
            ctx.fillStyle = 'rgba(18, 22, 24, 0.88)';
            ctx.fillRect(cx0, cy0, cw, 13);
            ctx.strokeStyle = borderCol;
            ctx.lineWidth = 1;
            ctx.strokeRect(cx0 + 0.5, cy0 + 0.5, cw - 1, 12);
            ctx.fillStyle = textCol;
            ctx.fillText(cLabel, hx + 16, cy0 + 10);
          } else if (hTile?.building && !hTile.building.blueprint && (hTile.building.opStatus === 'no_power' || hTile.building.opStatus === 'no_ore' || hTile.building.opStatus === 'jammed')) {
            const st = hTile.building.opStatus;
            const dLabel = st === 'no_power' ? '缺电停机' : st === 'no_ore' ? '矿脉枯竭' : '输出堵塞';
            const dBorder = st === 'no_power' ? '#ef4444' : st === 'no_ore' ? '#f59e0b' : '#f97316';
            ctx.font = 'bold 9px Microsoft YaHei';
            ctx.textAlign = 'center';
            const dw0 = Math.ceil(ctx.measureText(dLabel).width) + 10;
            const dx0 = Math.floor(hx + 16 - dw0 / 2);
            const dy0 = hy - 17;
            ctx.fillStyle = 'rgba(24, 14, 14, 0.92)';
            ctx.fillRect(dx0, dy0, dw0, 13);
            ctx.strokeStyle = dBorder;
            ctx.lineWidth = 1;
            ctx.strokeRect(dx0 + 0.5, dy0 + 0.5, dw0 - 1, 12);
            ctx.fillStyle = '#fef3c7';
            ctx.fillText(dLabel, hx + 16, dy0 + 10);
          } else if (hTile?.resource?.vein && typeof hTile.resource.reserves === 'number') {
            const rem = Math.max(0, Math.ceil(hTile.resource.reserves));
            const rLabel = `储量: ${rem}`;
            ctx.font = 'bold 9px Microsoft YaHei';
            ctx.textAlign = 'center';
            const rw = Math.ceil(ctx.measureText(rLabel).width) + 10;
            const rx = Math.floor(hx + 16 - rw / 2);
            const ry = hy - 16;
            ctx.fillStyle = 'rgba(24, 18, 14, 0.92)';
            ctx.fillRect(rx, ry, rw, 13);
            ctx.strokeStyle = rem < 30 ? '#f97316' : '#d8ae5e';
            ctx.lineWidth = 1;
            ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, 12);
            ctx.fillStyle = rem < 30 ? '#fdba74' : '#f3e8d2';
            ctx.fillText(rLabel, hx + 16, ry + 10);
          } else if (hasMountainRock(hTile)) {
            const rt = getRockType(hTile);
            const rLabel = rt === 'crystal_seam' ? '原灵晶脉 · 可镐挖'
              : rt === 'iron_seam' ? '玄铁矿脉 · 可镐挖'
              : rt === 'copper_seam' ? '赤铜矿脉 · 可镐挖'
              : rt === 'coal_seam' ? '灵炭矿脉 · 可镐挖'
              : rt === 'marble' ? '汉白山岩 · 可掏洞'
              : rt === 'slate' ? '青玄山岩 · 可掏洞'
              : '花岗山岩 · 可掏洞';
            const rBorder = rt === 'crystal_seam' ? '#38f9d7'
              : rt === 'copper_seam' ? '#fb923c'
              : rt === 'coal_seam' ? '#f59e0b'
              : rt === 'iron_seam' ? '#cbd5e1' : '#a8a29e';
            ctx.font = 'bold 9px Microsoft YaHei';
            ctx.textAlign = 'center';
            const rw = Math.ceil(ctx.measureText(rLabel).width) + 10;
            const rx = Math.floor(hx + 16 - rw / 2);
            const ry = hy - 16;
            ctx.fillStyle = 'rgba(20, 18, 22, 0.90)';
            ctx.fillRect(rx, ry, rw, 13);
            ctx.strokeStyle = rBorder;
            ctx.lineWidth = 1;
            ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, 12);
            ctx.fillStyle = '#f3e8d2';
            ctx.fillText(rLabel, hx + 16, ry + 10);
          }
          // v3.2.3 手感 #3：筑基起非建造/弹窗态，在鼠标目标格轻绘克制【境界神通落点预览】！
          if (!this._hoverTrophy && !inBuildOrPlanMode && !game.ui?.currentModal && !game.activeEvent && !game.npcDialogueOpen && !p?.downed) {
            this._renderRealmPowerPreview(ctx, game, world, tx, ty, elapsed);
          }
        }
      }
    }

    // 宗门上帝模式框选矩形 & 自定义蓝图框选复制框
    if (game.boxSelect) {
      const bs = game.boxSelect;
      ctx.fillStyle = 'rgba(56,249,215,0.16)';
      ctx.strokeStyle = '#38f9d7';
      ctx.lineWidth = 1.5;
      ctx.fillRect(bs.x1, bs.y1, bs.x2 - bs.x1, bs.y2 - bs.y1);
      ctx.strokeRect(bs.x1, bs.y1, bs.x2 - bs.x1, bs.y2 - bs.y1);
    }
    const bpCap = game.blueprintCaptureBox || game.blueprintDrag || null;
    if (bpCap) {
      this._renderBlueprintCaptureBox(ctx, bpCap, elapsed);
    }

    ctx.restore();

    // 5. 季节色调 + 血月红雾 + 动态黑夜挖空光照层 + 像素雨雪
    this._renderAtmosphereAndLighting(ctx, game, W, H, lightSources, dt, elapsed);
    lit?.finish(ctx, game, W, H, eff, worldTx, worldTy, dpr);
    if (game.activeLayer === 'surface' || game.activeLayer === 'cavern') {
      ctx.save();
      ctx.setTransform(eff, 0, 0, eff, worldTx, worldTy);
      drawBearing(ctx, game, markCover, markView);
      if (game.hillSigils?.target) drawHills(ctx,game,this.sprites,true);
      ctx.restore();
    }

    // 5.2 黄昏与静夜流萤（绘制在黑夜遮罩之上，河岸灵竹间金色萤火点点生辉！）
    if (game.activeLayer === 'surface') {
      if (world.landmarks?.length) renderWonderSanctuaryOverlay(ctx, game, { W, H, cam, zoom, shakeX, shakeY });
      const tod = game.timeOfDay ?? 10;
      if (tod >= 17.5 || tod < 6.0) {
        this._renderNightFireflies(ctx, game, world, minTx, maxTx, minTy, maxTy, cam, W, H, shakeX, shakeY, elapsed, dt);
      }
      // 5.3 四季佳节孔明灯与偶发彩色像素烟花（穿越夜色与霞光缓缓升空！）
      if (game.festivalActive || (Array.isArray(game.skyLanterns) && game.skyLanterns.length > 0) || (game._festivalLanternBurst || 0) > 0) {
        this._renderFestivalCelebration(ctx, game, cam, W, H, elapsed, dt);
      }
      // 5.35 v2.9 流域生态微景（高灵气青萤漫舞 + 太古山灵苏醒轻震波纹；严格居于 5.45 危险红圈之下！）
      if (game.ecology) {
        this._renderBasinEcologyFx(ctx, game, world, currentEnemies, cam, W, H, shakeX, shakeY, elapsed, dt);
      }
      // 5.36 v3.0 天穹极光裂变（高轨母舰临凡时的星海青紫极光幕，严格居于 5.45 预警红圈之下！）
      if (game.orbitalDescent) {
        this._renderSkyAuroraFission(ctx, game, W, H, elapsed);
      }
    }

    // 5.365 v3.2.3 轻盈氛围空气微粒（白日微风浮尘/淡绯零星落瓣、黄昏暖金尘埃、入夜零星流萤，帧耗 < 0.3ms，严格居于 5.45 预警之下！）
    if (game.activeLayer === 'surface' && !lowFx) {
      this._renderAmbientAirMotes(ctx, game, W, H, dt, elapsed);
    }

    // 5.37 v3.2 上古秘境虚空试炼结界微光暗角（严格居于 5.45 危险预警之下，绝不遮挡红圈！）
    if (game.activeLayer === 'rift' || game.expeditions?.active) {
      this._renderRiftArenaAtmosphere(ctx, game, W, H, elapsed);
    }

    // 5.38 v3.0 赛博义体【夜视灵瞳】翡翠夜视微光滤镜（静谧护眼，严格居于 5.45 危险预警之下！）
    if (this._isNightVisionActive(game)) {
      this._renderNightVisionOverlay(ctx, W, H, elapsed);
    }

    // 5.4 伙伴羁绊终章・城头剑舞月华银光 / 漫天桃花剑影 / 金色长明灯升腾特效 (game._bondCeremonyFx)
    if (game._bondCeremonyFx || this._bondCeremonyFade > 0.01) {
      this._renderBondCeremonyFx(ctx, game, W, H, elapsed, dt);
    }

    // 5.42 v3.3.0 元婴 [R] 一剑断江前 0.16s 电影感拔剑蓄势微暗与银青寒芒 (game.swordDrawFlash > 0)
    if ((game.swordDrawFlash || 0) > 0.002 && p) {
      this._renderSwordDrawFlash(ctx, game, p, cam, W, H, zoom, shakeX, shakeY, reducedFlash);
    }

    // 5.45 严格分层渲染铁律：Boss 危险预警（含 v3.8.0 BossPatterns 四类预警）+ 天基光矛/空投舱锁定圈绝对置顶于所有装饰粒子与黑夜暗幕之上！
    const hasOrbitalWarnings = !!(
      game.activeLayer === 'surface' && (
        game.orbitalDescent?.strikes?.length > 0 ||
        game.orbitalDescent?.dropPods?.length > 0 ||
        game.raidDirector?.dropPods?.length > 0 ||
        game.raidDirector?.activeRaid?.dropPods?.length > 0
      )
    );
    const bossPatternTelegraphs = typeof BossPatterns.getActiveBossTelegraphs === 'function'
      ? BossPatterns.getActiveBossTelegraphs(game)
      : [];
    const hasLegacyTelegraphs = Array.isArray(game.telegraphs) && game.telegraphs.length > 0;
    if (hasLegacyTelegraphs || bossPatternTelegraphs.length > 0 || hasOrbitalWarnings) {
      let mergedTelegraphs = null;
      if (hasLegacyTelegraphs && bossPatternTelegraphs.length > 0) {
        mergedTelegraphs = [];
        const seenTgIds = new Set();
        for (const tg of game.telegraphs) {
          if (!tg) continue;
          if (tg.id) seenTgIds.add(tg.id);
          mergedTelegraphs.push(tg);
        }
        for (const tg of bossPatternTelegraphs) {
          if (!tg) continue;
          if (tg.id && seenTgIds.has(tg.id)) continue;
          if (tg.id) seenTgIds.add(tg.id);
          mergedTelegraphs.push(tg);
        }
      } else if (bossPatternTelegraphs.length > 0) {
        mergedTelegraphs = bossPatternTelegraphs;
      } else if (hasLegacyTelegraphs) {
        mergedTelegraphs = game.telegraphs;
      }
      ctx.save();
      ctx.translate(Math.floor(W / 2) + shakeX, Math.floor(H / 2) + shakeY);
      ctx.scale(zoom, zoom);
      ctx.translate(-Math.floor(cam.x), -Math.floor(cam.y));
      ctx.imageSmoothingEnabled = false;
      if (mergedTelegraphs && mergedTelegraphs.length > 0) {
        this._renderTelegraphs(ctx, mergedTelegraphs, elapsed);
      }
      if (hasOrbitalWarnings) {
        this._renderOrbitalStrikeWarnings(ctx, game, elapsed);
      }
      ctx.restore();
    }

    // 5.48 开发者工作台画布调试覆层（世界空间 + 稍后屏幕空间；零开销 O(1) 短路检查）
    let activeDevOverlays = null;
    const devOverlayFlags = game._devOverlays;
    if (devOverlayFlags && typeof devOverlayFlags === 'object' && typeof CoreRegistry.listDevOverlays === 'function') {
      let hasAnyDevOverlay = false;
      for (const k in devOverlayFlags) {
        if (devOverlayFlags[k]) {
          hasAnyDevOverlay = true;
          break;
        }
      }
      if (hasAnyDevOverlay) {
        const registered = CoreRegistry.listDevOverlays();
        if (Array.isArray(registered) && registered.length > 0) {
          activeDevOverlays = registered.filter((ov) => ov && ov.id && devOverlayFlags[ov.id]);
        }
      }
    }
    if (activeDevOverlays && activeDevOverlays.length > 0) {
      let hasWorldOverlay = false;
      for (let i = 0; i < activeDevOverlays.length; i++) {
        if (typeof activeDevOverlays[i].renderWorld === 'function') {
          hasWorldOverlay = true;
          break;
        }
      }
      if (hasWorldOverlay) {
        const worldView = { cam, zoom, W, H, world, currentEnemies, elapsed, shakeX, shakeY };
        ctx.save();
        ctx.translate(Math.floor(W / 2) + shakeX, Math.floor(H / 2) + shakeY);
        ctx.scale(zoom, zoom);
        ctx.translate(-Math.floor(cam.x), -Math.floor(cam.y));
        ctx.imageSmoothingEnabled = false;
        for (let i = 0; i < activeDevOverlays.length; i++) {
          const ov = activeDevOverlays[i];
          if (typeof ov.renderWorld !== 'function') continue;
          ctx.save();
          try {
            ov.renderWorld(ctx, game, worldView);
          } catch (_) {}
          ctx.restore();
        }
        ctx.restore();
      }
    }

    // 5.5 玩家受击红边血晕暗角 (game.damageVignette，尊重 reducedFlash 减弱闪光)
    if ((game.damageVignette || 0) > 0.01) {
      this._renderDamageVignette(ctx, W, H, game.damageVignette * (reducedFlash ? 0.48 : 1));
    }

    // 5.8 黄金 180 秒搜刮废墟步骤：当未搜刮废墟在视野外时，在画布边缘绘制极简国风金色菱形方向指针
    if (
      game.activeLayer === 'surface' && !game.tutorialDone &&
      (game.tutorialProgress?.id === 'ch3_ruins' || game.tutorialStep === 2)
    ) {
      this._renderTutorialRuinPointer(ctx, game, world, cam, W, H, elapsed);
    }

    // 5.85 v3.1 联机队友屏幕边缘方向指示箭头（移至 Layer 6.3 渲染，确保紧急 SOS 求救箭头永不被连斩框遮挡！）

    // 6. 屏幕顶部中央 Boss 史诗血条（绘制在光照之上，黑夜矿洞依然极度清晰；遇顶中门人头像条自动下移至 y=78 避让！）
    drawFieldText(ctx, game, this, W, H, stripCanvasEmoji);
    if (this._hoverTrophy && !game.hasBlockingModal && !game.ui?.currentModal && !game.buildSelection) {
      drawTrophyHint(ctx,game,trophyHint(game,this._hoverTrophy.drop),W,H);
    }
    if (spell && !this._hoverTrophy) drawScrollPrompt(ctx,this.sprites,game,spell,W,H);
    if (aimSlot?.type==='weapon') {
      drawFormGauge(ctx,this.sprites,formReadout(game),game.mouse.x,game.mouse.y,W,H);
      drawArmsGauge(ctx,this.sprites,armsGauge(game),game.mouse.x,game.mouse.y,W,H);
    }
    this._renderBossHealthBar(ctx, currentEnemies, W, dt, elapsed, game);

    // 6.2 v3.2 右中/右上霸气像素连斩计数器（带弹性缩放与渐隐能量条，0 遮挡！）
    const comboActiveRect = game.comboStreak ? this._renderComboCounter(ctx, game, W, H, dt, elapsed) : null;

    // 6.3 v3.1/v3.2 联机队友屏幕边缘方向指示箭头（智能避让连斩框，离屏队友与红金 SOS 求救永不遮挡、永不走丢！）
    if (remotePlayers.length > 0) {
      this._renderCoopEdgeIndicators(ctx, remotePlayers, cam, W, H, elapsed, comboActiveRect);
    }

    // 7. 渲染实时像素小地图
    if (this.minimap && this.mctx && p) {
      this._renderMinimap(game, world, currentEnemies);
    }

    // 7.5 开发者工作台画布调试覆层（屏幕空间）
    if (activeDevOverlays && activeDevOverlays.length > 0) {
      const screenView = { cam, zoom, W, H, world, currentEnemies, elapsed };
      for (let i = 0; i < activeDevOverlays.length; i++) {
        const ov = activeDevOverlays[i];
        if (typeof ov.renderScreen !== 'function') continue;
        ctx.save();
        try {
          ov.renderScreen(ctx, game, screenView);
        } catch (_) {}
        ctx.restore();
      }
    }

    // 8. v3.3.0 提交 PixiJS v8 WebGL2 帧渲染（单次 GPU Flush！）
    if (useGpu && this.gpu) {
      this.gpu.endFrame();
    }
    this._gpuActiveThisFrame = false;
  }

  // ===== 多格可走入现代废墟：保留霓虹屋顶氛围光，横幅字样仅靠近 4.5 格/悬停 2.5 格/规划态轻现！ =====
  _renderRuinStorefrontSigns(ctx, game, ruinBuildings, elapsed, lightSources) {
    ctx.save();
    for (const { tx, ty, rb } of ruinBuildings) {
      const rx = tx * TILE_SIZE;
      const ry = ty * TILE_SIZE;
      const bw = Math.max(2, rb.w || 5) * TILE_SIZE;
      const kind = rb.kind || 'ruin_mart';

      const theme = kind === 'ruin_pharm'
        ? { bar: '#0f3a4f', border: '#c96268', text: '#f6d4d6', prefix: '[医] ', rgb: '201,98,104' }
        : kind === 'ruin_hardware'
        ? { bar: '#4a3519', border: '#d9a452', text: '#f5e4bd', prefix: '[工] ', rgb: '217,164,82' }
        : kind === 'ruin_lab'
        ? { bar: '#142432', border: '#5ec9be', text: '#cdeeed', prefix: '[研] ', rgb: '94,201,190' }
        : { bar: '#183b2c', border: '#5fa876', text: '#d6eedc', prefix: '24H ', rgb: '95,168,118' };

      const pulse = 0.55 + 0.45 * Math.sin(elapsed * 3.2 + tx * 0.7);
      // 始终保留建筑北檐细窄彩色霓虹灯带与微光（零文字也能一眼辨识便利店/药房/工坊/科研所！）
      ctx.fillStyle = `rgba(${theme.rgb}, ${(0.35 + pulse * 0.35).toFixed(2)})`;
      ctx.fillRect(rx + 8, ry + 14, bw - 16, 3);
      lightSources.push({ x: rx + bw / 2, y: ry + 24, r: 105, color: `rgba(${theme.rgb},0.14)` });

      if (!this._shouldShowWorldLabel(game, rx + bw / 2, ry + 32, { nearTiles: 4.5, hoverTiles: 2.5, allowBuild: true })) {
        continue;
      }

      const cleanName = ((rb.name || '旧世建筑').replace(/^废墟[·•・\-\s]*/, '')).slice(0, 7);
      const title = cleanName.startsWith('24') && kind === 'ruin_mart' ? cleanName : `${theme.prefix}${cleanName}`;

      const signX = rx + 10;
      const signY = ry + 4;
      const signW = bw - 20;
      const signH = 16;

      ctx.fillStyle = 'rgba(10, 14, 22, 0.90)';
      ctx.fillRect(signX, signY, signW, signH);
      ctx.fillStyle = theme.bar;
      ctx.fillRect(signX + 2, signY + 2, signW - 4, signH - 4);
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(signX + 0.5, signY + 0.5, signW - 1, signH - 1);

      ctx.font = 'bold 9px Microsoft YaHei';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#090d14';
      ctx.fillText(title, Math.floor(rx + bw / 2) + 1, signY + 12);
      ctx.fillStyle = theme.text;
      ctx.fillText(title, Math.floor(rx + bw / 2), signY + 11);
    }
    ctx.restore();
  }

  // ===== 机器进度读取（支持 workProgress 与 timer 兼容）=====
  _getMachineProgress(b) {
    if (typeof b.workProgress === 'number') {
      return Math.max(0, Math.min(1, b.workProgress));
    }
    if (b.id === 'drill') {
      return b.timer > 0 ? Math.min(1, b.timer / 3.0) : 0;
    }
    if (b.id === 'furnace') {
      return b.inputItem ? Math.min(1, (b.timer || 0) / 2.6) : 0;
    }
    if (b.id === 'assembler') {
      return b.hasMat ? Math.min(1, (b.timer || 0) / 4.0) : 0;
    }
    return 0;
  }

  // ===== 灵能电网分路实时能量连线（v3.5.0 F9：缓存仅存拓扑与分路类型，颜色实时读取 game.power！） =====
  _renderPowerLines(ctx, game, world, minTx, maxTx, minTy, maxTy, elapsed, powerRatio) {
    const bSel = game.buildSelection;
    const bSelDef = bSel ? BUILDINGS[bSel] : null;
    const vivid = game.controlMode === 'colony'
      || !!(bSelDef && (bSelDef.cat === 'factory' || bSelDef.powerGen || bSelDef.powerUse));

    const pSummary = getPowerBranchState(game);
    const links = [];

    // 1) 优先使用 factory.js 提供的 game.powerLinks（世界像素坐标 + circuit 分路，绝不信任过期 powered 布尔！）
    if (Array.isArray(game.powerLinks) && game.powerLinks.length > 0) {
      const minX = (minTx - 6) * TILE_SIZE;
      const maxX = (maxTx + 6) * TILE_SIZE;
      const minY = (minTy - 6) * TILE_SIZE;
      const maxY = (maxTy + 6) * TILE_SIZE;

      for (const lk of game.powerLinks) {
        if (!lk) continue;
        const isTileCoord = !!lk.isTileCoord;
        const x1 = isTileCoord ? lk.x1 * TILE_SIZE + 16 : lk.x1;
        const y1 = isTileCoord ? lk.y1 * TILE_SIZE + 16 : lk.y1;
        const x2 = isTileCoord ? lk.x2 * TILE_SIZE + 16 : lk.x2;
        const y2 = isTileCoord ? lk.y2 * TILE_SIZE + 16 : lk.y2;
        if (Math.max(x1, x2) < minX || Math.min(x1, x2) > maxX || Math.max(y1, y2) < minY || Math.min(y1, y2) > maxY) {
          continue;
        }
        let circuit = typeof lk.circuit === 'string' && lk.circuit
          ? lk.circuit
          : (typeof lk.branch === 'string' && lk.branch ? lk.branch : null);
        if (!circuit) {
          if (lk.isBackbone) {
            circuit = 'backbone';
          } else {
            const ttx = Number.isFinite(lk.targetTx) ? Math.floor(lk.targetTx) : Math.floor(x2 / TILE_SIZE);
            const tty = Number.isFinite(lk.targetTy) ? Math.floor(lk.targetTy) : Math.floor(y2 / TILE_SIZE);
            const targetTile = this._getWorldTileDirect(world, ttx, tty, !!world.isInfinite, false);
            const targetId = lk.targetId || targetTile?.building?.id || targetTile?.buildingPartOf?.id || '';
            circuit = getPowerBranchState(game, targetId).branch;
          }
        }
        links.push({
          x1, y1, x2, y2,
          circuit,
          isBackbone: !!lk.isBackbone || circuit === 'backbone',
        });
      }
    } else {
      // 2) 自动扫描视野附近的发电机与用电设备（250ms TTL 仅缓存拓扑坐标与分路类型，颜色每帧实时读取！）
      const widP = this._getWorldId(world);
      const scanKey = `${widP}:${Math.floor(minTx / 4)}:${Math.floor(minTy / 4)}:${Math.floor(maxTx / 4)}:${Math.floor(maxTy / 4)}`;
      if (this._powerScanCache && this._powerScanKey === scanKey && (elapsed - this._powerScanTime) >= 0 && (elapsed - this._powerScanTime) < 0.25) {
        if (this._powerScanCache.length === 0) return;
        for (let i = 0; i < this._powerScanCache.length; i++) links.push(this._powerScanCache[i]);
      } else {
        const pad = 12;
        const isInf = !!world.isInfinite;
        const sMinX = isInf ? (minTx - pad) : Math.max(0, minTx - pad);
        const sMaxX = isInf ? (maxTx + pad) : Math.min(world.width - 1, maxTx + pad);
        const sMinY = isInf ? (minTy - pad) : Math.max(0, minTy - pad);
        const sMaxY = isInf ? (maxTy + pad) : Math.min(world.height - 1, maxTy + pad);
        const gens = [];
        const users = [];

        for (let ty = sMinY; ty <= sMaxY; ty++) {
          for (let tx = sMinX; tx <= sMaxX; tx++) {
            const b = this._getWorldTileDirect(world, tx, ty, isInf, false)?.building;
            if (!b || b.blueprint) continue;
            const def = BUILDINGS[b.id];
            if (!def) continue;
            if (POWER_GEN_IDS.has(b.id) || def.powerGen > 0) {
              gens.push({ x: tx * TILE_SIZE + 16, y: ty * TILE_SIZE + 14 });
            } else if (def.powerUse > 0) {
              users.push({
                x: tx * TILE_SIZE + 16,
                y: ty * TILE_SIZE + 14,
                circuit: getPowerBranchState(game, b.id, b).branch,
              });
            }
          }
        }

        const built = [];
        if (gens.length > 0) {
          const maxRangeSq = (15 * TILE_SIZE) ** 2;
          for (const u of users) {
            let best = null;
            let bestD = maxRangeSq;
            for (const g of gens) {
              const d = (g.x - u.x) ** 2 + (g.y - u.y) ** 2;
              if (d < bestD) { bestD = d; best = g; }
            }
            if (best) built.push({ x1: best.x, y1: best.y, x2: u.x, y2: u.y, circuit: u.circuit, isBackbone: false });
          }
          const genLinkSq = (11 * TILE_SIZE) ** 2;
          for (let i = 0; i < gens.length; i++) {
            for (let j = i + 1; j < gens.length; j++) {
              const d = (gens[i].x - gens[j].x) ** 2 + (gens[i].y - gens[j].y) ** 2;
              if (d < genLinkSq) {
                built.push({ x1: gens[i].x, y1: gens[i].y, x2: gens[j].x, y2: gens[j].y, circuit: 'backbone', isBackbone: true });
              }
            }
          }
        }
        this._powerScanKey = scanKey;
        this._powerScanTime = elapsed;
        this._powerScanCache = built;
        if (built.length === 0) return;
        for (let i = 0; i < built.length; i++) links.push(built[i]);
      }
    }

    if (links.length === 0) return;

    const baseAlpha = vivid ? 0.74 : 0.32;

    ctx.save();
    ctx.lineCap = 'square';
    for (let i = 0; i < links.length; i++) {
      const lk = links[i];
      const { x1, y1, x2, y2 } = lk;
      const isBackbone = !!lk.isBackbone || lk.circuit === 'backbone';
      let branchPowered = pSummary.gen > 0;
      let branchRatio = 1;
      if (lk.circuit === 'industry') {
        branchPowered = pSummary.poweredIndustry;
        branchRatio = pSummary.industryRatio;
      } else if (lk.circuit === 'defense') {
        branchPowered = pSummary.poweredDefense;
        branchRatio = pSummary.defenseRatio;
      } else if (lk.circuit === 'formation') {
        branchPowered = pSummary.poweredFormation;
        branchRatio = pSummary.formationRatio;
      } else if (lk.circuit === 'other') {
        branchPowered = pSummary.poweredOther;
        branchRatio = pSummary.otherRatio;
      }

      const mx = (x1 + x2) * 0.5;
      const my = (y1 + y2) * 0.5 + 8; // 微微垂坠感电缆弧度

      if (!branchPowered) {
        // 欠电/停电分路：红色断线虚线，绝不发送通电光珠！
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = `rgba(239, 68, 68, ${(vivid ? 0.85 : 0.52).toFixed(3)})`;
        ctx.lineWidth = vivid ? (isBackbone ? 2 : 1.5) : 1.2;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.quadraticCurveTo(mx, my, x2, y2);
        ctx.stroke();
        ctx.setLineDash([]);
        continue;
      }

      const isWarm = isBackbone || lk.circuit === 'defense' || lk.circuit === 'formation';
      const glowRgb = isWarm ? '233, 196, 106' : '56, 249, 215';
      const coreCol = isWarm ? '#facc15' : '#5eead4';

      // 外层灵能光晕线
      ctx.setLineDash([]);
      ctx.strokeStyle = `rgba(${glowRgb}, ${(baseAlpha * 0.40).toFixed(3)})`;
      ctx.lineWidth = (vivid ? 4 : 3) + (isBackbone ? 1 : 0);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(mx, my, x2, y2);
      ctx.stroke();

      // 内层导线核心
      ctx.strokeStyle = `rgba(${glowRgb}, ${baseAlpha.toFixed(3)})`;
      ctx.lineWidth = vivid ? (isBackbone ? 2 : 1.5) : 1;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(mx, my, x2, y2);
      ctx.stroke();

      // 沿导线流动的像素能量光珠 (仅通电分路流动，速度对齐分路实际供电比)
      const speed = Math.max(0.30, Math.min(1.0, branchRatio)) * 0.78;
      const t = (elapsed * speed + i * 0.23) % 1;
      const inv = 1 - t;
      const px = Math.floor(inv * inv * x1 + 2 * inv * t * mx + t * t * x2);
      const py = Math.floor(inv * inv * y1 + 2 * inv * t * my + t * t * y2);
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = vivid ? 0.95 : 0.65;
      ctx.fillRect(px - 1, py - 1, 3, 3);
      ctx.fillStyle = coreCol;
      ctx.fillRect(px - 2, py, 5, 1);

      // 接线端光点
      if (vivid) {
        ctx.fillStyle = coreCol;
        ctx.fillRect(Math.floor(x1 - 2), Math.floor(y1 - 2), 4, 4);
        ctx.fillRect(Math.floor(x2 - 2), Math.floor(y2 - 2), 4, 4);
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  // ===== v3.5.0 2×2 宗门军械库矢量像素兜底渲染（Sprites 未加载或无图时自动启用，绝不出现缺图黑块！） =====
  _drawArmoryFallback(ctx, px, py, fpW, fpH, elapsed = 0) {
    const w = Math.max(32, fpW || 64);
    const h = Math.max(32, fpH || 64);
    const x0 = Math.floor(px);
    const y0 = Math.floor(py);
    ctx.save();
    // 接地微影
    ctx.fillStyle = 'rgba(8, 12, 18, 0.36)';
    ctx.fillRect(x0 + 3, y0 + h - 8, w - 4, 9);
    // 石砌地基台座
    ctx.fillStyle = '#475163';
    ctx.fillRect(x0 + 3, y0 + h - 14, w - 6, 12);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(x0 + 4, y0 + h - 14, w - 8, 2);
    // 铁灰玄石库体墙壁
    ctx.fillStyle = '#252b36';
    ctx.fillRect(x0 + 5, y0 + 22, w - 10, h - 34);
    ctx.strokeStyle = '#475163';
    ctx.lineWidth = 1;
    ctx.strokeRect(x0 + 5.5, y0 + 22.5, w - 11, h - 35);
    // 双扇玄铁装甲库门 + 旧铜铆钉与青玉视窗
    const doorW = Math.floor((w - 22) * 0.5);
    const doorX = x0 + Math.floor((w - doorW * 2 - 2) * 0.5);
    const doorY = y0 + 30;
    const doorH = Math.max(14, h - 44);
    ctx.fillStyle = '#171b22';
    ctx.fillRect(doorX - 1, doorY - 1, doorW * 2 + 4, doorH + 2);
    ctx.fillStyle = '#334155';
    ctx.fillRect(doorX, doorY, doorW, doorH);
    ctx.fillRect(doorX + doorW + 2, doorY, doorW, doorH);
    // 铜金门框铆钉与剑盾徽印
    ctx.fillStyle = '#d4a652';
    ctx.fillRect(doorX + 2, doorY + 2, 2, 2);
    ctx.fillRect(doorX + doorW * 2 - 2, doorY + 2, 2, 2);
    ctx.fillRect(doorX + doorW - 2, doorY + Math.floor(doorH * 0.45), 6, 2);
    // 青玉灵能检视光隙
    const glowA = 0.65 + 0.30 * Math.sin(elapsed * 3.2);
    ctx.fillStyle = `rgba(56, 249, 215, ${glowA.toFixed(2)})`;
    ctx.fillRect(doorX + 3, doorY + 6, Math.max(3, doorW - 6), 2);
    ctx.fillRect(doorX + doorW + 5, doorY + 6, Math.max(3, doorW - 6), 2);
    // 左侧枪架微缩与右侧炮口轮廓
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(x0 + 7, y0 + 32, 2, 12);
    ctx.fillRect(x0 + 10, y0 + 34, 2, 10);
    ctx.fillStyle = '#b48a46';
    ctx.fillRect(x0 + w - 13, y0 + 38, 6, 4);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x0 + w - 9, y0 + 39, 3, 2);
    // 青瓦飞檐顶盖 + 旧铜金脊饰
    ctx.fillStyle = '#2d4554';
    ctx.fillRect(x0 + 2, y0 + 10, w - 4, 14);
    ctx.fillStyle = '#3f5f73';
    ctx.fillRect(x0 + 5, y0 + 6, w - 10, 6);
    ctx.fillStyle = '#5a8196';
    ctx.fillRect(x0 + 7, y0 + 7, w - 14, 2);
    // 飞檐翘角与铜金屋脊
    ctx.fillStyle = '#d4a652';
    ctx.fillRect(x0 + 1, y0 + 10, 3, 2);
    ctx.fillRect(x0 + w - 4, y0 + 10, 3, 2);
    ctx.fillRect(x0 + 8, y0 + 4, w - 16, 2);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(x0 + Math.floor(w * 0.5) - 3, y0 + 2, 6, 3);
    ctx.restore();
  }

  // ===== v3.5.0 破城火炮组矢量像素兜底渲染（优先用 sprites.units.siege_cannon，缺失时自动启用！） =====
  _drawSiegeCannonFallback(ctx, cx, bottomY, dw, dh, faceLeft = false, hitF = 0, elapsed = 0) {
    ctx.save();
    ctx.translate(Math.floor(cx), Math.floor(bottomY));
    ctx.scale((faceLeft ? -1 : 1) * (1 + hitF * 0.12), 1 - hitF * 0.10);
    // 炮手剪影（左后侧）
    ctx.fillStyle = '#334155';
    ctx.fillRect(-13, -18, 6, 9);
    ctx.fillStyle = '#f1c27d';
    ctx.fillRect(-12, -23, 5, 5);
    ctx.fillStyle = '#d4a652';
    ctx.fillRect(-13, -24, 7, 2);
    // 原木炮架底座
    ctx.fillStyle = '#7c4d2b';
    ctx.fillRect(-10, -10, 18, 5);
    ctx.fillStyle = '#9a6338';
    ctx.fillRect(-8, -12, 12, 3);
    // 玄铁青铜重炮身 + 铜箍与炮口光晕
    ctx.fillStyle = '#374151';
    ctx.fillRect(-7, -18, 21, 7);
    ctx.fillStyle = '#526071';
    ctx.fillRect(-6, -18, 18, 2);
    ctx.fillStyle = '#d4a652';
    ctx.fillRect(-4, -19, 2, 9);
    ctx.fillRect(5, -19, 2, 9);
    ctx.fillRect(12, -19, 3, 9);
    // 炮口火引微星
    ctx.fillStyle = hitF > 0 ? '#ffffff' : (Math.sin(elapsed * 8) > 0 ? '#f59e0b' : '#ef4444');
    ctx.fillRect(-9, -19, 2, 2);
    // 铁箍木辐双炮轮
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(-6, -9, 9, 9);
    ctx.fillRect(2, -8, 8, 8);
    ctx.fillStyle = '#925c33';
    ctx.fillRect(-4, -7, 5, 5);
    ctx.fillRect(4, -6, 4, 4);
    ctx.fillStyle = '#d4a652';
    ctx.fillRect(-2, -5, 2, 2);
    ctx.fillRect(5, -5, 2, 2);
    ctx.restore();
  }

  // ===== v3.5.0 宗门安全区青玉虚线灵脉结界与四向微光界碑（仅靠近边界 <= 9 格或 [F3] 物流/划区视图时淡雅浮现） =====
  _renderSafeZoneBoundary(ctx, game, world, minTx, maxTx, minTy, maxTy, elapsed = 0, logisticsOverlayOn = false) {
    if (!ctx || !game || !world || game.activeLayer !== 'surface') return false;
    const safeRadiusTiles = Number.isFinite(WorldMod.SAFE_ZONE_RADIUS_TILES)
      ? WorldMod.SAFE_ZONE_RADIUS_TILES
      : 24;
    if (safeRadiusTiles <= 0) return false;

    const center = typeof WorldMod.getSafeZoneCenter === 'function'
      ? WorldMod.getSafeZoneCenter(world)
      : { tx: Number.isFinite(world.spawnX) ? world.spawnX : 44, ty: Number.isFinite(world.spawnY) ? world.spawnY : 44 };
    const cxPx = (center.tx + 0.5) * TILE_SIZE;
    const cyPx = (center.ty + 0.5) * TILE_SIZE;
    const rPx = safeRadiusTiles * TILE_SIZE;

    const p = game.player;
    const hasPlayerPos = Boolean(p && Number.isFinite(p.x) && Number.isFinite(p.y));
    const pDistTiles = hasPlayerPos ? (Math.hypot(p.x - cxPx, p.y - cyPx) / TILE_SIZE) : Infinity;
    const distToEdgeTiles = Math.abs(pDistTiles - safeRadiusTiles);
    const zoneViewOn = Boolean(
      logisticsOverlayOn ||
      game.activeZoneTool ||
      game.zoneDrag ||
      game.colonyZoneDrag ||
      game.colony?.dragPreview ||
      game.colonyHud?.state?.zoneTool ||
      game.colonyHud?.state?.architectOpen && game.colonyHud?.state?.architectCategory === 'zones'
    );

    if (distToEdgeTiles > 9 && !zoneViewOn) return false;

    // 视口圆环快速剔除：若当前视野完全在圆环远内或远外，直接 0 绘制返回
    const viewMinX = (minTx - 2) * TILE_SIZE;
    const viewMaxX = (maxTx + 3) * TILE_SIZE;
    const viewMinY = (minTy - 2) * TILE_SIZE;
    const viewMaxY = (maxTy + 3) * TILE_SIZE;
    const nearX = Math.max(viewMinX, Math.min(cxPx, viewMaxX));
    const nearY = Math.max(viewMinY, Math.min(cyPx, viewMaxY));
    const minDistPx = Math.hypot(nearX - cxPx, nearY - cyPx);
    const farX = Math.abs(viewMinX - cxPx) > Math.abs(viewMaxX - cxPx) ? viewMinX : viewMaxX;
    const farY = Math.abs(viewMinY - cyPx) > Math.abs(viewMaxY - cyPx) ? viewMinY : viewMaxY;
    const maxDistPx = Math.hypot(farX - cxPx, farY - cyPx);
    if (minDistPx > rPx + 48 || maxDistPx < rPx - 48) return false;

    const prox = distToEdgeTiles <= 9 ? Math.max(0, Math.min(1, (9 - distToEdgeTiles) / 7)) : 0;
    const alpha = Math.max(zoneViewOn ? 0.50 : 0, prox * prox * 0.56);
    if (alpha <= 0.01) return false;

    const reducedFlash = Boolean(game?.a11y?.reducedFlash);
    const breath = reducedFlash ? 0.92 : (0.82 + 0.18 * Math.sin(elapsed * 2.4));

    ctx.save();
    ctx.lineCap = 'butt';
    // 外层极淡青玉灵脉晕带
    ctx.strokeStyle = `rgba(56, 249, 215, ${(alpha * 0.22 * breath).toFixed(3)})`;
    ctx.lineWidth = 3.5;
    ctx.setLineDash([10, 8]);
    ctx.lineDashOffset = reducedFlash ? 0 : (-elapsed * 9);
    ctx.beginPath();
    ctx.arc(cxPx, cyPx, rPx, 0, Math.PI * 2);
    ctx.stroke();

    // 内层清雅青玉虚线结界
    ctx.strokeStyle = `rgba(94, 234, 212, ${(alpha * 0.78 * breath).toFixed(3)})`;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(cxPx, cyPx, rPx, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // 45° 斜向微光灵珠点缀（仅视野内绘制）
    const diagStep = Math.SQRT1_2 * rPx;
    const diagPts = [
      [cxPx + diagStep, cyPx - diagStep],
      [cxPx + diagStep, cyPx + diagStep],
      [cxPx - diagStep, cyPx + diagStep],
      [cxPx - diagStep, cyPx - diagStep],
    ];
    for (let i = 0; i < diagPts.length; i++) {
      const [dx, dy] = diagPts[i];
      if (dx < viewMinX || dx > viewMaxX || dy < viewMinY || dy > viewMaxY) continue;
      ctx.fillStyle = `rgba(56, 249, 215, ${(alpha * 0.65 * breath).toFixed(3)})`;
      ctx.fillRect(Math.floor(dx - 2), Math.floor(dy - 2), 4, 4);
      ctx.fillStyle = `rgba(224, 255, 250, ${(alpha * 0.85).toFixed(3)})`;
      ctx.fillRect(Math.floor(dx - 1), Math.floor(dy - 1), 2, 2);
    }

    // 四向微光石标（北界 / 东界 / 南界 / 西界，纯像素石碑 + 发光灵纹，0 系统 Emoji）
    const cardinals = [
      { x: cxPx, y: cyPx - rPx, tag: '北界·安全区' },
      { x: cxPx + rPx, y: cyPx, tag: '东界·安全区' },
      { x: cxPx, y: cyPx + rPx, tag: '南界·安全区' },
      { x: cxPx - rPx, y: cyPx, tag: '西界·安全区' },
    ];
    ctx.font = 'bold 9px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let showedCardinalTag = false;

    for (let i = 0; i < cardinals.length; i++) {
      const c = cardinals[i];
      if (c.x < viewMinX || c.x > viewMaxX || c.y < viewMinY || c.y > viewMaxY) continue;
      const sx = Math.floor(c.x);
      const sy = Math.floor(c.y);

      ctx.globalAlpha = Math.min(0.92, alpha * 1.45);
      // 接地淡影
      ctx.fillStyle = 'rgba(8, 14, 18, 0.36)';
      ctx.fillRect(sx - 6, sy + 2, 12, 4);
      // 石碑台座与碑身
      ctx.fillStyle = '#475569';
      ctx.fillRect(sx - 6, sy, 12, 3);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(sx - 4, sy - 11, 8, 11);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(sx - 3, sy - 12, 6, 2);
      // 碑面微光青玉灵纹
      ctx.fillStyle = `rgba(56, 249, 215, ${(0.72 + 0.25 * breath).toFixed(2)})`;
      ctx.fillRect(sx - 1, sy - 9, 2, 7);
      ctx.fillRect(sx - 2, sy - 7, 4, 2);
      ctx.fillStyle = '#e0fffa';
      ctx.fillRect(sx - 1, sy - 7, 2, 2);

      // 靠近界碑或划区态展示极淡雅短铭牌
      if (zoneViewOn || (hasPlayerPos && Math.hypot(p.x - c.x, p.y - c.y) <= 7.5 * TILE_SIZE)) {
        const tw = 58;
        const tx0 = sx - Math.floor(tw * 0.5);
        const ty0 = sy - 27;
        ctx.fillStyle = 'rgba(17, 22, 29, 0.82)';
        ctx.fillRect(tx0, ty0, tw, 13);
        ctx.strokeStyle = 'rgba(62, 184, 154, 0.78)';
        ctx.lineWidth = 1;
        ctx.strokeRect(tx0 + 0.5, ty0 + 0.5, tw - 1, 12);
        ctx.fillStyle = '#99f6e4';
        ctx.fillText(c.tag, sx, ty0 + 7);
        showedCardinalTag = true;
      }
    }

    // 若玩家在非正四向位置临近边界（<= 3.8 格），在最近边界线上轻显一枚极简「灵脉界线」提示签
    if (!showedCardinalTag && hasPlayerPos && distToEdgeTiles <= 3.8 && pDistTiles > 0.5) {
      const ux = (p.x - cxPx) / (pDistTiles * TILE_SIZE);
      const uy = (p.y - cyPx) / (pDistTiles * TILE_SIZE);
      const bx = Math.floor(cxPx + ux * rPx);
      const by = Math.floor(cyPx + uy * rPx);
      if (bx >= viewMinX && bx <= viewMaxX && by >= viewMinY && by <= viewMaxY) {
        ctx.globalAlpha = Math.min(0.86, alpha * 1.4);
        const tw = 52;
        const tx0 = bx - Math.floor(tw * 0.5);
        const ty0 = by - 16;
        ctx.fillStyle = 'rgba(17, 22, 29, 0.78)';
        ctx.fillRect(tx0, ty0, tw, 12);
        ctx.strokeStyle = 'rgba(62, 184, 154, 0.72)';
        ctx.lineWidth = 1;
        ctx.strokeRect(tx0 + 0.5, ty0 + 0.5, tw - 1, 11);
        ctx.fillStyle = '#99f6e4';
        ctx.fillText('安全区界', bx, ty0 + 6.5);
      }
    }

    ctx.restore();
    return true;
  }

  // ===== RTS 战术行军线与集火破城指示线（v3.5.0 统一委托至 logisticsOverlay.renderTacticalOrderLines） =====
  _renderRtsOrders(ctx, game, world, elapsed, viewBounds = null) {
    return renderTacticalOrderLines(ctx, game, viewBounds, elapsed);
  }

  // ===== 精确剪影受击闪光叠加（复用 64×64 离屏缓存，尊重 game.a11y.reducedFlash 无障碍弱闪）=====
  _drawHitFlashSprite(ctx, spr, dx, dy, dw, dh, color = '#ffffff', alpha = 0.78) {
    const reduced = !!this._a11y?.reducedFlash;
    const effAlpha = reduced ? alpha * 0.35 : alpha;
    if (!spr || effAlpha <= 0.02) return;
    const effColor = (reduced && (color === '#ffffff' || color === '#fff')) ? '#cbd5e1' : color;
    const sw = Math.min(128, spr.width);
    const sh = Math.min(128, spr.height);
    const fctx = this._fctx;
    fctx.globalCompositeOperation = 'source-over';
    fctx.clearRect(0, 0, sw, sh);
    fctx.imageSmoothingEnabled = false;
    fctx.drawImage(spr, 0, 0, spr.width, spr.height, 0, 0, sw, sh);
    fctx.globalCompositeOperation = 'source-atop';
    fctx.fillStyle = effColor;
    fctx.fillRect(0, 0, sw, sh);
    fctx.globalCompositeOperation = 'source-over';

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, effAlpha));
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this._flashCanvas, 0, 0, sw, sh, Math.floor(dx), Math.floor(dy), Math.floor(dw), Math.floor(dh));
    ctx.restore();
  }

  // ===== 通用像素接地接触软影 (AO) + 统一右下斜向日照投影（彻底告别贴纸漂浮感！） =====
  _drawPixelShadow(ctx, cx, cy, w, h) {
    if (!Number.isFinite(cx) || !Number.isFinite(cy)) return;
    const rx = Math.max(4, w * 0.5);
    const ry = Math.max(2, h * 0.5);
    if (this._gpuActiveThisFrame && this.gpu) {
      this.gpu.pushShadow(Math.floor(cx + Math.min(6, rx * 0.36)), Math.floor(cy + Math.min(3, ry * 0.45)), rx * 1.06, ry * 0.88, 0.22, { rotation: 0.22 });
      this.gpu.pushShadow(Math.floor(cx), Math.floor(cy), rx * 0.92, ry * 0.82, 0.40);
      return;
    }
    ctx.save();
    // 1) 右下方向柔和日照斜影
    ctx.fillStyle = 'rgba(7, 13, 21, 0.20)';
    ctx.beginPath();
    ctx.ellipse(Math.floor(cx + Math.min(6, rx * 0.36)), Math.floor(cy + Math.min(3, ry * 0.45)), rx * 1.06, ry * 0.88, 0.22, 0, Math.PI * 2);
    ctx.fill();
    // 2) 脚底柔和接触阴影 (Contact AO)
    ctx.fillStyle = 'rgba(5, 9, 16, 0.34)';
    ctx.beginPath();
    ctx.ellipse(Math.floor(cx), Math.floor(cy), rx * 0.92, ry * 0.82, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(5, 9, 16, 0.22)';
    ctx.beginPath();
    ctx.ellipse(Math.floor(cx), Math.floor(cy), rx * 0.60, ry * 0.54, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ===== v3.3.1 跨格 44×58 古松 / 40×58 墨竹 Y 轴排序绘制（底部居中锚定 + 摇曳/受击 + 角色绕树后冠下微透显形！）=====
  _drawTallProp(ctx, game, item, elapsed, lowFx) {
    const { tile, res, rType, rSpr, tx, ty, px, py } = item;
    if (!rSpr) return;
    const w = rSpr.drawW || rSpr.width;
    const h = rSpr.drawH || rSpr.height;
    const dx = snapWorldCoord(px + (TILE_SIZE - w) / 2, rSpr);
    const dy = snapWorldCoord(py + TILE_SIZE - h, rSpr);
    const shaking = res.shakeTimer > 0;
    const flashing = res.hitFlash > 0;
    const physSway = Number.isFinite(tile._swayAngle) ? tile._swayAngle : (Number.isFinite(res._swayAngle) ? res._swayAngle : 0);

    // 玩家走到跨格高大古松/墨竹树冠正后方时，树冠轻透至 0.62，既有纵深遮挡又绝不丢角色视野！
    const p = game?.player;
    let canopyAlpha = 1;
    if (p && p.y < py + TILE_SIZE - 4 && p.y > dy + 2 && Math.abs(p.x - (px + 16)) < (w * 0.5 + 4)) {
      canopyAlpha = this._fieldLight?.active && !p.stealth ? 0.27 : 0.62;
    }

    if (shaking || flashing) {
      const s = Math.min(1, (res.shakeTimer || 0) / 0.26);
      const osc = Math.sin((res.shakeTimer || 0) * 52) * s;
      ctx.save();
      if (canopyAlpha < 1) ctx.globalAlpha = canopyAlpha;
      if (shaking) {
        ctx.translate(px + 16, py + TILE_SIZE);
        ctx.rotate(Math.max(-0.52, Math.min(0.52, osc * 0.055 + physSway)));
        ctx.translate(-(px + 16), -(py + TILE_SIZE));
        ctx.drawImage(rSpr, dx + Math.round(osc * 2), dy, w, h);
        if (flashing) {
          this._drawHitFlashSprite(ctx, rSpr, dx + Math.round(osc * 2), dy, w, h, '#ffffff', Math.min(0.85, (res.hitFlash / 0.12) * 0.72));
        }
      } else {
        ctx.drawImage(rSpr, dx, dy, w, h);
        if (flashing) {
          this._drawHitFlashSprite(ctx, rSpr, dx, dy, w, h, '#ffffff', Math.min(0.85, (res.hitFlash / 0.12) * 0.72));
        }
      }
      ctx.restore();
    } else if ((rType === 'bamboo' && game.activeLayer === 'surface' && !lowFx) || Math.abs(physSway) > 0.004) {
      const windAng = (rType === 'bamboo' && game.activeLayer === 'surface' && !lowFx)
        ? Math.sin(elapsed * 2.05 + tx * 0.52 + ty * 0.34) * (0.026 + (0.5 + 0.5 * Math.sin(elapsed * 0.65 + tx * 0.18)) * 0.028)
        : 0;
      const swayAng = Math.max(-0.48, Math.min(0.48, windAng + physSway));
      if (Math.abs(swayAng) < 0.014) {
        if (canopyAlpha < 1) {
          ctx.save();
          ctx.globalAlpha = canopyAlpha;
          ctx.drawImage(rSpr, dx, dy, w, h);
          ctx.restore();
        } else {
          ctx.drawImage(rSpr, dx, dy, w, h);
        }
      } else {
        ctx.save();
        if (canopyAlpha < 1) ctx.globalAlpha = canopyAlpha;
        ctx.translate(px + 16, py + TILE_SIZE);
        ctx.rotate(swayAng);
        ctx.drawImage(rSpr, dx - (px + 16), dy - (py + TILE_SIZE), w, h);
        ctx.restore();
      }
    } else if (canopyAlpha < 1) {
      ctx.save();
      ctx.globalAlpha = canopyAlpha;
      ctx.drawImage(rSpr, dx, dy, w, h);
      ctx.restore();
    } else {
      ctx.drawImage(rSpr, dx, dy, w, h);
    }

    if (!shaking && !flashing) this._fieldLight?.trees(ctx, dx, dy, w, h, rSpr, canopyAlpha);
    if (FELLABLE_TREE_TYPES.has(rType)) {
      const props=this.sprites.props;
      if (rType==='spirit_tree' && props.spirit_mote && this._frameDarkness>.03) {
        // 萤火独立于树干晃动。低特效模式只留树心一盏。
        const mote=props.spirit_mote;
        for (let j=0;j<(lowFx?1:3);j++) {
          const phase=elapsed*1.3+tx*3.1+ty*1.7+j*2.1;
          const x=dx+w*(j===0 ? .49 : j===1 ? .25 : .74)-mote.drawW/2+Math.round(3*Math.cos(phase));
          const y=dy+h*(j===0 ? .24 : j===1 ? .42 : .5)-mote.drawH/2+Math.round(3*Math.sin(phase));
          this._enqueueEmissive?.(mote,x,y,mote.drawW,mote.drawH,canopyAlpha*(.76+.23*Math.sin(phase)));
        }
      }
      if (rSpr._emissiveCanvas && !shaking && Math.abs(physSway)<.004)
        this._enqueueEmissive?.(rSpr,dx,dy,w,h,canopyAlpha);
      if (res.hp<res.maxHp) {
        const stage=Math.min(2,Math.floor((1-res.hp/res.maxHp)*3));
        const left=tile._cutFace!==-1;
        const scar=props['woodland_cut_'+(left?'left_':'right_')+('abc'[stage])];
        if (scar) ctx.drawImage(scar,px+16+(left?-1:1)*(2-stage)-scar.drawW/2,py+14,scar.drawW,scar.drawH);
      }
      const status=cupState(game,tile);
      const cup=status && props['woodland_cup_'+status];
      if (cup) ctx.drawImage(cup,px+6,py+4,cup.drawW,cup.drawH);
      return;
    }
    if (res.hp < res.maxHp) {
      this._drawHpBar(ctx, px + 4, Math.min(py - 4, dy + 4), 24, res.hp / res.maxHp, '#e9c46a');
    }
  }

  // ===== v3.3.1 自由成房/牧场柔和室内微光 + 四角聚灵大阵发光青玉阵线与旋转法阵纹（0 createRadialGradient！）=====
  _renderMultiBlockRoomsAndArrays(ctx, game, world, minTx, maxTx, minTy, maxTy, elapsed, useGpu, lightSources) {
    if (!world) return null;
    const rooms = Array.isArray(world.multiBlockRooms) ? world.multiBlockRooms : null;
    const arrays = Array.isArray(world.spiritArrays) ? world.spiritArrays : null;
    if ((!rooms || rooms.length === 0) && (!arrays || arrays.length === 0)) return null;

    const lowFx = !!this._a11y?.lowFx;
    const htx = game.hoverTile ? game.hoverTile.tx : -999999;
    const hty = game.hoverTile ? game.hoverTile.ty : -999999;
    const p = game.player;
    const ptx = p ? Math.floor(p.x / TILE_SIZE) : -999999;
    const pty = p ? Math.floor(p.y / TILE_SIZE) : -999999;
    const labels = [];

    // 1) 封闭房间（弟子厢房 / 天工工坊 / 宗门大库）& 封闭灵兽牧场
    if (rooms && rooms.length > 0) {
      for (let i = 0; i < rooms.length; i++) {
        const r = rooms[i];
        if (!r || !Array.isArray(r.tiles) || r.tiles.length === 0) continue;
        if (r.maxX < minTx - 1 || r.minX > maxTx + 1 || r.maxY < minTy - 1 || r.minY > maxTy + 1) continue;

        const rType = r.type || 'bedroom';
        const isPasture = rType === 'pasture';
        const isWorkshop = rType === 'workshop';
        const isStorage = rType === 'storage_hall';

        const fillCol = isPasture ? 'rgba(92, 206, 138, 0.11)'
          : isWorkshop ? 'rgba(249, 168, 76, 0.11)'
          : isStorage ? 'rgba(216, 174, 94, 0.09)'
          : 'rgba(255, 208, 128, 0.11)';
        const borderCol = isPasture ? 'rgba(104, 211, 145, 0.42)'
          : isWorkshop ? 'rgba(245, 158, 11, 0.40)'
          : isStorage ? 'rgba(216, 174, 94, 0.36)'
          : 'rgba(250, 204, 108, 0.42)';

        const house = !isPasture && game.activeLayer==='surface' && r.sheltered && r.width>=2 && r.height>=2;
        const floor = house && this.sprites.tiles?.[r.specialty==='industry'?'room_steel':'room_timber'];
        if (floor && !roomCutaway(game,r,world)) {
          (this._coveredRooms ??= new Set()).add(r);
        }
        if (floor) floorJoins(ctx,world,r,floor);
        ctx.fillStyle = fillCol;
        const rTiles = r.tiles;
        for (let ti = 0; ti < rTiles.length; ti++) {
          const rt = rTiles[ti];
          if (rt.x < minTx - 1 || rt.x > maxTx + 1 || rt.y < minTy - 1 || rt.y > maxTy + 1) continue;
          if (floor) ctx.drawImage(floor,rt.x*TILE_SIZE,rt.y*TILE_SIZE,TILE_SIZE,TILE_SIZE);
          else ctx.fillRect(rt.x * TILE_SIZE + 1, rt.y * TILE_SIZE + 1, TILE_SIZE - 2, TILE_SIZE - 2);
        }

        const bx = r.minX * TILE_SIZE;
        const by = r.minY * TILE_SIZE;
        const bw = (r.maxX - r.minX + 1) * TILE_SIZE;
        const bh = (r.maxY - r.minY + 1) * TILE_SIZE;
        const rCx = (Number.isFinite(r.cx) ? r.cx : (r.minX + r.maxX) * 0.5) * TILE_SIZE + 16;
        const rCy = (Number.isFinite(r.cy) ? r.cy : (r.minY + r.maxY) * 0.5) * TILE_SIZE + 16;

        ctx.save();
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 1;
        if (isPasture) ctx.setLineDash([5, 4]);
        if (!floor) ctx.strokeRect(bx + 1.5, by + 1.5, bw - 3, bh - 3);
        ctx.setLineDash([]);
        ctx.restore();

        if (!lowFx) {
          const glowKey = isPasture ? 'jade' : isWorkshop ? 'warmOrange' : 'warmGold';
          const glowRad = Math.min(130, Math.max(46, Math.max(bw, bh) * 0.55));
          this._drawGlowTex(ctx, glowKey, rCx, rCy, glowRad, isPasture ? 0.13 : 0.16);
        }
        if (lightSources && !isPasture) {
          lightSources.push({
            x: rCx,
            y: rCy,
            r: Math.min(180, Math.max(84, Math.max(bw, bh) * 0.65)),
            color: isWorkshop ? 'rgba(255,176,84,0.16)' : 'rgba(255,212,126,0.16)',
          });
        }

        const hoveredInside = (world._roomByTile instanceof Map)
          ? (world._roomByTile.get(`${htx},${hty}`) === r)
          : (htx >= r.minX && htx <= r.maxX && hty >= r.minY && hty <= r.maxY);
        const playerInside = (world._roomByTile instanceof Map)
          ? (world._roomByTile.get(`${ptx},${pty}`) === r)
          : (ptx >= r.minX && ptx <= r.maxX && pty >= r.minY && pty <= r.maxY);
        if (hoveredInside || playerInside) {
          const shortBonus = isPasture ? '驯兽 +50%' : isWorkshop ? r.bonusLabel : isStorage ? '集中仓储' : '休整 +45%';
          const cleanName = stripCanvasEmoji(r.name || (isPasture ? '灵兽牧场' : isWorkshop ? '天工工坊' : isStorage ? '宗门大库' : '弟子厢房'));
          labels.push({
            x: rCx,
            y: by - 14,
            text: `${cleanName} · ${shortBonus}`,
            border: isPasture ? '#4ade80' : isWorkshop ? '#f59e0b' : '#e9c46a',
            fg: isPasture ? '#dcfce7' : '#fef3c7',
          });
        }
      }
    }

    // 2) 四角聚灵大阵（4 根 array_pillar 围出 3×3~5×5 正方形 → 发光青玉阵线 + 地面缓缓旋转青玉八卦阵纹！）
    if (arrays && arrays.length > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.6);
      for (let i = 0; i < arrays.length; i++) {
        const a = arrays[i];
        if (!a) continue;
        if (a.maxX < minTx - 2 || a.minX > maxTx + 2 || a.maxY < minTy - 2 || a.minY > maxTy + 2) continue;

        const minX = a.minX ?? a.x ?? 0;
        const minY = a.minY ?? a.y ?? 0;
        const maxX = a.maxX ?? (minX + (a.width || 3) - 1);
        const maxY = a.maxY ?? (minY + (a.height || 3) - 1);
        const p0x = minX * TILE_SIZE + 16, p0y = minY * TILE_SIZE + 16;
        const p1x = maxX * TILE_SIZE + 16, p1y = minY * TILE_SIZE + 16;
        const p2x = maxX * TILE_SIZE + 16, p2y = maxY * TILE_SIZE + 16;
        const p3x = minX * TILE_SIZE + 16, p3y = maxY * TILE_SIZE + 16;
        const cxW = (p0x + p2x) * 0.5;
        const cyW = (p0y + p2y) * 0.5;
        const spanPx = Math.max(TILE_SIZE * 2, p1x - p0x);
        const sigilR = Math.max(20, spanPx * 0.34);

        // 柔和青玉阵域地气底光 + 预烘焙柔光贴图（0 createRadialGradient！）
        ctx.fillStyle = `rgba(56, 249, 215, ${(0.055 + pulse * 0.03).toFixed(3)})`;
        ctx.fillRect(p0x, p0y, p1x - p0x, p3y - p0y);
        if (!lowFx) {
          this._drawGlowTex(ctx, 'jade', cxW, cyW, spanPx * 0.68, 0.19 + pulse * 0.08);
          this._drawGlowTex(ctx, 'jade', p0x, p0y, 26, 0.24 + pulse * 0.08);
          this._drawGlowTex(ctx, 'jade', p1x, p1y, 26, 0.24 + pulse * 0.08);
          this._drawGlowTex(ctx, 'jade', p2x, p2y, 26, 0.24 + pulse * 0.08);
          this._drawGlowTex(ctx, 'jade', p3x, p3y, 26, 0.24 + pulse * 0.08);
        }

        ctx.save();
        // 外层宽柔和发光青玉阵线 + 内层晶莹灵流芯线
        ctx.strokeStyle = `rgba(46, 196, 182, ${(0.28 + pulse * 0.16).toFixed(3)})`;
        ctx.lineWidth = 4;
        ctx.strokeRect(p0x, p0y, p1x - p0x, p3y - p0y);

        ctx.strokeStyle = `rgba(148, 252, 232, ${(0.72 + pulse * 0.22).toFixed(3)})`;
        ctx.lineWidth = 1.4;
        ctx.strokeRect(p0x, p0y, p1x - p0x, p3y - p0y);

        // 隐约对角导灵金丝线
        ctx.strokeStyle = `rgba(233, 196, 106, ${(0.18 + pulse * 0.10).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(p0x, p0y); ctx.lineTo(p2x, p2y);
        ctx.moveTo(p1x, p1y); ctx.lineTo(p3x, p3y);
        ctx.stroke();

        // 四边沿阵线游走的青玉灵光流珠
        if (!lowFx) {
          const tFlow = (elapsed * 0.38) % 1;
          const edges = [
            [p0x, p0y, p1x, p1y],
            [p1x, p1y, p2x, p2y],
            [p2x, p2y, p3x, p3y],
            [p3x, p3y, p0x, p0y],
          ];
          for (let ei = 0; ei < 4; ei++) {
            const [ax0, ay0, bx0, by0] = edges[ei];
            const mx = ax0 + (bx0 - ax0) * tFlow;
            const my = ay0 + (by0 - ay0) * tFlow;
            ctx.fillStyle = '#a5f3fc';
            ctx.fillRect(Math.floor(mx) - 2, Math.floor(my) - 2, 4, 4);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(Math.floor(mx) - 1, Math.floor(my) - 1, 2, 2);
          }
        }

        // 中央缓缓旋转的青玉八卦聚灵法阵纹！
        const rotA = elapsed * 0.34;
        const rotB = -elapsed * 0.26;
        ctx.translate(cxW, cyW);

        // 外圆青玉虚环
        ctx.save();
        ctx.rotate(rotA);
        ctx.strokeStyle = `rgba(56, 249, 215, ${(0.52 + pulse * 0.26).toFixed(3)})`;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, sigilR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        // 八方青玉卦纹刻度
        ctx.fillStyle = '#7de8d2';
        for (let k = 0; k < 8; k++) {
          const ang = (k * Math.PI) / 4;
          const rx = Math.round(Math.cos(ang) * (sigilR - 4));
          const ry = Math.round(Math.sin(ang) * (sigilR - 4));
          ctx.fillRect(rx - 1, ry - 1, 3, 3);
        }
        ctx.restore();

        // 双叠旋转八芒阵星（青玉 + 淡金）
        const sq = sigilR * 0.64;
        ctx.save();
        ctx.rotate(rotA);
        ctx.strokeStyle = `rgba(125, 232, 210, ${(0.44 + pulse * 0.22).toFixed(3)})`;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(-sq, -sq, sq * 2, sq * 2);
        ctx.restore();

        ctx.save();
        ctx.rotate(rotB + Math.PI / 4);
        ctx.strokeStyle = `rgba(233, 196, 106, ${(0.38 + pulse * 0.22).toFixed(3)})`;
        ctx.lineWidth = 1.1;
        ctx.strokeRect(-sq * 0.92, -sq * 0.92, sq * 1.84, sq * 1.84);
        ctx.restore();

        // 阵眼聚灵核心圆
        ctx.strokeStyle = `rgba(165, 243, 252, ${(0.62 + pulse * 0.28).toFixed(3)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(7, sigilR * 0.26), 0, Math.PI * 2);
        ctx.stroke();

        ctx.restore();

        if (lightSources) {
          lightSources.push({ x: cxW, y: cyW, r: Math.max(115, spanPx * 0.95), color: 'rgba(56,249,215,0.22)' });
        }

        const insideHover = htx >= minX && htx <= maxX && hty >= minY && hty <= maxY;
        const insidePlayer = ptx >= minX && ptx <= maxX && pty >= minY && pty <= maxY;
        if (insideHover || insidePlayer) {
          labels.push({
            x: cxW,
            y: minY * TILE_SIZE - 14,
            text: `${stripCanvasEmoji(a.name || '四角聚灵大阵')} · 修炼 2×`,
            border: '#38f9d7',
            fg: '#a5f3fc',
          });
        }
      }
    }

    return labels;
  }

  // ===== v5.0.0 温泉热气 + 殖民地框选指令标牌 + 远古威胁密室石碑 =====
  _renderColonySimOverlays(ctx, game, world, minTx, maxTx, minTy, maxTy, elapsed) {
    if (!world) return;
    ctx.save();
    // 1) 温泉池碧青水纹与袅袅白汽
    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        const tile = WorldMod.getTile(world, tx, ty, false);
        if (!tile?.hotSpring) continue;
        const px = tx * TILE_SIZE;
        const py = ty * TILE_SIZE;
        const pulse = 0.55 + Math.sin(elapsed * 2.4 + tx * 0.9 + ty * 1.1) * 0.25;
        ctx.fillStyle = `rgba(56, 249, 215, ${(0.24 * pulse).toFixed(3)})`;
        ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 4);
        const rise = ((elapsed * 10 + tx * 7 + ty * 13) % 14);
        ctx.strokeStyle = `rgba(224, 247, 250, ${((1 - rise / 14) * 0.45).toFixed(3)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(px + 16 + Math.sin(elapsed * 1.8 + tx) * 3, py + 20 - rise, 3 + rise * 0.22, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    const cs = game.stats?.colonySim;
    // 2) 框选指令角标 (mine / chop / harvest / deconstruct / allow)
    if (cs?.orders) {
      const ORDER_COL = {
        mine: ['#f59e0b', '矿'], chop: ['#4ade80', '伐'], harvest: ['#eab308', '收'],
        deconstruct: ['#f97316', '拆'], allow: ['#38f9d7', '拾'],
      };
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const [k, kind] of Object.entries(cs.orders)) {
        const comma = k.indexOf(',');
        if (comma <= 0) continue;
        const tx = parseInt(k.slice(0, comma), 10);
        const ty = parseInt(k.slice(comma + 1), 10);
        if (tx < minTx || tx > maxTx || ty < minTy || ty > maxTy) continue;
        const [col, tag] = ORDER_COL[kind] || ['#d4a652', '令'];
        const px = tx * TILE_SIZE;
        const py = ty * TILE_SIZE;
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.6;
        ctx.strokeRect(px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 4);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
        ctx.fillRect(px + 18, py + 2, 12, 12);
        ctx.fillStyle = col;
        ctx.fillText(tag, px + 24, py + 8.5);
      }
    }

    // 3) 正在拖拽的指令框选预览
    if (game.orderDrag) {
      const d = game.orderDrag;
      const x0 = Math.min(d.x1, d.x2) * TILE_SIZE;
      const y0 = Math.min(d.y1, d.y2) * TILE_SIZE;
      const w = (Math.abs(d.x2 - d.x1) + 1) * TILE_SIZE;
      const h = (Math.abs(d.y2 - d.y1) + 1) * TILE_SIZE;
      ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
      ctx.fillRect(x0, y0, w, h);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 3]);
      ctx.strokeRect(x0 + 1, y0 + 1, w - 2, h - 2);
      ctx.setLineDash([]);
    }

    // 4) 远古威胁密室石碑警示牌（未破墙前柔光提醒）
    const ad = cs?.ancientDangerCoord;
    if (ad && !cs.ancientDangerOpened) {
      const cx = ad.tx + Math.floor(ad.w / 2);
      const cy = ad.ty + Math.floor(ad.h / 2);
      if (cx >= minTx - 4 && cx <= maxTx + 4 && cy >= minTy - 4 && cy <= maxTy + 4) {
        const px = (ad.tx + ad.w * 0.5) * TILE_SIZE;
        const py = ad.ty * TILE_SIZE - 8;
        ctx.fillStyle = 'rgba(24, 18, 16, 0.82)';
        ctx.fillRect(px - 62, py - 10, 124, 18);
        ctx.strokeStyle = 'rgba(212, 166, 82, 0.72)';
        ctx.lineWidth = 1;
        ctx.strokeRect(px - 62, py - 10, 124, 18);
        ctx.fillStyle = '#f5d07a';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('远古遗迹密室 · 慎破石墙', px, py - 1);
      }
    }

    // 5) 实景研究台实时研习进度条与青玉符环（掌门或门人正在台前研习时显现）
    const rState = game.research;
    if (rState?.activeTechId && Array.isArray(rState.activeResearchers) && rState.activeResearchers.length > 0) {
      const drawnBenches = new Set();
      const tDef = TECHS.find(t => t.id === rState.activeTechId);
      const tot = Math.max(45, Math.round((tDef?.cost || 25) * 3.6));
      for (const act of rState.activeResearchers) {
        if (!act || !Number.isFinite(act.tx) || !Number.isFinite(act.ty)) continue;
        if (act.tx < minTx - 1 || act.tx > maxTx + 1 || act.ty < minTy - 1 || act.ty > maxTy + 1) continue;
        const bk = `${act.tx},${act.ty}`;
        if (drawnBenches.has(bk)) continue;
        drawnBenches.add(bk);
        const px = (act.tx + 0.5) * TILE_SIZE;
        const py = act.ty * TILE_SIZE - 10;
        const curProg = Number(rState.progress?.[rState.activeTechId]) || 0;
        const pct = Math.max(0.02, Math.min(1, curProg / tot));
        ctx.fillStyle = 'rgba(9, 15, 28, 0.88)';
        ctx.fillRect(px - 24, py - 5, 48, 7);
        ctx.fillStyle = '#38f9d7';
        ctx.fillRect(px - 23, py - 4, Math.round(46 * pct), 5);
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
        ctx.lineWidth = 1;
        ctx.strokeRect(px - 24, py - 5, 48, 7);
        const a0 = (elapsed * 2.4) % (Math.PI * 2);
        ctx.strokeStyle = 'rgba(56, 249, 215, 0.6)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(px, act.ty * TILE_SIZE + 12, 16, a0, a0 + Math.PI * 0.75);
        ctx.stroke();
      }
    }
    try { renderEcologyTelegraphs(ctx, game); } catch (_) {}
    ctx.restore();
  }

  // ===== v3.4.0 殖民地拖拽划区柔和叠加渲染（外轮廓边勾勒，低透克制绝不破坏田园草地美感！）=====
  _renderColonyZones(ctx, game, world, minTx, maxTx, minTy, maxTy, elapsed, deferredLabels) {
    const zones = game.colony?.zones;
    if (!Array.isArray(zones) || zones.length === 0) return;

    const inColonyFocus = !!(game.controlMode === 'colony' || game.activeZoneTool || game.zoneDrag || game.colonyZoneDrag || game.buildSelection);
    const alphaScale = inColonyFocus ? 1.0 : 0.58;
    const htx = game.hoverTile ? game.hoverTile.tx : -999999;
    const hty = game.hoverTile ? game.hoverTile.ty : -999999;

    const STYLE_MAP = {
      growing:      { fill: '74, 222, 128',  fillA: 0.10, stroke: '74, 222, 128',  strokeA: 0.62, label: '种植区', borderHex: '#4ade80', fg: '#dcfce7', dash: null },
      stockpile:    { fill: '245, 180, 74',  fillA: 0.09, stroke: '245, 180, 74',  strokeA: 0.66, label: '储存区', borderHex: '#f5b44a', fg: '#fef3c7', dash: [4, 3] },
      home:         { fill: '125, 211, 252', fillA: 0.045,stroke: '125, 211, 252', strokeA: 0.44, label: '家园区', borderHex: '#7dd3fc', fg: '#e0f2fe', dash: null },
      harvest_mine: { fill: '234, 108, 72',  fillA: 0.09, stroke: '234, 108, 72',  strokeA: 0.64, label: '采伐区', borderHex: '#ea6c48', fg: '#ffedd5', dash: null },
    };

    ctx.save();
    for (let zi = 0; zi < zones.length; zi++) {
      const z = zones[zi];
      if (!z || !Array.isArray(z.tiles) || z.tiles.length === 0) continue;
      const st = STYLE_MAP[z.kind] || STYLE_MAP.growing;

      // 零GC 几何与外轮廓边缓存（仅当区域格数或首尾格变更时重建一次，稳态每帧 0 字符串分配、0 parseInt！）
      const nTiles = z.tiles.length;
      const sig = `${nTiles}|${z.tiles[0]}|${z.tiles[nTiles - 1]}`;
      let geo = z._renderGeoCache;
      if (!geo || geo.sig !== sig) {
        let tSet = z._tileSet instanceof Set && z._tileSet.size === nTiles ? z._tileSet : null;
        if (!tSet) {
          tSet = new Set();
          for (let k = 0; k < nTiles; k++) {
            const entry = z.tiles[k];
            if (typeof entry === 'string') tSet.add(entry);
            else if (entry && Number.isFinite(entry.tx) && Number.isFinite(entry.ty)) tSet.add(`${entry.tx},${entry.ty}`);
            else if (entry && Number.isFinite(entry.x) && Number.isFinite(entry.y)) tSet.add(`${entry.x},${entry.y}`);
          }
          z._tileSet = tSet;
        }
        const coords = new Int32Array(nTiles * 2);
        const edgeMask = new Uint8Array(nTiles);
        let count = 0;
        let bMinX = 0x7fffffff, bMaxX = -0x7fffffff, bMinY = 0x7fffffff, bMaxY = -0x7fffffff;
        let tlX = 0x7fffffff, tlY = 0x7fffffff;
        for (let k = 0; k < nTiles; k++) {
          const raw = z.tiles[k];
          let tx, ty;
          if (typeof raw === 'string') {
            const comma = raw.indexOf(',');
            if (comma <= 0) continue;
            tx = parseInt(raw.slice(0, comma), 10);
            ty = parseInt(raw.slice(comma + 1), 10);
          } else if (raw && typeof raw === 'object') {
            tx = raw.tx ?? raw.x;
            ty = raw.ty ?? raw.y;
          } else {
            continue;
          }
          if (!Number.isFinite(tx) || !Number.isFinite(ty)) continue;
          coords[count * 2] = tx;
          coords[count * 2 + 1] = ty;
          let m = 0;
          if (!tSet.has(`${tx},${ty - 1}`)) m |= 1;
          if (!tSet.has(`${tx},${ty + 1}`)) m |= 2;
          if (!tSet.has(`${tx - 1},${ty}`)) m |= 4;
          if (!tSet.has(`${tx + 1},${ty}`)) m |= 8;
          edgeMask[count] = m;
          count++;
          if (tx < bMinX) bMinX = tx;
          if (tx > bMaxX) bMaxX = tx;
          if (ty < bMinY) bMinY = ty;
          if (ty > bMaxY) bMaxY = ty;
          if (ty < tlY || (ty === tlY && tx < tlX)) { tlX = tx; tlY = ty; }
        }
        geo = { sig, coords, edgeMask, count, bMinX, bMaxX, bMinY, bMaxY, tlX, tlY };
        z._renderGeoCache = geo;
      }

      if (geo.count === 0 || geo.bMaxX < minTx - 1 || geo.bMinX > maxTx + 1 || geo.bMaxY < minTy - 1 || geo.bMinY > maxTy + 1) continue;

      const coords = geo.coords;
      const edgeMask = geo.edgeMask;
      const topLeftTx = geo.tlX;
      const topLeftTy = geo.tlY;
      const hovered = (z._tileSet instanceof Set) && z._tileSet.has(`${htx},${hty}`);

      // 1) 柔和低透明底色 + 采伐区克制斜纹
      ctx.fillStyle = `rgba(${st.fill}, ${(st.fillA * alphaScale).toFixed(3)})`;
      for (let i = 0; i < geo.count; i++) {
        const tx = coords[i * 2], ty = coords[i * 2 + 1];
        if (tx < minTx - 1 || tx > maxTx + 1 || ty < minTy - 1 || ty > maxTy + 1) continue;
        ctx.fillRect(tx * TILE_SIZE + 1, ty * TILE_SIZE + 1, TILE_SIZE - 2, TILE_SIZE - 2);
      }
      if (z.kind === 'harvest_mine') {
        ctx.strokeStyle = `rgba(${st.stroke}, ${(0.24 * alphaScale).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = 0; i < geo.count; i++) {
          const tx = coords[i * 2], ty = coords[i * 2 + 1];
          if (tx < minTx - 1 || tx > maxTx + 1 || ty < minTy - 1 || ty > maxTy + 1) continue;
          const px0 = tx * TILE_SIZE, py0 = ty * TILE_SIZE;
          ctx.moveTo(px0 + 4, py0 + 16); ctx.lineTo(px0 + 16, py0 + 4);
          ctx.moveTo(px0 + 14, py0 + 28); ctx.lineTo(px0 + 28, py0 + 14);
        }
        ctx.stroke();
      }

      // 2) 仅沿区域外边界连续勾边（无丑陋内部棋盘格！）
      ctx.strokeStyle = `rgba(${st.stroke}, ${(st.strokeA * (hovered ? 1.15 : alphaScale)).toFixed(3)})`;
      ctx.lineWidth = hovered ? 1.8 : 1.3;
      if (st.dash) ctx.setLineDash(st.dash);
      else ctx.setLineDash([]);
      ctx.beginPath();
      for (let i = 0; i < geo.count; i++) {
        const m = edgeMask[i];
        if (m === 0) continue;
        const tx = coords[i * 2], ty = coords[i * 2 + 1];
        if (tx < minTx - 1 || tx > maxTx + 1 || ty < minTy - 1 || ty > maxTy + 1) continue;
        const px0 = tx * TILE_SIZE, py0 = ty * TILE_SIZE;
        if (m & 1) { ctx.moveTo(px0 + 0.5, py0 + 1.5); ctx.lineTo(px0 + TILE_SIZE - 0.5, py0 + 1.5); }
        if (m & 2) { ctx.moveTo(px0 + 0.5, py0 + TILE_SIZE - 1.5); ctx.lineTo(px0 + TILE_SIZE - 0.5, py0 + TILE_SIZE - 1.5); }
        if (m & 4) { ctx.moveTo(px0 + 1.5, py0 + 0.5); ctx.lineTo(px0 + 1.5, py0 + TILE_SIZE - 0.5); }
        if (m & 8) { ctx.moveTo(px0 + TILE_SIZE - 1.5, py0 + 0.5); ctx.lineTo(px0 + TILE_SIZE - 1.5, py0 + TILE_SIZE - 0.5); }
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // 3) 种植区左上角精巧像素嫩芽徽章（0 Emoji！）
      if (z.kind === 'growing' && topLeftTx >= minTx - 1 && topLeftTx <= maxTx + 1 && topLeftTy >= minTy - 1 && topLeftTy <= maxTy + 1) {
        const bx = topLeftTx * TILE_SIZE + 4;
        const by = topLeftTy * TILE_SIZE + 4;
        ctx.fillStyle = 'rgba(18, 32, 22, 0.78)';
        ctx.fillRect(bx - 1, by - 1, 9, 9);
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(bx + 3, by + 3, 1, 4);
        ctx.fillRect(bx + 1, by + 2, 2, 2);
        ctx.fillRect(bx + 4, by + 1, 2, 2);
        ctx.fillStyle = '#bef264';
        ctx.fillRect(bx + 4, by + 1, 1, 1);
      }

      // 4) 悬停或统筹模式下的简洁区域名牌（纯中文，0 Emoji！）
      if (deferredLabels && (hovered || (inColonyFocus && z.kind !== 'home'))) {
        const cropLabel = (z.kind === 'growing' && z.cropId && CROPS[z.cropId]?.name) ? `·${stripCanvasEmoji(CROPS[z.cropId].name)}` : '';
        const zName = stripCanvasEmoji(z.name || st.label);
        deferredLabels.push({
          x: topLeftTx * TILE_SIZE + 28,
          y: topLeftTy * TILE_SIZE - 14,
          text: `${zName}${cropLabel} (${z.tiles.length}格)`,
          border: st.borderHex,
          fg: st.fg,
        });
      }
    }
    ctx.restore();
  }

  // ===== v3.4.0 拖拽划区实时矩形与格数预览（如「种植区 4×3」）=====
  _renderZoneDragPreview(ctx, drag, elapsed) {
    const x1 = drag.x1 ?? drag.startTx;
    const y1 = drag.y1 ?? drag.startTy;
    const x2 = drag.x2 ?? drag.endTx ?? x1;
    const y2 = drag.y2 ?? drag.endTy ?? y1;
    if (!Number.isFinite(x1) || !Number.isFinite(y1) || !Number.isFinite(x2) || !Number.isFinite(y2)) return;

    const minX = Math.min(Math.floor(x1), Math.floor(x2));
    const maxX = Math.max(Math.floor(x1), Math.floor(x2));
    const minY = Math.min(Math.floor(y1), Math.floor(y2));
    const maxY = Math.max(Math.floor(y1), Math.floor(y2));
    const cols = maxX - minX + 1;
    const rows = maxY - minY + 1;
    const rx = minX * TILE_SIZE;
    const ry = minY * TILE_SIZE;
    const rw = cols * TILE_SIZE;
    const rh = rows * TILE_SIZE;

    const kind = drag.kind || 'growing';
    const PAL = {
      growing:      { fill: 'rgba(74, 222, 128, 0.24)',  stroke: '#4ade80', label: '种植区' },
      stockpile:    { fill: 'rgba(245, 180, 74, 0.24)',  stroke: '#f5b44a', label: '储存区' },
      home:         { fill: 'rgba(125, 211, 252, 0.20)', stroke: '#7dd3fc', label: '家园区' },
      harvest_mine: { fill: 'rgba(234, 108, 72, 0.24)',  stroke: '#ea6c48', label: '采伐区' },
      clear:        { fill: 'rgba(239, 68, 68, 0.24)',   stroke: '#f87171', label: '清除区域' },
    }[kind] || { fill: 'rgba(74, 222, 128, 0.24)', stroke: '#4ade80', label: '划区' };

    ctx.save();
    ctx.fillStyle = PAL.fill;
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeStyle = PAL.stroke;
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 3]);
    ctx.lineDashOffset = -elapsed * 16;
    ctx.strokeRect(rx + 1, ry + 1, rw - 2, rh - 2);
    ctx.setLineDash([]);

    const tag = `${PAL.label} ${cols}×${rows}`;
    ctx.font = 'bold 10px Microsoft YaHei';
    ctx.textAlign = 'center';
    const tw = Math.ceil(ctx.measureText(tag).width) + 12;
    const tx0 = Math.floor(rx + rw * 0.5 - tw * 0.5);
    const ty0 = ry - 18;
    ctx.fillStyle = 'rgba(18, 22, 24, 0.92)';
    ctx.fillRect(tx0, ty0, tw, 14);
    ctx.strokeStyle = PAL.stroke;
    ctx.lineWidth = 1;
    ctx.strokeRect(tx0 + 0.5, ty0 + 0.5, tw - 1, 13);
    ctx.fillStyle = '#fefce8';
    ctx.fillText(tag, Math.floor(rx + rw * 0.5), ty0 + 11);
    ctx.restore();
  }

  _renderDeferredRoomLabels(ctx, labels) {
    ctx.save();
    ctx.font = 'bold 9px Microsoft YaHei';
    ctx.textAlign = 'center';
    for (let i = 0; i < labels.length; i++) {
      const lb = labels[i];
      if (!lb || !lb.text) continue;
      const pw = Math.ceil(ctx.measureText(lb.text).width) + 12;
      const lx = Math.floor(lb.x - pw * 0.5);
      const ly = Math.floor(lb.y);
      ctx.fillStyle = 'rgba(18, 22, 24, 0.90)';
      ctx.fillRect(lx, ly, pw, 13);
      ctx.strokeStyle = lb.border || '#e9c46a';
      ctx.lineWidth = 1;
      ctx.strokeRect(lx + 0.5, ly + 0.5, pw - 1, 12);
      ctx.fillStyle = lb.fg || '#fef3c7';
      ctx.fillText(lb.text, Math.floor(lb.x), ly + 10);
    }
    ctx.restore();
  }

  // ===== v3.3.0 活体世界 #2：砍树真实受击定向倾倒 + 残桩 + 抖落像素绿叶 (game.fallingTrees[]) =====
  _renderFallingTrees(ctx, game, elapsed) {
    const list = game.fallingTrees;
    const curLayer = game.activeLayer || 'surface';
    const lowFx = !!this._a11y?.lowFx;
    ctx.save();
    for (let i = 0; i < list.length; i++) {
      const ft = list[i];
      if (!ft) continue;
      if (ft.layer && ft.layer !== curLayer) continue;
      const fx = Number.isFinite(ft.x) ? ft.x : ((ft.tx ?? 0) * TILE_SIZE + 16);
      const fy = Number.isFinite(ft.y) ? ft.y : (((ft.ty ?? 0) + 1) * TILE_SIZE);
      if (!Number.isFinite(fx) || !Number.isFinite(fy)) continue;
      const maxDur = Math.max(0.15, ft.maxTimer || ft.duration || ft.maxLife || 0.72);
      const rem = ft.timer ?? ft.life;
      const prog = Number.isFinite(ft.progress)
        ? Math.max(0, Math.min(1, ft.progress))
        : (Number.isFinite(rem) ? Math.max(0, Math.min(1, 1 - rem / maxDur)) : 0.5);
      const dir = (ft.dir ?? ft.fallDir ?? ft.side ?? 1) >= 0 ? 1 : -1;
      const angle = Number.isFinite(ft.angle) ? ft.angle : (dir * prog * prog * 1.48); // 0° -> 85° 重力加速倾倒！
      const fadeA = prog > 0.76 ? Math.max(0, (1 - prog) / 0.24) : 1;
      const rType = ft.type || ft.kind || ft.resourceType || 'pine';
      const spr = treeSprite(this.sprites.props,rType,ft.tx??Math.floor(fx/TILE_SIZE),ft.ty??Math.floor((fy-8)/TILE_SIZE),game.seasonIdx,ft.old) || this.sprites.props?.pine;

      // 残桩由地表林地画一次。已改铺地板、田地的旧址不再叠画假树桩。
      // 2) 随倾倒拉长的地面倒影
      if (!lowFx) {
        const shLen = 14 + prog * 24;
        ctx.fillStyle = `rgba(7, 14, 18, ${(0.24 * fadeA).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(fx + dir * shLen * 0.55, fy + 1, shLen * 0.68, 5.2, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3) 树干绕根部轴心 0°→85° 倾倒
      if (spr) {
        const w = spr.drawW || spr.width, h = spr.drawH || spr.height;
        ctx.save();
        ctx.globalAlpha = fadeA;
        ctx.translate(Math.floor(fx), Math.floor(fy - 2));
        ctx.rotate(angle);
        ctx.drawImage(spr, -Math.floor(w * 0.5), -h, w, h);
        ctx.restore();
      }

      // 4) 倾倒过程抖落 5 枚飘舞像素绿叶 + 触地扬尘
      if (!lowFx) {
        const leaf=this.sprites.props.woodland_leaf, chip=this.sprites.props.woodland_chip;
        for (let k = 0; k < 5; k++) {
          const lp = Math.max(0, Math.min(1, prog * 1.25 - k * 0.08));
          if (lp <= 0) continue;
          const swayL = Math.sin(elapsed * 7 + k * 2.1 + fx * 0.1) * 4;
          const lx = fx + dir * (6 + lp * 22 + k * 3.5) + swayL;
          const ly = fy - 24 * (1 - lp * 0.85) + Math.sin(lp * Math.PI) * -6 + k * 2.5;
          ctx.globalAlpha = fadeA * (1 - lp * 0.55);
          if (leaf) ctx.drawImage(leaf,Math.round(lx),Math.round(ly),leaf.drawW,leaf.drawH);
        }
        if (prog > 0.72) {
          const dustP = (prog - 0.72) / 0.28;
          ctx.globalAlpha = (1 - dustP) * 0.55;
          if (chip) for (let n=0;n<3;n++) {
            ctx.drawImage(chip,Math.round(fx+dir*(23+10*n+dustP*(6+n*5))),
              Math.round(fy-5-(n+1)*Math.sin(dustP*Math.PI)*5),chip.drawW,chip.drawH);
          }
        }
      }
    }
    ctx.restore();
  }

  // ===== v3.3.0 活体世界 #3：国风中式油纸伞（雨天门人与游商自动撑起！） =====
  _drawOilPaperUmbrella(ctx, cx, cy, styleIdx = 0, sway = 0) {
    const palettes = [
      { out: '#152224', main: '#579688', hi: '#89c7b7', rib: '#325a52', rim: '#dfd0a8' }, // 烟雨青玉伞
      { out: '#261214', main: '#b84644', hi: '#dc746e', rib: '#742626', rim: '#e6ca8a' }, // 朱砂古韵伞
      { out: '#241820', main: '#c58094', hi: '#e6afc0', rib: '#7b4958', rim: '#f0e3d4' }, // 柔樱烟霞伞
      { out: '#241c12', main: '#c6954a', hi: '#e4be7a', rib: '#7a5724', rim: '#f2e7cc' }, // 暖杏檀木伞
    ];
    const pal = palettes[posMod(styleIdx | 0, palettes.length)];
    const ux = Math.floor(cx);
    const uy = Math.floor(cy) - 2;
    ctx.save();
    ctx.translate(ux, uy);
    if (sway) ctx.rotate(sway);
    // 细竹伞柄（持于手侧上举）
    ctx.fillStyle = '#4e331c';
    ctx.fillRect(4, -2, 2, 14);
    ctx.fillStyle = '#8d6136';
    ctx.fillRect(4, 0, 1, 11);
    // 像素拱形油纸伞面（宽 24px，优美弧顶 + 6 骨暗纹 + 鎏金伞顶珠 + 雨泽反光）
    ctx.fillStyle = pal.out;
    ctx.fillRect(-12, -2, 24, 4);
    ctx.fillRect(-10, -5, 20, 4);
    ctx.fillRect(-6, -8, 12, 4);
    ctx.fillRect(-2, -10, 4, 3);
    // 主伞面
    ctx.fillStyle = pal.main;
    ctx.fillRect(-11, -1, 22, 2);
    ctx.fillRect(-9, -4, 18, 3);
    ctx.fillRect(-5, -7, 10, 3);
    ctx.fillRect(-1, -8, 2, 1);
    // 受光左侧雨泽高光
    ctx.fillStyle = pal.hi;
    ctx.fillRect(-9, -3, 7, 2);
    ctx.fillRect(-5, -6, 5, 2);
    ctx.fillStyle = 'rgba(235, 248, 255, 0.78)';
    ctx.fillRect(-4, -7, 4, 1);
    // 伞骨暗纹 + 伞沿浅金镶边 + 鎏金顶珠
    ctx.fillStyle = pal.rib;
    ctx.fillRect(-6, -4, 1, 5);
    ctx.fillRect(0, -7, 1, 8);
    ctx.fillRect(6, -4, 1, 5);
    ctx.fillStyle = pal.rim;
    ctx.fillRect(-11, 1, 22, 1);
    ctx.fillRect(-1, -10, 2, 2);
    ctx.restore();
  }

  // ===== v3.3.0 活体世界 #4：元婴 [R] 一剑断江 0.16s 电影感拔剑蓄势微暗与银青寒芒 =====
  _renderSwordDrawFlash(ctx, game, p, cam, W, H, zoom, shakeX, shakeY, reducedFlash) {
    const t = Math.max(0, Math.min(0.20, game.swordDrawFlash || 0));
    const intensity = Math.min(1, t / 0.16);
    const bell = Math.sin(intensity * Math.PI); // 0 -> 1 -> 0 利落起落
    const sx = Math.floor(W / 2 + shakeX + (p.x - Math.floor(cam.x)) * zoom);
    const sy = Math.floor(H / 2 + shakeY + (p.y - 6 - Math.floor(cam.y)) * zoom);
    ctx.save();
    // 1) 克制的电影感全屏青墨微暗（瞬间聚焦主角剑光，尊重 reducedFlash）
    ctx.fillStyle = `rgba(6, 12, 22, ${(bell * (reducedFlash ? 0.18 : 0.36)).toFixed(3)})`;
    ctx.fillRect(0, 0, W, H);
    // 2) 横贯画面的银青拔剑寒芒细线 + 剑柄星芒十字闪
    const slashW = Math.round(W * (0.28 + (1 - intensity) * 0.42));
    const gLine = ctx.createLinearGradient(sx - slashW, sy, sx + slashW, sy);
    gLine.addColorStop(0, 'rgba(92, 238, 214, 0)');
    gLine.addColorStop(0.35, `rgba(116, 238, 224, ${(bell * (reducedFlash ? 0.35 : 0.72)).toFixed(3)})`);
    gLine.addColorStop(0.5, `rgba(248, 253, 255, ${(bell * (reducedFlash ? 0.55 : 0.96)).toFixed(3)})`);
    gLine.addColorStop(0.65, `rgba(116, 238, 224, ${(bell * (reducedFlash ? 0.35 : 0.72)).toFixed(3)})`);
    gLine.addColorStop(1, 'rgba(92, 238, 214, 0)');
    ctx.fillStyle = gLine;
    ctx.fillRect(sx - slashW, sy - 2, slashW * 2, 4);
    ctx.fillStyle = `rgba(255, 255, 255, ${(bell * (reducedFlash ? 0.50 : 0.92)).toFixed(3)})`;
    ctx.fillRect(sx - Math.round(slashW * 0.45), sy - 1, Math.round(slashW * 0.9), 2);
    // 剑柄十字银辉
    const crossH = Math.round((16 + bell * 26) * (reducedFlash ? 0.6 : 1));
    ctx.fillStyle = `rgba(196, 250, 245, ${(bell * 0.85).toFixed(3)})`;
    ctx.fillRect(sx - 1, sy - crossH, 2, crossH * 2);
    ctx.fillRect(sx - 4, sy - 4, 8, 8);
    ctx.restore();
  }

  // ===== 主角急停/急转/冲刺起手像素扬尘（零分配对象池）=====
  _spawnStepDust(x, y, vxBase, vyBase, count = 3, color = '#d6d3d1') {
    if (this._a11y?.lowFx) count = Math.max(1, Math.floor(count / 2));
    let spawned = 0;
    for (let i = 0; i < this._stepDust.length && spawned < count; i++) {
      const d = this._stepDust[i];
      if (d.active) continue;
      d.active = true;
      d.x = x + (Math.random() - 0.5) * 8;
      d.y = y + (Math.random() - 0.5) * 3;
      d.vx = vxBase + (Math.random() - 0.5) * 28;
      d.vy = vyBase - 10 - Math.random() * 18;
      d.maxLife = 0.20 + Math.random() * 0.14;
      d.life = d.maxLife;
      d.sz = Math.random() > 0.5 ? 3 : 2;
      d.col = color;
      spawned++;
    }
  }

  _renderStepDust(ctx, dt) {
    let any = false;
    for (let i = 0; i < this._stepDust.length; i++) {
      const d = this._stepDust[i];
      if (!d.active) continue;
      d.life -= dt;
      if (d.life <= 0) { d.active = false; continue; }
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vx *= Math.max(0, 1 - dt * 5.5);
      d.vy *= Math.max(0, 1 - dt * 4.0);
      if (!any) { ctx.save(); any = true; }
      const r = d.life / Math.max(0.05, d.maxLife);
      ctx.globalAlpha = r * 0.68;
      ctx.fillStyle = d.col;
      const sz = r > 0.45 ? d.sz : Math.max(1, d.sz - 1);
      ctx.fillRect(Math.floor(d.x - sz / 2), Math.floor(d.y - sz / 2), sz, sz);
    }
    if (any) ctx.restore();
  }

  // ===== 主角渲染（坐骑 + 物理重心/急停/急转微倾 + 120ms顺滑冲刺流线 + 挥镐/锄/剑弧光 + 受击闪红 + 境界灵环）=====
  _drawPlayer(ctx, game, p, elapsed, dt = 0.016) {
    const isStealth = !!p.stealth;
    const walkAnim = p.walkAnim || 0;
    const isMoving = Math.abs(walkAnim - this._lastWalkAnim) > 0.004;
    this._lastWalkAnim = walkAnim;

    // 真实位移速度采样（驱动急转弹性微倾、急停刹步压重心、120ms 冲刺前倾流线）
    const kin = this._playerKin;
    const safeDt = Math.max(0.004, Math.min(0.06, dt || 0.016));
    const isDashing = (p.dashTimer || 0) > 0;
    if (!kin.init) {
      kin.init = true;
      kin.lastX = p.x;
      kin.lastY = p.y;
    }
    const rawDx = p.x - kin.lastX;
    const rawDy = p.y - kin.lastY;
    kin.lastX = p.x;
    kin.lastY = p.y;
    const movedDist = Math.hypot(rawDx, rawDy);
    // 排除跨层/传送大跳跃
    const instVx = movedDist < 96 ? (rawDx / safeDt) : 0;
    const instVy = movedDist < 96 ? (rawDy / safeDt) : 0;
    kin.prevVx = kin.vx;
    kin.prevVy = kin.vy;
    const velLerp = Math.min(1, safeDt * 18);
    kin.vx += (instVx - kin.vx) * velLerp;
    kin.vy += (instVy - kin.vy) * velLerp;
    kin.stopDustCd = Math.max(0, kin.stopDustCd - safeDt);
    kin.turnSquash = Math.max(0, kin.turnSquash - safeDt);

    const prevSpd = Math.hypot(kin.prevVx, kin.prevVy);
    const currSpd = Math.hypot(kin.vx, kin.vy);
    const act = p.actionAnim && p.actionAnim.timer > 0 ? p.actionAnim : null;
    const faceAng = act ? (act.angle ?? p.facing ?? 0) : (p.facing || 0);
    const faceLeft = Math.cos(faceAng) < -0.15;

    // 1) 冲刺起手：前冲流线拉伸 + 脚下青尘
    if (isDashing && !kin.dashWasActive) {
      kin.stretchX = 1.18;
      kin.stretchY = 0.87;
      const dAng = Math.atan2(p.dashVy || Math.sin(faceAng), p.dashVx || Math.cos(faceAng));
      this._spawnStepDust(p.x, p.y + 10, -Math.cos(dAng) * 55, -Math.sin(dAng) * 35, 4, '#a5f3fc');
    }
    kin.dashWasActive = isDashing;

    // 2) 急转/反向变向：轻微水平挤压 + 弹性抬肩 + 刹脚扬尘
    const reversedX = (kin.prevVx * instVx < -900) || (currSpd > 48 && faceLeft !== kin.prevFaceLeft);
    if (reversedX && kin.turnSquash <= 0.01) {
      kin.turnSquash = 0.16;
      kin.stretchX = 0.86;
      kin.stretchY = 1.09;
      if (kin.stopDustCd <= 0) {
        kin.stopDustCd = 0.18;
        this._spawnStepDust(p.x, p.y + 10, kin.prevVx * 0.28, kin.prevVy * 0.18, 3, '#e7e5e4');
      }
    }
    kin.prevFaceLeft = faceLeft;

    // 3) 急停刹步：速度骤降时微微前倾压重心 + 落地弹性回弹 + 脚底扬尘
    if (!isDashing && prevSpd > 78 && currSpd < 28 && kin.stopDustCd <= 0) {
      kin.stopDustCd = 0.24;
      kin.leanAngle += Math.sign(kin.prevVx || (faceLeft ? -1 : 1)) * 0.11;
      kin.stretchX = 1.11;
      kin.stretchY = 0.90;
      this._spawnStepDust(p.x, p.y + 10, kin.prevVx * 0.22, 6, 3, '#d6d3d1');
    }

    // 4) 综合重心目标倾斜角（跑步前倾 + 冲刺强倾 + 步态摆动）
    const moveTilt = Math.max(-1, Math.min(1, kin.vx / 235)) * (isDashing ? 0.24 : (isStealth ? 0.06 : 0.13));
    const stepOsc = isMoving && !isDashing ? Math.sin(walkAnim) * (isStealth ? 0.022 : 0.044) : 0;
    const weaponDef = EQUIPMENT.weapons[p.weapon] || EQUIPMENT.weapons.wood_sword;

    // 5) 近战挥剑重心蓄力 -> 突进 -> 收势跟随倾斜！
    let swingLeanX = 0, swingLeanY = 0, swingBodyTilt = 0;
    if (weaponDef.type === 'melee' && p.atkCd > 0) {
      const cdTot = Math.max(0.12, weaponDef.cd || 0.3);
      const aRatio = Math.max(0, Math.min(1, 1 - p.atkCd / cdTot));
      const isFinisher = (p.comboCount || 0) === 2;
      let lungeAmt = 0;
      if (aRatio < 0.14) {
        // 蓄力微收身
        lungeAmt = -(aRatio / 0.14) * (isFinisher ? 3.2 : 2.0);
        swingBodyTilt = (faceLeft ? 0.07 : -0.07) * (aRatio / 0.14);
      } else if (aRatio < 0.56) {
        // 爆发前探重斩
        const sp = (aRatio - 0.14) / 0.42;
        lungeAmt = Math.sin(sp * Math.PI) * (isFinisher ? 8.2 : 5.4);
        swingBodyTilt = (faceLeft ? -1 : 1) * Math.sin(sp * Math.PI) * (isFinisher ? 0.16 : 0.11);
      }
      swingLeanX = Math.cos(p.facing || 0) * lungeAmt;
      swingLeanY = Math.sin(p.facing || 0) * lungeAmt * 0.55;
    }

    const targetLean = moveTilt + stepOsc + swingBodyTilt;
    kin.leanAngle += (targetLean - kin.leanAngle) * Math.min(1, safeDt * 16);
    const targetSx = isDashing ? 1.15 : 1.0;
    const targetSy = isDashing ? 0.89 : 1.0;
    kin.stretchX += (targetSx - kin.stretchX) * Math.min(1, safeDt * 14);
    kin.stretchY += (targetSy - kin.stretchY) * Math.min(1, safeDt * 14);

    const bob = isDashing
      ? -2.2
      : isMoving
        ? -Math.abs(Math.sin(walkAnim)) * (isStealth ? 1.2 : 2.3)
        : Math.sin(elapsed * 3.0) * 0.6;
    const stepTilt = kin.leanAngle;
    const breatheScaleY = (isMoving || isDashing) ? 1 : (1 + Math.sin(elapsed * 3.2) * 0.024);

    // 采集/耕地/挥击动作前倾位移
    let actProg = -1;
    let leanX = swingLeanX, leanY = swingLeanY;
    if (act) {
      const dur = Math.max(0.05, act.duration || 0.24);
      actProg = 1 - Math.max(0, Math.min(1, act.timer / dur));
      const lunge = Math.sin(actProg * Math.PI) * 4.2;
      leanX += Math.cos(act.angle || p.facing || 0) * lunge * (weaponDef.type === 'melee' && act.kind === 'sword' ? 0.35 : 1);
      leanY += Math.sin(act.angle || p.facing || 0) * lunge * (weaponDef.type === 'melee' && act.kind === 'sword' ? 0.25 : 0.65);
    }

    const hitFlash = Math.max(0, p.hitFlash || 0);
    const hitJoltX = hitFlash > 0 ? Math.sin(hitFlash * 60) * 2.5 : 0;

    const mount = p.mountId ? (game.beasts || []).find(b => b.id === p.mountId && b.tamed) : null;
    const mountSp = mount ? BEAST_SPECIES[mount.speciesId] : null;
    const isFlyingMount = !!(mountSp && mountSp.flying);

    // v3.2.2/v3.2.3 金丹期+ 踏水凌波【青莲踏波水纹】& 化神期+ 克制【鎏金紫微威压光环】（优先读取 RealmPowers 权威境界判定）
    const curWorldP = typeof game.getCurrentWorld === 'function' ? game.getCurrentWorld() : null;
    const pTile = (curWorldP && Number.isFinite(p.x) && Number.isFinite(p.y))
      ? fetchTile(curWorldP, Math.floor(p.x / TILE_SIZE), Math.floor(p.y / TILE_SIZE), false)
      : null;
    const rawRealm = Number.isFinite(p.realm) ? Math.floor(p.realm) : (Number.isFinite(p.realmIdx) ? Math.floor(p.realmIdx) : 0);
    const canWalkWater = typeof RealmPowersMod.canPlayerWalkOnWater === 'function'
      ? RealmPowersMod.canPlayerWalkOnWater(game)
      : rawRealm >= 4;
    const isSwordFlight = !p.downed && !mount && rawRealm >= 4 && p.swordFlight === true;
    const isWaterWalking = !p.downed && !mount && !isSwordFlight && canWalkWater && pTile?.ground === 'water';
    const sovState = typeof RealmPowersMod.getSovereignAuraState === 'function'
      ? RealmPowersMod.getSovereignAuraState(game)
      : null;
    const isSovereignRealm = !p.downed && (sovState ? !!sovState.active : rawRealm >= 6);

    // 清晰像素地面阴影（踏水凌波时化作青莲水波；御剑凌波时缩影低投并激起掠水双浪！）
    if (isSwordFlight) {
      this._drawPixelShadow(ctx, p.x, p.y + 15, 16, 5);
      // 1) 更新并绘制青玉御剑流光尾迹（零 GC 10 点环形缓冲）
      const sfTrail = this._swordFlightTrail;
      if (sfTrail) {
        this._swordFlightTrailTimer += dt;
        if (this._swordFlightTrailTimer >= 0.028) {
          this._swordFlightTrailTimer = 0;
          const slot = sfTrail[this._swordFlightTrailIdx];
          slot.x = p.x;
          slot.y = p.y + 1 + Math.sin(elapsed * 5.2) * 2.2;
          slot.active = true;
          this._swordFlightTrailIdx = (this._swordFlightTrailIdx + 1) % sfTrail.length;
        }
        ctx.save();
        for (let k = 0; k < sfTrail.length; k++) {
          const idx = (this._swordFlightTrailIdx + k) % sfTrail.length;
          const pt = sfTrail[idx];
          if (!pt.active) continue;
          const frac = (k + 1) / sfTrail.length;
          ctx.globalAlpha = frac * 0.48;
          ctx.fillStyle = k % 2 === 0 ? '#5cecd6' : '#e6cf7e';
          const sz = Math.max(2, Math.round(frac * 5));
          ctx.fillRect(Math.floor(pt.x - sz * 0.5), Math.floor(pt.y - sz * 0.35), sz, Math.max(2, sz - 1));
        }
        ctx.restore();
      }
      // 2) 御剑掠过水面：双道 V 形白浪水花尾迹！
      if (pTile?.ground === 'water' && !this._a11y?.lowFx) {
        const flAng = currSpd > 14 ? Math.atan2(kin.vy, kin.vx) : faceAng;
        const bx = p.x, by = p.y + 12;
        ctx.save();
        for (const side of [-1, 1]) {
          const wingAng = flAng + Math.PI + side * 0.42;
          ctx.strokeStyle = 'rgba(232, 248, 255, 0.78)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(bx + Math.cos(flAng) * 4, by + Math.sin(flAng) * 2);
          ctx.lineTo(bx + Math.cos(wingAng) * (16 + Math.min(12, currSpd * 0.08)), by + Math.sin(wingAng) * 9);
          ctx.stroke();
          // 飞溅像素水珠
          for (let d = 1; d <= 3; d++) {
            const spD = 6 + d * 6 + ((elapsed * 24 + d * 3) % 5);
            ctx.fillStyle = d === 1 ? '#ffffff' : 'rgba(186, 230, 253, 0.75)';
            ctx.fillRect(Math.floor(bx + Math.cos(wingAng) * spD), Math.floor(by + Math.sin(wingAng) * (spD * 0.55) - (d === 2 ? 2 : 0)), 2, 2);
          }
        }
        ctx.restore();
      }
      // 3) 脚下发光像素灵剑（随朝向/航向偏转 + GPU 硬件青玉柔光晕！）
      const swAng = currSpd > 16 ? Math.atan2(kin.vy, kin.vx) : (faceLeft ? Math.PI : 0);
      const swY = p.y + 2 + Math.sin(elapsed * 5.2) * 2.2;
      if (!this._a11y?.lowFx) {
        this._drawGlowTex(ctx, 'jadeCyan', p.x, swY, 24, 0.28);
      }
      drawFlightBlade(ctx, this.sprites, p, p.x, swY, swAng);
    } else if (isWaterWalking) {
      const lowFx = !!this._a11y?.lowFx;
      const wPh1 = (elapsed * 1.15) % 1;
      const wPh2 = (elapsed * 1.15 + 0.5) % 1;
      const wx0 = Math.floor(p.x);
      const wy0 = Math.floor(p.y + 10);
      ctx.save();
      // 双层柔碧扩波水纹
      for (const ph of [wPh1, wPh2]) {
        const rx = 10 + ph * 16;
        const ry = 4.5 + ph * 7;
        ctx.strokeStyle = ph < 0.45
          ? `rgba(56, 249, 215, ${((1 - ph) * 0.62).toFixed(3)})`
          : `rgba(186, 230, 253, ${((1 - ph) * 0.48).toFixed(3)})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(wx0, wy0, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      // 脚下盛放像素青莲花台（8 瓣清雅青玉莲瓣 + 淡金莲心）
      ctx.fillStyle = 'rgba(13, 148, 136, 0.58)';
      ctx.fillRect(wx0 - 9, wy0 - 2, 18, 4);
      ctx.fillRect(wx0 - 6, wy0 - 4, 12, 8);
      ctx.fillStyle = '#38f9d7';
      ctx.fillRect(wx0 - 7, wy0 - 1, 3, 2);
      ctx.fillRect(wx0 + 4, wy0 - 1, 3, 2);
      ctx.fillRect(wx0 - 3, wy0 - 3, 6, 2);
      ctx.fillRect(wx0 - 3, wy0 + 1, 6, 2);
      ctx.fillStyle = '#a5f3fc';
      ctx.fillRect(wx0 - 4, wy0 - 2, 8, 4);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(wx0 - 1, wy0 - 1, 2, 2);
      // 疾行水面曳尾涟漪点
      if (currSpd > 24 && !lowFx) {
        const mAng = Math.atan2(kin.vy, kin.vx);
        for (let k = 1; k <= 2; k++) {
          const rx = Math.floor(wx0 - Math.cos(mAng) * k * 10);
          const ry = Math.floor(wy0 - Math.sin(mAng) * k * 6);
          ctx.strokeStyle = `rgba(186, 230, 253, ${(0.45 - k * 0.14).toFixed(2)})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.ellipse(rx, ry, 7 + k * 2, 3 + k, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();
    } else {
      this._drawPixelShadow(ctx, p.x, p.y + (isFlyingMount ? 16 : 12), mount ? 28 : (isDashing ? 24 : 20), mount ? 8 : (isDashing ? 5 : 6));
    }

    // 120ms 顺滑连续冲刺破风流线特效
    if (isDashing && !this._a11y?.lowFx) {
      const dAng = Math.atan2(p.dashVy || kin.vy || Math.sin(faceAng), p.dashVx || kin.vx || Math.cos(faceAng));
      ctx.save();
      ctx.translate(Math.floor(p.x), Math.floor(p.y - 6));
      ctx.rotate(dAng);
      ctx.fillStyle = 'rgba(56, 249, 215, 0.72)';
      ctx.fillRect(-24, -8, 16, 2);
      ctx.fillRect(-28, 1, 20, 2);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.65)';
      ctx.fillRect(-20, 8, 14, 2);
      ctx.restore();
    }

    // Shift 潜行环特效
    if (isStealth) {
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 249, 215, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(p.x, p.y + 8, 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 坐骑精灵 (32×32 HD -> 34×34)
    const hoverY = isFlyingMount ? Math.sin(elapsed * 5.5) * 3.5 : 0;
    if (mount) {
      const mSpr = animalPose(mount, game.simElapsed ?? elapsed, p) || this.sprites.units[mount.speciesId];
      if (mSpr) {
        ctx.drawImage(mSpr, Math.floor(p.x - 20), Math.floor(p.y - 22 + hoverY), 40, 40);
      }
    }

    // 高境界修仙护体灵光环（化神期+ 升级为克制优雅的【鎏金紫微威压光环】，绝不刺眼花哨！）
    if (isSovereignRealm) {
      const rf = !!this._a11y?.reducedFlash;
      const lowFx = !!this._a11y?.lowFx;
      const sPulse = 0.5 + 0.5 * Math.sin(elapsed * (rf ? 1.5 : 2.6));
      const rot = elapsed * 0.72;
      ctx.save();
      // 外层极轻紫微椭圆气环（克制低透明度，突出大能气度不抢戏）
      ctx.strokeStyle = `rgba(192, 132, 252, ${(0.24 + sPulse * 0.12).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(Math.floor(p.x), Math.floor(p.y + 8), 21 + sPulse * 1.2, 9.5 + sPulse * 0.6, 0, 0, Math.PI * 2);
      ctx.stroke();
      // 内层缓慢旋动鎏金断弧印环
      ctx.strokeStyle = `rgba(226, 180, 88, ${(0.34 + sPulse * 0.16).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      for (let k = 0; k < 2; k++) {
        const a0 = rot + k * Math.PI;
        ctx.beginPath();
        ctx.ellipse(Math.floor(p.x), Math.floor(p.y + 8), 16.5, 7.2, 0, a0, a0 + Math.PI * 0.62);
        ctx.stroke();
      }
      // 4 粒极克制缓浮紫金星尘（低特效自动跳过）
      if (!lowFx) {
        for (let i = 0; i < 4; i++) {
          const a = rot * 1.3 + (i * Math.PI) / 2;
          const sx = Math.floor(p.x + Math.cos(a) * 18);
          const sy = Math.floor(p.y - 6 + Math.sin(a * 0.8) * 9 - ((elapsed * 8 + i * 5) % 10));
          ctx.globalAlpha = 0.45 + 0.15 * Math.sin(elapsed * 2.5 + i);
          ctx.fillStyle = i % 2 === 0 ? '#e2b458' : '#c084fc';
          ctx.fillRect(sx, sy, 2, 2);
        }
      }
      ctx.restore();
    } else if (p.realm >= 2 && !isWaterWalking) {
      const rPulse = 0.5 + 0.5 * Math.sin(elapsed * 4);
      ctx.strokeStyle = p.realm >= 5
        ? `rgba(56, 249, 215, ${(0.45 + rPulse * 0.25).toFixed(2)})`
        : `rgba(233, 196, 106, ${(0.42 + rPulse * 0.22).toFixed(2)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(p.x, p.y + 8, 14 + rPulse * 1.4, 0, Math.PI * 2);
      ctx.stroke();
    }

    // v2.7 誓约【同心合剑】共鸣光环（金红桃花剑意双弧环绕掌门！）
    if (game._oathResonanceReady) {
      const rf = !!this._a11y?.reducedFlash;
      const op = 0.5 + 0.5 * Math.sin(elapsed * (rf ? 3 : 7));
      ctx.save();
      ctx.strokeStyle = `rgba(251, 113, 133, ${(0.52 + op * 0.34).toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y - 2, 21 + op * 2, elapsed * 2.2, elapsed * 2.2 + Math.PI * 0.85);
      ctx.stroke();
      ctx.strokeStyle = `rgba(250, 204, 21, ${(0.62 + op * 0.32).toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y - 2, 21 + op * 2, elapsed * 2.2 + Math.PI, elapsed * 2.2 + Math.PI * 1.85);
      ctx.stroke();
      ctx.restore();
    }

    // v2.6 天工超频 (game.overclockTimer > 0) 跳动青金电弧光环！
    if ((game.overclockTimer || 0) > 0) {
      const rf = !!this._a11y?.reducedFlash;
      const ocPulse = 0.5 + 0.5 * Math.sin(elapsed * (rf ? 4 : 12));
      ctx.save();
      ctx.strokeStyle = `rgba(56, 249, 215, ${(rf ? 0.45 : (0.58 + ocPulse * 0.38)).toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y - 2, 19 + ocPulse * 2.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = `rgba(250, 204, 21, ${(rf ? 0.35 : (0.45 + ocPulse * 0.35)).toFixed(2)})`;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.lineDashOffset = -elapsed * 28;
      ctx.beginPath();
      ctx.arc(p.x, p.y - 2, 23, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      // 4 道环身跳动的青金天工电弧像素折线
      const step = rf ? Math.floor(elapsed * 4) : Math.floor(elapsed * 16);
      for (let k = 0; k < 4; k++) {
        const a1 = (k * Math.PI) / 2 + step * 0.7;
        const a2 = a1 + 0.65;
        const r0 = 18;
        const x1 = Math.floor(p.x + Math.cos(a1) * r0);
        const y1 = Math.floor(p.y - 2 + Math.sin(a1) * r0 * 0.85);
        const x2 = Math.floor(p.x + Math.cos(a2) * r0);
        const y2 = Math.floor(p.y - 2 + Math.sin(a2) * r0 * 0.85);
        const mx = Math.floor((x1 + x2) / 2 + ((k + step) % 2 === 0 ? 3 : -3));
        const my = Math.floor((y1 + y2) / 2 + ((k + step) % 3 === 0 ? -3 : 3));
        ctx.strokeStyle = k % 2 === 0 ? '#38f9d7' : '#facc15';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(mx, my);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(mx - 1, my - 1, 2, 2);
      }
      ctx.restore();
    }

    // v3.2 连斩狂热【金青灵焰护体与疾行拖尾】（3 连初燃 / 10 连灵刃激荡 / 25 连剑气沸腾！）
    const csObj = game.comboStreak;
    const csActiveCount = (csObj && csObj.timer > 0 && csObj.count >= 3)
      ? csObj.count
      : ((p.comboAuraTier || 0) >= 1 ? (p.comboStreakCount || 3) : 0);
    const csTier = !p.downed ? (csActiveCount >= 25 ? 3 : (csActiveCount >= 10 ? 2 : (csActiveCount >= 3 ? 1 : 0))) : 0;
    if (csTier >= 1) {
      const rf = !!this._a11y?.reducedFlash;
      const lowFx = !!this._a11y?.lowFx;
      const cp = 0.5 + 0.5 * Math.sin(elapsed * (rf ? 4 : (csTier >= 3 ? 13 : 9)));
      ctx.save();
      // 地面金青气旋环
      ctx.strokeStyle = csTier >= 3
        ? `rgba(250, 204, 21, ${(0.55 + cp * 0.35).toFixed(2)})`
        : csTier >= 2
          ? `rgba(56, 249, 215, ${(0.50 + cp * 0.32).toFixed(2)})`
          : `rgba(251, 191, 36, ${(0.42 + cp * 0.25).toFixed(2)})`;
      ctx.lineWidth = csTier >= 3 ? 2.4 : 1.6;
      ctx.beginPath();
      ctx.ellipse(Math.floor(p.x), Math.floor(p.y + 8), 16 + csTier * 2 + cp * 1.8, 7 + csTier, 0, 0, Math.PI * 2);
      ctx.stroke();
      if (csTier >= 2) {
        // 反向旋转青金双螺旋气弧
        ctx.strokeStyle = csTier >= 3 ? 'rgba(56, 249, 215, 0.85)' : 'rgba(250, 204, 21, 0.78)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(p.x, p.y - 4, 18 + csTier * 1.5, elapsed * 4.5, elapsed * 4.5 + Math.PI * 0.72);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(p.x, p.y - 4, 18 + csTier * 1.5, elapsed * 4.5 + Math.PI, elapsed * 4.5 + Math.PI * 1.72);
        ctx.stroke();
      }
      // 升腾像素金青灵焰舌 + 移动疾风尾焰
      if (!lowFx) {
        const wispCount = csTier >= 3 ? 7 : (csTier >= 2 ? 5 : 3);
        for (let k = 0; k < wispCount; k++) {
          const ph = ((elapsed * (2.4 + csTier * 0.65) + k / wispCount) % 1);
          const angW = elapsed * (2.6 + csTier * 0.8) + (k * Math.PI * 2) / wispCount;
          const wr = 11 + (1 - ph) * (5 + csTier * 2);
          const fx = Math.floor(p.x + Math.cos(angW) * wr);
          const fy = Math.floor(p.y + 8 - ph * (28 + csTier * 5));
          const sz = ph < 0.45 ? 4 : (ph < 0.8 ? 3 : 2);
          ctx.globalAlpha = Math.max(0.15, (1 - ph) * (rf ? 0.65 : 0.95));
          ctx.fillStyle = (k % 2 === 0) ? (csTier >= 2 ? '#38f9d7' : '#facc15') : (csTier >= 3 ? '#fde047' : '#fbbf24');
          ctx.fillRect(fx - Math.floor(sz / 2), fy - Math.floor(sz / 2), sz, sz + 1);
          if (ph < 0.35 && csTier >= 2) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(fx, fy, 1, 2);
          }
        }
        // 移动中的金青灵焰曳尾
        if (currSpd > 38 && csTier >= 2) {
          const mAng = Math.atan2(kin.vy, kin.vx);
          for (let t = 1; t <= (csTier >= 3 ? 4 : 3); t++) {
            const tx = Math.floor(p.x - Math.cos(mAng) * t * 7 + Math.sin(elapsed * 18 + t * 2) * 2.5);
            const ty = Math.floor(p.y - 4 - Math.sin(mAng) * t * 5 - t * 1.2);
            ctx.globalAlpha = (1 - t * 0.2) * (rf ? 0.48 : 0.80);
            ctx.fillStyle = t % 2 === 0 ? '#38f9d7' : '#facc15';
            ctx.fillRect(tx - 2, ty - 2, 5 - Math.floor(t / 2), 4 - Math.floor(t / 2));
          }
        }
      }
      ctx.restore();
    }

    // 御剑术 / 量子诛仙剑：身周悬浮旋转飞剑阵（绘制在角色后侧半圈）
    const hasOrbit = weaponDef.id === 'flying_sword' || weaponDef.id === 'quantum_saber';
    if (hasOrbit && !p.downed) {
      this._drawOrbitingFlyingSwords(ctx, p, weaponDef, elapsed, isSwordFlight);
    }

    // v3.3.0 活体世界 #4：筑基蓄力挥剑【青莲气环】 (player.chargeRatio > 0.15)
    const chargeR = Number.isFinite(p.chargeRatio) ? p.chargeRatio : 0;
    if (!p.downed && chargeR > 0.15) {
      const cClamp = Math.max(0, Math.min(1, chargeR));
      const ready = cClamp >= 0.96;
      const ringR = 24 - cClamp * 7 + (ready ? Math.sin(elapsed * 16) * 1.4 : 0);
      const lotusY = p.y + 8 + (isSwordFlight ? -6 : 0);
      ctx.save();
      ctx.strokeStyle = ready ? 'rgba(254, 240, 138, 0.92)' : `rgba(88, 236, 212, ${(0.38 + cClamp * 0.48).toFixed(3)})`;
      ctx.lineWidth = ready ? 2.2 : 1.5;
      ctx.beginPath();
      ctx.ellipse(Math.floor(p.x), Math.floor(lotusY), ringR, ringR * 0.45, 0, 0, Math.PI * 2);
      ctx.stroke();
      const rotC = elapsed * (2.6 + cClamp * 3.8);
      for (let k = 0; k < 8; k++) {
        const a = rotC + (k * Math.PI) / 4;
        const pxL = Math.floor(p.x + Math.cos(a) * ringR);
        const pyL = Math.floor(lotusY + Math.sin(a) * ringR * 0.45);
        ctx.fillStyle = ready ? (k % 2 === 0 ? '#fef08a' : '#5cecd6') : (k % 2 === 0 ? '#5cecd6' : '#c4f7ef');
        ctx.fillRect(pxL - 2, pyL - 1, 4, 2);
        ctx.fillRect(pxL - 1, pyL - 2, 2, 4);
      }
      if (ready && !this._a11y?.lowFx) {
        this._drawGlowTex(ctx, 'jadeCyan', p.x, lotusY - 4, 28, 0.30);
      }
      ctx.restore();
    }

    // 主角本体 (真四向 64×80 HD 3/4 俯视宋韵 Q 版小人 -> 32×40 脚部精准落影 + 四帧步态 + 骨骼打击/受击形变 + 御剑微悬 + 呼吸/急转/急停/受击闪红/联机濒死倒地态)
    const isDowned = !!p.downed;
    const pRig = CombatAnim.stepAndSampleRig(p, safeDt, this._animFrameToken || elapsed);
    const pDir = (pRig.active && pRig.facingDir)
      ? pRig.facingDir
      : (p.facingDir || CombatAnim.angleToCardinalDir(faceAng, 'south'));
    const walkFrame = isMoving && !isSwordFlight ? (Math.floor(walkAnim * 2.4) & 3) : 0;
    const isToolAction = !isDowned && act && (act.kind === 'mine' || act.kind === 'chop' || act.kind === 'hoe' || act.kind === 'plant' || act.kind === 'water' || act.kind === 'harvest');
    const hasDynamicHandEquip = !isDowned && (isToolAction || hasOrbit || this._hasHeldGrip(weaponDef));
    const charPlayerSpr = CharAppearance.getCharacterMapSprite(p, walkFrame, {
      isPlayer: true,
      dir: pDir,
      ...(hasDynamicHandEquip ? { weaponKind: 'none' } : {}),
    });
    const dirFallbackSpr = !charPlayerSpr ? this.sprites.getDirectionalUnitSprite?.('player', pDir) : null;
    const playerSpr = charPlayerSpr || dirFallbackSpr || this.sprites.units.player;
    const is4DirPlayerSpr = Boolean(charPlayerSpr || dirFallbackSpr);
    const pw = playerSpr?.drawW || 28;
    const ph = playerSpr?.drawH || 36;
    const pHalfW = Math.round(pw * 0.5);
    const pFootPad = ph > 36 ? 3 : 0;
    const swordHoverY = isSwordFlight ? (-10 + Math.sin(elapsed * 5.2) * 2.2) : 0;
    const offsetY = (mount ? -33 + hoverY : (isSwordFlight ? (-24 + swordHoverY) : (-24 + bob))) + (isStealth ? 2 : 0);
    const drawPx = p.x + leanX + hitJoltX + (pRig.offsetX || 0);
    const drawPy = p.y + leanY + (pRig.offsetY || 0);
    const weaponOffsetY = offsetY + leanY - (ph > 48 ? 4 : 0);
    const lifting=!isDowned && !isToolAction && !p.atkCd && raisedItem(game);
    const showHeldWeapon = hasDynamicHandEquip && !hasOrbit && !isToolAction && !lifting;
    if (this._fieldLight?.active && game.controlMode === 'rpg') this._fieldLight.locate(ctx, p, p.y + 10);
    const drawWeaponBehind = showHeldWeapon && pDir === 'north' && !(p.atkCd > 0);

    // 面北待机/背身行走时，佩剑/法器先绘制于背影后方，避免贴在后脑/后背之上穿帮
    if (drawWeaponBehind) {
      this._drawHeldWeapon(ctx, p, weaponDef, weaponOffsetY, elapsed, leanX, game, pDir);
    }

    ctx.save();
    if (isStealth) ctx.globalAlpha = 0.74;
    if (isDowned) {
      // 联机濒死倒地：低伏地面轻抖 + 猩红闪烁轮廓
      ctx.translate(Math.floor(drawPx), Math.floor(drawPy + 10));
      ctx.rotate(faceLeft ? -1.08 : 1.08);
      ctx.globalAlpha = 0.86;
      ctx.drawImage(playerSpr, -pHalfW, -Math.round(ph * 0.88), pw, ph);
      const dPulse = 0.28 + 0.32 * Math.abs(Math.sin(elapsed * (this._a11y?.reducedFlash ? 3 : 6)));
      this._drawHitFlashSprite(ctx, playerSpr, -pHalfW, -Math.round(ph * 0.88), pw, ph, '#ef4444', dPulse);
    } else {
      // 以脚底为锚点做物理弹性缩放与重心微倾（四向精灵原生已含 west 朝向，严禁二次水平镜像翻转！）
      ctx.translate(snapWorldCoord(drawPx, playerSpr), snapWorldCoord(drawPy + offsetY + 34, playerSpr));
      const totalTilt = stepTilt + (pRig.rotation || 0);
      if (Math.abs(totalTilt) > 0.002) ctx.rotate(totalTilt);
      const rawSquashX = (pRig.active ? (pRig.scaleX || 1) : (hitFlash > 0 ? 1.12 : 1)) * kin.stretchX;
      const rawSquashY = (pRig.active ? (pRig.scaleY || 1) : (hitFlash > 0 ? 0.90 : breatheScaleY)) * kin.stretchY;
      const hSquashX = Math.abs(rawSquashX - 1) < 0.02 ? 1 : rawSquashX;
      const hSquashY = Math.abs(rawSquashY - 1) < 0.02 ? 1 : rawSquashY;
      ctx.scale((is4DirPlayerSpr ? 1 : (faceLeft ? -1 : 1)) * hSquashX, hSquashY);
      ctx.drawImage(playerSpr, -pHalfW, -ph + pFootPad, pw, ph);
      if (!isStealth) this._fieldLight?.person(ctx, playerSpr, -pHalfW, -ph + pFootPad, pw, ph);
      const pFlashAlpha = Math.max(hitFlash > 0 ? Math.min(0.85, (hitFlash / 0.22) * 0.75) : 0, pRig.flashAlpha || 0);
      const pFlashColor = (pRig.flashAlpha || 0) > 0.01 ? (pRig.flashColor || '#ff4d4d') : '#ff4d4d';
      if (pFlashAlpha > 0.02) {
        this._drawHitFlashSprite(ctx, playerSpr, -pHalfW, -ph + pFootPad, pw, ph, pFlashColor, Math.min(0.92, pFlashAlpha));
      }
    }
    ctx.restore();
    if (!isDowned && pRig.vfxList && pRig.vfxList.length > 0) {
      CombatAnim.drawRigVfxOverlay(ctx, drawPx, drawPy + offsetY + 18, pRig, 1.05);
    }

    // v3.2 本地主角联机濒死求救脉动红金信标（倒计时 + 队友救援读条）
    if (isDowned) {
      this._drawDownedBeacon(
        ctx, p.x, p.y,
        Number.isFinite(p.downedTimer) ? p.downedTimer : 25,
        Number.isFinite(p.downedMaxTimer) ? p.downedMaxTimer : 25,
        Number.isFinite(p.reviveProgress) ? p.reviveProgress : 0,
        elapsed, true, false
      );
    }

    // 工具挥动动画（挖矿/砍树/耕地/播种/浇水/收割）优先替代常规持剑，避免双手重影
    if (isToolAction) {
      this._drawActionToolSwing(ctx, drawPx, drawPy + offsetY + (ph > 48 ? 16 : 20), act, actProg, game);
    } else if (lifting) {
      drawHand(ctx,game,this.sprites,drawPx+(pDir==='west'?-13:13),drawPy+offsetY+4);
    } else if (showHeldWeapon && !drawWeaponBehind) {
      this._drawHeldWeapon(ctx, p, weaponDef, weaponOffsetY, elapsed, leanX, game, pDir);
    }

    // 八卦护盾无人机法宝视觉
    if (p.relic === 'drone_shield') {
      const dx = p.x + Math.cos(elapsed * 3.2) * 20;
      const dy = p.y + offsetY + 6 + Math.sin(elapsed * 3.2) * 7;
      ctx.fillStyle = '#090e16';
      ctx.fillRect(Math.floor(dx - 4), Math.floor(dy - 4), 8, 8);
      ctx.fillStyle = '#e9c46a';
      ctx.fillRect(Math.floor(dx - 3), Math.floor(dy - 3), 6, 6);
      ctx.fillStyle = '#38f9d7';
      ctx.fillRect(Math.floor(dx - 2), Math.floor(dy - 2), 4, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.floor(dx - 1), Math.floor(dy - 1), 2, 2);
    }

    // 篝火暖意微光粒子（近火回暖疗伤）
    if (p.warmByFire) {
      const wy = Math.floor((elapsed * 14) % 12);
      ctx.fillStyle = 'rgba(251, 146, 60, 0.78)';
      ctx.fillRect(Math.floor(p.x - 11), Math.floor(p.y + 4 - wy), 2, 2);
      ctx.fillStyle = 'rgba(253, 224, 71, 0.72)';
      ctx.fillRect(Math.floor(p.x + 10), Math.floor(p.y - ((wy + 6) % 12)), 2, 2);
    }

    // v3.1 单人态隐藏主角头顶常驻名牌（零冗余文字！仅在潜行或联机房间内显示精简短签，并支持头顶快捷聊天气泡！）
    const inCoopRoom = !!(game.multiplayer && (game.multiplayer.connected || game.multiplayer.roomCode));
    if (isStealth || inCoopRoom) {
      ctx.font = 'bold 9px Microsoft YaHei';
      ctx.textAlign = 'center';
      const tag = isStealth ? '[潜行]' : String(p.name || '掌门').slice(0, 6);
      const tagOffY = ph > 48 ? 14 : 3;
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillText(tag, Math.floor(p.x) + 1, Math.floor(p.y + offsetY - tagOffY));
      ctx.fillStyle = isStealth ? '#38f9d7' : '#e9c46a';
      ctx.fillText(tag, Math.floor(p.x), Math.floor(p.y + offsetY - tagOffY - 1));
    }
    // 本地主角联机快捷聊天气泡
    const myBubble = game.multiplayer?.localChatBubble || p.chatBubble || null;
    if (myBubble && myBubble.text) {
      const rem = Number.isFinite(myBubble.timer) ? myBubble.timer
        : (Number.isFinite(myBubble.expiresAt) ? (myBubble.expiresAt - Date.now()) / 1000 : 1);
      if (rem > 0) {
        this._drawQuickChatBubble(ctx, p.x, p.y + offsetY - (ph > 48 ? 30 : 22), myBubble.text, Math.min(1, rem / 0.45), '#38f9d7');
      }
    }
  }

  // ===== 挖矿 / 砍树 / 耕地 / 农事动作挥击弧线特效 =====
  _drawActionToolSwing(ctx, hx, hy, act, prog, game) {
    const ang = act.angle || 0;
    const facingLeft = Math.cos(ang) < 0;
    const ease = 1 - Math.pow(1 - Math.max(0, Math.min(1, prog)), 2.2);

    ctx.save();
    ctx.translate(Math.floor(hx), Math.floor(hy));

    if (act.kind === 'mine' || act.kind === 'chop' || act.kind === 'hoe') {
      const id = act.kind === 'hoe' ? 'tool_hoe' : act.kind === 'chop' ? 'tool_axe' : 'tool_pick';
      const tier = getToolTier(game, id);
      const spr = this.sprites.items[id + '_t' + tier] || this.sprites.items[id];
      // 干脆利落的下劈挥弧：-1.10 rad -> +0.95 rad
      const sweep = -1.10 + ease * 2.05;
      const swingAng = facingLeft ? (ang - sweep) : (ang + sweep);

      // 挥动中段绘制亮白金残影弧线
      if (prog > 0.14 && prog < 0.75) {
        const trailAlpha = Math.sin(((prog - 0.14) / 0.61) * Math.PI) * 0.72;
        ctx.save();
        ctx.strokeStyle = tier === 3 ? '#ba88ff' : tier === 2 ? '#a9dcff' : act.kind === 'hoe' ? '#fde047' : '#e0f2fe';
        ctx.lineWidth = 3;
        ctx.globalAlpha = trailAlpha;
        ctx.beginPath();
        const a0 = facingLeft ? swingAng : swingAng - 0.85;
        const a1 = facingLeft ? swingAng + 0.85 : swingAng;
        ctx.arc(0, 0, 15 + tier * 2, a0, a1);
        ctx.stroke();
        if (tier === 3 && !game.a11y?.lowFx) {
          ctx.strokeStyle = '#f8d781';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(0, 0, 25, a0, a1);
          ctx.stroke();
        }
        ctx.restore();
      }

      if (spr) {
        ctx.save();
        ctx.rotate(swingAng);
        if (facingLeft) ctx.scale(1, -1);
        // 16×16 工具图标对角朝向修正（让镐头/锄头精准朝外劈落）
        ctx.rotate(0.75);
        ctx.drawImage(spr, 3, -15, 18, 18);
        ctx.restore();
      }
    } else if (act.kind === 'plant' || act.kind === 'water' || act.kind === 'harvest') {
      // 柔和前伸播撒/浇灌/收割灵光弧
      const reach = Math.sin(prog * Math.PI) * 10;
      const gx = Math.cos(ang) * (8 + reach);
      const gy = Math.sin(ang) * (8 + reach);
      ctx.fillStyle = act.kind === 'water' ? '#38bdf8' : act.kind === 'harvest' ? '#fde047' : '#86efac';
      ctx.globalAlpha = Math.max(0, 1 - prog * 0.85);
      ctx.fillRect(Math.floor(gx - 2), Math.floor(gy - 2), 4, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.floor(gx - 1), Math.floor(gy - 1), 2, 2);
    }

    ctx.restore();
  }

  _drawHeldWeapon(ctx, p, wDef, offsetY, elapsed, leanX = 0, game = null, pDir = 'south') {
    const ang = p.facing || 0;
    const cdTotal = Math.max(0.12, wDef.cd || 0.3);
    const atkRatio = p.atkCd > 0 ? Math.max(0, Math.min(1, 1 - p.atkCd / cdTotal)) : -1;
    const isMeleeSwinging = wDef.type === 'melee' && atkRatio >= 0 && atkRatio < 0.66;

    // 按四向手部握持位置精准锚定（不再硬顶在肚子正中！）
    let anchorDx = 0;
    let anchorDy = 23;
    if (isMeleeSwinging) {
      anchorDx = Math.cos(ang) * 3;
      anchorDy = 20;
    } else if (pDir === 'east') {
      anchorDx = 5.5;
      anchorDy = 23.5;
    } else if (pDir === 'west') {
      anchorDx = -5.5;
      anchorDy = 23.5;
    } else if (pDir === 'north') {
      anchorDx = 6.5;
      anchorDy = 20.5;
    } else {
      // south 正面：右手持剑/法器（画面偏左）自然垂斜，绝不遮挡面庞与前襟
      anchorDx = -6.5;
      anchorDy = 23.5;
    }

    ctx.save();
    ctx.translate(Math.round((p.x + leanX + anchorDx) * 2) * 0.5, Math.round((p.y + offsetY + anchorDy) * 2) * 0.5);

    // Keep bulky idle grips clear of the local hero's face. Aiming and hit tests stay unchanged.
    if (this._fieldLight?.active && p === game?.player && wDef.id === 'fire_dragon_nest' && atkRatio < 0 && pDir !== 'north') {
      ctx.translate((anchorDx < 0 ? -1 : 1) * 4, 3);
      ctx.scale(.83, .83);
    }
    if (drawArsenalGrip(ctx, this.sprites, wDef, ang, atkRatio, p.comboCount || 0, elapsed, anchorDx)) {
      ctx.restore();
      return;
    }
    if (wDef.type === 'melee') {
      // 近战挥剑三段交替重心斩（正手下劈 / 反手上撩 / 180° 鎏金青冥破空重斩）+ 武器弧光拖尾！
      const comboIdx = p.comboCount || 0;
      const isFinisher = comboIdx === 2;
      const isBackhand = comboIdx === 1;
      const swingDir = isBackhand ? -1 : 1;
      const isWood = wDef.id === 'wood_sword';
      const isFlame = wDef.id === 'flame_blade';
      const isOath = !!(game?._oathResonanceReady);

      let swingAng = ang;
      const isSwinging = isMeleeSwinging;
      if (isSwinging) {
        const s = Math.min(1, atkRatio / 0.56);
        const ease = 1 - Math.pow(1 - s, 3.1);
        const startOff = isFinisher ? -1.62 : (isBackhand ? 1.24 : -1.28);
        const endOff   = isFinisher ?  1.52 : (isBackhand ? -1.22 : 1.18);
        swingAng = ang + startOff + (endOff - startOff) * ease;

        if (atkRatio >= 0.03) {
          const trailFade = Math.max(0, Math.min(1, 1 - Math.max(0, (atkRatio - 0.18) / 0.48)));
          const arcSpan = (isFinisher ? 1.55 : 1.08) * Math.min(1, atkRatio / 0.22);
          const aTrail0 = swingDir > 0 ? (swingAng - arcSpan) : swingAng;
          const aTrail1 = swingDir > 0 ? swingAng : (swingAng + arcSpan);
          const rBlade = isFinisher ? 27 : 22;

          const outerCol = isOath ? '#fb7185'
            : isFlame ? '#f97316'
            : isFinisher ? '#f59e0b'
            : isWood ? '#d97706'
            : '#38f9d7';
          const midCol = isOath ? '#fde047'
            : isFlame ? '#fde047'
            : isFinisher ? '#fef08a'
            : isWood ? '#facc15'
            : '#e9c46a';

          ctx.save();
          ctx.lineCap = 'butt';
          ctx.strokeStyle = outerCol;
          ctx.lineWidth = isFinisher ? 14 : 9;
          ctx.globalAlpha = trailFade * 0.38;
          ctx.beginPath();
          ctx.arc(0, 0, rBlade + 2, aTrail0, aTrail1);
          ctx.stroke();

          const midSpan = arcSpan * 0.76;
          const aMid0 = swingDir > 0 ? (swingAng - midSpan) : swingAng;
          const aMid1 = swingDir > 0 ? swingAng : (swingAng + midSpan);
          ctx.strokeStyle = midCol;
          ctx.lineWidth = isFinisher ? 7 : 5;
          ctx.globalAlpha = trailFade * 0.84;
          ctx.beginPath();
          ctx.arc(0, 0, rBlade + 2, aMid0, aMid1);
          ctx.stroke();

          const coreSpan = arcSpan * 0.52;
          const aCore0 = swingDir > 0 ? (swingAng - coreSpan) : swingAng;
          const aCore1 = swingDir > 0 ? swingAng : (swingAng + coreSpan);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = isFinisher ? 3 : 2;
          ctx.globalAlpha = trailFade * 0.96;
          ctx.beginPath();
          ctx.arc(0, 0, rBlade + 3, aCore0, aCore1);
          ctx.stroke();

          if (!this._a11y?.lowFx) {
            for (let sp = 0; sp < 3; sp++) {
              const sa = swingAng - swingDir * (0.14 + sp * 0.24);
              const sr = rBlade + 2 + (sp === 1 ? 3 : 0);
              ctx.globalAlpha = trailFade * (0.95 - sp * 0.22);
              ctx.fillStyle = sp === 0 ? '#ffffff' : (sp === 1 ? midCol : outerCol);
              ctx.fillRect(Math.floor(Math.cos(sa) * sr) - 1, Math.floor(Math.sin(sa) * sr) - 1, sp === 0 ? 2 : 1.5, sp === 0 ? 2 : 1.5);
            }
          }
          ctx.restore();
        }
      } else {
        // 四向宋韵侠客持剑待机姿态（随呼吸轻摆，剑尖自然外引不挡角色！）
        const idleBreath = Math.sin(elapsed * 3.0) * 0.035;
        if (pDir === 'north') swingAng = -0.62 + idleBreath;
        else if (pDir === 'east') swingAng = 0.44 + idleBreath;
        else if (pDir === 'west') swingAng = Math.PI - 0.44 - idleBreath;
        else swingAng = 2.38 + idleBreath;
      }
      ctx.rotate(swingAng);

      // 2× HD 宋风古剑精绘（锥形剑尖、青铜云纹护手、缠绳剑柄、青玉剑首与朱红剑穗！）
      ctx.scale(0.5, 0.5);
      const bladeDark = isFlame ? '#b91c1c' : isWood ? '#7c4218' : (isOath ? '#be123c' : '#2c6e8a');
      const bladeEdge = isFlame ? '#f97316' : isWood ? '#b87638' : (isOath ? '#fb7185' : '#7dd3fc');
      const bladeCore = isFlame ? '#fef08a' : isWood ? '#ead09e' : '#f1f5f9';
      const guardMain = isFlame ? '#dc2626' : isWood ? '#8c5a2b' : '#d4a652';
      const guardHi   = isFlame ? '#fde047' : isWood ? '#d8b464' : '#f6e2a1';
      const wrapCol   = isFlame ? '#451a03' : isWood ? '#4a2c16' : '#2d3a4b';

      // 朱红/青玉剑穗（从剑首轻摆垂落）
      const tasselSwing = Math.round(Math.sin(elapsed * 5.2) * 1.4);
      ctx.fillStyle = '#141118';
      ctx.fillRect(-10, -2 + tasselSwing, 8, 4);
      ctx.fillStyle = isWood ? '#c44536' : (isFlame ? '#f97316' : '#dc4c4c');
      ctx.fillRect(-9, -1 + tasselSwing, 6, 2);
      ctx.fillStyle = '#e8c46a';
      ctx.fillRect(-4, -1 + tasselSwing, 2, 2);

      // 剑首玉珥 + 缠绳剑柄
      ctx.fillStyle = '#12151e';
      ctx.fillRect(-2, -3, 12, 6);
      ctx.fillStyle = guardMain;
      ctx.fillRect(-1, -2, 3, 4);
      ctx.fillStyle = isWood ? '#6fc2b4' : '#7be3c7';
      ctx.fillRect(0, -1, 1, 2);
      ctx.fillStyle = wrapCol;
      ctx.fillRect(2, -2, 7, 4);
      ctx.fillStyle = '#785a3a';
      ctx.fillRect(3, -1, 1, 2);
      ctx.fillRect(6, -1, 1, 2);

      // 宋式吞口青铜/鎏金护手
      ctx.fillStyle = '#12151e';
      ctx.fillRect(8, -8, 5, 16);
      ctx.fillStyle = guardMain;
      ctx.fillRect(9, -7, 3, 14);
      ctx.fillStyle = guardHi;
      ctx.fillRect(9, -6, 2, 5);
      ctx.fillStyle = '#5c3c18';
      ctx.fillRect(10, 2, 2, 4);

      // 收腰渐细锥形剑身（带 1px 柔和玄墨描边与锐利剑脊）
      ctx.fillStyle = '#12151e';
      ctx.fillRect(13, -4, 20, 8);
      ctx.fillRect(33, -3, 7, 6);
      ctx.fillRect(40, -2, 4, 4);
      ctx.fillRect(44, -1, 2, 2);

      // 剑刃下暗面与上受光面
      ctx.fillStyle = bladeDark;
      ctx.fillRect(13, 0, 20, 3);
      ctx.fillRect(33, 0, 6, 2);
      ctx.fillStyle = bladeEdge;
      ctx.fillRect(13, -3, 20, 3);
      ctx.fillRect(33, -2, 6, 2);
      ctx.fillRect(39, -1, 4, 2);
      // 银白剑脊高光与剑尖闪芒
      ctx.fillStyle = bladeCore;
      ctx.fillRect(13, -1, 26, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(36, -1, 7, 1);
      ctx.fillRect(42, -1, 2, 2);

      if (isFlame) {
        const fl = Math.floor(elapsed * 12) % 2;
        ctx.fillStyle = '#f97316';
        ctx.fillRect(20, -6 + fl, 9, 2);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(28, -5 - fl, 8, 2);
      } else if (isOath) {
        ctx.fillStyle = '#fda4af';
        ctx.fillRect(18, -5, 12, 1);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(24, 4, 10, 1);
      }
    } else if (wDef.type === 'ranged') {
      // 2× HD 天工符篆左轮 / 灵能步枪 / 破城重炮 / 电磁轨道炮 / 天基轨道信标
      const recoil = (atkRatio >= 0 && atkRatio < 0.35) ? (1 - atkRatio / 0.35) * 4.5 : 0;
      const isRifle = wDef.id === 'spirit_rifle';
      const isCannon = wDef.id === 'heavy_cannon';
      const isRail = wDef.id === 'railgun';
      const isOrbital = wDef.id === 'orbital_beacon';
      const flipY = Math.cos(ang) < 0 ? -1 : 1;
      ctx.rotate(ang);
      ctx.scale(0.5, 0.5 * flipY);
      ctx.translate(-Math.round(recoil * 2), 0);

      if (isCannon) {
        ctx.fillStyle = '#0c1018';
        ctx.fillRect(0, -10, 42, 18);
        ctx.fillStyle = '#334155';
        ctx.fillRect(2, -8, 36, 14);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(4, -8, 32, 3);
        ctx.fillStyle = '#d4a652';
        ctx.fillRect(10, -8, 5, 14);
        ctx.fillRect(28, -8, 5, 14);
        ctx.fillStyle = '#f97316';
        ctx.fillRect(38, -6, 3, 10);
      } else if (isRail) {
        ctx.fillStyle = '#090f1a';
        ctx.fillRect(2, -8, 46, 15);
        ctx.fillStyle = '#1e3a8a';
        ctx.fillRect(4, -6, 42, 4);
        ctx.fillRect(4, 2, 42, 4);
        ctx.fillStyle = '#60a5fa';
        ctx.fillRect(6, -6, 38, 1);
        ctx.fillStyle = '#38f9d7';
        ctx.fillRect(10, -2, 36, 4);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(16, -1, 26, 2);
      } else if (isOrbital) {
        ctx.fillStyle = '#0c1018';
        ctx.fillRect(6, -8, 26, 15);
        ctx.fillStyle = '#d4a652';
        ctx.fillRect(8, -6, 22, 11);
        ctx.fillStyle = '#1d4ed8';
        ctx.fillRect(12, -4, 14, 7);
        ctx.fillStyle = '#38f9d7';
        ctx.fillRect(16, -2, 8, 4);
      } else if (isRifle) {
        ctx.fillStyle = '#0c1018';
        ctx.fillRect(4, -6, 36, 12);
        ctx.fillStyle = '#334155';
        ctx.fillRect(6, -4, 32, 7);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(8, -4, 28, 2);
        ctx.fillStyle = '#38f9d7';
        ctx.fillRect(14, -2, 16, 3);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(18, 3, 6, 5);
        ctx.fillStyle = '#78350f';
        ctx.fillRect(4, 2, 7, 5);
      } else {
        ctx.fillStyle = '#0c1018';
        ctx.fillRect(6, -5, 22, 11);
        ctx.fillStyle = '#475569';
        ctx.fillRect(8, -3, 18, 5);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(9, -3, 16, 1);
        ctx.fillStyle = '#d4a652';
        ctx.fillRect(12, -3, 7, 4);
        ctx.fillStyle = '#78350f';
        ctx.fillRect(8, 2, 6, 5);
      }

      if (atkRatio >= 0 && atkRatio < 0.28) {
        const tipX = isRail ? 48 : isCannon ? 42 : isRifle ? 40 : 28;
        const fSz = isCannon ? 24 : isRail ? 20 : 16;
        ctx.fillStyle = (isRifle || isRail || isOrbital) ? '#38bdf8' : '#f97316';
        ctx.fillRect(tipX, -Math.floor(fSz / 2), 12, fSz);
        ctx.fillRect(tipX + 9, -5, 10, 10);
        ctx.fillStyle = (isRifle || isRail || isOrbital) ? '#38f9d7' : '#facc15';
        ctx.fillRect(tipX, -5, 10, 10);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(tipX, -2, 7, 4);
      }
    }

    ctx.restore();
  }

  _hasHeldGrip(w) {
    return !!w && (w.type === 'melee' || w.type === 'ranged' || !!(w.pattern && this.sprites?.items?.[w.id]?._grip));
  }

  _drawOrbitingFlyingSwords(ctx, p, wDef, elapsed, flying) {
    const single = wDef.id === 'quantum_saber';
    const blade = this.sprites.items?.[single ? 'quantum_saber' : 'forge_wing'];
    if (!blade) return;
    const attack = p.atkCd > 0 || p.swingTimer > 0;
    const count = single ? 1 : 3;
    const size = single ? 26 : 20;
    const lift = flying ? -10 + Math.sin(elapsed * 5.2) * 2.2 : 0;
    for (let i = 0; i < count; i++) {
      const orbit = elapsed * 2.6 + i * 2 * Math.PI / count;
      const dir = attack ? (p.facing || 0) : orbit + Math.PI * 0.5;
      ctx.save();
      ctx.translate(Math.round(p.x + Math.cos(orbit) * 21), Math.round(p.y - 6 + lift + Math.sin(orbit) * 11));
      ctx.rotate(dir + Math.PI / 4);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(blade, -size / 2, -size / 2, size, size);
      ctx.restore();
    }
  }

  // ===== 宗门门人 & 军工兵种渲染（支持四向行走纸娃娃 + 打击/受击动作骨架 + 攻城扎堆防名牌重叠优化！）=====
  _drawDisciple(ctx, game, d, elapsed, dt = 0.016, uiCtx = null) {
    if (d.hitFlash > 0) d.hitFlash = Math.max(0, d.hitFlash - dt);
    const hitF = d.hitFlash > 0 ? Math.min(1, d.hitFlash / 0.15) : 0;
    const rigPose = CombatAnim.stepAndSampleRig(d, dt, this._animFrameToken || elapsed);
    const unitCls = d.unitClass || null;
    const isRam = unitCls === 'siege_ram';
    const isCannon = unitCls === 'siege_cannon' || d.engineKind === 'cannon';
    const isMecha = unitCls === 'mecha_guard';
    this._drawPixelShadow(ctx, d.x, d.y + 11, isRam ? 28 : isCannon ? 26 : isMecha ? 24 : 18, (isRam || isCannon) ? 8 : 5);
    // v2.9 洞府破境大典「山魂铭器」永久青金灵环（柔和绕足，彰显山腹破境之誉！）
    if (d.mountainSoulAura && !this._a11y?.lowFx) {
      const mp = 0.5 + 0.5 * Math.sin(elapsed * 3.2 + d.x * 0.04);
      ctx.strokeStyle = `rgba(56, 249, 215, ${(0.36 + mp * 0.28).toFixed(3)})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(Math.floor(d.x), Math.floor(d.y + 9), 11 + mp * 1.5, 4.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      const ma = elapsed * 2.4 + (d.id ? String(d.id).charCodeAt(0) : 0);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(Math.floor(d.x + Math.cos(ma) * 11), Math.floor(d.y + 8 + Math.sin(ma) * 4), 2, 2);
    }

    const dNameStr = typeof d.name === 'string' ? d.name : '';
    let spr = null;
    let useCannonFallback = false;
    let is4DirSprite = false;
    const isMechanicalUnit = isRam || isCannon || isMecha;
    const lowFx = !!(this._a11y?.lowFx || game.a11y?.lowFx);
    const motion = isMechanicalUnit ? null : discipleMotion(game,d,elapsed,lowFx,rigPose.active || hitF>0);
    const dir = (rigPose.active && rigPose.facingDir) ? rigPose.facingDir :
      motion?.dir || d.facingDir || CombatAnim.angleToCardinalDir(
        d.moveTarget ? Math.atan2(d.moveTarget.y-d.y,d.moveTarget.x-d.x) : (d.facing ?? Math.PI/2),'south');
    if (isMechanicalUnit) {
      spr = engineFrame(this.sprites.units,d,isCannon?'siege_cannon':unitCls,dir,rigPose,lowFx);
      is4DirSprite = !!spr;
      useCannonFallback = !spr && isCannon;
    } else {
      const charSpr = CharAppearance.getCharacterMapSprite(d, motion?.step || 0, {
        dir, duty:motion?.id, dutyFrame:motion?.phase,
      });
      if (charSpr) {
        spr = charSpr;
        is4DirSprite = true;
      } else {
        const baseUnitKey = d.role === 'soldier'
          ? 'soldier'
          : (dNameStr && dNameStr.includes('林霜'))
            ? 'engineer_girl'
            : (dNameStr && FEMALE_DISCIPLE_RE.test(dNameStr))
              ? 'disciple_female'
              : 'disciple';
        const dirUnitSpr = this.sprites.getDirectionalUnitSprite?.(baseUnitKey, dir);
        spr = dirUnitSpr || this.sprites.units[baseUnitKey] || this.sprites.units.disciple;
        is4DirSprite = Boolean(dirUnitSpr);
      }
    }

    const dw = spr?.drawW || (isMechanicalUnit?34:28);
    const dh = spr?.drawH || (isMechanicalUnit?34:36);
    const dFootPad = dh > 36 ? 3 : 0;
    const drawY = Math.floor(d.y + 11 - dh + dFootPad);

    // v3.9.0 奇思异境灵感金辉（极简呼吸光点，醒目不花哨）
    if (d.strangeMood && !this._a11y?.lowFx) {
      const sp = 0.5 + 0.5 * Math.sin(elapsed * 5.2 + d.x * 0.05);
      ctx.save();
      ctx.strokeStyle = `rgba(200, 164, 100, ${(0.55 + sp * 0.4).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(Math.floor(d.x), Math.floor(drawY - 6), 5 + sp * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(Math.floor(d.x) - 1, Math.floor(drawY - 7), 3, 3);
      ctx.restore();
    }
    // v3.4.0/v3.5.0 门人征召态（d.drafted）：脚下清晰青玉战术选圈（命令连线已统一交由 Layer 3.95 renderTacticalOrderLines 防双绘）
    if (d.drafted) {
      const dp = 0.5 + 0.5 * Math.sin(elapsed * 4.5 + d.x * 0.03);
      ctx.save();
      ctx.strokeStyle = `rgba(56, 249, 215, ${(0.72 + dp * 0.26).toFixed(3)})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(Math.floor(d.x), Math.floor(d.y + 10), 15, 6.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      // 四向战术刻度点
      ctx.fillStyle = '#a5f3fc';
      ctx.fillRect(Math.floor(d.x - 16), Math.floor(d.y + 9), 3, 2);
      ctx.fillRect(Math.floor(d.x + 14), Math.floor(d.y + 9), 3, 2);
      ctx.fillRect(Math.floor(d.x - 1), Math.floor(d.y + 3), 2, 2);
      ctx.fillRect(Math.floor(d.x - 1), Math.floor(d.y + 16), 2, 2);
      ctx.restore();
    } else if (d.selected) {
      ctx.strokeStyle = '#38f9d7';
      ctx.lineWidth = 1.5;
      const selW = isMechanicalUnit ? dw : Math.min(dw, 30);
      const selH = isMechanicalUnit ? dh : Math.min(dh, 42);
      ctx.strokeRect(Math.floor(d.x - selW / 2 - 1), drawY + (dh - selH) - dFootPad, selW + 2, selH + 1);
    }

    // v3.4.0 高心情正面灵感（天工灵感 / 剑意悟道）：头顶飘起柔和暖金星光缕！
    const hasInspiration = !!(d.inspiration?.active || d.inspired || d.mood > 88);
    if (hasInspiration && !lowFx && !motion?.id) {
      const strongInsp = !!(d.inspiration?.active || d.inspired);
      const starCount = strongInsp ? 3 : 1;
      for (let k = 0; k < starCount; k++) {
        const ph = (elapsed * 1.3 + k * 0.34 + (d.x || 0) * 0.02) % 1;
        const sx = Math.floor(d.x + Math.sin(elapsed * 3.8 + k * 2.1) * (strongInsp ? 8 : 3));
        const sy = Math.floor(drawY - 4 - ph * (strongInsp ? 16 : 8));
        ctx.fillStyle = k === 0 ? '#fef08a' : '#facc15';
        ctx.fillRect(sx - 1, sy, 3, 1);
        ctx.fillRect(sx, sy - 1, 1, 3);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sx, sy, 1, 1);
      }
    } else if (d.mentalState?.active || (Number.isFinite(d.mood) && d.mood <= 18)) {
      // 低心情烦躁 / 停工散心：克制纯中文短签（0 系统 Emoji，置于姓名之上绝不重叠！）
      const mText = d.mentalState?.active ? '散心' : '烦躁';
      const mpW = 24;
      const mx0 = Math.floor(d.x - mpW * 0.5);
      const my0 = Math.floor(drawY - (d.hp < d.maxHp ? 28 : 24));
      ctx.fillStyle = 'rgba(36, 18, 16, 0.88)';
      ctx.fillRect(mx0, my0, mpW, 12);
      ctx.strokeStyle = d.mentalState?.active ? '#f59e0b' : '#f87171';
      ctx.lineWidth = 1;
      ctx.strokeRect(mx0 + 0.5, my0 + 0.5, mpW - 1, 11);
      ctx.font = 'bold 8.5px Microsoft YaHei';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde68a';
      ctx.fillText(mText, Math.floor(d.x), my0 + 9);
    }

    // 四向军械自带西向画面，只有缺少炮车原画的旧资源包才使用简易朝向。
    let faceLeft = false;
    if (isMechanicalUnit && !is4DirSprite) {
      if (d.moveTarget && d.moveTarget.x < d.x - 8) faceLeft = true;
      else if (d.vx && d.vx < -4) faceLeft = true;
    }
    const rigOx = rigPose.offsetX || 0;
    const rigOy = rigPose.offsetY || 0;
    const rigRot = rigPose.rotation || 0;
    const effSx = rigPose.active ? (rigPose.scaleX || 1) : (1 + hitF * 0.15);
    const effSy = rigPose.active ? (rigPose.scaleY || 1) : (1 - hitF * 0.12);
    const flashAlpha = Math.max(hitF * 0.78, rigPose.flashAlpha || 0);
    const flashColor = (rigPose.flashAlpha || 0) > 0.01 ? (rigPose.flashColor || '#ffffff') : '#ffffff';
    const flipX = (!is4DirSprite && faceLeft) ? -1 : 1;
    const needsTransform = flipX !== 1 || rigPose.active || hitF > 0 || Math.abs(rigOx) > 0.01 || Math.abs(rigOy) > 0.01 || Math.abs(rigRot) > 0.002;

    if (useCannonFallback) {
      this._drawSiegeCannonFallback(ctx, d.x + rigOx, drawY + dh + rigOy, dw, dh, faceLeft, hitF, elapsed);
    } else if (spr && needsTransform) {
      ctx.save();
      ctx.translate(Math.floor(d.x + rigOx), Math.floor(drawY + dh + rigOy));
      if (Math.abs(rigRot) > 0.002) ctx.rotate(rigRot);
      ctx.scale(flipX * effSx, effSy);
      ctx.drawImage(spr, Math.floor(-dw / 2), -dh, dw, dh);
      if (flashAlpha > 0.02) {
        this._drawHitFlashSprite(ctx, spr, Math.floor(-dw / 2), -dh, dw, dh, flashColor, Math.min(0.92, flashAlpha));
      }
      ctx.restore();
    } else if (spr) {
      const x=Math.floor(d.x-dw/2);
      ctx.drawImage(spr,x,drawY,dw,dh);
      if (spr.cargoSlot && motion?.id==='crate') {
        const item=this.sprites.items?.[d._haulCarrying.itemId];
        if (item?.width) ctx.drawImage(item,x+spr.cargoSlot.x/2-3,drawY+spr.cargoSlot.y/2-3,6,6);
      }
    }
    if (rigPose.vfxList && rigPose.vfxList.length > 0) {
      CombatAnim.drawRigVfxOverlay(ctx, d.x + rigOx, drawY + dh * 0.5 + rigOy, rigPose, 1);
    }

    // 破城火炮组装填进度微条（仅装填中显示，清晰直观不遮画面）
    if (isCannon && d.reloadTimer > 0 && d.reloadSec > 0) {
      const rProg = Math.max(0, Math.min(1, 1 - d.reloadTimer / d.reloadSec));
      this._drawPixelProgressBar(ctx, Math.floor(d.x - 11), drawY - 4, 22, rProg, '#f59e0b');
    }

    // 雨天门人撑起中式油纸伞（v3.3.0 活体世界烟雨细节；攻城冲车/重炮/机甲除外，披甲士兵保留竹编斗笠！）
    const isSurfaceRain = game.activeLayer === 'surface' && !!game.weather?.rain;
    if (isSurfaceRain && !isRam && !isCannon && !isMecha && d.role !== 'soldier' && !d.sleeping && !motion?.id) {
      let uHash = 0;
      const uKey = String(d.name || d.id || '');
      for (let ui = 0; ui < uKey.length; ui++) uHash = (uHash * 31 + uKey.charCodeAt(ui)) | 0;
      const uSway = Math.sin(elapsed * 3.1 + d.x * 0.04) * 0.06;
      this._drawOilPaperUmbrella(ctx, d.x, drawY + 2, uHash, uSway);
    } else if (d.rainHat && !isRam && !isMecha) {
      const hx = Math.floor(d.x);
      const hy = drawY + 2;
      ctx.fillStyle = '#0c111a';
      ctx.fillRect(hx - 10, hy + 2, 20, 4);
      ctx.fillRect(hx - 7, hy, 14, 3);
      ctx.fillRect(hx - 3, hy - 2, 6, 3);
      ctx.fillStyle = '#a67c52';
      ctx.fillRect(hx - 9, hy + 3, 18, 2);
      ctx.fillStyle = '#d4a373';
      ctx.fillRect(hx - 6, hy + 1, 12, 2);
      ctx.fillStyle = '#f3d5a5';
      ctx.fillRect(hx - 2, hy - 1, 4, 2);
      ctx.fillStyle = '#926c40';
      ctx.fillRect(hx - 4, hy + 2, 1, 3);
      ctx.fillRect(hx + 3, hy + 2, 1, 3);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(hx - 1, hy - 1, 2, 1); // 斗笠顶雨水反光
    }

    if (d.hp < d.maxHp) {
      this._drawHpBar(ctx, d.x - 14, drawY - 5, 28, d.hp / d.maxHp, '#69db7c');
    }
    // 册封长老小金冠徽章
    if (d.elderTitle || d.elder) {
      const cx0 = Math.floor(d.x - 4);
      const cy0 = drawY - (d.hp < d.maxHp ? 11 : 6);
      ctx.fillStyle = '#090e16';
      ctx.fillRect(cx0 - 1, cy0 - 1, 9, 6);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(cx0, cy0 + 2, 7, 2);
      ctx.fillRect(cx0, cy0, 2, 2);
      ctx.fillRect(cx0 + 3, cy0, 2, 2);
      ctx.fillRect(cx0 + 6, cy0, 1, 2);
      ctx.fillStyle = '#38f9d7';
      ctx.fillRect(cx0 + 3, cy0 + 2, 1, 1);
    }
    // 攻城/群聚防文字重叠策略：仅悬停或少量选中(≤3)显示完整战术状态，扎堆士兵仅保留清爽血条！
    const inSiege = game.activeLayer === 'siege';
    const isHovered = uiCtx?.hoveredDisciple === d;
    const selCount = uiCtx?.selectedCount || 0;
    let isCrowded = false;
    if (uiCtx && uiCtx.livingDisciples && uiCtx.livingDisciples.length > 1) {
      for (const other of uiCtx.livingDisciples) {
        if (other === d) continue;
        if (Math.hypot(other.x - d.x, other.y - d.y) < 44) {
          isCrowded = true;
          break;
        }
      }
    }

    // v3.1 门人平时默认隐藏头顶字，仅悬停 / 选中 / 统筹规划态轻显极简短名；气泡仅在靠近 4.5 格或悬停时显现！
    let labelTxt = null;
    if (isHovered || (d.selected && selCount <= 3)) {
      labelTxt = String(d.name || '').slice(0, 4);
    } else if (!inSiege && game.controlMode === 'colony' && !isCrowded) {
      labelTxt = String(d.name || '').slice(0, 4);
    }

    const showName = !!labelTxt;
    if (showName) {
      ctx.font = '9px Microsoft YaHei';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.78)';
      ctx.fillText(labelTxt, Math.floor(d.x) + 1, drawY - 6);
      ctx.fillStyle = isHovered ? '#fef08a' : '#d4f5ee';
      ctx.fillText(labelTxt, Math.floor(d.x), drawY - 7);
    }

    // 门人灵动气泡心声 (仅玩家靠近 4.5 格或悬停时轻显，杜绝满屏弹幕感！)
    const bubbleNear = isHovered || this._shouldShowWorldLabel(game, d.x, d.y, { nearTiles: 4.5, hoverTiles: 2.5 });
    if (bubbleNear && d.bubble && d.bubble.timer > 0 && d.bubble.text && (!inSiege || !isCrowded || isHovered)) {
      const bAlpha = Math.min(1, d.bubble.timer / 0.45);
      const bText = stripCanvasEmoji(d.bubble.text).slice(0, 18);
      if (!bText) {
        // 纯符号气泡静默忽略
      } else {
      const bFloat = Math.sin(elapsed * 3.5 + d.x * 0.05) * 1.2;
      ctx.save();
      ctx.globalAlpha = bAlpha;
      ctx.font = 'bold 9px Microsoft YaHei';
      ctx.textAlign = 'center';
      const bw = Math.ceil(ctx.measureText(bText).width) + 12;
      const bh = 15;
      const bx = Math.floor(d.x - bw / 2);
      const by = Math.floor(drawY - (showName ? 32 : 24) + bFloat);
      // 温润墨纸微暖对话气泡框 + 底部三角指向尾
      ctx.fillStyle = 'rgba(22, 27, 36, 0.92)';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = 'rgba(214, 182, 114, 0.72)';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
      // 小三角气泡尾
      const tx0 = Math.floor(d.x);
      ctx.fillStyle = 'rgba(214, 182, 114, 0.72)';
      ctx.fillRect(tx0 - 3, by + bh, 6, 1);
      ctx.fillRect(tx0 - 2, by + bh + 1, 4, 1);
      ctx.fillRect(tx0 - 1, by + bh + 2, 2, 1);
      ctx.fillStyle = 'rgba(22, 27, 36, 0.92)';
      ctx.fillRect(tx0 - 2, by + bh - 1, 4, 2);
      ctx.fillRect(tx0 - 1, by + bh + 1, 2, 1);
      // 气泡文字
      ctx.fillStyle = '#ece6d8';
      ctx.fillText(bText, tx0, by + 11);
      ctx.restore();
      }
    }
  }

  // ===== 青云游商 & 聚落差异化 NPC 渲染 =====
  _drawTownShopSign(ctx,game,npc,view,cover=null) {
    const c=npc.counter;
    if (!c || game.activeLayer!=='surface' || npc.role!=='citizen' ||
        !Number.isInteger(c.tx) || !Number.isInteger(c.ty)) return null;
    const cx=(c.tx+.5)*TILE_SIZE, cy=(c.ty+.5)*TILE_SIZE;
    if (view && (cx+96<view.left || cx-96>view.right || cy+1<view.top || cy-68>view.bottom)) return null;
    if (!Number.isFinite(counterDistance(game,npc,cx,cy))) return null;
    const town=game.worlds.surface.towns?.find(t=>t.id===npc.townId);
    const hall=town?.district?.halls?.find(h=>town.cy+h.y===c.ty && Math.abs(town.cx+h.x-c.tx)<h.w/2);
    // 门楣跟随整栋房屋，揭顶时移回室内柜台。装配坊的机器偏在门右一格半。
    const facade=hall ? (town.cx+hall.x+.5)*TILE_SIZE : cx;
    const open=hall ? roomOpening(game.player,facade,cy,hall.w) : 0;
    let x=Math.round(facade+(cx-facade)*open);
    const y=cy-(c.id==='harbor_boat'?36:c.id==='cart'||c.id==='bee_house'?27:19)-Math.round(open*14);
    if (hall && cover) {
      // 门牌在檐下横移避让名册，不能越过相邻铺子的门柱。
      for (const r of cover) {
        if (y-15>=r.bottom || y+17<=r.top || x-12>=r.right || x+12<=r.left) continue;
        const far=x<(r.left+r.right)/2 ? Math.floor(r.left)-12 : Math.ceil(r.right)+12;
        if (Math.abs(far-facade)<=hall.w*TILE_SIZE*.5-13) x=far;
      }
    }
    if (view && (x+12<view.left || x-12>view.right || y+17<view.top || y-15>view.bottom)) return null;
    const sign=townShopSign(game,npc);
    const plaque=this.sprites.props?.[sign?.frame];
    const product=this.sprites.items?.[sign?.offer.item];
    if (!plaque || !product) return null;
    cover?.push({left:x-13,right:x+13,top:y-16,bottom:y+18});
    ctx.drawImage(plaque,x-12,y-15,24,32);
    const old=ctx.globalAlpha;
    if (sign.state==='sold') ctx.globalAlpha=old*.45;
    ctx.drawImage(product,x-8,y-8,16,16);
    ctx.globalAlpha=old;
    if (game.buildSelection || game.ui?.currentModal || !game.mouse ||
        !(Math.abs(game.mouse.worldX-x)<=12 && Math.abs(game.mouse.worldY-y)<=16)) return null;
    return {x,y,sign,npc,view};
  }

  _drawMerchant(ctx, game, m, elapsed, dt = 0.016, combatAim = false, cover=null, view=null) {
    this._drawPixelShadow(ctx, m.x, m.y + 11, 20, 6);
    const figure=companionId(m);
    const bob = m.townId || figure ? 0 : Math.sin(elapsed * 4 + m.x * 0.03) * 0.5;
    const mRig = CombatAnim.stepAndSampleRig(m, dt, this._animFrameToken || elapsed);
    const mDir = (mRig.active && mRig.facingDir)
      ? mRig.facingDir
      : (m.facingDir || CombatAnim.angleToCardinalDir(
        Math.hypot(m.vx || 0, m.vy || 0) > 0.5 ? Math.atan2(m.vy || 0, m.vx || 0) : (m.facing ?? Math.PI / 2),
        'south'
      ));
    const mMoving = Math.hypot(m.vx || 0, m.vy || 0) > 3;
    const mWalkF = mMoving ? (Math.floor(elapsed * 8.5 + (m.walkPhase || 0) * 4) & 3) : 0;
    const pose=figure && !mMoving && !mRig.active ? companionPose(figure,elapsed,
      Math.hypot(m.x-game.player?.x,m.y-game.player?.y)<78,game.a11y?.lowFx) : 0;
    const charMerchSpr = CharAppearance.getCharacterMapSprite(m, mWalkF, { dir:mDir, companionPose:pose });
    const dirMerchSpr = !charMerchSpr ? this.sprites.getDirectionalUnitSprite?.(m.spriteKey || 'merchant', mDir) : null;
    const spr = charMerchSpr
      || dirMerchSpr
      || (m.spriteKey && this.sprites.units[m.spriteKey])
      || this.sprites.units.merchant
      || this.sprites.units.disciple;

    // 城主/游商暖金光环；巡城卫士微青盾环；普通镇民干净无光圈
    if (m.isLeader || !m.spriteKey && !figure) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 3.2);
      ctx.strokeStyle = `rgba(233, 196, 106, ${(0.35 + pulse * 0.35).toFixed(2)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(m.x, m.y + 9, 13, 0, Math.PI * 2);
      ctx.stroke();
    } else if (m.isGuard) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.38)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(m.x, m.y + 9, 11, 0, Math.PI * 2);
      ctx.stroke();
    }

    const mOx = mRig.offsetX || 0;
    const mOy = mRig.offsetY || 0;
    const mRot = mRig.rotation || 0;
    const mw = spr?.drawW || 28;
    const mh = spr?.drawH || 36;
    const mHalfW = Math.round(mw * 0.5);
    const mFootPad = mh > 36 ? 3 : 0;
    const mDrawY = snapWorldCoord(m.y + 11 + bob - mh + mFootPad, spr);
    if (mRig.active || Math.abs(mOx) > 0.01 || Math.abs(mOy) > 0.01 || Math.abs(mRot) > 0.002) {
      ctx.save();
      ctx.translate(snapWorldCoord(m.x + mOx, spr), snapWorldCoord(mDrawY + mh + mOy, spr));
      if (Math.abs(mRot) > 0.002) ctx.rotate(mRot);
      ctx.scale(mRig.scaleX || 1, mRig.scaleY || 1);
      ctx.drawImage(spr, -mHalfW, -mh, mw, mh);
      if ((mRig.flashAlpha || 0) > 0.02) {
        this._drawHitFlashSprite(ctx, spr, -mHalfW, -mh, mw, mh, mRig.flashColor || '#ffffff', Math.min(0.9, mRig.flashAlpha));
      }
      ctx.restore();
    } else {
      ctx.drawImage(spr, snapWorldCoord(m.x - mHalfW, spr), mDrawY, mw, mh);
    }
    if (mRig.vfxList && mRig.vfxList.length > 0) {
      CombatAnim.drawRigVfxOverlay(ctx, m.x + mOx, mDrawY + Math.round(mh * 0.5) + mOy, mRig, 1);
    }
    // 雨天青云游商自动撑起朱砂鎏金油纸伞！
    if (game.activeLayer === 'surface' && !!game.weather?.rain) {
      this._drawOilPaperUmbrella(ctx, m.x, mDrawY + 4, 1, Math.sin(elapsed * 2.8 + m.x * 0.03) * 0.05);
    }

    const p = game.player;
    const near = p && Math.hypot(p.x - m.x, p.y - m.y) < 105;
    // v3.1 游商 NPC 默认隐藏悬浮名牌，仅走近 4.5 格或鼠标悬停 2.5 格时轻显极简短名！
    const clearAim=combatAim && Math.hypot(m.x-game.mouse.worldX,m.y-game.mouse.worldY)<135;
    if (!clearAim && this._shouldShowWorldLabel(game, m.x, m.y, { nearTiles: 4.5, hoverTiles: 2.5 })) {
      const label = stripCanvasEmoji(m.name || '游商').slice(0, 10) || '游商';
      const sign = m.counter && townShopSign(game,m);
      const goods = sign && this.sprites.items?.[sign.offer.item];
      // 巡卫与掌门迎面而过时，上方的名牌会正好遮住脸。让牌子移到脚边，
      // 两边都挤满时才省略。指路和垂招也使用同一批当帧占位。
      const bright=this._fieldLight?.active;
      const s=bright ? 1 / this._fieldLight.cam.zoom : 1;
      ctx.font=bright ? '600 13px "Microsoft YaHei",sans-serif' : 'bold 9px Microsoft YaHei';
      ctx.textAlign='center';
      const textW=ctx.measureText(label).width;
      const tw=Math.ceil(textW)+10;
      const h=(bright?12:6)*s;
      const right=(bright?Math.ceil(textW/2)+10:tw/2)*s;
      const left=right+(goods?(bright?18:11)*s:0);
      const hero=p && (p.mountId || p.swordFlight?43:32)+(bright?28*s:0);
      const fits=y=>{
        if (p && m.x-left<p.x+17 && m.x+right>p.x-17 && y+h>p.y-hero && y-h<p.y+15) return false;
        if (view && (m.x-left<view.left || m.x+right>view.right || y-h<view.top || y+h>view.bottom)) return false;
        return !cover?.some(r=>m.x-left<r.right && m.x+right>r.left && y-h<r.bottom && y+h>r.top);
      };
      const above=mDrawY-(bright?15*s:7), below=!fits(above);
      const y=below?m.y+14+(bright?15*s:7):above;
      if (below && !fits(y)) return;
      cover?.push({left:m.x-left,right:m.x+right,top:y-h-1,bottom:y+h+1});
      if (bright) {
        ctx.save();
        ctx.translate(m.x, y);
        ctx.scale(s,s);
        this._fieldLight.tag(ctx, 0, 0, label, near ? '#7de8d2' : '#f3e8d2', false, below);
        if (goods) ctx.drawImage(goods,-Math.ceil(textW/2)-28,-11,22,22);
        ctx.restore();
        return;
      }
      const pillX = Math.floor(m.x - tw / 2);
      const pillY = Math.floor(y - 6);
      ctx.fillStyle = 'rgba(24, 18, 14, 0.90)';
      ctx.fillRect(pillX, pillY, tw, 12);
      ctx.strokeStyle = near ? '#57c4ad' : '#d8ae5e';
      ctx.lineWidth = 1;
      ctx.strokeRect(pillX + 0.5, pillY + 0.5, tw - 1, 11);
      ctx.fillStyle = near ? '#7de8d2' : '#f3e8d2';
      ctx.fillText(label, Math.floor(m.x), pillY + 9);
      if (goods) ctx.drawImage(goods,pillX-11,pillY-1,13,13);
    }
  }

  // ===== 山海灵兽与畜牧动物渲染 (全 13 物种 + 幼崽 0.68× 缩比 + 狩猎朱红准星 + 反扑暗红怒环 + 驯兽全态，0 Emoji) =====
  _drawBeast(ctx, game, b, elapsed, dt = 0.016) {
    if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt);
    const hitF = b.hitFlash > 0 ? Math.min(1, b.hitFlash / 0.15) : 0;
    const lowFx = !!this._a11y?.lowFx;
    const spKey = b.speciesId || b.species || 'spirit_stag';
    const sp = BEAST_SPECIES[spKey];
    const isFlying = !!(sp && sp.flying);
    const isJuvenile = b.ageStage === 'juvenile';
    const natural = sp?.penAnimal ? (['spirit_chicken','spirit_duck','wild_rabbit'].includes(spKey) ? 28 : 36) : 40;
    const drawSz = isJuvenile ? Math.round(natural * 0.68) : natural;
    const halfSz = Math.round(drawSz * 0.5);
    const isKnockedOut = !b.tamed && !!b.knockedOut;
    const torporVal = Number.isFinite(b.torpor) ? b.torpor : 0;
    const maxTorpor = Number.isFinite(b.maxTorpor) && b.maxTorpor > 0 ? b.maxTorpor : (sp?.maxTorpor || 120);
    const torporRatio = Math.max(0, Math.min(1, torporVal / maxTorpor));
    const fleeTimer = Number.isFinite(b.fleeTimer) ? b.fleeTimer : 0;
    const isFleeing = !b.tamed && !isKnockedOut && (fleeTimer > 0 || !!b.panicked);
    const isRevenge = !b.tamed && !isKnockedOut && (!!b.hostileRevenge || (b.revengeTimer || 0) > 0);
    const isEnraged = isRevenge || (!b.tamed && !isKnockedOut && (b.enragedTimer || 0) > 0);
    const isMarkedHunt = !b.tamed && !!b.markedForHunt;
    const eatTimer = Math.max(Number.isFinite(b.eatTimer) ? b.eatTimer : 0, Number.isFinite(b.eatingTimer) ? b.eatingTimer : 0);
    const tameVal = Math.max(Number.isFinite(b.tameProgress) ? b.tameProgress : 0, Number.isFinite(b.trust) ? b.trust : 0);
    const tameReq = Math.max(1, Number.isFinite(b.tameReq) && b.tameReq > 0 ? b.tameReq : 100);
    const tameRatio = Math.max(0, Math.min(1, tameVal / tameReq));

    // 自动捕获野生 -> 驯服的瞬间，触发 2.4s 金色神魂认主法阵爆辉（兼容外部 tameFlashTimer/bondFlash）！
    if (!b.tamed) {
      b._wasWildForRender = true;
    } else if (b._wasWildForRender) {
      b._wasWildForRender = false;
      b._renderBondFlash = 2.4;
    }
    if ((b._renderBondFlash || 0) > 0) {
      b._renderBondFlash = Math.max(0, b._renderBondFlash - dt);
    }
    const bondFlashSec = Math.max(b._renderBondFlash || 0, b.tameFlashTimer || 0, b.bondFlash || 0);

    const clock = game.simElapsed ?? elapsed;
    const hover = isKnockedOut ? 2 : isFlying ? Math.sin(clock * 5 + b.x * .04) * 4 - 4 : 0;

    const shW = Math.round((isKnockedOut ? 26 : (isFlying ? 18 : 24)) * (isJuvenile ? 0.68 : 1));
    const shH = Math.max(4, Math.round((isKnockedOut ? 7 : 6) * (isJuvenile ? 0.72 : 1)));
    this._drawPixelShadow(ctx, b.x, b.y + 13, shW, shH);

    // 1) 驯服灵兽生态光环（九色灵鹿/玄铁蛮牛 + 天品极资淡金护体微芒）
    if (b.tamed && (spKey === 'spirit_stag' || spKey === 'armored_ox' || b.tameTier === 'celestial')) {
      const auraP = 0.5 + 0.5 * Math.sin(elapsed * 3.0 + b.x * 0.02);
      ctx.save();
      ctx.strokeStyle = b.tameTier === 'celestial'
        ? `rgba(250, 204, 21, ${(0.24 + auraP * 0.24).toFixed(2)})`
        : spKey === 'spirit_stag'
        ? `rgba(103, 232, 249, ${(0.22 + auraP * 0.22).toFixed(2)})`
        : `rgba(233, 196, 106, ${(0.18 + auraP * 0.2).toFixed(2)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(b.x, b.y + 8, (isJuvenile ? 13 : 18) + auraP * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2) 野生反扑暗红怒环（优先可见）与驯服/进食翠绿信任环
    if (isRevenge) {
      const rPulse = 0.5 + 0.5 * Math.sin(elapsed * 8.5 + b.x * 0.04);
      const rx = (isJuvenile ? 13 : 18) + rPulse * 2.5;
      const ry = (isJuvenile ? 5.5 : 8) + rPulse * 1.1;
      ctx.save();
      ctx.strokeStyle = `rgba(153, 38, 38, ${(0.52 + rPulse * 0.30).toFixed(2)})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(b.x, b.y + 10, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      if (!lowFx) {
        ctx.strokeStyle = `rgba(184, 93, 86, ${(0.28 + rPulse * 0.24).toFixed(2)})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.ellipse(b.x, b.y + 10, rx + 3.5, ry + 1.6, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    } else if (!b.tamed && (tameRatio > 0.005 || eatTimer > 0)) {
      const ringPulse = 0.5 + 0.5 * Math.sin(elapsed * 5.2 + b.x * 0.05);
      ctx.save();
      // 底层深墨绿环轨
      ctx.strokeStyle = 'rgba(12, 36, 26, 0.62)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(b.x, b.y + 10, 19, 8.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      // 翠绿信任/驯服实心进度弧（从正上方顺时针扫满 2π！）
      const arcSpan = Math.max(0.18, tameRatio * Math.PI * 2);
      ctx.strokeStyle = eatTimer > 0 ? '#86efac' : '#4ade80';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(b.x, b.y + 10, 19, 8.5, 0, -Math.PI * 0.5, -Math.PI * 0.5 + arcSpan);
      ctx.stroke();
      // 进食中再加一圈淡翡翠脉动微环
      if (eatTimer > 0 && !lowFx) {
        ctx.strokeStyle = `rgba(134, 239, 172, ${(0.28 + ringPulse * 0.34).toFixed(2)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(b.x, b.y + 10, 22 + ringPulse * 2, 10 + ringPulse, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    } else if (isEnraged) {
      const fPulse = 0.5 + 0.5 * Math.sin(elapsed * 9);
      ctx.save();
      ctx.strokeStyle = `rgba(184, 62, 56, ${(0.38 + fPulse * 0.34).toFixed(2)})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(b.x, b.y + 10, (isJuvenile ? 13 : 18) + fPulse * 2, isJuvenile ? 6 : 8, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 3) 认主金光底层柔光（0 createRadialGradient，复用预烘焙 warmGold 贴图！）
    if (bondFlashSec > 0) {
      const bf = Math.min(1, bondFlashSec / 2.2);
      if (!lowFx) {
        this._drawGlowTex(ctx, 'warmGold', b.x, b.y - 2, 40 + (1 - bf) * 30, bf * 0.56);
      }
      ctx.save();
      ctx.translate(b.x, b.y + 6);
      ctx.strokeStyle = `rgba(250, 204, 21, ${(bf * 0.85).toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 20 + (1 - bf) * 14, 9 + (1 - bf) * 6, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = `rgba(254, 240, 138, ${(bf * 0.72).toFixed(3)})`;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.ellipse(0, 0, 26 + (1 - bf) * 18, 12 + (1 - bf) * 8, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    const spr = animalPose(b, clock) || this.sprites.beasts?.[spKey] || this.sprites.units?.[spKey] || this.sprites.units.spirit_stag;
    const footAnchorY = Math.floor(b.y + 14 + hover + animalLift(b));
    const sx = Math.floor(b.x - halfSz), sy = footAnchorY - drawSz;
    ctx.drawImage(spr, sx, sy, drawSz, drawSz);
    if (hitF > 0) this._drawHitFlashSprite(ctx, spr, sx, sy, drawSz, drawSz, '#ffffff', hitF * .78);

    if (isMarkedHunt) {
      const hx = Math.floor(b.x);
      const hy = Math.floor(footAnchorY - drawSz - 8 + Math.sin(elapsed * 4.2 + b.x * 0.04) * 1.1);
      const hr = 5.5;
      ctx.save();
      // 墨底衬边保证草地/雪地高对比度
      ctx.strokeStyle = 'rgba(18, 12, 12, 0.86)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(hx, hy, hr, 0, Math.PI * 2);
      ctx.moveTo(hx - hr - 3, hy); ctx.lineTo(hx - hr + 2, hy);
      ctx.moveTo(hx + hr - 2, hy); ctx.lineTo(hx + hr + 3, hy);
      ctx.moveTo(hx, hy - hr - 3); ctx.lineTo(hx, hy - hr + 2);
      ctx.moveTo(hx, hy + hr - 2); ctx.lineTo(hx, hy + hr + 3);
      ctx.stroke();
      // 克制朱红准星
      ctx.strokeStyle = '#c94a3f';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(hx, hy, hr, 0, Math.PI * 2);
      ctx.moveTo(hx - hr - 2.5, hy); ctx.lineTo(hx - hr + 1.8, hy);
      ctx.moveTo(hx + hr - 1.8, hy); ctx.lineTo(hx + hr + 2.5, hy);
      ctx.moveTo(hx, hy - hr - 2.5); ctx.lineTo(hx, hy - hr + 1.8);
      ctx.moveTo(hx, hy + hr - 1.8); ctx.lineTo(hx, hy + hr + 2.5);
      ctx.stroke();
      ctx.fillStyle = '#e06c62';
      ctx.fillRect(hx - 1, hy - 1, 2, 2);
      ctx.restore();
    }

    // 5) 野生受惊逃跑 / 反扑怒意：足后轻尘 + 头顶纯文字「惊! / 怒!」（0 系统 Emoji；有狩猎准星时自动抬高 14px 零重叠）
    const huntBadgeLift = isMarkedHunt ? 14 : 0;
    if (isFleeing) {
      if (!lowFx) {
        const vx = b.vx || 0, vy = b.vy || 0;
        const vLen = Math.hypot(vx, vy) || 1;
        const bx0 = b.x - (vx / vLen) * 12;
        const by0 = b.y + 10 - (vy / vLen) * 6;
        const dp = (elapsed * 4.5 + b.x * 0.03) % 1;
        ctx.fillStyle = `rgba(218, 208, 184, ${((1 - dp) * 0.72).toFixed(2)})`;
        ctx.fillRect(Math.floor(bx0 - dp * 7), Math.floor(by0 - dp * 4), 4, 3);
        ctx.fillRect(Math.floor(bx0 + 3 - dp * 5), Math.floor(by0 + 2 - dp * 3), 3, 2);
      }
      const bobF = Math.floor(Math.sin(elapsed * 14) * 1.5);
      const pillW = 24;
      const px0 = Math.floor(b.x - pillW * 0.5);
      const py0 = Math.floor(footAnchorY - drawSz - 16 - huntBadgeLift + bobF);
      ctx.fillStyle = 'rgba(32, 16, 12, 0.92)';
      ctx.fillRect(px0, py0, pillW, 13);
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 1;
      ctx.strokeRect(px0 + 0.5, py0 + 0.5, pillW - 1, 12);
      ctx.font = 'bold 9px Microsoft YaHei';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fef08a';
      ctx.fillText('惊!', Math.floor(b.x), py0 + 10);
    } else if (isEnraged) {
      const bobE = Math.floor(Math.sin(elapsed * 15) * 1.2);
      const pillW = 24;
      const px0 = Math.floor(b.x - pillW * 0.5);
      const py0 = Math.floor(footAnchorY - drawSz - 16 - huntBadgeLift + bobE);
      ctx.fillStyle = 'rgba(42, 12, 12, 0.92)';
      ctx.fillRect(px0, py0, pillW, 13);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 1;
      ctx.strokeRect(px0 + 0.5, py0 + 0.5, pillW - 1, 12);
      ctx.font = 'bold 9px Microsoft YaHei';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fecaca';
      ctx.fillText('怒!', Math.floor(b.x), py0 + 10);
    }

    // 6) 昏迷倒地：头顶旋转紫色眩晕星旋（带暗紫描边底托，缩小视野下依然清晰醒目！）
    if (isKnockedOut) {
      const cxS = b.x;
      const cyS = b.y - 14;
      ctx.save();
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.52)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.ellipse(cxS, cyS, 15, 5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      for (let k = 0; k < 3; k++) {
        const ang = elapsed * 3.8 + (k * Math.PI * 2) / 3;
        const sx = Math.floor(cxS + Math.cos(ang) * 15);
        const sy = Math.floor(cyS + Math.sin(ang) * 5);
        // 带深紫暗边的高对比像素四角眩晕紫星
        ctx.fillStyle = '#1b092e';
        ctx.fillRect(sx - 3, sy - 1, 7, 3);
        ctx.fillRect(sx - 1, sy - 3, 3, 7);
        ctx.fillStyle = k === 0 ? '#f5d0fe' : '#c084fc';
        ctx.fillRect(sx - 2, sy, 5, 1);
        ctx.fillRect(sx, sy - 2, 1, 5);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sx, sy, 1, 1);
      }
      ctx.restore();
    }

    // 7) 进食中漂浮翠绿/金黄滋养灵点
    if (!b.tamed && eatTimer > 0 && !lowFx) {
      for (let k = 0; k < 3; k++) {
        const ep = (elapsed * 1.4 + k * 0.33) % 1;
        const ex = Math.floor(b.x + (b.vx < 0 ? -10 : 10) + Math.sin(elapsed * 5 + k * 2) * 5);
        const ey = Math.floor(b.y - 6 - ep * 18);
        ctx.fillStyle = k === 1 ? '#fde047' : '#86efac';
        ctx.fillRect(ex, ey, 2, 2);
      }
    }

    // 8) 认主金光上浮星辉与神魂认主金匾
    if (bondFlashSec > 0) {
      const bf = Math.min(1, bondFlashSec / 2.2);
      if (!lowFx) {
        for (let k = 0; k < 8; k++) {
          const ang = elapsed * 2.4 + (k * Math.PI) / 4;
          const dist = 12 + (1 - bf) * 20;
          const gx = Math.floor(b.x + Math.cos(ang) * dist);
          const gy = Math.floor(b.y - 6 + Math.sin(ang) * dist * 0.55 - (1 - bf) * 14);
          ctx.fillStyle = k % 2 === 0 ? '#fef08a' : '#facc15';
          ctx.fillRect(gx - 1, gy - 1, 3, 3);
        }
      }
      const bText = b.tameTierName ? `认主 · ${stripCanvasEmoji(b.tameTierName)}` : '神魂认主';
      ctx.font = 'bold 9px Microsoft YaHei';
      ctx.textAlign = 'center';
      const bw0 = Math.ceil(ctx.measureText(bText).width) + 10;
      const bx0 = Math.floor(b.x - bw0 * 0.5);
      const by0 = Math.floor(b.y - 38 - (1 - bf) * 8);
      ctx.save();
      ctx.globalAlpha = Math.min(1, bf * 1.35);
      ctx.fillStyle = 'rgba(28, 20, 10, 0.92)';
      ctx.fillRect(bx0, by0, bw0, 13);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx0 + 0.5, by0 + 0.5, bw0 - 1, 12);
      ctx.fillStyle = '#fef08a';
      ctx.fillText(bText, Math.floor(b.x), by0 + 10);
      ctx.restore();
    }

    // 9) 头顶状态条与短名（紫条 torpor + 绿条 tameProgress 分层不遮挡；认主金匾展示期间暂隐常驻短名防文字重叠！）
    if (b.tamed) {
      if (bondFlashSec <= 0.15 && this._shouldShowWorldLabel(game, b.x, b.y, { nearTiles: 4.5, hoverTiles: 2.5 })) {
        const tierPrefix = b.tameTier === 'celestial' ? '天品·' : (b.tameTier === 'spirit' ? '灵品·' : '');
        const sName = `${tierPrefix}${stripCanvasEmoji(b.name || '灵兽').slice(0, 5)}`;
        ctx.font = 'bold 9px Microsoft YaHei';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(0,0,0,0.75)';
        ctx.fillText(sName, Math.floor(b.x) + 1, Math.floor(b.y - 22 + hover));
        ctx.fillStyle = b.tameTier === 'celestial' ? '#facc15' : '#57c4ad';
        ctx.fillText(sName, Math.floor(b.x), Math.floor(b.y - 23 + hover));
      }
      if (b.hp < b.maxHp) {
        this._drawHpBar(ctx, b.x - 14, b.y - 30 + hover, 28, b.hp / b.maxHp, '#57c4ad');
      }
    } else {
      let barY = Math.floor(b.y - (isKnockedOut ? 27 : 25) + (isKnockedOut ? 0 : hover));
      // 紫色麻醉眩晕值条 (torpor)
      if (isKnockedOut || torporRatio > 0.01) {
        const torporCol = isKnockedOut ? (torporRatio < 0.25 && Math.floor(elapsed * 6) % 2 === 0 ? '#f0abfc' : '#a855f7') : '#9333ea';
        this._drawHpBar(ctx, b.x - 16, barY, 32, torporRatio, torporCol);
        barY -= 6;
      }
      // 绿色驯服/信任进度条（与紫条错层叠放，绝不打架！）
      if (tameRatio > 0.005) {
        this._drawHpBar(ctx, b.x - 16, barY, 32, tameRatio, '#4ade80');
      }
    }
  }

  // ===== 敌人与 Boss 渲染 (v3.1 支持 hitFlash + hitFlashTimer 纯白受击闪光与十字打击星芒！) =====
  _drawEnemy(ctx, en, elapsed, dt = 0.016, world = null, netHints = null) {
    if (en.hitFlash > 0) en.hitFlash = Math.max(0, en.hitFlash - dt);
    if (en.hitFlashTimer > 0) en.hitFlashTimer = Math.max(0, en.hitFlashTimer - dt);
    const rawHit = Math.max(en.hitFlash || 0, en.hitFlashTimer || 0);
    const hitF = rawHit > 0 ? Math.min(1, rawHit / 0.14) : 0;
    const isBoss = !!en.isBoss;
    const siegeTheme = isBoss && world?.siegeTheme ? world.siegeTheme : null;
    // 地面六大势力攻城 Boss & v2.9 四尊太古守护山灵 优先使用专属 48×48 差异化像素精灵（严格校验 typeof === 'string' 防数组键崩溃！）
    const pickUnitKey = (k) => (typeof k === 'string' && k && Object.prototype.hasOwnProperty.call(this.sprites.units, k)) ? k : null;
    const resolvedUnitKey = pickUnitKey(en.typeId)
      || pickUnitKey(en.guardianId)
      || pickUnitKey(en.sprite)
      || pickUnitKey(en.id)
      || null;
    const isGuardian = !!(en.isGuardian || (typeof resolvedUnitKey === 'string' && resolvedUnitKey.startsWith('guardian_')));
    let spr = (resolvedUnitKey && this.sprites.units[resolvedUnitKey]) || this.sprites.units.zombie;
    if (siegeTheme && en.typeId === 'boss_lord' && this.sprites.units[`boss_siege_${siegeTheme}`]) {
      spr = this.sprites.units[`boss_siege_${siegeTheme}`];
    }
    const isTactical32 = !isBoss && !isGuardian && spr && spr.width >= 32;
    const isSplitMini = !!(en.isSplitChild || en.isMini || en.splitChild);
    const isColossal = !!(en.isColossalTitan || (typeof en.typeId === 'string' && en.typeId.startsWith('titan_')));
    if (en._burrowed || netHints?.burrowed) {
      this._drawPixelShadow(ctx, en.x, en.y + 1, 19, 5);
      return;
    }
    if (!(siegeTheme && en.typeId === 'boss_lord')) {
      const running = Math.abs(en.vx || 0) + Math.abs(en.vy || 0) > 8;
      const pace = isColossal ? 2.6 : running ? 7 : 1.7;
      const tFrame = en._tell || netHints?.parts?.some(part=>part.timer>0) || en.stunTimer > 0 ? 1 : Math.floor(elapsed * pace + (en.spawnX || 0) * 0.02) % 2;
      const animSpr = this.sprites.units[`${en.typeId}_${tFrame}`];
      if (animSpr) spr = animSpr;
    }
    const eRig = CombatAnim.stepAndSampleRig(en, dt, this._animFrameToken || elapsed);
    if (isColossal) {
      const pose = titanPose(en, elapsed, netHints, eRig.active && (eRig.flashAlpha || 0) < 0.02);
      spr = this.sprites.units[en.typeId + '_' + pose] || spr;
    }
    const strideSprite = !isBoss && !isGuardian && !isColossal && encounterStride(en, elapsed, netHints, eRig.active);
    if (strideSprite) spr = strideSprite;
    const dw = isColossal ? (en.sizePx || 144) : isGuardian ? 62 : isBoss ? 56 : isSplitMini ? 22 : isTactical32 ? 32 : 26;
    const dh = isColossal ? (en.sizePx || 144) : isGuardian ? 62 : isBoss ? 56 : isSplitMini ? 22 : isTactical32 ? 32 : 34;
    const embedded = Math.max(netHints?.pins || 0, en.pinTimer > 0 ? en.embeddedPins || 0 : 0);
    if (embedded > 0) {
      const pin = this.sprites.items?.needle_thrower;
      if (pin) for (let i = 0; i < embedded; i++) {
        ctx.drawImage(pin, en.x + dw * 0.3, en.y - dh * 0.57 - i * 8, 12, 12);
      }
    }
    const drawY = Math.floor(en.y - (isColossal ? Math.round(dh * 0.66) : isGuardian ? 38 : isBoss ? 34 : isSplitMini ? 16 : 24));
    const isPhase2 = (isBoss || isGuardian) && (en.enraged || en.phase >= 2 || en.hp <= en.maxHp * 0.5);
    const bob = strideSprite ? 0 : Math.sin(elapsed * ((isBoss || isGuardian) ? 4.2 : 7) + en.x * 0.05) * ((isBoss || isGuardian) ? 2 : 1.2);

    // 地面像素阴影
    this._drawPixelShadow(ctx, en.x, en.y + (isColossal ? 44 : isGuardian ? 24 : isBoss ? 22 : 11), isColossal ? 112 : isGuardian ? 48 : isBoss ? 42 : 20, isColossal ? 28 : isGuardian ? 12 : isBoss ? 11 : 6);

    // Boss & 太古守护山灵底层专属神威光环（支持四大山灵 + 六大势力攻城主题 + 玄晶古龙 + 虚空帝君）
    if (isBoss || isGuardian) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * (isPhase2 ? 9 : 4));
      if (isGuardian) {
        const gKey = resolvedUnitKey || en.guardianId || en.typeId || '';
        const isPeaceful = en.disposition === 'pact' || en.disposition === 'appeased' || en.friendly;
        if (gKey === 'guardian_frost_stag') {
          ctx.strokeStyle = `rgba(125, 211, 252, ${(0.45 + pulse * 0.35).toFixed(2)})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(en.x, en.y + 8, 34 + pulse * 4, 0, Math.PI * 2);
          ctx.stroke();
          for (let k = 0; k < 4; k++) {
            const a = elapsed * 2.2 + (k * Math.PI) / 2;
            ctx.fillStyle = k % 2 === 0 ? '#ffffff' : '#7dd3fc';
            ctx.fillRect(Math.floor(en.x + Math.cos(a) * 34) - 2, Math.floor(en.y + 4 + Math.sin(a) * 18) - 2, 4, 4);
          }
        } else if (gKey === 'guardian_furnace_rhino') {
          ctx.strokeStyle = `rgba(249, 115, 22, ${(0.52 + pulse * 0.36).toFixed(2)})`;
          ctx.lineWidth = isPhase2 ? 3 : 2.5;
          ctx.beginPath();
          ctx.arc(en.x, en.y + 10, 34 + pulse * 4, 0, Math.PI * 2);
          ctx.stroke();
          for (let k = 0; k < 4; k++) {
            const a = -elapsed * 2.8 + (k * Math.PI) / 2;
            ctx.fillStyle = k % 2 === 0 ? '#fef08a' : '#f97316';
            ctx.fillRect(Math.floor(en.x + Math.cos(a) * 31) - 1, Math.floor(en.y + 4 + Math.sin(a) * 15) - 1, 3, 3);
          }
        } else if (gKey === 'guardian_hundred_eye') {
          ctx.strokeStyle = `rgba(217, 119, 6, ${(0.48 + pulse * 0.32).toFixed(2)})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(en.x, en.y + 4, 36 + pulse * 3, 0, Math.PI * 2);
          ctx.stroke();
          for (let k = 0; k < 6; k++) {
            const a = elapsed * 1.9 + (k * Math.PI) / 3;
            const ox = Math.floor(en.x + Math.cos(a) * 36);
            const oy = Math.floor(en.y + 2 + Math.sin(a) * 20);
            ctx.fillStyle = '#090e16';
            ctx.fillRect(ox - 2, oy - 2, 5, 5);
            ctx.fillStyle = k % 2 === 0 ? '#38f9d7' : '#facc15';
            ctx.fillRect(ox - 1, oy - 1, 3, 3);
          }
        } else {
          // 负泉巨螈·洄岫（幽蓝灵泉回流环 + 柔碧水雾点）
          ctx.strokeStyle = isPeaceful
            ? `rgba(56, 249, 215, ${(0.50 + pulse * 0.30).toFixed(2)})`
            : `rgba(56, 189, 248, ${(0.48 + pulse * 0.34).toFixed(2)})`;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(en.x, en.y + 10, 35 + pulse * 4, 0, Math.PI * 2);
          ctx.stroke();
          for (let k = 0; k < 5; k++) {
            const a = elapsed * 2.1 + (k * Math.PI * 2) / 5;
            ctx.fillStyle = k % 2 === 0 ? '#38f9d7' : '#bae6fd';
            ctx.fillRect(Math.floor(en.x + Math.cos(a) * 34) - 1, Math.floor(en.y + 6 + Math.sin(a) * 16) - 1, 3, 3);
          }
        }
      } else if (siegeTheme) {
        this._drawSiegeBossBackFx(ctx, en, siegeTheme, drawY + bob, elapsed, pulse, isPhase2);
      } else if (en.typeId === 'boss_crystal_dragon') {
        ctx.strokeStyle = isPhase2
          ? `rgba(56, 249, 215, ${(0.60 + pulse * 0.35).toFixed(2)})`
          : `rgba(56, 189, 248, ${(0.42 + pulse * 0.30).toFixed(2)})`;
        ctx.lineWidth = isPhase2 ? 3 : 2;
        ctx.beginPath();
        ctx.arc(en.x, en.y + 8, 30 + pulse * 4, 0, Math.PI * 2);
        ctx.stroke();
        for (let k = 0; k < 4; k++) {
          const a = elapsed * (isPhase2 ? 4.5 : 2.5) + (k * Math.PI) / 2;
          ctx.fillStyle = k % 2 === 0 ? '#a5f3fc' : '#38bdf8';
          ctx.fillRect(Math.floor(en.x + Math.cos(a) * 30) - 2, Math.floor(en.y + 2 + Math.sin(a) * 16) - 2, 4, 4);
        }
      } else if (en.typeId === 'boss_cosmic_deity') {
        ctx.strokeStyle = `rgba(168, 85, 247, ${(0.55 + pulse * 0.38).toFixed(2)})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(en.x, en.y + 6, 32 + pulse * 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = `rgba(250, 204, 21, ${(0.48 + pulse * 0.35).toFixed(2)})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(en.x, en.y + 6, 38 - pulse * 2, 0, Math.PI * 2);
        ctx.stroke();
        for (let k = 0; k < 6; k++) {
          const a = -elapsed * 2.2 + (k * Math.PI) / 3;
          ctx.fillStyle = k % 2 === 0 ? '#fef08a' : '#38f9d7';
          ctx.fillRect(Math.floor(en.x + Math.cos(a) * 35) - 1, Math.floor(en.y + 4 + Math.sin(a) * 20) - 1, 3, 3);
        }
      } else {
        ctx.strokeStyle = isPhase2
          ? `rgba(255, 45, 85, ${(0.55 + pulse * 0.4).toFixed(2)})`
          : `rgba(233, 196, 106, ${(0.35 + pulse * 0.25).toFixed(2)})`;
        ctx.lineWidth = isPhase2 ? 3 : 2;
        ctx.beginPath();
        ctx.arc(en.x, en.y + 8, 28 + pulse * 4, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (isPhase2 && !siegeTheme) {
        ctx.fillStyle = en.typeId === 'boss_crystal_dragon' ? '#38f9d7' : '#ff4d6d';
        const px1 = Math.floor(en.x + Math.cos(elapsed * 6) * 26);
        const py1 = Math.floor(en.y - 6 + Math.sin(elapsed * 6) * 14);
        ctx.fillRect(px1, py1, 4, 4);
        ctx.fillStyle = '#facc15';
        const px2 = Math.floor(en.x + Math.cos(elapsed * 6 + 3.14) * 26);
        const py2 = Math.floor(en.y - 6 + Math.sin(elapsed * 6 + 3.14) * 14);
        ctx.fillRect(px2, py2, 4, 4);
      }
    }

    const isLungeWindup = (en.lungeTelegraph || 0) > 0 || !!en.lungeFlash;
    const isFeared = !!(en.fearedByRealm || en.feared || (en.fearTimer || 0) > 0 || (en.aweFearTimer || 0) > 0 || en.moraleState === 'terrified');
    const isStunned = (en.stunTimer || 0) > 0;
    const rigScale = isColossal ? 0.45 : (isBoss || isGuardian) ? 0.8 : 1.0;
    const eOx = (eRig.offsetX || 0) * rigScale;
    const eOy = (eRig.offsetY || 0) * rigScale;
    const eSx = eRig.active ? (1 + ((eRig.scaleX || 1) - 1) * (isColossal ? 0.45 : 1)) : 1;
    const eSy = eRig.active ? (1 + ((eRig.scaleY || 1) - 1) * (isColossal ? 0.45 : 1)) : 1;
    const eRot = (eRig.rotation || 0) * (isColossal ? 0.35 : 1);
    const eFlashAlpha = Math.max(hitF > 0 ? Math.min(0.95, hitF * 0.92) : 0, eRig.flashAlpha || 0);
    const eFlashColor = (eRig.flashAlpha || 0) > 0.01 ? (eRig.flashColor || '#ffffff') : '#ffffff';
    const fearJx = isFeared ? Math.sin(elapsed * 28 + en.x) * 1.2 : 0;

    if (hitF > 0 || eRig.active || isLungeWindup) {
      ctx.save();
      ctx.translate(Math.floor(en.x + eOx + fearJx), Math.floor(drawY + bob + dh + eOy));
      if (Math.abs(eRot) > 0.002) ctx.rotate(eRot);
      const sx = eRig.active
        ? eSx * (isLungeWindup ? 1.06 : 1)
        : (hitF > 0 ? (1 + hitF * 0.16) : 1.12);
      const sy = eRig.active
        ? eSy * (isLungeWindup ? 0.93 : 1)
        : (hitF > 0 ? (1 - hitF * 0.13) : 0.87);
      ctx.scale(sx, sy);
      ctx.drawImage(spr, Math.floor(-dw / 2), -dh, dw, dh);
      if (eFlashAlpha > 0.02) {
        this._drawHitFlashSprite(ctx, spr, Math.floor(-dw / 2), -dh, dw, dh, eFlashColor, Math.min(0.95, eFlashAlpha));
      } else if (isLungeWindup) {
        const rf = !!this._a11y?.reducedFlash;
        const lPulse = rf ? 0.42 : (0.35 + 0.40 * Math.abs(Math.sin(elapsed * 20)));
        this._drawHitFlashSprite(ctx, spr, Math.floor(-dw / 2), -dh, dw, dh, '#ef4444', lPulse);
      }
      ctx.restore();
      // v3.1 命中瞬间炽白像素打击十字星芒（拉满砍击与枪击爽感！）
      if (hitF > 0.55 && !this._a11y?.reducedFlash) {
        const hx0 = Math.floor(en.x + eOx);
        const hy0 = Math.floor(drawY + bob + dh * 0.45 + eOy);
        const spR = Math.round(6 + hitF * 6);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(hx0 - spR, hy0 - 1, spR * 2, 2);
        ctx.fillRect(hx0 - 1, hy0 - spR, 2, spR * 2);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(hx0 - 2, hy0 - 2, 4, 4);
      }
    } else if (isFeared) {
      // v3.2.2 化神威压惊恐畏退：微幅战栗偏移 + 淡紫金畏怯光晕！
      ctx.drawImage(spr, Math.floor(en.x - dw / 2 + fearJx), Math.floor(drawY + bob), dw, dh);
    } else {
      ctx.drawImage(spr, Math.floor(en.x - dw / 2), Math.floor(drawY + bob), dw, dh);
    }
    if (eRig.vfxList && eRig.vfxList.length > 0) {
      const vfxScale = isColossal ? 2.1 : (isBoss || isGuardian) ? 1.45 : isSplitMini ? 0.8 : 1.0;
      CombatAnim.drawRigVfxOverlay(ctx, en.x + eOx, drawY + bob + dh * 0.5 + eOy, eRig, vfxScale);
    }

    // v3.2.2 智能怪物三类清晰战术反馈（红闪扑杀箭头 / 撞岩眩晕旋转金星 / 境界威压惊恐微光！）
    if (isLungeWindup) {
      const rf = !!this._a11y?.reducedFlash;
      const maxL = Math.max(0.1, en.lungeTelegraphMax || 0.45);
      const lProg = Math.max(0, Math.min(1, 1 - (en.lungeTelegraph || 0) / maxL));
      const lAng = Number.isFinite(en.lungeDir) ? en.lungeDir : (Number.isFinite(en.facing) ? en.facing : 0);
      const blink = !rf && (Math.floor(elapsed * 18) % 2 === 0);
      ctx.save();
      // 脚下猩红蓄力警示圈
      ctx.strokeStyle = blink ? '#fef08a' : '#ef4444';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(Math.floor(en.x), Math.floor(en.y + 8), 14 + lProg * 4, 6 + lProg * 2, 0, 0, Math.PI * 2);
      ctx.stroke();
      // 沿扑杀方向伸出的锐利红金像素扑击箭头！
      ctx.translate(Math.floor(en.x), Math.floor(en.y - 4));
      ctx.rotate(lAng);
      const tipX = Math.round(18 + lProg * 14);
      ctx.fillStyle = '#090e16';
      ctx.beginPath();
      ctx.moveTo(tipX + 9, 0);
      ctx.lineTo(tipX - 3, -7);
      ctx.lineTo(tipX, -2);
      ctx.lineTo(tipX - 9, -2);
      ctx.lineTo(tipX - 9, 2);
      ctx.lineTo(tipX, 2);
      ctx.lineTo(tipX - 3, 7);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = blink ? '#fef08a' : '#ef4444';
      ctx.beginPath();
      ctx.moveTo(tipX + 7, 0);
      ctx.lineTo(tipX - 2, -5);
      ctx.lineTo(tipX + 1, -1);
      ctx.lineTo(tipX - 7, -1);
      ctx.lineTo(tipX - 7, 1);
      ctx.lineTo(tipX + 1, 1);
      ctx.lineTo(tipX - 2, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    if (isStunned) {
      // 撞岩自眩 / 震地眩晕：头顶 3 颗旋转金色晕眩像素星 + 淡金晕环！
      const sx0 = Math.floor(en.x);
      const sy0 = Math.floor(drawY + 2);
      ctx.save();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.ellipse(sx0, sy0, 12, 4.2, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      for (let k = 0; k < 3; k++) {
        const a = elapsed * 5.4 + (k * Math.PI * 2) / 3;
        const px0 = Math.floor(sx0 + Math.cos(a) * 12);
        const py0 = Math.floor(sy0 + Math.sin(a) * 4.2);
        ctx.fillStyle = '#090e16';
        ctx.fillRect(px0 - 2, py0 - 2, 5, 5);
        ctx.fillStyle = k === 0 ? '#ffffff' : '#facc15';
        ctx.fillRect(px0 - 2, py0, 5, 1);
        ctx.fillRect(px0, py0 - 2, 1, 5);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(px0 - 1, py0 - 1, 3, 3);
      }
      ctx.restore();
    }
    // v3.2.3 / v3.8.0 破防眩晕易伤窗口 (en.vulnerableTimer > 0 或 BossPatterns.isBossStaggered(en)) — 哑光古铜金头顶+脚下易伤环与「破防 ×1.5」徽标！
    const isPatternStaggered = typeof BossPatterns.isBossStaggered === 'function' && BossPatterns.isBossStaggered(en);
    const vulnT = Math.max(Number(en.vulnerableTimer) || 0, Number(en.staggerTimer) || 0, isPatternStaggered ? 0.5 : 0);
    if (vulnT > 0 || isPatternStaggered) {
      const rf = !!this._a11y?.reducedFlash;
      const vp = 0.5 + 0.5 * Math.sin(elapsed * (rf ? 4 : 9));
      const vx = Math.floor(en.x);
      const vy = Math.floor(en.y + 8);
      const rx = Math.max(15, Math.round(dw * 0.56));
      const ry = Math.max(7, Math.round(rx * 0.44));
      ctx.save();
      // 脚下四段断裂哑光古铜金破防底环 (#c8a464)
      ctx.strokeStyle = isPatternStaggered
        ? `rgba(200, 164, 100, ${(0.76 + vp * 0.22).toFixed(2)})`
        : `rgba(245, 158, 11, ${(0.72 + vp * 0.24).toFixed(2)})`;
      ctx.lineWidth = isPatternStaggered ? 2.4 : 2.2;
      for (let k = 0; k < 4; k++) {
        const a0 = elapsed * 1.4 + (k * Math.PI) / 2 + 0.14;
        ctx.beginPath();
        ctx.ellipse(vx, vy, rx, ry, 0, a0, a0 + Math.PI * 0.34);
        ctx.stroke();
      }
      // 头顶哑光古铜金破防晕环（BossPatterns 破防期间清晰悬浮于 Boss 头顶）
      if (isPatternStaggered || isBoss) {
        const crownY = Math.floor(drawY - 8);
        const crownRx = Math.max(12, Math.round(dw * 0.36));
        const crownRy = Math.max(4, Math.round(crownRx * 0.34));
        ctx.strokeStyle = `rgba(200, 164, 100, ${(0.66 + vp * 0.28).toFixed(2)})`;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 3]);
        ctx.beginPath();
        ctx.ellipse(vx, crownY, crownRx, crownRy, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      // 敌怪体侧两条明晰古铜金碎裂折纹（一眼看清破防 ×1.5 增伤窗口！）
      const midY = Math.floor(drawY + dh * 0.48);
      ctx.strokeStyle = isPatternStaggered ? '#e7d5ad' : '#fef08a';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(vx - Math.floor(dw * 0.44), midY - 4);
      ctx.lineTo(vx - Math.floor(dw * 0.26), midY + 1);
      ctx.lineTo(vx - Math.floor(dw * 0.38), midY + 6);
      ctx.moveTo(vx + Math.floor(dw * 0.44), midY - 5);
      ctx.lineTo(vx + Math.floor(dw * 0.26), midY);
      ctx.lineTo(vx + Math.floor(dw * 0.38), midY + 5);
      ctx.stroke();
      // 紧凑高对比哑光古铜金【破防 ×1.5】像素微签（纯像素碎盾小徽标，零 Emoji！）
      const vTag = '破防 ×1.5';
      ctx.font = 'bold 9px Microsoft YaHei';
      ctx.textAlign = 'left';
      const tw = Math.ceil(ctx.measureText(vTag).width) + 17;
      const bx0 = Math.floor(vx - tw / 2);
      const by0 = Math.floor(drawY - (isBoss ? 36 : 26));
      ctx.fillStyle = 'rgba(21, 23, 26, 0.92)';
      ctx.fillRect(bx0, by0, tw, 13);
      ctx.strokeStyle = isPatternStaggered ? '#c8a464' : '#f59e0b';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx0 + 0.5, by0 + 0.5, tw - 1, 12);
      // 左侧 6×6 纯像素碎裂护盾徽标
      const ix = bx0 + 4, iy = by0 + 3;
      ctx.fillStyle = isPatternStaggered ? '#c8a464' : '#f59e0b';
      ctx.fillRect(ix, iy, 6, 5);
      ctx.fillRect(ix + 1, iy + 5, 4, 1);
      ctx.fillStyle = '#15171a';
      ctx.fillRect(ix + 3, iy + 1, 1, 2);
      ctx.fillRect(ix + 2, iy + 3, 1, 2);
      ctx.fillStyle = isPatternStaggered ? '#e7e4dc' : '#fef08a';
      ctx.fillText(vTag, bx0 + 13, by0 + 10);
      ctx.textAlign = 'center';
      ctx.restore();
    }
    drawDuelCue(ctx, this.sprites, en, drawY, dw, elapsed, netHints);
    if (isFeared) {
      // 化神大能威压惊恐退避微光（淡紫金怯退底环 + 头侧战栗紫电小惊波）
      const fPulse = 0.5 + 0.5 * Math.sin(elapsed * 7 + en.x * 0.05);
      ctx.save();
      ctx.strokeStyle = `rgba(192, 132, 252, ${(0.38 + fPulse * 0.25).toFixed(2)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(Math.floor(en.x), Math.floor(en.y + 8), 13, 5, 0, 0, Math.PI * 2);
      ctx.stroke();
      const qx = Math.floor(en.x + (dw * 0.45));
      const qy = Math.floor(drawY + 4 + Math.sin(elapsed * 14) * 1.5);
      ctx.fillStyle = '#e9d5ff';
      ctx.fillRect(qx, qy, 2, 4);
      ctx.fillRect(qx, qy + 5, 2, 2);
      ctx.fillStyle = '#a855f7';
      ctx.fillRect(qx - 1, qy + 1, 1, 2);
      ctx.restore();
    }

    // 六大势力攻城 Boss 前景动态特征武装与环绕神通（飞剑/齿轮雷弧/双肩重炮炉心/幽冥骷髅鬼火/八卦霓虹环/翡翠玉币）
    if (siegeTheme) {
      this._drawSiegeBossFrontFx(ctx, en, siegeTheme, drawY + bob, elapsed, isPhase2);
    }

    // v2.6 / v3.2 战斗元素与战术状态视觉反馈（灼烧火苗 / 冰霜冻结冰晶笼 / 冰缓晶花 / 破甲裂纹 / 反射金盾光壁 / 妖祭护盾 / 爆傀红闪）
    const isBurning = (en.burnTimer || 0) > 0;
    const isFrozen = !!(en.frozen || (en.frozenTimer || 0) > 0 || ((en.slowTimer || 0) > 0 && (en.stunTimer || 0) > 0));
    const isSlowed = (en.slowTimer || 0) > 0;
    const isShredded = (en.shredTimer || 0) > 0;
    const isReflect = !!(netHints?.shield || en.shieldUp || (en.shieldReflectTimer || 0) > 0);
    const hasShieldHp = (en.shieldHp || 0) > 0;

    if (isBurning) {
      const f = Math.floor(elapsed * 10) % 2;
      ctx.fillStyle = '#f97316';
      ctx.fillRect(Math.floor(en.x - 6 + f * 3), Math.floor(drawY + 4), 4, 5);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(Math.floor(en.x + 2 - f * 3), Math.floor(drawY + 6), 3, 4);
    }
    if (isFrozen) {
      // v3.2 肉鸽赐福【冰霜新星】寒霜晶棱冻结冰罩！
      const fx0 = Math.floor(en.x - dw * 0.44);
      const fy0 = Math.floor(drawY + dh * 0.22);
      const fw = Math.max(16, Math.round(dw * 0.88));
      const fh = Math.max(18, Math.round(dh * 0.78));
      ctx.save();
      ctx.fillStyle = 'rgba(125, 211, 252, 0.34)';
      ctx.fillRect(fx0, fy0, fw, fh);
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(fx0 + 0.5, fy0 + 0.5, fw - 1, fh - 1);
      // 冰晶斜向切面高光与顶部冰棱尖
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(fx0 + 2, fy0 + 2, 4, 2);
      ctx.fillRect(fx0 + 2, fy0 + 4, 2, 4);
      ctx.fillRect(fx0 + fw - 5, fy0 + fh - 6, 3, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.floor(en.x) - 1, fy0 - 3, 3, 3);
      ctx.fillRect(fx0 + 3, fy0 + 3, 2, 2);
      // 环绕微冻雪花像素
      const fa = elapsed * 3.2 + en.x * 0.05;
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(Math.floor(en.x + Math.cos(fa) * (fw * 0.58)) - 1, Math.floor(en.y - 4 + Math.sin(fa) * 7) - 1, 3, 3);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.floor(en.x - Math.cos(fa) * (fw * 0.58)) - 1, Math.floor(en.y - 6 - Math.sin(fa) * 7) - 1, 2, 2);
      ctx.restore();
    } else if (isSlowed) {
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.78)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(Math.floor(en.x - 11), Math.floor(en.y + 5), 22, 6);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(Math.floor(en.x - 8), Math.floor(drawY + 10), 2, 2);
      ctx.fillRect(Math.floor(en.x + 6), Math.floor(drawY + 14), 2, 2);
    }
    if (isShredded) {
      // 破甲易伤：身侧脉动猩红鎏金裂纹线
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(Math.floor(en.x - 6), Math.floor(drawY + dh * 0.45));
      ctx.lineTo(Math.floor(en.x), Math.floor(drawY + dh * 0.56));
      ctx.lineTo(Math.floor(en.x + 6), Math.floor(drawY + dh * 0.42));
      ctx.stroke();
    }
    if (isReflect) {
      // 玄铜盾卫举盾反射：沿 en.facing 真实 360° 朝向（兼容 en.vx 兜底）绘制青金弧形反射光壁，与碰撞弹反锥 1:1 对齐！
      const rPulse = 0.5 + 0.5 * Math.sin(elapsed * 9);
      const shieldAng = Number.isFinite(en.facing)
        ? en.facing
        : ((en.vx || 0) < -2 ? Math.PI : 0);
      const sy = Math.floor(drawY + dh * 0.5);
      const sx = Math.floor(en.x + Math.cos(shieldAng) * (dw * 0.54));
      const syTip = Math.floor(sy + Math.sin(shieldAng) * (dw * 0.54));
      ctx.save();
      ctx.strokeStyle = `rgba(250, 204, 21, ${(0.72 + rPulse * 0.25).toFixed(2)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(en.x, sy, dw * 0.56, shieldAng - 0.95, shieldAng + 0.95);
      ctx.stroke();
      ctx.strokeStyle = '#38f9d7';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(en.x, sy, dw * 0.62, shieldAng - 0.82, shieldAng + 0.82);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx - 1, syTip - 1, 3, 3);
      ctx.restore();
    }
    if (hasShieldHp) {
      // 噬灵妖祭施加的幽紫青护盾光球
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.78)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(en.x, drawY + dh * 0.52, Math.max(dw, dh) * 0.54, 0, Math.PI * 2);
      ctx.stroke();
    }
    const golemFuse = en.explodeTimer ?? en.fuseTimer ?? en.detonateTimer ?? 0;
    if (en.typeId === 'volatile_golem' && (golemFuse > 0 || en.primed || en.hp < en.maxHp * 0.3)) {
      const vf = !this._a11y?.reducedFlash && (Math.floor(elapsed * 16) % 2 === 0);
      ctx.strokeStyle = vf ? '#ffffff' : '#ef4444';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(en.x, drawY + dh * 0.5, 17, 0, Math.PI * 2);
      ctx.stroke();
    }

    const barW = isBoss ? 56 : 26;
    this._drawHpBar(ctx, en.x - barW / 2, drawY - 7, barW, en.hp / en.maxHp, isPhase2 ? '#facc15' : isBoss ? '#ff4d6d' : '#ef4444');
    if (hasShieldHp) {
      const sMax = Math.max(1, en.maxShieldHp || en.maxHp * 0.4);
      ctx.fillStyle = '#38f9d7';
      ctx.fillRect(Math.floor(en.x - barW / 2), Math.floor(drawY - 9), Math.max(2, Math.round(barW * Math.min(1, en.shieldHp / sMax))), 2);
    }

    // 头顶极简元素/战术状态小图标排（灼烧 / 冰缓 / 破甲 / 反射金盾）
    if (isBurning || isSlowed || isShredded || isReflect) {
      const icons = [];
      if (isBurning) icons.push('burn');
      if (isSlowed) icons.push('slow');
      if (isShredded) icons.push('shred');
      if (isReflect) icons.push('reflect');
      const totalW = icons.length * 9 - 1;
      let ix = Math.floor(en.x - totalW / 2);
      const iy = Math.floor(drawY - (isBoss ? 25 : 17));
      for (const ic of icons) {
        ctx.fillStyle = '#090d14';
        ctx.fillRect(ix, iy, 8, 8);
        if (ic === 'burn') {
          ctx.fillStyle = '#ea580c'; ctx.fillRect(ix + 1, iy + 2, 6, 5);
          ctx.fillStyle = '#facc15'; ctx.fillRect(ix + 2, iy + 3, 4, 3);
          ctx.fillStyle = '#ffffff'; ctx.fillRect(ix + 3, iy + 1, 2, 2);
        } else if (ic === 'slow') {
          ctx.fillStyle = '#0ea5e9'; ctx.fillRect(ix + 1, iy + 1, 6, 6);
          ctx.fillStyle = '#e0f2fe'; ctx.fillRect(ix + 3, iy + 1, 2, 6); ctx.fillRect(ix + 1, iy + 3, 6, 2);
        } else if (ic === 'shred') {
          ctx.fillStyle = '#991b1b'; ctx.fillRect(ix + 1, iy + 1, 6, 6);
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(ix + 2, iy + 1, 2, 2); ctx.fillRect(ix + 3, iy + 3, 2, 2); ctx.fillRect(ix + 4, iy + 5, 2, 2);
        } else if (ic === 'reflect') {
          ctx.fillStyle = '#d97706'; ctx.fillRect(ix + 1, iy + 1, 6, 6);
          ctx.fillStyle = '#fef08a'; ctx.fillRect(ix + 2, iy + 2, 4, 4);
          ctx.fillStyle = '#38f9d7'; ctx.fillRect(ix + 3, iy + 3, 2, 2);
        }
        ix += 9;
      }
    }
    if (isBoss) {
      ctx.font = 'bold 11px Microsoft YaHei';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#000';
      ctx.fillText(en.name, Math.floor(en.x) + 1, Math.floor(drawY - 11));
      ctx.fillStyle = isPhase2 ? '#fde047' : '#ffccd5';
      ctx.fillText(en.name, Math.floor(en.x), Math.floor(drawY - 12));
    }

    // v3.2.1 招牌合击「撞星 · 引爆」旋转金色裂星印记 (en.starMarkTimer > 0)！
    const starMarkT = Number(en.starMarkTimer) || 0;
    if (starMarkT > 0 || en.starMarked) {
      const rf = !!this._a11y?.reducedFlash;
      const lowFx = !!this._a11y?.lowFx;
      const urgent = starMarkT > 0 && starMarkT < 0.72;
      const blink = urgent && !rf && (Math.floor(elapsed * 16) % 2 === 0);
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * (urgent ? 14 : 7));
      const sx = Math.floor(en.x);
      const hasIcons = isBurning || isSlowed || isShredded || isReflect;
      const sy = Math.floor(drawY - (isBoss ? (hasIcons ? 40 : 32) : (hasIcons ? 28 : 20)) + Math.sin(elapsed * 5.2 + en.x * 0.04) * 1.5);
      const starR = isBoss ? 9 : 7;

      ctx.save();
      // 敌怪身周鎏金裂星锁定四角标（混战中一眼锁定可引爆目标！）
      const bx0 = Math.floor(en.x - dw * 0.46);
      const by0 = Math.floor(drawY + dh * 0.16);
      const bw0 = Math.max(16, Math.round(dw * 0.92));
      const bh0 = Math.max(16, Math.round(dh * 0.74));
      ctx.fillStyle = blink ? '#ffffff' : 'rgba(250, 204, 21, 0.88)';
      ctx.fillRect(bx0, by0, 4, 1); ctx.fillRect(bx0, by0, 1, 4);
      ctx.fillRect(bx0 + bw0 - 4, by0, 4, 1); ctx.fillRect(bx0 + bw0 - 1, by0, 1, 4);
      ctx.fillRect(bx0, by0 + bh0 - 1, 4, 1); ctx.fillRect(bx0, by0 + bh0 - 4, 1, 4);
      ctx.fillRect(bx0 + bw0 - 4, by0 + bh0 - 1, 4, 1); ctx.fillRect(bx0 + bw0 - 1, by0 + bh0 - 4, 1, 4);

      // 头顶旋转发光金色裂星光环 + 八芒/四芒像素金星！
      ctx.strokeStyle = blink ? '#ffffff' : `rgba(250, 204, 21, ${(0.58 + pulse * 0.36).toFixed(2)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sx, sy, starR + 3 + pulse * 1.5, elapsed * 3.5, elapsed * 3.5 + Math.PI * 1.45);
      ctx.stroke();

      ctx.translate(sx, sy);
      ctx.rotate(elapsed * (urgent ? 5.2 : 2.8));
      // 深墨轮廓底星
      ctx.fillStyle = '#090e16';
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        const rr = k % 2 === 0 ? (starR + 2) : (starR * 0.42 + 1);
        const vx = Math.cos(a) * rr, vy = Math.sin(a) * rr;
        if (k === 0) ctx.moveTo(vx, vy); else ctx.lineTo(vx, vy);
      }
      ctx.closePath();
      ctx.fill();
      // 炽金四芒主体
      ctx.fillStyle = blink ? '#ffffff' : '#facc15';
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        const rr = k % 2 === 0 ? starR : (starR * 0.38);
        const vx = Math.cos(a) * rr, vy = Math.sin(a) * rr;
        if (k === 0) ctx.moveTo(vx, vy); else ctx.lineTo(vx, vy);
      }
      ctx.closePath();
      ctx.fill();
      // 中心炽白星核
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-2, -2, 4, 4);
      // 逆向环绕微星尘
      if (!lowFx) {
        ctx.rotate(-elapsed * 5.6);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(starR + 2, -1, 2, 2);
        ctx.fillRect(-starR - 4, -1, 2, 2);
      }
      ctx.restore();
    }
  }

  // ===== 六大势力地面攻城 Boss 背后光轮/武装底效 =====
  _drawSiegeBossBackFx(ctx, en, theme, topY, elapsed, pulse, isPhase2) {
    const cx = Math.floor(en.x);
    const cy = Math.floor(topY + 28);
    ctx.save();
    if (theme === 'sword') {
      // 玄天剑城：寒霜剑气青环
      ctx.strokeStyle = `rgba(56, 249, 215, ${(0.52 + pulse * 0.35).toFixed(2)})`;
      ctx.lineWidth = isPhase2 ? 3 : 2;
      ctx.beginPath();
      ctx.arc(cx, en.y + 8, 30 + pulse * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = `rgba(186, 230, 253, ${(0.35 + pulse * 0.30).toFixed(2)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 34, 0, Math.PI * 2);
      ctx.stroke();
    } else if (theme === 'mojia') {
      // 墨家天工城：背后缓缓旋转的青铜鎏金大齿轮光轮
      ctx.translate(cx, cy - 2);
      ctx.rotate(elapsed * (isPhase2 ? 1.5 : 0.75));
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 28, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 23, 0, Math.PI * 2);
      ctx.stroke();
      // 8 枚青铜外齿轮齿
      for (let t = 0; t < 8; t++) {
        ctx.save();
        ctx.rotate((t * Math.PI) / 4);
        ctx.fillStyle = '#090e16';
        ctx.fillRect(-4, -36, 8, 9);
        ctx.fillStyle = '#e9c46a';
        ctx.fillRect(-3, -35, 6, 7);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(-2, -35, 4, 2);
        ctx.restore();
      }
    } else if (theme === 'corp') {
      // 赤炎重工堡：炽热熔岩披风烈焰气环
      ctx.fillStyle = `rgba(234, 88, 12, ${(0.18 + pulse * 0.16).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(cx, cy + 4, 33 + pulse * 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(249, 115, 22, ${(0.62 + pulse * 0.35).toFixed(2)})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, en.y + 9, 30 + pulse * 3, 0, Math.PI * 2);
      ctx.stroke();
      // 披风后方翻腾的熔岩烈焰火星
      for (let f = 0; f < 6; f++) {
        const fx = cx - 22 + f * 9 + Math.round(Math.sin(elapsed * 8 + f * 1.7) * 2);
        const fy = cy + 16 - ((Math.floor(elapsed * 26 + f * 7)) % 22);
        ctx.fillStyle = f % 2 === 0 ? '#f97316' : '#facc15';
        ctx.fillRect(fx, fy, 4, 4);
      }
    } else if (theme === 'undead') {
      // 白骨尸煞坛：暗紫幽冥血咒法环
      ctx.fillStyle = `rgba(88, 28, 135, ${(0.20 + pulse * 0.16).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(cx, en.y + 8, 32 + pulse * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(168, 85, 247, ${(0.60 + pulse * 0.35).toFixed(2)})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, en.y + 8, 31 + pulse * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = `rgba(132, 204, 22, ${(0.40 + pulse * 0.30).toFixed(2)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, en.y + 8, 24, 0, Math.PI * 2);
      ctx.stroke();
    } else if (theme === 'tianting') {
      // 赛博南天门：悬浮旋转青金霓虹八卦全息电路环 + 天道棱镜光轮
      ctx.translate(cx, cy - 2);
      ctx.save();
      ctx.rotate(elapsed * 0.9);
      ctx.strokeStyle = `rgba(56, 249, 215, ${(0.58 + pulse * 0.35).toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        const rx = Math.cos(a) * 35;
        const ry = Math.sin(a) * 35;
        if (k === 0) ctx.moveTo(rx, ry);
        else ctx.lineTo(rx, ry);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
      ctx.save();
      ctx.rotate(-elapsed * 1.4);
      ctx.strokeStyle = `rgba(250, 204, 21, ${(0.55 + pulse * 0.35).toFixed(2)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 27, 0, Math.PI * 2);
      ctx.stroke();
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2;
        ctx.fillStyle = '#38f9d7';
        ctx.fillRect(Math.floor(Math.cos(a) * 27) - 2, Math.floor(Math.sin(a) * 27) - 2, 5, 5);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.floor(Math.cos(a) * 27) - 1, Math.floor(Math.sin(a) * 27) - 1, 2, 2);
      }
      ctx.restore();
    } else if (theme === 'merchant') {
      // 青云商镇：金色灵宝华盖光环
      ctx.strokeStyle = `rgba(250, 204, 21, ${(0.55 + pulse * 0.35).toFixed(2)})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, en.y + 8, 30 + pulse * 3, 0, Math.PI * 2);
      ctx.stroke();
      // 头顶悬浮帝王灵宝金华盖圆伞环
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, topY + 2, 24, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(cx - 22, topY - 4, 3, 4);
      ctx.fillRect(cx + 19, topY - 4, 3, 4);
      ctx.fillStyle = '#10b981';
      ctx.fillRect(cx - 2, topY - 24, 4, 4);
    }
    ctx.restore();
  }

  // ===== 六大势力地面攻城 Boss 前景标志性动态武装 =====
  _drawSiegeBossFrontFx(ctx, en, theme, topY, elapsed, isPhase2) {
    const cx = Math.floor(en.x);
    const cy = Math.floor(topY + 26);
    ctx.save();
    if (theme === 'sword') {
      // 3 柄绕身高速旋转的寒霜青光飞剑
      const spd = isPhase2 ? 5.2 : 3.6;
      for (let i = 0; i < 3; i++) {
        const a = elapsed * spd + (i * Math.PI * 2) / 3;
        const sx = cx + Math.cos(a) * 32;
        const sy = cy + Math.sin(a) * 18;
        ctx.save();
        ctx.translate(Math.floor(sx), Math.floor(sy));
        ctx.rotate(a + Math.PI / 2);
        ctx.fillStyle = '#071320';
        ctx.fillRect(-8, -3, 17, 6);
        ctx.fillStyle = '#e9c46a';
        ctx.fillRect(-7, -2, 3, 4);
        ctx.fillStyle = '#38f9d7';
        ctx.fillRect(-4, -2, 12, 4);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-3, -1, 10, 2);
        ctx.restore();
      }
    } else if (theme === 'mojia') {
      // 蓝白雷电火花在肩甲与天线间跃动
      const f = Math.floor(elapsed * 14);
      for (let k = 0; k < 3; k++) {
        const a = (f * 1.7 + k * 2.1);
        const sx = cx + Math.round(Math.cos(a) * 26);
        const sy = cy + Math.round(Math.sin(a) * 18);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(sx - 2, sy - 2, 5, 5);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sx - 1, sy - 1, 2, 2);
      }
    } else if (theme === 'corp') {
      // 双肩暗金重炮口炽焰微闪 + 胸口橘红反应炉脉动核心
      const cPulse = 0.5 + 0.5 * Math.sin(elapsed * 9);
      // 胸口反应炉脉冲光晕
      ctx.fillStyle = `rgba(249, 115, 22, ${(0.35 + cPulse * 0.45).toFixed(2)})`;
      ctx.fillRect(cx - 5, cy + 1, 10, 8);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(cx - 2, cy + 3, 4, 4);
      // 双肩炮口炽光瞄准点
      for (const side of [-1, 1]) {
        const mx = cx + side * 20;
        const my = topY + 10;
        ctx.fillStyle = '#090e16';
        ctx.fillRect(mx - 4, my - 3, 8, 7);
        ctx.fillStyle = '#d97706';
        ctx.fillRect(mx - 3, my - 2, 6, 5);
        ctx.fillStyle = cPulse > 0.45 ? '#fef08a' : '#f97316';
        ctx.fillRect(mx - 2, my - 1, 4, 3);
      }
    } else if (theme === 'undead') {
      // 暗紫骨冠亮锋 + 3 团环绕飘浮的幽绿紫焰骷髅鬼火
      ctx.fillStyle = '#a855f7';
      ctx.fillRect(cx - 6, topY + 2, 12, 2);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(cx - 5, topY - 1, 2, 3);
      ctx.fillRect(cx - 1, topY - 3, 3, 5);
      ctx.fillRect(cx + 4, topY - 1, 2, 3);
      for (let i = 0; i < 3; i++) {
        const a = elapsed * 2.4 + (i * Math.PI * 2) / 3;
        const wx = Math.floor(cx + Math.cos(a) * 30);
        const wy = Math.floor(cy + Math.sin(a) * 16 - 4);
        // 幽绿紫焰外晕
        ctx.fillStyle = 'rgba(168, 85, 247, 0.55)';
        ctx.fillRect(wx - 4, wy - 4, 9, 9);
        // 迷你像素骷髅头
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(wx - 2, wy - 2, 5, 4);
        ctx.fillRect(wx - 1, wy + 2, 3, 1);
        ctx.fillStyle = '#4ade80'; // 幽绿鬼火眼
        ctx.fillRect(wx - 2, wy - 1, 2, 2);
        ctx.fillRect(wx + 1, wy - 1, 2, 2);
      }
    } else if (theme === 'tianting') {
      // 环绕青金霓虹全息符文方块
      for (let i = 0; i < 4; i++) {
        const a = elapsed * 2.8 + (i * Math.PI) / 2;
        const tx = Math.floor(cx + Math.cos(a) * 32);
        const ty = Math.floor(cy + Math.sin(a) * 15);
        ctx.fillStyle = '#090e16';
        ctx.fillRect(tx - 3, ty - 3, 7, 7);
        ctx.fillStyle = i % 2 === 0 ? '#38f9d7' : '#facc15';
        ctx.fillRect(tx - 2, ty - 2, 5, 5);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(tx - 1, ty - 1, 3, 3);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(tx, ty, 1, 1);
      }
    } else if (theme === 'merchant') {
      // 4 枚环绕旋转的翡翠玉币（外金内翠方孔古钱！）
      for (let i = 0; i < 4; i++) {
        const a = elapsed * 2.6 + (i * Math.PI) / 2;
        const ex = Math.floor(cx + Math.cos(a) * 31);
        const ey = Math.floor(cy + Math.sin(a) * 16);
        ctx.fillStyle = '#090e16';
        ctx.fillRect(ex - 4, ey - 4, 9, 9);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(ex - 3, ey - 3, 7, 7);
        ctx.fillStyle = '#10b981';
        ctx.fillRect(ex - 2, ey - 2, 5, 5);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(ex - 1, ey - 1, 2, 2);
      }
    }
    ctx.restore();
  }

  // ===== 弹道、剑气、闪电、冲击波、粒子与飘字 =====
  _renderProjectilesAndEffects(ctx, game, elapsed) {
    for (const pr of (game.projectiles || [])) {
      if (pr.scripture && drawScrollShot(ctx,this.sprites,pr,game)) continue;
      if (pr.turretBolt && drawBolt(ctx,this.sprites,pr)) continue;
      if (drawFieldShot(ctx, this.sprites, pr, elapsed)) continue;
      ctx.fillStyle = pr.color || '#facc15';
      if (pr.kind === 'sword') {
        ctx.save();
        ctx.translate(pr.x, pr.y);
        ctx.rotate(Math.atan2(pr.vy, pr.vx));
        if (pr.isRealmCrescent) {
          // 1境炼气：宽幅弯月青锋剑气波
          ctx.strokeStyle = 'rgba(56, 249, 215, 0.36)';
          ctx.lineWidth = 10;
          ctx.beginPath(); ctx.arc(-10, 0, 22, -1.05, 1.05); ctx.stroke();
          ctx.strokeStyle = '#38f9d7';
          ctx.lineWidth = 4.5;
          ctx.beginPath(); ctx.arc(-8, 0, 22, -0.95, 0.95); ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(-6, 0, 22, -0.78, 0.78); ctx.stroke();
        } else if (pr.isRealmTwinBlade) {
          // 2境筑基：高速旋转玉金双翼灵刃
          ctx.rotate(elapsed * 18);
          ctx.fillStyle = 'rgba(253, 224, 71, 0.35)';
          ctx.fillRect(-10, -10, 20, 20);
          ctx.fillStyle = '#fde047';
          ctx.fillRect(-11, -2, 22, 4); ctx.fillRect(-2, -11, 4, 22);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(-5, -1, 10, 2); ctx.fillRect(-1, -5, 2, 10);
        } else if (pr.isRealmHomingSword) {
          // 5境化神：紫金尾迹归宗飞剑
          ctx.fillStyle = 'rgba(192, 132, 252, 0.32)';
          ctx.fillRect(-24, -4, 24, 8);
          ctx.fillStyle = '#c084fc';
          ctx.fillRect(-12, -3, 24, 6);
          ctx.fillStyle = '#fde047';
          ctx.fillRect(-14, -5, 4, 10);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(-6, -1, 18, 2);
        } else {
          ctx.fillStyle = 'rgba(56, 249, 215, 0.32)';
          ctx.fillRect(-14, -4, 24, 8);
          ctx.fillStyle = pr.color || '#38f9d7';
          ctx.fillRect(-10, -2, 22, 4);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(-6, -1, 14, 2);
        }
        ctx.restore();
      } else if (pr.kind === 'fireball' || pr.kind === 'shell') {
        ctx.save();
        ctx.translate(pr.x, pr.y);
        ctx.rotate(Math.atan2(pr.vy, pr.vx));
        ctx.fillStyle = 'rgba(249, 115, 22, 0.40)';
        ctx.fillRect(-14, -5, 18, 10);
        ctx.fillStyle = pr.color || '#f97316';
        ctx.fillRect(-5, -5, 10, 10);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(-3, -3, 6, 6);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-1, -1, 3, 3);
        ctx.restore();
      } else if (pr.kind === 'orb') {
        ctx.fillStyle = 'rgba(255, 77, 109, 0.35)';
        ctx.fillRect(Math.floor(pr.x - 6), Math.floor(pr.y - 6), 12, 12);
        ctx.fillStyle = pr.color || '#ff4d6d';
        ctx.fillRect(Math.floor(pr.x - 4), Math.floor(pr.y - 4), 8, 8);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.floor(pr.x - 2), Math.floor(pr.y - 2), 3, 3);
      } else if (pr.kind === 'tranq') {
        ctx.save();
        ctx.translate(pr.x, pr.y);
        ctx.rotate(Math.atan2(pr.vy, pr.vx));
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-6, -2, 12, 4);
        ctx.fillStyle = '#c084fc';
        ctx.fillRect(-5, -1, 10, 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(2, -1, 3, 2);
        ctx.restore();
      } else if (pr.source === 'vehicle_gunner' || pr.source === 'vehicle_turret') {
        // v3.2 双人战车 360° 副驾炮塔高速青金曳光火线！
        ctx.save();
        ctx.translate(pr.x, pr.y);
        ctx.rotate(Math.atan2(pr.vy, pr.vx));
        const isGunner = pr.source === 'vehicle_gunner';
        ctx.fillStyle = isGunner ? 'rgba(56, 249, 215, 0.36)' : 'rgba(250, 204, 21, 0.34)';
        ctx.fillRect(-22, -3, 26, 6);
        ctx.fillStyle = pr.color || (isGunner ? '#38f9d7' : '#fde047');
        ctx.fillRect(-16, -2, 22, 4);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(-6, -1, 11, 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(1, -1, 5, 2);
        ctx.restore();
      } else {
        // 枪弹带拖尾光痕
        ctx.save();
        ctx.translate(pr.x, pr.y);
        ctx.rotate(Math.atan2(pr.vy, pr.vx));
        ctx.fillStyle = 'rgba(250, 204, 21, 0.35)';
        ctx.fillRect(-10, -2, 12, 4);
        ctx.fillStyle = pr.color || '#facc15';
        ctx.fillRect(-3, -2, 7, 4);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, -1, 3, 2);
        ctx.restore();
      }
    }

    for (const ef of (game.effects || [])) {
      if (ef.type === 'realm_crescent') {
        const p = 1 - Math.max(0, Math.min(1, ef.life / (ef.maxLife || 0.24)));
        ctx.save();
        ctx.translate(ef.x, ef.y);
        ctx.rotate(ef.angle || 0);
        ctx.globalAlpha = Math.max(0, 1 - p);
        ctx.strokeStyle = '#38f9d7';
        ctx.lineWidth = 6 * (1 - p * 0.5);
        ctx.beginPath(); ctx.arc(p * 26, 0, (ef.radius || 34) * (0.85 + p * 0.4), -1.1, 1.1); ctx.stroke();
        ctx.restore();
      } else if (ef.type === 'realm_sky_bolt') {
        // 3境金丹：分叉青金九霄落雷
        const a = Math.max(0, Math.min(1, ef.life / (ef.maxLife || 0.34)));
        ctx.save();
        ctx.globalAlpha = a;
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(ef.x - 10, ef.y - 220);
        ctx.lineTo(ef.x + 12, ef.y - 140);
        ctx.lineTo(ef.x - 14, ef.y - 70);
        ctx.lineTo(ef.x, ef.y);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(ef.x + 12, ef.y - 140); ctx.lineTo(ef.x + 36, ef.y - 95);
        ctx.moveTo(ef.x - 14, ef.y - 70); ctx.lineTo(ef.x - 38, ef.y - 35);
        ctx.strokeStyle = '#67e8f9'; ctx.lineWidth = 2; ctx.stroke();
        ctx.restore();
      } else if (ef.type === 'realm_earth_shatter') {
        // 4境元婴：赤金裂地碎岩扇形波 + 地面裂纹
        const p = 1 - Math.max(0, Math.min(1, ef.life / (ef.maxLife || 0.42)));
        const a = Math.max(0, 1 - p * 0.85);
        ctx.save();
        ctx.translate(ef.x, ef.y);
        ctx.rotate(ef.angle || 0);
        ctx.globalAlpha = a;
        const r = (ef.range || 150) * (0.45 + p * 0.65);
        ctx.strokeStyle = '#fb923c';
        ctx.lineWidth = 10 * (1 - p * 0.4);
        ctx.beginPath(); ctx.arc(0, 0, r, -0.58, 0.58); ctx.stroke();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 3;
        for (const ray of [-0.36, -0.14, 0.14, 0.36]) {
          ctx.beginPath();
          ctx.moveTo(16, 0);
          ctx.lineTo(Math.cos(ray) * r * 0.6, Math.sin(ray) * r * 0.6 + 5);
          ctx.lineTo(Math.cos(ray) * r, Math.sin(ray) * r);
          ctx.stroke();
        }
        ctx.restore();
      } else if (ef.type === 'realm_chain_arc' && Array.isArray(ef.points) && ef.points.length > 1) {
        // 6境渡劫：紫霄多目标折线雷链
        const a = Math.max(0, Math.min(1, ef.life / (ef.maxLife || 0.3)));
        ctx.save();
        ctx.globalAlpha = a;
        ctx.strokeStyle = '#a855f7';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(ef.points[0].x, ef.points[0].y);
        for (let i = 1; i < ef.points.length; i++) {
          const p0 = ef.points[i - 1], p1 = ef.points[i];
          const mx = (p0.x + p1.x) * 0.5 + ((i % 2 === 0 ? 1 : -1) * 14);
          const my = (p0.y + p1.y) * 0.5 - 10;
          ctx.lineTo(mx, my);
          ctx.lineTo(p1.x, p1.y);
        }
        ctx.stroke();
        ctx.strokeStyle = '#f5d0fe';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      } else if (ef.type === 'realm_singularity') {
        // 7境赛博飞升：暗核引力奇点 + 空间几何斩网格
        const p = 1 - Math.max(0, Math.min(1, ef.life / (ef.maxLife || 0.5)));
        const a = Math.max(0, 1 - p * 0.85);
        const r = (ef.radius || 130) * (0.35 + p * 0.7);
        ctx.save();
        ctx.translate(ef.x, ef.y);
        ctx.globalAlpha = a;
        ctx.fillStyle = 'rgba(10, 6, 26, 0.72)';
        ctx.beginPath(); ctx.arc(0, 0, Math.max(8, 28 * (1 - p * 0.4)), 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2); ctx.stroke();
        for (let k = 0; k < 4; k++) {
          const ang = p * 2 + (k * Math.PI) / 4;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang) * -r, Math.sin(ang) * -r);
          ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
          ctx.stroke();
        }
        ctx.restore();
      } else if (ef.type === 'oath_slash' || ef.type === 'dual_slash' || ef.type === 'resonance_slash') {
        // v2.7 誓约【同心合剑】双色金红桃花纵横大斩！
        const maxLife = ef.maxLife || 0.36;
        const p = 1 - Math.max(0, Math.min(1, ef.life / maxLife));
        const a = Math.max(0, 1 - p * 0.9);
        const rad = (ef.range || 86) * (0.64 + p * 0.42);
        const ang = ef.angle || 0;
        ctx.save();
        ctx.translate(ef.x, ef.y);
        // 绯粉桃花剑气外弧
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 12 * (1 - p * 0.38);
        ctx.globalAlpha = a * 0.62;
        ctx.beginPath();
        ctx.arc(0, 0, rad * 1.06, ang - 1.65, ang + 1.65);
        ctx.stroke();
        // 鎏金同心主剑弧
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 7 * (1 - p * 0.32);
        ctx.globalAlpha = a * 0.94;
        ctx.beginPath();
        ctx.arc(0, 0, rad * 0.94, ang - 1.55, ang + 1.55);
        ctx.stroke();
        // 青银月华内波
        ctx.strokeStyle = '#67e8f9';
        ctx.lineWidth = 3;
        ctx.globalAlpha = a * 0.82;
        ctx.beginPath();
        ctx.arc(0, 0, rad * 0.78, ang - 1.35, ang + 1.35);
        ctx.stroke();
        // 炽白双锋刃线
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.globalAlpha = a;
        ctx.beginPath();
        ctx.arc(0, 0, rad * 1.02, ang - 1.38, ang + 1.38);
        ctx.stroke();
        // 飞散像素桃花瓣与金火星
        for (let k = -5; k <= 5; k++) {
          const sa = ang + k * 0.31;
          const sr = rad * (0.88 + p * 0.28 + (Math.abs(k) % 2) * 0.08);
          const sx = Math.floor(Math.cos(sa) * sr);
          const sy = Math.floor(Math.sin(sa) * sr);
          ctx.fillStyle = k % 2 === 0 ? '#fda4af' : '#fef08a';
          ctx.fillRect(sx - 2, sy - 2, 4, 3);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(sx - 1, sy - 1, 2, 1);
        }
        ctx.restore();
      } else if (ef.type === 'combo_slash') {
        // 三段连斩终结技：180° 鎏金青冥新月斩波 + 渐细残影拖尾 + 炽白剑刃 + 爆裂星火！
        const maxLife = ef.maxLife || 0.28;
        const p = 1 - Math.max(0, Math.min(1, ef.life / maxLife));
        const a = Math.max(0, 1 - p * 0.92);
        const rad = (ef.range || 68) * (0.66 + p * 0.38);
        const ang = ef.angle || 0;
        const hasOath = !!(ef.oath || game._oathResonanceReady);
        ctx.save();
        ctx.translate(ef.x, ef.y);
        // 外层炽金（或同心绯金）宽幅新月剑气 (180°)
        ctx.strokeStyle = hasOath ? '#fb7185' : (ef.color || '#f59e0b');
        ctx.lineWidth = 13 * (1 - p * 0.38);
        ctx.globalAlpha = a * 0.56;
        ctx.beginPath();
        ctx.arc(0, 0, rad, ang - 1.60, ang + 1.60);
        ctx.stroke();
        // 中层炫金剑芒（略带挥扫前冲偏角，营造强烈切风重量感！）
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 7 * (1 - p * 0.32);
        ctx.globalAlpha = a * 0.94;
        ctx.beginPath();
        ctx.arc(0, 0, rad * 1.03, ang - 1.48 + p * 0.22, ang + 1.54);
        ctx.stroke();
        // 内层青冥玉气冲击波弧
        ctx.strokeStyle = '#38f9d7';
        ctx.lineWidth = 3;
        ctx.globalAlpha = a * 0.88;
        ctx.beginPath();
        ctx.arc(0, 0, rad * 0.82, ang - 1.40, ang + 1.40);
        ctx.stroke();
        // 炽白锋刃高光
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.8;
        ctx.globalAlpha = a;
        ctx.beginPath();
        ctx.arc(0, 0, rad * 1.05, ang - 1.24 + p * 0.3, ang + 1.38);
        ctx.stroke();
        // 9颗沿 180° 飞溅的鎏金青冥剑罡火星
        for (let k = -4; k <= 4; k++) {
          const sa = ang + k * 0.36;
          const sr = rad * (0.94 + p * 0.26);
          ctx.fillStyle = k % 3 === 0 ? '#38f9d7' : (k % 2 === 0 ? '#ffffff' : '#facc15');
          ctx.fillRect(Math.floor(Math.cos(sa) * sr) - 2, Math.floor(Math.sin(sa) * sr) - 2, 4, 4);
        }
        ctx.restore();
      } else if (ef.type === 'slash') {
        // 强化普通挥剑：青冥/鎏金多层次渐变剑气拖尾 + 重心前推弧线 + 刀尖飞火！
        const maxLife = ef.maxLife || 0.18;
        const p = 1 - Math.max(0, Math.min(1, ef.life / maxLife));
        const a = Math.max(0, 1 - p * 0.92);
        const rad = (ef.range || 52) * (0.64 + p * 0.30);
        const ang = ef.angle || 0;
        const dir = ef.swingDir || ((Math.floor((ef.x || 0) + (ef.y || 0)) % 2 === 0) ? 1 : -1);
        const mainCol = ef.color || '#38f9d7';
        const goldAccent = mainCol === '#f97316' ? '#fde047' : '#e9c46a';
        ctx.save();
        ctx.translate(ef.x, ef.y);
        // 1) 外层青冥/火灵宽阔残影羽弧
        ctx.strokeStyle = mainCol;
        ctx.lineWidth = 9 * (1 - p * 0.35);
        ctx.globalAlpha = a * 0.44;
        ctx.beginPath();
        ctx.arc(0, 0, rad * 0.96, ang - 1.12, ang + 1.12);
        ctx.stroke();
        // 2) 中层鎏金重心拖尾（随挥扫方向收束至剑锋）
        const leadStart = dir > 0 ? (ang - 0.92 + p * 0.42) : (ang - 1.04);
        const leadEnd   = dir > 0 ? (ang + 1.04) : (ang + 0.92 - p * 0.42);
        ctx.strokeStyle = goldAccent;
        ctx.lineWidth = 4.5 * (1 - p * 0.25);
        ctx.globalAlpha = a * 0.84;
        ctx.beginPath();
        ctx.arc(0, 0, rad * 1.01, leadStart, leadEnd);
        ctx.stroke();
        // 3) 炽白亮刃前沿
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.4;
        ctx.globalAlpha = a;
        ctx.beginPath();
        ctx.arc(0, 0, rad * 1.04, dir > 0 ? (ang - 0.55 + p * 0.38) : (ang - 0.92), dir > 0 ? (ang + 0.92) : (ang + 0.55 - p * 0.38));
        ctx.stroke();
        // 4) 斩击火星像素点（沿弧线甩尾）
        const srBase = rad * (0.94 + p * 0.22);
        for (let k = -2; k <= 2; k++) {
          const sa = ang + k * 0.42;
          ctx.fillStyle = k === 0 ? '#ffffff' : (k % 2 === 0 ? goldAccent : mainCol);
          ctx.fillRect(Math.floor(Math.cos(sa) * srBase) - 2, Math.floor(Math.sin(sa) * srBase) - 2, k === 0 ? 4 : 3, k === 0 ? 4 : 3);
        }
        ctx.restore();
      } else if (ef.type === 'lightning' || ef.type === 'chain_lightning') {
        const isChain = !!(ef.isBlessing || ef.type === 'chain_lightning');
        const maxLife = ef.maxLife || 0.28;
        const alpha = Math.max(0.18, Math.min(1, (ef.life ?? maxLife) / maxLife));
        const segs = Array.isArray(ef.points) && ef.points.length >= 2
          ? ef.points
          : [{ x: ef.x1, y: ef.y1 }, { x: ef.x2, y: ef.y2 }];
        ctx.save();
        for (let si = 0; si < segs.length - 1; si++) {
          const pA = segs[si], pB = segs[si + 1];
          if (!pA || !pB || !Number.isFinite(pA.x) || !Number.isFinite(pB.x)) continue;
          const dx = pB.x - pA.x, dy = pB.y - pA.y;
          const dist = Math.hypot(dx, dy) || 1;
          const nx = -dy / dist, ny = dx / dist;
          const hops = isChain ? 5 : 3;
          const jitter = isChain ? Math.min(18, Math.max(7, dist * 0.14)) : 10;
          const pts = [{ x: pA.x, y: pA.y }];
          for (let h = 1; h < hops; h++) {
            const t = h / hops;
            const wave = Math.sin(elapsed * 58 + pA.x * 0.17 + h * 2.3 + si * 1.9);
            const off = wave * jitter * (h % 2 === 0 ? -1 : 1);
            pts.push({
              x: Math.floor(pA.x + dx * t + nx * off),
              y: Math.floor(pA.y + dy * t + ny * off),
            });
          }
          pts.push({ x: pB.x, y: pB.y });
          // 外层电弧光晕
          ctx.strokeStyle = ef.color || (isChain ? '#38bdf8' : '#38bdf8');
          ctx.lineWidth = isChain ? 6.5 : 5;
          ctx.globalAlpha = alpha * (isChain ? 0.52 : 0.45);
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let h = 1; h < pts.length; h++) ctx.lineTo(pts[h].x, pts[h].y);
          ctx.stroke();
          // 肉鸽连锁闪电附加青玉分叉电弧 + 节点电爆像素火星！
          if (isChain && !this._a11y?.lowFx) {
            ctx.strokeStyle = '#38f9d7';
            ctx.lineWidth = 3;
            ctx.globalAlpha = alpha * 0.85;
            ctx.stroke();
            const mid = pts[Math.floor(pts.length / 2)];
            ctx.strokeStyle = '#bae6fd';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(mid.x, mid.y);
            ctx.lineTo(mid.x + nx * 13, mid.y + ny * 13);
            ctx.stroke();
          }
          // 炽白电芯
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = isChain ? 2.2 : 2;
          ctx.globalAlpha = alpha;
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let h = 1; h < pts.length; h++) ctx.lineTo(pts[h].x, pts[h].y);
          ctx.stroke();
          // 端点电花十字星芒
          if (isChain) {
            for (const ep of [pA, pB]) {
              const ex = Math.floor(ep.x), ey = Math.floor(ep.y);
              ctx.fillStyle = '#38f9d7';
              ctx.fillRect(ex - 5, ey - 1, 10, 2);
              ctx.fillRect(ex - 1, ey - 5, 2, 10);
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(ex - 2, ey - 2, 4, 4);
            }
          }
        }
        ctx.restore();
      } else if (ef.type === 'star_detonate' || ef.type === 'star_resonance') {
        // v3.2.1 招牌合击「撞星 · 引爆」& 五连星爆共鸣璀璨金爆冲击波！
        const isMega = ef.type === 'star_resonance' || !!ef.isResonance || (ef.chainCount || 0) >= 5;
        const maxLife = ef.maxLife || (isMega ? 0.65 : 0.45);
        const p = 1 - Math.max(0, Math.min(1, ef.life / maxLife));
        const a = Math.max(0, 1 - p * 0.90);
        const rad = (ef.radius || (isMega ? 210 : 115)) * (0.18 + 0.82 * p);
        const rf = !!this._a11y?.reducedFlash;
        const lowFx = !!this._a11y?.lowFx;
        ctx.save();
        if (Number.isFinite(ef.x) && Number.isFinite(ef.y) && rad > 2) {
          // 璀璨金白内爆光晕
          ctx.fillStyle = isMega
            ? `rgba(250, 204, 21, ${(a * (rf ? 0.14 : 0.28)).toFixed(3)})`
            : `rgba(254, 240, 138, ${(a * (rf ? 0.12 : 0.24)).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(ef.x, ef.y, rad * 0.90, 0, Math.PI * 2);
          ctx.fill();

          // 外层琥珀炽金主爆波环
          ctx.strokeStyle = ef.color || '#f59e0b';
          ctx.lineWidth = Math.max(2, (isMega ? 11 : 7.5) * (1 - p * 0.58));
          ctx.globalAlpha = a * 0.92;
          ctx.beginPath();
          ctx.arc(ef.x, ef.y, rad, 0, Math.PI * 2);
          ctx.stroke();

          // 中层耀金星轨环 + 五连星爆青玉共鸣外环
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = Math.max(1.5, (isMega ? 5 : 3.5) * (1 - p * 0.5));
          ctx.globalAlpha = a;
          ctx.beginPath();
          ctx.arc(ef.x, ef.y, rad * 0.78, 0, Math.PI * 2);
          ctx.stroke();

          if (isMega) {
            ctx.strokeStyle = '#38f9d7';
            ctx.lineWidth = Math.max(1.5, 4 * (1 - p * 0.5));
            ctx.globalAlpha = a * 0.88;
            ctx.beginPath();
            ctx.arc(ef.x, ef.y, rad * 1.12, 0, Math.PI * 2);
            ctx.stroke();
          }

          // 中心旋转八芒鎏金爆星芒！
          ctx.save();
          ctx.translate(Math.floor(ef.x), Math.floor(ef.y));
          ctx.rotate(p * 1.1);
          const starOuter = rad * (isMega ? 0.72 : 0.62);
          const starInner = rad * 0.16;
          ctx.fillStyle = '#facc15';
          ctx.globalAlpha = a * 0.85;
          ctx.beginPath();
          for (let k = 0; k < 16; k++) {
            const ang = (k * Math.PI) / 8;
            const rr = k % 2 === 0 ? starOuter : starInner;
            const vx = Math.cos(ang) * rr, vy = Math.sin(ang) * rr;
            if (k === 0) ctx.moveTo(vx, vy); else ctx.lineTo(vx, vy);
          }
          ctx.closePath();
          ctx.fill();
          // 炽白十字耀斑星芯
          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = a;
          const beam = Math.max(6, Math.round(starOuter * 0.78));
          ctx.fillRect(-beam, -2, beam * 2, 4);
          ctx.fillRect(-2, -beam, 4, beam * 2);
          ctx.restore();

          // 放射飞溅金白星碎像素
          if (!lowFx) {
            const cnt = isMega ? 16 : 10;
            for (let k = 0; k < cnt; k++) {
              const sa = (k * Math.PI * 2) / cnt + p * 0.55;
              const sr = rad * (0.82 + (k % 3) * 0.14);
              const sx = Math.floor(ef.x + Math.cos(sa) * sr);
              const sy = Math.floor(ef.y + Math.sin(sa) * sr);
              ctx.fillStyle = k % 3 === 0 ? '#ffffff' : (isMega && k % 4 === 1 ? '#38f9d7' : '#fde047');
              ctx.fillRect(sx - 2, sy - 2, k % 2 === 0 ? 4 : 3, k % 2 === 0 ? 4 : 3);
            }
          }
        }
        ctx.restore();
      } else if (ef.type === 'crit_nova' || ef.type === 'dash_mine_blast') {
        // v3.2 肉鸽赐福【暴击爆燃】&【闪避留雷引爆】炽焰冲击环 + 飞溅火星！
        const maxLife = ef.maxLife || 0.44;
        const p = 1 - Math.max(0, Math.min(1, ef.life / maxLife));
        const a = Math.max(0, 1 - p * 0.92);
        const rad = (ef.radius || 118) * (0.20 + 0.80 * p);
        const rf = !!this._a11y?.reducedFlash;
        ctx.save();
        if (Number.isFinite(ef.x) && Number.isFinite(ef.y) && rad > 2) {
          // 内层炽焰光晕
          ctx.fillStyle = ef.type === 'dash_mine_blast'
            ? `rgba(251, 146, 60, ${(a * (rf ? 0.14 : 0.26)).toFixed(3)})`
            : `rgba(239, 68, 68, ${(a * (rf ? 0.14 : 0.24)).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(ef.x, ef.y, rad * 0.88, 0, Math.PI * 2);
          ctx.fill();
          // 猩红外环
          ctx.strokeStyle = '#ef4444';
          ctx.lineWidth = Math.max(2, 9 * (1 - p * 0.65));
          ctx.globalAlpha = a * 0.82;
          ctx.beginPath();
          ctx.arc(ef.x, ef.y, rad, 0, Math.PI * 2);
          ctx.stroke();
          // 炽橙中环 + 亮金内环
          ctx.strokeStyle = ef.color || '#f97316';
          ctx.lineWidth = Math.max(1.5, 5 * (1 - p * 0.55));
          ctx.globalAlpha = a * 0.95;
          ctx.beginPath();
          ctx.arc(ef.x, ef.y, rad * 0.86, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 2;
          ctx.globalAlpha = a;
          ctx.beginPath();
          ctx.arc(ef.x, ef.y, rad * 0.72, 0, Math.PI * 2);
          ctx.stroke();
          // 12 枚放射飞溅像素炽焰火花
          if (!this._a11y?.lowFx) {
            for (let k = 0; k < 12; k++) {
              const sa = (k * Math.PI * 2) / 12 + p * 0.45;
              const sr = rad * (0.78 + (k % 3) * 0.12);
              const sx = Math.floor(ef.x + Math.cos(sa) * sr);
              const sy = Math.floor(ef.y + Math.sin(sa) * sr);
              ctx.fillStyle = k % 3 === 0 ? '#ffffff' : (k % 2 === 0 ? '#fde047' : '#f97316');
              ctx.fillRect(sx - 2, sy - 2, 4, 4);
            }
          }
        }
        ctx.restore();
      } else if (ef.type === 'frost_nova' || ef.type === 'frost_ring') {
        // v3.2 肉鸽赐福【冰霜新星】六角玄冰晶体冻结环 + 漫射霜晶射线！
        const maxLife = ef.maxLife || 0.46;
        const p = 1 - Math.max(0, Math.min(1, ef.life / maxLife));
        const a = Math.max(0, 1 - p * 0.90);
        const rad = (ef.radius || 138) * (0.18 + 0.82 * p);
        const rf = !!this._a11y?.reducedFlash;
        ctx.save();
        if (Number.isFinite(ef.x) && Number.isFinite(ef.y) && rad > 2) {
          ctx.fillStyle = `rgba(125, 211, 252, ${(a * (rf ? 0.12 : 0.22)).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(ef.x, ef.y, rad * 0.92, 0, Math.PI * 2);
          ctx.fill();
          // 外圈冰蓝震波环
          ctx.strokeStyle = ef.color || '#38bdf8';
          ctx.lineWidth = Math.max(2, 7 * (1 - p * 0.6));
          ctx.globalAlpha = a * 0.90;
          ctx.beginPath();
          ctx.arc(ef.x, ef.y, rad, 0, Math.PI * 2);
          ctx.stroke();
          // 旋转六角玄冰阵纹 + 6 条霜晶冰棱射线
          const rot = p * 0.7;
          ctx.strokeStyle = '#e0f2fe';
          ctx.lineWidth = 2;
          ctx.globalAlpha = a * 0.95;
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const ang = rot + (k * Math.PI) / 3;
            const vx = ef.x + Math.cos(ang) * rad * 0.92;
            const vy = ef.y + Math.sin(ang) * rad * 0.92;
            if (k === 0) ctx.moveTo(vx, vy); else ctx.lineTo(vx, vy);
          }
          ctx.closePath();
          ctx.stroke();
          if (!this._a11y?.lowFx) {
            ctx.strokeStyle = '#bae6fd';
            ctx.lineWidth = 1.5;
            for (let k = 0; k < 6; k++) {
              const ang = rot + (k * Math.PI) / 3;
              ctx.beginPath();
              ctx.moveTo(ef.x + Math.cos(ang) * rad * 0.28, ef.y + Math.sin(ang) * rad * 0.28);
              ctx.lineTo(ef.x + Math.cos(ang) * rad * 1.04, ef.y + Math.sin(ang) * rad * 1.04);
              ctx.stroke();
              const gx = Math.floor(ef.x + Math.cos(ang) * rad);
              const gy = Math.floor(ef.y + Math.sin(ang) * rad);
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(gx - 2, gy - 2, 4, 4);
            }
          }
        }
        ctx.restore();
      } else if (ef.type === 'downed_sos') {
        // v3.2 联机濒死求救红金扩散环
        const maxLife = ef.maxLife || 0.85;
        const p = 1 - Math.max(0, Math.min(1, ef.life / maxLife));
        const a = Math.max(0, 1 - p);
        const rad = (ef.radius || 76) * (0.25 + 0.75 * p);
        ctx.save();
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 4 * (1 - p * 0.5);
        ctx.globalAlpha = a * 0.9;
        ctx.beginPath(); ctx.arc(ef.x, ef.y, rad, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2;
        ctx.globalAlpha = a;
        ctx.beginPath(); ctx.arc(ef.x, ef.y, rad * 0.72, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      } else if (ef.type === 'revive_burst') {
        // v3.2 联机拉起复活翡翠圣光柱 + 环状生机波纹！
        const maxLife = ef.maxLife || 0.55;
        const p = 1 - Math.max(0, Math.min(1, ef.life / maxLife));
        const a = Math.max(0, 1 - p * 0.88);
        const rad = (ef.radius || 96) * (0.25 + 0.75 * p);
        ctx.save();
        ctx.globalAlpha = a * 0.36;
        ctx.fillStyle = '#4ade80';
        const colW = Math.max(6, Math.round(28 * (1 - p * 0.6)));
        ctx.fillRect(Math.floor(ef.x - colW / 2), Math.floor(ef.y - 110), colW, 118);
        ctx.globalAlpha = a * 0.92;
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 4 * (1 - p * 0.5);
        ctx.beginPath(); ctx.arc(ef.x, ef.y, rad, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(ef.x, ef.y, rad * 0.68, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      } else if (ef.type === 'ring' || ef.type === 'shockwave' || ef.type === 'wave') {
        const maxLife = ef.maxLife || 0.45;
        const p = 1 - Math.max(0, Math.min(1, ef.life / maxLife));
        const r = (ef.radius || ef.range || 120) * (0.25 + 0.75 * p);
        ctx.save();
        ctx.strokeStyle = ef.color || '#38f9d7';
        ctx.lineWidth = Math.max(1.5, 5 * (1 - p));
        ctx.globalAlpha = Math.max(0, 1 - p);
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (ef.type === 'beam') {
        ctx.save();
        const a = Math.max(0, Math.min(1, ef.life / (ef.maxLife || 0.25)));
        ctx.globalAlpha = a;
        ctx.strokeStyle = ef.color || '#38f9d7';
        ctx.lineWidth = ef.width || 8;
        ctx.beginPath();
        ctx.moveTo(ef.x1, ef.y1);
        ctx.lineTo(ef.x2, ef.y2);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(2, (ef.width || 8) * 0.4);
        ctx.stroke();
        ctx.restore();
      } else if (ef.type === 'orbital_beam') {
        // 天基轨道离子炮：贯通天穹的巨型青白等离子天柱 + 地面冲击光环！
        const maxLife = ef.maxLife || 0.75;
        const p = 1 - Math.max(0, Math.min(1, ef.life / maxLife));
        const a = Math.max(0, 1 - p * 0.85);
        const radius = ef.radius || 110;
        const beamW = Math.max(4, Math.round(44 * (1 - p * 0.55)));
        ctx.save();
        ctx.globalAlpha = a * 0.42;
        ctx.fillStyle = '#0284c7';
        ctx.fillRect(Math.floor(ef.x - beamW), Math.floor(ef.y - 460), beamW * 2, 468);
        ctx.globalAlpha = a * 0.8;
        ctx.fillStyle = ef.color || '#38f9d7';
        ctx.fillRect(Math.floor(ef.x - beamW * 0.55), Math.floor(ef.y - 460), Math.floor(beamW * 1.1), 464);
        ctx.globalAlpha = a;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.floor(ef.x - beamW * 0.25), Math.floor(ef.y - 460), Math.max(4, Math.floor(beamW * 0.5)), 462);
        // 落点巨型离子冲击波
        ctx.strokeStyle = '#38f9d7';
        ctx.lineWidth = Math.max(2, 6 * (1 - p));
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, radius * (0.2 + 0.8 * p), 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, radius * (0.1 + 0.55 * p), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (ef.type === 'meteor') {
        // 天外陨星大阵：炽烈坠落彗星尾迹 + 爆裂火环！
        const maxLife = ef.maxLife || 0.7;
        const p = 1 - Math.max(0, Math.min(1, ef.life / maxLife));
        const rad = ef.radius || 96;
        ctx.save();
        if (p < 0.45) {
          const t = p / 0.45;
          const mx = ef.x + (1 - t) * 140;
          const my = ef.y - (1 - t) * 260;
          ctx.strokeStyle = 'rgba(249, 115, 22, 0.75)';
          ctx.lineWidth = 14;
          ctx.beginPath();
          ctx.moveTo(mx + 42, my - 78);
          ctx.lineTo(mx, my);
          ctx.stroke();
          ctx.fillStyle = '#ea580c';
          ctx.fillRect(Math.floor(mx - 12), Math.floor(my - 12), 24, 24);
          ctx.fillStyle = '#fde047';
          ctx.fillRect(Math.floor(mx - 7), Math.floor(my - 7), 14, 14);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(Math.floor(mx - 3), Math.floor(my - 3), 6, 6);
        } else {
          const ep = (p - 0.45) / 0.55;
          ctx.globalAlpha = Math.max(0, 1 - ep);
          ctx.fillStyle = 'rgba(234, 88, 12, 0.35)';
          ctx.beginPath();
          ctx.arc(ef.x, ef.y, rad * (0.3 + 0.7 * ep), 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = Math.max(2, 6 * (1 - ep));
          ctx.beginPath();
          ctx.arc(ef.x, ef.y, rad * (0.25 + 0.75 * ep), 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      } else if (ef.type === 'heal_ring') {
        // 回春太极阵：翠绿治愈八卦光环 + 飘浮像素十字灵光
        const maxLife = ef.maxLife || 0.9;
        const p = 1 - Math.max(0, Math.min(1, ef.life / maxLife));
        const rad = (ef.radius || 140) * (0.25 + 0.75 * p);
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - p);
        ctx.strokeStyle = ef.color || '#4ade80';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, rad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, rad * 0.65, 0, Math.PI * 2);
        ctx.stroke();
        for (let k = 0; k < 6; k++) {
          const a = elapsed * 2 + (k * Math.PI) / 3;
          const hx = Math.floor(ef.x + Math.cos(a) * rad * 0.8);
          const hy = Math.floor(ef.y + Math.sin(a) * rad * 0.8 - p * 14);
          ctx.fillStyle = '#86efac';
          ctx.fillRect(hx - 1, hy - 3, 2, 6);
          ctx.fillRect(hx - 3, hy - 1, 6, 2);
        }
        ctx.restore();
      } else if (ef.type === 'seed_arc') {
        // 播种抛物线金籽落土动画
        const maxLife = ef.maxLife || 0.28;
        const p = 1 - Math.max(0, Math.min(1, ef.life / maxLife));
        const x1 = ef.x1 ?? ef.x ?? 0, y1 = ef.y1 ?? ef.y ?? 0;
        const x2 = ef.x2 ?? x1, y2 = ef.y2 ?? y1;
        ctx.save();
        for (let s = 0; s < 3; s++) {
          const sp = Math.max(0, Math.min(1, p * 1.15 - s * 0.08));
          const sx = x1 + (x2 - x1) * sp + (s - 1) * 4 * sp;
          const sy = y1 + (y2 - y1) * sp - Math.sin(sp * Math.PI) * (17 + s * 3);
          ctx.fillStyle = '#24180a';
          ctx.fillRect(Math.floor(sx - 2), Math.floor(sy - 2), 4, 4);
          ctx.fillStyle = s === 1 ? '#fef08a' : '#e9c46a';
          ctx.fillRect(Math.floor(sx - 1), Math.floor(sy - 1), 2, 2);
        }
        ctx.restore();
      } else if (ef.type === 'water_splash') {
        // 灵田浇水四溅水花与水波涟漪
        const maxLife = ef.maxLife || 0.30;
        const p = 1 - Math.max(0, Math.min(1, ef.life / maxLife));
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - p);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, 4 + p * 16, 0, Math.PI * 2);
        ctx.stroke();
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4 + 0.3;
          const dist = 3 + p * 15;
          const wx = ef.x + Math.cos(a) * dist;
          const wy = ef.y + Math.sin(a) * dist * 0.7 - Math.sin(p * Math.PI) * 10;
          ctx.fillStyle = k % 2 === 0 ? '#bae6fd' : '#38bdf8';
          ctx.fillRect(Math.floor(wx - 1), Math.floor(wy - 1), 3, 3);
        }
        ctx.restore();
      } else if (ef.type === 'crop_pop') {
        // 丰收灵植弹跳出地 + 璀璨金星闪烁！
        const maxLife = ef.maxLife || 0.45;
        const p = 1 - Math.max(0, Math.min(1, ef.life / maxLife));
        const bounceY = Math.sin(p * Math.PI) * 24 + p * 8;
        const iSpr = this.sprites.items[ef.item] || this.sprites.items.rice;
        ctx.save();
        ctx.globalAlpha = p < 0.72 ? 1 : Math.max(0, 1 - (p - 0.72) / 0.28);
        if (iSpr) {
          const sz = Math.round(16 + Math.sin(p * Math.PI) * 4);
          ctx.drawImage(iSpr, Math.floor(ef.x - sz / 2), Math.floor(ef.y - bounceY - sz / 2), sz, sz);
        }
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(Math.floor(ef.x - 9 + p * 6), Math.floor(ef.y - bounceY - 8), 2, 2);
        ctx.fillStyle = '#38f9d7';
        ctx.fillRect(Math.floor(ef.x + 8 - p * 4), Math.floor(ef.y - bounceY + 4), 2, 2);
        ctx.restore();
      } else if (ef.type === 'gate_collapse' || ef.type === 'debris_burst') {
        // 攻城城门/兵营崩塌冲击尘环与飞溅大块砖木残骸！
        const maxLife = ef.maxLife || 0.65;
        const p = 1 - Math.max(0, Math.min(1, ef.life / maxLife));
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - p);
        ctx.strokeStyle = '#d4a373';
        ctx.lineWidth = Math.max(2, 6 * (1 - p));
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, 12 + p * 48, 0, Math.PI * 2);
        ctx.stroke();
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4 + 0.25;
          const dist = 6 + p * 44;
          const bx = Math.floor(ef.x + Math.cos(a) * dist);
          const by = Math.floor(ef.y + Math.sin(a) * dist * 0.72 - Math.sin(p * Math.PI) * 18);
          ctx.fillStyle = '#0c0f16';
          ctx.fillRect(bx - 3, by - 3, 7, 6);
          ctx.fillStyle = k % 2 === 0 ? '#991b1b' : '#78716c';
          ctx.fillRect(bx - 2, by - 2, 5, 4);
          ctx.fillStyle = k % 2 === 0 ? '#d97706' : '#cbd5e1';
          ctx.fillRect(bx - 2, by - 2, 5, 1);
        }
        ctx.restore();
      } else if (ef.type === 'firework') {
        // 佳节世界空间绚丽像素烟花绽放 (strategy.js launchSkyLanterns)
        const maxLife = ef.maxLife || 1.1;
        const p = 1 - Math.max(0, Math.min(1, ef.life / maxLife));
        const rad = 6 + p * 46;
        const droop = p * p * 16;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - Math.pow(p, 1.5));
        for (let k = 0; k < 12; k++) {
          const a = (k * Math.PI * 2) / 12 + 0.2;
          const fx = Math.floor(ef.x + Math.cos(a) * rad);
          const fy = Math.floor(ef.y + Math.sin(a) * rad + droop);
          ctx.fillStyle = k % 2 === 0 ? (ef.color || '#facc15') : '#fef08a';
          ctx.fillRect(fx - 1, fy - 1, 3, 3);
        }
        if (p < 0.25) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(Math.floor(ef.x - 3), Math.floor(ef.y - 3), 6, 6);
        }
        ctx.restore();
      }
    }

    for (const pt of (game.particles || [])) {
      const alpha = Math.max(0, pt.life / Math.max(0.05, pt.maxLife || 0.5));
      const px = Math.floor(pt.x), py = Math.floor(pt.y);
      const sz = pt.size || 3;
      const rType = pt.rockType || pt.material || null;
      const rPal = rType ? (ROCK_CHIP_PALETTES[rType] || null) : null;
      const isRockChip = !!(pt.kind === 'rock_chip' || rPal);
      const isDebris = isRockChip || pt.kind === 'debris' || pt.chunky || sz >= 5;
      if (pt.gravity && !pt.flutter && pt.groundY !== undefined && pt.groundY > py + 1) {
        ctx.globalAlpha = alpha * (isDebris ? 0.42 : 0.28);
        ctx.fillStyle = '#090e16';
        ctx.fillRect(px, Math.floor(pt.groundY) + 1, isDebris ? sz + 1 : sz, isDebris ? 2 : 1);
      }
      ctx.globalAlpha = alpha;
      if (isRockChip) {
        // v2.9 六种材质凿山棱角碎屑（花岗/板岩/汉白/玄铁/赤铜/灵晶，含金属与晶脉闪烁高光！）
        const spin = Math.sin(elapsed * 14 + (pt.phase || px * 0.3));
        const bw = spin >= 0 ? Math.max(3, sz + 1) : Math.max(2, sz - 1);
        const bh = spin >= 0 ? Math.max(2, sz - 1) : Math.max(3, sz + 1);
        ctx.fillStyle = '#0c0f16';
        ctx.fillRect(px - 1, py - 1, bw + 2, bh + 2);
        ctx.fillStyle = pt.color || rPal?.base || '#78716c';
        ctx.fillRect(px, py, bw, bh);
        ctx.fillStyle = rPal?.hi || 'rgba(255, 255, 255, 0.45)';
        ctx.fillRect(px, py, bw, 1);
        if (rPal?.glint && Math.abs(spin) > 0.62) {
          ctx.fillStyle = rPal.glint;
          ctx.fillRect(px + (bw > 2 ? 1 : 0), py, 1, Math.min(2, bh));
        }
      } else if (isDebris) {
        // 大块砖木碎屑粒子：带 1px 暗描边 + 翻滚长宽态 + 顶沿立体高光
        const horiz = Math.sin(elapsed * 12 + (pt.phase || 0)) >= 0;
        const bw = horiz ? sz + 2 : Math.max(3, sz);
        const bh = horiz ? Math.max(3, sz - 1) : sz + 1;
        ctx.fillStyle = '#0c0f16';
        ctx.fillRect(px - 1, py - 1, bw + 2, bh + 2);
        ctx.fillStyle = pt.color;
        ctx.fillRect(px, py, bw, bh);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.fillRect(px, py, bw, 1);
      } else if (pt.flutter) {
        ctx.fillStyle = pt.color;
        const horiz = Math.sin(elapsed * 10 + (pt.phase || 0)) >= 0;
        ctx.fillRect(px, py, horiz ? sz + 1 : Math.max(2, sz - 1), horiz ? Math.max(2, sz - 1) : sz + 1);
      } else {
        ctx.fillStyle = pt.color;
        ctx.fillRect(px, py, sz, sz);
      }
    }
    ctx.globalAlpha = 1;

  }

  // ===== 清晰像素血条与机器工作进度条 =====
  _drawHpBar(ctx, x, y, w, ratio, color) {
    const r = Math.max(0, Math.min(1, ratio));
    const ix = Math.floor(x), iy = Math.floor(y);
    ctx.fillStyle = '#090d14';
    ctx.fillRect(ix - 1, iy - 1, w + 2, 6);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(ix, iy, w, 4);
    ctx.fillStyle = color;
    const fw = Math.round(w * r);
    ctx.fillRect(ix, iy, fw, 4);
    if (fw > 1) {
      ctx.fillStyle = 'rgba(255,255,255,0.32)';
      ctx.fillRect(ix, iy, fw, 1);
    }
  }

  _drawPixelProgressBar(ctx, x, y, w, ratio, color) {
    const r = Math.max(0, Math.min(1, ratio));
    const ix = Math.floor(x), iy = Math.floor(y);
    ctx.fillStyle = '#090d14';
    ctx.fillRect(ix - 1, iy - 1, w + 2, 5);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(ix, iy, w, 3);
    const fw = Math.round(w * r);
    ctx.fillStyle = color;
    ctx.fillRect(ix, iy, fw, 3);
    if (fw > 1) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ix, iy, fw, 1);
    }
  }

  // ===== 屏幕顶部中央 史诗 Boss 血条 =====
  _renderBossHealthBar(ctx, enemies, W, dt, elapsed, game = null) {
    const bosses = (enemies || []).filter(en => showsBossBar(game, en));
    if (bosses.length === 0) return;

    // 优先展示首个/主 Boss（若同屏多 Boss 则顺次叠放最多 2 条）
    const showList = bosses.slice(0, 2);
    const barBoxW = Math.min(440, Math.max(260, W - 460));
    const startX = Math.floor((W - barBoxW) / 2);

    // #503 P1 避让顶部居中门人头像条 #chColonistBar（top: 8..70px）：零强制回流判定，显式可见或存在存活常驻门人时下移至 y=78 留 8px 间距！
    let hasColonistBar = false;
    if (typeof document !== 'undefined') {
      const barEl = document.getElementById('chColonistBar');
      if (barEl && !barEl.classList.contains('hidden') && barEl.style.display !== 'none' && barEl.childElementCount > 0) {
        hasColonistBar = true;
      }
    }
    if (!hasColonistBar && Array.isArray(game?.disciples) && game.disciples.length > 0) {
      for (let i = 0; i < game.disciples.length; i++) {
        const d = game.disciples[i];
        if (d && d.hp > 0 && !d.dead && !d._isAllyReinforcement) {
          hasColonistBar = true;
          break;
        }
      }
    }
    const baseStartY = hasColonistBar ? 78 : 46;

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    for (let idx = 0; idx < showList.length; idx++) {
      const boss = showList[idx];
      const y = baseStartY + idx * 52;
      const maxHp = Math.max(1, boss.maxHp || 1);
      const hpRatio = Math.max(0, Math.min(1, boss.hp / maxHp));
      const isPhase2 = !!(boss.enraged || boss.phase >= 2 || hpRatio <= 0.5);

      // 丝滑残影扣血条追踪
      const prevTrail = this._bossTrail.has(boss.id) ? this._bossTrail.get(boss.id) : hpRatio;
      const nextTrail = prevTrail > hpRatio ? Math.max(hpRatio, prevTrail - dt * 0.45) : hpRatio;
      this._bossTrail.set(boss.id, nextTrail);

      const frameH = 46;
      const borderCol = isPhase2 ? '#ff4d6d' : '#d8ae5e';
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * (isPhase2 ? 10 : 4));

      // 古风沉木漆面背板
      ctx.fillStyle = 'rgba(24, 17, 13, 0.94)';
      ctx.fillRect(startX, y, barBoxW, frameH);

      // 古铜双层像素框与金钉角饰
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 2;
      ctx.strokeRect(startX + 1, y + 1, barBoxW - 2, frameH - 2);
      ctx.fillStyle = isPhase2 ? '#fde047' : '#e6bc66';
      ctx.fillRect(startX - 1, y - 1, 5, 5);
      ctx.fillRect(startX + barBoxW - 4, y - 1, 5, 5);
      ctx.fillRect(startX - 1, y + frameH - 4, 5, 5);
      ctx.fillRect(startX + barBoxW - 4, y + frameH - 4, 5, 5);

      // 左侧 Boss 48×48 HD 像素头像框
      const iconBox = 36;
      ctx.fillStyle = isPhase2 ? '#2b0b12' : '#16100c';
      ctx.fillRect(startX + 6, y + 5, iconBox, iconBox);
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1;
      ctx.strokeRect(startX + 6.5, y + 5.5, iconBox - 1, iconBox - 1);
      const bSpr = this.sprites.units[boss.typeId] || this.sprites.units.boss_bronze;
      if (bSpr) {
        ctx.drawImage(bSpr, startX + 8, y + 7, 32, 32);
      }

      // 名称、阶段徽章与血量数值
      const contentX = startX + 48;
      const contentW = barBoxW - 58;

      ctx.font = 'bold 12px Microsoft YaHei';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#000';
      ctx.fillText(boss.name || '上古 Boss', contentX + 1, y + 18);
      ctx.fillStyle = isPhase2 ? '#fde047' : '#fff0f3';
      ctx.fillText(boss.name || '上古 Boss', contentX, y + 17);

      // 阶段徽章与血量数字（0 系统 Emoji！）
      const phaseTxt = isPhase2 ? '狂暴阶段 II' : 'BOSS';
      const hpTxt = `${Math.ceil(boss.hp)} / ${Math.ceil(maxHp)}`;
      ctx.font = 'bold 11px Consolas, Microsoft YaHei';
      ctx.textAlign = 'right';
      ctx.fillStyle = isPhase2 ? `rgba(255, 90, 120, ${(0.75 + pulse * 0.25).toFixed(2)})` : '#e9c46a';
      ctx.fillText(`${phaseTxt}  ${hpTxt}`, contentX + contentW, y + 17);

      // 像素血条槽
      const barY = y + 24;
      const barH = 14;
      ctx.fillStyle = '#090d14';
      ctx.fillRect(contentX - 1, barY - 1, contentW + 2, barH + 2);
      ctx.fillStyle = '#1b1420';
      ctx.fillRect(contentX, barY, contentW, barH);

      // 掉血白金拖尾残影
      if (nextTrail > hpRatio) {
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(contentX, barY, Math.round(contentW * nextTrail), barH);
      }

      // 主血量条（二阶段炽烈猩红流金脉冲）
      const fillW = Math.round(contentW * hpRatio);
      if (fillW > 0) {
        const grad = ctx.createLinearGradient(contentX, barY, contentX + contentW, barY);
        if (isPhase2) {
          grad.addColorStop(0, '#991b1b');
          grad.addColorStop(0.5, '#ef4444');
          grad.addColorStop(1, '#facc15');
        } else {
          grad.addColorStop(0, '#9f1239');
          grad.addColorStop(0.6, '#e11d48');
          grad.addColorStop(1, '#fb7185');
        }
        ctx.fillStyle = grad;
        ctx.fillRect(contentX, barY, fillW, barH);
        // 像素高光条
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(contentX, barY, fillW, 3);
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.fillRect(contentX, barY + barH - 3, fillW, 3);
      }

      // 50% 狂暴阶段分割刻度线
      const midX = contentX + Math.floor(contentW * 0.5);
      ctx.fillStyle = '#e9c46a';
      ctx.fillRect(midX, barY - 1, 2, barH + 2);
    }

    ctx.restore();
  }

  // ===== 玩家受击红边血晕暗角（预烘焙 256×256 贴图，0 createRadialGradient！） =====
  _renderDamageVignette(ctx, W, H, intensity) {
    const a = Math.max(0, Math.min(0.65, intensity));
    if (a <= 0.01) return;
    const spr = this._glowSprites?.vignetteRed;
    if (!spr) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, a * 0.96);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(spr, 0, 0, W, H);
    ctx.restore();
  }

  // ===== 昼夜动态挖空光照 + 季节色调 + 血月红雾 + 像素雨雪 =====
  _renderAtmosphereAndLighting(ctx, game, W, H, lightSources, dt, elapsed) {
    const darkness = this._computeDarkness(game);
    const layer = game.activeLayer || 'surface';

    const season = SEASONS[game.seasonIdx || 0];
    if (game.isBloodMoon) {
      ctx.fillStyle = 'rgba(130, 14, 24, 0.25)';
      ctx.fillRect(0, 0, W, H);
    } else if (season?.tint && layer === 'surface') {
      ctx.fillStyle = season.tint;
      ctx.fillRect(0, 0, W, H);
    }

    // 破晓晨雾 (05:15–06:45)、白昼青绿宣纸柔光定调 (06:45–16:45) 与 落日鎏金黄昏斜阳 (16:45–18:30)
    if ((layer === 'surface' || (layer === 'siege' && !game.worlds?.siege?.isSpaceSiege)) && !game.isBloodMoon) {
      const h = game.timeOfDay ?? 10;
      // 0) 白昼统一青绿宣纸柔光定调（丝般轻薄，将地表、建筑、弟子与墨玉界面凝为一体，绝不遮挡危险预警！）
      if (!this._a11y?.lowFx && h > 6.5 && h < 17.0) {
        const dayFade = Math.min(1, (h - 6.5) / 0.8, (17.0 - h) / 0.8);
        const dayG = ctx.createLinearGradient(0, 0, 0, H);
        dayG.addColorStop(0, `rgba(246, 238, 212, ${(dayFade * 0.045).toFixed(3)})`);
        dayG.addColorStop(0.55, `rgba(220, 234, 224, ${(dayFade * 0.022).toFixed(3)})`);
        dayG.addColorStop(1, `rgba(16, 36, 40, ${(dayFade * 0.052).toFixed(3)})`);
        ctx.fillStyle = dayG;
        ctx.fillRect(0, 0, W, H);
      }
      // 1) 破晓温暖晨雾与斜射晨光
      if (h >= 5.25 && h <= 6.75) {
        const dawnP = Math.sin(((h - 5.25) / 1.5) * Math.PI);
        const dg = ctx.createLinearGradient(0, 0, 0, H);
        dg.addColorStop(0, `rgba(255, 192, 145, ${(dawnP * 0.14).toFixed(3)})`);
        dg.addColorStop(0.6, `rgba(255, 224, 185, ${(dawnP * 0.08).toFixed(3)})`);
        dg.addColorStop(1, `rgba(220, 236, 248, ${(dawnP * 0.16).toFixed(3)})`);
        ctx.fillStyle = dg;
        ctx.fillRect(0, 0, W, H);
        this._renderSunbeams(ctx, W, H, dawnP * 0.11, '255, 228, 178', 1, elapsed);
      }
      // 2) 黄金落日余晖与斜照暮光
      if (h >= 16.75 && h <= 18.5) {
        const duskP = Math.sin(((h - 16.75) / 1.75) * Math.PI);
        const sg = ctx.createLinearGradient(0, 0, W, H);
        sg.addColorStop(0, `rgba(255, 146, 56, ${(duskP * 0.22).toFixed(3)})`);
        sg.addColorStop(0.55, `rgba(236, 98, 62, ${(duskP * 0.12).toFixed(3)})`);
        sg.addColorStop(1, `rgba(92, 34, 78, ${(duskP * 0.14).toFixed(3)})`);
        ctx.fillStyle = sg;
        ctx.fillRect(0, 0, W, H);
        this._renderSunbeams(ctx, W, H, duskP * 0.14, '255, 196, 102', -1, elapsed);
      }
    }
    if (layer === 'siege') {
      // 六大势力攻城战场专属色温氛围薄纱
      const st = game.getCurrentWorld?.()?.siegeTheme;
      if (st === 'corp') {
        ctx.fillStyle = 'rgba(234, 88, 12, 0.09)';
        ctx.fillRect(0, 0, W, H);
      } else if (st === 'undead') {
        ctx.fillStyle = 'rgba(88, 28, 135, 0.13)';
        ctx.fillRect(0, 0, W, H);
      } else if (st === 'sword') {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.06)';
        ctx.fillRect(0, 0, W, H);
      }
    }

    if (darkness > 0.03) {
      const lw = this.lightCanvas.width;
      const lh = this.lightCanvas.height;
      const lctx = this.lctx;
      lctx.globalCompositeOperation = 'source-over';
      lctx.clearRect(0, 0, lw, lh);
      lctx.fillStyle = game.isBloodMoon
        ? `rgba(30, 8, 14, ${darkness})`
        : `rgba(10, 19, 36, ${darkness})`;
      lctx.fillRect(0, 0, lw, lh);

      const rawCam = game.camera;
      const camX = Number.isFinite(this._frameCamX) ? this._frameCamX : (Number.isFinite(rawCam?.x) ? rawCam.x : 0);
      const camY = Number.isFinite(this._frameCamY) ? this._frameCamY : (Number.isFinite(rawCam?.y) ? rawCam.y : 0);
      const camZ = (Number.isFinite(rawCam?.zoom) && rawCam.zoom > 0) ? rawCam.zoom : DEFAULT_CAMERA_ZOOM;
      const shX = this._frameShakeX || 0;
      const shY = this._frameShakeY || 0;
      const halfW = Math.floor(W * 0.5) + shX;
      const halfH = Math.floor(H * 0.5) + shY;
      lctx.globalCompositeOperation = 'destination-out';
      lctx.imageSmoothingEnabled = true;
      const cutoutSpr = this._glowSprites?.cutoutMask;
      for (const ls of lightSources) {
        if (!ls) continue;
        const sx = ((ls.x - camX) * camZ + halfW) / 2;
        const sy = ((ls.y - camY) * camZ + halfH) / 2;
        const sr = (ls.r * camZ) / 2;
        if (!Number.isFinite(sx) || !Number.isFinite(sy) || !Number.isFinite(sr) || sr <= 0) continue;
        if (sx + sr < 0 || sx - sr > lw || sy + sr < 0 || sy - sr > lh) continue;
        if (cutoutSpr) {
          lctx.drawImage(cutoutSpr, sx - sr, sy - sr, sr * 2, sr * 2);
        }
      }
      ctx.save();
      ctx.imageSmoothingEnabled = true; // 仅光照遮罩平滑过渡，主体世界永远像素锐利
      ctx.drawImage(this.lightCanvas, 0, 0, W, H);

      // 2× HD 夜间自发光像素层：紧随 lightCanvas 之后、严格位于 Boss 预警与 HUD 之前，
      // 采用 source-over（非 lighter）在挖空光圈内 100% 幂等保色，在暗夜区清晰还原宋金与青玉发光像素！
      if (this._emissiveCount > 0) {
        const emAlpha = Math.min(0.92, darkness * 1.18);
        const eff = this._frameEff || (camZ * (this._dpr || 1));
        const wTx = this._frameWorldTx;
        const wTy = this._frameWorldTy;
        ctx.save();
        ctx.setTransform(eff, 0, 0, eff, wTx, wTy);
        ctx.globalCompositeOperation = 'source-over';
        ctx.imageSmoothingEnabled = false;
        const q = this._emissiveQueue;
        const n = this._emissiveCount;
        for (let i = 0; i < n; i++) {
          const item = q[i];
          const emSpr = item.spr;
          if (!emSpr) continue;
          ctx.globalAlpha = Math.min(1, emAlpha * item.alpha);
          if (item.rot !== 0) {
            ctx.save();
            ctx.translate(item.cx, item.cy);
            ctx.rotate(item.rot);
            ctx.drawImage(emSpr, item.x, item.y, item.w, item.h);
            ctx.restore();
          } else {
            ctx.drawImage(emSpr, item.x, item.y, item.w, item.h);
          }
          item.spr = null;
        }
        ctx.restore();
        this._emissiveCount = 0;
      }

      // HD-2D 暖色/青蓝灯火柔和光晕池（全走预烘焙 128×128 柔光贴图，每帧 0 createRadialGradient & 0 正则！）
      if (!this._a11y?.lowFx && darkness > 0.08 && lightSources.length > 0) {
        ctx.globalCompositeOperation = 'source-over';
        const poolBoost = Math.min(1, darkness / 0.65);
        for (const ls of lightSources) {
          if (!ls) continue;
          const sx = (ls.x - camX) * camZ + halfW;
          const sy = (ls.y - camY) * camZ + halfH;
          const breath = 0.92 + 0.08 * Math.sin(elapsed * 3.8 + ls.x * 0.03 + ls.y * 0.02);
          const sr = Math.min(ls.r,96) * camZ * 0.73 * breath;
          if (!Number.isFinite(sx) || !Number.isFinite(sy) || !Number.isFinite(sr) || sr <= 0) continue;
          if (sx + sr < 0 || sx - sr > W || sy + sr < 0 || sy - sr > H) continue;
          const info = this._pickLightGlowInfo(ls.color);
          const gSpr = this._glowSprites?.[info.key];
          if (gSpr) {
            ctx.globalAlpha = Math.min(0.21, info.baseA * (ls.r>=90 ? 0.46 : 0.82) * poolBoost * breath);
            ctx.drawImage(gSpr, sx - sr, sy - sr, sr * 2, sr * 2);
          }
        }
        ctx.globalAlpha = 1;
      }
      ctx.restore();
      ctx.imageSmoothingEnabled = false;
    }

    // 轻柔墨韵边缘暗角收边（始终位于 Boss 危险预警层下方，低特效模式自动关闭）
    if (!this._a11y?.lowFx && !game.isBloodMoon && this._glowSprites?.vignetteInk && (layer === 'surface' || layer === 'cavern')) {
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.globalAlpha = layer === 'cavern' ? 0.72 : 0.56;
      ctx.drawImage(this._glowSprites.vignetteInk, 0, 0, W, H);
      ctx.restore();
      ctx.imageSmoothingEnabled = false;
    }

    // 像素雨雪天气粒子（低特效模式步进减半，减弱闪光模式抑制雷暴强白闪）
    if (layer === 'surface' && game.weather && (game.weather.rain || game.weather.snow)) {
      const isSnow = !!game.weather.snow;
      const dropStep = this._a11y?.lowFx ? 2 : 1;
      ctx.fillStyle = isSnow ? 'rgba(235,248,255,0.85)' : 'rgba(125,211,252,0.55)';
      for (let i = 0; i < this.weatherDrops.length; i += dropStep) {
        const d = this.weatherDrops[i];
        d.y += d.spd * dt * (isSnow ? 0.35 : 1.4);
        d.x += (isSnow ? Math.sin(elapsed + d.y * 0.02) * 28 : -75) * dt;
        if (d.y > H) { d.y = -8; d.x = Math.random() * W; }
        if (d.x < 0) d.x = W;
        if (d.x > W) d.x = 0;
        ctx.fillRect(Math.floor(d.x), Math.floor(d.y), isSnow ? 3 : 2, isSnow ? 3 : 9);
      }

      // 雨夜雷暴远空闪电脉冲（reducedFlash 模式下关闭突兀白闪）
      if (!isSnow && !this._a11y?.reducedFlash) {
        this._thunderTimer -= dt;
        if (this._thunderTimer <= 0) {
          this._thunderTimer = 14 + Math.random() * 8;
          this._thunderFlash = 0.56;
          this._thunderBoltX = 0.16 + Math.random() * 0.68;
        }
        if (this._thunderFlash > 0) {
          this._thunderFlash = Math.max(0, this._thunderFlash - dt);
          const tf = this._thunderFlash;
          // 真实双闪雷光波形：先强闪、瞬暗、再二次余闪
          const pulse = tf > 0.40 ? (tf - 0.40) / 0.16
            : tf > 0.28 ? 0.12
            : tf > 0.12 ? ((tf - 0.12) / 0.16) * 0.72
            : (tf / 0.12) * 0.25;
          ctx.save();
          ctx.fillStyle = `rgba(206, 232, 255, ${(pulse * 0.26).toFixed(3)})`;
          ctx.fillRect(0, 0, W, H);
          // 瞬闪最高峰绘制远空像素锯齿闪电剪影
          if (pulse > 0.55) {
            let bx = Math.floor(W * this._thunderBoltX);
            let by = 0;
            ctx.fillStyle = `rgba(224, 242, 254, ${(pulse * 0.65).toFixed(2)})`;
            for (let seg = 0; seg < 6; seg++) {
              const nx = bx + ((seg % 2 === 0 ? 1 : -1) * (10 + seg * 3));
              const ny = by + Math.floor(H * 0.045);
              ctx.fillRect(Math.min(bx, nx), by, Math.abs(nx - bx) + 2, 2);
              ctx.fillRect(nx, by, 2, ny - by);
              bx = nx; by = ny;
            }
          }
          ctx.restore();
        }
      }
    }
  }

  // ===== v2.9 流域生态微景（高灵气漫舞青萤 + 太古山灵苏醒轻震波纹；严守 90%+ 开阔视野，绝不遮挡危险红圈！）=====
  _renderBasinEcologyFx(ctx, game, world, currentEnemies, cam, W, H, shakeX, shakeY, elapsed, dt) {
    const eco = game?.ecology;
    if (!eco || typeof eco !== 'object') return;
    const lowFx = !!this._a11y?.lowFx;
    const rf = !!this._a11y?.reducedFlash;
    const basins = eco.basins || eco;
    const spX = (world?.spawnX ?? 44) * TILE_SIZE;
    const spY = (world?.spawnY ?? 44) * TILE_SIZE;
    const cx = cam?.x ?? spX;
    const cy = cam?.y ?? spY;
    const dx = cx - spX;
    const dy = cy - spY;
    const activeBasinId = Math.abs(dx) >= Math.abs(dy)
      ? (dx >= 0 ? 'east' : 'west')
      : (dy >= 0 ? 'south' : 'north');
    const basin = basins[activeBasinId] || basins.south || basins.north || null;
    const spirit = typeof basin?.spiritualEnergy === 'number' ? basin.spiritualEnergy : 0;
    const disturb = typeof basin?.disturbance === 'number' ? basin.disturbance : 0;

    // 1) 高灵气流域：轻盈漫舞的青玉灵萤（不抢视野，灵气越盛越盎然！）
    if (spirit >= 62 && !lowFx) {
      const ratio = Math.min(1, (spirit - 60) / 40);
      const count = Math.max(4, Math.min(this._ecoWisps.length, Math.round(6 + ratio * 16)));
      const safeDt = Math.max(0.004, Math.min(0.05, dt || 0.016));
      ctx.save();
      for (let i = 0; i < count; i++) {
        const w = this._ecoWisps[i];
        w.x += Math.sin(elapsed * 0.8 + w.phase) * w.spd * safeDt;
        w.y -= (w.spd * 0.48) * safeDt;
        if (w.y < -12) { w.y = H + 8; w.x = ((w.x + 137) % Math.max(200, W)); }
        if (w.x < -12) w.x = W + 8;
        if (w.x > W + 12) w.x = -8;
        const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(elapsed * 2.6 + w.phase));
        const a = (0.28 + ratio * 0.42) * tw;
        const ix = Math.floor(w.x);
        const iy = Math.floor(w.y);
        ctx.fillStyle = w.jade
          ? `rgba(56, 249, 215, ${(a * 0.34).toFixed(3)})`
          : `rgba(165, 243, 252, ${(a * 0.30).toFixed(3)})`;
        ctx.fillRect(ix - 2, iy - 2, w.sz + 4, w.sz + 4);
        ctx.fillStyle = w.jade
          ? `rgba(110, 231, 183, ${a.toFixed(3)})`
          : `rgba(224, 242, 254, ${a.toFixed(3)})`;
        ctx.fillRect(ix, iy, w.sz, w.sz);
      }
      ctx.restore();
    }

    // 2) 太古山灵苏醒 / 流域高扰动：地面轻震同心波纹（锁定视野内山灵或当前关隘锚点！）
    const activeGuardian = (currentEnemies || []).find(en =>
      en && en.hp > 0 && (en.isGuardian || (typeof en.typeId === 'string' && en.typeId.startsWith('guardian_')) || !!en.guardianId)
    ) || null;
    const enc = eco.activeEncounter || eco.encounter || null;
    const guardianAwakened = !!(
      activeGuardian ||
      (enc && enc.active !== false && !enc.resolved) ||
      basin?.guardianState === 'awakened' ||
      basin?.guardianState === 'stirring' ||
      basin?.guardianAwakened ||
      basin?.awakened ||
      disturb >= 72
    );
    if (guardianAwakened && !lowFx) {
      const zoom = cam?.zoom || DEFAULT_CAMERA_ZOOM;
      const gKey = activeGuardian?.typeId || activeGuardian?.guardianId || enc?.guardianId || '';
      const rgb = (gKey === 'guardian_frost_stag' || activeBasinId === 'north') ? '125, 211, 252'
        : (gKey === 'guardian_furnace_rhino' || activeBasinId === 'west') ? '249, 115, 22'
        : (gKey === 'guardian_hundred_eye' || activeBasinId === 'east') ? '250, 204, 21'
        : '56, 189, 248';
      let wx = cx;
      let wy = cy;
      if (activeGuardian) {
        wx = activeGuardian.x;
        wy = activeGuardian.y + 12;
      } else {
        const pVis = this._getPassVisuals(world);
        const mk = pVis?.markers?.find(m => m.id === activeBasinId);
        if (mk) {
          wx = mk.tx * TILE_SIZE + 16;
          wy = mk.ty * TILE_SIZE + 16;
        }
      }
      const sx = Math.floor((wx - cx) * zoom + W / 2 + shakeX);
      const sy = Math.floor((wy - cy) * zoom + H / 2 + shakeY);
      if (sx > -260 && sx < W + 260 && sy > -260 && sy < H + 260) {
        ctx.save();
        const ringCount = rf ? 2 : 3;
        const maxAlpha = (activeGuardian ? 0.36 : 0.24) * (rf ? 0.55 : 1);
        for (let i = 0; i < ringCount; i++) {
          const prog = (elapsed * 0.42 + i / ringCount) % 1;
          const rx = (28 + prog * 135) * zoom;
          const ry = rx * 0.52;
          const alpha = (1 - prog) * maxAlpha;
          ctx.strokeStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
          ctx.lineWidth = Math.max(1, (1 - prog) * 2.2);
          ctx.beginPath();
          ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  // ===== 破晓/黄昏斜射阳光光柱 =====
  _renderSunbeams(ctx, W, H, alpha, rgb, dir, elapsed) {
    if (alpha <= 0.005) return;
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const sway = Math.sin(elapsed * 0.45 + i * 2.1) * 24;
      const topX = W * (dir > 0 ? (0.14 + i * 0.28) : (0.22 + i * 0.26)) + sway;
      const beamW = 75 + i * 24;
      const skew = dir * 185;
      const grad = ctx.createLinearGradient(topX, 0, topX + skew, H * 0.82);
      grad.addColorStop(0, `rgba(${rgb}, ${alpha.toFixed(3)})`);
      grad.addColorStop(0.65, `rgba(${rgb}, ${(alpha * 0.35).toFixed(3)})`);
      grad.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(topX, 0);
      ctx.lineTo(topX + beamW, 0);
      ctx.lineTo(topX + beamW + skew, H * 0.85);
      ctx.lineTo(topX + skew, H * 0.85);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // ===== 实时像素小地图（支持固定攻城图 + 92×92 无限大世界动态雷达：山脊轮廓/河道/4大关隘/宗门罗盘！）=====
  _getMinimapTileColor(t, southTile = null, isPassTile = false) {
    const bRefId = t.building ? t.building.id : (t.buildingPartOf ? t.buildingPartOf.id : null);
    if (bRefId) {
      return t.building?.blueprint ? '#5eead4'
        : (bRefId === 'sect_palace' || bRefId === 'palace') ? '#fef08a'
        : bRefId === 'spirit_arena' ? '#7de8d2'
        : bRefId === 'alchemy_hall' ? '#5eead4'
        : bRefId === 'grand_warehouse' ? '#d8ae5e'
        : bRefId === 'armory' ? '#d4a652'
        : bRefId === 'beast_pen' ? '#86efac'
        : bRefId === 'array_pillar' ? '#38f9d7'
        : bRefId === 'wood_fence' ? '#a66b3d'
        : bRefId === 'ranch_fence' ? '#c28e54'
        : bRefId === 'pen_marker' ? '#c8a464'
        : (bRefId === 'feeding_trough' || bRefId === 'feed_trough') ? '#b89348'
        : bRefId === 'shipping_bin' ? '#d99b43'
        : bRefId === 'spirit_sluice' ? '#38bdf8'
        : bRefId === 'ferment_barrel' ? '#ea580c'
        : bRefId === 'drying_rack' ? '#c4864b'
        : bRefId === 'pass_gatehouse' ? '#86efac'
        : bRefId === 'warning_bell' ? '#fde047'
        : bRefId === 'resonance_furnace' ? '#fb923c'
        : bRefId === 'memorial_stele' ? '#f5d0fe'
        : bRefId === 'spirit_pillar' ? '#67e8f9'
        : bRefId === 'tomb_chest' ? ((t.building?.opened || t.building?.looted) ? '#78716c' : '#facc15')
        : bRefId === 'drone_hub' ? '#22d3ee'
        : bRefId === 'auto_door' ? '#4ade80'
        : bRefId === 'stone_floor' ? '#94a3b8'
        : bRefId === 'belt' || bRefId === 'splitter' ? '#38f9d7'
        : (bRefId === 'fortress_gate' || bRefId === 'enemy_barracks') ? '#ff4d6d'
        : t.building?.hostile ? '#f97316'
        : POWER_GEN_IDS.has(bRefId) ? '#38bdf8'
        : '#e9c46a';
    }
    // #274/#282 连绵山体山脊醒目轮廓（严格依赖权威 World.hasMountainRock！）
    if (hasMountainRock(t)) {
      const rt = getRockType(t);
      const isSouthCliff = southTile && !hasMountainRock(southTile);
      if (rt === 'crystal_seam') return '#38f9d7';
      if (rt === 'copper_seam') return '#ea580c';
      if (rt === 'coal_seam') return '#334155';
      if (rt === 'iron_seam') return '#94a3b8';
      if (rt === 'marble') return isSouthCliff ? '#6b7280' : '#9ca3af';
      if (rt === 'slate') return isSouthCliff ? '#262d38' : '#4b5563';
      return isSouthCliff ? '#3b332d' : '#655950';
    }
    if (t.ground === 'void_space') return '#09061a';
    if (t.ground === 'space_deck') return '#25314d';
    if (t.ground === 'glassed_crater') return '#3b2944';
    if (t.ground === 'reclaimed_land') return '#a6966d';
    if (t.ground === 'spirit_rift') return '#14b8a6';
    if (t.ground === 'cave_stone' || t.overheadMountain) return '#475569';
    if (t.ground === 'stone_floor') return '#758796';
    if (t.ground === 'ruin_wall') return '#2d3540';
    if (t.ground === 'ruin_floor') return '#7b8594';
    if (t.ruin) return t.ruin.looted ? '#475569' : '#f97316';
    if (t.isEnergyBridge) return '#22d3ee';
    if (t.isBridge) return '#c27c2c';
    if (t.ground === 'lava_moat') return '#ea580c';
    if (t.ground === 'poison_moat') return '#65a30d';
    if (t.ground === 'water') return '#2292b5'; // 清晰亮青河道！
    // 4 大规范关隘（北/西/东/南，含东关废墟走廊）在小地图统一以清晰翠绿凸显战略通道！
    if (t.isMountainPass || isPassTile) return '#8ee06b';
    if (t.isCourtyard || t.ground === 'courtyard' || t.ground === 'stone_path' || t.ground === 'path') return '#7d8584';
    if (t.tilled) return t.watered ? '#543620' : '#9e754d';
    const gMini = {
      rich_loam: '#3f5638',
      jungle_moss: '#2f6549',
      swamp_mud: '#3c5749',
      savanna: '#9a8650',
      desert_sand: '#cba96e',
      red_sandstone: '#9e5d45',
      taiga_floor: '#445848',
      glacier_ice: '#86b8ce',
      volcanic_ash: '#3a343b',
      beach_sand: '#d2c094',
    }[t.ground];
    if (gMini) return gMini;
    return BIOMES[t.biome]?.color || '#517a54';
  }

  _renderMinimap(game, world, currentEnemies) {
    const mctx = this.mctx;
    const mw = this.minimap.width;
    const mh = this.minimap.height;
    if (mw <= 0 || mh <= 0) return;

    const isInf = !!world.isInfinite;
    const p = game.player;
    const cam = game.camera || { x: p.x, y: p.y };

    let startTx = 0, startTy = 0;
    let spanW = world.width || 88;
    let spanH = world.height || 88;
    let centerTx = Math.floor(spanW / 2);
    let centerTy = Math.floor(spanH / 2);

    if (isInf) {
      const RADAR_HALF = 46;
      const focusX = cam.x ?? p.x;
      const focusY = cam.y ?? p.y;
      centerTx = Math.floor(focusX / TILE_SIZE);
      centerTy = Math.floor(focusY / TILE_SIZE);
      startTx = centerTx - RADAR_HALF;
      startTy = centerTy - RADAR_HALF;
      spanW = RADAR_HALF * 2;
      spanH = RADAR_HALF * 2;
    }

    const sx = mw / spanW;
    const sy = mh / spanH;
    this.minimapView = { isInfinite: isInf, startTx, startTy, centerTx, centerTy, spanW, spanH };
    game._minimapView = this.minimapView;

    // 折叠/隐藏态直接跳过重绘（默认清爽视野下省掉 100% 小地图开销，独立离屏单测仍正常绘制！）
    if (this.minimap.isConnected && this.minimap.offsetParent === null) return;

    // 离屏缓存静态小地图地形底图：仅相机中心移格或每 0.35s 刷新一次，彻底消灭每帧 8,464 次 fillRect！
    const widM = this._getWorldId(world);
    const elapsedNow = game.elapsed || 0;
    const cacheKey = `${widM}:${isInf ? 1 : 0}:${startTx}:${startTy}:${mw}x${mh}`;
    const needBgRebuild = !this._minimapBgCanvas
      || this._minimapBgCanvas.width !== mw
      || this._minimapBgCanvas.height !== mh
      || this._minimapCacheKey !== cacheKey
      || (elapsedNow - this._minimapLastBuild) >= 0.35
      || elapsedNow < this._minimapLastBuild;

    if (needBgRebuild) {
      if (!this._minimapBgCanvas) {
        this._minimapBgCanvas = document.createElement('canvas');
        this._minimapBgCtx = this._minimapBgCanvas.getContext('2d');
      }
      if (this._minimapBgCanvas.width !== mw || this._minimapBgCanvas.height !== mh) {
        this._minimapBgCanvas.width = mw;
        this._minimapBgCanvas.height = mh;
      }
      const bctx = this._minimapBgCtx;
      bctx.imageSmoothingEnabled = false;
      bctx.fillStyle = '#080d16';
      bctx.fillRect(0, 0, mw, mh);

      const miniPassVis = game.activeLayer === 'surface' ? this._getPassVisuals(world) : null;
      const miniPassNums = miniPassVis?.tileNumSet || null;

      if (isInf) {
        bctx.fillStyle = 'rgba(56, 249, 215, 0.05)';
        const firstChunkX = Math.ceil(startTx / 16) * 16;
        for (let gx = firstChunkX; gx < startTx + spanW; gx += 16) {
          bctx.fillRect(Math.floor((gx - startTx) * sx), 0, 1, mh);
        }
        const firstChunkY = Math.ceil(startTy / 16) * 16;
        for (let gy = firstChunkY; gy < startTy + spanH; gy += 16) {
          bctx.fillRect(0, Math.floor((gy - startTy) * sy), mw, 1);
        }
        const cellW = Math.max(2, Math.ceil(sx * 2));
        const cellH = Math.max(2, Math.ceil(sy * 2));
        for (let dy = 0; dy < spanH; dy += 2) {
          const ty = startTy + dy;
          const my = Math.floor(dy * sy);
          for (let dx = 0; dx < spanW; dx += 2) {
            const tx0 = startTx + dx;
            const t = this._getWorldTileDirect(world, tx0, ty, true, false);
            if (!t) continue;
            const southT = hasMountainRock(t) ? this._getWorldTileDirect(world, tx0, ty + 1, true, false) : null;
            const isPass = !!(miniPassNums && miniPassNums.size > 0 && miniPassNums.has(packTileCoord(tx0, ty)));
            bctx.fillStyle = this._getMinimapTileColor(t, southT, isPass);
            bctx.fillRect(Math.floor(dx * sx), my, cellW, cellH);
          }
        }
      } else {
        const cellW = Math.ceil(sx * 2);
        const cellH = Math.ceil(sy * 2);
        for (let y = 0; y < world.height; y += 2) {
          for (let x = 0; x < world.width; x += 2) {
            const t = this._getWorldTileDirect(world, x, y, false, false);
            if (!t) continue;
            const southT = hasMountainRock(t) ? this._getWorldTileDirect(world, x, y + 1, false, false) : null;
            const isPass = !!(miniPassNums && miniPassNums.size > 0 && miniPassNums.has(packTileCoord(x, y)));
            bctx.fillStyle = this._getMinimapTileColor(t, southT, isPass);
            bctx.fillRect(Math.floor(x * sx), Math.floor(y * sy), cellW, cellH);
          }
        }
      }
      this._minimapCacheKey = cacheKey;
      this._minimapLastBuild = elapsedNow;
    }

    mctx.imageSmoothingEnabled = false;
    mctx.drawImage(this._minimapBgCanvas, 0, 0);

    const toMx = (tx) => (tx - startTx) * sx;
    const toMy = (ty) => (ty - startTy) * sy;
    const inMini = (mx, my) => mx >= -4 && mx <= mw + 4 && my >= -4 && my <= mh + 4;

    // 4 大规范关隘卡口小金翠信标点（北/西/东/南战略关口在雷达上一目了然！）
    if (game.activeLayer === 'surface') {
      const pVis = this._getPassVisuals(world);
      for (const mk of (pVis?.markers || [])) {
        const px0 = Math.floor(toMx(mk.tx));
        const py0 = Math.floor(toMy(mk.ty));
        if (!inMini(px0, py0)) continue;
        mctx.fillStyle = '#090e16';
        mctx.fillRect(px0 - 2, py0 - 2, 4, 4);
        mctx.fillStyle = '#bef264';
        mctx.fillRect(px0 - 1, py0 - 1, 2, 2);
      }
    }

    // 5 座多街区城邦金玉方标 + 3 尊撞山跨海巨神赤金菱形信标（小地图一目了然！）
    if (game.activeLayer === 'surface') {
      for (const town of (world.towns || [])) {
        if (!town) continue;
        const tx0 = Math.floor(toMx(town.cx));
        const ty0 = Math.floor(toMy(town.cy));
        if (!inMini(tx0, ty0)) continue;
        mctx.fillStyle = '#0f172a';
        mctx.fillRect(tx0 - 4, ty0 - 4, 8, 8);
        mctx.fillStyle = '#3eb89a';
        mctx.fillRect(tx0 - 3, ty0 - 3, 6, 6);
        mctx.strokeStyle = '#facc15';
        mctx.lineWidth = 1;
        mctx.strokeRect(tx0 - 3.5, ty0 - 3.5, 7, 7);
      }
      for (const en of (currentEnemies || [])) {
        if (!en?.isColossalTitan || en.hp <= 0) continue;
        const ex0 = Math.floor(toMx(en.x / TILE_SIZE));
        const ey0 = Math.floor(toMy(en.y / TILE_SIZE));
        if (!inMini(ex0, ey0)) continue;
        mctx.fillStyle = '#090e16';
        mctx.fillRect(ex0 - 4, ey0 - 4, 8, 8);
        mctx.fillStyle = '#ef4444';
        mctx.fillRect(ex0 - 3, ey0 - 3, 6, 6);
        mctx.fillStyle = '#fde047';
        mctx.fillRect(ex0 - 1, ey0 - 1, 2, 2);
      }
    }

    // 7 大九州奇观胜景金色菱形地标点（严格过滤 null / 非法地标项！）
    if (Array.isArray(world.landmarks) && game.activeLayer === 'surface') {
      for (const lm of world.landmarks) {
        if (!lm || typeof lm !== 'object') continue;
        const rawLx = Number.isFinite(lm.tx) ? lm.tx : (Number.isFinite(lm.x) ? (lm.x / TILE_SIZE) : NaN);
        const rawLy = Number.isFinite(lm.ty) ? lm.ty : (Number.isFinite(lm.y) ? (lm.y / TILE_SIZE) : NaN);
        if (!Number.isFinite(rawLx) || !Number.isFinite(rawLy)) continue;
        const lx = Math.floor(toMx(rawLx));
        const ly = Math.floor(toMy(rawLy));
        if (!inMini(lx, ly)) continue;
        mctx.fillStyle = lm.discovered ? '#e9c46a' : '#fef08a';
        mctx.fillRect(lx - 2, ly - 1, 5, 3);
        mctx.fillRect(lx - 1, ly - 2, 3, 5);
        mctx.fillStyle = lm.discovered ? '#57c4ad' : '#38f9d7';
        mctx.fillRect(lx, ly, 1, 1);
      }
    }

    // v3.0 多格巨构、3×3 星舰坠骸、陆行战车与高轨母舰巨影小地图标记！
    if (game.activeLayer === 'surface') {
      const mList = game.megastructures?.structures || game.megastructures?.list || [];
      for (const ms of mList) {
        if (!ms) continue;
        const mKind = ms.kind || ms.type || ms.id || '';
        const mw0 = ms.w || ms.width || (mKind === 'rocket_starport' ? 5 : 3);
        const mh0 = ms.h || ms.height || 3;
        const mtx = ms.anchorTx ?? ms.tx ?? ms.x ?? 0;
        const mty = ms.anchorTy ?? ms.ty ?? ms.y ?? 0;
        const mx0 = Math.floor(toMx(mtx));
        const my0 = Math.floor(toMy(mty));
        if (!inMini(mx0, my0)) continue;
        mctx.fillStyle = mKind === 'crash_wreck' ? '#a855f7' : '#38f9d7';
        mctx.fillRect(mx0, my0, Math.max(4, Math.ceil(mw0 * sx)), Math.max(4, Math.ceil(mh0 * sy)));
        mctx.strokeStyle = '#facc15';
        mctx.lineWidth = 1;
        mctx.strokeRect(mx0 + 0.5, my0 + 0.5, Math.max(3, Math.ceil(mw0 * sx) - 1), Math.max(3, Math.ceil(mh0 * sy) - 1));
      }
      const wList = game.megastructures?.wrecks || [];
      for (const wk of wList) {
        if (!wk || wk.depleted || wk.salvaged) continue;
        const mx0 = Math.floor(toMx(wk.anchorTx ?? wk.tx ?? wk.x ?? 0));
        const my0 = Math.floor(toMy(wk.anchorTy ?? wk.ty ?? wk.y ?? 0));
        if (!inMini(mx0, my0)) continue;
        mctx.fillStyle = '#c084fc';
        mctx.fillRect(mx0, my0, Math.max(4, Math.ceil(3 * sx)), Math.max(4, Math.ceil(3 * sy)));
      }
      const gVeh = game.vehicles?.ground || game.vehicles?.rig || null;
      const vehArr = Array.isArray(game.vehicles?.vehicles)
        ? game.vehicles.vehicles
        : (Array.isArray(game.vehicles?.list) ? game.vehicles.list : (gVeh ? [gVeh] : []));
      for (const v of vehArr) {
        if (!v || !Number.isFinite(v.x) || !Number.isFinite(v.y)) continue;
        const vx = Math.floor(toMx(v.x / TILE_SIZE));
        const vy = Math.floor(toMy(v.y / TILE_SIZE));
        if (!inMini(vx, vy)) continue;
        mctx.fillStyle = '#090e16';
        mctx.fillRect(vx - 3, vy - 3, 6, 6);
        mctx.fillStyle = '#fef08a';
        mctx.fillRect(vx - 2, vy - 2, 4, 4);
      }
      // 联机队友青白菱形小地图标记（濒死倒地时红金脉动告警！）
      for (const rp of this._getRemotePlayersList(game)) {
        const rx = Math.floor(toMx(rp.x / TILE_SIZE));
        const ry = Math.floor(toMy(rp.y / TILE_SIZE));
        if (!inMini(rx, ry)) continue;
        if (rp.downed) {
          const dBlink = Math.floor((game.elapsed || 0) * 5) % 2 === 0;
          mctx.fillStyle = '#090e16';
          mctx.fillRect(rx - 4, ry - 4, 8, 8);
          mctx.fillStyle = dBlink ? '#ef4444' : '#facc15';
          mctx.fillRect(rx - 3, ry - 3, 6, 6);
          mctx.fillStyle = '#ffffff';
          mctx.fillRect(rx - 1, ry - 1, 2, 2);
        } else {
          mctx.fillStyle = '#090e16';
          mctx.fillRect(rx - 3, ry - 3, 6, 6);
          mctx.fillStyle = rp._auraCol || '#38f9d7';
          mctx.fillRect(rx - 2, ry - 2, 4, 4);
          mctx.fillStyle = '#ffffff';
          mctx.fillRect(rx - 1, ry - 1, 2, 2);
        }
      }
      // v3.2 上古秘境传送阵紫青小地图地标
      const riftPt = game.riftPortalPos || game.expeditions?.portalPos;
      if (riftPt && riftPt.active !== false && Number.isFinite(riftPt.x) && Number.isFinite(riftPt.y)) {
        const rmx = Math.floor(toMx(riftPt.x / TILE_SIZE));
        const rmy = Math.floor(toMy(riftPt.y / TILE_SIZE));
        if (inMini(rmx, rmy)) {
          mctx.fillStyle = '#090e16';
          mctx.fillRect(rmx - 4, rmy - 4, 8, 8);
          mctx.fillStyle = '#a855f7';
          mctx.fillRect(rmx - 3, rmy - 3, 6, 6);
          mctx.fillStyle = '#38f9d7';
          mctx.fillRect(rmx - 1, rmy - 1, 2, 2);
        }
      }
      const ships = game.orbitalDescent?.ships || [];
      for (const sh of ships) {
        if (!sh || (sh.hp !== undefined && sh.hp <= 0)) continue;
        const sx0 = Math.floor(toMx((sh.x ?? 0) / TILE_SIZE));
        const sy0 = Math.floor(toMy((sh.y ?? 0) / TILE_SIZE));
        if (!inMini(sx0, sy0)) continue;
        mctx.fillStyle = (sh.friendly || sh.faction === 'ally') ? 'rgba(56, 249, 215, 0.55)' : 'rgba(244, 63, 94, 0.55)';
        mctx.fillRect(sx0 - 7, sy0 - 4, 14, 8);
      }
    }

    // 宗门大本营金辉坐标点（若在雷达视野内）
    const homeTx = world.spawnX ?? 44;
    const homeTy = world.spawnY ?? 44;
    if (isInf) {
      const hmx = Math.floor(toMx(homeTx));
      const hmy = Math.floor(toMy(homeTy));
      if (hmx >= 4 && hmx <= mw - 4 && hmy >= 4 && hmy <= mh - 4) {
        mctx.fillStyle = '#090e16';
        mctx.fillRect(hmx - 4, hmy - 4, 8, 8);
        mctx.fillStyle = '#facc15';
        mctx.fillRect(hmx - 3, hmy - 3, 6, 6);
        mctx.fillStyle = '#ffffff';
        mctx.fillRect(hmx - 1, hmy - 1, 2, 2);
      }
    }

    // v4.0.0 五大实体聚落城市（明金城标）与三尊撞山跨海巨兽（赤红脉冲大标）小地图坐标
    if (game.activeLayer === 'surface' && Array.isArray(world.towns)) {
      for (const tw of world.towns) {
        const tmx = Math.floor(toMx(tw.cx));
        const tmy = Math.floor(toMy(tw.cy));
        if (!inMini(tmx, tmy)) continue;
        mctx.fillStyle = '#090e16';
        mctx.fillRect(tmx - 4, tmy - 4, 8, 8);
        mctx.fillStyle = '#e9c46a';
        mctx.fillRect(tmx - 3, tmy - 3, 6, 6);
        mctx.fillStyle = '#38f9d7';
        mctx.fillRect(tmx - 1, tmy - 1, 2, 2);
      }
    }
    if (game.activeLayer === 'surface') {
      for (const en of (game.enemies?.surface || [])) {
        if (!en || en.hp <= 0 || !en.isColossalTitan) continue;
        const bmx = Math.floor(toMx(en.x / TILE_SIZE));
        const bmy = Math.floor(toMy(en.y / TILE_SIZE));
        if (!inMini(bmx, bmy)) continue;
        const blink = Math.floor((game.elapsed || 0) * 4) % 2 === 0;
        mctx.fillStyle = '#090e16';
        mctx.fillRect(bmx - 5, bmy - 5, 10, 10);
        mctx.fillStyle = blink ? '#ef4444' : '#f97316';
        mctx.fillRect(bmx - 4, bmy - 4, 8, 8);
        mctx.fillStyle = '#fef08a';
        mctx.fillRect(bmx - 1, bmy - 1, 2, 2);
      }
    }
    // 灵兽、游商、敌人、Boss、门人、物流无人机、主角点
    for (const b of (game.beasts || [])) {
      if (b.hp <= 0) continue;
      if (game.activeLayer !== 'surface' && !b.tamed) continue;
      if (!b.tamed && Math.hypot(b.x - game.player.x, b.y - game.player.y) >
          TILE_SIZE * (b.speciesId === game.ui?._trackedSpecies ? 16 : 9)) continue;
      const mx = Math.floor(toMx(b.x / TILE_SIZE));
      const my = Math.floor(toMy(b.y / TILE_SIZE));
      if (!inMini(mx, my)) continue;
      mctx.fillStyle = b.tamed ? '#38f9d7' : '#c084fc';
      mctx.fillRect(mx - 1, my - 1, 3, 3);
    }
    if (Array.isArray(game.merchants) && game.activeLayer === 'surface') {
      for (const m of game.merchants) {
        if (!m || typeof m !== 'object' || !Number.isFinite(m.x) || !Number.isFinite(m.y)) continue;
        const mx = Math.floor(toMx(m.x / TILE_SIZE));
        const my = Math.floor(toMy(m.y / TILE_SIZE));
        if (!inMini(mx, my)) continue;
        mctx.fillStyle = '#facc15';
        mctx.fillRect(mx - 2, my - 2, 4, 4);
      }
    }
    for (const en of (currentEnemies || [])) {
      if (en.hp <= 0) continue;
      const mx = Math.floor(toMx(en.x / TILE_SIZE));
      const my = Math.floor(toMy(en.y / TILE_SIZE));
      if (!inMini(mx, my)) continue;
      mctx.fillStyle = en.isBoss ? '#ff0055' : '#ef4444';
      const sz = en.isBoss ? 5 : 3;
      mctx.fillRect(Math.floor(mx - sz / 2), Math.floor(my - sz / 2), sz, sz);
    }
    for (const d of (game.disciples || [])) {
      if (d._podLanding) continue;
      if (!isDiscipleVisibleOnLayer(d, game.activeLayer)) continue;
      const mx = Math.floor(toMx(d.x / TILE_SIZE));
      const my = Math.floor(toMy(d.y / TILE_SIZE));
      if (!inMini(mx, my)) continue;
      mctx.fillStyle = '#69db7c';
      mctx.fillRect(mx - 1, my - 1, 3, 3);
    }
    if (game.activeLayer === 'surface' && Array.isArray(game.logisticsDrones)) {
      mctx.fillStyle = '#38f9d7';
      for (const dr of game.logisticsDrones) {
        const mx = Math.floor(toMx(dr.x / TILE_SIZE));
        const my = Math.floor(toMy(dr.y / TILE_SIZE));
        if (!inMini(mx, my)) continue;
        mctx.fillRect(mx - 1, my - 1, 2, 2);
      }
    }

    // 主角亮点（带暗边，无限雷达中居中极度清晰）
    const pmx = Math.floor(toMx(p.x / TILE_SIZE));
    const pmy = Math.floor(toMy(p.y / TILE_SIZE));
    if (inMini(pmx, pmy)) {
      mctx.fillStyle = '#090e16';
      mctx.fillRect(pmx - 3, pmy - 3, 7, 7);
      mctx.fillStyle = '#ffffff';
      mctx.fillRect(pmx - 2, pmy - 2, 5, 5);
    }

    // 无限模式：离开宗门 > 35 格时，在小地图边缘绘制闪烁鎏金「归宗罗盘指针」+ 距宗门格数！
    if (isInf) {
      const pTx = p.x / TILE_SIZE;
      const pTy = p.y / TILE_SIZE;
      const dxH = homeTx - pTx;
      const dyH = homeTy - pTy;
      const distHome = Math.round(Math.hypot(dxH, dyH));
      if (distHome > 35) {
        const ang = Math.atan2(dyH, dxH);
        const radX = mw / 2 - 11;
        const radY = (mh - 14) / 2 - 10;
        const cx = mw / 2;
        const cy = (mh - 14) / 2;
        const ax = Math.max(10, Math.min(mw - 10, cx + Math.cos(ang) * radX));
        const ay = Math.max(10, Math.min(mh - 22, cy + Math.sin(ang) * radY));

        mctx.save();
        mctx.translate(ax, ay);
        mctx.rotate(ang);
        // 鎏金罗盘三角箭头（带深色描边与高光芯）
        mctx.fillStyle = '#090e16';
        mctx.beginPath();
        mctx.moveTo(8, 0);
        mctx.lineTo(-5, -6);
        mctx.lineTo(-3, 0);
        mctx.lineTo(-5, 6);
        mctx.closePath();
        mctx.fill();
        mctx.fillStyle = '#facc15';
        mctx.beginPath();
        mctx.moveTo(6, 0);
        mctx.lineTo(-4, -4.5);
        mctx.lineTo(-2, 0);
        mctx.lineTo(-4, 4.5);
        mctx.closePath();
        mctx.fill();
        mctx.fillStyle = '#ffffff';
        mctx.fillRect(1, -1, 3, 2);
        mctx.restore();

        // 底部半透「距宗门 N格」距离牌（0 系统 Emoji！）
        const distTxt = `距宗门 ${distHome}格`;
        mctx.font = 'bold 10px Microsoft YaHei';
        mctx.textAlign = 'center';
        const tw = Math.ceil(mctx.measureText(distTxt).width) + 12;
        const bx = Math.floor((mw - tw) / 2);
        const by = mh - 16;
        mctx.fillStyle = 'rgba(18, 13, 10, 0.88)';
        mctx.fillRect(bx, by, tw, 14);
        mctx.strokeStyle = '#d9a441';
        mctx.lineWidth = 1;
        mctx.strokeRect(bx + 0.5, by + 0.5, tw - 1, 13);
        mctx.fillStyle = '#fef08a';
        mctx.fillText(distTxt, Math.floor(mw / 2), by + 11);
      }
    }
  }

  // ===== 自动灵阵门友军感应判断 =====
  _isAutoDoorOpen(game, b, cx, cy) {
    if (b.isOpen) return true;
    const p = game.player;
    if (p && Math.hypot(p.x - cx, p.y - cy) < 46) return true;
    for (const d of (game.disciples || [])) {
      if (isDiscipleVisibleOnLayer(d, game.activeLayer) && Math.hypot(d.x - cx, d.y - cy) < 44) return true;
    }
    for (const bs of (game.beasts || [])) {
      if (bs.hp > 0 && bs.tamed && Math.hypot(bs.x - cx, bs.y - cy) < 44) return true;
    }
    return false;
  }

  // ===== 深空虚空攻城：星海星云视差背景（预烘焙星云与深空底图，0 createRadialGradient！） =====
  _renderDeepSpaceBackdrop(ctx, W, H, cam, elapsed) {
    ctx.save();
    if (this._glowSprites?.spaceBg) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this._glowSprites.spaceBg, 0, 0, W, H);
    } else {
      ctx.fillStyle = '#070514';
      ctx.fillRect(0, 0, W, H);
    }

    // 三团柔和视差星云辉光
    const nebulae = [
      { ox: 0.24, oy: 0.30, r: 230, key: 'sovereignPurple', a: 0.16, par: 0.08 },
      { ox: 0.74, oy: 0.26, r: 210, key: 'jadeCyan', a: 0.13, par: 0.11 },
      { ox: 0.52, oy: 0.76, r: 260, key: 'sovereignPurple', a: 0.12, par: 0.06 },
    ];
    for (const n of nebulae) {
      const nx = ((W * n.ox - cam.x * n.par) % (W + 300) + W + 300) % (W + 300) - 150;
      const ny = ((H * n.oy - cam.y * n.par) % (H + 260) + H + 260) % (H + 260) - 130;
      this._drawGlowTex(ctx, n.key, nx, ny, n.r, n.a, false);
    }

    // 115 颗双层视差闪烁繁星
    for (const st of this._spaceStars) {
      const sx = (((st.x - cam.x * st.par) % W) + W) % W;
      const sy = (((st.y - cam.y * st.par) % H) + H) % H;
      const tw = 0.35 + 0.65 * Math.sin(elapsed * st.spd + st.phase);
      ctx.globalAlpha = tw;
      ctx.fillStyle = st.col;
      if (st.sz === 3) {
        ctx.fillRect(Math.floor(sx - 1), Math.floor(sy), 3, 1);
        ctx.fillRect(Math.floor(sx), Math.floor(sy - 1), 1, 3);
      } else {
        ctx.fillRect(Math.floor(sx), Math.floor(sy), st.sz, st.sz);
      }
    }
    ctx.restore();
  }

  // ===== 主角疾风身法与 Space 灵气闪避翻滚青金残影 (game.afterimages + player.dashTrail) =====
  _renderAfterimages(ctx, game) {
    const spr = this.sprites.units.player;
    if (!spr) return;
    ctx.save();
    const listA = Array.isArray(game.afterimages) ? game.afterimages : [];
    for (let i = 0; i < listA.length; i++) {
      const ai = listA[i];
      if (!ai || ai.life <= 0) continue;
      const maxLife = Math.max(0.05, ai.maxLife || 0.28);
      const ratio = Math.max(0, Math.min(1, ai.life / maxLife));
      const tint = ai.color || (i % 2 === 0 ? '#38f9d7' : '#e9c46a');
      const faceLeft = ai.faceLeft !== undefined ? !!ai.faceLeft : Math.cos(ai.facing || 0) < -0.15;
      const tilt = ai.tilt !== undefined ? ai.tilt : (faceLeft ? -0.16 : 0.16);
      ctx.save();
      ctx.translate(Math.floor(ai.x), Math.floor(ai.y + 10));
      ctx.rotate(tilt);
      ctx.scale((faceLeft ? -1 : 1) * 1.08, 0.94);
      this._drawHitFlashSprite(ctx, spr, -13, -34, 26, 34, tint, ratio * 0.62);
      ctx.restore();
    }
    // v3.1 Space 无敌帧灵气闪避翻滚专属青色残影队列 (player.dashTrail[])
    const trail = Array.isArray(game.player?.dashTrail) ? game.player.dashTrail : [];
    for (let i = 0; i < trail.length; i++) {
      const dtPt = trail[i];
      if (!dtPt || !Number.isFinite(dtPt.x) || !Number.isFinite(dtPt.y)) continue;
      const maxL = Math.max(0.05, dtPt.maxLife || 0.26);
      const ratio = Number.isFinite(dtPt.alpha)
        ? Math.max(0, Math.min(1, dtPt.alpha))
        : (Number.isFinite(dtPt.life) ? Math.max(0, Math.min(1, dtPt.life / maxL)) : ((i + 1) / (trail.length + 1)));
      if (ratio <= 0.02) continue;
      const faceLeft = dtPt.faceLeft !== undefined ? !!dtPt.faceLeft : Math.cos(dtPt.facing ?? game.player?.facing ?? 0) < -0.15;
      const tint = i % 2 === 0 ? '#38f9d7' : '#67e8f9';
      ctx.save();
      ctx.translate(Math.floor(dtPt.x), Math.floor(dtPt.y + 10));
      ctx.rotate(faceLeft ? -0.22 : 0.22);
      ctx.scale((faceLeft ? -1 : 1) * 1.14, 0.90);
      this._drawHitFlashSprite(ctx, spr, -13, -34, 26, 34, tint, ratio * 0.68);
      ctx.restore();
    }
    ctx.restore();
  }

  // ===== 灵能物流无人机编队（高空巡航 + 尾迹 + 12×12 搬运道具图标）=====
  _renderLogisticsDrones(ctx, game, elapsed, lightSources) {
    const dFrame = Math.floor(elapsed * 12) % 4;
    const dSpr = this.sprites.units[`drone_${dFrame}`] || this.sprites.units.drone;
    if (!dSpr) return;

    ctx.save();
    for (let i = 0; i < game.logisticsDrones.length; i++) {
      const dr = game.logisticsDrones[i];
      if (!dr) continue;
      const hover = Math.sin(elapsed * 7.5 + i * 1.9) * 2.5;
      const alt = dr.altitude ?? 14;
      const dx = dr.x;
      const dy = dr.y - alt + hover;

      // 地面高空投影阴影
      this._drawPixelShadow(ctx, dx, dr.y + 8, 12, 4);

      // 青玉推进尾焰拖尾（根据飞行速度反向绘制 3 颗渐隐光点）
      const vx = dr.vx || 0;
      const vy = dr.vy || 0;
      const spd = Math.hypot(vx, vy);
      if (spd > 6) {
        const nx = -vx / spd, ny = -vy / spd;
        for (let t = 1; t <= 3; t++) {
          ctx.fillStyle = t === 1 ? 'rgba(56, 249, 215, 0.72)' : 'rgba(56, 189, 248, 0.36)';
          ctx.fillRect(Math.floor(dx + nx * t * 5) - 1, Math.floor(dy + ny * t * 5) - 1, 3 - Math.floor(t / 2), 3 - Math.floor(t / 2));
        }
      }

      // 携载物品（12×12 迷你像素图标 + 牵引青光丝，兼容 carryItem / carrying / item）
      const cargo = dr.carryItem || dr.carrying || dr.item || dr.cargo ||
        (dr.workshopTrip?.stage===1 ? dr.workshopTrip.item : null);
      if (cargo) {
        const sling = this.sprites.units.drone_sling;
        if (sling) ctx.drawImage(sling,Math.floor(dx - 10),Math.floor(dy + 5),20,18);
        const iSpr = this.sprites.items[cargo] || this.sprites.items.iron_ore;
        if (iSpr) {
          ctx.drawImage(iSpr, Math.floor(dx - 7), Math.floor(dy + 7), 14, 14);
        }
        if ((dr.carryCount || 1) > 1) {
          ctx.fillStyle = '#090e16';
          ctx.fillRect(Math.floor(dx + 3), Math.floor(dy + 14), 8, 8);
          ctx.font = 'bold 7px monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#fef08a';
          ctx.fillText(String(Math.min(99, dr.carryCount)), Math.floor(dx + 7), Math.floor(dy + 20));
        }
      }

      // 无人机本体 (16×16 -> 18×18)
      ctx.drawImage(dSpr, Math.floor(dx - 15), Math.floor(dy - 10), 30, 19);
      lightSources.push({ x: dx, y: dy, r: 44, color: 'rgba(56,249,215,0.14)' });
    }
    ctx.restore();
  }

  // ===== 生机自然活景（春夏白日彩蝶 / 秋日飘枫，世界坐标零分配）=====
  _renderLivingNatureWorld(ctx, game, world, minTx, maxTx, minTy, maxTy, elapsed, dt) {
    const seasonIdx = game.seasonIdx || 0;
    const tod = game.timeOfDay ?? 10;
    const viewMinX = minTx * TILE_SIZE;
    const viewMaxX = (maxTx + 1) * TILE_SIZE;
    const viewMinY = minTy * TILE_SIZE;
    const viewMaxY = (maxTy + 1) * TILE_SIZE;
    const spanX = Math.max(128, viewMaxX - viewMinX);
    const spanY = Math.max(128, viewMaxY - viewMinY);

    // 1) 春夏白日翩跹彩蝶（未下大雨时）
    if ((seasonIdx === 0 || seasonIdx === 1) && tod >= 6.5 && tod < 17.5 && !game.weather?.rain) {
      ctx.save();
      for (const bf of this._butterflies) {
        if (!bf.init || bf.wx < viewMinX - 80 || bf.wx > viewMaxX + 80 || bf.wy < viewMinY - 80 || bf.wy > viewMaxY + 80) {
          bf.wx = viewMinX + Math.random() * spanX;
          bf.wy = viewMinY + Math.random() * spanY;
          bf.init = true;
        }
        bf.turnT -= dt;
        if (bf.turnT <= 0) {
          bf.turnT = 1.2 + Math.random() * 1.8;
          const a = Math.random() * Math.PI * 2;
          const spd = 14 + Math.random() * 16;
          bf.vx = Math.cos(a) * spd;
          bf.vy = Math.sin(a) * spd * 0.7;
        }
        bf.wx += bf.vx * dt;
        bf.wy += (bf.vy + Math.sin(elapsed * 6 + bf.phase) * 9) * dt;

        const bx = Math.floor(bf.wx);
        const by = Math.floor(bf.wy);
        const open = Math.sin(elapsed * 15 + bf.phase) > 0;
        ctx.fillStyle = '#1e1b18';
        ctx.fillRect(bx, by, 1, 2); // 蝶身
        ctx.fillStyle = bf.c1;
        if (open) {
          ctx.fillRect(bx - 2, by - 1, 2, 3);
          ctx.fillRect(bx + 1, by - 1, 2, 3);
          ctx.fillStyle = bf.c2;
          ctx.fillRect(bx - 2, by - 1, 1, 1);
          ctx.fillRect(bx + 2, by - 1, 1, 1);
        } else {
          ctx.fillRect(bx - 1, by - 2, 1, 3);
          ctx.fillRect(bx + 1, by - 2, 1, 3);
        }
      }
      ctx.restore();
    }

    // 2) 秋日漫天飘落枫叶
    if (seasonIdx === 2) {
      ctx.save();
      for (const lf of this._autumnLeaves) {
        if (!lf.init || lf.wx < viewMinX - 60 || lf.wx > viewMaxX + 90 || lf.wy > viewMaxY + 60 || lf.wy < viewMinY - 90) {
          lf.wx = viewMinX + Math.random() * (spanX + 80);
          lf.wy = viewMinY - 12 + Math.random() * spanY * 0.45;
          lf.init = true;
        }
        lf.wx += (lf.vx + Math.sin(elapsed * 2.4 + lf.phase) * 14) * dt;
        lf.wy += (lf.vy + Math.cos(elapsed * 3.1 + lf.phase) * 6) * dt;
        const lx = Math.floor(lf.wx);
        const ly = Math.floor(lf.wy);
        const flip = Math.sin(elapsed * 7 + lf.phase) >= 0;
        ctx.fillStyle = lf.col;
        ctx.fillRect(lx, ly, flip ? 4 : 2, flip ? 2 : 4);
        ctx.fillStyle = '#fde68a';
        ctx.fillRect(lx + (flip ? 1 : 0), ly, 1, 1);
      }
      ctx.restore();
    }
  }

  // ===== 黄昏与静夜金色流萤（依偎河岸与灵竹丛，穿透夜色柔和闪耀！）=====
  _renderNightFireflies(ctx, game, world, minTx, maxTx, minTy, maxTy, cam, W, H, shakeX, shakeY, elapsed, dt) {
    // 每 ~1.4 秒低开销采样视野内的河流/竹林锚点，零卡顿
    if (elapsed - this._lastFireflyScan > 1.4 || this._fireflyAnchors.length === 0) {
      this._lastFireflyScan = elapsed;
      this._fireflyAnchors.length = 0;
      for (let ty = minTy; ty <= maxTy; ty += 2) {
        for (let tx = minTx; tx <= maxTx; tx += 2) {
          const t = fetchTile(world, tx, ty, false);
          if (!t) continue;
          if (t.ground === 'water' || t.resource?.type === 'bamboo' || t.resource?.type === 'pine') {
            this._fireflyAnchors.push({ x: tx * TILE_SIZE + 16, y: ty * TILE_SIZE + 16 });
            if (this._fireflyAnchors.length >= 40) break;
          }
        }
        if (this._fireflyAnchors.length >= 40) break;
      }
    }

    const zoom = cam.zoom || DEFAULT_CAMERA_ZOOM;
    const viewMinX = minTx * TILE_SIZE;
    const viewMaxX = (maxTx + 1) * TILE_SIZE;
    const viewMinY = minTy * TILE_SIZE;
    const viewMaxY = (maxTy + 1) * TILE_SIZE;

    ctx.save();
    const ffStep = this._a11y?.lowFx ? 2 : 1;
    for (let i = 0; i < this._fireflies.length; i += ffStep) {
      const ff = this._fireflies[i];
      if (!ff.init || ff.wx < viewMinX - 96 || ff.wx > viewMaxX + 96 || ff.wy < viewMinY - 96 || ff.wy > viewMaxY + 96) {
        if (this._fireflyAnchors.length > 0) {
          const anc = this._fireflyAnchors[i % this._fireflyAnchors.length];
          ff.wx = anc.x + (Math.random() - 0.5) * 72;
          ff.wy = anc.y + (Math.random() - 0.5) * 72;
        } else {
          ff.wx = viewMinX + Math.random() * Math.max(128, viewMaxX - viewMinX);
          ff.wy = viewMinY + Math.random() * Math.max(128, viewMaxY - viewMinY);
        }
        ff.init = true;
      }

      const ox = Math.cos(elapsed * ff.driftSpd + ff.phase) * ff.rad;
      const oy = Math.sin(elapsed * ff.driftSpd * 1.3 + ff.phase * 1.7) * (ff.rad * 0.65);
      const sx = (ff.wx + ox - Math.floor(cam.x)) * zoom + Math.floor(W / 2) + shakeX;
      const sy = (ff.wy + oy - Math.floor(cam.y)) * zoom + Math.floor(H / 2) + shakeY;
      if (sx < -12 || sx > W + 12 || sy < -12 || sy > H + 12) continue;

      const glow = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(elapsed * 2.8 + ff.phase * 3.1), 1.6);
      const ix = Math.floor(sx), iy = Math.floor(sy);
      // 暖金荧光外晕
      ctx.globalAlpha = glow * 0.30;
      ctx.fillStyle = ff.warm ? '#facc15' : '#a3e635';
      ctx.fillRect(ix - 3, iy - 3, 7, 7);
      // 明亮萤心
      ctx.globalAlpha = glow * 0.95;
      ctx.fillStyle = ff.warm ? '#fef08a' : '#d9f99d';
      ctx.fillRect(ix - 1, iy - 1, 3, 3);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ix, iy, 1, 1);
    }
    ctx.restore();
  }

  // ===== 河岸篝火 / 聚灵符灯 / 弟子居 / 灵泉仙亭 水面粼粼倒影 =====
  _renderWaterReflection(ctx, game, world, tx, ty, px, py, elapsed, poweredOn) {
    let refCol = null;
    let refCore = null;
    let strength = 0;

    const isInfW = !!world.isInfinite;
    for (let dist = 1; dist <= 2; dist++) {
      const nt = this._getWorldTileDirect(world, tx, ty - dist, isInfW, false);
      const b = nt?.building;
      if (b && !b.blueprint) {
        if (b.id === 'campfire') {
          refCol = '#f97316'; refCore = '#fef08a';
          strength = dist === 1 ? 0.56 : 0.30;
          break;
        }
        if (b.id === 'spirit_lamp' && !b.dormant && poweredOn) {
          refCol = '#22d3ee'; refCore = '#e0f2fe';
          strength = dist === 1 ? 0.54 : 0.28;
          break;
        }
        if (b.id === 'bed_house' || b.id === 'sect_palace' || b.id === 'alchemy_stove') {
          refCol = '#eab308'; refCore = '#fef08a';
          strength = dist === 1 ? 0.42 : 0.22;
          break;
        }
        if (b.id === 'spirit_pillar' && poweredOn) {
          refCol = '#38f9d7'; refCore = '#fde047';
          strength = dist === 1 ? 0.56 : 0.30;
          break;
        }
      }
    }

    // 也支持碧玉灵泉仙亭（jade_pavilion）在水面映出暖金灯笼波光
    if (!refCol && game.activeLayer === 'surface' && Array.isArray(world.landmarks)) {
      for (const lm of world.landmarks) {
        if (lm.id === 'jade_pavilion') {
          const ltx = Math.round(lm.tx ?? (lm.x / TILE_SIZE));
          const lty = Math.round(lm.ty ?? (lm.y / TILE_SIZE));
          if (Math.abs(tx - ltx) <= 1 && ty > lty && ty <= lty + 2) {
            refCol = '#f59e0b'; refCore = '#fef08a';
            strength = ty === lty + 1 ? 0.48 : 0.26;
            break;
          }
        }
      }
    }

    // v2.8 护山八卦大阵临近水域柔和倒映阵纹金光（与大阵激活护盾 1:1 对齐！）
    if (!refCol && game.activeLayer === 'surface' && game.sectFormation) {
      const fm = game.sectFormation;
      const fmOn = !!(fm.active && (fm.shield ?? fm.currentShield ?? 0) > 0);
      if (fmOn) {
        const fcx = fm.centerX ?? ((fm.centerTx ?? world.spawnX ?? 44) * TILE_SIZE + 16);
        const fcy = fm.centerY ?? ((fm.centerTy ?? world.spawnY ?? 44) * TILE_SIZE + 16);
        const fR = fm.radius || fm.shieldRadius || 220;
        const distEye = Math.hypot(px + 16 - fcx, py + 16 - fcy);
        const edgeDelta = Math.abs(distEye - fR);
        if (edgeDelta < 68) {
          const pal = this._getFormationPalette(fm.doctrine);
          const unpoweredScale = fm.powered === false ? 0.55 : 1.0;
          refCol = pal.gold;
          refCore = pal.bright;
          strength = (1 - edgeDelta / 68) * 0.46 * unpoweredScale;
        }
      }
    }
    if (!refCol) return;

    // 夜晚/黄昏倒影更璀璨，白日保持淡淡水光
    const h = game.timeOfDay ?? 10;
    const nightBoost = (h >= 17 || h < 7) ? 1.0 : 0.42;
    const alpha = strength * nightBoost;
    ctx.save();
    for (let s = 0; s < 5; s++) {
      const ry = py + 3 + s * 6;
      const wave = Math.round(Math.sin(elapsed * 4.8 + s * 1.45 + tx * 0.9) * 2.4);
      const barW = Math.max(4, 14 - s * 2);
      ctx.globalAlpha = alpha * (1 - s * 0.14);
      ctx.fillStyle = refCol;
      ctx.fillRect(px + 16 - Math.floor(barW / 2) + wave, ry, barW, 3);
      ctx.globalAlpha = alpha * 0.9 * (1 - s * 0.14);
      ctx.fillStyle = refCore;
      ctx.fillRect(px + 16 - Math.floor(barW / 4) + wave, ry + 1, Math.max(2, Math.floor(barW / 2)), 1);
    }
    ctx.restore();
  }

  // ===== 雪地淡蓝渐隐脚印与雨后泥泞足迹 (game.footprints) =====
  _renderFootprints(ctx, footprints) {
    ctx.save();
    for (const fp of footprints) {
      if (!fp || fp.life <= 0) continue;
      const ratio = Math.max(0, Math.min(1, fp.life / Math.max(0.1, fp.maxLife || 4.5)));
      const fx = Math.floor(fp.x);
      const fy = Math.floor(fp.y + 8);
      if (fp.kind === 'snow') {
        // 冬季雪地淡蓝凹陷渐隐双足印 + 霜白微边
        ctx.globalAlpha = ratio * 0.62;
        ctx.fillStyle = '#60a5fa';
        ctx.fillRect(fx - 4, fy - 1, 3, 2);
        ctx.fillRect(fx + 1, fy + 1, 3, 2);
        ctx.globalAlpha = ratio * 0.45;
        ctx.fillStyle = '#93c5fd';
        ctx.fillRect(fx - 3, fy, 2, 1);
        ctx.fillRect(fx + 2, fy + 2, 2, 1);
        ctx.globalAlpha = ratio * 0.42;
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(fx - 4, fy - 2, 3, 1);
        ctx.fillRect(fx + 1, fy, 3, 1);
      } else {
        ctx.globalAlpha = ratio * 0.50;
        ctx.fillStyle = '#3b2414';
        ctx.fillRect(fx - 4, fy - 1, 3, 2);
        ctx.fillRect(fx + 1, fy + 1, 3, 2);
      }
    }
    ctx.restore();
  }

  // ===== 工厂机器右上角极简 10×10 诊断徽标 (no_power / no_ore / jammed) =====
  _drawMachineDiagBadge(ctx, bx, by, status, animFrame2, elapsed) {
    const x = Math.floor(bx);
    const y = Math.floor(by);
    const blink = animFrame2 === 0;
    ctx.save();
    // 深色像素外框 (10×10)
    ctx.fillStyle = '#090d14';
    ctx.fillRect(x, y, 10, 10);
    if (status === 'no_power') {
      // 红闪闪电像素图标
      ctx.fillStyle = blink ? '#dc2626' : '#7f1d1d';
      ctx.fillRect(x + 1, y + 1, 8, 8);
      ctx.fillStyle = blink ? '#fef08a' : '#facc15';
      ctx.fillRect(x + 5, y + 2, 2, 2);
      ctx.fillRect(x + 3, y + 4, 4, 2);
      ctx.fillRect(x + 4, y + 6, 2, 2);
    } else if (status === 'no_ore') {
      // 琥珀矿镐叹号徽标
      ctx.fillStyle = '#b45309';
      ctx.fillRect(x + 1, y + 1, 8, 8);
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(x + 2, y + 2, 4, 1); // 迷你矿镐头
      ctx.fillRect(x + 3, y + 3, 2, 4); // 镐柄
      ctx.fillStyle = blink ? '#ffffff' : '#fde047';
      ctx.fillRect(x + 7, y + 2, 1, 4); // 叹号
      ctx.fillRect(x + 7, y + 7, 1, 1);
    } else if (status === 'jammed') {
      // 橙色堵塞三角徽标
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(x + 4, y + 1, 2, 2);
      ctx.fillRect(x + 3, y + 3, 4, 2);
      ctx.fillRect(x + 2, y + 5, 6, 2);
      ctx.fillRect(x + 1, y + 7, 8, 2);
      ctx.fillStyle = blink ? '#ffffff' : '#fef08a';
      ctx.fillRect(x + 4, y + 3, 2, 3);
      ctx.fillRect(x + 4, y + 7, 2, 1);
    }
    ctx.restore();
  }

  // ===== 黄金 180 秒引导：废墟在视野外时在画布边缘绘制极简国风金色菱形方向指针 =====
  _renderTutorialRuinPointer(ctx, game, world, cam, W, H, elapsed) {
    const p = game.player;
    if (!p) return;
    // 每 0.85s 刷新一次最近未搜刮废墟坐标（零卡顿）
    if (elapsed - this._lastRuinScan > 0.85 || !this._cachedTutorialRuin) {
      this._lastRuinScan = elapsed;
      let best = null;
      let bestD = Infinity;
      const sx0 = world.spawnX ?? 44;
      const sy0 = world.spawnY ?? 44;
      const pTx = Math.floor(p.x / TILE_SIZE);
      const pTy = Math.floor(p.y / TILE_SIZE);
      // 优先扫出生点东侧与玩家周围已加载区域
      const scanMinX = Math.min(pTx - 28, sx0 - 8);
      const scanMaxX = Math.max(pTx + 28, sx0 + 36);
      const scanMinY = Math.min(pTy - 24, sy0 - 18);
      const scanMaxY = Math.max(pTy + 24, sy0 + 18);
      for (let ty = scanMinY; ty <= scanMaxY; ty++) {
        for (let tx = scanMinX; tx <= scanMaxX; tx++) {
          const t = fetchTile(world, tx, ty, false);
          if (!t?.ruin || t.ruin.looted) continue;
          const d = Math.hypot(tx - pTx, ty - pTy);
          if (d < bestD) { bestD = d; best = { tx, ty }; }
        }
      }
      this._cachedTutorialRuin = best || { tx: sx0 + 16, ty: sy0 };
    }

    const target = this._cachedTutorialRuin;
    if (!target) return;
    const zoom = cam.zoom || DEFAULT_CAMERA_ZOOM;
    const wx = target.tx * TILE_SIZE + 16;
    const wy = target.ty * TILE_SIZE + 16;
    const sx = (wx - Math.floor(cam.x)) * zoom + Math.floor(W / 2);
    const sy = (wy - Math.floor(cam.y)) * zoom + Math.floor(H / 2);

    // 若废墟已在视野内，自动隐藏边缘指针，绝不杂乱！
    if (sx >= 48 && sx <= W - 48 && sy >= 56 && sy <= H - 88) return;

    const distTiles = Math.max(1, Math.round(Math.hypot(wx - p.x, wy - p.y) / TILE_SIZE));
    const ang = Math.atan2(sy - H / 2, sx - W / 2);
    const padX = 72, padTop = 64, padBot = 96;
    const halfBoxW = Math.max(60, W / 2 - padX);
    const halfBoxH = Math.max(60, (H - padTop - padBot) / 2);
    const cosA = Math.cos(ang), sinA = Math.sin(ang);
    const scale = Math.min(
      Math.abs(cosA) > 0.001 ? halfBoxW / Math.abs(cosA) : 9999,
      Math.abs(sinA) > 0.001 ? halfBoxH / Math.abs(sinA) : 9999
    );
    const cx = Math.floor(W / 2 + cosA * scale);
    const cy = Math.floor(padTop + halfBoxH + sinA * scale);

    const arrows = ['东', '东南', '南', '西南', '西', '西北', '北', '东北'];
    const aIdx = posMod(Math.round(ang / (Math.PI / 4)), 8);
    const label = `废墟 ${distTiles}格 ${arrows[aIdx]}`;
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 4.2);

    ctx.save();
    ctx.font = 'bold 11px Microsoft YaHei';
    ctx.textAlign = 'center';
    const pillW = Math.ceil(ctx.measureText(label).width) + 22;
    const pillH = 20;
    const px0 = Math.max(12, Math.min(W - pillW - 12, Math.floor(cx - pillW / 2)));
    const py0 = Math.max(54, Math.min(H - pillH - 86, Math.floor(cy - pillH / 2)));

    // 极简国风深木金边胶囊 + 左侧脉动金色菱形星印
    ctx.fillStyle = 'rgba(22, 16, 12, 0.90)';
    ctx.fillRect(px0, py0, pillW, pillH);
    ctx.strokeStyle = `rgba(233, 196, 106, ${(0.72 + pulse * 0.28).toFixed(2)})`;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(px0 + 0.5, py0 + 0.5, pillW - 1, pillH - 1);

    // 左侧国风金色像素菱形指针饰
    const dx = px0 + 9, dy = py0 + 10;
    ctx.fillStyle = '#facc15';
    ctx.fillRect(dx - 3, dy - 1, 7, 3);
    ctx.fillRect(dx - 1, dy - 3, 3, 7);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(dx, dy, 1, 1);

    ctx.fillStyle = '#fef08a';
    ctx.fillText(label, px0 + Math.floor((pillW + 10) / 2), py0 + 14);
    ctx.restore();
  }

  // ===== 六大势力攻城战场专属主题粒子氛围 (world.siegeTheme) =====
  _renderSiegeThemeAmbient(ctx, world, minTx, maxTx, minTy, maxTy, elapsed, dt) {
    const theme = world.siegeTheme;
    const viewMinX = minTx * TILE_SIZE;
    const viewMaxX = (maxTx + 1) * TILE_SIZE;
    const viewMinY = minTy * TILE_SIZE;
    const viewMaxY = (maxTy + 1) * TILE_SIZE;
    const spanX = Math.max(128, viewMaxX - viewMinX);
    const spanY = Math.max(128, viewMaxY - viewMinY);

    ctx.save();
    const ambStep = this._a11y?.lowFx ? 2 : 1;
    for (let i = 0; i < this._siegeAmbient.length; i += ambStep) {
      const pt = this._siegeAmbient[i];
      if (!pt.init || pt.wx < viewMinX - 50 || pt.wx > viewMaxX + 50 || pt.wy < viewMinY - 50 || pt.wy > viewMaxY + 50) {
        pt.wx = viewMinX + Math.random() * spanX;
        pt.wy = viewMinY + Math.random() * spanY;
        pt.init = true;
      }

      if (theme === 'corp') {
        // 赤炎重工堡：翻腾上升的熔炉火屑火星
        pt.wx += (Math.sin(elapsed * 2.5 + pt.phase) * 18 - 10) * dt;
        pt.wy -= (22 + (i % 5) * 6) * dt;
        ctx.fillStyle = i % 3 === 0 ? '#fef08a' : i % 2 === 0 ? '#f97316' : '#ef4444';
        ctx.globalAlpha = 0.45 + 0.45 * Math.sin(elapsed * 7 + pt.phase);
        ctx.fillRect(Math.floor(pt.wx), Math.floor(pt.wy), pt.sz, pt.sz);
      } else if (theme === 'undead') {
        // 白骨尸煞坛：诡谲浮动的紫绿幽冥鬼火
        pt.wx += Math.cos(elapsed * 1.4 + pt.phase) * 14 * dt;
        pt.wy += (Math.sin(elapsed * 2.0 + pt.phase) * 10 - 8) * dt;
        const g = 0.35 + 0.55 * Math.sin(elapsed * 4 + pt.phase);
        ctx.globalAlpha = g * 0.45;
        ctx.fillStyle = i % 2 === 0 ? '#a855f7' : '#84cc16';
        ctx.fillRect(Math.floor(pt.wx - 2), Math.floor(pt.wy - 2), pt.sz + 3, pt.sz + 3);
        ctx.globalAlpha = g;
        ctx.fillStyle = i % 2 === 0 ? '#e9d5ff' : '#d9f99d';
        ctx.fillRect(Math.floor(pt.wx), Math.floor(pt.wy), pt.sz, pt.sz);
      } else if (theme === 'sword') {
        // 玄天剑城：飘逸飞舞的青白霜雪剑芒微尘
        pt.wx += (-24 + Math.sin(elapsed * 3 + pt.phase) * 12) * dt;
        pt.wy += (14 + (i % 4) * 4) * dt;
        ctx.globalAlpha = 0.5 + 0.4 * Math.sin(elapsed * 6 + pt.phase);
        ctx.fillStyle = i % 3 === 0 ? '#38f9d7' : '#e0f2fe';
        ctx.fillRect(Math.floor(pt.wx), Math.floor(pt.wy), i % 4 === 0 ? 5 : 2, 2);
      } else if (theme === 'mojia' || theme === 'tianting') {
        // 墨家天工城 / 赛博南天门：电弧金青机巧火花与数据星流
        pt.wx += (Math.sin(elapsed * 4 + pt.phase) * 12) * dt;
        pt.wy += (theme === 'tianting' ? 28 : -16) * dt;
        ctx.globalAlpha = 0.4 + 0.55 * Math.abs(Math.sin(elapsed * 9 + pt.phase));
        ctx.fillStyle = theme === 'tianting'
          ? (i % 2 === 0 ? '#38f9d7' : '#c084fc')
          : (i % 2 === 0 ? '#facc15' : '#38bdf8');
        ctx.fillRect(Math.floor(pt.wx), Math.floor(pt.wy), 2, theme === 'tianting' ? 5 : 2);
      } else {
        // 青云商镇：暖金灯火微尘与红绸花瓣
        pt.wx += (Math.sin(elapsed * 1.8 + pt.phase) * 14 + 8) * dt;
        pt.wy -= (10 + (i % 3) * 4) * dt;
        ctx.globalAlpha = 0.45 + 0.4 * Math.sin(elapsed * 4 + pt.phase);
        ctx.fillStyle = i % 3 === 0 ? '#fb7185' : '#fde047';
        ctx.fillRect(Math.floor(pt.wx), Math.floor(pt.wy), pt.sz, pt.sz);
      }
    }
    ctx.restore();
  }

  // ===== v2.5 水下缓慢游动的红金锦鲤剪影（呼应垂钓灵泉，严格限定在水域中游曳！）=====
  _renderUnderwaterKoi(ctx, world, minTx, maxTx, minTy, maxTy, elapsed, dt) {
    if (elapsed - this._lastKoiScan > 1.8 || this._koiAnchors.length === 0) {
      this._lastKoiScan = elapsed;
      this._koiAnchors.length = 0;
      for (let ty = minTy; ty <= maxTy; ty += 2) {
        for (let tx = minTx; tx <= maxTx; tx += 2) {
          const t = fetchTile(world, tx, ty, false);
          if (t && t.ground === 'water' && !t.isBridge) {
            this._koiAnchors.push({ x: tx * TILE_SIZE + 16, y: ty * TILE_SIZE + 16 });
            if (this._koiAnchors.length >= 28) break;
          }
        }
        if (this._koiAnchors.length >= 28) break;
      }
    }
    if (this._koiAnchors.length === 0) return;

    const viewMinX = minTx * TILE_SIZE - 48;
    const viewMaxX = (maxTx + 1) * TILE_SIZE + 48;
    const viewMinY = minTy * TILE_SIZE - 48;
    const viewMaxY = (maxTy + 1) * TILE_SIZE + 48;

    ctx.save();
    for (let i = 0; i < this._waterKoi.length; i++) {
      const k = this._waterKoi[i];
      const curTile = k.init ? fetchTile(world, Math.floor(k.wx / TILE_SIZE), Math.floor(k.wy / TILE_SIZE), false) : null;
      if (!k.init || !curTile || curTile.ground !== 'water' || k.wx < viewMinX || k.wx > viewMaxX || k.wy < viewMinY || k.wy > viewMaxY) {
        const anc = this._koiAnchors[i % this._koiAnchors.length];
        k.wx = anc.x + (Math.random() - 0.5) * 14;
        k.wy = anc.y + (Math.random() - 0.5) * 14;
        k.ang = Math.random() * Math.PI * 2;
        k.init = true;
      }

      k.turnT -= dt;
      if (k.turnT <= 0) {
        k.turnT = 1.4 + Math.random() * 2.2;
        k.ang += (Math.random() - 0.5) * 1.4;
      }
      const nx = k.wx + Math.cos(k.ang) * k.spd * dt;
      const ny = k.wy + Math.sin(k.ang) * k.spd * dt;
      const nextTile = fetchTile(world, Math.floor(nx / TILE_SIZE), Math.floor(ny / TILE_SIZE), false);
      if (nextTile && nextTile.ground === 'water' && !nextTile.isBridge) {
        k.wx = nx;
        k.wy = ny;
      } else {
        k.ang += Math.PI * 0.8 + (Math.random() - 0.5) * 0.6;
      }

      ctx.save();
      ctx.translate(Math.floor(k.wx), Math.floor(k.wy));
      ctx.rotate(k.ang);
      const wag = Math.round(Math.sin(elapsed * 7 + k.phase) * 1.2);
      // 半透水下锦鲤暗影 + 红金身段 + 摆动尾鳍
      ctx.globalAlpha = 0.58;
      ctx.fillStyle = k.gold ? '#f59e0b' : '#dc2626';
      ctx.fillRect(-3, -1, 6, 3);
      ctx.fillStyle = k.gold ? '#fef08a' : '#fb923c';
      ctx.fillRect(0, -1, 3, 2);
      ctx.fillStyle = k.gold ? '#fde047' : '#f87171';
      ctx.fillRect(-6, wag - 1, 3, 2);
      // 偶尔激起一星浅青水面微光点
      if (Math.sin(elapsed * 3.5 + k.phase) > 0.88) {
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = '#bae6fd';
        ctx.fillRect(3, -2, 2, 1);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  // ===== v2.5 晴日飞翔白鹤（带地面斜影）与极淡半透明漂浮云影 =====
  _renderSkyCranesAndClouds(ctx, game, minTx, maxTx, minTy, maxTy, elapsed, dt) {
    const tod = game.timeOfDay ?? 10;
    if (tod < 6.2 || tod > 18.2 || game.weather?.rain || game.weather?.snow) return;

    const viewMinX = minTx * TILE_SIZE;
    const viewMaxX = (maxTx + 1) * TILE_SIZE;
    const viewMinY = minTy * TILE_SIZE;
    const viewMaxY = (maxTy + 1) * TILE_SIZE;
    const spanX = Math.max(256, viewMaxX - viewMinX);
    const spanY = Math.max(256, viewMaxY - viewMinY);

    ctx.save();
    // 1) 极淡半透明漂浮云影（拉开俯视角大世界纵深感！）
    ctx.fillStyle = 'rgba(10, 20, 32, 0.085)';
    for (const cl of this._clouds) {
      if (!cl.init || cl.wx < viewMinX - 240 || cl.wx > viewMaxX + 240 || cl.wy < viewMinY - 180 || cl.wy > viewMaxY + 180) {
        cl.wx = viewMinX - 120 + Math.random() * (spanX + 160);
        cl.wy = viewMinY + Math.random() * spanY;
        cl.init = true;
      }
      cl.wx += cl.vx * dt;
      cl.wy += cl.vy * dt;
      const cx = Math.floor(cl.wx), cy = Math.floor(cl.wy);
      ctx.beginPath();
      ctx.ellipse(cx, cy, cl.rx, cl.ry, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + cl.rx * 0.45, cy - cl.ry * 0.25, cl.rx * 0.62, cl.ry * 0.72, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - cl.rx * 0.42, cy + cl.ry * 0.18, cl.rx * 0.55, cl.ry * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2) 偶尔掠过天际的振翅像素白鹤群（人字阵 + 地面淡淡斜影！）
    for (const fl of this._cranes) {
      if (!fl.active) {
        fl.cooldown -= dt;
        if (fl.cooldown <= 0) {
          fl.active = true;
          fl.wx = viewMinX - 70;
          fl.wy = viewMinY + spanY * (0.2 + Math.random() * 0.55);
          fl.vy = (Math.random() - 0.5) * 18;
        }
        continue;
      }
      fl.wx += fl.vx * dt;
      fl.wy += fl.vy * dt;
      if (fl.wx > viewMaxX + 140 || fl.wy < viewMinY - 120 || fl.wy > viewMaxY + 120) {
        fl.active = false;
        fl.cooldown = 10 + Math.random() * 14;
        continue;
      }

      for (let j = 0; j < fl.count; j++) {
        const bx = Math.floor(fl.wx - j * 22);
        const by = Math.floor(fl.wy + (j === 0 ? 0 : (j % 2 === 1 ? -1 : 1) * Math.ceil(j / 2) * 14));
        const flap = Math.sin(elapsed * 6.8 + fl.phase + j * 1.15);
        const wingUp = flap > 0.22;
        const wingDn = flap < -0.22;

        // 柔和地面高空椭圆淡影（偏移 +34, +46，极具晴空纵深感）
        ctx.fillStyle = 'rgba(10, 20, 26, 0.14)';
        ctx.beginPath();
        ctx.ellipse(bx + 34, by + 46, 5.5, 2.2, 0, 0, Math.PI * 2);
        ctx.fill();

        // 2× HD 宋风丹顶仙鹤（修长脖颈、金喙、朱红丹顶、墨羽尾翎与弧形振翅！）
        ctx.save();
        ctx.translate(bx, by);
        ctx.scale(0.5, 0.5);
        // 纤细后伸双足与墨黑尾羽
        ctx.fillStyle = '#252c36';
        ctx.fillRect(-14, 1, 5, 1);
        ctx.fillRect(-13, 3, 4, 1);
        ctx.fillStyle = '#1b222c';
        ctx.fillRect(-10, -1, 5, 4);
        // 优雅流线型雪白鹤身与修长脖颈
        ctx.fillStyle = '#1e2733';
        ctx.fillRect(-7, -2, 16, 6);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(-6, 0, 13, 3);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(-6, -1, 14, 3);
        // 舒展长颈、鹤首、朱红丹顶与尖金喙
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(7, -2, 7, 3);
        ctx.fillRect(13, -3, 3, 3);
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(13, -4, 2, 2); // 丹顶朱冠
        ctx.fillStyle = '#d4a652';
        ctx.fillRect(16, -2, 4, 1); // 修长金喙
        // 三相弧形展翼（白羽主翼 + 墨黑初级飞羽翼尖）
        if (wingUp) {
          ctx.fillStyle = '#cbd5e1';
          ctx.fillRect(-3, -6, 8, 5);
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(-4, -10, 7, 6);
          ctx.fillRect(-6, -13, 5, 4);
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(-8, -14, 4, 3);
          ctx.fillRect(-6, -11, 2, 2);
        } else if (wingDn) {
          ctx.fillStyle = '#cbd5e1';
          ctx.fillRect(-3, 2, 8, 5);
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(-4, 5, 7, 6);
          ctx.fillRect(-6, 10, 5, 4);
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(-8, 12, 4, 3);
          ctx.fillRect(-6, 9, 2, 2);
        } else {
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(-4, -7, 7, 6);
          ctx.fillRect(-4, 2, 7, 6);
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(-7, -8, 4, 3);
          ctx.fillRect(-7, 6, 4, 3);
        }
        ctx.restore();
      }
    }
    ctx.restore();
  }

  // ===== v3.8.0 选中宗门畜牧牌（pen_marker）时的闭合牧场范围高亮（淡淡哑光古铜金虚线，零径向渐变） =====
  _isPenBoundaryTile(tile) {
    if (!tile) return true;
    if (hasMountainRock(tile) || tile.ground === 'ruin_wall' || tile.ground === 'water' || tile.ground === 'lava_moat' || tile.ground === 'poison_moat' || tile.ground === 'void_space') {
      return true;
    }
    const b = tile.building;
    if (b && !b.blueprint) {
      if (b.id === 'pen_marker' || b.id === 'feed_trough' || b.id === 'feeding_trough') return false;
      if (FENCE_CONNECT_IDS.has(b.id) || WALL_CONNECT_IDS.has(b.id)) return true;
      const def = BUILDINGS[b.id];
      if (def?.blocksAnimals === true || def?.solid === true) return true;
    }
    if (tile.buildingPartOf && !tile.buildingPartOf.blueprint) {
      const def = BUILDINGS[tile.buildingPartOf.id];
      if (def?.blocksAnimals === true || def?.solid === true) return true;
    }
    return false;
  }

  _resolveSelectedPenGeometry(game, world, mx, my) {
    const pens = Array.isArray(game.ranch?.pens) ? game.ranch.pens : null;
    const penKey = `${mx},${my}`;
    const penObj = pens ? pens.find(p => p && ((p.tx === mx && p.ty === my) || p.key === penKey)) : null;

    if (penObj && penObj.enclosed === false) {
      return { enclosed: false, tiles: [], edges: [] };
    }

    // 若 ranching.js 已缓存确切闭合区域坐标列表，直接复用并提炼外轮廓边
    const explicitTiles = Array.isArray(penObj?.tiles) ? penObj.tiles
      : (penObj?.tiles instanceof Set ? Array.from(penObj.tiles)
        : (Array.isArray(penObj?.cells) ? penObj.cells
          : (Array.isArray(penObj?.tileKeys) ? penObj.tileKeys : null)));

    const isInf = !!world?.isInfinite;
    const tileSet = new Set();
    const coords = [];

    if (explicitTiles && explicitTiles.length > 0) {
      for (const item of explicitTiles) {
        let tx = NaN, ty = NaN;
        if (typeof item === 'string') {
          const parts = item.split(',');
          tx = Number(parts[0]); ty = Number(parts[1]);
        } else if (Array.isArray(item)) {
          tx = Number(item[0]); ty = Number(item[1]);
        } else if (item && typeof item === 'object') {
          tx = Number(item.tx ?? item.x); ty = Number(item.ty ?? item.y);
        }
        if (Number.isInteger(tx) && Number.isInteger(ty)) {
          const k = `${tx},${ty}`;
          if (!tileSet.has(k)) { tileSet.add(k); coords.push([tx, ty]); }
        }
      }
    } else {
      // 有界洪水填充兜底（上限 400 格，按坐标 + 建筑计数做轻量缓存，不拖慢 120 FPS）
      const bCount = world?._buildingCoords?.size ?? 0;
      const cacheKey = `${mx},${my}:${bCount}:${penObj?.tileCount ?? ''}`;
      if (this._penOverlayCache?.key === cacheKey && this._penOverlayCache?.world === world) {
        return this._penOverlayCache.geo;
      }
      const MAX_PEN_TILES = 400;
      const queue = [[mx, my]];
      tileSet.add(penKey);
      let head = 0;
      let escaped = false;
      while (head < queue.length) {
        const [cx, cy] = queue[head++];
        coords.push([cx, cy]);
        if (coords.length > MAX_PEN_TILES) {
          escaped = true;
          break;
        }
        const nbrs = [[cx, cy - 1], [cx + 1, cy], [cx, cy + 1], [cx - 1, cy]];
        for (let i = 0; i < 4; i++) {
          const nx = nbrs[i][0], ny = nbrs[i][1];
          const nk = `${nx},${ny}`;
          if (tileSet.has(nk)) continue;
          const nt = this._getWorldTileDirect(world, nx, ny, isInf, false);
          if (!nt) { escaped = true; break; }
          if (this._isPenBoundaryTile(nt)) continue;
          tileSet.add(nk);
          queue.push([nx, ny]);
        }
        if (escaped) break;
      }
      if (escaped) {
        const geo = { enclosed: false, tiles: [], edges: [] };
        this._penOverlayCache = { key: cacheKey, world, geo };
        return geo;
      }
    }

    if (coords.length === 0) {
      return { enclosed: false, tiles: [], edges: [] };
    }
    const edges = [];
    for (let i = 0; i < coords.length; i++) {
      const [tx, ty] = coords[i];
      const x0 = tx * TILE_SIZE;
      const y0 = ty * TILE_SIZE;
      if (!tileSet.has(`${tx},${ty - 1}`)) edges.push([x0, y0, x0 + TILE_SIZE, y0]);
      if (!tileSet.has(`${tx + 1},${ty}`)) edges.push([x0 + TILE_SIZE, y0, x0 + TILE_SIZE, y0 + TILE_SIZE]);
      if (!tileSet.has(`${tx},${ty + 1}`)) edges.push([x0, y0 + TILE_SIZE, x0 + TILE_SIZE, y0 + TILE_SIZE]);
      if (!tileSet.has(`${tx - 1},${ty}`)) edges.push([x0, y0, x0, y0 + TILE_SIZE]);
    }
    const geo = { enclosed: true, tiles: coords, edges };
    if (!explicitTiles) {
      const bCount = world?._buildingCoords?.size ?? 0;
      this._penOverlayCache = { key: `${mx},${my}:${bCount}:${penObj?.tileCount ?? ''}`, world, geo };
    }
    return geo;
  }

  _renderSelectedPenOverlay(ctx, game, world, elapsed) {
    if (!world) return;
    const sel = game.colonyHud?.state?.selectedEntity || game.selectedEntity || game.selectedBuilding || null;
    if (!sel) return;
    const isPenMarker = (sel.kind === 'building' && sel.ref?.id === 'pen_marker')
      || sel.id === 'pen_marker'
      || sel.building?.id === 'pen_marker';
    if (!isPenMarker) return;
    const mx = Number(sel.tx ?? sel.x ?? sel.ref?.tx ?? sel.ref?.x);
    const my = Number(sel.ty ?? sel.y ?? sel.ref?.ty ?? sel.ref?.y);
    if (!Number.isInteger(mx) || !Number.isInteger(my)) return;

    const geo = this._resolveSelectedPenGeometry(game, world, mx, my);
    ctx.save();
    if (!geo.enclosed) {
      // 未闭合围栏：在畜牧牌周围绘一枚克制哑光砖红虚线提示环
      const cx = mx * TILE_SIZE + 16;
      const cy = my * TILE_SIZE + 16;
      ctx.strokeStyle = 'rgba(184, 93, 86, 0.78)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(cx, cy, 22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      return;
    }

    // 1) 极轻哑光古铜金闭合牧场铺底（不抢草地与动物视觉）
    ctx.fillStyle = 'rgba(200, 164, 100, 0.085)';
    for (let i = 0; i < geo.tiles.length; i++) {
      const [tx, ty] = geo.tiles[i];
      ctx.fillRect(tx * TILE_SIZE, ty * TILE_SIZE, TILE_SIZE, TILE_SIZE);
    }

    // 2) 外轮廓哑光古铜金虚线边界（#c8a464，清晰标识闭合范围）
    ctx.strokeStyle = 'rgba(200, 164, 100, 0.85)';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([6, 4]);
    ctx.lineDashOffset = -(elapsed * 8) % 10;
    ctx.beginPath();
    for (let i = 0; i < geo.edges.length; i++) {
      const e = geo.edges[i];
      ctx.moveTo(e[0], e[1]);
      ctx.lineTo(e[2], e[3]);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // ===== v3.2.3 国风美术化战斗预警（暗绯紫红渐变能浪走廊 rail / 发光符文地裂法阵 circle·ring / 朱砂墨弧扇斩 cone） =====
  // 彻底消除粗糙矩形紫框 < < < 与生硬红虚线圆的“调试线框感”，在保持 100% 精准战斗范围可读性的同时浑然融入国风墨玉画风！
  _renderTelegraphs(ctx, telegraphs, elapsed) {
    ctx.save();
    for (const tg of telegraphs) {
      if (!tg) continue;
      const total = Math.max(0.1, tg.maxTimer || tg.duration || tg.maxLife || 1.2);
      const rem = Math.max(0, tg.timer ?? tg.life ?? 0);
      const prog = Math.max(0, Math.min(1, 1 - rem / total));
      const urgent = rem < 0.26;
      const rf = !!this._a11y?.reducedFlash;
      const flash = urgent && !rf && (Math.floor(elapsed * 20) % 2 === 0);
      const shape = tg.shape || tg.kind || tg.type || 'circle';
      const isIce = tg.element === 'ice' || tg.color === '#38bdf8' || tg.color === '#7dd3fc';
      const isLightning = shape === 'pillar' || shape === 'lightning' || tg.element === 'lightning' || !!tg.pillar;
      const isAmberRing = shape === 'ring' || shape === 'donut';
      const isCrimsonRail = shape === 'rail' || shape === 'charge' || shape === 'corridor';
      const baseRgb = isIce ? '96, 178, 198'
        : isCrimsonRail ? '159, 18, 57'
        : (isAmberRing || isLightning) ? '217, 119, 6'
        : '185, 28, 28';
      const rimCol = flash ? '#fffbeb'
        : (isIce ? '#a7dce3'
          : isCrimsonRail ? '#fda4af'
          : (isAmberRing || isLightning) ? '#fde68a'
          : '#fca5a5');
      const outerCol = isIce ? '#5ba8b8'
        : isCrimsonRail ? '#be123c'
        : (isAmberRing || isLightning) ? '#d97706'
        : '#dc2626';
      const accentCol = isIce ? '#d4f1f4'
        : isCrimsonRail ? '#f43f5e'
        : (isAmberRing || isLightning) ? '#f59e0b'
        : '#ef4444';

      // 工具：绘制一段墨边衬底 + 符文主色的分段古阵圆弧（告别廉价 setLineDash 虚线！）
      const drawRunicSealRing = (cx, cy, rad, segments, rotSpeed, strokeCol, glowCol, lw = 2.2) => {
        if (!Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(rad) || rad < 4) return;
        const step = (Math.PI * 2) / segments;
        const arcSpan = step * 0.66;
        const rot = elapsed * rotSpeed;
        ctx.lineCap = 'round';
        // 墨晕底框（在草地/雪地/夜色下清晰稳重）
        ctx.strokeStyle = 'rgba(12, 10, 18, 0.72)';
        ctx.lineWidth = lw + 2.4;
        for (let k = 0; k < segments; k++) {
          const a0 = rot + k * step;
          ctx.beginPath();
          ctx.arc(cx, cy, rad, a0, a0 + arcSpan);
          ctx.stroke();
        }
        // 主符文发光弧段
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = lw;
        for (let k = 0; k < segments; k++) {
          const a0 = rot + k * step;
          ctx.beginPath();
          ctx.arc(cx, cy, rad, a0, a0 + arcSpan);
          ctx.stroke();
          // 弧段间隙处嵌一枚精致菱形灵符节点
          const mid = a0 + arcSpan + (step - arcSpan) * 0.5;
          const rx = cx + Math.cos(mid) * rad;
          const ry = cy + Math.sin(mid) * rad;
          ctx.fillStyle = glowCol;
          ctx.beginPath();
          ctx.moveTo(rx, ry - 2.6);
          ctx.lineTo(rx + 2.6, ry);
          ctx.lineTo(rx, ry + 2.6);
          ctx.lineTo(rx - 2.6, ry);
          ctx.closePath();
          ctx.fill();
        }
      };

      if (shape === 'ring' || shape === 'donut') {
        // 琥珀玄金符文震荡阵环 (ring)：预烘焙外凝柔光贴图裁剪 + 分段古阵符弧 + 地裂金纹 + 扩散能浪前沿（0 createRadialGradient！）
        if (!Number.isFinite(tg.x) || !Number.isFinite(tg.y)) continue;
        const r = Math.max(12, tg.radius || tg.r || tg.range || 110);
        const innerR = Math.max(0, Math.min(r - 10, tg.innerRadius || tg.innerR || 0));
        const curR = innerR + (r - innerR) * prog;

        ctx.save();
        ctx.beginPath();
        ctx.arc(tg.x, tg.y, r, 0, Math.PI * 2);
        if (innerR > 0) ctx.arc(tg.x, tg.y, innerR, 0, Math.PI * 2, true);
        ctx.clip(innerR > 0 ? 'evenodd' : 'nonzero');
        this._drawGlowTex(ctx, 'warnAmberRim', tg.x, tg.y, r, 0.34 + prog * 0.24, false);
        this._drawGlowTex(ctx, 'warnWaveGlow', tg.x, tg.y, Math.max(innerR + 4, curR), 0.38 + prog * 0.30, false);
        ctx.restore();

        // 外缘分段符文古阵环（6段柔弧 + 灵符菱点，绝无虚线框感！）
        drawRunicSealRing(tg.x, tg.y, r, 6, 0.42, outerCol, rimCol, urgent ? 2.6 : 2.1);

        if (innerR > 0) {
          drawRunicSealRing(tg.x, tg.y, innerR, 4, -0.55, '#d97706', '#fef08a', 1.5);
        }

        // 亮金推进震波前沿 + 8 向短地裂金纹
        ctx.strokeStyle = rimCol;
        ctx.lineWidth = urgent ? 3.0 : 2.0;
        ctx.beginPath();
        ctx.arc(tg.x, tg.y, Math.max(innerR + 3, curR), 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = flash ? '#fffbeb' : `rgba(251, 191, 36, ${(0.45 + prog * 0.40).toFixed(3)})`;
        ctx.lineWidth = 1.4;
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4 + 0.18;
          const rStart = Math.max(innerR + 3, r - 12 - prog * 6);
          const rMid = r - 5;
          const bend = (k % 2 === 0 ? 0.05 : -0.05);
          ctx.beginPath();
          ctx.moveTo(tg.x + Math.cos(a) * rStart, tg.y + Math.sin(a) * rStart);
          ctx.lineTo(tg.x + Math.cos(a + bend) * rMid, tg.y + Math.sin(a + bend) * rMid);
          ctx.lineTo(tg.x + Math.cos(a) * (r + 2), tg.y + Math.sin(a) * (r + 2));
          ctx.stroke();
        }
      } else if (shape === 'circle' || shape === 'pillar' || shape === 'lightning') {
        // 发光符文地裂阵 (circle / pillar)：预烘焙柔光贴图 + 分段旋转符文环 + 发光地裂纹 + 菱形阵心（0 createRadialGradient！）
        if (!Number.isFinite(tg.x) || !Number.isFinite(tg.y)) continue;
        const r = Math.max(8, tg.radius || tg.r || tg.range || 54);
        if (isLightning) {
          const colW = Math.max(6, Math.round(r * (0.28 + prog * 0.48)));
          const lg = ctx.createLinearGradient(tg.x, tg.y - 260, tg.x, tg.y);
          lg.addColorStop(0, 'rgba(250, 204, 21, 0)');
          lg.addColorStop(0.65, `rgba(245, 158, 11, ${(0.08 + prog * 0.12).toFixed(3)})`);
          lg.addColorStop(1, `rgba(254, 240, 138, ${(0.24 + prog * 0.24).toFixed(3)})`);
          ctx.fillStyle = lg;
          ctx.fillRect(Math.floor(tg.x - colW / 2), Math.floor(tg.y - 260), colW, 260);
        }
        const rimKey = isIce ? 'warnIceRim' : (isLightning ? 'warnAmberRim' : 'warnCrimsonRim');
        const waveKey = isLightning ? 'warnWaveGlow' : 'warnWaveCrimson';
        const curR = Math.max(5, r * prog);
        this._drawGlowTex(ctx, rimKey, tg.x, tg.y, r, 0.36 + prog * 0.24, false);
        this._drawGlowTex(ctx, waveKey, tg.x, tg.y, curR, 0.36 + prog * 0.28, false);

        // 6 条有机地裂符文纹（随充能从阵心向阵缘蔓裂，呈现真正“地裂符阵”质感！）
        const crackLen = Math.max(6, r * (0.35 + prog * 0.58));
        ctx.strokeStyle = flash ? '#fffbeb' : `rgba(${baseRgb}, ${(0.42 + prog * 0.44).toFixed(3)})`;
        ctx.lineWidth = 1.4;
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3 + 0.35;
          const midR = crackLen * 0.54;
          const bend = (k % 2 === 0 ? 0.14 : -0.14);
          ctx.beginPath();
          ctx.moveTo(tg.x + Math.cos(a) * 4, tg.y + Math.sin(a) * 4);
          ctx.lineTo(tg.x + Math.cos(a + bend) * midR, tg.y + Math.sin(a + bend) * midR);
          ctx.lineTo(tg.x + Math.cos(a - bend * 0.4) * crackLen, tg.y + Math.sin(a - bend * 0.4) * crackLen);
          ctx.stroke();
        }

        // 外缘分段旋转古阵符环 + 推进亮弧（彻底替代生硬红虚线圆！）
        drawRunicSealRing(tg.x, tg.y, r, r >= 46 ? 6 : 4, 0.52, outerCol, rimCol, urgent ? 2.5 : 2.0);
        ctx.strokeStyle = rimCol;
        ctx.lineWidth = urgent ? 2.6 : 1.7;
        ctx.beginPath();
        ctx.arc(tg.x, tg.y, curR, 0, Math.PI * 2);
        ctx.stroke();

        // 阵心古印菱形灵纹（替代平庸十字标点）
        const cx0 = tg.x, cy0 = tg.y;
        const dSz = urgent ? 5.5 : 4.2;
        ctx.fillStyle = 'rgba(12, 10, 18, 0.80)';
        ctx.beginPath();
        ctx.moveTo(cx0, cy0 - dSz - 1.5);
        ctx.lineTo(cx0 + dSz + 1.5, cy0);
        ctx.lineTo(cx0, cy0 + dSz + 1.5);
        ctx.lineTo(cx0 - dSz - 1.5, cy0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = rimCol;
        ctx.beginPath();
        ctx.moveTo(cx0, cy0 - dSz);
        ctx.lineTo(cx0 + dSz, cy0);
        ctx.lineTo(cx0, cy0 + dSz);
        ctx.lineTo(cx0 - dSz, cy0);
        ctx.closePath();
        ctx.fill();
      } else if (shape === 'cone' || shape === 'sector') {
        // 朱砂墨弧扇斩 (cone)：裁剪复用预烘焙柔光贴图 + 墨边古弧界线 + 锋锐推进弯月刀光（0 createRadialGradient！）
        if (!Number.isFinite(tg.x) || !Number.isFinite(tg.y)) continue;
        const r = Math.max(16, tg.range || tg.radius || tg.r || 155);
        const ang = Number.isFinite(tg.angle) ? tg.angle : 0;
        const half = Number.isFinite(tg.halfAngle)
          ? Math.max(0.12, tg.halfAngle)
          : (Math.max(0.24, tg.spread || tg.arc || 0.88) * 0.5);
        const curR = Math.max(8, r * prog);

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(tg.x, tg.y);
        ctx.arc(tg.x, tg.y, r, ang - half, ang + half);
        ctx.closePath();
        ctx.clip();
        this._drawGlowTex(ctx, isIce ? 'warnIceRim' : 'warnCrimsonRim', tg.x, tg.y, r, 0.38 + prog * 0.24, false);
        this._drawGlowTex(ctx, 'warnWaveCrimson', tg.x, tg.y, curR, 0.42 + prog * 0.28, false);
        ctx.restore();

        // 墨晕双侧刀界线 + 外缘锋弧
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(15, 10, 16, 0.72)';
        ctx.lineWidth = 4.0;
        ctx.beginPath();
        ctx.moveTo(tg.x, tg.y);
        ctx.arc(tg.x, tg.y, r, ang - half, ang + half);
        ctx.closePath();
        ctx.stroke();
        ctx.strokeStyle = outerCol;
        ctx.lineWidth = urgent ? 2.6 : 2.0;
        ctx.beginPath();
        ctx.moveTo(tg.x, tg.y);
        ctx.arc(tg.x, tg.y, r, ang - half, ang + half);
        ctx.closePath();
        ctx.stroke();

        // 推进弯月刀光前沿 + 扇缘三枚朱砂灵符点
        ctx.strokeStyle = rimCol;
        ctx.lineWidth = urgent ? 3.0 : 2.1;
        ctx.beginPath();
        ctx.arc(tg.x, tg.y, curR, ang - half * 0.96, ang + half * 0.96);
        ctx.stroke();
        for (const frac of [-0.7, 0, 0.7]) {
          const da = ang + half * frac;
          const dx0 = tg.x + Math.cos(da) * r;
          const dy0 = tg.y + Math.sin(da) * r;
          ctx.fillStyle = rimCol;
          ctx.beginPath();
          ctx.arc(dx0, dy0, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (shape === 'rail' || shape === 'charge' || shape === 'corridor') {
        // 暗绯紫红渐变能浪走廊 (rail)：告别丑陋矩形紫框 < < <，改为流动暗绯渐变能浪 + 墨红灵脉导轨 + 弯月气浪波纹 + 符印止锋弧！
        const x1 = Number.isFinite(tg.x1) ? tg.x1 : (Number.isFinite(tg.x) ? tg.x : NaN);
        const y1 = Number.isFinite(tg.y1) ? tg.y1 : (Number.isFinite(tg.y) ? tg.y : NaN);
        if (!Number.isFinite(x1) || !Number.isFinite(y1)) continue;
        const rawLen = (Number.isFinite(tg.x2) && Number.isFinite(tg.y2))
          ? Math.hypot(tg.x2 - x1, tg.y2 - y1)
          : (tg.length || tg.range || 280);
        const len = Math.max(24, rawLen);
        const ang = Number.isFinite(tg.angle)
          ? tg.angle
          : Math.atan2((tg.y2 ?? y1) - y1, (tg.x2 ?? x1 + len) - x1);
        const halfW = Math.max(10, (tg.width || 42) * 0.5);
        const w = halfW * 2;
        const curLen = Math.max(10, len * prog);

        ctx.save();
        ctx.translate(x1, y1);
        ctx.rotate(ang);

        // 1) 柔和横向羽化 + 暗绯紫红渐变能浪通道底韵（保留精准 halfW 判定宽，边缘柔融如真气奔流！）
        const bgGrad = ctx.createLinearGradient(0, -halfW, 0, halfW);
        bgGrad.addColorStop(0, `rgba(136, 19, 55, ${(0.28 + prog * 0.16).toFixed(3)})`);
        bgGrad.addColorStop(0.22, `rgba(159, 18, 57, ${(0.14 + prog * 0.12).toFixed(3)})`);
        bgGrad.addColorStop(0.5, `rgba(190, 24, 93, ${(0.18 + prog * 0.14).toFixed(3)})`);
        bgGrad.addColorStop(0.78, `rgba(159, 18, 57, ${(0.14 + prog * 0.12).toFixed(3)})`);
        bgGrad.addColorStop(1, `rgba(136, 19, 55, ${(0.28 + prog * 0.16).toFixed(3)})`);
        ctx.fillStyle = bgGrad;
        ctx.beginPath();
        ctx.moveTo(0, -halfW);
        ctx.lineTo(len - 6, -halfW);
        ctx.quadraticCurveTo(len + 6, 0, len - 6, halfW);
        ctx.lineTo(0, halfW);
        ctx.closePath();
        ctx.fill();

        // 2) 随蓄力推进的炽红紫韵能浪带（带弧形奔涌波前）
        const surgeGrad = ctx.createLinearGradient(0, 0, curLen, 0);
        surgeGrad.addColorStop(0, `rgba(136, 19, 55, ${(0.10 + prog * 0.10).toFixed(3)})`);
        surgeGrad.addColorStop(0.72, `rgba(225, 29, 72, ${(0.24 + prog * 0.24).toFixed(3)})`);
        surgeGrad.addColorStop(1, `rgba(253, 164, 175, ${(0.42 + prog * 0.26).toFixed(3)})`);
        ctx.fillStyle = surgeGrad;
        ctx.beginPath();
        ctx.moveTo(0, -halfW * 0.88);
        ctx.lineTo(Math.max(4, curLen - 8), -halfW * 0.88);
        ctx.quadraticCurveTo(curLen + 6, 0, Math.max(4, curLen - 8), halfW * 0.88);
        ctx.lineTo(0, halfW * 0.88);
        ctx.closePath();
        ctx.fill();

        // 3) 双侧纤雅绯红灵气边界（渐变起尾羽化 + 柔墨光晕 + 细流绯紫光脉，彻底告别方框线条感！）
        ctx.lineCap = 'round';
        const railGrad = ctx.createLinearGradient(0, 0, len, 0);
        railGrad.addColorStop(0, 'rgba(190, 18, 60, 0.12)');
        railGrad.addColorStop(0.14, flash ? 'rgba(255, 241, 242, 0.92)' : 'rgba(212, 38, 86, 0.85)');
        railGrad.addColorStop(0.86, flash ? 'rgba(255, 241, 242, 0.95)' : 'rgba(225, 45, 95, 0.92)');
        railGrad.addColorStop(1, 'rgba(253, 164, 175, 0.50)');
        for (const side of [-1, 1]) {
          const sy = side * halfW;
          ctx.strokeStyle = 'rgba(38, 10, 24, 0.42)';
          ctx.lineWidth = 3.2;
          ctx.beginPath(); ctx.moveTo(4, sy); ctx.lineTo(len - 6, sy); ctx.stroke();
          ctx.strokeStyle = railGrad;
          ctx.lineWidth = 1.8;
          ctx.beginPath(); ctx.moveTo(2, sy); ctx.lineTo(len - 6, sy); ctx.stroke();
          ctx.strokeStyle = 'rgba(253, 164, 175, 0.55)';
          ctx.lineWidth = 0.8;
          ctx.beginPath(); ctx.moveTo(10, sy - side * 1.1); ctx.lineTo(len - 8, sy - side * 1.1); ctx.stroke();
        }

        // 4) 冲锋中轴虚线导轨 + 沿走廊疾奔的流光弯月能浪
        ctx.save();
        ctx.strokeStyle = flash ? 'rgba(255, 241, 242, 0.78)' : 'rgba(253, 164, 175, 0.56)';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([8, 6]);
        ctx.lineDashOffset = -(elapsed * 42) % 14;
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(len - 10, 0);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        const step = 42;
        const shift = (elapsed * 128) % step;
        const waveH = Math.min(halfW * 0.74, 14);
        for (let cx = shift + 12; cx < len - 14; cx += step) {
          const edgeFade = Math.min(1, cx / 24, (len - 10 - cx) / 28);
          ctx.fillStyle = flash
            ? `rgba(255, 241, 242, ${(0.78 * edgeFade).toFixed(3)})`
            : `rgba(253, 164, 175, ${(0.56 * edgeFade).toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(cx + 8, 0);
          ctx.quadraticCurveTo(cx - 1, -waveH * 0.65, cx - 7, -waveH);
          ctx.quadraticCurveTo(cx + 1, 0, cx - 7, waveH);
          ctx.quadraticCurveTo(cx - 1, waveH * 0.65, cx + 8, 0);
          ctx.closePath();
          ctx.fill();
        }

        // 5) 终点弯弧止锋印（柔和弧线 + 绯金菱印，一眼看清冲锋尽头！）
        ctx.strokeStyle = 'rgba(18, 8, 16, 0.75)';
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.moveTo(len - 6, -halfW);
        ctx.quadraticCurveTo(len + 6, 0, len - 6, halfW);
        ctx.stroke();
        ctx.strokeStyle = rimCol;
        ctx.lineWidth = urgent ? 2.6 : 1.9;
        ctx.beginPath();
        ctx.moveTo(len - 6, -halfW);
        ctx.quadraticCurveTo(len + 6, 0, len - 6, halfW);
        ctx.stroke();
        ctx.fillStyle = flash ? '#ffffff' : accentCol;
        ctx.beginPath();
        ctx.moveTo(len + 5, 0);
        ctx.lineTo(len + 1, -3.5);
        ctx.lineTo(len - 3, 0);
        ctx.lineTo(len + 1, 3.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (shape === 'line') {
        const x1 = Number.isFinite(tg.x1) ? tg.x1 : (Number.isFinite(tg.x) ? tg.x : NaN);
        const y1 = Number.isFinite(tg.y1) ? tg.y1 : (Number.isFinite(tg.y) ? tg.y : NaN);
        if (!Number.isFinite(x1) || !Number.isFinite(y1)) continue;
        const len = Math.max(16, tg.length || tg.range || 240);
        const ang = Number.isFinite(tg.angle) ? tg.angle : Math.atan2((tg.y2 ?? y1) - y1, (tg.x2 ?? x1 + len) - x1);
        const halfW = (tg.width || 34) * 0.5;
        ctx.save();
        ctx.translate(x1, y1);
        ctx.rotate(ang);
        const lg = ctx.createLinearGradient(0, -halfW, 0, halfW);
        lg.addColorStop(0, `rgba(${baseRgb}, ${(0.28 + prog * 0.14).toFixed(3)})`);
        lg.addColorStop(0.5, `rgba(${baseRgb}, ${(0.14 + prog * 0.14).toFixed(3)})`);
        lg.addColorStop(1, `rgba(${baseRgb}, ${(0.28 + prog * 0.14).toFixed(3)})`);
        ctx.fillStyle = lg;
        ctx.fillRect(0, -halfW, len, halfW * 2);
        // 内部充能扩张能束
        const curH = Math.max(2, halfW * 2 * prog);
        ctx.fillStyle = `rgba(${baseRgb}, ${(0.22 + prog * 0.24).toFixed(3)})`;
        ctx.fillRect(0, -curH * 0.5, len, curH);
        // 两侧纤雅灵脉边线
        ctx.lineCap = 'round';
        for (const side of [-1, 1]) {
          ctx.strokeStyle = 'rgba(12, 10, 18, 0.74)';
          ctx.lineWidth = 3.4;
          ctx.beginPath(); ctx.moveTo(0, side * halfW); ctx.lineTo(len, side * halfW); ctx.stroke();
          ctx.strokeStyle = outerCol;
          ctx.lineWidth = 1.7;
          ctx.beginPath(); ctx.moveTo(0, side * halfW); ctx.lineTo(len, side * halfW); ctx.stroke();
        }
        // 中轴流光脉
        ctx.strokeStyle = rimCol;
        ctx.lineWidth = urgent ? 2.2 : 1.3;
        ctx.globalAlpha = 0.58 + prog * 0.34;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len, 0); ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  // ===== v2.5 四季佳节孔明灯与彩色像素烟花庆典（绘制在夜幕之上，暖橘璀璨！）=====
  _renderFestivalCelebration(ctx, game, cam, W, H, elapsed, dt) {
    if (game._festivalLanternBurst > 0) {
      game._festivalLanternBurst = Math.max(0, game._festivalLanternBurst - dt);
    }
    ctx.save();
    // 1) 缓缓升空的暖橘发光像素孔明灯
    const drawLantern = (lx, ly, sz, warm, phase) => {
      const ix = Math.floor(lx), iy = Math.floor(ly);
      const glow = 0.72 + 0.28 * Math.sin(elapsed * 5.2 + phase);
      const scale = sz || 1;
      // 外层暖金柔光晕
      ctx.globalAlpha = glow * 0.24;
      ctx.fillStyle = warm ? '#f97316' : '#facc15';
      ctx.fillRect(ix - 5 * scale, iy - 5 * scale, 16 * scale, 18 * scale);
      // 孔明灯像素主体
      ctx.globalAlpha = 0.94;
      ctx.fillStyle = '#1c0c06';
      ctx.fillRect(ix - 1, iy - 1, 6 * scale + 2, 8 * scale + 2);
      ctx.fillStyle = warm ? '#dc2626' : '#ea580c';
      ctx.fillRect(ix, iy, 6 * scale, 7 * scale);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(ix + 1, iy + 1, Math.max(2, 6 * scale - 2), Math.max(2, 7 * scale - 2));
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(ix + 2 * scale, iy + 3 * scale, 2 * scale, 3 * scale);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ix + 2 * scale, iy + 4 * scale, Math.max(1, scale), Math.max(1, scale));
      // 暖橘曳尾火星
      ctx.globalAlpha = glow * 0.75;
      ctx.fillStyle = '#fde047';
      ctx.fillRect(ix + 2 * scale, iy + 8 * scale + (Math.floor(elapsed * 8 + phase) % 3), 2, 2);
    };

    const lnStep = this._a11y?.lowFx ? 2 : 1;
    for (let i = 0; i < this._festivalLanterns.length; i += lnStep) {
      const ln = this._festivalLanterns[i];
      ln.y -= ln.vy * dt;
      ln.x += Math.sin(elapsed * 1.1 + ln.sway) * 14 * dt;
      if (ln.y < -30) {
        ln.y = H + 20 + Math.random() * 80;
        ln.x = Math.random() * W;
      }
      if (ln.x < -20) ln.x = W + 15;
      if (ln.x > W + 20) ln.x = -15;
      drawLantern(ln.x, ln.y, ln.sz, ln.warm, ln.sway);
    }

    // 纯渲染外部 game.skyLanterns（物理位移与寿命由 strategy.js syncFestivalState 唯一负责，零双扣！）
    if (Array.isArray(game.skyLanterns) && game.skyLanterns.length > 0) {
      const zoom = cam?.zoom || DEFAULT_CAMERA_ZOOM;
      for (let i = 0; i < game.skyLanterns.length; i++) {
        const sl = game.skyLanterns[i];
        if (!sl || (sl.life !== undefined && sl.life <= 0)) continue;
        // 兼容世界坐标（strategy.js vy < 0）与屏幕坐标（portraits.js vy >= 0）
        const isWorld = (sl.vy ?? 0) < 0;
        const lx = isWorld ? ((sl.x - Math.floor(cam.x)) * zoom + Math.floor(W / 2)) : (sl.x ?? W * 0.5);
        const ly = isWorld ? ((sl.y - Math.floor(cam.y)) * zoom + Math.floor(H / 2)) : (sl.y ?? H * 0.5);
        if (lx < -32 || lx > W + 32 || ly < -32 || ly > H + 32) continue;
        const sc = sl.size ? Math.max(1, Math.min(2, sl.size / 6)) : 1.4;
        drawLantern(lx, ly, sc, true, i * 1.3);
      }
    }

    // 2) 佳节夜空偶发绽放的彩色像素烟花（低特效/弱闪光模式下跳过频闪烟花）
    if (this._a11y?.lowFx || this._a11y?.reducedFlash) {
      ctx.restore();
      return;
    }
    const fwCols = [
      ['#facc15', '#f97316'], ['#fb7185', '#fef08a'],
      ['#38f9d7', '#bae6fd'], ['#c084fc', '#fde047'],
    ];
    this._fireworkTimer -= dt;
    if (this._fireworkTimer <= 0) {
      this._fireworkTimer = 2.1 + Math.random() * 2.2;
      const slot = this._fireworks.find(f => !f.active);
      if (slot) {
        const pal = fwCols[Math.floor(Math.random() * fwCols.length)];
        slot.active = true;
        slot.stage = 0;
        slot.x = W * (0.16 + Math.random() * 0.68);
        slot.y = H * 0.72;
        slot.targetY = H * (0.14 + Math.random() * 0.24);
        slot.vy = -260 - Math.random() * 80;
        slot.life = 1.15;
        slot.maxLife = 1.15;
        slot.col1 = pal[0];
        slot.col2 = pal[1];
        slot.seed = Math.random() * 6.28;
      }
    }

    for (const fw of this._fireworks) {
      if (!fw.active) continue;
      if (fw.stage === 0) {
        fw.y += fw.vy * dt;
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(Math.floor(fw.x - 1), Math.floor(fw.y), 3, 6);
        ctx.fillStyle = '#f97316';
        ctx.fillRect(Math.floor(fw.x), Math.floor(fw.y + 6), 2, 5);
        if (fw.y <= fw.targetY) {
          fw.stage = 1;
          fw.life = fw.maxLife;
        }
      } else {
        fw.life -= dt;
        if (fw.life <= 0) { fw.active = false; continue; }
        const p = 1 - fw.life / fw.maxLife;
        const alpha = Math.max(0, 1 - Math.pow(p, 1.5));
        const rad = 14 + p * 68;
        const droop = p * p * 26;
        ctx.globalAlpha = alpha;
        for (let r = 0; r < 14; r++) {
          const a = fw.seed + (r * Math.PI * 2) / 14;
          const rx = Math.floor(fw.x + Math.cos(a) * rad);
          const ry = Math.floor(fw.y + Math.sin(a) * rad + droop);
          ctx.fillStyle = r % 2 === 0 ? fw.col1 : fw.col2;
          ctx.fillRect(rx - 1, ry - 1, 3, 3);
          // 拖尾星点
          ctx.globalAlpha = alpha * 0.55;
          ctx.fillRect(Math.floor(fw.x + Math.cos(a) * rad * 0.72), Math.floor(fw.y + Math.sin(a) * rad * 0.72 + droop * 0.7), 2, 2);
          ctx.globalAlpha = alpha;
        }
        if (p < 0.25) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(Math.floor(fw.x - 4), Math.floor(fw.y - 4), 8, 8);
        }
      }
    }
    ctx.restore();
  }

  // ===== v2.7 伙伴羁绊终章・城头剑舞月华银光 / 漫天桃花剑影 / 金色长明灯升腾特效 =====
  _renderBondCeremonyFx(ctx, game, W, H, elapsed, dt) {
    const fx = game._bondCeremonyFx;
    const fxObj = (fx && typeof fx === 'object') ? fx : null;
    const isActive = !!(
      fx && fx !== false && (!fxObj || (
        fxObj.active !== false &&
        (fxObj.timer === undefined || fxObj.timer > 0) &&
        (fxObj.life === undefined || fxObj.life > 0)
      ))
    );
    const safeDt = Math.max(0.004, Math.min(0.06, dt || 0.016));
    if (isActive) {
      // 首次入场时把长明灯与桃花瓣优雅铺开在当前画布视野内，首帧即见漫天花雨与长明灯缓缓升腾！
      if (this._bondCeremonyFade <= 0.02) {
        for (let i = 0; i < this._bondLanterns.length; i++) {
          const ln = this._bondLanterns[i];
          ln.x = 48 + ((i + 0.5) / this._bondLanterns.length) * Math.max(240, W - 96) + (Math.random() - 0.5) * 32;
          ln.y = H * (0.28 + ((i * 37) % 100) / 100 * 0.78);
        }
        for (let i = 0; i < this._bondPetals.length; i++) {
          const pt = this._bondPetals[i];
          pt.x = Math.random() * W;
          pt.y = Math.random() * H;
        }
      }
      this._bondCeremonyFade = Math.min(1, this._bondCeremonyFade + safeDt * 1.45);
      const rawKey = (fxObj ? (fxObj.npcKey || fxObj.partner || fxObj.theme) : null) || 'su_qingqiu';
      this._bondCeremonyLastTheme = rawKey;
    } else {
      this._bondCeremonyFade = Math.max(0, this._bondCeremonyFade - safeDt * 1.25);
    }
    const lifeRatio = (fxObj && fxObj.life !== undefined && fxObj.maxLife > 0 && fxObj.life < 1.2)
      ? Math.max(0, Math.min(1, fxObj.life / 1.2))
      : 1;
    const intensityMult = (fxObj && typeof fxObj.intensity === 'number')
      ? Math.max(0.25, Math.min(1.25, fxObj.intensity))
      : 1;
    const fade = this._bondCeremonyFade * lifeRatio * intensityMult;
    if (fade <= 0.01) return;

    const theme = this._bondCeremonyLastTheme || 'su_qingqiu';
    const isLin = theme === 'lin_shuang';
    const isYun = theme === 'taixu_fairy' || theme === 'yun_miao';
    const isShen = theme === 'shen_wanshan';
    const stStr = fxObj ? fxObj.stage : null;
    const lanternsLit = fxObj ? !!(
      fxObj.lanternLit || fxObj.lanternsLit || fxObj.lit ||
      stStr === 'lantern_lit' || stStr === 'oath_choice' || stStr === 'celebrate' ||
      (typeof stStr === 'number' && stStr >= 2)
    ) : !!this._bondCeremonyLastLit;
    if (fxObj) this._bondCeremonyLastLit = lanternsLit;
    const isCelebrate = stStr === 'celebrate' || stStr === 'oath_choice';
    const showSwordArcs = !fxObj || !stStr || stStr !== 'moonlight';
    const lowFx = !!this._a11y?.lowFx;
    const rf = !!this._a11y?.reducedFlash;
    const lanternFrame = Math.floor(elapsed * 5) % 2;

    // 主题配色（苏清秋默认：月华银光 + 绯粉桃花 + 青冥剑影 + 鎏金长明灯；亦支持 bonds.js 传入自定义 colors）
    const skyTopRgb = isShen ? '38, 18, 10' : isYun ? '10, 32, 34' : isLin ? '10, 22, 46' : '12, 22, 48';
    const moonBeamRgb = isShen ? '254, 240, 138' : isYun ? '167, 243, 208' : isLin ? '165, 243, 252' : '226, 238, 255';
    const fxCols = (fxObj && Array.isArray(fxObj.colors) && fxObj.colors.length >= 2) ? fxObj.colors : null;
    const arcPrimary = isShen ? '#facc15' : isYun ? '#34d399' : isLin ? '#38f9d7' : (fxCols ? fxCols[1] : '#e0f2fe');
    const arcSecondary = isShen ? '#fb923c' : isYun ? '#fbcfe8' : isLin ? '#facc15' : (fxCols ? fxCols[0] : '#fda4af');

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // 1) 月华银光夜幕薄纱 + 右上像素银轮满月 + 斜射月辉光柱
    const skyGrad = ctx.createLinearGradient(0, 0, 0, H * 0.78);
    skyGrad.addColorStop(0, `rgba(${skyTopRgb}, ${(0.44 * fade).toFixed(3)})`);
    skyGrad.addColorStop(0.55, `rgba(${skyTopRgb}, ${(0.16 * fade).toFixed(3)})`);
    skyGrad.addColorStop(1, `rgba(${skyTopRgb}, 0)`);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, H);

    const moonX = Math.floor(W * 0.80);
    const moonY = Math.floor(H * 0.17);
    const moonBreath = rf ? 1 : (0.94 + 0.06 * Math.sin(elapsed * 2.1));

    // 同心月华柔光晕（预烘焙圣白贴图，0 createRadialGradient！）
    if (!lowFx) {
      const haloR = (isCelebrate ? 152 : 136) * moonBreath;
      this._drawGlowTex(ctx, 'holyWhite', moonX, moonY, haloR, 0.38 * fade, false);
    }

    // 像素银轮满月本体 (48×48 -> 64×64)
    const moonSpr = this.sprites.fx?.moon_disc;
    if (moonSpr) {
      ctx.globalAlpha = 0.94 * fade;
      ctx.drawImage(moonSpr, moonX - 32, moonY - 32, 64, 64);
      ctx.globalAlpha = 1;
    }

    // 月华银辉斜射光带（温柔洒落城头）
    if (!lowFx) {
      this._renderSunbeams(ctx, W, H, (isCelebrate ? 0.105 : 0.085) * fade * moonBreath, moonBeamRgb, -1, elapsed * 0.65);
    }

    // 2) 城头剑舞漫天剑影弧光 + 飘飞月华飞剑轮廓（第 1 幕静谧月夜留白，剑舞起即漫天绽放！）
    const arcCount = showSwordArcs ? (lowFx ? 2 : this._bondSwordArcs.length) : 0;
    const swordSpr = this.sprites.fx?.sword_phantom;
    for (let i = 0; i < arcCount; i++) {
      const aDef = this._bondSwordArcs[i];
      const cx = W * aDef.cx;
      const cy = H * aDef.cy;
      const t = elapsed * aDef.spd * aDef.dir + aDef.phase;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(aDef.tilt);
      // 绘制优雅月华剑舞拖尾弧（由 14 个采样点首尾渐细连接，宛如城头挥剑长虹！）
      const trailSteps = lowFx ? 8 : 14;
      for (let s = 0; s < trailSteps; s++) {
        const frac = s / trailSteps;
        const t0 = t - frac * 1.15 * aDef.dir;
        const t1 = t - (frac + 1 / trailSteps) * 1.15 * aDef.dir;
        const x0 = Math.cos(t0) * aDef.rx;
        const y0 = Math.sin(t0 * 2) * aDef.ry * 0.55 + Math.sin(t0) * aDef.ry * 0.45;
        const x1 = Math.cos(t1) * aDef.rx;
        const y1 = Math.sin(t1 * 2) * aDef.ry * 0.55 + Math.sin(t1) * aDef.ry * 0.45;
        const segA = Math.pow(1 - frac, 1.55) * fade;
        // 外层桃花/主题流光
        ctx.strokeStyle = arcSecondary;
        ctx.lineWidth = Math.max(1.5, (1 - frac) * 7.5);
        ctx.globalAlpha = segA * 0.42;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
        // 内层青银月华剑芒
        ctx.strokeStyle = s < 3 ? '#ffffff' : arcPrimary;
        ctx.lineWidth = Math.max(1, (1 - frac) * 3.2);
        ctx.globalAlpha = segA * 0.85;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }

      // 弧首凌空飞舞的月华仙剑影
      const hx = Math.cos(t) * aDef.rx;
      const hy = Math.sin(t * 2) * aDef.ry * 0.55 + Math.sin(t) * aDef.ry * 0.45;
      const tPrev = t - 0.04 * aDef.dir;
      const px0 = Math.cos(tPrev) * aDef.rx;
      const py0 = Math.sin(tPrev * 2) * aDef.ry * 0.55 + Math.sin(tPrev) * aDef.ry * 0.45;
      const headAng = Math.atan2(hy - py0, hx - px0);
      if (swordSpr) {
        ctx.save();
        ctx.translate(Math.floor(hx), Math.floor(hy));
        ctx.rotate(headAng);
        ctx.globalAlpha = 0.94 * fade;
        ctx.drawImage(swordSpr, -15, -5, 30, 10);
        ctx.restore();
      }
      ctx.restore();
    }

    // 3) 漫天桃花花雨（或主题花雨星尘，像素花瓣 3 姿态翻飞！）
    const petalStep = lowFx ? 2 : 1;
    for (let i = 0; i < this._bondPetals.length; i += petalStep) {
      const pt = this._bondPetals[i];
      pt.x += (pt.vx + Math.sin(elapsed * 1.4 + pt.phase) * 18) * safeDt;
      pt.y += (pt.vy + Math.cos(elapsed * 1.8 + pt.phase) * 8) * safeDt;
      if (pt.x < -24) pt.x = W + 16 + Math.random() * 40;
      if (pt.y > H + 24) {
        pt.y = -16 - Math.random() * 40;
        pt.x = Math.random() * (W + 180);
      }
      const pFrame = Math.floor(elapsed * pt.spin + pt.phase) % 3;
      const pSpr = this.sprites.fx?.[`peach_petal_${posMod(pFrame, 3)}`];
      const sz = Math.round(9 * pt.scale);
      ctx.globalAlpha = (0.82 + 0.18 * Math.sin(elapsed * 3 + pt.phase)) * fade;
      if (pSpr && !isLin && !isShen) {
        ctx.drawImage(pSpr, Math.floor(pt.x), Math.floor(pt.y), sz, sz);
      } else {
        // 林霜(蓝金星火尘) / 沈万山(金箔祥云屑) 主题像素瓣
        const c1 = isLin ? (i % 2 === 0 ? '#38f9d7' : '#facc15') : '#fde047';
        const c2 = isLin ? '#bae6fd' : '#fb923c';
        const horiz = pFrame !== 1;
        ctx.fillStyle = c1;
        ctx.fillRect(Math.floor(pt.x), Math.floor(pt.y), horiz ? 6 : 3, horiz ? 3 : 6);
        ctx.fillStyle = c2;
        ctx.fillRect(Math.floor(pt.x) + 1, Math.floor(pt.y) + 1, 2, 2);
      }
    }

    // 4) 城头金色长明灯缓缓升腾（点亮长明灯阶段全数放飞 + 底部暖金海浪光晕！）
    if (lanternsLit && !lowFx) {
      const warmGrad = ctx.createLinearGradient(0, H, 0, H * 0.58);
      warmGrad.addColorStop(0, `rgba(250, 204, 21, ${(0.22 * fade).toFixed(3)})`);
      warmGrad.addColorStop(0.5, `rgba(249, 115, 22, ${(0.08 * fade).toFixed(3)})`);
      warmGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = warmGrad;
      ctx.fillRect(0, H * 0.55, W, H * 0.45);
    }

    const useJadeLamp = isYun || isLin;
    const lampSpr = this.sprites.fx?.[useJadeLamp ? `eternal_lantern_jade_${lanternFrame}` : `eternal_lantern_${lanternFrame}`];
    const lanternStep = lowFx ? 2 : 1;
    const lanternLimit = lanternsLit ? this._bondLanterns.length : 14;
    for (let i = 0; i < lanternLimit; i += lanternStep) {
      const ln = this._bondLanterns[i];
      const boostSpd = lanternsLit ? 1.38 : 1.0;
      ln.y -= ln.vy * boostSpd * safeDt;
      ln.x += Math.sin(elapsed * 0.95 + ln.sway) * 16 * safeDt;
      if (ln.y < -48) {
        ln.y = H + 26 + Math.random() * 90;
        ln.x = 36 + Math.random() * Math.max(120, W - 72);
      }
      if (ln.x < -30) ln.x = W + 24;
      if (ln.x > W + 30) ln.x = -24;

      const lx = Math.floor(ln.x);
      const ly = Math.floor(ln.y);
      const dw = Math.round(16 * ln.scale);
      const dh = Math.round(22 * ln.scale);
      const glowPulse = rf ? 0.88 : (0.78 + 0.22 * Math.sin(elapsed * 4.5 + ln.phase));

      // 暖金/青玉外晕（预烘焙柔光贴图，0 createRadialGradient！）
      if (!lowFx) {
        const gr = Math.round(22 * ln.scale);
        this._drawGlowTex(ctx, useJadeLamp ? 'jadeCyan' : 'warmGold', lx + dw / 2, ly + dh * 0.45, gr, 0.38 * glowPulse * fade, false);
      }

      if (lampSpr) {
        ctx.globalAlpha = 0.96 * fade;
        ctx.drawImage(lampSpr, lx, ly, dw, dh);
      } else {
        ctx.globalAlpha = 0.94 * fade;
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(lx + 2, ly + 4, dw - 4, dh - 8);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(lx + 5, ly + 7, Math.max(2, dw - 10), Math.max(3, dh - 14));
      }
    }

    // 5) 升腾细碎金银光尘
    if (!lowFx) {
      for (let i = 0; i < this._bondSparks.length; i++) {
        const sp = this._bondSparks[i];
        sp.y -= sp.vy * safeDt;
        sp.x += Math.sin(elapsed * 1.6 + sp.phase) * 12 * safeDt;
        if (sp.y < -12) {
          sp.y = H + 12 + Math.random() * 50;
          sp.x = Math.random() * W;
        }
        const tw = rf ? 0.65 : (0.4 + 0.6 * Math.sin(elapsed * 5 + sp.phase));
        ctx.globalAlpha = tw * fade * 0.85;
        ctx.fillStyle = sp.gold ? '#fef08a' : arcPrimary;
        ctx.fillRect(Math.floor(sp.x), Math.floor(sp.y), 2, 2);
      }
    }

    ctx.restore();
  }

  // ===== v2.8 冬季建筑屋檐微覆薄雪（洁雅薄霜 + 细碎冰凌高光，支持 2×2 / 3×2 / 3×3 真多格屋顶！）=====
  _drawWinterRoofSnow(ctx, dx, dy, bw, bh, bId, tx, ty) {
    const isPalace = bId === 'sect_palace' || bId === 'palace';
    const isBigMulti = bw >= 60;
    const isWonder = bw >= 44;
    const roofY = isPalace ? (bw >= 80 ? dy + 11 : dy + 12) : isBigMulti ? (dy + 9) : isWonder ? (dy + 8) : (dy + 4);
    const margin = isPalace ? (bw >= 80 ? 18 : 7) : isBigMulti ? 8 : isWonder ? 6 : 4;
    const span = Math.max(8, bw - margin * 2);
    // 上屋脊柔和雪盖
    ctx.fillStyle = 'rgba(186, 230, 253, 0.78)';
    ctx.fillRect(dx + margin, roofY + 2, span, 2);
    ctx.fillStyle = 'rgba(240, 249, 255, 0.90)';
    ctx.fillRect(dx + margin + 1, roofY, Math.max(6, span - 2), 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(dx + margin + 3, roofY, Math.max(4, Math.floor(span * 0.45)), 1);
    // 飞檐角雪簇与细小冰凌
    ctx.fillStyle = 'rgba(224, 242, 254, 0.85)';
    ctx.fillRect(dx + margin - 1, roofY + 1, 3, 2);
    ctx.fillRect(dx + bw - margin - 2, roofY + 1, 3, 2);
    if (posMod(tx * 5 + ty * 7, 3) === 0) {
      ctx.fillStyle = 'rgba(186, 230, 253, 0.72)';
      ctx.fillRect(dx + margin + 2, roofY + 4, 1, 2);
      ctx.fillRect(dx + bw - margin - 3, roofY + 4, 1, 2);
    }
    if (isPalace) {
      // 太初大殿下檐二重覆雪
      const lowerY = bw >= 80 ? (dy + 36) : (dy + 25);
      const lowerM = bw >= 80 ? 9 : 5;
      ctx.fillStyle = 'rgba(240, 249, 255, 0.85)';
      ctx.fillRect(dx + lowerM, lowerY, bw - lowerM * 2, 2);
      ctx.fillStyle = 'rgba(186, 230, 253, 0.70)';
      ctx.fillRect(dx + lowerM + 1, lowerY + 2, bw - (lowerM + 1) * 2, 1);
    }
  }

  // ===== v2.8 护山大阵阵型配色表（雷反青紫 / 春风翠绿 / 迟滞星蓝 / 默认青金）=====
  _getFormationPalette(doctrine) {
    if (doctrine === 'thunder_counter') {
      return { main: '#a855f7', bright: '#38f9d7', rgb: '168, 85, 247', gold: '#e9c46a', edge: '#c084fc' };
    }
    if (doctrine === 'spring_heal') {
      return { main: '#22c55e', bright: '#86efac', rgb: '34, 197, 94', gold: '#fde047', edge: '#4ade80' };
    }
    if (doctrine === 'void_stasis') {
      return { main: '#38bdf8', bright: '#a5f3fc', rgb: '56, 189, 248', gold: '#818cf8', edge: '#60a5fa' };
    }
    return { main: '#38f9d7', bright: '#a5f3fc', rgb: '56, 249, 215', gold: '#facc15', edge: '#38f9d7' };
  }

  // ===== v2.8 宗门物理护山大阵渲染（八卦金链 + 脉冲护罩穹顶 + 破损扇区电弧 + 受击波纹裂纹！）=====
  _renderSectFormation(ctx, game, world, elapsed, lightSources) {
    const fm = game.sectFormation;
    if (!fm || typeof fm !== 'object') return;

    const rawPillars = Array.isArray(fm.pillars) ? fm.pillars : [];
    const hasTier = !!(fm.active || (fm.tier && fm.tier !== 'none' && fm.tier !== 0));
    if (!hasTier && rawPillars.length < 2) return;

    const lowFx = !!this._a11y?.lowFx;
    const rf = !!this._a11y?.reducedFlash;
    const pal = this._getFormationPalette(fm.doctrine);

    // 1) 阵眼坐标（太初大殿或出生点）与规范化灵柱列表
    const cx = fm.centerX ?? ((fm.centerTx ?? world.spawnX ?? 44) * TILE_SIZE + 16);
    const cy = fm.centerY ?? ((fm.centerTy ?? world.spawnY ?? 44) * TILE_SIZE + 16);
    const pillars = [];
    for (let i = 0; i < rawPillars.length; i++) {
      const pl = rawPillars[i];
      if (!pl) continue;
      const px = pl.x !== undefined ? pl.x : ((pl.tx ?? 0) * TILE_SIZE + 16);
      const py = pl.y !== undefined ? pl.y : ((pl.ty ?? 0) * TILE_SIZE + 16);
      const ang = pl.angle !== undefined ? pl.angle : Math.atan2(py - cy, px - cx);
      pillars.push({ x: px, y: py, ang, alive: pl.alive !== false && (pl.hp === undefined || pl.hp > 0), breached: !!pl.breached });
    }
    pillars.sort((a, b) => a.ang - b.ang);

    let radius = fm.radius || fm.shieldRadius || 0;
    if (!radius && pillars.length > 0) {
      let sumR = 0;
      for (const pl of pillars) sumR += Math.hypot(pl.x - cx, pl.y - cy);
      radius = Math.max(96, sumR / pillars.length);
    }
    if (!radius) radius = 220;

    const maxShield = Math.max(1, fm.maxShield || fm.shieldMax || 450);
    const curShield = Math.max(0, fm.shield ?? fm.currentShield ?? 0);
    const shieldRatio = Math.min(1, curShield / maxShield);
    // P0-02 渲染与战斗判定 1:1 对齐：只要 fm.active && curShield > 0 即绘制光罩（断电存盾态以低频闪烁微光示警，绝不隐身挡伤！）
    const domeUp = !!(fm.active && curShield > 0);
    const isUnpoweredReserve = domeUp && fm.powered === false;
    const isEight = fm.tier === 'eight_trigrams' || fm.tier === 'bagua' || fm.tier === 2 || pillars.length >= 8;
    const pulse = rf ? 0.5 : (0.5 + 0.5 * Math.sin(elapsed * 2.8));
    const reserveAlpha = isUnpoweredReserve
      ? (rf ? 0.54 : (0.36 + 0.34 * (0.5 + 0.5 * Math.sin(elapsed * 4.0))))
      : 1.0;

    // 解析破损扇区集合（严格对齐 formation.js angleToSector：扇区 0=东 [-π/8, +π/8]，顺时针每 45° 一扇区！）
    const sectorSpan = (Math.PI * 2) / 8;
    const breachedSet = new Set();
    const breachedArcs = [];
    if (Array.isArray(fm.breachedSectors)) {
      for (const bs of fm.breachedSectors) {
        if (typeof bs === 'number') {
          const idx = posMod(Math.floor(bs), 8);
          breachedSet.add(idx);
          const a0 = idx * sectorSpan - sectorSpan * 0.5;
          breachedArcs.push({ a0, a1: a0 + sectorSpan });
        } else if (bs && typeof bs === 'object') {
          if (typeof bs.sector === 'number') breachedSet.add(posMod(Math.floor(bs.sector), 8));
          const a0 = bs.startAng ?? ((bs.angle ?? 0) - (bs.span ?? sectorSpan) * 0.5);
          const a1 = bs.endAng ?? ((bs.angle ?? 0) + (bs.span ?? sectorSpan) * 0.5);
          breachedArcs.push({ a0, a1 });
        }
      }
    }
    const useAuthSectorCheck = typeof FormationMod.isFormationSectorActive === 'function';

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // 2) 护山八卦光罩穹顶（仅柔和半透明，绝不遮挡宗门建筑与门人战斗读图；断电存盾态柔和低频闪烁提醒！）
    if (domeUp) {
      if (!lowFx) {
        const domeKey = pal.rgb?.includes('244') ? 'domeCrimson' : (pal.rgb?.includes('250') ? 'domeGold' : 'domeJade');
        this._drawGlowTex(ctx, domeKey, cx, cy, radius, (0.24 + pulse * 0.10) * reserveAlpha, false);
      }

      // 分 8 个八卦扇区绘制外环光壁（直接复用 Formation.isFormationSectorActive，与战斗拦截 100% 同源！）
      for (let s = 0; s < 8; s++) {
        const sectorCenterAng = s * sectorSpan;
        const a0 = sectorCenterAng - sectorSpan * 0.5;
        const a1 = a0 + sectorSpan;
        const rawSec = useAuthSectorCheck ? FormationMod.isFormationSectorActive(game, sectorCenterAng) : null;
        const isSectorActive = useAuthSectorCheck
          ? (typeof rawSec === 'boolean' ? rawSec : !!(rawSec && rawSec.active))
          : !breachedSet.has(s);
        const isBreached = !isSectorActive;
        if (isBreached) {
          // 破损扇区：红橙警戒断续虚线 + 边缘跳动断裂电弧！
          const flick = rf ? 0.55 : (0.35 + 0.55 * (Math.floor(elapsed * 14 + s) % 2));
          ctx.strokeStyle = `rgba(239, 68, 68, ${flick.toFixed(2)})`;
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 7]);
          ctx.beginPath();
          ctx.arc(cx, cy, radius, a0 + 0.04, a1 - 0.04);
          ctx.stroke();
          ctx.setLineDash([]);
          // 扇区两端喷溅的锯齿断裂红金电弧
          for (const edgeAng of [a0 + 0.05, a1 - 0.05]) {
            const ex = cx + Math.cos(edgeAng) * radius;
            const ey = cy + Math.sin(edgeAng) * radius;
            const step = rf ? Math.floor(elapsed * 3) : Math.floor(elapsed * 16);
            const jx = ex + Math.cos(edgeAng + 0.35) * (10 + ((step + s) % 4) * 3);
            const jy = ey + Math.sin(edgeAng + 0.35) * (10 + ((step * 3 + s) % 4) * 3);
            const mx = (ex + jx) * 0.5 + (((step + s) % 2 === 0) ? 4 : -4);
            const my = (ey + jy) * 0.5 + (((step + s) % 3 === 0) ? -4 : 4);
            ctx.strokeStyle = '#ef4444';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(ex, ey);
            ctx.lineTo(mx, my);
            ctx.lineTo(jx, jy);
            ctx.stroke();
            ctx.fillStyle = '#fef08a';
            ctx.fillRect(Math.floor(jx - 1), Math.floor(jy - 1), 3, 3);
          }
        } else {
          // 完好扇区：外层阵型护壁 + 内层流动鎏金八卦边环（断电存盾态转淡虚闪微光）
          ctx.strokeStyle = isUnpoweredReserve ? '#fbbf24' : pal.edge;
          ctx.lineWidth = isUnpoweredReserve ? 2 : (isEight ? 3 : 2.2);
          ctx.globalAlpha = (0.42 + shieldRatio * 0.38 + pulse * 0.10) * reserveAlpha;
          if (isUnpoweredReserve) ctx.setLineDash([9, 5]);
          ctx.beginPath();
          ctx.arc(cx, cy, radius, a0, a1);
          ctx.stroke();
          if (isUnpoweredReserve) ctx.setLineDash([]);

          ctx.strokeStyle = pal.gold;
          ctx.lineWidth = 1.4;
          ctx.globalAlpha = (0.34 + pulse * 0.28) * reserveAlpha;
          ctx.setLineDash([10, 6]);
          ctx.lineDashOffset = isUnpoweredReserve ? (-elapsed * 8) : (-elapsed * 22);
          ctx.beginPath();
          ctx.arc(cx, cy, radius - 5, a0, a1);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
      ctx.globalAlpha = 1;

      // 护山优先供电模式下额外点亮一层细金超载光晕边（仅供电充足时）
      if (!isUnpoweredReserve && game.powerPriority === 'formation' && !lowFx) {
        ctx.strokeStyle = `rgba(250, 204, 21, ${(0.28 + pulse * 0.25).toFixed(2)})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, radius + 4, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 旋转像素级八卦三爻符阵环（绕大殿徐徐流转，八方大阵加绘内层太极青金圈！）
      if (!lowFx) {
        const rot = elapsed * (isUnpoweredReserve ? 0.05 : 0.14);
        const trigramBits = [7, 3, 5, 1, 6, 2, 4, 0]; // 乾兑离震巽坎艮坤 3-bit 爻位
        const glyphR = radius - 14;
        for (let g = 0; g < 8; g++) {
          const ga = rot + g * sectorSpan;
          const deg = ((ga * 180 / Math.PI) % 360 + 360) % 360;
          const normSector = Math.floor(((deg + 22.5) % 360) / 45) % 8;
          const rawGlyph = useAuthSectorCheck ? FormationMod.isFormationSectorActive(game, ga) : null;
          const glyphActive = useAuthSectorCheck
            ? (typeof rawGlyph === 'boolean' ? rawGlyph : !!(rawGlyph && rawGlyph.active))
            : !breachedSet.has(normSector);
          if (!glyphActive) continue;
          const gx = cx + Math.cos(ga) * glyphR;
          const gy = cy + Math.sin(ga) * glyphR;
          ctx.save();
          ctx.translate(Math.floor(gx), Math.floor(gy));
          ctx.rotate(ga + Math.PI / 2);
          ctx.fillStyle = pal.gold;
          ctx.globalAlpha = (0.48 + pulse * 0.24) * reserveAlpha;
          const bits = trigramBits[g];
          for (let row = 0; row < 3; row++) {
            const solid = ((bits >> row) & 1) === 1;
            const ry = -4 + row * 3;
            if (solid) {
              ctx.fillRect(-5, ry, 10, 1.5);
            } else {
              ctx.fillRect(-5, ry, 4, 1.5);
              ctx.fillRect(1, ry, 4, 1.5);
            }
          }
          ctx.restore();
        }
        if (isEight) {
          ctx.strokeStyle = `rgba(${pal.rgb}, ${((0.18 + pulse * 0.12) * reserveAlpha).toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 6]);
          ctx.lineDashOffset = elapsed * 14;
          ctx.beginPath();
          ctx.arc(cx, cy, radius * 0.56, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }

      // 为夜色光照层在穹顶四方与阵眼注入温柔大阵华光
      if (Array.isArray(lightSources)) {
        lightSources.push({ x: cx, y: cy, r: Math.min(220, radius * 0.72), color: `rgba(${pal.rgb},0.12)` });
      }
    }

    // 3) 灵柱与灵柱之间逐段点亮流光八卦金链（优先用 fm.links，否则按顺时针间距 ≤14.5 格自动闭环连通！）
    const maxChainPx = 14.5 * TILE_SIZE;
    const drawChain = (x1, y1, x2, y2, broken, idx) => {
      if (broken) {
        // 断链处跳动红金故障电弧
        const flick = rf ? 0.5 : (0.35 + 0.55 * (Math.floor(elapsed * 12 + idx) % 2));
        ctx.strokeStyle = `rgba(239, 68, 68, ${flick.toFixed(2)})`;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 8]);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.setLineDash([]);
        return;
      }
      if (!lowFx) {
        ctx.strokeStyle = `rgba(${pal.rgb}, ${(0.20 + pulse * 0.14).toFixed(3)})`;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      ctx.strokeStyle = pal.gold;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.72 + pulse * 0.24;
      ctx.setLineDash([8, 5]);
      ctx.lineDashOffset = -elapsed * 30;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;

      // 沿八卦金链高速流转的 2 颗青金像素灵珠
      if (!lowFx) {
        for (let b = 0; b < 2; b++) {
          const t = (elapsed * 0.42 + idx * 0.17 + b * 0.5) % 1;
          const bx = Math.floor(x1 + (x2 - x1) * t);
          const by = Math.floor(y1 + (y2 - y1) * t);
          ctx.fillStyle = pal.bright;
          ctx.fillRect(bx - 2, by - 2, 4, 4);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(bx - 1, by - 1, 2, 2);
        }
      }
    };

    if (Array.isArray(fm.links) && fm.links.length > 0) {
      for (let i = 0; i < fm.links.length; i++) {
        const lk = fm.links[i];
        if (!lk) continue;
        // 精准对接 formation.js { a: { x, y, tx, ty }, b: { x, y, tx, ty }, connected, breached } 亦兼容 { x1, y1, x2, y2 }
        const x1 = lk.a?.x ?? lk.x1 ?? ((lk.a?.tx ?? lk.tx1 ?? 0) * TILE_SIZE + 16);
        const y1 = (lk.a?.y ?? lk.y1 ?? ((lk.a?.ty ?? lk.ty1 ?? 0) * TILE_SIZE + 16)) - 8;
        const x2 = lk.b?.x ?? lk.x2 ?? ((lk.b?.tx ?? lk.tx2 ?? 0) * TILE_SIZE + 16);
        const y2 = (lk.b?.y ?? lk.y2 ?? ((lk.b?.ty ?? lk.ty2 ?? 0) * TILE_SIZE + 16)) - 8;
        const isBroken = !!(lk.breached || lk.broken || lk.connected === false);
        drawChain(x1, y1, x2, y2, isBroken, i);
      }
    } else if (pillars.length >= 2) {
      const n = pillars.length;
      for (let i = 0; i < n; i++) {
        const a = pillars[i];
        const b = pillars[(i + 1) % n];
        if (n === 2 && i === 1) break;
        const d = Math.hypot(b.x - a.x, b.y - a.y);
        const broken = !a.alive || !b.alive || d > maxChainPx;
        if (d <= maxChainPx * 1.45) {
          drawChain(a.x, a.y - 8, b.x, b.y - 8, broken, i);
        }
      }
    }

    // 3.5 被敌军击毁的灵柱原址残留断阵预警光阵（提示玩家补建或祭出续阵匣！）
    if (Array.isArray(fm.lostPillars) && fm.lostPillars.length > 0) {
      for (let i = 0; i < fm.lostPillars.length; i++) {
        const lp = fm.lostPillars[i];
        if (!lp) continue;
        const lx = lp.x ?? ((lp.tx ?? 0) * TILE_SIZE + 16);
        const ly = lp.y ?? ((lp.ty ?? 0) * TILE_SIZE + 16);
        const flick = rf ? 0.65 : (0.45 + 0.45 * Math.sin(elapsed * 9 + i));
        ctx.strokeStyle = `rgba(239, 68, 68, ${flick.toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(lx, ly, 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(Math.floor(lx - 1), Math.floor(ly - 6), 2, 7);
        ctx.fillRect(Math.floor(lx - 1), Math.floor(ly + 3), 2, 2);
      }
    }

    // 额外角度型破损弧提示
    if (breachedSet.size === 0 && breachedArcs.length > 0 && domeUp) {
      for (const ba of breachedArcs) {
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.arc(cx, cy, radius, ba.a0, ba.a1);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // 4) 局部受击波纹与能量裂纹特效 (game.sectFormation.hitRipples)
    if (Array.isArray(fm.hitRipples) && fm.hitRipples.length > 0) {
      for (let i = 0; i < fm.hitRipples.length; i++) {
        const rp = fm.hitRipples[i];
        if (!rp) continue;
        const maxT = Math.max(0.15, rp.maxLife || rp.maxTimer || 0.55);
        const curT = rp.life ?? rp.timer ?? 0;
        if (curT <= 0) continue;
        const p = 1 - Math.max(0, Math.min(1, curT / maxT));
        const a = Math.max(0, 1 - p);
        const rx = rp.x ?? cx;
        const ry = rp.y ?? cy;
        const maxR = rp.maxRadius || (rp.heavy ? 58 : 42);
        const curR = Math.max(6, (rp.radius && rp.radius > 14 ? rp.radius : (8 + p * maxR)));

        // 扩散三层受击光环
        ctx.strokeStyle = rp.color || pal.bright;
        ctx.lineWidth = Math.max(1.5, (rp.heavy ? 5 : 4) * (1 - p));
        ctx.globalAlpha = a * 0.88;
        ctx.beginPath();
        ctx.arc(rx, ry, curR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.globalAlpha = a;
        ctx.beginPath();
        ctx.arc(rx, ry, Math.max(3, curR * 0.62), 0, Math.PI * 2);
        ctx.stroke();

        // 局部晶格冲击裂纹射线（4~6 条像素折线裂纹 + 碎光飞溅）
        const crackN = rp.heavy ? 6 : 4;
        const crackLen = (rp.heavy ? 14 : 10) + p * 24;
        ctx.strokeStyle = p < 0.35 ? '#ffffff' : pal.gold;
        ctx.lineWidth = rp.heavy ? 2 : 1.5;
        ctx.globalAlpha = a * 0.92;
        for (let c = 0; c < crackN; c++) {
          const ca = (rp.angle ?? 0) + (c * Math.PI * 2) / crackN + 0.35;
          const mx = rx + Math.cos(ca + 0.14) * (crackLen * 0.52);
          const my = ry + Math.sin(ca + 0.14) * (crackLen * 0.52);
          const ex = rx + Math.cos(ca) * crackLen;
          const ey = ry + Math.sin(ca) * crackLen;
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(mx, my);
          ctx.lineTo(ex, ey);
          ctx.stroke();
          if (!lowFx) {
            ctx.fillStyle = c % 2 === 0 ? '#ffffff' : pal.bright;
            ctx.fillRect(Math.floor(ex - 1), Math.floor(ey - 1), 3, 3);
          }
        }
      }
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  // ===== v2.8/v2.8.1 自定义蓝图占地预览框（P0-07 直接调用 Blueprints.validateBlueprintTile，与落地建造 100% 同源判定！）=====
  _renderCustomBlueprintPreview(ctx, game, world, bp, originTx, originTy, elapsed) {
    const room = !!game._chosenRoom && game._chosenRoom===bp.id;
    const check = room ? previewRoomPlan(game,bp,originTx,originTy)
      : typeof BlueprintsMod.validateCustomBlueprintPlacement === 'function'
      ? BlueprintsMod.validateCustomBlueprintPlacement(game, bp, originTx, originTy)
      : null;
    if (room && !check.cells.length) {
      previewLabel(ctx,fieldBounds(this),check.reason,(originTx+bp.width/2)*TILE_SIZE,
        originTy*TILE_SIZE,(originTy+bp.height)*TILE_SIZE,'#ef4444','#fecaca');
      return;
    }
    const useTileValidator = typeof BlueprintsMod.validateBlueprintTile === 'function';
    const rawEntries = (check && Array.isArray(check.cells) && check.cells.length > 0)
      ? check.cells
      : (bp.items || bp.entries || bp.buildings || bp.tiles || []);
    if (!rawEntries.length) return;
    const isInf = !!world.isInfinite;
    const usingValidated = !!(check && Array.isArray(check.cells) && check.cells.length > 0);

    let minTx = Infinity, minTy = Infinity, maxTx = -Infinity, maxTy = -Infinity;
    let validCount = 0;
    let conflictCount = 0;
    let roofY = Infinity;
    const bounds = fieldBounds(this);

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    for (let i = 0; i < rawEntries.length; i++) {
      const it = rawEntries[i];
      if (!it) continue;
      const bId = it.id || it.buildingId || it.type;
      if (!bId) continue;
      const tx = usingValidated ? it.gx : (originTx + (it.dx ?? it.x ?? 0));
      const ty = usingValidated ? it.gy : (originTy + (it.dy ?? it.y ?? 0));
      if (tx < minTx) minTx = tx;
      if (ty < minTy) minTy = ty;
      const fp = usingValidated ? { w: it.sizeW, h: it.sizeH } : resolveBuildingFootprint(bId, it);
      maxTx = Math.max(maxTx, tx + fp.w - 1);
      maxTy = Math.max(maxTy, ty + fp.h - 1);

      let ok = true;
      if (usingValidated) {
        // 整组预检还包含图纸内部重叠，不能再用逐格判定覆盖。
        ok = !!it.valid;
      } else if (useTileValidator) {
        const tv = BlueprintsMod.validateBlueprintTile(world, game, tx, ty, bId);
        ok = typeof tv === 'boolean' ? tv : !!(tv && (tv.valid ?? tv.ok));
      } else if (it.blocked === true || it.valid === false) {
        ok = false;
      } else if (!isInf && (tx < 0 || ty < 0 || tx >= world.width || ty >= world.height)) {
        ok = false;
      } else {
        const tile = fetchTile(world, tx, ty, true);
        if (!tile) {
          ok = false;
        } else if (typeof WorldMod.canPlaceStructure === 'function') {
          const pRes = WorldMod.canPlaceStructure(tile, bId, world);
          ok = typeof pRes === 'boolean' ? pRes : !!(pRes && (pRes.ok ?? pRes.valid ?? true));
          if (ok && bId === 'drill' && typeof isValidDrillVein === 'function') {
            ok = !tile.building && isValidDrillVein(tile, world);
          }
        } else if (
          tile.ground === 'water' || tile.ground === 'void_space' ||
          tile.ground === 'lava_moat' || tile.ground === 'poison_moat' || tile.ground === 'ruin_wall'
        ) {
          ok = false;
        } else if (tile.building || tile.ruin || tile.crop || hasMountainRock(tile)) {
          ok = false;
        } else if (tile.resource && !(bId === 'drill' && tile.resource.vein)) {
          ok = false;
        }
      }
      if (ok) validCount++;
      else conflictCount++;

      const hx = tx * TILE_SIZE;
      const hy = ty * TILE_SIZE;
      const dir = it.dir ?? 1;
      const fpW = fp.w * TILE_SIZE;
      const fpH = fp.h * TILE_SIZE;
      const pSpr = buildingPreview(this.sprites, bId, world.operation ? null : this._fieldLight, it, fpW, fpH);
      const bw = pSpr?.drawW || pSpr?.width || fpW;
      const bh = pSpr?.drawH || pSpr?.height || fpH;
      const dx = Math.floor(hx + (fpW - bw) / 2);
      const dy = Math.floor(hy + fpH - bh);
      // 先计入整组占地与冲突，再裁掉实际不可见的单体，保留露出视口的挑檐。
      if (bounds && (Math.max(hx + fpW, dx + bw) < bounds.left || Math.min(hx, dx) > bounds.right ||
          hy + fpH < bounds.top || Math.min(hy, dy) > bounds.bottom)) continue;
      roofY = Math.min(roofY, hy, dy);

      // 绿格（可建）vs 红格（冲突）底色 + 锐利像素边框（支持真多格建筑蓝图！）
      ctx.fillStyle = ok ? 'rgba(34, 197, 94, 0.28)' : 'rgba(239, 68, 68, 0.38)';
      ctx.fillRect(hx, hy, fpW, fpH);

      if (pSpr) {
        ctx.save();
        ctx.globalAlpha = ok ? 0.70 : 0.45;
        ctx.drawImage(pSpr, dx, dy, bw, bh);
        ctx.restore();
      }

      ctx.strokeStyle = ok ? '#4ade80' : '#ef4444';
      ctx.lineWidth = ok ? 1.5 : 2;
      ctx.strokeRect(hx + 1, hy + 1, fpW - 2, fpH - 2);

      // 冲突格醒目红叉标记，一眼辨识障碍位置！
      if (!ok) {
        ctx.strokeStyle = '#fecaca';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(hx + 8, hy + 8);
        ctx.lineTo(hx + fpW - 8, hy + fpH - 8);
        ctx.moveTo(hx + fpW - 8, hy + 8);
        ctx.lineTo(hx + 8, hy + fpH - 8);
        ctx.stroke();
      } else {
        // 传送带 / 自动化机器旋转朝向小金箭
        const bDef = BUILDINGS[bId];
        if (bDef?.isBelt || (bDef?.isMachine && bId !== 'collector' && bId !== 'grand_warehouse' && bId !== 'armory')) {
          ctx.fillStyle = '#090e16';
          ctx.fillRect(hx + 12 + (DIR_DX[dir] || 0) * 10, hy + 12 + (DIR_DY[dir] || 0) * 10, 8, 8);
          ctx.fillStyle = '#facc15';
          ctx.fillRect(hx + 13 + (DIR_DX[dir] || 0) * 10, hy + 13 + (DIR_DY[dir] || 0) * 10, 6, 6);
        }
      }
    }

    // 整体蓝图外包虚线框与顶栏摘要胶囊（同时反映缺料提示）
    if (minTx <= maxTx && minTy <= maxTy) {
      const bx = minTx * TILE_SIZE;
      const by = minTy * TILE_SIZE;
      const bw = (maxTx - minTx + 1) * TILE_SIZE;
      const bh = (maxTy - minTy + 1) * TILE_SIZE;
      const missingMat = !!(check && Array.isArray(check.missing) && check.missing.length > 0);
      if (check?.obstacle) {
        const {gx,gy}=check.obstacle;
        ctx.strokeStyle='#ff886b';
        ctx.lineWidth=2;
        ctx.strokeRect(gx*TILE_SIZE+1,gy*TILE_SIZE+1,TILE_SIZE-2,TILE_SIZE-2);
        conflictCount++;
      }
      const allGood = conflictCount === 0 && !missingMat && !check?.blocked;
      ctx.strokeStyle = allGood ? '#38f9d7' : (conflictCount > 0 ? '#f87171' : '#facc15');
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.lineDashOffset = -elapsed * 18;
      ctx.strokeRect(bx - 1, by - 1, bw + 2, bh + 2);
      ctx.setLineDash([]);

      const bpName = check?.blueprint?.name || bp.name || '自定义蓝图';
      const total = validCount + conflictCount;
      const rotKey = game?.ui?._getKeybindLabel?.('rotateBuild', 'T') || 'T';
      const label = check?.blocked ? check.blocked+' · ['+rotKey+']旋转'
        : conflictCount > 0
        ? `[冲突] ${bpName} · ${conflictCount}格 · [${rotKey}]旋转`
        : missingMat
          ? `[缺料] ${bpName} · ${check.missing[0].name} 差${check.missing[0].short} · [${rotKey}]旋转`
          : `[蓝图] ${bpName} · ${validCount}/${total} · [${rotKey}]旋转`;
      if (Number.isFinite(roofY)) previewLabel(ctx, bounds, label, bx + bw / 2, roofY, by + bh,
        allGood ? '#4ade80' : conflictCount > 0 ? '#ef4444' : '#facc15',
        allGood ? '#dcfce7' : conflictCount > 0 ? '#fecaca' : '#fef08a');
    }

    ctx.restore();
  }

  // ===== v2.8 自定义蓝图框选复制范围预览框 =====
  _renderBlueprintCaptureBox(ctx, cap, elapsed) {
    const isTile = !!(cap.isTileCoord || (cap.tx1 !== undefined && cap.ty1 !== undefined));
    const x1 = isTile ? Math.min(cap.tx1 ?? cap.x1, cap.tx2 ?? cap.x2) * TILE_SIZE : Math.min(cap.x1, cap.x2);
    const y1 = isTile ? Math.min(cap.ty1 ?? cap.y1, cap.ty2 ?? cap.y2) * TILE_SIZE : Math.min(cap.y1, cap.y2);
    const x2 = isTile ? (Math.max(cap.tx1 ?? cap.x1, cap.tx2 ?? cap.x2) + 1) * TILE_SIZE : Math.max(cap.x1, cap.x2);
    const y2 = isTile ? (Math.max(cap.ty1 ?? cap.y1, cap.ty2 ?? cap.y2) + 1) * TILE_SIZE : Math.max(cap.y1, cap.y2);
    const w = Math.max(TILE_SIZE, x2 - x1);
    const h = Math.max(TILE_SIZE, y2 - y1);
    const cols = Math.max(1, Math.round(w / TILE_SIZE));
    const rows = Math.max(1, Math.round(h / TILE_SIZE));

    ctx.save();
    ctx.fillStyle = 'rgba(250, 204, 21, 0.14)';
    ctx.fillRect(x1, y1, w, h);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.lineDashOffset = -elapsed * 20;
    ctx.strokeRect(x1 + 1, y1 + 1, w - 2, h - 2);
    ctx.setLineDash([]);
    const tag = `框选复制蓝图 ${cols}×${rows}`;
    ctx.font = 'bold 10px Microsoft YaHei';
    ctx.textAlign = 'center';
    const tw = Math.ceil(ctx.measureText(tag).width) + 12;
    ctx.fillStyle = 'rgba(24, 18, 12, 0.92)';
    ctx.fillRect(Math.floor(x1 + w / 2 - tw / 2), y1 - 19, tw, 15);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.floor(x1 + w / 2 - tw / 2) + 0.5, y1 - 18.5, tw - 1, 14);
    ctx.fillStyle = '#fef08a';
    ctx.fillText(tag, x1 + w / 2, y1 - 8);
    ctx.restore();
  }

  // =========================================================================
  // v3.0.0《第五境 · 深度生存模拟 × 巨构移山 · 巡天母舰》史诗实景渲染管线
  // =========================================================================

  // 检测赛博义体【夜视灵瞳】(night_vision_eye) 或山海血脉【夜枭暗视】(night_owl_sight) 是否激活
  _isNightVisionActive(game) {
    const an = game?.anatomy;
    if (!an || typeof an !== 'object') return false;
    if (an.nightVisionActive || an.nightVision) return true;
    const isNvId = (id) => id === 'night_vision_eye' || id === 'night_vision' || id === 'bionic_night_eye' || id === 'bionic_night_vision';
    const bionics = an.implants || an.bionics || an.activeBionics || null;
    if (Array.isArray(bionics)) {
      if (bionics.some(b => b && (isNvId(b) || (typeof b === 'object' && isNvId(b.id) && b.enabled !== false && b.active !== false)))) {
        return true;
      }
    } else if (bionics && typeof bionics === 'object') {
      const nv = bionics.night_vision_eye || bionics.night_vision || bionics.bionic_night_eye || bionics.bionic_night_vision;
      if (nv === true || (nv && typeof nv === 'object' && nv.enabled !== false && nv.active !== false && nv.installed !== false)) {
        return true;
      }
    }
    const enabledMap = an.enabledBionics || an.bionicEnabled || null;
    if (enabledMap && (enabledMap.night_vision_eye || enabledMap.night_vision || enabledMap.bionic_night_eye)) return true;
    const muts = an.mutations || an.bloodlines || [];
    if (Array.isArray(muts) && (muts.includes('night_owl_sight') || muts.includes('night_owl'))) return true;
    return false;
  }

  // 1) 夜视灵瞳护眼翡翠夜视滤镜（轻柔边缘微光 + 极细扫描线，绝不刺眼挡视野！）
  _renderNightVisionOverlay(ctx, W, H, elapsed) {
    const lowFx = !!this._a11y?.lowFx;
    const rf = !!this._a11y?.reducedFlash;
    ctx.save();
    ctx.fillStyle = 'rgba(16, 185, 129, 0.065)';
    ctx.fillRect(0, 0, W, H);
    if (this._glowSprites?.vignetteJade) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this._glowSprites.vignetteJade, 0, 0, W, H);
      ctx.imageSmoothingEnabled = false;
    }
    if (!lowFx && !rf) {
      ctx.fillStyle = 'rgba(56, 249, 215, 0.025)';
      const offset = Math.floor(elapsed * 24) % 6;
      for (let y = offset; y < H; y += 6) {
        ctx.fillRect(0, y, W, 1);
      }
    }
    ctx.restore();
  }

  // 2) 真多格分阶段巨构奇观（3×3 / 5×3）+ 破穹运载火箭尾焰升空 + 3×3 星舰坠骸燃烟 + 周天护界星穹光幕！
  _renderMegastructures(ctx, game, world, elapsed, animFrame2, lightSources) {
    const msRoot = visibleMegastructures(game);
    const gridLive = (msRoot?.powerRatio ?? megastructurePowerRatio(game)) > 0;
    const rawList = msRoot?.structures || msRoot?.list || world?.megastructures || [];
    const wrecks = msRoot?.wrecks || [];
    const lowFx = !!this._a11y?.lowFx;
    const rf = !!this._a11y?.reducedFlash;

    const MEGA_LABELS = {
      terraforming_nexus: '地脉重塑天枢',
      orbital_railcannon: '九霄乾坤拒止巨炮',
      planetary_dome: '周天护界星穹塔',
      rocket_starport: '破穹火箭发射母港',
      crash_wreck: '星舰坠骸',
    };

    const drawList = [];
    if (Array.isArray(rawList)) {
      for (const s of rawList) if (s) drawList.push(s);
    } else if (rawList && typeof rawList === 'object') {
      for (const s of Object.values(rawList)) if (s) drawList.push(s);
    }

    for (const ms of drawList) {
      if (ms.destroyed || ms.hp <= 0) continue;
      const mId = ms.kind || ms.type || ms.id || '';
      if (!mId) continue;
      const isStarport = mId === 'rocket_starport';
      const isWreck = mId === 'crash_wreck';
      const wTiles = ms.w || ms.width || (isStarport ? 5 : 3);
      const hTiles = ms.h || ms.height || 3;
      const tx = Number.isFinite(ms.anchorTx) ? ms.anchorTx : (Number.isFinite(ms.tx) ? ms.tx : (Number.isFinite(ms.x) ? ms.x : 0));
      const ty = Number.isFinite(ms.anchorTy) ? ms.anchorTy : (Number.isFinite(ms.ty) ? ms.ty : (Number.isFinite(ms.y) ? ms.y : 0));
      const px = tx * TILE_SIZE;
      const py = ty * TILE_SIZE;
      const pw = wTiles * TILE_SIZE;
      const ph = hTiles * TILE_SIZE;
      const cx = px + pw / 2;
      const cy = py + ph / 2;
      const stage = Math.max(1, Math.min(3, Math.round(ms.stage || ((ms.commissioned || ms.completed) ? 3 : 1))));

      // 巨构底盘贴地接触暗影
      if (!lowFx) {
        ctx.fillStyle = 'rgba(6, 10, 18, 0.34)';
        ctx.fillRect(px + 4, py + ph - 8, pw - 8, 12);
      }

      const complete = ms.commissioned === true || (ms.commissioned == null && ms.completed === true);
      const powered = complete && ms.powered!==false && gridLive;
      const idle = !powered && stage >= 3 && this.sprites.megastructures[mId+'_idle'];
      const spr = isWreck
        ? (this.sprites.megastructures[`crash_wreck_${animFrame2}`] || this.sprites.megastructures.crash_wreck)
        : idle || (this.sprites.getMegastructureSprite ? this.sprites.getMegastructureSprite(mId, stage, animFrame2) : this.sprites.megastructures[mId]);
      if (spr) {
        ctx.drawImage(spr, px, py, pw, ph);
      }

      // 试车也属于施工，等实际完工后再启用场景特效。
      if (!isWreck && !complete) {
        const rawP = Number.isFinite(ms.stageProgress) ? ms.stageProgress : ms.progress;
        const prog = typeof rawP === 'number'
          ? (rawP > 1 ? rawP / 100 : rawP)
          : (stage === 1 ? 0.33 : 0.68);
        this._drawPixelProgressBar(ctx, px + 8, py + ph - 7, pw - 16, prog, '#facc15');
        if (!lowFx && animFrame2 === 0) {
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(Math.floor(cx - 12 + Math.sin(elapsed * 7 + tx) * 18), Math.floor(cy - 6), 3, 3);
        }
        lightSources.push({ x: cx, y: cy, r: 96, color: 'rgba(250,204,21,0.18)' });
      } else if (!isWreck && (powered || isStarport)) {
        // Stage 3 竣工宏伟光效与专属交互视觉！
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 3.0 + tx);
        if (mId === 'terraforming_nexus') {
          if (!lowFx) {
            ctx.strokeStyle = `rgba(56, 249, 215, ${(0.30 + pulse * 0.28).toFixed(3)})`;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(cx, cy - 4, 34 + pulse * 6, 0, Math.PI * 2);
            ctx.stroke();
          }
          lightSources.push({ x: cx, y: cy, r: 165, color: 'rgba(56,249,215,0.26)' });
        } else if (mId === 'orbital_railcannon') {
          const cProg = (ms.maxCharge > 0)
            ? Math.max(0, Math.min(1, (ms.charge || 0) / ms.maxCharge))
            : Math.max(0, Math.min(1, ms.chargeProgress || 0));
          const charging = !!ms.charging || (ms.maxCharge > 0 && cProg > 0.01 && cProg < 0.99);
          if (charging) {
            ctx.save();
            ctx.strokeStyle = `rgba(56, 249, 215, ${(0.55 + pulse * 0.35).toFixed(3)})`;
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(px + 78, py + 9, 10 + cProg * 14, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
            this._drawPixelProgressBar(ctx, px + 10, py - 8, pw - 20, cProg, '#38f9d7');
          }
          lightSources.push({ x: cx, y: cy - 8, r: charging ? 190 : 140, color: 'rgba(56,249,215,0.24)' });
        } else if (mId === 'planetary_dome') {
          // 周天护界星穹塔：张开宏伟半透明天蓝青玉护界穹顶光幕！
          const domeActive = ms.online !== false && ms.active !== false;
          if (domeActive) {
            const domeR = (ms.shieldRadius || 7.5) * TILE_SIZE;
            if (!lowFx && Number.isFinite(domeR) && domeR > 16) {
              ctx.save();
              this._drawGlowTex(ctx, 'domeCyan', cx, cy, domeR, 0.24 + pulse * 0.14, false);
              ctx.strokeStyle = `rgba(125, 211, 252, ${(0.45 + pulse * 0.30).toFixed(3)})`;
              ctx.lineWidth = 2;
              ctx.setLineDash([12, 8]);
              ctx.lineDashOffset = -elapsed * 18;
              ctx.beginPath();
              ctx.arc(cx, cy, domeR, 0, Math.PI * 2);
              ctx.stroke();
              ctx.setLineDash([]);
              ctx.restore();
            }
            lightSources.push({ x: cx, y: cy - 12, r: 175, color: 'rgba(56,189,248,0.26)' });
          }
        } else if (mId === 'rocket_starport') {
          // 破穹运载火箭发射井：装填待发火箭立于坪上，点火发射时喷焰滚滚直冲云霄！
          const launchObj = ms.rocketAnim || ms.launch || msRoot?.activeLaunch || null;
          const launching = !!(ms.launching || (launchObj && launchObj.active === true));
          const hasPayloadObj = ms.rocketPayload && typeof ms.rocketPayload === 'object' && Object.keys(ms.rocketPayload).length > 0;
          const hasRocket = launching || hasPayloadObj || !!ms.rocketReady || !!ms.hasRocket || (ms.loadedModules?.length > 0) || (ms.payload?.length > 0) || (ms.fuel >= 1);
          const rSpr = this.sprites.megastructures[`orbital_rocket_${animFrame2}`] || this.sprites.megastructures.orbital_rocket;
          if (hasRocket && rSpr) {
            const durL = Math.max(0.1, launchObj?.duration || 5.5);
            const calcProg = launchObj && Number.isFinite(launchObj.timer) ? (launchObj.timer / durL) : (launchObj?.progress ?? ms.launchProgress ?? ((elapsed * 0.25) % 1));
            const lProg = launching ? Math.max(0, Math.min(1, calcProg)) : 0;
            const liftY = launching ? Math.pow(lProg, 2.2) * 560 : 0;
            const jitterX = launching && !rf ? Math.sin(elapsed * 55) * (1.8 * (1 - lProg * 0.5)) : 0;
            const rx = Math.floor(px + 64 + jitterX);
            const ry = Math.floor(py + 6 - liftY);

            // 点火升空炽烈尾焰光柱 + 翻涌白金发射坪烟云！
            if (launching && !lowFx) {
              const plumeH = 44 + Math.min(240, liftY * 0.72) + Math.sin(elapsed * 42) * 8;
              ctx.save();
              ctx.fillStyle = 'rgba(249, 115, 22, 0.52)';
              ctx.fillRect(rx + 6, ry + 54, 20, plumeH);
              ctx.fillStyle = 'rgba(254, 240, 138, 0.85)';
              ctx.fillRect(rx + 10, ry + 54, 12, plumeH * 0.78);
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(rx + 13, ry + 54, 6, plumeH * 0.5);
              // 发射坪滚滚像素气浪烟云
              for (let k = 0; k < 6; k++) {
                const side = k % 2 === 0 ? -1 : 1;
                const spread = 14 + ((elapsed * 45 + k * 17) % 58);
                const smokeA = Math.max(0.10, 0.55 - spread / 95);
                ctx.fillStyle = `rgba(226, 232, 240, ${smokeA.toFixed(3)})`;
                ctx.beginPath();
                ctx.arc(px + 80 + side * spread, py + 62 + Math.sin(k * 2.1 + elapsed * 4) * 6, 10 + spread * 0.22, 0, Math.PI * 2);
                ctx.fill();
              }
              ctx.restore();
              lightSources.push({ x: px + 80, y: Math.max(py - 120, ry + 56), r: 240, color: 'rgba(255,180,72,0.34)' });
            } else if (powered) {
              lightSources.push({ x: px + 80, y: py + 44, r: 150, color: 'rgba(56,249,215,0.22)' });
            }
            ctx.drawImage(rSpr, rx, ry, 32, 64);
          } else if (powered) {
            lightSources.push({ x: px + 80, y: py + 48, r: 135, color: 'rgba(56,249,215,0.20)' });
          }
        }
      }

      // 靠近 4.5 格或鼠标悬停 2.5 格或规划态时轻显精简巨构短名（绝不常驻遮挡 90% 视野！）
      if (this._shouldShowWorldLabel(game, cx, cy, { nearTiles: 4.5, hoverTiles: 2.5, allowBuild: true })) {
        const stageTag = isWreck ? '坠骸' : !complete ? ` ${stage}/3` : powered ? '' : ' 缺电';
        const lbl = `${(ms.name || MEGA_LABELS[mId] || mId).slice(0, 6)}${stageTag}`;
        ctx.font = 'bold 9px Microsoft YaHei';
        ctx.textAlign = 'center';
        const lw0 = Math.ceil(ctx.measureText(lbl).width) + 12;
        const lx0 = Math.floor(cx - lw0 / 2);
        const ly0 = Math.floor(py - 16);
        ctx.fillStyle = 'rgba(14, 18, 28, 0.88)';
        ctx.fillRect(lx0, ly0, lw0, 13);
        ctx.strokeStyle = isWreck ? '#c084fc' : powered ? '#38f9d7' : '#facc15';
        ctx.lineWidth = 1;
        ctx.strokeRect(lx0 + 0.5, ly0 + 0.5, lw0 - 1, 12);
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(lbl, cx, ly0 + 10);
      }
    }

    // 独立 3×3 星舰坠骸列表 (game.megastructures.wrecks) + 燃烟/量子电弧火花！
    if (Array.isArray(wrecks)) {
      const wSpr = this.sprites.megastructures[`crash_wreck_${animFrame2}`] || this.sprites.megastructures.crash_wreck;
      for (const wk of wrecks) {
        if (!wk || wk.depleted || wk.salvaged) continue;
        const tx = Number.isFinite(wk.anchorTx) ? wk.anchorTx : (Number.isFinite(wk.tx) ? wk.tx : (Number.isFinite(wk.x) ? wk.x : 0));
        const ty = Number.isFinite(wk.anchorTy) ? wk.anchorTy : (Number.isFinite(wk.ty) ? wk.ty : (Number.isFinite(wk.y) ? wk.y : 0));
        const px = tx * TILE_SIZE;
        const py = ty * TILE_SIZE;
        const cx = px + 48;
        const cy = py + 48;
        if (wSpr) ctx.drawImage(wSpr, px, py, 96, 96);
        if (!lowFx) {
          // 袅袅上升的像素黑灰焦烟与跃动紫青星核火星
          for (let i = 0; i < 4; i++) {
            const sp = (elapsed * 0.55 + i * 0.25 + tx * 0.1) % 1;
            const sx0 = Math.floor(cx - 10 + i * 7 + Math.sin(elapsed * 2 + i) * 6);
            const sy0 = Math.floor(cy - 4 - sp * 42);
            ctx.fillStyle = `rgba(51, 65, 85, ${((1 - sp) * 0.52).toFixed(3)})`;
            ctx.fillRect(sx0, sy0, 7 + Math.floor(sp * 6), 6 + Math.floor(sp * 5));
          }
          const sparkY = Math.floor(cy - 8 - ((elapsed * 26 + tx * 5) % 26));
          ctx.fillStyle = animFrame2 === 0 ? '#c084fc' : '#38f9d7';
          ctx.fillRect(Math.floor(cx - 6 + Math.sin(elapsed * 9) * 8), sparkY, 2, 2);
        }
        if (typeof wk.remaining === 'number' && typeof wk.total === 'number' && wk.total > 0 && wk.remaining < wk.total) {
          this._drawPixelProgressBar(ctx, px + 14, py + 88, 68, wk.remaining / wk.total, '#c084fc');
        }
        lightSources.push({ x: cx, y: cy, r: 120, color: 'rgba(192,132,252,0.22)' });
      }
    }
  }

  // 2b) 多格巨构（3×3 / 5×3）选址建造半透明预览
  _renderMegastructureBuildPreview(ctx, game, world, megaId, tx, ty, elapsed) {
    const isStarport = megaId === 'rocket_starport';
    const wTiles = isStarport ? 5 : 3;
    const hTiles = 3;
    const hx = tx * TILE_SIZE;
    const hy = ty * TILE_SIZE;
    const pw = wTiles * TILE_SIZE;
    const ph = hTiles * TILE_SIZE;
    let canPlace = true;
    for (let dy = 0; dy < hTiles && canPlace; dy++) {
      for (let dx = 0; dx < wTiles; dx++) {
        const t = fetchTile(world, tx + dx, ty + dy, false);
        if (!t || hasMountainRock(t) || t.ground === 'water' || t.building || t.ruin) {
          canPlace = false;
          break;
        }
      }
    }
    ctx.save();
    ctx.fillStyle = canPlace ? 'rgba(56, 249, 215, 0.18)' : 'rgba(239, 68, 68, 0.28)';
    ctx.fillRect(hx, hy, pw, ph);
    const spr = this.sprites.getMegastructureSprite ? this.sprites.getMegastructureSprite(megaId, 3, 0) : this.sprites.megastructures[megaId];
    if (spr) {
      ctx.globalAlpha = canPlace ? 0.62 : 0.36;
      ctx.drawImage(spr, hx, hy, pw, ph);
      ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = canPlace ? '#38f9d7' : '#ef4444';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.lineDashOffset = -elapsed * 16;
    ctx.strokeRect(hx + 1, hy + 1, pw - 2, ph - 2);
    ctx.setLineDash([]);
    ctx.restore();
  }

  // 2c) 移山填海天基敕令瞄准圈预览 (move_mountain / raise_mountain / fill_sea / carve_river / orbital_lance)
  _renderTerraformingEdictPreview(ctx, game, edict, tx, ty, elapsed) {
    const kind = typeof edict === 'string' ? edict : (edict.kind || edict.id || 'move_mountain');
    const radTiles = (typeof edict === 'object' && Number.isFinite(edict.radius)) ? edict.radius : 3;
    const cx = tx * TILE_SIZE + 16;
    const cy = ty * TILE_SIZE + 16;
    const rPx = Math.max(24, radTiles * TILE_SIZE);
    const isHeat = kind === 'move_mountain' || kind === 'orbital_lance' || kind === 'shatter_mountain';
    const isWater = kind === 'fill_sea' || kind === 'carve_river' || kind === 'reclaim_water';
    const col = isHeat ? '#f97316' : isWater ? '#38bdf8' : '#38f9d7';
    const fill = isHeat ? 'rgba(249, 115, 22, 0.16)' : isWater ? 'rgba(56, 189, 248, 0.16)' : 'rgba(56, 249, 215, 0.16)';
    ctx.save();
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(cx, cy, rPx, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 5]);
    ctx.lineDashOffset = -elapsed * 26;
    ctx.beginPath();
    ctx.arc(cx, cy, rPx, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy); ctx.lineTo(cx + 10, cy);
    ctx.moveTo(cx, cy - 10); ctx.lineTo(cx, cy + 10);
    ctx.stroke();
    ctx.restore();
  }

  // 3) 真实声波传播扩散虚线环（精确对接 scavengeMod.js game.soundWaves { x, y, maxRadius, currentRadius, age, maxAge, color, silenced, layer }！）
  _renderSoundWaves(ctx, game, elapsed) {
    const waves = Array.isArray(game?.soundWaves) && game.soundWaves.length > 0
      ? game.soundWaves
      : (game?.scavengeMod?.soundWaves || []);
    if (!Array.isArray(waves) || waves.length === 0) return;
    const lowFx = !!this._a11y?.lowFx;
    ctx.save();
    for (let i = 0; i < waves.length; i++) {
      const w = waves[i];
      if (!w || !Number.isFinite(w.x) || !Number.isFinite(w.y)) continue;
      if (w.layer && game.activeLayer && w.layer !== game.activeLayer) continue;
      const maxR = Math.max(12, w.maxRadius || w.radius || 120);
      const maxDur = Math.max(0.1, w.maxAge || w.maxLife || w.duration || 0.9);
      const prog = Number.isFinite(w.age)
        ? Math.max(0, Math.min(1, w.age / maxDur))
        : Math.max(0, Math.min(1, 1 - (Number.isFinite(w.life) ? w.life : maxDur * 0.5) / maxDur));
      const curR = Math.max(8, Number.isFinite(w.currentRadius) ? w.currentRadius : (maxR * (0.18 + prog * 0.82)));
      const alpha = Math.max(0, (1 - prog) * (lowFx ? 0.32 : 0.60));
      if (alpha <= 0.02) continue;
      const isLoud = !w.silenced && (maxR >= 220 || w.source === 'gunshot' || w.source === 'explosion' || w.source === 'overclock' || w.source === 'vehicle_turret');
      const isQuiet = !!w.silenced || maxR <= 95 || w.source === 'silenced' || w.source === 'stealth';
      const rgb = isLoud ? '249, 115, 22' : isQuiet ? '56, 249, 215' : '250, 204, 21';
      ctx.strokeStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
      ctx.lineWidth = isLoud ? 2 : 1.3;
      ctx.setLineDash([6, 6]);
      ctx.lineDashOffset = -elapsed * 22;
      ctx.beginPath();
      ctx.arc(w.x, w.y, curR, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  // 4) 可驾驶陆行灵能战车实体（精确对接 vehicles.js game.vehicles.vehicles[] + 屋顶炮塔/探照灯 roofPartId + 探照灯光锥！）
  _renderGroundVehicles(ctx, game, elapsed, lightSources) {
    const vRoot = game?.vehicles;
    if (!vRoot) return;
    const list = Array.isArray(vRoot.vehicles)
      ? vRoot.vehicles
      : (Array.isArray(vRoot.list) ? vRoot.list : (vRoot.ground ? [vRoot.ground] : (vRoot.rig ? [vRoot.rig] : [])));
    const lowFx = !!this._a11y?.lowFx;

    for (const v of list) {
      if (!v || v.deployed === false || v.built === false) continue;
      if (!Number.isFinite(v.x) || !Number.isFinite(v.y)) continue;
      const grid = v.parts || v.grid || null;
      const cells = [];
      let cols = v.gridSize || v.cols || v.gridW || 3;
      let rows = v.gridSize || v.rows || v.gridH || 3;
      if (Array.isArray(grid)) {
        if (Array.isArray(grid[0])) {
          rows = grid.length;
          cols = grid[0].length || cols;
          for (let gy = 0; gy < rows; gy++) {
            for (let gx = 0; gx < cols; gx++) {
              const cell = grid[gy][gx];
              const pid = typeof cell === 'string' ? cell : (cell?.partId || cell?.id || cell?.type || null);
              if (pid) cells.push({ gx, gy, pid, roof: cell?.roofPartId || null });
            }
          }
        } else {
          for (const item of grid) {
            if (!item) continue;
            const pid = typeof item === 'string' ? item : (item.partId || item.type || item.id);
            const gx = Number.isFinite(item.gx) ? item.gx : (Number.isFinite(item.x) ? item.x : 1);
            const gy = Number.isFinite(item.gy) ? item.gy : (Number.isFinite(item.y) ? item.y : 1);
            if (pid) cells.push({ gx, gy, pid, roof: item.roofPartId || null });
          }
        }
      } else if (grid && typeof grid === 'object') {
        for (const [k, val] of Object.entries(grid)) {
          if (!val) continue;
          const m = k.split(',');
          const gx = Number.isFinite(val.gx) ? val.gx : parseInt(m[0], 10);
          const gy = Number.isFinite(val.gy) ? val.gy : parseInt(m[1], 10);
          const pid = typeof val === 'string' ? val : (val.partId || val.type || val.id);
          if (Number.isFinite(gx) && Number.isFinite(gy) && pid) {
            cells.push({ gx, gy, pid, roof: val.roofPartId || null });
          }
        }
      }
      if (cells.length === 0) {
        cells.push(
          { gx: 0, gy: 0, pid: 'wheel', roof: null }, { gx: 1, gy: 0, pid: 'armor_plate', roof: 'headlight' }, { gx: 2, gy: 0, pid: 'wheel', roof: null },
          { gx: 0, gy: 1, pid: 'spirit_engine', roof: null }, { gx: 1, gy: 1, pid: 'driver_seat', roof: 'auto_turret' }, { gx: 2, gy: 1, pid: 'battery_pack', roof: null },
          { gx: 0, gy: 2, pid: 'wheel', roof: null }, { gx: 1, gy: 2, pid: 'cargo_box', roof: null }, { gx: 2, gy: 2, pid: 'wheel', roof: null }
        );
      }

      const cellSz = 16;
      const halfW = (cols * cellSz) / 2;
      const halfH = (rows * cellSz) / 2;
      const angle = Number.isFinite(v.angle) ? v.angle : (Number.isFinite(v.heading) ? v.heading : 0);
      const speed = Number.isFinite(v.speed) ? Math.abs(v.speed) : Math.hypot(v.vx || 0, v.vy || 0);
      const hasHeadlight = !!(v.stats?.lightRange > 0) || cells.some(c =>
        c.pid === 'headlight' || c.pid === 'searchlight' || c.roof === 'headlight' || c.roof === 'searchlight'
      );
      const hasHover = !!(v.stats?.canHover) || cells.some(c => c.pid === 'hover' || c.pid === 'hover_array' || c.pid === 'hover_pad');
      const lightsOn = hasHeadlight && v.headlightsOn !== false;

      // 战车底盘贴地阴影
      this._drawPixelShadow(ctx, v.x, v.y + halfH * 0.45, Math.max(36, cols * 15), Math.max(14, rows * 7));

      // 车头双探照灯光锥（沿车头朝向投射，夜间穿透黑幕照亮前方废墟与敌群！）
      if (lightsOn) {
        const fwdX = Math.cos(angle);
        const fwdY = Math.sin(angle);
        const beamLen = Math.min(240, Math.max(150, (v.stats?.lightRange || 200) * 0.72));
        if (!lowFx) {
          ctx.save();
          ctx.translate(v.x, v.y);
          ctx.rotate(angle);
          const lg = ctx.createLinearGradient(halfW * 0.5, 0, halfW * 0.5 + beamLen, 0);
          lg.addColorStop(0, 'rgba(254, 240, 138, 0.30)');
          lg.addColorStop(0.55, 'rgba(254, 240, 138, 0.12)');
          lg.addColorStop(1, 'rgba(254, 240, 138, 0)');
          ctx.fillStyle = lg;
          ctx.beginPath();
          ctx.moveTo(halfW * 0.5, -10);
          ctx.lineTo(halfW * 0.5 + beamLen, -56);
          ctx.lineTo(halfW * 0.5 + beamLen, 56);
          ctx.lineTo(halfW * 0.5, 10);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        lightSources.push({ x: v.x + fwdX * 76, y: v.y + fwdY * 76, r: 132, color: 'rgba(254,240,138,0.24)' });
        lightSources.push({ x: v.x + fwdX * 148, y: v.y + fwdY * 148, r: 112, color: 'rgba(254,240,138,0.18)' });
      }

      ctx.save();
      ctx.translate(Math.floor(v.x), Math.floor(v.y));
      // 悬浮阵微悬青玉底环
      if (hasHover && !lowFx) {
        const hp = 0.5 + 0.5 * Math.sin(elapsed * 6);
        ctx.strokeStyle = `rgba(56, 249, 215, ${(0.35 + hp * 0.30).toFixed(3)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 2, halfW + 4, halfH + 2, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.rotate(angle + Math.PI / 2);
      ctx.imageSmoothingEnabled = false;
      const turretWorldPts = [];
      const cosR = Math.cos(angle + Math.PI / 2);
      const sinR = Math.sin(angle + Math.PI / 2);
      for (const c of cells) {
        const spr = this.sprites.getVehiclePartSprite ? this.sprites.getVehiclePartSprite(c.pid) : this.sprites.vehicleParts[c.pid];
        const dx = Math.floor(c.gx * cellSz - halfW);
        const dy = Math.floor(c.gy * cellSz - halfH);
        if (spr) ctx.drawImage(spr, dx, dy, cellSz, cellSz);
        if (c.roof) {
          const rSpr = this.sprites.getVehiclePartSprite ? this.sprites.getVehiclePartSprite(c.roof) : this.sprites.vehicleParts[c.roof];
          if (rSpr) ctx.drawImage(rSpr, dx, dy - 1, cellSz, cellSz);
        }
        // 记录所有车载炮塔的精确世界坐标，供 360° 独立旋转炮管与炮手开火闪焰使用！
        const tKey = `${c.gx},${c.gy}`;
        if (c.pid === 'auto_turret' || c.roof === 'auto_turret') {
          const lx = dx + cellSz * 0.5;
          const ly = dy + cellSz * 0.5;
          turretWorldPts.push({
            wx: v.x + lx * cosR - ly * sinR,
            wy: v.y + lx * sinR + ly * cosR,
            autoFlash: !!(v.turretCds && v.turretCds[tKey] > 0.48),
          });
        }
      }
      // 行驶尾焰 / 灵石引擎排焰
      if (speed > 18 && !lowFx) {
        const fl = 5 + (Math.floor(elapsed * 18) % 5);
        ctx.fillStyle = hasHover ? '#38f9d7' : '#f97316';
        ctx.fillRect(-4, Math.floor(halfH), 8, fl);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(-2, Math.floor(halfH), 4, Math.max(2, fl - 2));
      }
      ctx.restore();

      // v3.2 双人战车 360° 独立副驾炮塔瞄准炮管 + 炮口闪焰 + 激光指引线！
      const hasGunner = !!(v.gunnerPeerId || v.gunnerName);
      const gunnerAng = Number.isFinite(v.gunnerAimAngle)
        ? v.gunnerAimAngle
        : (Number.isFinite(v.turretAngle)
          ? v.turretAngle
          : (Number.isFinite(v.gunnerAngle) ? v.gunnerAngle : angle));
      const gunnerFlash = Math.max(0, Number(v.gunnerFlash) || 0);
      if (turretWorldPts.length > 0) {
        const rf = !!this._a11y?.reducedFlash;
        for (let ti = 0; ti < turretWorldPts.length; ti++) {
          const tp = turretWorldPts[ti];
          const isManualTurret = hasGunner && ti === 0;
          const tAng = isManualTurret ? gunnerAng : (Number.isFinite(v.gunnerAimAngle) && ti === 0 ? v.gunnerAimAngle : angle);
          const isFiring = (isManualTurret && gunnerFlash > 0) || tp.autoFlash;

          ctx.save();
          ctx.translate(Math.floor(tp.wx), Math.floor(tp.wy));
          ctx.rotate(tAng);
          // 副驾人工操炮时绘制克制青金 360° 激光瞄准虚线
          if (isManualTurret && !lowFx) {
            ctx.strokeStyle = 'rgba(56, 249, 215, 0.48)';
            ctx.lineWidth = 1;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(14, 0);
            ctx.lineTo(62, 0);
            ctx.stroke();
            ctx.setLineDash([]);
            // 瞄准准星小菱点
            ctx.fillStyle = '#38f9d7';
            ctx.fillRect(61, -2, 3, 4);
            ctx.fillStyle = '#fef08a';
            ctx.fillRect(62, -1, 2, 2);
          }
          // 360° 独立旋转双联装像素炮塔底座与炮管
          ctx.fillStyle = '#090e16';
          ctx.fillRect(-5, -5, 11, 10);
          ctx.fillRect(4, -3, 12, 6);
          ctx.fillStyle = isManualTurret ? '#0f766e' : '#334155';
          ctx.fillRect(-4, -4, 9, 8);
          ctx.fillStyle = isManualTurret ? '#38f9d7' : '#94a3b8';
          ctx.fillRect(4, -2, 11, 2);
          ctx.fillRect(4, 1, 11, 2);
          ctx.fillStyle = isManualTurret ? '#facc15' : '#e2e8f0';
          ctx.fillRect(-2, -2, 4, 4);
          // 开火瞬间炮口烈焰 + 360° 高速瞬发火线！
          if (isFiring) {
            const flScale = isManualTurret ? Math.min(1, gunnerFlash / 0.10) : 1;
            const beamLen = Math.round(42 + flScale * 34);
            if (!rf) {
              ctx.strokeStyle = isManualTurret ? '#38f9d7' : '#fde047';
              ctx.lineWidth = 3.5;
              ctx.globalAlpha = 0.72 * flScale;
              ctx.beginPath();
              ctx.moveTo(15, 0);
              ctx.lineTo(15 + beamLen, 0);
              ctx.stroke();
              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = 1.5;
              ctx.globalAlpha = 0.95 * flScale;
              ctx.stroke();
            }
            ctx.globalAlpha = 1;
            ctx.fillStyle = isManualTurret ? '#38f9d7' : '#fef08a';
            ctx.fillRect(14, -4, 8, 8);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(15, -2, 5, 4);
            lightSources.push({
              x: tp.wx + Math.cos(tAng) * 18,
              y: tp.wy + Math.sin(tAng) * 18,
              r: 95,
              color: isManualTurret ? 'rgba(56,249,215,0.34)' : 'rgba(254,240,138,0.30)',
            });
          }
          ctx.restore();
        }
      }

      // 车载自动炮塔实时火线 (兼容显式 turretTracers / gunnerTracers / lastShot)
      const tracers = [
        ...(Array.isArray(v.turretTracers) ? v.turretTracers : (v.lastShot ? [v.lastShot] : [])),
        ...(Array.isArray(v.gunnerTracers) ? v.gunnerTracers : []),
      ];
      for (const tr of tracers) {
        if (!tr || (tr.life !== undefined && tr.life <= 0)) continue;
        const tx0 = Number.isFinite(tr.x1) ? tr.x1 : v.x;
        const ty0 = Number.isFinite(tr.y1) ? tr.y1 : v.y;
        const tx1 = Number.isFinite(tr.x2) ? tr.x2 : tr.tx;
        const ty1 = Number.isFinite(tr.y2) ? tr.y2 : tr.ty;
        if (!Number.isFinite(tx1) || !Number.isFinite(ty1)) continue;
        ctx.save();
        ctx.strokeStyle = tr.color || '#fef08a';
        ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.moveTo(tx0, ty0); ctx.lineTo(tx1, ty1); ctx.stroke();
        ctx.strokeStyle = '#38f9d7';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(tx0, ty0); ctx.lineTo(tx1, ty1); ctx.stroke();
        ctx.restore();
      }

      // 战车血条、副驾炮手头标与靠近交互提示
      let topLabelY = Math.floor(v.y - halfH - 12);
      if (typeof v.hp === 'number' && typeof v.maxHp === 'number' && v.maxHp > 0 && v.hp < v.maxHp) {
        this._drawHpBar(ctx, v.x - 18, topLabelY, 36, v.hp / v.maxHp, '#38f9d7');
        topLabelY -= 16;
      }
      // v3.2 双人战车副驾炮手头标（纯像素十字准星徽章 + 炮手昵称，零系统 Emoji！）
      if (hasGunner) {
        const gLabel = `炮手·${String(v.gunnerName || '道友').slice(0, 6)}`;
        ctx.font = 'bold 9px Microsoft YaHei';
        ctx.textAlign = 'left';
        const gw = Math.ceil(ctx.measureText(gLabel).width) + 20;
        const gx0 = Math.floor(v.x - gw / 2);
        const gy0 = topLabelY - 12;
        ctx.fillStyle = 'rgba(8, 16, 26, 0.90)';
        ctx.fillRect(gx0, gy0, gw, 14);
        ctx.strokeStyle = gunnerFlash > 0 ? '#facc15' : '#38f9d7';
        ctx.lineWidth = 1;
        ctx.strokeRect(gx0 + 0.5, gy0 + 0.5, gw - 1, 13);
        // 左侧 7×7 像素十字准星图标
        const ix = gx0 + 4;
        const iy = gy0 + 3;
        ctx.fillStyle = '#38f9d7';
        ctx.fillRect(ix + 1, iy, 5, 1);
        ctx.fillRect(ix + 1, iy + 6, 5, 1);
        ctx.fillRect(ix, iy + 1, 1, 5);
        ctx.fillRect(ix + 6, iy + 1, 1, 5);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(ix + 3, iy + 1, 1, 5);
        ctx.fillRect(ix + 1, iy + 3, 5, 1);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ix + 3, iy + 3, 1, 1);
        ctx.fillStyle = '#e0f2fe';
        ctx.fillText(gLabel, gx0 + 14, gy0 + 10);
        ctx.textAlign = 'center';
        topLabelY -= 16;
      }
      const p = game.player;
      const isLocalDriver = !!(vRoot.activeVehicleId && vRoot.activeVehicleId === v.id) || !!game.player?.inVehicle;
      const isLocalGunner = !!(p && p.gunnerVehicleId === v.id);
      const isOccupiedByOther = !!(v.occupied || v.boarded) && !isLocalDriver;
      if (!isLocalDriver && !isLocalGunner && p && Math.hypot(p.x - v.x, p.y - v.y) < 76) {
        const canGunner = isOccupiedByOther && !hasGunner && turretWorldPts.length > 0;
        const tag = canGunner
          ? `[F] 副驾炮塔 · ${v.name || '灵能战车'}`
          : `[V] 登车驾驶 · ${v.name || '灵能战车'}`;
        ctx.font = 'bold 9px Microsoft YaHei';
        ctx.textAlign = 'center';
        const tw = Math.ceil(ctx.measureText(tag).width) + 10;
        const lx = Math.floor(v.x - tw / 2);
        const ly = topLabelY - 12;
        ctx.fillStyle = 'rgba(12, 18, 28, 0.88)';
        ctx.fillRect(lx, ly, tw, 13);
        ctx.strokeStyle = canGunner ? '#facc15' : '#38f9d7';
        ctx.lineWidth = 1;
        ctx.strokeRect(lx + 0.5, ly + 0.5, tw - 1, 12);
        ctx.fillStyle = canGunner ? '#fef08a' : '#e0f2fe';
        ctx.fillText(tag, v.x, ly + 10);
      }
    }
  }

  // 5) 宇宙舰队临凡 × 移山填海世界实景（精确对接 orbitalDescent.js ships/strikes/counterBeams/dropPods/fallingWrecks！）
  _renderOrbitalDescentWorldFx(ctx, game, world, elapsed, W, H, cam, lightSources) {
    const od = game?.orbitalDescent || null;
    const rd = game?.raidDirector || null;
    const lowFx = !!this._a11y?.lowFx;
    const rf = !!this._a11y?.reducedFlash;

    // 5A) 横跨半屏的遮天宇宙母舰日蚀巨影 (od.ships[])
    const ships = Array.isArray(od?.ships) ? od.ships : [];
    for (const sh of ships) {
      if (!sh || (sh.hp !== undefined && sh.hp <= 0)) continue;
      const sx = Number.isFinite(sh.x) ? sh.x : cam.x;
      const sy = Number.isFinite(sh.y) ? sh.y : cam.y;
      const sw = Math.max(180, sh.shadowWidth || sh.shadowW || sh.width || 460);
      const shH = Math.max(90, sh.shadowHeight || sh.shadowH || sh.height || 180);
      const isFriendly = !!sh.friendly || sh.faction === 'ally' || sh.faction === 'player' || sh.isOrbitalShip;
      const driftY = Math.sin(elapsed * 0.7 + sx * 0.01) * 6;

      ctx.save();
      ctx.translate(sx, sy + driftY);
      // 外层半影日蚀暗幕
      ctx.fillStyle = isFriendly ? 'rgba(6, 22, 34, 0.22)' : 'rgba(6, 8, 18, 0.34)';
      ctx.beginPath();
      ctx.moveTo(-sw * 0.56, 0);
      ctx.lineTo(-sw * 0.24, -shH * 0.56);
      ctx.lineTo(sw * 0.32, -shH * 0.44);
      ctx.lineTo(sw * 0.58, 0);
      ctx.lineTo(sw * 0.32, shH * 0.44);
      ctx.lineTo(-sw * 0.24, shH * 0.56);
      ctx.closePath();
      ctx.fill();

      // 核心遮天母舰锐利星舰剪影（受击闪白反馈！）
      const hitF = (sh.hitFlash || 0) > 0;
      ctx.fillStyle = hitF
        ? 'rgba(254, 240, 138, 0.36)'
        : (isFriendly ? 'rgba(8, 28, 42, 0.34)' : 'rgba(5, 6, 14, 0.48)');
      ctx.beginPath();
      ctx.moveTo(-sw * 0.48, 0);
      ctx.lineTo(-sw * 0.18, -shH * 0.42);
      ctx.lineTo(sw * 0.28, -shH * 0.32);
      ctx.lineTo(sw * 0.50, 0);
      ctx.lineTo(sw * 0.28, shH * 0.32);
      ctx.lineTo(-sw * 0.18, shH * 0.42);
      ctx.closePath();
      ctx.fill();

      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 3.5);
      const edgeCol = isFriendly ? `rgba(56, 249, 215, ${(0.24 + pulse * 0.18).toFixed(3)})` : `rgba(244, 63, 94, ${(0.22 + pulse * 0.18).toFixed(3)})`;
      ctx.strokeStyle = edgeCol;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = isFriendly ? 'rgba(56, 249, 215, 0.32)' : 'rgba(244, 63, 94, 0.32)';
      ctx.fillRect(-sw * 0.16, -6, sw * 0.36, 12);
      // 巨舰轻简血条与名牌（受击或作战时浮现于舰影中心）
      if (sh.maxHp > 0) {
        this._drawHpBar(ctx, -46, -16, 92, Math.max(0, sh.hp / sh.maxHp), isFriendly ? '#38f9d7' : '#fb7185');
        if (sh.maxShield > 0 && sh.shield > 0) {
          this._drawPixelProgressBar(ctx, -46, -22, 92, Math.max(0, sh.shield / sh.maxShield), '#38bdf8');
        }
        ctx.font = 'bold 10px Microsoft YaHei';
        ctx.textAlign = 'center';
        ctx.fillStyle = isFriendly ? '#a5f3fc' : '#fecdd3';
        ctx.fillText(sh.name || (isFriendly ? '巡天仙舰' : '星海巨舰'), 0, -27);
      }
      ctx.restore();
    }

    // 5B) 碎岳/蒸海擎天垂直天基光矛 (od.strikes[] — 匹配 state: 'beam'|'impact'|'intercepted' 及兼容 firing!)
    const strikes = [
      ...(Array.isArray(od?.strikes) ? od.strikes : []),
      ...(Array.isArray(od?.beams) ? od.beams : []),
    ];
    const skyTopY = cam.y - (H / Math.max(0.4, cam.zoom || 1)) - 120;
    for (const st of strikes) {
      if (!st) continue;
      const isFiring = st.state === 'firing' || st.state === 'beam' || st.state === 'impact' || st.state === 'intercepted' || st.state === 'fade'
        || st.phase === 'firing' || st.phase === 'impact' || st.firing || st.activeBeam || (st.beamLife > 0);
      if (!isFiring) continue;
      const fadeA = st.state === 'fade' ? Math.max(0.12, Math.min(1, (st.timer || 0.4) / Math.max(0.1, st.duration || 0.8))) : 1;
      const bx = Number.isFinite(st.x) ? st.x : ((st.tx ?? 0) * TILE_SIZE + 16);
      const by = Number.isFinite(st.y) ? st.y : ((st.ty ?? 0) * TILE_SIZE + 16);
      const intercepted = !!(st.intercepted || st.state === 'intercepted');
      const endY = intercepted ? (by - 140) : by;
      const kind = st.kind || st.type || 'shatter_mountain';
      const isWater = kind === 'vaporize_water' || kind === 'reclaim_water' || kind === 'fill_sea';
      const isFriendly = !!st.friendly || st.faction === 'ally' || kind === 'orbital_lance' || kind === 'move_mountain' || kind === 'raise_mountain' || kind === 'carve_river';
      const outerCol = isWater ? 'rgba(56, 189, 248, 0.52)'
        : isFriendly ? 'rgba(56, 249, 215, 0.56)'
        : 'rgba(244, 63, 94, 0.56)';
      const midCol = isWater ? '#7dd3fc' : isFriendly ? '#a5f3fc' : '#f97316';
      const bw = (st.beamWidth || st.width || 48) * (0.9 + 0.18 * Math.sin(elapsed * 40));

      ctx.save();
      ctx.globalAlpha = fadeA;
      ctx.fillStyle = outerCol;
      ctx.fillRect(Math.floor(bx - bw / 2), Math.floor(skyTopY), Math.floor(bw), Math.max(10, Math.floor(endY - skyTopY)));
      ctx.fillStyle = midCol;
      ctx.fillRect(Math.floor(bx - bw * 0.28), Math.floor(skyTopY), Math.max(6, Math.floor(bw * 0.56)), Math.max(10, Math.floor(endY - skyTopY)));
      if (!rf) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.floor(bx - bw * 0.12), Math.floor(skyTopY), Math.max(4, Math.floor(bw * 0.24)), Math.max(10, Math.floor(endY - skyTopY)));
      }
      const shockR = (st.radius || 3) * TILE_SIZE * (0.55 + 0.45 * ((elapsed * 2.8) % 1));
      ctx.strokeStyle = intercepted ? '#38f9d7' : midCol;
      ctx.lineWidth = intercepted ? 3.5 : 3;
      ctx.beginPath();
      ctx.ellipse(bx, endY, shockR, shockR * (intercepted ? 0.42 : 0.52), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(bx, endY, intercepted ? 24 : 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      lightSources.push({ x: bx, y: endY, r: 260, color: isWater ? 'rgba(56,189,248,0.36)' : 'rgba(255,140,80,0.38)' });
    }

    // 5C) 我方地面【九霄乾坤拒止巨炮】对天反击光柱 + 【周天护界星穹塔】半空拦截光束！
    const cBeams = [
      ...(Array.isArray(od?.counterBeams) ? od.counterBeams : []),
      ...(Array.isArray(od?.railcannonBeams) ? od.railcannonBeams : []),
      ...(Array.isArray(rd?.railcannonBeams) ? rd.railcannonBeams : []),
      ...(Array.isArray(game.sectFormation?.planetaryDome?.interceptBeams) ? game.sectFormation.planetaryDome.interceptBeams : []),
    ];
    for (const cb of cBeams) {
      if (!cb || (cb.timer !== undefined && cb.timer <= 0) || (cb.life !== undefined && cb.life <= 0)) continue;
      const sx = Number.isFinite(cb.fromX) ? cb.fromX : (Number.isFinite(cb.x) ? cb.x : ((cb.fromTx ?? cb.tx ?? 0) * TILE_SIZE + 48));
      const sy = Number.isFinite(cb.fromY) ? cb.fromY : (Number.isFinite(cb.y) ? cb.y : ((cb.fromTy ?? cb.ty ?? 0) * TILE_SIZE + 16));
      const tx1 = Number.isFinite(cb.toX) ? cb.toX : (Number.isFinite(cb.targetX) ? cb.targetX : sx + 80);
      const ty1 = Number.isFinite(cb.toY) ? cb.toY : (Number.isFinite(cb.targetY) ? cb.targetY : skyTopY);
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 249, 215, 0.45)';
      ctx.lineWidth = 24;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(tx1, ty1); ctx.stroke();
      ctx.strokeStyle = cb.coreColor || '#facc15';
      ctx.lineWidth = 10;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(tx1, ty1); ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(tx1, ty1); ctx.stroke();
      if (!lowFx) {
        for (let k = 0; k < 4; k++) {
          const t = ((elapsed * 3.5 + k * 0.25) % 1);
          const rx = sx + (tx1 - sx) * t;
          const ry = sy + (ty1 - sy) * t;
          ctx.strokeStyle = cb.color || '#38f9d7';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(rx, ry, 14 + t * 10, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();
      lightSources.push({ x: sx, y: sy, r: 220, color: 'rgba(56,249,215,0.34)' });
    }

    // 5C2) 被击毁母舰的燃烧星舰坠骸陨落火球轨迹 (od.fallingWrecks[])
    const fWrecks = Array.isArray(od?.fallingWrecks) ? od.fallingWrecks : [];
    for (const fw of fWrecks) {
      if (!fw || fw.stamped) continue;
      const dur = Math.max(0.1, fw.duration || 1.85);
      const prog = Math.max(0, Math.min(1, Number.isFinite(fw.progress) ? fw.progress : (1 - (fw.timer || 0) / dur)));
      const fx = (fw.startX ?? fw.x) + ((fw.x ?? 0) - (fw.startX ?? fw.x ?? 0)) * prog;
      const fy = (fw.startY ?? (fw.y - 260)) + ((fw.y ?? 0) - (fw.startY ?? ((fw.y ?? 0) - 260))) * prog;
      ctx.save();
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.72)';
      ctx.lineWidth = 18;
      ctx.beginPath(); ctx.moveTo(fx - 40, fy - 72); ctx.lineTo(fx, fy); ctx.stroke();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(fx - 26, fy - 48); ctx.lineTo(fx, fy); ctx.stroke();
      ctx.fillStyle = '#334155';
      ctx.fillRect(Math.floor(fx - 14), Math.floor(fy - 10), 28, 20);
      ctx.fillStyle = '#c084fc';
      ctx.fillRect(Math.floor(fx - 6), Math.floor(fy - 4), 12, 8);
      ctx.restore();
      lightSources.push({ x: fx, y: fy, r: 170, color: 'rgba(255,140,60,0.34)' });
    }

    // 5D) 空投舱天降火流星 (od.dropPods[] / rd.dropPods[])
    const pods = [
      ...(Array.isArray(od?.dropPods) ? od.dropPods : []),
      ...(Array.isArray(rd?.dropPods) ? rd.dropPods : []),
      ...(Array.isArray(rd?.activeRaid?.dropPods) ? rd.activeRaid.dropPods : []),
    ];
    const podSpr = this.sprites.fx?.drop_pod;
    for (const dp of pods) {
      if (!dp || dp.landed) continue;
      const dx = Number.isFinite(dp.x) ? dp.x : ((dp.tx ?? 0) * TILE_SIZE + 16);
      const dy = Number.isFinite(dp.y) ? dp.y : ((dp.ty ?? 0) * TILE_SIZE + 16);
      const prog = Math.max(0, Math.min(1, dp.progress ?? (1 - (dp.timer || 0) / Math.max(0.1, dp.duration || 4))));
      if (prog > 0.55) {
        const dropFrac = (prog - 0.55) / 0.45;
        const curY = dy - (1 - dropFrac) * 420;
        const curX = dx - (1 - dropFrac) * 90;
        ctx.save();
        ctx.strokeStyle = 'rgba(249, 115, 22, 0.72)';
        ctx.lineWidth = 8;
        ctx.beginPath(); ctx.moveTo(curX - 24, curY - 96); ctx.lineTo(curX, curY); ctx.stroke();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(curX - 18, curY - 72); ctx.lineTo(curX, curY); ctx.stroke();
        if (podSpr) ctx.drawImage(podSpr, Math.floor(curX - 12), Math.floor(curY - 12), 24, 24);
        ctx.restore();
        lightSources.push({ x: curX, y: curY, r: 110, color: 'rgba(255,160,60,0.28)' });
      }
    }

    // 5E) 天外星海侦察器（第一幕坠落/悬停实体）
    const probe = rd?.alienProbe || od?.alienProbe || null;
    if (probe && probe.active !== false && !probe.destroyed && Number.isFinite(probe.x) && Number.isFinite(probe.y)) {
      const pSpr = this.sprites.fx?.[`alien_probe_${Math.floor(elapsed * 4) % 2}`] || this.sprites.fx?.alien_probe;
      if (pSpr) {
        ctx.drawImage(pSpr, Math.floor(probe.x - 16), Math.floor(probe.y - 24), 32, 32);
      }
      if (!lowFx) {
        ctx.save();
        ctx.fillStyle = 'rgba(192, 132, 252, 0.16)';
        ctx.beginPath();
        ctx.moveTo(probe.x, probe.y);
        ctx.lineTo(probe.x - 32, probe.y + 42);
        ctx.lineTo(probe.x + 32, probe.y + 42);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      lightSources.push({ x: probe.x, y: probe.y - 8, r: 115, color: 'rgba(192,132,252,0.26)' });
    }
  }

  // 5F) 灵舟坠降开局：着陆焦痕、残舱碎壳与火流星逃生灵舱坠落动画！
  _renderOpeningDropPods(ctx, game, elapsed, lightSources) {
    const lowFx = !!this._a11y?.lowFx;
    const marks = Array.isArray(game.openingScorchMarks) ? game.openingScorchMarks : [];
    for (const m of marks) {
      if (!m || !Number.isFinite(m.x) || !Number.isFinite(m.y)) continue;
      const mx = Math.floor(m.x);
      const my = Math.floor(m.y);
      const seed = Math.abs((mx * 31 + my * 17) | 0);
      const tilt = ((seed % 7) - 3) * 0.14;
      const rx = 12 + (seed % 4);
      const ry = 5.2 + (seed % 3) * 0.7;
      // 余烟散尽后自然淡化为含蓄草坪浅痕，绝不长期像脏椭圆印章
      const freshRatio = m.smokeTimer > 0 ? Math.min(1, m.smokeTimer / 16) : 0;
      const scorchAlpha = 0.18 + freshRatio * 0.18;
      ctx.save();
      ctx.translate(mx, my + 6);
      // 柔和自然翻土/焦痕边缘（不对称微倾）
      ctx.fillStyle = `rgba(38, 32, 24, ${(scorchAlpha * 0.75).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, tilt, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(22, 18, 14, ${(scorchAlpha * 0.90).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse((seed % 3) - 1, 0.5, rx * 0.62, ry * 0.58, -tilt * 0.5, 0, Math.PI * 2);
      ctx.fill();

      // 2× HD 细碎古铜青玉灵舱残片与翻土碎石 + 新生草芽
      ctx.scale(0.5, 0.5);
      const s1x = -14 + (seed % 7);
      const s1y = -4 + ((seed >> 2) % 6);
      const s2x = 8 + ((seed >> 4) % 7);
      const s2y = 2 + ((seed >> 6) % 5);
      // 残片1（斜切古铜甲片 + 青玉灵纹）
      ctx.fillStyle = '#251e16';
      ctx.fillRect(s1x - 1, s1y - 1, 9, 5);
      ctx.fillStyle = '#8b6a3c';
      ctx.fillRect(s1x, s1y, 7, 3);
      ctx.fillStyle = '#c8a466';
      ctx.fillRect(s1x, s1y, 5, 1);
      ctx.fillStyle = '#57c4ad';
      ctx.fillRect(s1x + 2, s1y + 1, 3, 1);
      // 残片2（细碎青铜弧片）
      ctx.fillStyle = '#251e16';
      ctx.fillRect(s2x - 1, s2y - 1, 7, 4);
      ctx.fillStyle = '#745834';
      ctx.fillRect(s2x, s2y, 5, 2);
      ctx.fillStyle = '#b49258';
      ctx.fillRect(s2x + 1, s2y, 3, 1);
      // 边缘几簇翠绿草丝，让坠痕与青玉草甸柔和融为一体
      ctx.fillStyle = '#608c5f';
      ctx.fillRect(-rx + 2, -ry - 2, 1, 3);
      ctx.fillRect(-rx + 4, -ry - 1, 1, 2);
      ctx.fillRect(rx - 4, ry - 2, 1, 3);
      ctx.fillStyle = '#7aa874';
      ctx.fillRect(-rx + 2, -ry - 3, 1, 1);
      ctx.restore();

      // 着陆后 16 秒内缓缓升腾的余烟微缕
      if (!lowFx && m.smokeTimer > 0) {
        ctx.save();
        const sAlpha = Math.min(0.36, (m.smokeTimer / 16) * 0.36);
        for (let k = 0; k < 2; k++) {
          const drift = ((elapsed * 14 + k * 15 + mx * 0.1) % 24);
          const sw = Math.sin(elapsed * 2.2 + k * 2 + mx) * 3.5;
          ctx.fillStyle = `rgba(210, 218, 214, ${(sAlpha * (1 - drift / 24)).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(mx + sw, my - 2 - drift, 2.5 + drift * 0.12, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    const pods = Array.isArray(game.openingDropPods) ? game.openingDropPods : [];
    const podSpr = this.sprites.fx?.drop_pod;
    for (const dp of pods) {
      if (!dp || !Number.isFinite(dp.x) || !Number.isFinite(dp.y)) continue;
      if (dp.landed) {
        if (!lowFx && dp.shockTimer > 0) {
          const sf = 1 - dp.shockTimer / 0.65;
          ctx.save();
          ctx.strokeStyle = `rgba(232, 207, 140, ${(0.65 * (1 - sf)).toFixed(3)})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(dp.x, dp.y + 6, 12 + sf * 36, 5 + sf * 15, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        continue;
      }
      const activeT = (dp.elapsed || 0) - (dp.delay || 0);
      if (activeT < 0) continue;
      const prog = Math.max(0, Math.min(1, activeT / Math.max(0.1, dp.duration || 0.8)));
      const ease = prog * prog;
      const curX = dp.x - (1 - ease) * 86;
      const curY = dp.y - (1 - ease) * 247;
      ctx.save();
      // 落点预警柔光圈与逐渐清晰的地表影子
      ctx.fillStyle = `rgba(12, 18, 20, ${(0.12 + ease * 0.34).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(dp.x, dp.y + 6, 6 + ease * 11, 2.5 + ease * 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(218, 178, 92, ${(0.25 + prog * 0.55).toFixed(3)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(dp.x, dp.y + 6, 18 - ease * 6, 8 - ease * 2.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      // 高轨大气摩擦金青火流星拖尾
      if (!lowFx) {
        ctx.strokeStyle = 'rgba(216, 148, 56, 0.72)';
        ctx.lineWidth = 9;
        ctx.beginPath(); ctx.moveTo(curX - 30, curY - 96); ctx.lineTo(curX, curY); ctx.stroke();
        ctx.strokeStyle = 'rgba(250, 224, 144, 0.90)';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(curX - 22, curY - 70); ctx.lineTo(curX, curY); ctx.stroke();
        ctx.strokeStyle = 'rgba(98, 226, 208, 0.75)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(curX - 12, curY - 38); ctx.lineTo(curX, curY); ctx.stroke();
      }
      if (podSpr) {
        const w = podSpr.drawW || 26, h = podSpr.drawH || 26;
        ctx.drawImage(podSpr, Math.floor(curX - w/2), Math.floor(curY - h/2), w, h);
      } else {
        ctx.fillStyle = '#28545b';
        ctx.fillRect(Math.floor(curX - 7), Math.floor(curY - 9), 14, 16);
        ctx.fillStyle = '#d4a652';
        ctx.fillRect(Math.floor(curX - 5), Math.floor(curY - 6), 10, 4);
        ctx.fillStyle = '#52cfbe';
        ctx.fillRect(Math.floor(curX - 2), Math.floor(curY - 1), 4, 4);
      }
      ctx.restore();
      lightSources.push({ x: curX, y: curY, r: 120, color: 'rgba(232,186,92,0.32)' });
    }
  }

  // 6) 天穹极光裂变（高轨母舰临凡或天基伟力施展时的宏大天际极光幕！严居 5.45 预警红圈之下！）
  _renderSkyAuroraFission(ctx, game, W, H, elapsed) {
    const od = game?.orbitalDescent;
    if (!od) return;
    const lowFx = !!this._a11y?.lowFx;
    const rf = !!this._a11y?.reducedFlash;
    const hasShips = Array.isArray(od.ships) && od.ships.some(s => s && (s.hp === undefined || s.hp > 0));
    const intensity = Math.max(
      Number.isFinite(od.auroraIntensity) ? od.auroraIntensity : 0,
      hasShips ? 0.72 : 0,
      od.active ? 0.55 : 0
    );
    if (intensity <= 0.04 || lowFx) return;

    const aBoost = intensity * (rf ? 0.45 : 1);
    const bandCount = 5;
    ctx.save();
    // 遮天母舰日蚀氛围薄纱 (od.eclipseAlpha，严居 5.45 预警圈之下！)
    const ecl = Number.isFinite(od.eclipseAlpha) ? Math.max(0, Math.min(0.45, od.eclipseAlpha)) : 0;
    if (ecl > 0.02) {
      ctx.fillStyle = `rgba(10, 8, 22, ${(ecl * (rf ? 0.65 : 1)).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    }
    for (let i = 0; i < bandCount; i++) {
      const sway = Math.sin(elapsed * (0.45 + i * 0.12) + i * 1.7) * 65;
      const x0 = (W * (i + 0.5)) / bandCount + sway;
      const bw = 110 + (i % 3) * 48;
      const bh = H * (0.28 + 0.08 * Math.sin(elapsed * 0.7 + i));
      const g = ctx.createLinearGradient(x0, 0, x0 + 35, bh);
      const colRgb = i % 3 === 0 ? '56, 249, 215' : i % 3 === 1 ? '168, 85, 247' : '244, 63, 94';
      g.addColorStop(0, `rgba(${colRgb}, ${(0.20 * aBoost).toFixed(3)})`);
      g.addColorStop(0.55, `rgba(${colRgb}, ${(0.09 * aBoost).toFixed(3)})`);
      g.addColorStop(1, `rgba(${colRgb}, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x0 - bw * 0.5, 0);
      ctx.lineTo(x0 + bw * 0.5, 0);
      ctx.lineTo(x0 + bw * 0.35 + 40, bh);
      ctx.lineTo(x0 - bw * 0.35 + 40, bh);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // 7) Layer 5.45 绝对置顶：天基光矛 3.5s 锁定预警圈 + 空投舱 4s 落点预警圈（绝不被黑夜/日蚀/极光遮挡！）
  _renderOrbitalStrikeWarnings(ctx, game, elapsed) {
    const od = game?.orbitalDescent || null;
    const rd = game?.raidDirector || null;
    const strikes = Array.isArray(od?.strikes) ? od.strikes : [];
    for (const st of strikes) {
      if (!st || st.state === 'done' || st.phase === 'done' || st.resolved) continue;
      const isWarn = st.state === 'telegraph' || st.phase === 'warning' || st.phase === 'lock' || st.phase === 'charging'
        || (!st.state && !st.firing && !st.activeBeam && (st.timer > 0 || st.remaining > 0));
      if (!isWarn) continue;
      const bx = Number.isFinite(st.x) ? st.x : ((st.tx ?? 0) * TILE_SIZE + 16);
      const by = Number.isFinite(st.y) ? st.y : ((st.ty ?? 0) * TILE_SIZE + 16);
      const rPx = Math.max(28, (st.radius || 3) * TILE_SIZE);
      const dur = Math.max(0.2, st.duration || st.warnDuration || 3.5);
      const rem = Number.isFinite(st.remaining) ? st.remaining : (Number.isFinite(st.timer) ? st.timer : dur * 0.5);
      const prog = Math.max(0, Math.min(1, 1 - rem / dur));
      const isWater = st.kind === 'vaporize_water' || st.kind === 'reclaim_water';
      const col = isWater ? '#38bdf8' : '#ff2d55';
      const fill = isWater ? 'rgba(56, 189, 248, 0.20)' : 'rgba(255, 45, 85, 0.22)';

      ctx.save();
      ctx.fillStyle = fill;
      ctx.beginPath(); ctx.arc(bx, by, rPx, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(bx, by, rPx, 0, Math.PI * 2); ctx.stroke();
      // 收缩倒计时内圈 + 十字锁定准星
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(bx, by, Math.max(6, rPx * (1 - prog)), 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(bx - 12, by); ctx.lineTo(bx + 12, by);
      ctx.moveTo(bx, by - 12); ctx.lineTo(bx, by + 12);
      ctx.stroke();
      ctx.font = 'bold 10px Microsoft YaHei';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#090e16';
      const label = isWater ? `蒸海轨炮 ${rem.toFixed(1)}s` : `天基光矛 ${rem.toFixed(1)}s`;
      ctx.fillText(label, bx + 1, by - rPx - 5);
      ctx.fillStyle = '#fef08a';
      ctx.fillText(label, bx, by - rPx - 6);
      ctx.restore();
    }

    const pods = [
      ...(Array.isArray(od?.dropPods) ? od.dropPods : []),
      ...(Array.isArray(rd?.dropPods) ? rd.dropPods : []),
      ...(Array.isArray(rd?.activeRaid?.dropPods) ? rd.activeRaid.dropPods : []),
    ];
    for (const dp of pods) {
      if (!dp || dp.landed) continue;
      const dx = Number.isFinite(dp.x) ? dp.x : ((dp.tx ?? 0) * TILE_SIZE + 16);
      const dy = Number.isFinite(dp.y) ? dp.y : ((dp.ty ?? 0) * TILE_SIZE + 16);
      const dur = Math.max(0.2, dp.duration || 4.0);
      const rem = Number.isFinite(dp.timer) ? dp.timer : (Number.isFinite(dp.remaining) ? dp.remaining : dur * 0.5);
      const prog = Math.max(0, Math.min(1, 1 - rem / dur));
      const rPx = 30;
      ctx.save();
      ctx.fillStyle = 'rgba(249, 115, 22, 0.22)';
      ctx.beginPath(); ctx.arc(dx, dy, rPx, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.lineDashOffset = -elapsed * 20;
      ctx.beginPath(); ctx.arc(dx, dy, rPx, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#fef08a';
      ctx.beginPath(); ctx.arc(dx, dy, Math.max(4, rPx * (1 - prog)), 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
  }

  // =========================================================================
  // v3.1.0 大地图极简减字 · 物理爆装光柱磁吸 · 联机队友与聊天气泡渲染
  // =========================================================================

  // 统一世界标签显隐判据：默认隐藏 80%+ 悬浮文字汤，仅悬停 2.5 格 / 靠近 4.5 格 / 规划态轻现！
  _shouldShowWorldLabel(game, wx, wy, opts = {}) {
    if (opts.force) return true;
    if (!Number.isFinite(wx) || !Number.isFinite(wy)) return false;
    if (opts.allowBuild && (game?.buildSelection || game?.controlMode === 'colony')) return true;
    const hoverPx = (opts.hoverTiles ?? 2.5) * TILE_SIZE;
    const mwx = game?.mouse?.worldX;
    const mwy = game?.mouse?.worldY;
    if (Number.isFinite(mwx) && Number.isFinite(mwy) && Math.hypot(mwx - wx, mwy - wy) <= hoverPx) {
      return true;
    }
    const nearPx = (opts.nearTiles ?? 4.5) * TILE_SIZE;
    const p = game?.player;
    if (p && Number.isFinite(p.x) && Number.isFinite(p.y) && Math.hypot(p.x - wx, p.y - wy) <= nearPx) {
      return true;
    }
    return false;
  }

  // 一次性 WeakMap 纯 GPU 调色缓存（0 getImageData、0 主线程回读阻塞，< 0.15ms 冷烘焙 / 0.00ms 复用！）
  // 不改动 landmarks.js 源码，以纯 GPU 饱和度收敛 + 温润古纸柔罩将芭比粉桃树与荧光冰晶自然融入国风墨玉画风！
  _getHarmonizedLandmarkCanvas(src) {
    if (!src || typeof document === 'undefined' || !src.width || !src.height) return src;
    if (!this._lmHarmonizedCache) this._lmHarmonizedCache = new WeakMap();
    const cached = this._lmHarmonizedCache.get(src);
    if (cached) return cached;
    try {
      const c = document.createElement('canvas');
      c.width = src.width;
      c.height = src.height;
      const g = c.getContext('2d');
      g.imageSmoothingEnabled = false;
      // 1) 纯 GPU 饱和度收敛（将刺眼 #f472b6 / #ec4899 / #22d3ee 直接收敛为温润国风柔樱与清透冰玉！）
      g.filter = 'saturate(0.58) brightness(0.98) contrast(0.96)';
      g.drawImage(src, 0, 0);
      g.filter = 'none';
      // 2) source-atop 极薄温润古宣纸微罩（统一光色温，保留 100% 透明边界与像素锐度）
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = 'rgba(220, 206, 192, 0.14)';
      g.fillRect(0, 0, c.width, c.height);
      g.globalCompositeOperation = 'source-over';
      this._lmHarmonizedCache.set(src, c);
      return c;
    } catch (_e) {
      this._lmHarmonizedCache.set(src, src);
      return src;
    }
  }

  // 零 GC 单态直调封装器（彻底移除慢速 JS Proxy 陷阱！直接以纯对象方法+getter/setter 让 V8 满速内联，静默滤除远距文字牌/Emoji/径向渐变并柔和统一色板！）
  _getLandmarkQuietCtx(ctx, game) {
    this._lmFilterGame = game;
    this._lmFilterTarget = ctx;
    this._lmSuppressTagOps = 0;
    this._lmArmedTag = false;
    if (!this._lmQuietProxy) {
      const self = this;
      const colorCache = Object.create(null);
      const remapColor = (v) => {
        if (typeof v !== 'string') return v;
        const hit = colorCache[v];
        if (hit !== undefined) return hit;
        const low = v.toLowerCase();
        let out = v;
        if (low === '#f472b6') out = '#d98d9c';
        else if (low === '#ec4899') out = '#c77587';
        else if (low === '#f9a8d4') out = '#e8b8c2';
        else if (low === '#db2777') out = '#b36679';
        else if (low === '#22d3ee') out = '#6ebbc4';
        else if (low === '#00f5ff') out = '#7bc4cc';
        else if (low.includes('249,168,212') || low.includes('249, 168, 212')) {
          out = v.replace(/249,\s*168,\s*212/g, '224,164,178');
        } else if (low.includes('34,211,238') || low.includes('34, 211, 238')) {
          out = v.replace(/34,\s*211,\s*238/g, '116,188,198');
        }
        colorCache[v] = out;
        return out;
      };
      const wrapper = {
        get fillStyle() { return self._lmFilterTarget.fillStyle; },
        set fillStyle(value) {
          if (value === self._lmGradStub) {
            self._lmPendingGlow = true;
            return;
          }
          self._lmPendingGlow = false;
          self._lmFilterTarget.fillStyle = remapColor(value);
        },
        get strokeStyle() { return self._lmFilterTarget.strokeStyle; },
        set strokeStyle(value) { self._lmFilterTarget.strokeStyle = remapColor(value); },
        get globalAlpha() { return self._lmFilterTarget.globalAlpha; },
        set globalAlpha(v) { self._lmFilterTarget.globalAlpha = v; },
        get lineWidth() { return self._lmFilterTarget.lineWidth; },
        set lineWidth(v) { self._lmFilterTarget.lineWidth = v; },
        get font() { return self._lmFilterTarget.font; },
        set font(v) { self._lmFilterTarget.font = v; },
        get textAlign() { return self._lmFilterTarget.textAlign; },
        set textAlign(v) { self._lmFilterTarget.textAlign = v; },
        get textBaseline() { return self._lmFilterTarget.textBaseline; },
        set textBaseline(v) { self._lmFilterTarget.textBaseline = v; },
        get imageSmoothingEnabled() { return self._lmFilterTarget.imageSmoothingEnabled; },
        set imageSmoothingEnabled(v) { self._lmFilterTarget.imageSmoothingEnabled = v; },
        get globalCompositeOperation() { return self._lmFilterTarget.globalCompositeOperation; },
        set globalCompositeOperation(v) { self._lmFilterTarget.globalCompositeOperation = v; },
        get shadowBlur() { return self._lmFilterTarget.shadowBlur; },
        set shadowBlur(v) { self._lmFilterTarget.shadowBlur = v; },
        get shadowColor() { return self._lmFilterTarget.shadowColor; },
        set shadowColor(v) { self._lmFilterTarget.shadowColor = v; },

        createRadialGradient(x0, y0, _r0, _x1, _y1, r1) {
          const stub = self._lmGradStub;
          stub.x = x0;
          stub.y = y0;
          stub.r = r1;
          stub.col = '';
          stub.alpha = 0.25;
          return stub;
        },
        createLinearGradient(x0, y0, x1, y1) { return self._lmFilterTarget.createLinearGradient(x0, y0, x1, y1); },
        measureText(text) {
          self._lmArmedTag = true;
          return self._lmFilterTarget.measureText(stripCanvasEmoji(text));
        },
        drawImage(img, ...args) {
          const real = self._lmFilterTarget;
          const isCanvas = !img?._courtEffect && typeof HTMLCanvasElement !== 'undefined' && img instanceof HTMLCanvasElement;
          let drawSrc = img;
          if (isCanvas && img.width >= 48 && img.height >= 48) {
            let dx = args[0], dy = args[1], dw = args[2] ?? img.width, dh = args[3] ?? img.height;
            if (args.length >= 8) { dx = args[4]; dy = args[5]; dw = args[6]; dh = args[7]; }
            if (!self._a11y?.lowFx && Number.isFinite(dx) && Number.isFinite(dy) && Number.isFinite(dw) && Number.isFinite(dh)) {
              const footX = dx + dw * 0.5;
              const footY = dy + dh * 0.89;
              if (self._gpuActiveThisFrame && self.gpu) {
                self.gpu.pushShadow(footX + dw * 0.08, footY + 4, dw * 0.34, Math.max(7, dh * 0.095), 0.28, { rotation: 0.18 });
                self.gpu.pushShadow(footX, footY, dw * 0.24, Math.max(5, dh * 0.065), 0.36);
              } else {
                real.save();
                real.fillStyle = 'rgba(7, 13, 18, 0.24)';
                real.beginPath();
                real.ellipse(footX + dw * 0.08, footY + 4, dw * 0.34, Math.max(7, dh * 0.095), 0.18, 0, Math.PI * 2);
                real.fill();
                real.fillStyle = 'rgba(6, 11, 16, 0.32)';
                real.beginPath();
                real.ellipse(footX, footY, dw * 0.24, Math.max(5, dh * 0.065), 0, 0, Math.PI * 2);
                real.fill();
                real.restore();
              }
            }
            if (img.drawW*2!==img.width||img.drawH*2!==img.height) drawSrc = self._getHarmonizedLandmarkCanvas(img);
          } else if (isCanvas && img.width >= 16 && img.width < 48 && args.length >= 4 && !self._a11y?.lowFx) {
            const dx = args[0], dy = args[1], dw = args[2], dh = args[3];
            if (Number.isFinite(dx) && Number.isFinite(dy) && dw <= 42 && dh <= 48) {
              if (self._gpuActiveThisFrame && self.gpu) {
                self.gpu.pushShadow(dx + dw * 0.5 + 3, dy + dh - 1, dw * 0.38, 4, 0.26, { rotation: 0.18 });
              } else {
                real.save();
                real.fillStyle = 'rgba(7, 13, 18, 0.22)';
                real.beginPath();
                real.ellipse(dx + dw * 0.5 + 3, dy + dh - 1, dw * 0.38, 4, 0.18, 0, Math.PI * 2);
                real.fill();
                real.restore();
              }
            }
          }
          real.imageSmoothingEnabled = false;
          return real.drawImage(drawSrc, ...args);
        },
        fillRect(x, y, w, h) {
          const real = self._lmFilterTarget;
          if (self._lmPendingGlow) {
            self._lmPendingGlow = false;
            const st = self._lmGradStub;
            const info = self._pickLightGlowInfo(st.col);
            self._drawGlowTex(real, info.key, st.x, st.y, st.r, Math.min(0.65, st.alpha));
            return;
          }
          if (self._lmArmedTag && h === 13) {
            self._lmArmedTag = false;
            const cx = x + w * 0.5;
            const cy = y + 48;
            if (!self._shouldShowWorldLabel(self._lmFilterGame, cx, cy, { nearTiles: 4.5, hoverTiles: 2.5, allowBuild: true })) {
              self._lmSuppressTagOps = 4;
              return;
            }
          } else if (self._lmSuppressTagOps > 0) {
            self._lmSuppressTagOps--;
            return;
          }
          return real.fillRect(x, y, w, h);
        },
        strokeRect(x, y, w, h) {
          if (self._lmSuppressTagOps > 0) {
            self._lmSuppressTagOps--;
            return;
          }
          return self._lmFilterTarget.strokeRect(x, y, w, h);
        },
        fillText(text, x, y, maxW) {
          self._lmArmedTag = false;
          if (self._lmSuppressTagOps > 0) {
            self._lmSuppressTagOps = 0;
            return;
          }
          const clean = stripCanvasEmoji(text);
          if (!clean) return;
          const real = self._lmFilterTarget;
          return maxW === undefined ? real.fillText(clean, x, y) : real.fillText(clean, x, y, maxW);
        },
        save() { self._lmFilterTarget.save(); },
        restore() { self._lmFilterTarget.restore(); },
        translate(x, y) { self._lmFilterTarget.translate(x, y); },
        rotate(a) { self._lmFilterTarget.rotate(a); },
        scale(x, y) { self._lmFilterTarget.scale(x, y); },
        beginPath() { self._lmFilterTarget.beginPath(); },
        closePath() { self._lmFilterTarget.closePath(); },
        moveTo(x, y) { self._lmFilterTarget.moveTo(x, y); },
        lineTo(x, y) { self._lmFilterTarget.lineTo(x, y); },
        arc(x, y, r, s, e, ccw) { self._lmFilterTarget.arc(x, y, r, s, e, ccw); },
        ellipse(x, y, rx, ry, rot, s, e, ccw) { self._lmFilterTarget.ellipse(x, y, rx, ry, rot, s, e, ccw); },
        fill() { self._lmFilterTarget.fill(); },
        stroke() { self._lmFilterTarget.stroke(); },
        setLineDash(seg) { self._lmFilterTarget.setLineDash(seg); },
      };
      this._lmQuietProxy = wrapper;
    }
    return this._lmQuietProxy;
  }

  // 解析联机队友列表（兼容 Array / Map / Object，自动按当前图层过滤并分配差异化仙袍光环色！）
  _getRemotePlayersList(game) {
    const raw = game?.multiplayer?.remotePlayers;
    if (!raw) return [];
    const palette = ['#38f9d7', '#38bdf8', '#f472b6', '#facc15', '#c084fc', '#fb923c', '#4ade80', '#e879f9'];
    const arr = Array.isArray(raw)
      ? raw
      : (raw instanceof Map ? Array.from(raw.values()) : (typeof raw === 'object' ? Object.values(raw) : []));
    const out = [];
    const curLayer = game.activeLayer || 'surface';
    for (let i = 0; i < arr.length; i++) {
      const rp = arr[i];
      if (!rp || !Number.isFinite(rp.x) || !Number.isFinite(rp.y)) continue;
      if (rp.layer && rp.layer !== curLayer) continue;
      if (rp.hp !== undefined && rp.hp <= 0 && !rp.downed) continue;
      if (!rp._auraCol) {
        let h = i;
        const key = String(rp.id || rp.peerId || rp.nickname || rp.name || i);
        for (let k = 0; k < key.length; k++) h = (h * 31 + key.charCodeAt(k)) | 0;
        rp._auraCol = rp.color || palette[posMod(h, palette.length)];
      }
      out.push(rp);
    }
    return out;
  }

  // 1) 物理爆落战利品、稀有度光柱、4.5 格磁吸星光弧线 & 发光旧世军火补给箱！
  _renderLootDrops(ctx, game, elapsed, lightSources) {
    this._hoverTrophy=null;
    if (!game.starterCrates?.length && !game.lootDrops?.length && !game._netAuthority?.activeDrops?.size) return;
    const lowFx = !!this._a11y?.lowFx;
    const curLayer = game.activeLayer || 'surface';
    const p = game.player;

    // 1A) 开局 60 秒发光旧世军火补给箱 (game.starterCrates[])
    const crates = Array.isArray(game.starterCrates) ? game.starterCrates : [];
    for (const cr of crates) {
      if (!cr || cr.opened || (cr.hp !== undefined && cr.hp <= 0)) continue;
      if ((cr.layer || 'surface') !== curLayer) continue;
      if (!Number.isFinite(cr.x) || !Number.isFinite(cr.y)) continue;
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 4.6 + cr.x * 0.05);
      const cx = Math.floor(cr.x);
      const cy = Math.floor(cr.y);
      this._drawPixelShadow(ctx, cx, cy + 12, 28, 8);
      if (!lowFx) {
        // 温润古金青玉宝光柱，开局首分钟清晰醒目且不刺眼！
        const bg = ctx.createLinearGradient(cx, cy + 4, cx, cy - 58);
        bg.addColorStop(0, `rgba(218, 178, 92, ${(0.28 + pulse * 0.16).toFixed(3)})`);
        bg.addColorStop(0.55, `rgba(79, 209, 197, ${(0.12 + pulse * 0.08).toFixed(3)})`);
        bg.addColorStop(1, 'rgba(79, 209, 197, 0)');
        ctx.fillStyle = bg;
        ctx.fillRect(cx - 9, cy - 58, 18, 62);
      }
      const cSpr = this.sprites.buildings?.tomb_chest || this.sprites.props?.ruin_hardware;
      if (cSpr) {
        ctx.drawImage(cSpr, cx - 16, cy - 18, 32, 32);
      } else {
        ctx.fillStyle = '#0f172a'; ctx.fillRect(cx - 12, cy - 10, 24, 20);
        ctx.fillStyle = '#b08039'; ctx.fillRect(cx - 11, cy - 9, 22, 18);
        ctx.fillStyle = '#52cfbe'; ctx.fillRect(cx - 4, cy - 3, 8, 6);
      }
      if (cr.maxHp > 0 && cr.hp < cr.maxHp) {
        this._drawHpBar(ctx, cx - 14, cy - 24, 28, cr.hp / cr.maxHp, '#d4ae5e');
      }
      if (this._shouldShowWorldLabel(game, cx, cy, { nearTiles: 4.5, hoverTiles: 2.5 })) {
        const tag = '[F/打] 军火箱';
        ctx.font = 'bold 9px Microsoft YaHei';
        ctx.textAlign = 'center';
        const tw = Math.ceil(ctx.measureText(tag).width) + 8;
        ctx.fillStyle = 'rgba(18, 16, 13, 0.90)';
        ctx.fillRect(cx - Math.floor(tw / 2), cy - 34, tw, 12);
        ctx.strokeStyle = '#c9a050';
        ctx.lineWidth = 1;
        ctx.strokeRect(cx - Math.floor(tw / 2) + 0.5, cy - 33.5, tw - 1, 11);
        ctx.fillStyle = '#f0dfa6';
        ctx.fillText(tag, cx, cy - 25);
      }
      lightSources.push({ x: cx, y: cy, r: 104, color: 'rgba(222,184,102,0.22)' });
    }

    // 同一份战果使用相同散落轨迹。真正拾取须等房间判定胜者。
    const coopDrops = game._netAuthority?.activeDrops;
    if (coopDrops instanceof Map && coopDrops.size > 0) {
      ctx.save();
      const now=Date.now();
      for (const drop of coopDrops.values()) {
        if (!drop || !Number.isFinite(drop.x) || !Number.isFinite(drop.y)) continue;
        if (drop.layer && drop.layer !== curLayer) continue;
        if (drop.meta?.combat) {
          const slot=(Number(drop.meta.slot)||0)%9;
          const angle=slot*2.39996, r=slot?14+slot*1.4:0;
          const log=drop.itemId==='wood' && this.sprites.props?.['woodland_log_'+(drop.qty>2?'c':drop.qty===2?'b':'a')];
          const delay=drop.meta.delay||940, impact=log && delay>=1800 ? 620 : 0;
          if (impact && now-drop.ts<impact) continue;
          const trophy=isTrophy(drop);
          const flight=trophy?Math.min(delay,.82*1000):delay-impact;
          const t=Math.max(0,Math.min(1,(now-drop.ts-impact)/flight));
          const progress=lowFx?1:Math.min(1,t*1.3);
          const x=Math.round(drop.x+r*Math.cos(angle)*progress);
          const y=Math.round(drop.y+r*Math.sin(angle)*progress*.76);
          const arc=lowFx?0:t<.68?26*(1-((t-.34)/.34)**2):5*Math.sin((t-.68)*9.81748);
          const iy=y-Math.round(t<1?(log?arc*.45:arc):lowFx||log?0:Math.sin(elapsed*4+angle));
          this._drawPixelShadow(ctx,x,y+3,14,4);
          const sprite=this.sprites.getItemSprite?.(drop.itemId) || this.sprites.items?.[drop.itemId] || this.sprites.items?.field_logistics;
          if (log) ctx.drawImage(log,x-log.drawW/2,iy-log.drawH+2,log.drawW,log.drawH);
          else if (sprite && trophy) drawTrophy(ctx,this,game,drop,sprite,x,iy,false);
          else if (sprite) ctx.drawImage(sprite,x-9,iy-16,18,18);
          if (drop.qty>1) {
            ctx.font='bold 9px monospace';
            ctx.textAlign='right';
            ctx.strokeStyle='#13232e';
            ctx.lineWidth=2;
            ctx.fillStyle='#ffeeb9';
            ctx.strokeText(String(drop.qty),x+10,iy+1);
            ctx.fillText(String(drop.qty),x+10,iy+1);
          }
          continue;
        }
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 5.2 + drop.x * 0.04);
        const dx = Math.floor(drop.x);
        const dy = Math.floor(drop.y);
        const hover = Math.sin(elapsed * 4.4 + drop.y * 0.05) * 2.4;
        this._drawPixelShadow(ctx, dx, dy + 9, 20, 6);
        if (!lowFx) {
          const bg = ctx.createLinearGradient(dx, dy + 4, dx, dy - 44);
          bg.addColorStop(0, `rgba(56, 249, 215, ${(0.34 + pulse * 0.18).toFixed(3)})`);
          bg.addColorStop(0.55, `rgba(250, 204, 21, ${(0.18 + pulse * 0.10).toFixed(3)})`);
          bg.addColorStop(1, 'rgba(56, 249, 215, 0)');
          ctx.fillStyle = bg;
          ctx.fillRect(dx - 7, dy - 44, 14, 48);
        }
        // 像素玉锦礼匣（青玉金边 + 丝带结，0 系统 Emoji）
        const by = Math.floor(dy - 12 - hover);
        const parcel=this.sprites.items?.field_logistics || this.sprites.items?.[drop.itemId];
        if(parcel)ctx.drawImage(parcel,dx-11,by-11,22,22);

        const nearDist = p ? Math.hypot(p.x - drop.x, p.y - drop.y) : Infinity;
        const showLabel = nearDist <= 72 || this._shouldShowWorldLabel(game, dx, dy, { nearTiles: 4.5, hoverTiles: 2.5 });
        if (showLabel) {
          const itemDef = game.ITEMS?.[drop.itemId];
          const itemName = stripCanvasEmoji(itemDef?.name || drop.itemId || '物资').slice(0, 8);
          const tag = nearDist <= 72
            ? `[F] 拾取赠礼 · ${itemName} x${drop.qty}`
            : `${itemName} x${drop.qty}`;
          ctx.font = 'bold 9px Microsoft YaHei';
          ctx.textAlign = 'center';
          const tw = Math.ceil(ctx.measureText(tag).width) + 10;
          ctx.fillStyle = 'rgba(10, 18, 26, 0.92)';
          ctx.fillRect(dx - Math.floor(tw / 2), by - 24, tw, 13);
          ctx.strokeStyle = nearDist <= 72 ? '#38f9d7' : '#e9c46a';
          ctx.lineWidth = 1;
          ctx.strokeRect(dx - Math.floor(tw / 2) + 0.5, by - 23.5, tw - 1, 12);
          ctx.fillStyle = nearDist <= 72 ? '#99f6e4' : '#fde68a';
          ctx.fillText(tag, dx, by - 14);
        }
        lightSources.push({ x: dx, y: dy - 4, r: 86, color: 'rgba(56,249,215,0.20)' });
      }
      ctx.restore();
    }

    // 1B) 物理爆落战利品 + 稀有度光柱 + 磁吸星光弧线 (game.lootDrops[])
    const drops = Array.isArray(game.lootDrops) ? game.lootDrops : [];
    if (drops.length === 0) return;

    const RARITY_STYLES = {
      legendary: { col: '#facc15', rgb: '250, 204, 21', beamH: 68, beamW: 12, lightR: 78 },
      mythic:    { col: '#facc15', rgb: '250, 204, 21', beamH: 72, beamW: 14, lightR: 84 },
      epic:      { col: '#c084fc', rgb: '192, 132, 252', beamH: 52, beamW: 10, lightR: 62 },
      rare:      { col: '#38bdf8', rgb: '56, 189, 248',  beamH: 38, beamW: 8,  lightR: 48 },
      uncommon:  { col: '#4ade80', rgb: '74, 222, 128',  beamH: 26, beamW: 6,  lightR: 0 },
      common:    { col: '#fde68a', rgb: '253, 230, 138', beamH: 0,  beamW: 0,  lightR: 0 },
    };

    ctx.save();
    for (let i = 0; i < drops.length; i++) {
      const dr = drops[i];
      if (!dr || !Number.isFinite(dr.x) || !Number.isFinite(dr.y)) continue;
      if (dr.layer && dr.layer !== curLayer) continue;

      if (dr.timber && dr.age<.62) continue;
      const timber=dr.itemId==='wood' && (dr.timber || dr.felledLog) && this.sprites.props?.['woodland_log_'+(dr.qty>2?'c':dr.qty===2?'b':'a')];
      const trophy=!dr.fromHarvest && !dr.visualOnly && isTrophy(dr);
      const rar = dr.rarity || dr.tier || 'common';
      const st = RARITY_STYLES[rar] || RARITY_STYLES.common;
      const col = dr.color || st.col;
      const z = Math.max(0, Number.isFinite(dr.z) ? dr.z : (Number.isFinite(dr.height) ? dr.height : 0));
      const hover = !timber && z <= 0.5 ? Math.sin(elapsed * 5.2 + i * 1.3) * 2.2 : 0;
      const ix = Math.floor(dr.x);
      const iy = Math.floor(dr.y - z - hover);
      const isMag = !!(dr.magnetizing || dr.pulling || dr.attracted);

      // 地面像素投影（随弹跳高度 z 缩小）
      const shScale = Math.max(0.45, 1 - z / 42);
      ctx.fillStyle = 'rgba(6, 10, 18, 0.36)';
      ctx.fillRect(Math.floor(dr.x - 6 * shScale), Math.floor(dr.y + 3), Math.max(4, Math.round(12 * shScale)), 3);

      // 稀有度冲天光柱（非普通品落地后闪耀，一眼辨识神兵/稀珍爆装！）
      const beamH = Number.isFinite(dr.pillarHeight) ? dr.pillarHeight : st.beamH;
      if (!trophy && !timber && !lowFx && beamH >= 16 && !isMag) {
        const pulse = 0.72 + 0.28 * Math.sin(elapsed * 4.5 + i);
        const bw = Math.max(6, st.beamW || 8);
        const bg = ctx.createLinearGradient(ix, dr.y + 2, ix, dr.y - beamH);
        bg.addColorStop(0, `rgba(${st.rgb}, ${(0.42 * pulse).toFixed(3)})`);
        bg.addColorStop(0.5, `rgba(${st.rgb}, ${(0.18 * pulse).toFixed(3)})`);
        bg.addColorStop(1, `rgba(${st.rgb}, 0)`);
        ctx.fillStyle = bg;
        ctx.fillRect(ix - Math.floor(bw / 2), Math.floor(dr.y - beamH), bw, Math.floor(beamH + 2));
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ix - 1, Math.floor(dr.y - beamH * 0.42), 2, Math.floor(beamH * 0.42));
      }

      // 磁吸尾迹星光弧线（飞向主角的闪耀拖尾！）
      if (isMag || (Array.isArray(dr.trail) && dr.trail.length > 1)) {
        const trail = Array.isArray(dr.trail) ? dr.trail : null;
        if (trail && trail.length > 1) {
          ctx.strokeStyle = col;
          ctx.lineWidth = 2;
          ctx.globalAlpha = 0.65;
          ctx.beginPath();
          for (let t = 0; t < trail.length; t++) {
            const tp = trail[t];
            if (!tp) continue;
            const tx0 = tp.x;
            const ty0 = tp.y - (tp.z || 0);
            if (t === 0) ctx.moveTo(tx0, ty0);
            else ctx.lineTo(tx0, ty0);
          }
          ctx.lineTo(ix, iy - 4);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
        if (isMag && p && !lowFx) {
          // 柔和星光牵引弧线连向主角中心
          const mx = (ix + p.x) * 0.5;
          const my = (iy + p.y) * 0.5 - 10;
          ctx.strokeStyle = `rgba(${st.rgb}, 0.45)`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(ix, iy - 4);
          ctx.quadraticCurveTo(mx, my, p.x, p.y - 6);
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(Math.floor(mx), Math.floor(my), 2, 2);
        }
      }

      // 16×16 ~ 18×18 真实像素战利品/伐木原木图标 + 接地轮廓与稀有度微光（伐木/矿石掉落清晰停留可见！）
      const itemKey = dr.itemId || dr.item || dr.key || 'spirit_stone';
      const isCarcassDrop = Boolean(dr.isCarcass || String(itemKey).startsWith('carcass_'));
      const spr = this.sprites.getItemSprite ? this.sprites.getItemSprite(itemKey) : this.sprites.items?.[itemKey];
      const loose = spr?.isHarvestIcon === true;
      const iconSz = isCarcassDrop || loose ? 20 : (dr.fromHarvest ? 18 : 16);
      const halfSz = iconSz >> 1;
      if (!timber && dr.fromHarvest && !isMag && z <= 0.5) {
        const ringAlpha = 0.24 + 0.12 * Math.sin(elapsed * 4.2 + i);
        ctx.strokeStyle = `rgba(233, 196, 106, ${ringAlpha.toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(ix, dr.y + 3, 9, 4, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      // 新收获物已有选择性描边，保留落地投影与光柱，让实际轮廓透出。
      if (!trophy && !timber && !loose) {
        ctx.fillStyle = isCarcassDrop ? 'rgba(200, 164, 100, 0.24)' : (dr.fromHarvest ? 'rgba(18, 22, 28, 0.28)' : `rgba(${st.rgb}, 0.32)`);
        ctx.fillRect(ix - halfSz, iy - iconSz + 2, iconSz, iconSz);
      }
      if (timber) {
        ctx.drawImage(timber,ix-timber.drawW/2,iy-timber.drawH+4,timber.drawW,timber.drawH);
      } else if (spr && trophy) {
        drawTrophy(ctx,this,game,dr,spr,ix,iy,isMag);
      } else if (spr) {
        ctx.drawImage(spr, ix - halfSz, iy - iconSz + 2, iconSz, iconSz);
      } else {
        ctx.fillStyle = '#090e16'; ctx.fillRect(ix - 5, iy - 11, 10, 10);
        ctx.fillStyle = col; ctx.fillRect(ix - 4, iy - 10, 8, 8);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(ix - 2, iy - 8, 3, 3);
      }

      // 堆叠数量极简角标（仅 qty > 1 显示）
      if ((dr.qty || 1) > 1) {
        const qTxt = String(dr.qty);
        ctx.font = 'bold 8px Microsoft YaHei';
        ctx.textAlign = 'right';
        ctx.fillStyle = '#090e16';
        ctx.fillText(qTxt, ix + 10, iy + 3);
        ctx.fillStyle = '#fef08a';
        ctx.fillText(qTxt, ix + 9, iy + 2);
      }

      if (st.lightR > 0) {
        lightSources.push({ x: ix, y: iy - 6, r: st.lightR, color: `rgba(${st.rgb},0.22)` });
      }
    }
    ctx.restore();
  }

  // 2) 联机队友实体渲染（真四向 64×80 HD Q版小人 + CombatAnim 打击受击骨架 + 持械 + 差异化光环 + 残影 + 聊天气泡！）
  _drawRemotePlayer(ctx, game, rp, elapsed, dt = 0.016) {
    const auraCol = rp._auraCol || rp.color || '#38f9d7';
    const lowFx = !!this._a11y?.lowFx;
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0.016;
    const facing = Number.isFinite(rp.facing) ? rp.facing : 0;
    const faceLeft = Math.cos(facing) < -0.15;
    const moving = Math.hypot(rp.vx || 0, rp.vy || 0) > 10 || rp.anim === 'walk';
    const walkPhase = Number.isFinite(rp.walkPhase) ? rp.walkPhase : (elapsed * 9);
    const bob = moving ? Math.abs(Math.sin(walkPhase)) * -2.2 : Math.sin(elapsed * 3.2 + rp.x * 0.04) * 0.8;
    const isDowned = !!rp.downed;

    const rRig = CombatAnim.stepAndSampleRig(rp, safeDt, this._animFrameToken || elapsed);
    const rpDir = (rRig.active && rRig.facingDir)
      ? rRig.facingDir
      : (rp.facingDir || CombatAnim.angleToCardinalDir(facing, 'south'));
    const flying = rp.swordFlight === true && rp.realm >= 4 && !rp.vehicle && !isDowned;
    const lift = flying ? -10 + Math.sin(elapsed * 5.2) * 2.2 : 0;
    const walkFrame = moving && !flying ? (Math.floor(walkPhase * 1.1) & 3) : 0;
    const weaponDef = Object.hasOwn(EQUIPMENT.weapons, rp.weapon) ? EQUIPMENT.weapons[rp.weapon] : null;
    const hasOrbit = !isDowned && (weaponDef?.id === 'flying_sword' || weaponDef?.id === 'quantum_saber');
    const hasWeapon = !isDowned && !hasOrbit && this._hasHeldGrip(weaponDef);

    const charSpr = CharAppearance.getCharacterMapSprite(rp, walkFrame, {
      isPlayer: true,
      dir: rpDir,
      ...(hasWeapon || hasOrbit ? { weaponKind: 'none' } : {}),
    });
    const dirFallbackSpr = !charSpr ? this.sprites.getDirectionalUnitSprite?.('player', rpDir) : null;
    const spr = charSpr || dirFallbackSpr || this.sprites.units.player || this.sprites.units.disciple;
    const is4Dir = Boolean(charSpr || dirFallbackSpr);
    const rw = spr?.drawW || 32;
    const rh = spr?.drawH || 40;
    const rHalfW = Math.round(rw * 0.5);
    const rFootPad = rh > 36 ? 3 : 0;

    // 队友闪避青色残影队列 (rp.dashTrail[]) — 四向精灵严禁水平镜像翻转！
    if (Array.isArray(rp.dashTrail) && rp.dashTrail.length > 0 && spr) {
      for (let i = 0; i < rp.dashTrail.length; i++) {
        const dtPt = rp.dashTrail[i];
        if (!dtPt || !Number.isFinite(dtPt.x) || !Number.isFinite(dtPt.y)) continue;
        const a = Math.max(0.08, Math.min(0.65, dtPt.alpha ?? ((dtPt.life || 0.15) / Math.max(0.05, dtPt.maxLife || 0.25)) * 0.6));
        const ptDir = dtPt.dir || rpDir;
        const ptCharSpr = CharAppearance.getCharacterMapSprite(rp, 0, {
          isPlayer: true,
          dir: ptDir,
          ...(hasWeapon || hasOrbit ? { weaponKind: 'none' } : {}),
        });
        const ptDirFallback = !ptCharSpr ? this.sprites.getDirectionalUnitSprite?.('player', ptDir) : null;
        const ptSpr = ptCharSpr || ptDirFallback || spr;
        const ptIs4Dir = Boolean(ptCharSpr || ptDirFallback);
        const ptW = ptSpr?.drawW || rw;
        const ptH = ptSpr?.drawH || rh;
        const ptHalfW = Math.round(ptW * 0.5);
        const ptFootPad = ptH > 36 ? 3 : 0;
        ctx.save();
        ctx.translate(snapWorldCoord(dtPt.x, ptSpr), snapWorldCoord(dtPt.y + 10 + lift, ptSpr));
        if (!ptIs4Dir) ctx.scale(faceLeft ? -1 : 1, 1);
        this._drawHitFlashSprite(ctx, ptSpr, -ptHalfW, -ptH + ptFootPad, ptW, ptH, auraCol, a);
        ctx.restore();
      }
    }

    // 地面阴影 + 差异化仙袍光环（好友身份一眼识别！）
    this._drawPixelShadow(ctx, rp.x, rp.y + 11, 22, 6);
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 3.6 + rp.x * 0.03);
    ctx.save();
    ctx.strokeStyle = auraCol;
    ctx.globalAlpha = 0.55 + pulse * 0.30;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(Math.floor(rp.x), Math.floor(rp.y + 9), 14, 5.8, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    if (flying) {
      const angle = moving ? Math.atan2(rp.vy || 0, rp.vx || 0) : (faceLeft ? Math.PI : 0);
      drawFlightBlade(ctx, this.sprites, rp, rp.x, rp.y + 12 + lift, angle);
    }
    if (hasOrbit) this._drawOrbitingFlyingSwords(ctx, rp, weaponDef, elapsed, flying);
    const offsetY = -24 + (flying ? lift : bob) + (rp.sneaking ? 2 : 0);
    const drawRx = rp.x + (rRig.offsetX || 0);
    const drawRy = rp.y + (rRig.offsetY || 0);
    const drawY = Math.floor(drawRy + offsetY);
    const topAnchorY = drawY - (rh > 36 ? 6 : 0);
    const weaponShim = hasWeapon ? {
      x: drawRx,
      y: drawRy,
      facing,
      atkCd: (rp.swingTimer || 0) > 0 ? rp.swingTimer : 0,
      comboCount: (rp.comboCount || 0) % 3,
    } : null;
    const drawWeaponBehind = hasWeapon && rpDir === 'north' && !(rp.swingTimer > 0);

    // 联机队友高连斩（10+）金青灵焰升腾光效
    if (!isDowned && (rp.comboCount || 0) >= 10 && !lowFx) {
      const rTier = rp.comboCount >= 25 ? 2 : 1;
      for (let k = 0; k < (rTier === 2 ? 4 : 3); k++) {
        const ph = (elapsed * 2.8 + k * 0.33) % 1;
        const aW = elapsed * 3.1 + k * 2.1;
        const fx = Math.floor(rp.x + Math.cos(aW) * 12);
        const fy = Math.floor(rp.y + 6 - ph * 26);
        ctx.fillStyle = k % 2 === 0 ? '#38f9d7' : '#facc15';
        ctx.globalAlpha = (1 - ph) * 0.85;
        ctx.fillRect(fx - 1, fy - 1, 3, 4);
      }
      ctx.globalAlpha = 1;
    }

    if (drawWeaponBehind && weaponShim) {
      this._drawHeldWeapon(ctx, weaponShim, weaponDef, offsetY, elapsed, 0, game, rpDir);
    }

    ctx.save();
    if (rp.sneaking) ctx.globalAlpha = 0.62;
    if (isDowned) {
      ctx.translate(Math.floor(drawRx), Math.floor(drawRy + 10));
      ctx.rotate(faceLeft ? -1.08 : 1.08);
      ctx.globalAlpha = 0.88;
      if (spr) {
        ctx.drawImage(spr, -rHalfW, -Math.round(rh * 0.88), rw, rh);
        const dp = 0.28 + 0.32 * Math.abs(Math.sin(elapsed * (this._a11y?.reducedFlash ? 3 : 6)));
        this._drawHitFlashSprite(ctx, spr, -rHalfW, -Math.round(rh * 0.88), rw, rh, '#ef4444', dp);
      }
    } else {
      // 四向 HD 精灵原生含 west 朝向，严禁二次 ctx.scale(-1, 1) 镜像翻转！
      ctx.translate(snapWorldCoord(drawRx, spr), snapWorldCoord(drawRy + offsetY + 34, spr));
      if (Math.abs(rRig.rotation || 0) > 0.002) ctx.rotate(rRig.rotation);
      const rawSquashX = rRig.active ? (rRig.scaleX || 1) : ((rp.hitFlash || 0) > 0 ? 1.10 : 1);
      const rawSquashY = rRig.active ? (rRig.scaleY || 1) : ((rp.hitFlash || 0) > 0 ? 0.90 : 1);
      const hSquashX = Math.abs(rawSquashX - 1) < 0.02 ? 1 : rawSquashX;
      const hSquashY = Math.abs(rawSquashY - 1) < 0.02 ? 1 : rawSquashY;
      ctx.scale((is4Dir ? 1 : (faceLeft ? -1 : 1)) * hSquashX, hSquashY);
      if (spr) {
        ctx.drawImage(spr, -rHalfW, -rh + rFootPad, rw, rh);
        const rFlashAlpha = Math.max((rp.hitFlash || 0) > 0 ? Math.min(0.85, rp.hitFlash * 5) : 0, rRig.flashAlpha || 0);
        const rFlashColor = (rRig.flashAlpha || 0) > 0.01 ? (rRig.flashColor || '#ff4d4d') : '#ffffff';
        if (rFlashAlpha > 0.02) {
          this._drawHitFlashSprite(ctx, spr, -rHalfW, -rh + rFootPad, rw, rh, rFlashColor, Math.min(0.92, rFlashAlpha));
        } else if (!is4Dir) {
          ctx.fillStyle = auraCol;
          ctx.fillRect(-5, -20, 10, 2);
          ctx.fillRect(-2, -31, 4, 2);
        }
      }
    }
    ctx.restore();

    if (!isDowned && rRig.vfxList && rRig.vfxList.length > 0) {
      CombatAnim.drawRigVfxOverlay(ctx, drawRx, drawRy + offsetY + 18, rRig, 1.0);
    }

    if (hasWeapon && !drawWeaponBehind && weaponShim) {
      this._drawHeldWeapon(ctx, weaponShim, weaponDef, offsetY, elapsed, 0, game, rpDir);
    }

    // v3.2 联机濒死队友脉动红金求救信标 + 靠近 [F] 救援提示与读条！
    if (isDowned) {
      const showPrompt = this._shouldShowWorldLabel(game, rp.x, rp.y, { nearTiles: 4.5, hoverTiles: 3.0 });
      this._drawDownedBeacon(
        ctx, rp.x, rp.y,
        Number.isFinite(rp.downedTimer) ? rp.downedTimer : 25,
        Number.isFinite(rp.downedMaxTimer) ? rp.downedMaxTimer : 25,
        Number.isFinite(rp.reviveProgress) ? rp.reviveProgress : 0,
        elapsed, false, showPrompt
      );
    }

    // 队友武器挥斩弧光兜底（仅当 CombatAnim 暂无活跃 VFX 时补画）
    if ((rp.swingTimer || 0) > 0 && (!rRig.vfxList || rRig.vfxList.length === 0)) {
      const maxT = Math.max(0.08, rp.swingMaxTimer || 0.24);
      const frac = Math.max(0, Math.min(1, 1 - rp.swingTimer / maxT));
      const sAng = Number.isFinite(rp.swingAngle) ? rp.swingAngle : facing;
      const a0 = sAng - 1.05 + frac * 0.7;
      const a1 = sAng + 0.95;
      ctx.save();
      ctx.translate(Math.floor(rp.x), Math.floor(rp.y - 4 + lift));
      ctx.strokeStyle = auraCol;
      ctx.lineWidth = 7;
      ctx.globalAlpha = (1 - frac) * 0.45;
      ctx.beginPath(); ctx.arc(0, 0, 22, a0, a1); ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.globalAlpha = (1 - frac) * 0.92;
      ctx.beginPath(); ctx.arc(0, 0, 23, a0 + 0.35, a1); ctx.stroke();
      ctx.restore();
    }

    // 队友远程弹道与 360° 副驾炮塔火线残光 (rp.shots[] 兼容 x1/y1/x2/y2 及 x/y/vx/vy 两种联机结构！)
    if (Array.isArray(rp.shots) && rp.shots.length > 0 && !lowFx) {
      for (const sh of rp.shots) {
        if (!sh) continue;
        const sa = Math.max(0, Math.min(1, (sh.life ?? 0.12) / Math.max(0.05, sh.maxLife || 0.16)));
        const scol = sh.color || sh.col || auraCol;
        if (Number.isFinite(sh.x1) && Number.isFinite(sh.x2)) {
          ctx.strokeStyle = scol;
          ctx.globalAlpha = sa;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(sh.x1, sh.y1);
          ctx.lineTo(sh.x2, sh.y2);
          ctx.stroke();
        } else if (Number.isFinite(sh.x) && Number.isFinite(sh.y)) {
          const angS = Math.atan2(sh.vy || 0, sh.vx || 1);
          const len = 26;
          ctx.strokeStyle = scol;
          ctx.globalAlpha = sa * 0.9;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(sh.x - Math.cos(angS) * len, sh.y - Math.sin(angS) * len);
          ctx.lineTo(sh.x + Math.cos(angS) * 8, sh.y + Math.sin(angS) * 8);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(sh.x - Math.cos(angS) * 10, sh.y - Math.sin(angS) * 10);
          ctx.lineTo(sh.x + Math.cos(angS) * 8, sh.y + Math.sin(angS) * 8);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    }

    // 血条（仅受伤且未倒地时显示，倒地态由红金 SOS 倒计时条接管防重叠！）
    if (!isDowned && typeof rp.hp === 'number' && typeof rp.maxHp === 'number' && rp.maxHp > 0 && rp.hp < rp.maxHp) {
      this._drawHpBar(ctx, rp.x - 14, topAnchorY - 8, 28, rp.hp / rp.maxHp, auraCol);
    }

    // 精简短名标签（含房主金星点；倒地态下沉脚下，完全让位给红金 SOS 信标！）
    const shortNick = String(rp.nickname || rp.name || '道友').slice(0, 7);
    ctx.font = 'bold 9px Microsoft YaHei';
    ctx.textAlign = 'center';
    const nameY = isDowned ? Math.floor(rp.y + 22) : (topAnchorY - (rp.hp < rp.maxHp ? 13 : 5));
    ctx.fillStyle = 'rgba(6, 10, 18, 0.82)';
    ctx.fillText(shortNick, Math.floor(rp.x) + 1, nameY + 1);
    ctx.fillStyle = auraCol;
    ctx.fillText(shortNick, Math.floor(rp.x), nameY);
    if (rp.isHost) {
      const nw = ctx.measureText(shortNick).width;
      ctx.fillStyle = '#facc15';
      ctx.fillRect(Math.floor(rp.x - nw / 2 - 7), nameY - 6, 4, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.floor(rp.x - nw / 2 - 6), nameY - 5, 2, 2);
    }

    // 头顶圆角快捷聊天气泡 (rp.chatBubble / rp.chatText)
    const cb = rp.chatBubble || (rp.chatText && (rp.chatTimer || 0) > 0 ? { text: rp.chatText, timer: rp.chatTimer } : null);
    if (cb && cb.text && (cb.timer === undefined || cb.timer > 0)) {
      const cAlpha = cb.timer !== undefined ? Math.min(1, cb.timer / 0.45) : 1;
      this._drawQuickChatBubble(ctx, rp.x, nameY - 12, cb.text, cAlpha, auraCol);
    }
    ctx.restore();
  }

  // 2b) 联机快捷聊天气泡（圆角质感微框 + 像素对话小图标 + 底部指向尾 — 0 系统 Emoji！）
  _drawQuickChatBubble(ctx, x, y, text, alpha = 1, accentCol = '#38f9d7') {
    const clean = stripCanvasEmoji(text).slice(0, 22);
    if (!clean || alpha <= 0.02) return;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.font = 'bold 9px Microsoft YaHei';
    ctx.textAlign = 'left';
    const tw = Math.ceil(ctx.measureText(clean).width);
    const bw = tw + 22;
    const bh = 16;
    const bx = Math.floor(x - bw / 2);
    const by = Math.floor(y - bh);

    // 圆角像素气泡底框
    ctx.fillStyle = 'rgba(12, 18, 28, 0.92)';
    ctx.fillRect(bx + 2, by, bw - 4, bh);
    ctx.fillRect(bx, by + 2, bw, bh - 4);
    ctx.fillRect(bx + 1, by + 1, bw - 2, bh - 2);
    ctx.strokeStyle = accentCol;
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 1.5, by + 0.5, bw - 3, bh - 1);
    // 底部小三角尾
    const cx = Math.floor(x);
    ctx.fillStyle = accentCol;
    ctx.fillRect(cx - 2, by + bh, 4, 1);
    ctx.fillRect(cx - 1, by + bh + 1, 2, 1);
    // 左侧 6×5 像素聊天气泡小图标（纯像素，绝不依赖系统 Emoji！）
    ctx.fillStyle = accentCol;
    ctx.fillRect(bx + 5, by + 5, 6, 4);
    ctx.fillRect(bx + 6, by + 9, 2, 2);
    ctx.fillStyle = '#0c121c';
    ctx.fillRect(bx + 6, by + 6, 1, 1);
    ctx.fillRect(bx + 8, by + 6, 1, 1);
    // 聊天文字
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(clean, bx + 14, by + 11);
    ctx.restore();
  }

  // 3) 联机队友屏幕边缘方向指示箭头（队友在视野外时贴边指路 + 距离米数，智能避让连斩框！）
  _renderCoopEdgeIndicators(ctx, remotePlayers, cam, W, H, elapsed, avoidRect = null) {
    const zoom = cam?.zoom || DEFAULT_CAMERA_ZOOM;
    const margin = 30;
    const halfW = W / 2 - margin;
    const halfH = H / 2 - margin;
    if (halfW <= 40 || halfH <= 40) return;

    ctx.save();
    for (const rp of remotePlayers) {
      const sx = (rp.x - cam.x) * zoom + W / 2;
      const sy = (rp.y - cam.y) * zoom + H / 2;
      if (sx >= 18 && sx <= W - 18 && sy >= 18 && sy <= H - 18) continue; // 已在屏内无需箭头

      const dx = sx - W / 2;
      const dy = sy - H / 2;
      const ang = Math.atan2(dy, dx);
      const scale = Math.min(halfW / Math.max(1, Math.abs(dx)), halfH / Math.max(1, Math.abs(dy)));
      const ix = Math.floor(W / 2 + dx * scale);
      let iy = Math.floor(H / 2 + dy * scale);
      // 右缘箭头若撞入激活中的连斩框垂直区间，自动平滑避让至连斩框上方/下方！
      if (avoidRect && ix >= avoidRect.x - 16 && iy >= avoidRect.y - 26 && iy <= avoidRect.y + avoidRect.h + 26) {
        const midAvoid = avoidRect.y + avoidRect.h * 0.5;
        iy = iy <= midAvoid
          ? Math.max(36, Math.floor(avoidRect.y - 28))
          : Math.min(H - 36, Math.floor(avoidRect.y + avoidRect.h + 28));
      }
      const isDowned = !!rp.downed;
      const rf = !!this._a11y?.reducedFlash;
      const sosBlink = isDowned && (Math.floor(elapsed * (rf ? 2.5 : 6)) % 2 === 0);
      const col = isDowned ? (sosBlink ? '#ef4444' : '#facc15') : (rp._auraCol || rp.color || '#38f9d7');
      const distTiles = Math.round(Math.hypot(rp.x - cam.x, rp.y - cam.y) / TILE_SIZE);
      const pulse = isDowned
        ? (0.72 + 0.28 * Math.abs(Math.sin(elapsed * (rf ? 3 : 8))))
        : (0.78 + 0.22 * Math.sin(elapsed * 4.5));

      ctx.save();
      ctx.translate(ix, iy);
      ctx.rotate(ang);
      ctx.globalAlpha = pulse;
      // 锋利像素指向菱形箭头（倒地求救时放大一档并亮红金急闪）
      const sMult = isDowned ? 1.25 : 1;
      ctx.fillStyle = '#090e16';
      ctx.beginPath(); ctx.moveTo(10 * sMult, 0); ctx.lineTo(-7 * sMult, -7 * sMult); ctx.lineTo(-4 * sMult, 0); ctx.lineTo(-7 * sMult, 7 * sMult); ctx.closePath(); ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(8 * sMult, 0); ctx.lineTo(-5 * sMult, -5 * sMult); ctx.lineTo(-2 * sMult, 0); ctx.lineTo(-5 * sMult, 5 * sMult); ctx.closePath(); ctx.fill();
      ctx.restore();

      const lbl = isDowned
        ? `SOS 救援 ${distTiles}m`
        : `${String(rp.nickname || rp.name || '道友').slice(0, 4)} ${distTiles}m`;
      ctx.font = 'bold 9px Microsoft YaHei';
      ctx.textAlign = 'center';
      const lw = Math.ceil(ctx.measureText(lbl).width) + (isDowned ? 26 : 14);
      const lx = Math.max(8, Math.min(W - lw - 12, ix - Math.floor(lw / 2)));
      const ly = Math.max(8, Math.min(H - 18, iy + (iy < H / 2 ? 12 : -22)));
      ctx.fillStyle = isDowned ? 'rgba(34, 8, 12, 0.94)' : 'rgba(10, 15, 24, 0.88)';
      ctx.fillRect(lx, ly, lw, 14);
      ctx.strokeStyle = col;
      ctx.lineWidth = isDowned ? 1.5 : 1;
      ctx.strokeRect(lx + 0.5, ly + 0.5, lw - 1, 13);
      if (isDowned) {
        // 左侧纯像素红十字救援徽标
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(lx + 6, ly + 3, 2, 8);
        ctx.fillRect(lx + 3, ly + 6, 8, 2);
        ctx.fillStyle = '#fef08a';
        ctx.fillText(lbl, lx + 14 + Math.floor((lw - 18) / 2), ly + 10);
      } else {
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(lbl, lx + Math.floor(lw / 2), ly + 10);
      }
    }
    ctx.restore();
  }

  // ===== v3.2.0 极乐肉鸽秘境 × 连斩狂热 × 联机濒死求救像素特效引擎 =====

  // 1) 出生点附近旋转发光【上古秘境传送阵】（常态纯视觉惊艳、零文字墙，靠近/悬停轻现短名！）
  _renderRiftPortal(ctx, game, elapsed, lightSources) {
    const rp = game.riftPortalPos || game.expeditions?.portalPos;
    if (!rp || rp.active === false || !Number.isFinite(rp.x) || !Number.isFinite(rp.y)) return;
    const px = Math.floor(rp.x);
    const py = Math.floor(rp.y);
    const lowFx = !!this._a11y?.lowFx;
    const rf = !!this._a11y?.reducedFlash;
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * (rf ? 2.2 : 4.2));

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // 底层青石古阵台基座阴影
    this._drawPixelShadow(ctx, px, py + 8, 66, 36);

    // 外圈古青石八卦铭文石盘（椭圆透视贴合地面）
    ctx.fillStyle = '#181426';
    ctx.beginPath();
    ctx.ellipse(px, py + 2, 34, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#4c1d95';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // 顺时针旋转外圈紫青星轨环
    const rot1 = elapsed * 0.95;
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(1, 0.72);
    for (let k = 0; k < 8; k++) {
      const a0 = rot1 + (k * Math.PI) / 4;
      ctx.strokeStyle = k % 2 === 0 ? '#a855f7' : '#38f9d7';
      ctx.lineWidth = 2.5;
      ctx.globalAlpha = 0.65 + pulse * 0.30;
      ctx.beginPath();
      ctx.arc(0, 0, 30, a0, a0 + 0.48);
      ctx.stroke();
    }

    // 逆时针旋转内圈鎏金六芒阵环
    const rot2 = -elapsed * 1.55;
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1.6;
    ctx.globalAlpha = 0.60 + pulse * 0.32;
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const ang = rot2 + (k * Math.PI) / 3;
      const vx = Math.cos(ang) * 21;
      const vy = Math.sin(ang) * 21;
      if (k === 0) ctx.moveTo(vx, vy); else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    ctx.stroke();

    // 中心深渊星璇传送核心
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#0d0622';
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    // 旋转青紫螺旋涡流臂
    for (let arm = 0; arm < 3; arm++) {
      const baseA = elapsed * 2.8 + (arm * Math.PI * 2) / 3;
      ctx.strokeStyle = arm % 2 === 0 ? '#38f9d7' : '#c084fc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 10 + (arm % 2) * 3, baseA, baseA + 1.15);
      ctx.stroke();
    }
    // 耀眼青白星核
    ctx.fillStyle = '#38f9d7';
    ctx.fillRect(-4, -4, 8, 8);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-2, -2, 4, 4);
    ctx.restore();

    // 4 枚环阵悬浮上古符石柱 + 升腾紫青灵尘
    if (!lowFx) {
      for (let i = 0; i < 4; i++) {
        const ang = elapsed * 0.65 + (i * Math.PI) / 2;
        const sx = Math.floor(px + Math.cos(ang) * 33);
        const sy = Math.floor(py + Math.sin(ang) * 22);
        const hover = Math.floor(Math.sin(elapsed * 3.4 + i * 1.5) * 3);
        ctx.fillStyle = 'rgba(0,0,0,0.42)';
        ctx.fillRect(sx - 3, sy + 4, 6, 2);
        ctx.fillStyle = '#090e16';
        ctx.fillRect(sx - 4, sy - 10 + hover, 8, 12);
        ctx.fillStyle = '#3b2e5a';
        ctx.fillRect(sx - 3, sy - 9 + hover, 6, 10);
        ctx.fillStyle = i % 2 === 0 ? '#38f9d7' : '#facc15';
        ctx.fillRect(sx - 1, sy - 6 + hover, 2, 4);
      }
      for (let m = 0; m < 6; m++) {
        const ph = (elapsed * 0.85 + m / 6) % 1;
        const mx = Math.floor(px + Math.sin(elapsed * 2.6 + m * 1.9) * (10 * (1 - ph * 0.4)));
        const my = Math.floor(py - 4 - ph * 34);
        ctx.globalAlpha = Math.sin(ph * Math.PI) * 0.9;
        ctx.fillStyle = m % 2 === 0 ? '#c084fc' : '#38f9d7';
        ctx.fillRect(mx - 1, my - 1, 3, 3);
      }
      ctx.globalAlpha = 1;
    }

    lightSources.push({ x: px, y: py, r: 128 + pulse * 14, color: 'rgba(168, 85, 247, 0.24)' });

    // 常态绝不浮现文字墙！仅鼠标悬停 2.5 格或主角靠近 4.5 格时轻现精简短签！
    if (this._shouldShowWorldLabel(game, px, py, { nearTiles: 4.5, hoverTiles: 2.5 })) {
      const p = game.player;
      const isNear = !!(p && Math.hypot(p.x - px, p.y - py) <= 4.5 * TILE_SIZE);
      const baseName = String(rp.label || '秘境试炼').slice(0, 8);
      const tag = isNear ? `[F] ${baseName}` : baseName;
      ctx.font = 'bold 10px Microsoft YaHei';
      ctx.textAlign = 'left';
      const tw = Math.ceil(ctx.measureText(tag).width) + 20;
      const bx = Math.floor(px - tw / 2);
      const by = Math.floor(py - 42);
      ctx.fillStyle = 'rgba(16, 10, 32, 0.92)';
      ctx.fillRect(bx, by, tw, 16);
      ctx.strokeStyle = isNear ? '#38f9d7' : '#c084fc';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(bx + 0.5, by + 0.5, tw - 1, 15);
      // 左侧 6×6 纯像素秘境旋涡徽标（零系统 Emoji！）
      const ix = bx + 5, iy = by + 5;
      ctx.fillStyle = '#c084fc';
      ctx.fillRect(ix, iy + 1, 6, 4);
      ctx.fillRect(ix + 1, iy, 4, 6);
      ctx.fillStyle = '#38f9d7';
      ctx.fillRect(ix + 1, iy + 2, 4, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ix + 2, iy + 2, 2, 2);
      ctx.fillStyle = isNear ? '#fef08a' : '#e9d5ff';
      ctx.fillText(tag, bx + 14, by + 12);
      ctx.textAlign = 'center';
    }
    ctx.restore();
  }

  // 2) 肉鸽赐福【闪避留雷】地面高爆灵雷实体渲染 (game.dashMines[])
  _renderDashMines(ctx, game, elapsed, lightSources) {
    const curLayer = game.activeLayer || 'surface';
    const rf = !!this._a11y?.reducedFlash;
    const lowFx = !!this._a11y?.lowFx;
    ctx.save();
    for (const m of game.dashMines) {
      if (!m || !Number.isFinite(m.x) || !Number.isFinite(m.y)) continue;
      if (m.layer && m.layer !== curLayer) continue;
      const mx = Math.floor(m.x);
      const my = Math.floor(m.y);
      const armed = !!m.armed || (m.armTimer || 0) <= 0;
      const urgent = (m.life ?? 7) < 1.8;
      const blink = Math.floor(elapsed * (urgent ? (rf ? 5 : 14) : (rf ? 3 : 7))) % 2 === 0;
      const tRad = m.triggerRadius || 50;

      // 感应引爆虚线圈
      if (!lowFx) {
        ctx.strokeStyle = !armed
          ? 'rgba(56, 249, 215, 0.36)'
          : urgent
            ? (blink ? 'rgba(239, 68, 68, 0.65)' : 'rgba(250, 204, 21, 0.45)')
            : 'rgba(251, 146, 60, 0.38)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 4]);
        ctx.lineDashOffset = -elapsed * (urgent ? 36 : 16);
        ctx.beginPath();
        ctx.arc(mx, my, tRad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // 贴地阴影 + 12×12 深色描边玄铜八角灵雷
      this._drawPixelShadow(ctx, mx, my + 4, 14, 5);
      ctx.fillStyle = '#090e16';
      ctx.fillRect(mx - 6, my - 5, 12, 10);
      ctx.fillRect(mx - 5, my - 6, 10, 12);
      ctx.fillStyle = '#92400e';
      ctx.fillRect(mx - 5, my - 4, 10, 8);
      ctx.fillRect(mx - 4, my - 5, 8, 10);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(mx - 4, my - 3, 8, 6);
      // 四向触雷金属尖角
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(mx - 7, my - 1, 2, 2);
      ctx.fillRect(mx + 5, my - 1, 2, 2);
      ctx.fillRect(mx - 1, my - 7, 2, 2);
      ctx.fillRect(mx - 1, my + 5, 2, 2);
      // 脉动引信核心
      ctx.fillStyle = !armed ? '#38f9d7' : (blink ? '#ef4444' : '#fef08a');
      ctx.fillRect(mx - 2, my - 2, 4, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(mx - 1, my - 1, 2, 2);

      // 剩余寿命微型环形进度条
      const ratio = Math.max(0, Math.min(1, (m.life ?? 0) / Math.max(0.5, m.maxLife || 7.5)));
      ctx.strokeStyle = urgent ? '#ef4444' : '#fb923c';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(mx, my, 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      ctx.stroke();

      lightSources.push({ x: mx, y: my, r: 58, color: urgent ? 'rgba(239,68,68,0.24)' : 'rgba(251,146,60,0.18)' });
    }
    ctx.restore();
  }

  // 3) 联机濒死倒地脉动红金求救信标（含倒计时、纯像素红十字、[F] 救援提示与拉起读条！）
  _drawDownedBeacon(ctx, x, y, downedTimer, maxTimer, reviveProgress, elapsed, isLocal, showRevivePrompt) {
    const px = Math.floor(x);
    const py = Math.floor(y);
    const rf = !!this._a11y?.reducedFlash;
    const pulse = (elapsed * (rf ? 0.75 : 1.45)) % 1;
    const blink = Math.floor(elapsed * (rf ? 2.5 : 6)) % 2 === 0;
    const bleedRatio = Math.max(0, Math.min(1, downedTimer / Math.max(1, maxTimer || 25)));
    const revProg = Math.max(0, Math.min(1, reviveProgress || 0));

    ctx.save();
    // 脉动扩散红金求救雷达双环
    const rOuter = 16 + pulse * 30;
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2.4 * (1 - pulse * 0.45);
    ctx.globalAlpha = (1 - pulse) * 0.90;
    ctx.beginPath();
    ctx.ellipse(px, py + 4, rOuter, rOuter * 0.62, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = blink ? '#facc15' : '#ef4444';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 3]);
    ctx.lineDashOffset = -elapsed * 22;
    ctx.beginPath();
    ctx.ellipse(px, py + 4, 20, 12, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    // 头顶纯像素鎏金红十字救护徽章（上下轻浮；救援读条出现时微抬留出清晰呼吸间距！）
    const crossY = py - (revProg > 0.01 ? 40 : 34) + Math.floor(Math.sin(elapsed * 5.2) * 2);
    ctx.fillStyle = '#090e16';
    ctx.fillRect(px - 7, crossY - 7, 14, 14);
    ctx.fillStyle = blink ? '#facc15' : '#b91c1c';
    ctx.fillRect(px - 6, crossY - 6, 12, 12);
    ctx.fillStyle = '#180c12';
    ctx.fillRect(px - 5, crossY - 5, 10, 10);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(px - 1, crossY - 4, 2, 8);
    ctx.fillRect(px - 4, crossY - 1, 8, 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(px - 1, crossY - 1, 2, 2);

    // 濒死倒计时条 (SOS 18s)
    const barW = 46;
    const barX = Math.floor(px - barW / 2);
    const barY = py - 19;
    ctx.fillStyle = 'rgba(16, 6, 10, 0.92)';
    ctx.fillRect(barX - 1, barY - 1, barW + 2, 7);
    ctx.fillStyle = '#3f1116';
    ctx.fillRect(barX, barY, barW, 5);
    ctx.fillStyle = bleedRatio < 0.3 ? '#ef4444' : '#f59e0b';
    ctx.fillRect(barX, barY, Math.max(1, Math.round(barW * bleedRatio)), 5);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1;
    ctx.strokeRect(barX - 0.5, barY - 0.5, barW + 1, 6);

    // 正在救援时的翠绿进度条（覆盖更醒目！）
    if (revProg > 0.01) {
      const rY = barY - 10;
      ctx.fillStyle = 'rgba(8, 22, 16, 0.94)';
      ctx.fillRect(barX - 1, rY - 1, barW + 2, 8);
      ctx.fillStyle = '#4ade80';
      const fillW = Math.max(2, Math.round(barW * revProg));
      ctx.fillRect(barX, rY, fillW, 6);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(barX + fillW - 2, rY, 2, 6);
      ctx.strokeStyle = '#86efac';
      ctx.strokeRect(barX - 0.5, rY - 0.5, barW + 1, 7);
    }

    // 倒计时短签 / 队友靠近 [F] 救援行动签
    const secs = Math.max(0, Math.ceil(downedTimer));
    const pillText = revProg > 0.01
      ? `救援中 ${Math.round(revProg * 100)}%`
      : showRevivePrompt
        ? `[F] 救援 · ${secs}s`
        : (isLocal ? `SOS 求救 · ${secs}s` : `SOS · ${secs}s`);
    ctx.font = 'bold 9px Microsoft YaHei';
    ctx.textAlign = 'center';
    const pw = Math.ceil(ctx.measureText(pillText).width) + 12;
    const plx = Math.floor(px - pw / 2);
    const ply = crossY - 22;
    ctx.fillStyle = revProg > 0.01
      ? 'rgba(8, 28, 18, 0.94)'
      : (showRevivePrompt ? 'rgba(38, 10, 12, 0.95)' : 'rgba(24, 8, 12, 0.90)');
    ctx.fillRect(plx, ply, pw, 14);
    ctx.strokeStyle = revProg > 0.01 ? '#4ade80' : (blink ? '#facc15' : '#ef4444');
    ctx.lineWidth = 1.2;
    ctx.strokeRect(plx + 0.5, ply + 0.5, pw - 1, 13);
    ctx.fillStyle = revProg > 0.01 ? '#bbf7d0' : '#fef08a';
    ctx.fillText(pillText, px, ply + 10);
    ctx.restore();
  }

  // 4) 右中/右上霸气像素连斩计数器（动态弹出缩放 + 渐隐能量条，严格 0 遮挡顶栏与小地图！）
  _renderComboCounter(ctx, game, W, H, dt, elapsed) {
    const cs = game.comboStreak;
    if (!cs || !Number.isFinite(cs.count) || cs.count < 2 || !Number.isFinite(cs.timer) || cs.timer <= 0) {
      this._lastComboCount = cs?.count || 0;
      this._comboPopTimer = 0;
      return null;
    }
    const safeDt = Math.max(0.004, Math.min(0.06, dt || 0.016));
    if (cs.count > this._lastComboCount) {
      this._comboPopTimer = 0.24;
    }
    this._lastComboCount = cs.count;
    if (this._comboPopTimer > 0) {
      this._comboPopTimer = Math.max(0, this._comboPopTimer - safeDt);
    }

    const tier = cs.count >= 25 ? 3 : (cs.count >= 10 ? 2 : (cs.count >= 3 ? 1 : 0));
    const maxT = Math.max(0.5, cs.maxTimer || 5.5);
    const ratio = Math.max(0, Math.min(1, cs.timer / maxT));
    const lowFade = cs.timer < 0.85 ? Math.max(0.28, cs.timer / 0.85) : 1;
    const rf = !!this._a11y?.reducedFlash;
    const popFrac = this._comboPopTimer / 0.24;
    const popScale = 1 + (rf ? 0.10 : 0.24) * Math.sin(popFrac * Math.PI);

    const accent = tier >= 3 ? '#facc15' : (tier >= 2 ? '#38f9d7' : (tier >= 1 ? '#fbbf24' : '#a7f3d0'));
    const subCol = tier >= 3 ? '#fb7185' : (tier >= 2 ? '#fde047' : '#cbd5e1');
    const tierTitle = tier >= 3 ? '剑气沸腾' : (tier >= 2 ? '灵刃激荡' : (tier >= 1 ? '连斩初燃' : '连斩'));

    // 稳妥落位：右中上区域，严格避让右上时钟栏/小地图与底栏快捷栏
    const anchorX = W - 20;
    const anchorY = Math.max(152, Math.min(268, Math.floor(H * 0.34)));

    ctx.save();
    ctx.globalAlpha = lowFade;
    ctx.translate(anchorX, anchorY);
    ctx.scale(popScale, popScale);
    ctx.imageSmoothingEnabled = false;

    const numStr = String(Math.floor(cs.count));
    ctx.font = '900 24px Consolas, "Microsoft YaHei", monospace';
    const numW = Math.ceil(ctx.measureText(numStr).width);
    ctx.font = 'bold 12px Microsoft YaHei';
    const sufStr = '连斩！';
    const sufW = Math.ceil(ctx.measureText(sufStr).width);
    ctx.font = 'bold 9px Microsoft YaHei';
    const subW = tier >= 1 ? Math.ceil(ctx.measureText(tierTitle).width) : 0;

    const boxW = Math.max(96, numW + sufW + 24, subW + 32);
    const boxH = tier >= 1 ? 52 : 40;
    const bx = -boxW;
    const by = -Math.floor(boxH / 2);

    // 暗玉切角像素底板 + 双色发光描边
    ctx.fillStyle = 'rgba(9, 14, 24, 0.88)';
    ctx.fillRect(bx + 2, by, boxW - 2, boxH);
    ctx.fillRect(bx, by + 2, boxW, boxH - 4);
    ctx.fillStyle = accent;
    ctx.fillRect(bx, by + 2, 3, boxH - 4);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(bx + 0.5, by + 0.5, boxW - 1, boxH - 1);
    // 左上与右下像素鎏金角钉
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(bx + 2, by + 2, 2, 2);
    ctx.fillRect(bx + boxW - 4, by + boxH - 4, 2, 2);

    // 霸气连斩大字（带 2px 硬核像素黑边投影）
    ctx.textAlign = 'right';
    ctx.font = '900 24px Consolas, "Microsoft YaHei", monospace';
    const numX = -sufW - 11;
    const numY = by + 25;
    ctx.fillStyle = '#050810';
    ctx.fillText(numStr, numX + 2, numY + 2);
    ctx.fillStyle = accent;
    ctx.fillText(numStr, numX, numY);

    ctx.font = 'bold 12px Microsoft YaHei';
    ctx.fillStyle = '#050810';
    ctx.fillText(sufStr, -8, numY);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(sufStr, -9, numY - 1);

    // 阶位短标签 + 紧贴其左侧的纯像素剑锋小徽标（零系统 Emoji，紧凑无留白！）
    if (tier >= 1) {
      const subY = by + 39;
      ctx.font = 'bold 9px Microsoft YaHei';
      ctx.fillStyle = subCol;
      ctx.fillText(tierTitle, -9, subY);
      const sx0 = -9 - subW - 14;
      const sy0 = subY - 6;
      ctx.fillStyle = accent;
      ctx.fillRect(sx0, sy0 + 2, 8, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx0 + 6, sy0 + 1, 3, 4);
      ctx.fillStyle = subCol;
      ctx.fillRect(sx0 + 1, sy0, 2, 6);
    }

    // 底部像素衰减能量条（临近断连时轻闪提示续连！）
    const barX = bx + 8;
    const barY = by + boxH - 7;
    const barW = boxW - 16;
    ctx.fillStyle = '#141c2c';
    ctx.fillRect(barX, barY, barW, 4);
    const fillW = Math.max(0, Math.round(barW * ratio));
    const urgentBlink = ratio < 0.25 && (Math.floor(elapsed * (rf ? 4 : 10)) % 2 === 0);
    if (fillW > 0) {
      ctx.fillStyle = urgentBlink ? '#ef4444' : accent;
      ctx.fillRect(barX, barY, fillW, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(barX + Math.max(0, fillW - 2), barY, 2, 4);
    }
    ctx.restore();
    return { x: anchorX + bx, y: anchorY + by, w: boxW, h: boxH };
  }

  // 5) 上古秘境虚空试炼结界微光暗角（严格置于 Layer 5.45 预警红圈之下！）
  _renderRiftArenaAtmosphere(ctx, game, W, H, elapsed) {
    if (!Number.isFinite(W) || !Number.isFinite(H) || W <= 0 || H <= 0) return;
    const rf = !!this._a11y?.reducedFlash;
    const lowFx = !!this._a11y?.lowFx;
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * (rf ? 1.5 : 2.8));
    const cx = W / 2, cy = H / 2;
    const r0 = Math.max(40, Math.min(W, H) * 0.36);
    const r1 = Math.max(r0 + 20, Math.hypot(cx, cy));
    if (!Number.isFinite(r0) || !Number.isFinite(r1) || r1 <= r0) return;

    ctx.save();
    if (this._glowSprites?.vignetteRift) {
      ctx.globalAlpha = Math.min(1, 0.42 + pulse * 0.14);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this._glowSprites.vignetteRift, 0, 0, W, H);
      ctx.globalAlpha = 1;
      ctx.imageSmoothingEnabled = false;
    }

    // 边角飘浮的微弱紫青虚空像素星尘（绝不干扰画面中心视野与预警红圈！）
    if (!lowFx) {
      for (let i = 0; i < 8; i++) {
        const side = i % 2 === 0 ? 1 : -1;
        const px = side > 0 ? (18 + ((i * 37) % 86)) : (W - 24 - ((i * 41) % 86));
        const py = Math.floor(((H * 0.14 + i * 93 - elapsed * (14 + (i % 3) * 6)) % H + H) % H);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(192, 132, 252, 0.55)' : 'rgba(56, 249, 215, 0.50)';
        ctx.fillRect(px, py, 2, 2);
      }
    }
    ctx.restore();
  }

  // 6) v3.2.3 手感 #3：境界神通 [R] 智能落点范围克制预览（严格对接 RealmPowers.isAnyPowerUnlocked / previewSmartCast）
  _renderRealmPowerPreview(ctx, game, world, tx, ty, elapsed) {
    if (!game?.player || !Number.isFinite(tx) || !Number.isFinite(ty)) return;
    const unlocked = typeof RealmPowersMod.isAnyPowerUnlocked === 'function'
      ? RealmPowersMod.isAnyPowerUnlocked(game)
      : ((Number.isFinite(game.player.realm) ? game.player.realm : 0) >= 3);
    if (!unlocked) return;

    const mwx = Number.isFinite(game.mouse?.worldX) ? game.mouse.worldX : (tx * TILE_SIZE + 16);
    const mwy = Number.isFinite(game.mouse?.worldY) ? game.mouse.worldY : (ty * TILE_SIZE + 16);
    let prev = null;
    if (typeof RealmPowersMod.previewSmartCast === 'function') {
      try { prev = RealmPowersMod.previewSmartCast(game, mwx, mwy); } catch (_) { prev = null; }
    }
    if (!prev || !prev.powerId) return;

    const pId = prev.powerId;
    const reason = prev.blockedReason || prev.reason || '';
    const canCast = prev.ok !== false && prev.canCast !== false && !reason;
    const palette = {
      cleave_mountain: { col: '#e2b458', rgb: '226, 180, 88', label: '裂岩剑气' },
      shatter_ground:  { col: '#f59e0b', rgb: '245, 158, 11', label: '震地成渊' },
      sever_river:     { col: '#38f9d7', rgb: '56, 249, 215', label: '一剑断江' },
      spatial_blink:   { col: '#c084fc', rgb: '192, 132, 252', label: '缩地成寸' },
    }[pId] || { col: prev.color || '#e2b458', rgb: '226, 180, 88', label: '境界神通' };

    const isBlocked = reason === 'protected' || reason === 'blocked' || reason === 'invalid_target' || reason === 'no_safe_landing';
    const col = canCast ? palette.col : (isBlocked ? '#f87171' : '#94a3b8');
    const rgb = canCast ? palette.rgb : (isBlocked ? '248, 113, 113' : '148, 163, 184');
    const targetTx = Number.isFinite(prev.tx) ? prev.tx : tx;
    const targetTy = Number.isFinite(prev.ty) ? prev.ty : ty;
    const cx = Number.isFinite(prev.worldX) ? prev.worldX : (Number.isFinite(prev.x) ? prev.x : (targetTx * TILE_SIZE + 16));
    const cy = Number.isFinite(prev.worldY) ? prev.worldY : (Number.isFinite(prev.y) ? prev.y : (targetTy * TILE_SIZE + 16));
    if (!Number.isFinite(cx) || !Number.isFinite(cy)) return;

    const lowFx = !!this._a11y?.lowFx;
    ctx.save();

    // 1) 影响地块或半径克制虚线预览
    const tilesList = Array.isArray(prev.affectedTiles) ? prev.affectedTiles : null;
    if (pId === 'spatial_blink') {
      // 缩地成寸：轻柔紫虚线轨迹 + 落点圆环
      const px = game.player.x, py = game.player.y;
      if (Number.isFinite(px) && Number.isFinite(py)) {
        ctx.strokeStyle = `rgba(${rgb}, ${canCast ? '0.46' : '0.26'})`;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([5, 4]);
        ctx.lineDashOffset = lowFx ? 0 : -elapsed * 26;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(cx, cy);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, 14, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      if (tilesList && tilesList.length > 0) {
        ctx.fillStyle = `rgba(${rgb}, ${canCast ? '0.14' : '0.08'})`;
        ctx.strokeStyle = `rgba(${rgb}, ${canCast ? '0.52' : '0.30'})`;
        ctx.lineWidth = 1;
        for (let i = 0; i < Math.min(tilesList.length, 49); i++) {
          const pt = tilesList[i];
          if (!pt || !Number.isFinite(pt.tx) || !Number.isFinite(pt.ty)) continue;
          const bx = pt.tx * TILE_SIZE;
          const by = pt.ty * TILE_SIZE;
          ctx.fillRect(bx + 1, by + 1, TILE_SIZE - 2, TILE_SIZE - 2);
          ctx.strokeRect(bx + 1.5, by + 1.5, TILE_SIZE - 3, TILE_SIZE - 3);
        }
      }
      const radPx = Number.isFinite(prev.pixelRadius)
        ? Math.max(18, Math.min(144, prev.pixelRadius))
        : Math.max(18, Math.min(128, ((Number.isFinite(prev.radiusTiles) ? prev.radiusTiles : (Number.isFinite(prev.radius) ? prev.radius : 1)) + 0.5) * TILE_SIZE));
      if (!tilesList || tilesList.length === 0) {
        ctx.fillStyle = `rgba(${rgb}, ${canCast ? '0.09' : '0.05'})`;
        ctx.beginPath();
        ctx.arc(cx, cy, radPx, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 4]);
      ctx.lineDashOffset = lowFx ? 0 : -elapsed * 18;
      ctx.beginPath();
      ctx.arc(cx, cy, radPx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 2) 中心落点四角细准星
    const gx = targetTx * TILE_SIZE, gy = targetTy * TILE_SIZE;
    ctx.fillStyle = col;
    ctx.fillRect(gx + 2, gy + 2, 5, 1); ctx.fillRect(gx + 2, gy + 2, 1, 5);
    ctx.fillRect(gx + TILE_SIZE - 7, gy + 2, 5, 1); ctx.fillRect(gx + TILE_SIZE - 3, gy + 2, 1, 5);
    ctx.fillRect(gx + 2, gy + TILE_SIZE - 3, 5, 1); ctx.fillRect(gx + 2, gy + TILE_SIZE - 7, 1, 5);
    ctx.fillRect(gx + TILE_SIZE - 7, gy + TILE_SIZE - 3, 5, 1); ctx.fillRect(gx + TILE_SIZE - 3, gy + TILE_SIZE - 7, 1, 5);

    // 3) 哑光极简短签（例如 "[R] 一剑断江" 或 "冷却 3.0s" / "无安全落点"）
    const pName = String(prev.powerName || palette.label).slice(0, 6);
    let tag = `[R] ${pName}`;
    if (!canCast) {
      if (reason === 'cooldown' && Number.isFinite(prev.remainingCd)) {
        tag = `${pName} · 冷却 ${Math.max(0.1, prev.remainingCd).toFixed(1)}s`;
      } else if (reason === 'low_qi' && Number.isFinite(prev.qiCost)) {
        tag = `${pName} · 需灵气 ${Math.ceil(prev.qiCost)}`;
      } else if (reason === 'no_safe_landing') {
        tag = `${pName} · 无安全落点`;
      } else if (isBlocked) {
        tag = `${pName} · 保护区域`;
      }
    }
    ctx.font = 'bold 9px Microsoft YaHei';
    ctx.textAlign = 'center';
    const tw = Math.ceil(ctx.measureText(tag).width) + 12;
    const lx = Math.floor(cx - tw / 2);
    const ly = Math.floor(gy - 18);
    ctx.fillStyle = 'rgba(20, 24, 32, 0.90)';
    ctx.fillRect(lx, ly, tw, 14);
    ctx.strokeStyle = col;
    ctx.lineWidth = 1;
    ctx.strokeRect(lx + 0.5, ly + 0.5, tw - 1, 13);
    ctx.fillStyle = canCast ? '#edf1f7' : '#cbd5e1';
    ctx.fillText(tag, Math.floor(cx), ly + 10);
    ctx.restore();
  }

  // ===== v3.2.3 极轻量慢速空气微尘粒子池（白天日光微尘与零星柔樱瓣 / 黄昏暖金微尘 / 夜晚稀疏灵萤，< 0.2ms/帧） =====
  _renderAmbientAirMotes(ctx, game, W, H, dt, elapsed) {
    if (this._a11y?.lowFx) return;
    if (!Number.isFinite(W) || !Number.isFinite(H) || W < 64 || H < 64) return;
    const layer = game?.activeLayer || 'surface';
    if (layer !== 'surface') return;
    const motes = this._airMotes;
    if (!Array.isArray(motes) || motes.length === 0) return;

    const tod = Number.isFinite(game?.timeOfDay) ? game.timeOfDay : 11;
    const isNight = tod < 5.4 || tod >= 19.6;
    const isDusk = !isNight && (tod < 6.8 || tod >= 17.2);
    const stepDt = Math.min(0.05, Math.max(0.004, Number.isFinite(dt) ? dt : 0.016));
    const reduced = !!this._a11y?.reducedFlash;

    ctx.save();
    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      // 缓慢平滑漂移，不产生 GC
      const driftX = (isNight ? 0.004 : 0.010) * m.spd * stepDt;
      const driftY = (isNight ? -0.005 : 0.006) * m.spd * stepDt;
      m.nx += driftX + Math.sin(elapsed * 0.45 + m.phase) * 0.003 * stepDt;
      m.ny += driftY + Math.cos(elapsed * 0.38 + m.phase * 1.3) * 0.0025 * stepDt;
      if (m.nx > 1.03) m.nx -= 1.06;
      else if (m.nx < -0.03) m.nx += 1.06;
      if (m.ny > 1.03) m.ny -= 1.06;
      else if (m.ny < -0.03) m.ny += 1.06;

      const sx = Math.floor(m.nx * W);
      const sy = Math.floor(m.ny * H);
      const pulse = reduced ? 0.72 : (0.45 + 0.55 * Math.sin(elapsed * (isNight ? 2.1 : 1.2) + m.phase));

      if (isNight) {
        // 夜晚稀疏暖金 / 灵玉流萤（单帧仅 22 个整数矩形，0.1ms 内完成）
        if (i % 2 !== 0 && i > 14) continue;
        const isJade = m.kind === 2;
        ctx.fillStyle = isJade
          ? `rgba(126, 212, 194, ${(0.12 + pulse * 0.16).toFixed(3)})`
          : `rgba(234, 206, 122, ${(0.14 + pulse * 0.18).toFixed(3)})`;
        ctx.fillRect(sx - 2, sy - 2, 6, 6);
        ctx.fillStyle = isJade
          ? `rgba(205, 246, 236, ${(0.55 + pulse * 0.40).toFixed(3)})`
          : `rgba(254, 243, 199, ${(0.58 + pulse * 0.38).toFixed(3)})`;
        ctx.fillRect(sx, sy, 2, 2);
      } else if (isDusk) {
        // 黄昏暖金浮尘
        ctx.fillStyle = `rgba(242, 204, 130, ${(0.18 + pulse * 0.24).toFixed(3)})`;
        ctx.fillRect(sx, sy, m.size, m.size);
        if (m.size > 1) {
          ctx.fillStyle = `rgba(254, 240, 202, ${(0.24 + pulse * 0.22).toFixed(3)})`;
          ctx.fillRect(sx, sy, 1, 1);
        }
      } else {
        // 白天疏落日光微尘 + 极少柔樱飘瓣（克制高雅、绝不喧宾夺主）
        if (m.kind === 2 && i < 6) {
          ctx.fillStyle = `rgba(232, 182, 192, ${(0.34 + pulse * 0.28).toFixed(3)})`;
          ctx.fillRect(sx, sy, 3, 2);
          ctx.fillStyle = `rgba(247, 224, 228, ${(0.38 + pulse * 0.24).toFixed(3)})`;
          ctx.fillRect(sx + 1, sy, 1, 1);
        } else {
          ctx.fillStyle = `rgba(240, 234, 212, ${(0.16 + pulse * 0.20).toFixed(3)})`;
          ctx.fillRect(sx, sy, m.size, m.size);
        }
      }
    }
    ctx.restore();
  }
}
