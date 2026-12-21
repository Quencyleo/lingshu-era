// 隐藏开发者全权限调试台（仅通过 F9 / Ctrl+Shift+D 或 openDevConsole() 唤出，密钥：070710）
// 100% 独立自包含模块：自带古风样式与密码校验，对普通玩家完全不可见

import {
  ITEMS, BUILDINGS, EQUIPMENT, TECHS, ERAS, REALMS, DAO_SKILLS,
  ARMY_UNITS, SKILL_SCROLLS, TUTORIAL_CHAPTERS, WEATHERS, TILE_SIZE,
  REFORGE_RARITIES, EQUIP_AFFIXES, rollEquipmentAffix
} from './config.js';
import * as StrategyMod from './strategy.js';
import {
  ALL_UNLOCK_KEYS, spawnBloodMoonHorde, triggerStorytellerEvent
} from './strategy.js';
import {
  ensureCosmicState, getScaleMeta, getCosmicNodes, ascendToNextScale,
  rollCosmicRelicChoices, getNgPlusState
} from './cosmos.js';
import {
  evaluateSectFormation, ensureSectFormation, FORMATION_DOCTRINES
} from './formation.js';
import * as SpaceMod from './spacebattle.js';
import {
  startSpaceBattle, smiteSpaceBattle, isSpaceBattleActive
} from './spacebattle.js';
import * as EntitiesMod from './entities.js';
import * as WorldMod from './world.js';
import * as EcologyMod from './ecology.js';
import * as ResonanceMod from './resonance.js';
import * as PassSiegeMod from './passSiege.js';
import * as TraditionsMod from './traditions.js';
import * as TerrainOpsMod from './terrainOps.js';
import * as MegastructuresMod from './megastructures.js';
import * as OrbitalDescentMod from './orbitalDescent.js';
import * as RaidDirectorMod from './raidDirector.js';
import * as AnatomyMod from './anatomy.js';
import * as ScavengeModMod from './scavengeMod.js';
import * as VehiclesMod from './vehicles.js';
import * as ExpeditionsMod from './expeditions.js';
import * as RealmPowersMod from './realmPowers.js';
import * as EnemyAIMod from './enemyAI.js';

const DEV_PASS = '070710';
const SESSION_KEY = 'lingshu_dev_unlocked';

let styleInjected = false;
let authModalEl = null;
let panelEl = null;
let godTimer = null;

function getGame() {
  return window.game || window.__game || null;
}

function isUnlocked() {
  try {
    return sessionStorage.getItem(SESSION_KEY) === '1';
  } catch (_) {
    return false;
  }
}

function setUnlocked(flag) {
  try {
    if (flag) sessionStorage.setItem(SESSION_KEY, '1');
    else sessionStorage.removeItem(SESSION_KEY);
  } catch (_) {}
}

function injectStyles() {
  if (styleInjected || typeof document === 'undefined') return;
  styleInjected = true;
  const style = document.createElement('style');
  style.id = 'lingshu-devconsole-styles';
  style.textContent = `
    .ls-dev-backdrop {
      position: fixed;
      inset: 0;
      z-index: 99995;
      background: rgba(10, 7, 5, 0.72);
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: "Microsoft YaHei", "PingFang SC", sans-serif;
    }
    .ls-dev-auth-card {
      width: 340px;
      background: #1c1612;
      border: 2px solid #8b683b;
      box-shadow: 0 0 0 1px #d8ae5e inset, 0 16px 40px rgba(0,0,0,0.72);
      border-radius: 3px;
      padding: 18px 20px;
      color: #f3e8d2;
    }
    .ls-dev-auth-card.shake {
      animation: lsDevShake 0.28s linear;
    }
    @keyframes lsDevShake {
      0%, 100% { transform: translateX(0); }
      25% { transform: translateX(-7px); }
      50% { transform: translateX(7px); }
      75% { transform: translateX(-5px); }
    }
    .ls-dev-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding-bottom: 10px;
      border-bottom: 1px solid rgba(216, 174, 94, 0.28);
      margin-bottom: 12px;
    }
    .ls-dev-title {
      font-size: 14px;
      font-weight: 700;
      color: #e6bc66;
      letter-spacing: 0.5px;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .ls-dev-seal {
      font-size: 10px;
      background: #9f2a1f;
      color: #fdf3e1;
      border: 1px solid #d96452;
      padding: 1px 5px;
      border-radius: 2px;
      font-weight: 700;
    }
    .ls-dev-input {
      width: 100%;
      box-sizing: border-box;
      background: #120d0a;
      border: 1.5px solid #7d5d36;
      border-radius: 2px;
      color: #f3e8d2;
      padding: 8px 10px;
      font-size: 15px;
      letter-spacing: 3px;
      text-align: center;
      outline: none;
    }
    .ls-dev-input:focus {
      border-color: #e6bc66;
    }
    .ls-dev-err {
      min-height: 16px;
      font-size: 11px;
      color: #f87171;
      margin: 6px 0 10px;
      text-align: center;
    }
    .ls-dev-panel {
      position: fixed;
      top: 52px;
      right: 22px;
      width: 452px;
      max-width: calc(100vw - 24px);
      max-height: calc(100vh - 76px);
      overflow-y: auto;
      z-index: 99990;
      background: rgba(25, 19, 15, 0.96);
      border: 2px solid #8b683b;
      box-shadow: 0 0 0 1px rgba(216,174,94,0.45) inset, 0 18px 46px rgba(0,0,0,0.78);
      border-radius: 3px;
      color: #f3e8d2;
      font-family: "Microsoft YaHei", "PingFang SC", sans-serif;
    }
    .ls-dev-panel-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 9px 12px;
      background: linear-gradient(180deg, #2a2018 0%, #1d1611 100%);
      border-bottom: 1px solid rgba(216, 174, 94, 0.35);
      cursor: move;
      user-select: none;
    }
    .ls-dev-panel-body {
      padding: 10px 12px 12px;
      display: flex;
      flex-direction: column;
      gap: 9px;
    }
    .ls-dev-status {
      background: #130e0b;
      border: 1px solid #594126;
      border-radius: 2px;
      padding: 7px 9px;
      font-size: 11px;
      line-height: 1.55;
      color: #d7c5a5;
    }
    .ls-dev-status b {
      color: #57c4ad;
    }
    .ls-dev-group-title {
      font-size: 11px;
      color: #b8a68a;
      margin-bottom: 4px;
      letter-spacing: 0.4px;
    }
    .ls-dev-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px;
    }
    .ls-dev-grid.cols-3 {
      grid-template-columns: 1fr 1fr 1fr;
    }
    .ls-dev-btn {
      background: linear-gradient(180deg, #33261c 0%, #241a13 100%);
      color: #f3e8d2;
      border: 1.5px solid #7d5d36;
      border-radius: 2px;
      padding: 7px 8px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      text-align: center;
      transition: border-color 0.12s, background 0.12s, transform 0.08s;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .ls-dev-btn:hover {
      border-color: #e6bc66;
      background: linear-gradient(180deg, #423123 0%, #2d2017 100%);
    }
    .ls-dev-btn:active {
      transform: translateY(1px);
    }
    .ls-dev-btn.full {
      grid-column: 1 / -1;
    }
    .ls-dev-btn.gold {
      border-color: #d8ae5e;
      color: #fde68a;
      background: linear-gradient(180deg, #4a3519 0%, #2f210f 100%);
    }
    .ls-dev-btn.jade {
      border-color: #46a893;
      color: #a7f3d0;
      background: linear-gradient(180deg, #163b36 0%, #0f2925 100%);
    }
    .ls-dev-btn.danger {
      border-color: #b83b2a;
      color: #fecaca;
      background: linear-gradient(180deg, #4b1d17 0%, #30120e 100%);
    }
    .ls-dev-btn.active-on {
      border-color: #38f9d7;
      box-shadow: 0 0 8px rgba(56, 249, 215, 0.35);
      color: #38f9d7;
    }
    .ls-dev-close {
      background: #2a1e16;
      color: #d7c5a5;
      border: 1px solid #7d5d36;
      border-radius: 2px;
      padding: 2px 7px;
      font-size: 12px;
      cursor: pointer;
    }
    .ls-dev-close:hover {
      border-color: #e6bc66;
      color: #fff;
    }
    .ls-dev-foot {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-top: 6px;
      border-top: 1px solid rgba(216, 174, 94, 0.22);
      font-size: 11px;
      color: #9e8d74;
    }
  `;
  document.head.appendChild(style);
}

function ensureRunningGame() {
  const g = getGame();
  if (!g || !g.running || !g.player) {
    alert('请先进入游戏世界（点击「开始新旅程」或读取存档）后再执行调试指令！');
    return null;
  }
  return g;
}

function syncGameUi(g) {
  try {
    g.ui?.renderHotbar?.();
    g.ui?.updateHud?.();
    if (g.ui?.currentModal) g.ui.renderModal?.();
  } catch (_) {}
  updatePanelStatus();
}

function startGodLoop() {
  if (godTimer) return;
  godTimer = setInterval(() => {
    const g = getGame();
    if (!g || !g._devGodMode) {
      clearInterval(godTimer);
      godTimer = null;
      return;
    }
    if (g.running && g.player) {
      g.player.hp = g.player.maxHp;
      g.player.hunger = 100;
      g.player.sanity = 100;
      g.player.qi = g.player.maxQi;
      g.player.bleeding = 0;
      g.player.infected = 0;
    }
  }, 200);
}

function spawnUnitSafe(x, y, unitClass) {
  if (typeof EntitiesMod.createSiegeUnit === 'function') {
    return EntitiesMod.createSiegeUnit(x, y, unitClass);
  }
  const def = ARMY_UNITS[unitClass] || ARMY_UNITS.vanguard;
  const d = EntitiesMod.createDisciple(x, y, 'soldier');
  d.unitClass = def.id;
  d.bg = def.name;
  d.hp = def.hp;
  d.maxHp = def.hp;
  d.dmg = def.dmg;
  d.speed = def.speed;
  d.range = def.range;
  d.ranged = !!def.ranged;
  d.siegeMult = def.siegeMult || 1.2;
  d.focusBuilding = null;
  d.drafted = true;
  return d;
}

function ensureSectPalaceBuilt(g) {
  const world = g.worlds?.surface;
  if (!world?.tiles) return null;
  for (const row of world.tiles) {
    for (const t of row) {
      if (t.building?.id === 'sect_palace') {
        delete t.building.blueprint;
        t.building.buildProgress = 100;
        t.building.hp = t.building.maxHp || 900;
        return t;
      }
    }
  }
  const candidates = [
    [world.spawnX, world.spawnY - 5],
    [world.spawnX, world.spawnY - 4],
    [world.spawnX - 3, world.spawnY - 4],
    [world.spawnX + 3, world.spawnY - 5],
  ];
  for (const [tx, ty] of candidates) {
    const t = world.tiles[ty]?.[tx];
    if (t && t.ground !== 'water' && !t.building && !t.ruin) {
      t.resource = null;
      t.building = { id: 'sect_palace', dir: 2, hp: 900, maxHp: 900 };
      return t;
    }
  }
  return null;
}

// ===== 7 大全权限调试动作 =====
function actUnlockAll() {
  const g = ensureRunningGame();
  if (!g) return;
  g._devUnlocked = true;

  if (typeof g.skipTutorial === 'function' && !g.tutorialDone) {
    g.skipTutorial();
  }
  g.tutorialDone = true;
  g.tutorialStep = TUTORIAL_CHAPTERS.length;
  g.unlockedSystems = Array.from(new Set([
    ...(g.unlockedSystems || []),
    ...ALL_UNLOCK_KEYS,
    ...(StrategyMod.V30_UNLOCK_KEYS || []),
    'god_mode',
  ]));

  // 同步建成太初宗门大殿，确保统筹规划模式可即刻登座体验
  ensureSectPalaceBuilt(g);

  for (const t of TECHS) {
    if (!g.unlockedTechs.includes(t.id)) g.unlockedTechs.push(t.id);
  }
  g.era = ERAS.length - 1;

  const allEquipIds = [
    ...Object.keys(EQUIPMENT.weapons),
    ...Object.keys(EQUIPMENT.armors),
    ...Object.keys(EQUIPMENT.relics),
  ];
  g.ownedEquip = Array.from(new Set([...(g.ownedEquip || []), ...allEquipIds]));
  g.player.weapon = 'quantum_saber';
  g.player.armor = 'cyber_immortal';
  g.player.relic = 'drone_shield';

  // 确保基础物品与工具库存充足以便快捷栏/背包立即可用
  const quickEnsure = ['seed_rice', 'seed_lingzhi', 'seed_cyberwheat', 'seed_icelotus', 'seed_bloodginseng', 'spirit_meal', 'tranq_dart', 'ammo', 'war_gear', 'siege_kit'];
  for (const k of quickEnsure) {
    if ((g.inv[k] || 0) < 20) g.inv[k] = 20;
  }

  g.audio?.play('gong');
  g.toast?.('🔓 [DEV] 已解锁全部系统、太初宗门大殿、全科技、全装备并切入自由沙盒！', 'good');
  g.addLog?.('【开发者调试】已开启全权限：全系统 + 太初宗门大殿 + 全纪元科技 + 全神兵法宝！', 'gold');
  syncGameUi(g);
}

function actBuildPalaceAndPlan() {
  const g = ensureRunningGame();
  if (!g) return;
  g.unlockedSystems = Array.from(new Set([...(g.unlockedSystems || []), 'build', 'colony', 'god_mode']));
  const palaceTile = ensureSectPalaceBuilt(g);
  const workers = (g.disciples || []).filter(d => d.hp > 0 && d.role === 'worker');
  if (workers.length < 2) {
    const w = g.worlds?.surface;
    const cx = (w?.spawnX || 44) * TILE_SIZE + 16;
    const cy = (w?.spawnY || 44) * TILE_SIZE + 16;
    for (let i = workers.length; i < 2; i++) {
      g.disciples.push(EntitiesMod.createDisciple(cx + (i === 0 ? -36 : 36), cy + 16, 'worker'));
    }
  }
  if (palaceTile && typeof g.togglePalaceThrone === 'function') {
    if (!g.player.seatedAtPalace) g.togglePalaceThrone(palaceTile);
  } else {
    if (palaceTile) {
      g.player.x = palaceTile.x * TILE_SIZE + 16;
      g.player.y = palaceTile.y * TILE_SIZE + 22;
    }
    g.player.seatedAtPalace = true;
    g.controlMode = 'colony';
    g.audio?.play('gong');
    g.toast?.('🏛️ [DEV] 已建成【太初宗门大殿】并登座开启统筹规划模式！', 'good');
  }
  syncGameUi(g);
}

function actInjectResources() {
  const g = ensureRunningGame();
  if (!g) return;

  g.addItem('credits', 9999);
  g.addItem('science', 5000);
  g.player.daoPoints = (g.player.daoPoints || 0) + 10;

  for (const [id, def] of Object.entries(ITEMS)) {
    if (def.cat === 'currency') continue;
    g.addItem(id, 200);
  }

  g.audio?.play('coin');
  g.toast?.('💰 [DEV] 已注入 +9999灵币、+5000科研、+10道果点及全物资各 +200！', 'good');
  syncGameUi(g);
}

function actNextRealm() {
  const g = ensureRunningGame();
  if (!g) return;
  const p = g.player;
  if (p.realm >= REALMS.length - 1) {
    g.toast?.('已达最高境界【赛博飞升】！', 'good');
    return;
  }
  const cur = REALMS[p.realm];
  if (p.cult < cur.reqCult) p.cult = cur.reqCult;
  if (typeof EntitiesMod.triggerBreakthrough === 'function') {
    EntitiesMod.triggerBreakthrough(g);
  } else {
    p.realm += 1;
    p.daoPoints = (p.daoPoints || 0) + 1;
  }
  syncGameUi(g);
}

function actMaxAscension() {
  const g = ensureRunningGame();
  if (!g) return;
  const p = g.player;
  p.realm = REALMS.length - 1;
  p.daoPoints = (p.daoPoints || 0) + 10;
  p.daoSkills = DAO_SKILLS.map(s => s.id);
  const topRealm = REALMS[p.realm];
  p.maxHp = Math.max(p.maxHp, topRealm.maxHp + 260);
  p.hp = p.maxHp;
  p.maxQi = topRealm.maxQi;
  p.qi = p.maxQi;
  p.hunger = 100;
  p.sanity = 100;
  p.bleeding = 0;
  p.infected = 0;
  g.stats.breakthroughs = Math.max(g.stats.breakthroughs || 0, REALMS.length - 1);
  g.audio?.play('gong');
  g.toast?.('🌟 [DEV] 已一键赛博飞升并点亮全部 9 项大道功法！', 'good');
  g.addLog?.('【开发者调试】掌门瞬间步入【赛博飞升】圆满境，九脉大道全通！', 'gold');
  syncGameUi(g);
}

function actAscendCosmos() {
  const g = ensureRunningGame();
  if (!g) return;
  ensureCosmicState(g);
  const res = ascendToNextScale(g, true);
  if (res.ok) {
    syncGameUi(g);
  }
}

function actGiveScrollsCannonsAndTeleport() {
  const g = ensureRunningGame();
  if (!g) return;

  // 1. 注入全部 6 卷修仙功法卷轴，并自动塞入空闲背包格便于直接拖放施法
  const scrollIds = Object.keys(SKILL_SCROLLS);
  for (const sid of scrollIds) {
    if ((g.inv[sid] || 0) < 1) g.addItem(sid, 1);
    if (Array.isArray(g.backpackSlots)) {
      const already = g.backpackSlots.some(s => s && (s.itemId === sid || s.id === sid));
      if (!already) {
        const emptyIdx = g.backpackSlots.findIndex(s => !s);
        if (emptyIdx >= 0) {
          g.backpackSlots[emptyIdx] = { kind: 'scroll', itemId: sid };
        }
      }
    }
  }

  // 2. 解锁全部 3 款工业重火力枪炮并配齐弹药与电池
  const heavyWeapons = ['heavy_cannon', 'railgun', 'orbital_beacon'];
  g.ownedEquip = Array.from(new Set([...(g.ownedEquip || []), ...heavyWeapons]));
  g.player.weapon = 'orbital_beacon';
  g.addItem('ammo', 120);
  g.addItem('battery', 80);

  // 3. 若表世界存在风景奇观，按顺序循环瞬移打卡参观（方便测试全部 7 处奇观与 NPC 立绘对话！）
  let tpNote = '';
  const lms = g.worlds?.surface?.landmarks;
  if (Array.isArray(lms) && lms.length > 0) {
    g.activeLayer = 'surface';
    g._devLmIdx = ((g._devLmIdx ?? -1) + 1) % lms.length;
    const lm = lms[g._devLmIdx];
    const targetX = Number.isFinite(lm.tx) ? lm.tx * TILE_SIZE + 16 : (Number.isFinite(lm.x) ? lm.x : g.worlds.surface.spawnX * TILE_SIZE + 16);
    const targetY = Number.isFinite(lm.ty) ? (lm.ty + 1) * TILE_SIZE + 20 : (Number.isFinite(lm.y) ? lm.y + 40 : g.worlds.surface.spawnY * TILE_SIZE + 16);
    g.player.x = Math.max(64, Math.min((g.worlds.surface.width - 2) * TILE_SIZE, targetX));
    g.player.y = Math.max(64, Math.min((g.worlds.surface.height - 2) * TILE_SIZE, targetY));
    g.camera.x = g.player.x;
    g.camera.y = g.player.y;
    tpNote = ` · 已瞬移至【${lm.name || lm.id}】(${g._devLmIdx + 1}/${lms.length})`;
  }

  g.audio?.play('gong');
  g.toast?.(`📜 [DEV] 已注入 6 卷修仙功法 + 3 款工业重炮${tpNote}！`, 'good');
  g.addLog?.(`【开发者调试】获得全套修仙卷轴与工业重炮（天工破城炮/电磁轨道炮/天基信标）${tpNote}！`, 'gold');
  syncGameUi(g);
}

function actTeleportCrystalDragonAndV2() {
  const g = ensureRunningGame();
  if (!g) return;

  // 1. 注入全部 v2.0 高阶材料、仙膳仙丹与新品种灵植种子
  const v2Bundle = {
    alloy_plate: 30, dragon_scale: 12, void_crystal: 12, shield_core: 8,
    peach_elixir: 6, star_tea: 6, quantum_stew: 6, dragon_pill: 4,
    void_tonic: 4, star_cake: 8, jade_incense: 8,
    seed_peach: 12, seed_starflower: 12, seed_quantumshroom: 12,
    peach_fruit: 10, star_flower: 10, quantum_shroom: 10,
  };
  for (const [k, v] of Object.entries(v2Bundle)) {
    if (ITEMS[k]) g.addItem(k, v);
  }
  g.unlockedSystems = Array.from(new Set([...(g.unlockedSystems || []), 'cavern', 'build', 'tech', 'worldmap']));

  // 2. 切换至地脉地宫层并瞬移至【地脉玄晶古龙王】龙巢前
  const cw = g.worlds?.cavern;
  if (cw) {
    if (g.activeLayer === 'surface') {
      g.surfacePos = { x: g.player.x, y: g.player.y };
    }
    g.activeLayer = 'cavern';
    if (!Array.isArray(g.enemies.cavern)) g.enemies.cavern = [];
    let dragon = g.enemies.cavern.find(e => e.typeId === 'boss_crystal_dragon' && e.hp > 0);
    if (!dragon) {
      const ds = cw.dragonSpawn || { tx: cw.spawnX, ty: Math.max(8, cw.spawnY - 16) };
      const dx = (Number.isFinite(ds.x) ? ds.x : (ds.tx ?? cw.spawnX) * TILE_SIZE + 16);
      const dy = (Number.isFinite(ds.y) ? ds.y : (ds.ty ?? Math.max(8, cw.spawnY - 16)) * TILE_SIZE + 16);
      dragon = EntitiesMod.createEnemy('boss_crystal_dragon', dx, dy);
      dragon.aggro = true;
      g.enemies.cavern.push(dragon);
    }
    g.player.x = Math.max(64, Math.min((cw.width - 2) * TILE_SIZE, dragon.x));
    g.player.y = Math.max(64, Math.min((cw.height - 2) * TILE_SIZE, dragon.y + 148));
    g.camera.x = g.player.x;
    g.camera.y = g.player.y;
    const ptx = Math.floor(g.player.x / TILE_SIZE);
    const pty = Math.floor(g.player.y / TILE_SIZE);
    const campTile = cw.tiles?.[pty]?.[ptx + 1];
    if (campTile && !campTile.building && !campTile.resource) {
      campTile.building = { id: 'campfire', dir: 1, hp: 140, maxHp: 140 };
    }
  }

  g.audio?.play('boss');
  g.toast?.('🐉 [DEV] 已注入全套 v2.0 灵材仙丹，并瞬移至地宫【地脉玄晶古龙王】巢穴前！', 'good');
  g.addLog?.('【开发者调试】已获取星辰合金/玄晶龙鳞/虚空结晶/离子护盾核，现身地宫古龙王前！', 'gold');
  syncGameUi(g);
}

function actSpawnArmyAndQilin() {
  const g = ensureRunningGame();
  if (!g) return;
  const p = g.player;
  const classes = ['vanguard', 'vanguard', 'rifleman', 'rifleman', 'siege_ram', 'siege_ram', 'mecha_guard', 'mecha_guard'];
  classes.forEach((cls, idx) => {
    const ang = (idx / classes.length) * Math.PI * 2;
    const ux = p.x + Math.cos(ang) * 56;
    const uy = p.y + Math.sin(ang) * 56;
    const unit = spawnUnitSafe(ux, uy, cls);
    g.disciples.push(unit);
  });

  const qilin = EntitiesMod.createBeast('mecha_qilin', p.x + 36, p.y - 28, true);
  g.beasts.push(qilin);
  g.stats.tamedCount = (g.stats.tamedCount || 0) + 1;

  g.audio?.play('tame');
  g.toast?.('⚔️ [DEV] 已召唤满编 8 人天工军团（先锋/火枪/冲车/机甲卫）+ 传说机甲麒麟！', 'good');
  g.addLog?.('【开发者调试】满编天工军团与传说坐骑【机甲麒麟】已集结至掌门身侧！', 'gold');
  syncGameUi(g);
}

function actSpawnBoss() {
  const g = ensureRunningGame();
  if (!g) return;
  const en = EntitiesMod.createEnemy('boss_bronze', g.player.x + 210, g.player.y);
  en.aggro = true;
  g.getCurrentEnemies().push(en);
  g.audio?.play('boss');
  g.toast?.('👹 [DEV] 已在附近召唤【青铜古煞王】Boss！', 'warn');
  syncGameUi(g);
}

function actTriggerBloodMoon() {
  const g = ensureRunningGame();
  if (!g) return;
  g.bloodMoonWarning = 0;
  g.isBloodMoon = true;
  g.timeOfDay = 21.0;
  g.weather = WEATHERS.find(w => w.id === 'blood') || g.weather;
  spawnBloodMoonHorde(g);
  syncGameUi(g);
}

function actTriggerEvent() {
  const g = ensureRunningGame();
  if (!g) return;
  if (g.ui?.currentModal) g.ui.closeModal?.();
  triggerStorytellerEvent(g);
  syncGameUi(g);
}

function actSetTime(hour) {
  const g = ensureRunningGame();
  if (!g) return;
  g.timeOfDay = hour;
  if (hour >= 6 && hour < 18) {
    g.isBloodMoon = false;
    g.bloodMoonWarning = 0;
    g.weather = WEATHERS[0];
  }
  g.audio?.play('click');
  g.toast?.(hour < 12 ? '☀️ [DEV] 时间已切换至清晨 08:00' : '🌙 [DEV] 时间已切换至深夜 22:00', 'good');
  syncGameUi(g);
}

function actToggleGodMode() {
  const g = ensureRunningGame();
  if (!g) return;
  g._devGodMode = !g._devGodMode;
  if (g._devGodMode) {
    startGodLoop();
    g.player.hp = g.player.maxHp;
    g.player.hunger = 100;
    g.player.sanity = 100;
    g.player.qi = g.player.maxQi;
    g.player.bleeding = 0;
    g.player.infected = 0;
    g.toast?.('🛡️ [DEV] 无敌模式已开启（气血/饱食/道心/灵气恒满）', 'good');
  } else {
    g.toast?.('🛡️ [DEV] 无敌模式已关闭', 'warn');
  }
  syncGameUi(g);
}

// ===== 面板渲染与交互 =====
function updatePanelStatus() {
  if (!panelEl) return;
  const statusEl = panelEl.querySelector('#lsDevStatus');
  const godBtn = panelEl.querySelector('#lsDevBtnGod');
  const ascendBtn = panelEl.querySelector('#lsDevBtnAscend');
  const g = getGame();

  if (!g || !g.running || !g.player) {
    if (statusEl) statusEl.innerHTML = '状态：<b>尚未进入世界</b>（请先点击「开始新旅程」或读档）';
    return;
  }

  const realmName = REALMS[g.player.realm]?.name || '凡胎';
  const eraName = ERAS[g.era]?.name || '第一纪';
  const cosmos = ensureCosmicState(g);
  const scaleMeta = getScaleMeta(cosmos.maxScale);
  const nextMeta = getScaleMeta(cosmos.maxScale + 1);
  const aliveArmy = (g.disciples || []).filter(d => d.hp > 0).length;
  const tamedBeasts = (g.beasts || []).filter(b => b.tamed && b.hp > 0).length;

  const wId = g.player.weapon || 'wood_sword';
  const wAffix = g.equipAffixes?.[wId];
  const wTag = wAffix
    ? `${REFORGE_RARITIES[wAffix.rarity]?.name || wAffix.rarity}·${EQUIP_AFFIXES[wAffix.affixId]?.name || wAffix.affixId}`
    : '未淬炼';

  const ng = getNgPlusState(g);
  const ngStr = ng.active ? ` · <b>${ng.title}</b>` : (g.stats?.apexTrialCleared ? ' · <b>已破万界归源</b>' : '');
  const sf = ensureSectFormation(g);
  const formStr = sf.active ? `☯️ ${sf.tierName} (${Math.round(sf.shield)}/${sf.maxShield})` : `未成阵(${sf.pillarCount}柱)`;

  if (statusEl) {
    statusEl.innerHTML = [
      `掌门：<b>${g.player.name}</b>（${realmName}） · 纪元：<b>${eraName.split('·')[1] || eraName}</b>`,
      `最高星域：<b>${scaleMeta.icon} ${scaleMeta.name}</b> · 门人：<b>${aliveArmy}</b> · 灵兽：<b>${tamedBeasts}</b>`,
      `神兵淬炼：<b>${wTag}</b> · 护山大阵：<b>${formStr}</b>`,
      `第 <b>${g.day || 1}</b> 日${g.festivalActive ? ' 🏮佳节中' : ''}${ngStr} · 模式：<b>${g.tutorialDone ? '自由沙盒' : `引导第${(g.tutorialStep || 0) + 1}章`}</b> · 无敌：<b>${g._devGodMode ? '开启中' : '关闭'}</b>`,
    ].join('<br/>');
  }
  if (godBtn) {
    godBtn.classList.toggle('active-on', !!g._devGodMode);
    godBtn.textContent = g._devGodMode ? '🛡️ 无敌：开启中' : '🛡️ 无敌模式开关';
  }
  if (ascendBtn) {
    ascendBtn.textContent = `🌌 一键破界升维 → ${nextMeta.shortName}`;
  }
}

function makeDraggable(el, handle) {
  let dragging = false;
  let offsetX = 0;
  let offsetY = 0;

  handle.addEventListener('mousedown', (e) => {
    if (e.target.closest('button')) return;
    dragging = true;
    const rect = el.getBoundingClientRect();
    offsetX = e.clientX - rect.left;
    offsetY = e.clientY - rect.top;
    el.style.right = 'auto';
    el.style.left = `${rect.left}px`;
    el.style.top = `${rect.top}px`;
    e.preventDefault();
  });

  window.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    const maxL = Math.max(8, window.innerWidth - el.offsetWidth - 8);
    const maxT = Math.max(8, window.innerHeight - el.offsetHeight - 8);
    const nx = Math.max(8, Math.min(maxL, e.clientX - offsetX));
    const ny = Math.max(8, Math.min(maxT, e.clientY - offsetY));
    el.style.left = `${nx}px`;
    el.style.top = `${ny}px`;
  });

  window.addEventListener('mouseup', () => {
    dragging = false;
  });
}

function actRollCosmicRelics() {
  const g = ensureRunningGame();
  if (!g) return;
  g._devUnlocked = true;
  ensureCosmicState(g);
  g.cosmos.pendingRelicChoices = [];
  const picked = rollCosmicRelicChoices(g, '开发者天机试炼');
  if (picked.length > 0 && typeof g.ui?.showCosmicRelicModal === 'function') {
    g.ui.showCosmicRelicModal();
  }
  syncGameUi(g);
}

function actTriggerFestival() {
  const g = ensureRunningGame();
  if (!g) return;
  g._devUnlocked = true;
  g.day = 7;
  g._forcedFestival = true;
  if (typeof StrategyMod.syncFestivalState === 'function') {
    StrategyMod.syncFestivalState(g, 0);
  }
  const fest = typeof StrategyMod.getActiveFestival === 'function' ? StrategyMod.getActiveFestival(g) : null;
  if (!g.festivalActive) g.festivalActive = fest || true;

  if (ITEMS.sky_lantern) g.addItem?.('sky_lantern', 5);
  if (ITEMS.festival_cake) g.addItem?.('festival_cake', 3);

  // 放飞 12 盏祈福孔明灯与烟花粒
  if (typeof StrategyMod.launchSkyLanterns === 'function') {
    StrategyMod.launchSkyLanterns(g, 12, 5);
  } else if (typeof g.launchSkyLanterns === 'function') {
    g.launchSkyLanterns(12);
  } else {
    if (!Array.isArray(g.skyLanterns)) g.skyLanterns = [];
    const px = g.player?.x || 1400;
    const py = g.player?.y || 1400;
    for (let i = 0; i < 12; i++) {
      g.skyLanterns.push({
        x: px + (Math.random() - 0.5) * 420,
        y: py + (Math.random() - 0.3) * 180,
        vx: (Math.random() - 0.5) * 14,
        vy: -(18 + Math.random() * 16),
        life: 16 + Math.random() * 8,
        maxLife: 24,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }
  if (g.player) {
    g.spawnParticles?.(g.player.x, g.player.y - 36, '#fb923c', 18);
    g.spawnParticles?.(g.player.x + 60, g.player.y - 72, '#fde047', 16);
  }
  g.audio?.setBgmMode?.('festival');
  g.audio?.play?.('firework');
  const festName = fest?.name || '本季仙侠佳节';
  g.toast?.(`🏮 [DEV] 已置第 7 日并盛启【${festName}】！已放飞 12 盏祈福孔明灯，点击顶部佳节横幅可入席许愿！`, 'good');
  g.addLog?.(`🏮 【开发者调试】时序拨至第 7 日，盛启【${festName}】并向天际放飞 12 盏孔明灯！`, 'gold');
  syncGameUi(g);
}

function actReforgePrimordial() {
  const g = ensureRunningGame();
  if (!g) return;
  g._devUnlocked = true;
  const wid = g.player?.weapon || 'wood_sword';
  if (!Array.isArray(g.ownedEquip)) g.ownedEquip = [];
  if (!g.ownedEquip.includes(wid)) g.ownedEquip.push(wid);
  if ((g.inv?.iron || 0) < 12) g.addItem?.('iron', 12);
  if ((g.inv?.credits || 0) < 200) g.addItem?.('credits', 200);
  if (ITEMS.void_pearl && (g.inv?.void_pearl || 0) < 2) g.addItem?.('void_pearl', 2);

  const res = rollEquipmentAffix(g, wid, 'primordial');
  if (res?.ok && g.player) {
    g.spawnParticles?.(g.player.x, g.player.y, REFORGE_RARITIES.primordial.color, 20);
  }
  syncGameUi(g);
}

function actTeleportCrystalDragonDirect() {
  const g = ensureRunningGame();
  if (!g) return;
  g._devUnlocked = true;
  g.unlockedSystems = Array.from(new Set([...(g.unlockedSystems || []), 'cavern']));

  const cw = g.worlds?.cavern;
  if (cw) {
    if (g.activeLayer === 'surface') {
      g.surfacePos = { x: g.player.x, y: g.player.y };
    }
    g.activeLayer = 'cavern';
    if (!Array.isArray(g.enemies.cavern)) g.enemies.cavern = [];
    let dragon = g.enemies.cavern.find(e => e.typeId === 'boss_crystal_dragon' && e.hp > 0);
    if (!dragon) {
      if (g.bossesDefeated && typeof g.bossesDefeated === 'object') {
        g.bossesDefeated.crystal_dragon = false;
      }
      const ds = cw.dragonSpawn || { tx: cw.spawnX, ty: Math.max(8, cw.spawnY - 16) };
      const dx = (Number.isFinite(ds.x) ? ds.x : (ds.tx ?? cw.spawnX) * TILE_SIZE + 16);
      const dy = (Number.isFinite(ds.y) ? ds.y : (ds.ty ?? Math.max(8, cw.spawnY - 16)) * TILE_SIZE + 16);
      dragon = EntitiesMod.createEnemy('boss_crystal_dragon', dx, dy);
      g.enemies.cavern.push(dragon);
    }
    dragon.aggro = true;
    g.player.x = Math.max(64, Math.min((cw.width - 2) * TILE_SIZE, dragon.x));
    g.player.y = Math.max(64, Math.min((cw.height - 2) * TILE_SIZE, dragon.y + 132));
    g.camera.x = g.player.x;
    g.camera.y = g.player.y;
    const ptx = Math.floor(g.player.x / TILE_SIZE);
    const pty = Math.floor(g.player.y / TILE_SIZE);
    const campTile = cw.tiles?.[pty]?.[ptx + 1];
    if (campTile && !campTile.building && !campTile.resource) {
      campTile.building = { id: 'campfire', dir: 1, hp: 140, maxHp: 140 };
    }
  }

  g.audio?.play?.('boss');
  g.toast?.('🐉 [DEV] 已直抵地宫【地脉玄晶古龙王】龙巢正面，注意躲避红圈与寒晶吐息预警！', 'warn');
  g.addLog?.('【开发者调试】瞬移直面地宫终极 Boss【地脉玄晶古龙王】，开启多阶段预警演武！', 'gold');
  closeDevConsole();
  syncGameUi(g);
}

async function actEnterSecretRealm() {
  const g = ensureRunningGame();
  if (!g) return;
  g._devUnlocked = true;
  if ((g.player?.realm || 0) < 1) {
    g.player.realm = 1;
  }
  if (ITEMS.realm_core && (g.inv?.realm_core || 0) < 2) {
    g.addItem?.('realm_core', 2);
  }
  const themes = ['sword_ruin', 'cyber_vault', 'void_rift'];
  g._devRealmIdx = ((g._devRealmIdx ?? -1) + 1) % themes.length;
  const themeId = themes[g._devRealmIdx];

  try {
    const RealmMod = await import('./realm.js');
    if (typeof RealmMod.enterSecretRealm === 'function') {
      if (g.ui?.currentModal) g.ui.closeModal?.();
      closeDevConsole();
      RealmMod.enterSecretRealm(g, themeId, { force: true, dev: true });
      syncGameUi(g);
      return;
    }
  } catch (err) {
    console.warn('[DevConsole] enterSecretRealm failed:', err);
  }
  g.toast?.('🌀 秘境模块尚未就绪，请稍后重试！', 'warn');
}

function actOverclockAndBloodMoon() {
  const g = ensureRunningGame();
  if (!g) return;
  g._devUnlocked = true;
  if ((g.inv?.battery || 0) < 6) g.addItem?.('battery', 6);
  g.overclockCooldown = 0;

  if (typeof EntitiesMod.triggerTechOverclock === 'function') {
    EntitiesMod.triggerTechOverclock(g);
  } else {
    g.overclockTimer = 8;
    g.overclockCooldown = 14;
    g.audio?.play?.('overclock_on');
  }

  g.activeLayer = 'surface';
  g.timeOfDay = 21.2;
  g.weather = WEATHERS.find(w => w.id === 'blood') || g.weather;
  g.isBloodMoon = true;
  if (typeof StrategyMod.startBloodMoonWaves === 'function') {
    StrategyMod.startBloodMoonWaves(g);
  } else if (typeof StrategyMod.spawnBloodMoonHorde === 'function') {
    StrategyMod.spawnBloodMoonHorde(g);
  } else {
    spawnBloodMoonHorde(g);
  }
  g.toast?.('⚡🩸 [DEV] 已激活【天工超频】并触发【三波血月守城】，准备迎战！', 'warn');
  g.addLog?.('【开发者调试】天工超频全开，三波血月尸潮预警已拉响！', 'gold');
  closeDevConsole();
  syncGameUi(g);
}

function actSpawnVisitingCaravan() {
  const g = ensureRunningGame();
  if (!g) return;
  g._devUnlocked = true;
  if ((g.inv?.credits || 0) < 800) g.addItem?.('credits', 800);
  g.activeLayer = 'surface';
  if (g.timeOfDay >= 21.5 || g.timeOfDay < 6) g.timeOfDay = 10.5;

  const car = typeof StrategyMod.spawnVisitingCaravan === 'function'
    ? StrategyMod.spawnVisitingCaravan(g, true)
    : null;
  if (car) {
    g.toast?.(`🐪 [DEV] 【${car.name || '九州行商车队'}】已抵达宗门广场，快点击顶部商队提示或前往交易！`, 'good');
  } else {
    g.toast?.('🐪 [DEV] 行商车队模块尚未就绪！', 'warn');
  }
  syncGameUi(g);
}

async function actTriggerBondClimax() {
  const g = ensureRunningGame();
  if (!g) return;
  g._devUnlocked = true;
  g.npcAffection = g.npcAffection || {};
  g.npcAffection.su_qingqiu = 100;
  for (const d of (g.disciples || [])) {
    if (d && (d.name === '苏清秋' || d.npcKey === 'su_qingqiu' || d.portraitKey === 'su_qingqiu')) {
      d.affection = 100;
    }
  }
  g.activeLayer = 'surface';
  g.timeOfDay = 21.0;

  try {
    const BondsMod = await import('./bonds.js');
    if (typeof BondsMod.openBondClimax === 'function') {
      if (g.ui?.currentModal) g.ui.closeModal?.();
      closeDevConsole();
      BondsMod.openBondClimax(g, 'su_qingqiu', { force: true, dev: true });
      syncGameUi(g);
      return;
    }
  } catch (err) {
    console.warn('[DevConsole] openBondClimax failed:', err);
  }
  g.toast?.('💃 羁绊终章演出模块尚未就绪，请稍后重试！', 'warn');
}

function actLaunchApexTrial() {
  const g = ensureRunningGame();
  if (!g) return;
  g._devUnlocked = true;

  const cosmos = ensureCosmicState(g);
  if (cosmos.maxScale < 2) {
    cosmos.maxScale = 2;
    cosmos.viewingScale = 2;
  }
  g.unlockedSystems = Array.from(new Set([...(g.unlockedSystems || []), 'worldmap']));
  if ((g.inv?.battery || 0) < 20) g.addItem?.('battery', 20);
  if ((g.inv?.mech_core || 0) < 8) g.addItem?.('mech_core', 8);

  if (g.ui?.currentModal) g.ui.closeModal?.();
  closeDevConsole();

  if (typeof SpaceMod.startApexTrial === 'function') {
    SpaceMod.startApexTrial(g);
    syncGameUi(g);
    return;
  }
  const apexNode = {
    id: 'apex_trial',
    name: '万界归源 · 太初归源星主',
    faction: 'apex_origin',
    factionName: '太初归源星主',
    cosmicScale: Math.max(3, cosmos.maxScale),
    scaleIndex: Math.max(3, cosmos.maxScale),
    garrison: 1800,
    tax: 1200,
    sciTax: 500,
    spiritTax: 160,
    relation: -100,
    color: '#fde047',
    isApexTrial: true,
    megastructures: [],
  };
  startSpaceBattle(g, apexNode, apexNode.scaleIndex, { apexTrial: true });
  syncGameUi(g);
}

async function actReplayOpeningPrologue() {
  const g = getGame() || ensureRunningGame();
  if (!g) return;
  g._devUnlocked = true;
  if (g.ui?.currentModal) g.ui.closeModal?.();
  closeDevConsole();

  try {
    const IntroMod = await import('./intro.js');
    const replayFn = IntroMod.openPrologueReplay || IntroMod.playOpeningPrologue;
    if (typeof replayFn === 'function') {
      replayFn(g, () => {
        syncGameUi(g);
      });
      return;
    }
  } catch (err) {
    console.warn('[DevConsole] playOpeningPrologue failed:', err);
  }
  g.toast?.('🎬 电影感开场序章模块尚未就绪，请稍后重试！', 'warn');
}

function actBuildEightTrigramFormation() {
  const g = ensureRunningGame();
  if (!g) return;
  g._devUnlocked = true;
  g.activeLayer = 'surface';
  g.unlockedSystems = Array.from(new Set([...(g.unlockedSystems || []), 'build', 'tech', 'colony']));
  if (!Array.isArray(g.unlockedTechs)) g.unlockedTechs = [];
  for (const tid of ['steam_runes', 'alchemy_array', 'electric_qi']) {
    if (!g.unlockedTechs.includes(tid)) g.unlockedTechs.push(tid);
  }

  const w = g.worlds?.surface;
  if (!w) return;
  const palaceTile = ensureSectPalaceBuilt(g);
  const cx = Number.isFinite(palaceTile?.x) ? palaceTile.x : (w.spawnX || 44);
  const cy = Number.isFinite(palaceTile?.y) ? palaceTile.y : (w.spawnY || 44);
  const ptx = Math.floor((g.player?.x || cx * TILE_SIZE) / TILE_SIZE);
  const pty = Math.floor((g.player?.y || cy * TILE_SIZE) / TILE_SIZE);

  const getTile = (tx, ty) => (typeof w.getTile === 'function' ? w.getTile(tx, ty) : w.tiles?.[ty]?.[tx]);
  const pillarHp = BUILDINGS.spirit_pillar?.hp || 460;
  const reactorHp = BUILDINGS.spirit_reactor?.hp || 450;

  let placedPillars = 0;
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4;
    let placed = false;
    for (const rad of [7, 8, 6, 9]) {
      for (const jitter of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const tx = Math.round(cx + Math.cos(ang) * rad) + jitter[0];
        const ty = Math.round(cy + Math.sin(ang) * rad) + jitter[1];
        if (tx === cx && ty === cy) continue;
        if (tx === ptx && ty === pty) continue;
        const t = getTile(tx, ty);
        if (!t || t.terrain === 'water' || t.terrain === 'void_space') continue;
        if (t.building?.id === 'sect_palace' || t.building?.id === 'spirit_pillar') {
          if (t.building.id === 'spirit_pillar') { placed = true; placedPillars++; break; }
          continue;
        }
        t.resource = null;
        t.crop = null;
        t.building = { id: 'spirit_pillar', dir: 0, hp: pillarHp, maxHp: pillarHp };
        w._buildingCoords?.add?.(`${tx},${ty}`);
        w.markTileDirty?.(tx, ty);
        placed = true;
        placedPillars++;
        break;
      }
      if (placed) break;
    }
  }

  // 在大殿旁放置 1 座聚灵核聚变炉 (+180kW) 确保八方护山大阵满电运转并高速充能
  if ((g.power?.gen || 0) < 120) {
    const offsets = [[2, -2], [-2, -2], [3, 0], [-3, 0], [2, 2], [-2, 2]];
    for (const [dx, dy] of offsets) {
      const tx = cx + dx;
      const ty = cy + dy;
      if (tx === ptx && ty === pty) continue;
      const t = getTile(tx, ty);
      if (!t || t.building || t.terrain === 'water' || t.terrain === 'void_space') continue;
      t.resource = null;
      t.crop = null;
      t.building = { id: 'spirit_reactor', dir: 0, hp: reactorHp, maxHp: reactorHp };
      w._buildingCoords?.add?.(`${tx},${ty}`);
      w.markTileDirty?.(tx, ty);
      break;
    }
    g.power = { ...(g.power || {}), gen: Math.max(180, g.power?.gen || 0), use: Math.max(32, g.power?.use || 0), ratio: 1 };
  }
  w._powerGridDirty = true;

  if (ITEMS.realm_core && (g.inv?.realm_core || 0) < 3) g.addItem?.('realm_core', 3);
  if (ITEMS.battery && (g.inv?.battery || 0) < 12) g.addItem?.('battery', 12);
  if (ITEMS.formation_patch_box && (g.inv?.formation_patch_box || 0) < 2) g.addItem?.('formation_patch_box', 2);

  const sf = evaluateSectFormation(g, true);
  sf.lostPillars = [];
  sf.breachedSectors = [];
  if (sf.active) {
    sf.powered = true;
    sf.powerRatio = 1;
    sf.shield = sf.maxShield;
    sf.status = 'active';
  }
  if (g.player) {
    g.player.x = cx * TILE_SIZE + 16;
    g.player.y = (cy + 2) * TILE_SIZE + 16;
    g.camera.x = g.player.x;
    g.camera.y = g.player.y;
  }
  const docName = FORMATION_DOCTRINES[sf.doctrine]?.name || '雷击反制阵';
  g.audio?.play?.('formation_hum');
  g.toast?.(`☯️ [DEV] 已围绕大殿筑起 ${placedPillars} 根灵柱，激活【${sf.tierName}·${docName}】（护盾 ${Math.round(sf.shield)}/${sf.maxShield}）！`, 'good');
  g.addLog?.(`☯️ 【开发者调试】八方八卦护山大阵已满电启阵，并补足秘境阵芯/电池/续阵匣！`, 'gold');
  closeDevConsole();
  syncGameUi(g);
}

async function actSimulateDiplomacyAndMasterwork() {
  const g = ensureRunningGame();
  if (!g) return;
  g._devUnlocked = true;
  if ((g.inv?.iron || 0) < 30) g.addItem?.('iron', 30);
  if ((g.inv?.spirit_stone || 0) < 20) g.addItem?.('spirit_stone', 20);
  if ((g.inv?.chip || 0) < 10) g.addItem?.('chip', 10);

  let warCount = 0;
  let envoyActive = false;
  try {
    const FactionsMod = await import('./factions.js');
    FactionsMod.initFactionDiplomacy?.(g);
    FactionsMod.simulateDailyFactionWorld?.(g, { forceWar: true, forceEnvoy: true });
    const wars = FactionsMod.getFactionWars?.(g) || [];
    warCount = wars.length;
    envoyActive = !!(FactionsMod.getActiveEnvoy?.(g) || g.factionEnvoy);
  } catch (err) {
    console.warn('[DevConsole] diplomacy simulation failed:', err);
  }

  let masterworkName = '';
  try {
    const KinshipMod = await import('./kinship.js');
    // 确保至少有 2 名存活门人用于缔结挚友与联手研发杰作
    if ((g.disciples || []).filter(d => d && d.hp > 0).length < 2) {
      const w = g.worlds?.surface;
      const bx = (w?.spawnX || 44) * TILE_SIZE + 16;
      const by = (w?.spawnY || 44) * TILE_SIZE + 48;
      while ((g.disciples || []).filter(d => d && d.hp > 0).length < 2) {
        g.disciples.push(EntitiesMod.createDisciple(bx + Math.random() * 48 - 24, by, 'worker'));
      }
    }
    KinshipMod.ensureKinshipState?.(g);
    const mw = KinshipMod.triggerMasterworkCreation?.(g, true);
    masterworkName = mw?.name || mw?.title || '';
  } catch (err) {
    console.warn('[DevConsole] kinship masterwork trigger failed:', err);
  }

  g.audio?.play?.('gong');
  g.toast?.(
    `⚔️ [DEV] 九州风云推演完成（列国激战 ${warCount} 处${envoyActive ? ' · 外交使者已抵山门' : ''}）${masterworkName ? ` · 诞生署名杰作【${masterworkName}】！` : '！'}`,
    'good'
  );
  syncGameUi(g);
}

function actLaunchSpaceBattle() {
  const g = ensureRunningGame();
  if (!g) return;

  const cosmos = ensureCosmicState(g);
  if (cosmos.maxScale < 2) {
    cosmos.maxScale = 2;
    cosmos.viewingScale = 2;
  }
  const scale = Math.max(2, cosmos.maxScale);
  g.unlockedSystems = Array.from(new Set([...(g.unlockedSystems || []), 'worldmap']));

  const nodes = getCosmicNodes(g, scale);
  let target = nodes.find(n => n && n.faction !== 'player' && !n.isHome);
  if (!target) {
    const meta = getScaleMeta(scale);
    target = {
      id: `dev_titan_s${scale}`,
      name: `${meta.shortName}·太乙量子死星`,
      faction: `cosmic_dev_${scale}`,
      factionName: '太乙量子神朝',
      cosmicScale: scale,
      scaleIndex: scale,
      garrison: Math.round(240 * Math.pow(2.5, Math.min(6, scale - 2))),
      tax: Math.round(400 * Math.pow(2.5, Math.min(6, scale - 2))),
      sciTax: 120 * scale,
      spiritTax: 40 * scale,
      relation: -80,
      color: '#c084fc',
      megastructures: [],
    };
  }

  if (g.ui?.currentModal) g.ui.closeModal?.();
  closeDevConsole();
  startSpaceBattle(g, target, scale);
}

function actSmiteAllEnemies() {
  const g = getGame();
  if (!g || !g.running) return;
  if (isSpaceBattleActive(g) && smiteSpaceBattle(g)) {
    updatePanelStatus();
    return;
  }
  const enemies = g.getCurrentEnemies?.() || [];
  let killed = 0;
  for (const en of enemies) {
    if (en.hp > 0) {
      if (typeof EntitiesMod.damageEnemy === 'function') {
        EntitiesMod.damageEnemy(g, en, en.hp + 9999, '#e6bc66');
      } else {
        en.hp = 0;
      }
      killed++;
    }
  }
  const w = g.getCurrentWorld?.();
  let demolished = 0;
  if (w?.tiles && g.activeLayer === 'siege') {
    for (const row of w.tiles) {
      for (const t of row) {
        if (t.building?.hostile) {
          t.building = null;
          demolished++;
        }
      }
    }
  }
  g.audio?.play('gong');
  g.toast?.(`💥 天威清场！秒杀 ${killed} 名敌寇${demolished ? `并摧毁 ${demolished} 座敌方城防` : ''}！`, 'good');
  updatePanelStatus();
}

function actTriggerSouthPassAndGuardian() {
  const g = ensureRunningGame();
  if (!g) return;
  g._devUnlocked = true;
  const c5Keys = StrategyMod.CYCLE5_UNLOCK_KEYS || [
    'pass_gatehouse', 'pass_command', 'mountain_engineering', 'ecology_survey',
    'guardian_encounter', 'resonance_industry', 'sect_traditions', 'mountain_ascension',
  ];
  g.unlockedSystems = Array.from(new Set([...(g.unlockedSystems || []), ...c5Keys]));
  if (ITEMS.mountain_charm && (g.inv?.mountain_charm || 0) < 3) g.addItem?.('mountain_charm', 3);
  if (ITEMS.resonance_core && (g.inv?.resonance_core || 0) < 4) g.addItem?.('resonance_core', 4);

  const w = g.worlds?.surface;
  if (w) {
    // 定位南关·渡云关并在关口旁速建 1 座镇山关楼 + 1 座警世灵钟（兼容 innerAnchor 的 { x, y } 与 { tx, ty }）
    const southPass = typeof WorldMod.getPass === 'function' ? WorldMod.getPass(w, 'south') : null;
    const rawAnchor = southPass?.innerAnchor || southPass?.outerAnchor || null;
    const anchorTx = Number.isFinite(rawAnchor?.tx)
      ? Math.round(rawAnchor.tx)
      : (Number.isFinite(rawAnchor?.x) ? Math.round(rawAnchor.x) : (w.spawnX || 44));
    const anchorTy = Number.isFinite(rawAnchor?.ty)
      ? Math.round(rawAnchor.ty)
      : (Number.isFinite(rawAnchor?.y) ? Math.round(rawAnchor.y) : (w.spawnY || 44) + 18);
    const placeNear = (bId, offsets) => {
      const def = BUILDINGS[bId];
      if (!def) return null;
      for (const [dx, dy] of offsets) {
        const tx = anchorTx + dx;
        const ty = anchorTy + dy;
        const t = g._getTile?.(w, tx, ty, true) || WorldMod.getTile?.(w, tx, ty, true);
        if (!t || t.building || t.ground === 'water' || t.ground === 'lava_moat' || t.ground === 'poison_moat' || WorldMod.hasMountainRock?.(t)) continue;
        t.resource = null;
        t.crop = null;
        t.building = { id: bId, dir: 2, hp: def.hp || 400, maxHp: def.hp || 400 };
        w._buildingCoords?.add?.(`${tx},${ty}`);
        WorldMod.syncBuildingIndexForTile?.(w, t);
        g._markDirty?.(w, t);
        return { tx, ty };
      }
      return null;
    };
    placeNear('pass_gatehouse', [[0, 0], [1, 0], [-1, 0], [0, -1], [0, 1], [1, -1], [-1, -1], [0, -2], [2, 0], [-2, 0]]);
    placeNear('warning_bell', [[2, 0], [-2, 0], [1, -1], [-1, -1], [1, 1], [-1, 1], [0, -2], [2, -1], [-2, -1]]);
    w._powerGridDirty = true;
    try { evaluateSectFormation(g, true); } catch (_) {}
    g.panCameraToTile?.(anchorTx, anchorTy);
  }

  // 确保有一名健在门人驻守南关
  const alive = (g.disciples || []).find(d => d && d.hp > 0 && !d._isAllyReinforcement);
  if (alive) {
    PassSiegeMod.assignPassCommander?.(g, 'south', alive.id);
  }
  PassSiegeMod.bindPassSiegeModules?.({ ecology: EcologyMod, traditions: TraditionsMod });
  PassSiegeMod.triggerNightOfSouthPass?.(g, { force: true });
  closeDevConsole();
  syncGameUi(g);
}

function actBuildCaveSanctuaryAndTraditions() {
  const g = ensureRunningGame();
  if (!g) return;
  g._devUnlocked = true;
  const c5Keys = StrategyMod.CYCLE5_UNLOCK_KEYS || [
    'pass_gatehouse', 'pass_command', 'mountain_engineering', 'ecology_survey',
    'guardian_encounter', 'resonance_industry', 'sect_traditions', 'mountain_ascension',
  ];
  g.unlockedSystems = Array.from(new Set([...(g.unlockedSystems || []), ...c5Keys]));
  for (const [id, qty] of [['resonance_core', 6], ['mountain_charm', 3], ['guardian_essence', 2], ['iron', 60], ['copper', 60], ['spirit_stone', 40], ['stone', 80], ['wood', 80]]) {
    if (ITEMS[id] && (g.inv?.[id] || 0) < qty) g.addItem?.(id, qty);
  }

  const w = g.worlds?.surface;
  let caveCenter = null;
  if (w) {
    const sx = w.spawnX || 44;
    const sy = w.spawnY || 44;
    // 在宗门附近寻找一片连片山体岩块，掏出 3×3 山腹洞府工坊（保留外围山岩保温隔音！）
    outer: for (let r = 10; r <= 32; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
          const cx = sx + dx;
          const cy = sy + dy;
          let rockNeighbors = 0;
          for (let oy = -2; oy <= 2; oy++) {
            for (let ox = -2; ox <= 2; ox++) {
              const nt = g._getTile?.(w, cx + ox, cy + oy, true);
              if (nt && WorldMod.hasMountainRock?.(nt)) rockNeighbors++;
            }
          }
          if (rockNeighbors >= 14) {
            caveCenter = { tx: cx, ty: cy };
            break outer;
          }
        }
      }
    }
    if (!caveCenter) caveCenter = { tx: sx - 14, ty: sy - 10 };

    // 掏出中心 3×3 洞厅
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const t = g._getTile?.(w, caveCenter.tx + ox, caveCenter.ty + oy, true);
        if (!t) continue;
        WorldMod.clearMountainRock?.(t);
        t.ground = 'cave_stone';
        t.overheadMountain = true;
        t.resource = null;
        t.crop = null;
        g._markDirty?.(w, t);
      }
    }
    // 放置地脉共鸣炉、英烈功德碑与聚灵发电机
    const placeInCave = (ox, oy, bId, extra = {}) => {
      const def = BUILDINGS[bId];
      if (!def) return;
      const t = g._getTile?.(w, caveCenter.tx + ox, caveCenter.ty + oy, true);
      if (!t) return;
      t.building = { id: bId, dir: 1, hp: def.hp || 340, maxHp: def.hp || 340, ...extra };
      w._buildingCoords?.add?.(`${t.x},${t.y}`);
      WorldMod.syncBuildingIndexForTile?.(w, t);
      g._markDirty?.(w, t);
    };
    placeInCave(0, 0, 'resonance_furnace', { furnaceMode: 'quiet' });
    placeInCave(1, 0, 'memorial_stele');
    placeInCave(-1, 0, 'spirit_reactor');
    w._powerGridDirty = true;
    g.panCameraToTile?.(caveCenter.tx, caveCenter.ty);
  }

  TraditionsMod.unlockTraditionCandidate?.(g, 'gui_deng_shi', '护民守关');
  TraditionsMod.unlockTraditionCandidate?.(g, 'tong_xue_meng', '凿山开洞府');
  TraditionsMod.unlockTraditionCandidate?.(g, 'jing_shan_li', '敬山安灵');
  TraditionsMod.adoptTradition?.(g, 'tong_xue_meng');
  TraditionsMod.recordSpatialMemory?.(g, {
    kind: 'sanctuary',
    location: caveCenter || { tx: 44, ty: 44 },
    day: g.day || 1,
    intensity: 3,
    label: '众门人齐力凿成【山腹共鸣工坊】并立下英烈功德碑',
  });
  const room = (w && caveCenter) ? ResonanceMod.getRoomState?.(w, caveCenter.tx, caveCenter.ty) : null;
  g.audio?.play?.('cave_breakthrough');
  g.toast?.(`📜 [DEV] 已凿成山腹共鸣工坊（${room ? `${room.tierName}·共鸣${room.score}` : '已落成'}）并确立传世传统【同穴之盟】！`, 'good');
  closeDevConsole();
  syncGameUi(g);
}

// ===== v3.0.0 第五境：三大一键实景演示按钮 =====
function actV30MegaDescent() {
  const g = ensureRunningGame();
  if (!g) return;
  g._devUnlocked = true;
  if (g.activeLayer !== 'surface') g.activeLayer = 'surface';
  if (g.spaceBattle?.active) smiteSpaceBattle(g);
  g.tutorialDone = true;
  g.era = Math.max(g.era || 0, 3);
  g.unlockedSystems = Array.from(new Set([
    ...(g.unlockedSystems || []),
    ...ALL_UNLOCK_KEYS,
    ...(StrategyMod.V30_UNLOCK_KEYS || []),
    'god_mode',
  ]));
  for (const [id, qty] of [
    ['stone', 400], ['iron', 400], ['copper', 300], ['spirit_stone', 180],
    ['chip', 80], ['battery', 40], ['mech_core', 10], ['resonance_core', 12],
    ['credits', 5000], ['alloy_plate', 40],
  ]) {
    if (ITEMS[id] && (g.inv?.[id] || 0) < qty) g.addItem?.(id, qty);
  }

  const w = g.worlds?.surface;
  const sx = w?.spawnX || 44;
  const sy = w?.spawnY || 44;
  const offsets = [
    ['terraforming_nexus', -9, -7],
    ['orbital_railcannon', 7, -7],
    ['planetary_dome', -9, 6],
    ['rocket_starport', 6, 6],
  ];
  let builtCount = 0;
  if (w) {
    for (const [kind, ox, oy] of offsets) {
      if (MegastructuresMod.hasCommissionedMegastructure?.(g, kind)) {
        builtCount++;
        continue;
      }
      const def = MegastructuresMod.MEGASTRUCTURE_DEFS?.[kind];
      if (!def) continue;
      const site = TerrainOpsMod.findSafeFootprintSite?.(w, sx + ox, sy + oy, def.width, def.height, {
        searchRadius: 18,
        clearResources: true,
      });
      if (site) {
        const res = MegastructuresMod.startMegastructure?.(g, kind, site.anchorTx, site.anchorTy, {
          free: true,
          instant: true,
          clearResources: true,
          bypassUnlock: true,
          silent: true,
        });
        if (res?.ok && res.mega) {
          builtCount++;
        }
      }
    }
    w._powerGridDirty = true;
  }

  // 立即开启【星海母舰临凡·移山填海】大事件（触发日蚀巨影、极光裂变、碎岳/蒸海光矛与宇宙临凡配乐）
  OrbitalDescentMod.startOrbitalDescent?.(g, { severity: 2, force: true });
  g.audio?.play?.('orbital_siren');
  g.toast?.(`🚀 [DEV] 已竣工 ${builtCount}/4 座多格巨构并启动【星海母舰临凡 · 移山填海】！底部已浮现天基敕令快捷栏！`, 'good');
  g.addLog?.(`🚀 【开发者调试】4 座巨构悉数启阵，星海无畏母舰蔽空临凡！可用天基敕令移山填海或以拒止巨炮反击！`, 'gold');
  closeDevConsole();
  syncGameUi(g);
}

function actV30VehicleBionics() {
  const g = ensureRunningGame();
  if (!g) return;
  g._devUnlocked = true;
  if (g.activeLayer !== 'surface') g.activeLayer = 'surface';
  g.tutorialDone = true;
  g.unlockedSystems = Array.from(new Set([
    ...(g.unlockedSystems || []),
    'craft', 'build', 'colony', 'anatomy_med', 'scavenge_mod', 'ground_vehicle',
  ]));

  const kitItems = [
    ['hemostatic_bandage', 6], ['antiseptic_elixir', 6], ['bone_splint', 4], ['meridian_salve', 4],
    ['bionic_night_eye', 2], ['bionic_exo_tendon', 2], ['bionic_em_shield', 1], ['bionic_dantian_cell', 1],
    ['bionic_stealth_dampener', 1], ['bionic_neural_overclock', 1],
    ['mod_silencer', 2], ['mod_ext_mag', 2], ['mod_accel_barrel', 2], ['mod_rune_scope', 2], ['mod_qi_tassel', 2],
    ['ammo', 120], ['battery', 12], ['power_cell', 8], ['scrap', 24],
    ['iron', 120], ['copper', 80], ['wood', 80], ['spirit_stone', 60], ['alloy_plate', 24], ['chip', 16],
  ];
  for (const [id, qty] of kitItems) {
    if (ITEMS[id] && (g.inv?.[id] || 0) < qty) g.addItem?.(id, qty);
  }

  // 装备灵能步枪并装配消音器 + 扩容弹匣 + 灵目瞄具
  if (EQUIPMENT.weapons?.spirit_rifle) {
    if (!Array.isArray(g.ownedEquip)) g.ownedEquip = [];
    if (!g.ownedEquip.includes('spirit_rifle')) g.ownedEquip.push('spirit_rifle');
    g.player.weapon = 'spirit_rifle';
  }
  ScavengeModMod.installWeaponMod?.(g, g.player.weapon, 'mod_silencer');
  ScavengeModMod.installWeaponMod?.(g, g.player.weapon, 'mod_ext_mag');
  ScavengeModMod.installWeaponMod?.(g, g.player.weapon, 'mod_rune_sight');
  ScavengeModMod.reloadWeapon?.(g, g.player.weapon);

  // 植入并启用丹田微型核电池 + 夜视灵瞳 + 外骨骼肌腱 + 电磁偏转盾
  AnatomyMod.installBionic?.(g, 'dantian_microcell', { free: true });
  AnatomyMod.installBionic?.(g, 'night_vision_eye', { free: true });
  AnatomyMod.installBionic?.(g, 'exo_tendon', { free: true });
  AnatomyMod.installBionic?.(g, 'em_deflector', { free: true });
  AnatomyMod.toggleBionic?.(g, 'night_vision_eye', true);
  AnatomyMod.toggleBionic?.(g, 'exo_tendon', true);
  AnatomyMod.toggleBionic?.(g, 'em_deflector', true);
  AnatomyMod.rechargeBionicEnergy?.(g, 2);

  // 在掌门身旁装配一辆 4×4 武装破城灵能战车并自动聚焦
  const veh = VehiclesMod.createVehicle?.(g, {
    preset: 'siege_tank',
    free: true,
    x: (g.player?.x || 1400) + 72,
    y: (g.player?.y || 1400) + 16,
  });
  if (veh && g.ui) g.ui.selectedVehicleId = veh.id;

  g.syncBackpack?.();
  g.audio?.play?.('bionic_toggle');
  g.toast?.('🚗 [DEV] 已植入 4 枚赛博义体、改装灵能步枪并在身旁装配【武装灵能战车】！靠近按 F 登车或按 I/P 检视！', 'good');
  closeDevConsole();
  syncGameUi(g);
}

function actV30RocketOrbital() {
  const g = ensureRunningGame();
  if (!g) return;
  g._devUnlocked = true;
  if (g.activeLayer !== 'surface') g.activeLayer = 'surface';
  g.tutorialDone = true;
  g.era = Math.max(g.era || 0, 3);
  g.unlockedSystems = Array.from(new Set([
    ...(g.unlockedSystems || []),
    ...ALL_UNLOCK_KEYS,
    ...(StrategyMod.V30_UNLOCK_KEYS || []),
    'god_mode',
  ]));
  for (const [id, qty] of [
    ['iron', 300], ['copper', 240], ['spirit_stone', 180], ['chip', 60],
    ['battery', 36], ['mech_core', 8], ['alloy_plate', 40], ['void_crystal', 12],
    ['shield_core', 4], ['credits', 5000],
  ]) {
    if (ITEMS[id] && (g.inv?.[id] || 0) < qty) g.addItem?.(id, qty);
  }

  // 确保建成一座 5×3 破穹运载发射井并装填模块点火升空
  const w = g.worlds?.surface;
  let starport = (g.megastructures?.structures || []).find(m => m && m.kind === 'rocket_starport' && m.commissioned && m.hp > 0);
  if (!starport && w) {
    const sx = w.spawnX || 44;
    const sy = w.spawnY || 44;
    const site = TerrainOpsMod.findSafeFootprintSite?.(w, sx + 7, sy + 6, 5, 3, {
      searchRadius: 18,
      clearResources: true,
    });
    if (site) {
      const res = MegastructuresMod.startMegastructure?.(g, 'rocket_starport', site.anchorTx, site.anchorTy, {
        free: true,
        instant: true,
        clearResources: true,
        bypassUnlock: true,
        silent: true,
      });
      if (res?.ok && res.mega) {
        starport = res.mega;
      }
    }
  }
  if (starport) {
    MegastructuresMod.loadRocketPayload?.(g, starport.id, 'hull_keel', 2, { free: true });
    MegastructuresMod.loadRocketPayload?.(g, starport.id, 'bow_orbital_lance', 1, { free: true });
    MegastructuresMod.launchRocket?.(g, starport.id, { free: true });
  }

  // 同步补发一套轨道模块库存并自动组装基础【巡天仙舰】，随后打开轨道船坞页签
  VehiclesMod.receiveRocketPayload?.(g, {
    hull_keel: 4, command_bridge: 1, fusion_reactor: 2, warp_drive: 1,
    shield_gen: 2, eco_farm_bay: 1, cultivation_chamber: 1, bow_orbital_lance: 1, drop_pod_bay: 1,
  });
  const st = VehiclesMod.ensureVehiclesState?.(g);
  if (st?.orbitalShip && Object.keys(st.orbitalShip.modules || {}).length < 4) {
    VehiclesMod.assembleStarterOrbitalShip?.(g, { free: true });
  }

  g.syncBackpack?.();
  g.audio?.play?.('rocket_launch');
  g.toast?.('🛸 [DEV] 破穹运载火箭已点火入轨，近地轨道【巡天母舰】逐格拼装船坞已全面开启！', 'good');
  closeDevConsole();
  syncGameUi(g);
  g.ui?.openModal?.('colony', 'orbital', { bypassLock: true });
}

function actV32RiftBlessings() {
  const g = ensureRunningGame();
  if (!g) return;
  g._devUnlocked = true;
  if (g.activeLayer !== 'surface') g.activeLayer = 'surface';
  g.player.hp = g.player.maxHp;
  g.player.qi = g.player.maxQi;
  g.player.downed = false;
  g.player.downedTimer = 0;

  // 授予高爽感武器与弹药 + 激活 12 连斩灵刃激荡狂热态
  if (EQUIPMENT.weapons?.rune_rifle) {
    if (!Array.isArray(g.ownedEquip)) g.ownedEquip = ['wood_sword', 'cloth_robe'];
    if (!g.ownedEquip.includes('rune_rifle')) g.ownedEquip.push('rune_rifle');
    if (Array.isArray(g.ownedWeapons) && !g.ownedWeapons.includes('rune_rifle')) g.ownedWeapons.push('rune_rifle');
    g.player.weapon = 'rune_rifle';
  }
  if ((g.inv?.ammo || 0) < 120) g.addItem?.('ammo', 120);
  g.comboStreak = {
    count: 12,
    timer: 5.5,
    maxTimer: 5.5,
    best: Math.max(12, Number(g.comboStreak?.best) || 0),
    tier: 2,
  };

  // 直入上古肉鸽秘境并立即弹出 3 选 1 纯图标肉鸽赐福卡！
  const res = ExpeditionsMod.startRiftExpedition?.(g, 1, { force: true });
  const exp = ExpeditionsMod.ensureExpeditionState?.(g);
  if (exp && (!Array.isArray(exp.pendingChoices) || exp.pendingChoices.length === 0)) {
    const allIds = Object.keys(ExpeditionsMod.RIFT_BLESSING_DEFS || {});
    if (allIds.length >= 3) {
      exp.pendingChoices = allIds.slice(0, 3);
    }
  }
  g.syncBackpack?.();
  g.audio?.play?.('rift_portal');
  g.toast?.('🌀 [DEV] 已开启【上古肉鸽秘境】+ 12 连斩狂热 + 3 选 1 赐福卡！', 'good');
  closeDevConsole();
  syncGameUi(g);
  return res;
}

function actV322RealmBreak() {
  const g = getGame();
  if (!g || !g.running || !g.player) return null;
  if (!g.tutorialDone && typeof g.skipTutorial === 'function') g.skipTutorial();
  if (g.activeLayer !== 'surface') g.activeLayer = 'surface';
  // 清理阻断对话框，确保演示流畅零卡顿
  g.activeEvent = null;
  g.npcDialogueOpen = false;
  g.ui?.closeModal?.();

  // 精准突破至 REALMS[5] 元婴化灵（与 #08 权威阈值 3筑基/4金丹/5元婴/6化神 100% 对齐）
  const targetRealm = 5;
  const rDef = REALMS?.[targetRealm] || { name: '元婴化灵', maxHp: 500, maxQi: 1200, reqCult: 1750 };
  g.player.realm = targetRealm;
  delete g.player.realmIdx;
  g.player.maxHp = Math.max(Number(g.player.maxHp) || 110, rDef.maxHp || 500);
  g.player.maxQi = Math.max(Number(g.player.maxQi) || 100, rDef.maxQi || 1200);
  g.player.hp = g.player.maxHp;
  g.player.qi = g.player.maxQi;
  g.player.cult = Math.max(Number(g.player.cult) || 0, rDef.reqCult || 1750);
  g.player.downed = false;
  g.player.downedTimer = 0;

  if (typeof RealmPowersMod.resetState === 'function') {
    RealmPowersMod.resetState(g);
  } else {
    const rpState = RealmPowersMod.ensureRealmPowerState?.(g);
    if (rpState && rpState.cooldowns) rpState.cooldowns = {};
  }

  // 授予高阶灵剑以便配合连斩重击与 [R] 神通体验劈山/裂地/断江
  if (EQUIPMENT.weapons?.flying_sword) {
    if (!Array.isArray(g.ownedEquip)) g.ownedEquip = ['wood_sword', 'cloth_robe'];
    if (!g.ownedEquip.includes('flying_sword')) g.ownedEquip.push('flying_sword');
    if (Array.isArray(g.ownedWeapons) && !g.ownedWeapons.includes('flying_sword')) g.ownedWeapons.push('flying_sword');
    if (typeof g.selectAndEquipWeapon === 'function') g.selectAndEquipWeapon('flying_sword');
    else g.player.weapon = 'flying_sword';
  }

  // 在主角周边可达空地刷出 1 支混合智能战术敌群（包抄尸傀 + 风筝枪手 + 破障重甲）
  const world = g.worlds?.surface;
  if (!g.enemies || typeof g.enemies !== 'object') g.enemies = { surface: [], cavern: [], siege: [] };
  if (!Array.isArray(g.enemies.surface)) g.enemies.surface = [];
  const p = g.player;
  const squadSpecs = [
    { typeId: 'zombie', dx: 150, dy: -48, arch: 'flanker' },
    { typeId: 'zombie', dx: 165, dy: 52, arch: 'flanker' },
    { typeId: 'raider', dx: 215, dy: -20, arch: 'skirmisher' },
    { typeId: 'cave_golem', dx: 225, dy: 38, arch: 'charger' },
  ];
  let spawned = 0;
  for (const sp of squadSpecs) {
    let sx = p.x + sp.dx;
    let sy = p.y + sp.dy;
    if (world && typeof WorldMod.findReachableSpawn === 'function') {
      const spot = WorldMod.findReachableSpawn(world, {
        origin: { tx: Math.floor(p.x / TILE_SIZE), ty: Math.floor(p.y / TILE_SIZE) },
        target: { tx: Math.floor(sx / TILE_SIZE), ty: Math.floor(sy / TILE_SIZE) },
        minTiles: 3,
        maxTiles: 9,
        maxSearchNodes: 512,
        clearanceRadius: 0,
        avoidRock: true,
        isHostile: true,
      });
      if (spot && Number.isFinite(spot.tx) && Number.isFinite(spot.ty)) {
        sx = spot.tx * TILE_SIZE + 16;
        sy = spot.ty * TILE_SIZE + 16;
      }
    }
    const en = EntitiesMod.createEnemy?.(sp.typeId, sx, sy, 1.0);
    if (en) {
      en.aggro = true;
      EnemyAIMod.assignEnemyArchetype?.(en);
      if (!en.aiArchetype) en.aiArchetype = sp.arch;
      g.enemies.surface.push(en);
      spawned++;
    }
  }

  g.syncBackpack?.();
  g.audio?.play?.('breakthrough') || g.audio?.play?.('gong');
  g.effects?.push?.({ type: 'shockwave', x: p.x, y: p.y, radius: 180, life: 0.65, maxLife: 0.65, color: '#e2b458' });
  g.toast?.(`[DEV] 已突破【${rDef.name}】！按 [R] 朝山/水/地施放劈山·断江·裂地，已刷出 ${spawned} 名智能战术敌群`, 'good');
  closeDevConsole();
  syncGameUi(g);
  return { ok: true, realm: g.player.realm, spawned };
}

function openAuthModal() {
  injectStyles();
  if (authModalEl) {
    authModalEl.querySelector('input')?.focus();
    return;
  }

  const wrap = document.createElement('div');
  wrap.className = 'ls-dev-backdrop';
  wrap.innerHTML = `
    <div class="ls-dev-auth-card" id="lsDevAuthCard">
      <div class="ls-dev-head">
        <div class="ls-dev-title">🔐 灵枢天机调试密钥 <span class="ls-dev-seal">DEV</span></div>
        <button class="ls-dev-close" id="lsDevAuthClose" title="关闭">✕</button>
      </div>
      <div style="font-size:12px;color:#b8a68a;margin-bottom:10px;line-height:1.5;">
        请输入开发者权限口令以解锁全权限调试控制台：
      </div>
      <input id="lsDevPassInput" class="ls-dev-input" type="password" inputmode="numeric" maxlength="16" placeholder="请输入密钥..." autocomplete="off" />
      <div id="lsDevAuthErr" class="ls-dev-err"></div>
      <div class="ls-dev-grid">
        <button class="ls-dev-btn gold" id="lsDevAuthSubmit">🔓 验证解锁</button>
        <button class="ls-dev-btn" id="lsDevAuthCancel">取消</button>
      </div>
    </div>
  `;

  const closeAuth = () => {
    wrap.remove();
    authModalEl = null;
  };

  const trySubmit = () => {
    const inp = wrap.querySelector('#lsDevPassInput');
    const err = wrap.querySelector('#lsDevAuthErr');
    const card = wrap.querySelector('#lsDevAuthCard');
    const val = (inp.value || '').trim();
    if (val === DEV_PASS) {
      setUnlocked(true);
      const g = getGame();
      if (g) g._devUnlocked = true;
      closeAuth();
      g?.audio?.play('gong');
      openPanel();
    } else {
      err.textContent = '密钥校验失败，请重新输入！';
      card.classList.remove('shake');
      void card.offsetWidth;
      card.classList.add('shake');
      inp.value = '';
      inp.focus();
    }
  };

  wrap.querySelector('#lsDevAuthClose').addEventListener('click', closeAuth);
  wrap.querySelector('#lsDevAuthCancel').addEventListener('click', closeAuth);
  wrap.querySelector('#lsDevAuthSubmit').addEventListener('click', trySubmit);
  wrap.querySelector('#lsDevPassInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); trySubmit(); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeAuth(); }
  });
  wrap.addEventListener('click', (e) => {
    if (e.target === wrap) closeAuth();
  });

  document.body.appendChild(wrap);
  authModalEl = wrap;
  setTimeout(() => wrap.querySelector('#lsDevPassInput')?.focus(), 20);
}

function openPanel() {
  injectStyles();
  if (panelEl) {
    updatePanelStatus();
    return;
  }

  const el = document.createElement('div');
  el.className = 'ls-dev-panel';
  el.id = 'lingshuDevPanel';
  el.innerHTML = `
    <div class="ls-dev-panel-bar" id="lsDevDragHandle">
      <div class="ls-dev-title">🛠️ 开发者全权限调试台 <span class="ls-dev-seal">全权</span></div>
      <button class="ls-dev-close" id="lsDevCloseBtn" title="关闭 [F9]">✕</button>
    </div>
    <div class="ls-dev-panel-body">
      <div class="ls-dev-status" id="lsDevStatus">加载中...</div>

      <div>
        <div class="ls-dev-group-title">核心一键解锁与物资</div>
        <div class="ls-dev-grid">
          <button class="ls-dev-btn gold full" id="lsDevBtnUnlock">🔓 解锁全部系统 + 全部科技 + 全装备 + 自由模式</button>
          <button class="ls-dev-btn jade full" id="lsDevBtnRes">💰 注入全物资（+9999币 / +5000科研 / +10道果 / 全道具+200）</button>
          <button class="ls-dev-btn full" id="lsDevBtnPalace">🏛️ 速建【太初宗门大殿】并登座开启统筹规划</button>
        </div>
      </div>

      <div>
        <div class="ls-dev-group-title">第六境·极乐动作 · 境界破地形 · 肉鸽秘境 (v3.2 联调)</div>
        <div class="ls-dev-grid">
          <button class="ls-dev-btn jade full" id="lsDevBtnV322RealmBreak">⚡ 突破元婴期体验【劈山·裂地·断江】+ 智能战群</button>
          <button class="ls-dev-btn gold full" id="lsDevBtnV32RiftBlessings">⚡ 直入【上古肉鸽秘境】+ 3选1赐福 + 连斩狂热</button>
        </div>
      </div>

      <div>
        <div class="ls-dev-group-title">第五境·巨构移山 · 战车义体 · 巡天母舰 (v3.0 联调)</div>
        <div class="ls-dev-grid">
          <button class="ls-dev-btn danger full" id="lsDevBtnV30MegaDescent">🚀 筑全套巨构+触发【星海母舰临凡·移山填海】</button>
          <button class="ls-dev-btn jade full" id="lsDevBtnV30VehicleBionics">🚗 装配武装灵能战车+赛博义体/改装体验</button>
          <button class="ls-dev-btn gold full" id="lsDevBtnV30RocketOrbital">🛸 发射运载火箭+开启轨道【巡天母舰】船坞</button>
        </div>
      </div>

      <div>
        <div class="ls-dev-group-title">第四境·山河有忆 (v2.9 联调)</div>
        <div class="ls-dev-grid">
          <button class="ls-dev-btn danger full" id="lsDevBtnV29SouthPass">🏔️ 触发【南关一夜】与山灵苏醒</button>
          <button class="ls-dev-btn jade full" id="lsDevBtnV29SanctuaryTraditions">📜 筑洞府共鸣工坊并解锁宗门传统</button>
        </div>
      </div>

      <div>
        <div class="ls-dev-group-title">护山大阵・九州风云・同门杰作</div>
        <div class="ls-dev-grid">
          <button class="ls-dev-btn jade full" id="lsDevBtnBuildFormation">☯️ 一键筑起八方八卦护山大阵</button>
          <button class="ls-dev-btn gold full" id="lsDevBtnWorldDiplomacyKinship">⚔️ 推演九州列国宣战与同门杰作</button>
        </div>
      </div>

      <div>
        <div class="ls-dev-group-title">终章叙事・归源试炼・开场序章</div>
        <div class="ls-dev-grid">
          <button class="ls-dev-btn gold full" id="lsDevBtnBondClimax">💃 触发苏清秋城头剑舞终章</button>
          <button class="ls-dev-btn danger full" id="lsDevBtnApexTrial">🌌 直启三阶万界归源终极试炼</button>
          <button class="ls-dev-btn jade full" id="lsDevBtnReplayIntro">🎬 重播 12 秒电影感开场序章</button>
        </div>
      </div>

      <div>
        <div class="ls-dev-group-title">秘境肉鸽・天工超频・活宗门</div>
        <div class="ls-dev-grid">
          <button class="ls-dev-btn gold full" id="lsDevBtnSecretRealm">🌀 直入程序化肉鸽秘境</button>
          <button class="ls-dev-btn danger full" id="lsDevBtnOverclockBlood">⚡ 激活天工超频 & 触发三波血月</button>
          <button class="ls-dev-btn jade full" id="lsDevBtnCaravan">🐪 召来实体行商车队</button>
        </div>
      </div>

      <div>
        <div class="ls-dev-group-title">佳节庆典・神兵淬炼・Boss 演武</div>
        <div class="ls-dev-grid">
          <button class="ls-dev-btn gold full" id="lsDevBtnFestival">🏮 开启本季仙侠佳节</button>
          <button class="ls-dev-btn jade full" id="lsDevBtnReforgePrimordial">🔥 淬炼当前神兵为洪荒词条</button>
          <button class="ls-dev-btn danger full" id="lsDevBtnDragonBoss">🐉 传送直面地宫古龙王</button>
        </div>
      </div>

      <div>
        <div class="ls-dev-group-title">修仙境界与诸天升维</div>
        <div class="ls-dev-grid">
          <button class="ls-dev-btn" id="lsDevBtnRealm">⚡ 突破下一境界</button>
          <button class="ls-dev-btn gold" id="lsDevBtnMax">🌟 赛博飞升 + 全大道功法</button>
          <button class="ls-dev-btn jade full" id="lsDevBtnAscend">🌌 一键破界升维</button>
          <button class="ls-dev-btn gold full" id="lsDevBtnRelics">✦ 触发【诸天宇宙遗物 · 三选一】</button>
          <button class="ls-dev-btn gold full" id="lsDevBtnScrolls">📜 注入全部修仙卷轴 + 工业重炮 + 瞬移奇观</button>
          <button class="ls-dev-btn danger full" id="lsDevBtnDragonV2">🐉 瞬移地宫玄晶古龙王 / 注入v2新神器</button>
        </div>
      </div>

      <div>
        <div class="ls-dev-group-title">战团武装与事件演武</div>
        <div class="ls-dev-grid">
          <button class="ls-dev-btn gold full" id="lsDevBtnArmy">⚔️ 召唤满编军团（8战兵冲车机甲）+ 机甲麒麟</button>
          <button class="ls-dev-btn jade full" id="lsDevBtnSpaceWar">🚀 直启星系太空舰队战（360°仙舟舰队深空决战）</button>
          <button class="ls-dev-btn danger full" id="lsDevBtnSmite">💥 天威清场（秒杀全部地面敌军或太空轨道泰坦）</button>
        </div>
        <div class="ls-dev-grid cols-3" style="margin-top:6px;">
          <button class="ls-dev-btn danger" id="lsDevBtnBoss">👹 召唤Boss</button>
          <button class="ls-dev-btn danger" id="lsDevBtnBlood">🩸 血月尸潮</button>
          <button class="ls-dev-btn" id="lsDevBtnEvent">🎲 天道奇遇</button>
        </div>
      </div>

      <div>
        <div class="ls-dev-group-title">昼夜与生存护体</div>
        <div class="ls-dev-grid cols-3">
          <button class="ls-dev-btn" id="lsDevBtnDay">☀️ 清晨 08:00</button>
          <button class="ls-dev-btn" id="lsDevBtnNight">🌙 深夜 22:00</button>
          <button class="ls-dev-btn" id="lsDevBtnGod">🛡️ 无敌模式开关</button>
        </div>
      </div>

      <div class="ls-dev-foot">
        <span>快捷键：F9 或 Ctrl+Shift+D 开关</span>
        <button class="ls-dev-close" id="lsDevRelockBtn" title="清除本次会话授权">🔒 锁定</button>
      </div>
    </div>
  `;

  el.querySelector('#lsDevCloseBtn').addEventListener('click', closeDevConsole);
  el.querySelector('#lsDevBtnUnlock').addEventListener('click', actUnlockAll);
  el.querySelector('#lsDevBtnRes').addEventListener('click', actInjectResources);
  el.querySelector('#lsDevBtnPalace').addEventListener('click', actBuildPalaceAndPlan);
  el.querySelector('#lsDevBtnV322RealmBreak').addEventListener('click', actV322RealmBreak);
  el.querySelector('#lsDevBtnV32RiftBlessings').addEventListener('click', actV32RiftBlessings);
  el.querySelector('#lsDevBtnV30MegaDescent').addEventListener('click', actV30MegaDescent);
  el.querySelector('#lsDevBtnV30VehicleBionics').addEventListener('click', actV30VehicleBionics);
  el.querySelector('#lsDevBtnV30RocketOrbital').addEventListener('click', actV30RocketOrbital);
  el.querySelector('#lsDevBtnV29SouthPass').addEventListener('click', actTriggerSouthPassAndGuardian);
  el.querySelector('#lsDevBtnV29SanctuaryTraditions').addEventListener('click', actBuildCaveSanctuaryAndTraditions);
  el.querySelector('#lsDevBtnBuildFormation').addEventListener('click', actBuildEightTrigramFormation);
  el.querySelector('#lsDevBtnWorldDiplomacyKinship').addEventListener('click', actSimulateDiplomacyAndMasterwork);
  el.querySelector('#lsDevBtnBondClimax').addEventListener('click', actTriggerBondClimax);
  el.querySelector('#lsDevBtnApexTrial').addEventListener('click', actLaunchApexTrial);
  el.querySelector('#lsDevBtnReplayIntro').addEventListener('click', actReplayOpeningPrologue);
  el.querySelector('#lsDevBtnSecretRealm').addEventListener('click', actEnterSecretRealm);
  el.querySelector('#lsDevBtnOverclockBlood').addEventListener('click', actOverclockAndBloodMoon);
  el.querySelector('#lsDevBtnCaravan').addEventListener('click', actSpawnVisitingCaravan);
  el.querySelector('#lsDevBtnFestival').addEventListener('click', actTriggerFestival);
  el.querySelector('#lsDevBtnReforgePrimordial').addEventListener('click', actReforgePrimordial);
  el.querySelector('#lsDevBtnDragonBoss').addEventListener('click', actTeleportCrystalDragonDirect);
  el.querySelector('#lsDevBtnRealm').addEventListener('click', actNextRealm);
  el.querySelector('#lsDevBtnMax').addEventListener('click', actMaxAscension);
  el.querySelector('#lsDevBtnAscend').addEventListener('click', actAscendCosmos);
  el.querySelector('#lsDevBtnRelics').addEventListener('click', actRollCosmicRelics);
  el.querySelector('#lsDevBtnScrolls').addEventListener('click', actGiveScrollsCannonsAndTeleport);
  el.querySelector('#lsDevBtnDragonV2').addEventListener('click', actTeleportCrystalDragonAndV2);
  el.querySelector('#lsDevBtnArmy').addEventListener('click', actSpawnArmyAndQilin);
  el.querySelector('#lsDevBtnSpaceWar').addEventListener('click', actLaunchSpaceBattle);
  el.querySelector('#lsDevBtnSmite').addEventListener('click', actSmiteAllEnemies);
  el.querySelector('#lsDevBtnBoss').addEventListener('click', actSpawnBoss);
  el.querySelector('#lsDevBtnBlood').addEventListener('click', actTriggerBloodMoon);
  el.querySelector('#lsDevBtnEvent').addEventListener('click', actTriggerEvent);
  el.querySelector('#lsDevBtnDay').addEventListener('click', () => actSetTime(8.0));
  el.querySelector('#lsDevBtnNight').addEventListener('click', () => actSetTime(22.0));
  el.querySelector('#lsDevBtnGod').addEventListener('click', actToggleGodMode);
  el.querySelector('#lsDevRelockBtn').addEventListener('click', () => {
    setUnlocked(false);
    closeDevConsole();
  });

  makeDraggable(el, el.querySelector('#lsDevDragHandle'));
  document.body.appendChild(el);
  panelEl = el;
  updatePanelStatus();
}

export function openDevConsole() {
  if (panelEl) {
    updatePanelStatus();
    return;
  }
  if (isUnlocked()) openPanel();
  else openAuthModal();
}

export function closeDevConsole() {
  if (authModalEl) {
    authModalEl.remove();
    authModalEl = null;
  }
  if (panelEl) {
    panelEl.remove();
    panelEl = null;
  }
}

export function toggleDevConsole() {
  if (panelEl || authModalEl) closeDevConsole();
  else openDevConsole();
}

// 全局热键监听（F9 / Ctrl+Shift+D）+ 暴露便捷全局入口
if (typeof window !== 'undefined') {
  window.openDevConsole = openDevConsole;
  window.closeDevConsole = closeDevConsole;
  window.toggleDevConsole = toggleDevConsole;

  window.addEventListener('keydown', (e) => {
    if (e.code === 'F9' || (e.ctrlKey && e.shiftKey && e.code === 'KeyD')) {
      e.preventDefault();
      e.stopPropagation();
      toggleDevConsole();
      return;
    }
    if (e.code === 'Escape' && (authModalEl || panelEl)) {
      e.preventDefault();
      e.stopPropagation();
      closeDevConsole();
    }
  }, true);
}
