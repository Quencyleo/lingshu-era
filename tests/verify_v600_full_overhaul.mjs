// 《灵枢纪元》v6.0.0 全里程碑（M2 ~ M6）深度匠心重铸自动化总验收套件
// 覆盖：
//   · M2: 模块化人物千人千面系统（亿级五官发型体型排列组合 + 换容貌刷新） & 2× 高清建筑/工厂/林木/作物贴图库
//   · M3: 34 把跨四纪元真实差异化武器库（12 类弹道物理、防暴重盾护甲、索敌导弹、黑洞引力、链式雷暴） & 22+ 战术敌怪 AI（钻地潜袭、正面铁盾减伤 70%、折跃狂暴）
//   · M4: 图形化星轨连线科技树、任督周天经脉丹田星宫、完整公示爆率 % 的《万妖录》怪物与 Boss 图鉴模块
//   · M5: 5 大非换皮势力攻城要塞建筑拓扑 + 攻克后零强制瞬移（洞开城门、保留 3 口秘藏金箱、收编朝贡分舵/拆毁掠夺/自主班师） + 荒野人造古迹群 + 活态功能奇观
//   · M6: 地表 3×3 可见星舰干船坞/天梯基座/行星戴森阵 + 三途径造舰购舰 + 四大非换皮深空实景航区（碎星采矿带击碎陨石、残骸打捞光束、旋转贸易星港、护航主力舰队）

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EQUIPMENT, BUILDINGS, ENEMY_TYPES, ITEMS, TILE_SIZE } from '../js/config.js';
import * as CharAppearance from '../js/characterAppearance.js';
import * as Arsenal from '../js/arsenalCatalog.js';
import * as World from '../js/world.js';
import * as Entities from '../js/entities.js';
import * as SiegeOrders from '../js/siegeOrders.js';
import * as Starport from '../js/starportIndustry.js';
import * as VisualCodex from '../js/visualUiCodex.js';
import * as Factory from '../js/factory.js';

function makeBattleGame() {
  const surface = World.createSurfaceWorld(202688, { mapStrategy: 'bamboo_valley' });
  const cx = surface.spawnX * TILE_SIZE + 16;
  const cy = surface.spawnY * TILE_SIZE + 16;
  return {
    running: true,
    activeLayer: 'surface',
    elapsed: 12,
    simElapsed: 12,
    era: 3,
    day: 3,
    worlds: { surface, cavern: null, siege: null },
    getCurrentWorld() { return this.worlds[this.activeLayer]; },
    getCurrentEnemies() { return this.enemies[this.activeLayer] || []; },
    inv: {
      credits: 5000, science: 500, wood: 300, stone: 300,
      iron: 300, copper: 300, coal: 100, ammo: 200,
      chip: 80, battery: 60, spirit_stone: 200, mech_core: 12,
    },
    ITEMS,
    unlockedTechs: ['agriculture', 'metallurgy', 'steam_runes', 'electric_qi', 'cyber_xianxia', 'star_ascension'],
    activePolicies: [],
    beasts: [],
    disciples: [],
    enemies: { surface: [], cavern: [], siege: [] },
    projectiles: [],
    effects: [],
    lootDrops: [],
    starterCrates: [],
    stats: { kills: 0, siegeWins: 0 },
    power: { gen: 100, use: 10, ratio: 1 },
    player: {
      x: cx, y: cy, hp: 260, maxHp: 260, qi: 400, maxQi: 400,
      hunger: 90, sanity: 100, cult: 100, realm: 3, daoPoints: 2,
      weapon: 'wood_sword', armor: 'cloth_robe', facing: 0,
    },
    addItem(id, qty) { this.inv[id] = (this.inv[id] || 0) + qty; },
    hasTech(id) { return this.unlockedTechs.includes(id); },
    hasPolicy(id) { return this.activePolicies.includes(id); },
    isUnlocked() { return true; },
    audio: { play() {} },
    toast() {},
    addLog() {},
    spawnParticles() {},
    spawnFloat() {},
    addScreenShake() {},
    triggerPlayerAction() {},
    syncBackpack() {},
    ui: { updateHud() {} },
  };
}

// 1. M2 模块化千人千面角色外观引擎校验
{
  const combos = CharAppearance.BODY_TYPES.length
    * CharAppearance.FACE_SHAPES.length
    * CharAppearance.SKIN_TONES.length
    * CharAppearance.HAIR_STYLES.length
    * CharAppearance.HAIR_COLORS.length
    * CharAppearance.EYEBROW_STYLES.length
    * CharAppearance.EYE_STYLES.length
    * CharAppearance.EYE_COLORS.length
    * CharAppearance.FACIAL_FEATURES.length
    * CharAppearance.OUTFIT_STYLES.length;
  assert.ok(combos > 10_000_000_000, `Character modular combinations must exceed 10 billion, got ${combos}`);
  const seen = new Set();
  for (let i = 0; i < 40; i++) {
    const npc = { id: `npc_${i}`, name: `门人${i}`, role: i % 3 === 0 ? 'soldier' : 'worker' };
    const ap = CharAppearance.ensureEntityAppearance(npc);
    const sig = `${ap.bodyIdx}|${ap.faceIdx}|${ap.skinIdx}|${ap.hairIdx}|${ap.hairColIdx}|${ap.browIdx}|${ap.eyeIdx}|${ap.featIdx}|${ap.outfitIdx}`;
    seen.add(sig);
  }
  assert.ok(seen.size >= 36, `40 procedural NPCs should produce >=36 distinct appearance signatures, got ${seen.size}`);

  const hero = { id: 'p1', name: '掌门' };
  const before = JSON.stringify(CharAppearance.ensureEntityAppearance(hero));
  const after = JSON.stringify(CharAppearance.rerollEntityAppearance(hero));
  assert.notEqual(before, after, 'rerollEntityAppearance must refresh character facial/hair/body appearance');
  console.log(`[PASS] 1. M2 Modular character appearance (${combos.toLocaleString()} combinations, ${seen.size}/40 unique NPCs, reroll works)`);
}

// 2. M3 跨四纪元 34 把差异化武器物理 & 5 类新增战术敌怪 AI 校验
{
  const weaponIds = Object.keys(EQUIPMENT.weapons);
  assert.ok(weaponIds.length >= 34, `Expected >= 34 total weapons across 4 eras, got ${weaponIds.length}`);
  for (const reqW of [
    'bamboo_spear', 'iron_halberd', 'twin_daggers', 'mountain_hammer', 'meteor_whip', 'horn_longbow', 'chukonu_crossbow', 'sword_box_nine',
    'fire_lance', 'matchlock_musket', 'hand_mortar', 'hand_crank_gatling',
    'tactical_smg', 'pump_shotgun', 'anti_materiel_sniper', 'combat_flamethrower', 'rpg_launcher', 'rotary_minigun', 'riot_shield_baton',
    'plasma_carbine', 'cryo_emitter', 'tesla_arc_cannon', 'swarm_missile_pod', 'singularity_cannon', 'void_dimension_blade',
  ]) {
    assert.ok(EQUIPMENT.weapons[reqW], `Missing multi-era weapon: ${reqW}`);
  }

  const g = makeBattleGame();
  // 镇暴重盾电锤被动提供 +22 护甲
  const baseDef = Entities.getPlayerStats(g).def;
  g.player.weapon = 'riot_shield_baton';
  const shieldDef = Entities.getPlayerStats(g).def;
  assert.equal(shieldDef - baseDef, 22, 'riot_shield_baton must grant +22 DEF');

  // 雷鸣泵动霰弹枪单次开火发射 7 颗鹿弹扇面（叠加境界左键进化剑气后，枪械自身弹丸必精确为 7 颗！）
  g.player.weapon = 'pump_shotgun';
  g.player.atkCd = 0;
  Entities.playerAttack(g, g.player.x + 120, g.player.y);
  const shotgunPellets = g.projectiles.filter(p => p.weaponId === 'pump_shotgun');
  assert.equal(shotgunPellets.length, 7, `pump_shotgun must fire 7 buckshot pellets, got ${shotgunPellets.length}`);

  // 天蜂微缩制导导弹巢发射 6 枚自动索敌导弹，且飞行中朝目标偏转！
  g.projectiles = [];
  g.player.weapon = 'swarm_missile_pod';
  g.player.atkCd = 0;
  const targetEn = Entities.createEnemy('raider', g.player.x + 140, g.player.y + 120, 1);
  g.enemies.surface.push(targetEn);
  Entities.playerAttack(g, g.player.x + 140, g.player.y); // 水平向右发射，敌人在右下方
  const swarmMissiles = g.projectiles.filter(p => p.weaponId === 'swarm_missile_pod');
  assert.equal(swarmMissiles.length, 6, 'swarm_missile_pod must fire 6 homing micro-missiles');
  const m0 = swarmMissiles[2];
  const initVy = m0.vy;
  Arsenal.updateArsenalProjectilePhysics(g, m0, g.enemies.surface, 0.12);
  assert.ok(m0.vy > initVy, 'Homing missile must steer toward off-axis enemy');

  // 特斯拉链式雷暴炮在多目标间跳跃传导闪电
  const e2 = Entities.createEnemy('zombie', targetEn.x + 60, targetEn.y, 1);
  const e3 = Entities.createEnemy('zombie', targetEn.x + 120, targetEn.y, 1);
  g.enemies.surface.push(e2, e3);
  g.player.weapon = 'tesla_arc_cannon';
  g.player.atkCd = 0;
  Entities.playerAttack(g, targetEn.x, targetEn.y);
  assert.ok(targetEn.hp < targetEn.maxHp && e2.hp < e2.maxHp && e3.hp < e3.maxHp, 'Tesla arc cannon must chain lightning across all 3 adjacent enemies');

  // 新增战术敌怪：玄甲重戟卫正面铁盾减免 70% 轻弹伤害，侧后方受全额伤害
  const halberdier = Entities.createEnemy('iron_halberdier', g.player.x + 80, g.player.y, 1);
  halberdier.facing = Math.PI; // 面向左侧玩家
  halberdier.shieldUp = true;
  const hpStart = halberdier.hp;
  Entities.damageEnemy(g, halberdier, 50, '#fff', g.player.x, g.player.y, { fromPlayer: true });
  const frontLoss = hpStart - halberdier.hp;
  const hpMid = halberdier.hp;
  Entities.damageEnemy(g, halberdier, 50, '#fff', halberdier.x + 60, halberdier.y, { fromPlayer: true }); // 从背后攻击
  const backLoss = hpMid - halberdier.hp;
  assert.ok(frontLoss <= 20 && backLoss >= 45, `iron_halberdier frontal shield must reduce damage by ~70% (front=${frontLoss}, back=${backLoss})`);

  // 新增战术敌怪：掘地赤砂蝎中距离钻入地下潜行无敌
  const scorp = Entities.createEnemy('burrow_scorpion', g.player.x + 150, g.player.y, 1);
  scorp._burrowCd = 0;
  Arsenal.updateTacticalEnemySpecials(g, scorp, g.player, 150, 0.1);
  assert.equal(scorp._burrowed, true, 'burrow_scorpion must burrow underground at mid-range');
  const scorpHp = scorp.hp;
  Entities.damageEnemy(g, scorp, 80, '#fff', g.player.x, g.player.y, { fromPlayer: true });
  assert.equal(scorp.hp, scorpHp, 'Burrowed scorpion must evade surface hits until emerging');
  console.log('[PASS] 2. M3 34 multi-era weapons, shotgun/homing/tesla physics & tactical enemy shield-wall/burrow AI');
}

// 3. M4 图形化 UI 模块导出与图鉴全覆盖校验
{
  assert.equal(typeof VisualCodex.renderGraphicalTechConstellation, 'function');
  assert.equal(typeof VisualCodex.renderGraphicalMeridianCultivation, 'function');
  assert.equal(typeof VisualCodex.renderIllustratedBestiaryCodex, 'function');
  assert.ok(Object.keys(ENEMY_TYPES).length >= 25, `Bestiary/Enemy catalog must have >= 25 creatures & Bosses, got ${Object.keys(ENEMY_TYPES).length}`);
  console.log('[PASS] 3. M4 Graphical Constellation Tech Tree, Meridian Chart & 25+ Bestiary/Boss Drop Codex ready');
}

// 4. M5 5 大非换皮攻城要塞拓扑 + 获胜零强制瞬移 + 自由搜刮/朝贡分舵 + 荒野人造古迹 + 奇观地脉发电
{
  const archetypes = new Set();
  for (const [id, fac] of [['xuantian', 'sword'], ['qingyun', 'merchant'], ['chiyan', 'corp'], ['baigu', 'undead'], ['mojia', 'mojia']]) {
    const sw = World.createSiegeWorld({ id, name: id, faction: fac, garrison: 16 });
    archetypes.add(sw.strongholdArchetype);
    // 开战前封闭城防不得提前判定破口
    const br = SiegeOrders.hasPassableFortressBreach(sw);
    assert.equal(br.breached, false, `Stronghold ${sw.strongholdArchetype} must be unbreached while gates intact`);
    // 每座要塞城内必有可搜刮的秘藏金箱
    let chests = 0;
    for (const row of sw.tiles) for (const t of row) if (t.building?.id === 'tomb_chest') chests++;
    assert.ok(chests >= 2, `Stronghold ${sw.strongholdArchetype} must contain inner lootable tomb_chest vaults`);
  }
  assert.equal(archetypes.size, 5, `Must generate 5 distinct ground stronghold archetypes, got ${[...archetypes].join(',')}`);

  // 荒野地图必含人造古迹建筑（如古拱桥驿亭/烽火戍堡的金箱与石墙）
  const surf = World.createSurfaceWorld(202699);
  const bridgeTile = World.getTile(surf, surf.spawnX - 26, surf.spawnY + 16, false);
  assert.ok(bridgeTile && bridgeTile.isBridge, 'Wild man-made stone arch bridge post must be stamped on surface world');

  // 奇观地火导灵阵激活后真实向宗门电网注入 +45kW 无线电力
  const g = makeBattleGame();
  Factory.updateFactory(g, 0.2);
  const genBefore = g.power.gen;
  g.wonderBuffs = { volcanoPower: true };
  Factory.updateFactory(g, 0.2);
  assert.ok(g.power.gen >= genBefore + 44, `Volcano wonder geothermal link must add +45kW grid power (${genBefore} -> ${g.power.gen})`);
  console.log('[PASS] 4. M5 5 distinct stronghold topologies, inner vaults, wild man-made ruins & +45kW active wonder power');
}

// 5. M6 地表 3×3 星舰干船坞 + 三途径造舰购舰 + 四大非换皮深空实景航区（小行星击碎采矿/残骸打捞/贸易星港）
{
  assert.ok(BUILDINGS.surface_shipyard && BUILDINGS.surface_shipyard.sizeW === 3, '3x3 surface_shipyard must exist in BUILDINGS');
  assert.ok(BUILDINGS.orbital_elevator_base && BUILDINGS.planetary_dyson_relay, 'orbital_elevator_base & planetary_dyson_relay must exist');

  const g = makeBattleGame();
  // 未建地表干船坞前，地表坞造必须诚实拦截提示
  assert.equal(Starport.manufactureShipOnSurface(g, 'swift_corvette').ok, false);

  // 在地表放置 3×3 星舰建造干船坞 -> 途径一：地表工业造舰成功！
  const tDock = World.getTile(g.worlds.surface, g.worlds.surface.spawnX + 8, g.worlds.surface.spawnY + 8, true);
  tDock.building = { id: 'surface_shipyard', hp: 960, maxHp: 960, blueprint: false };
  World.syncBuildingIndexForTile(g.worlds.surface, tDock);
  const r1 = Starport.manufactureShipOnSurface(g, 'mining_barge');
  assert.equal(r1.ok, true, 'Path 1: Surface drydock manufacturing must succeed');

  // 途径二：扩建近地轨道星港 -> 轨道零重力组装成功！
  const up = Starport.upgradeOrbitalStarport(g);
  assert.equal(up.ok, true);
  const r2 = Starport.assembleShipInOrbitalStarport(g, 'torpedo_frigate');
  assert.equal(r2.ok, true, 'Path 2: Orbital starport ship assembly must succeed');

  // 途径三：花灵石币直接向商港购买星舰成功！
  const r3 = Starport.purchaseShipWithCredits(g, 'sword_cruiser', '青云船厂');
  assert.equal(r3.ok, true, 'Path 3: Direct credits purchase of starship must succeed');

  const fleetSum = Starport.getFleetSummary(g);
  assert.equal(fleetSum.totalShips, 3, 'All 3 acquired starships must be active in fleet');
  assert.equal(fleetSum.miningMult, 2.0, 'Owned mining_barge must double space asteroid ore yield');

  // 四大非换皮深空实景航区初始化与交互物理验证
  const mockSbAsteroid = { flagship: { x: 800, y: 700, hp: 1000, maxHp: 1000, shield: 800, maxShield: 800 }, allies: [], enemies: [], boss: { hp: 5000, spires: [1] } };
  Starport.initSpaceZoneArena(g, mockSbAsteroid, { spaceZoneId: 'asteroid_belt' });
  assert.equal(mockSbAsteroid.boss.hiddenByZone, true, 'Asteroid belt must NOT spawn reskinned Titan boss');
  assert.ok(mockSbAsteroid.asteroids.length >= 24, 'Asteroid belt must spawn destructible mineral asteroids');
  assert.equal(mockSbAsteroid.allies.filter(a => a.isPlayerBuiltShip).length, 3, 'Player-built/bought 3 warships must deploy as named wingmen');

  // 开炮击碎小行星产出翻倍矿石并由牵引光束吸入仓库
  const ast0 = mockSbAsteroid.asteroids[0];
  const hit = Starport.checkSpaceZoneProjectileHit(g, mockSbAsteroid, { x: ast0.x, y: ast0.y, r: 8, dmg: 999 });
  assert.equal(hit, true, 'Projectile must hit and shatter mineral asteroid');
  assert.ok(mockSbAsteroid.orePickups.length >= 1, 'Shattered asteroid must drop physical ore pickup');
  mockSbAsteroid.orePickups[0].x = mockSbAsteroid.flagship.x + 10;
  mockSbAsteroid.orePickups[0].y = mockSbAsteroid.flagship.y;
  const oreId = mockSbAsteroid.orePickups[0].itemId;
  const oreBefore = g.inv[oreId] || 0;
  Starport.updateSpaceZoneObjects(g, mockSbAsteroid, 0.1);
  assert.equal(g.inv[oreId] || 0, oreBefore, 'The tractor beam fills the hold until the flagship returns');
  assert.equal(mockSbAsteroid.cargoUsed, ast0.qty * 2);
  Starport.unloadSpaceCargo(g, mockSbAsteroid, 60, () => assert.fail('Plenty of storage'));
  assert.equal(g.inv[oreId], oreBefore + ast0.qty * 2, 'Returned ore reaches storage');
  Starport.unloadSpaceCargo(g, mockSbAsteroid, 60);
  assert.equal(g.inv[oreId], oreBefore + ast0.qty * 2, 'Cannot unload the same hold twice');

  // 古战舰残骸打捞坟场：靠近残骸自动发射打捞光束并拖回失落护卫舰
  const mockSbWreck = { flagship: { x: 800, y: 700, hp: 1000, maxHp: 1000, shield: 800, maxShield: 800 }, allies: [], enemies: [], boss: { hp: 5000, spires: [] } };
  Starport.initSpaceZoneArena(g, mockSbWreck, { spaceZoneId: 'derelict_graveyard' });
  const shipWreck = mockSbWreck.derelicts.find(w => w.grantsShip);
  mockSbWreck.flagship.x = shipWreck.x + 20;
  mockSbWreck.flagship.y = shipWreck.y;
  Starport.updateSpaceZoneObjects(g, mockSbWreck, 2.0);
  assert.equal(shipWreck.salvaged, true, 'Derelict wreck must be salvaged via proximity beam');
  assert.equal(Starport.getFleetSummary(g).totalShips, 4, 'Salvaging ancient corvette wreck must add 4th ship to fleet');
  console.log('[PASS] 5. M6 3x3 Surface Drydock, 3-path ship acquisition & 4 non-reskinned space zones verified');
}

// 6. Lore & Emoji Purity across all 6 new v6.0.0 modules
{
  const extRe = /矮人要塞|dwarf fortress|星露谷|环世界|泰拉瑞亚|我的世界|饥荒|异星工厂|rimworld|stardew|terraria|minecraft|don't starve|factorio/gi;
  const emojiRe = /\p{Extended_Pictographic}/u;
  for (const rel of [
    '../js/coreOverhaul.js',
    '../js/characterAppearance.js',
    '../js/hdSprites.js',
    '../js/arsenalCatalog.js',
    '../js/visualUiCodex.js',
    '../js/starportIndustry.js',
  ]) {
    const raw = readFileSync(new URL(rel, import.meta.url), 'utf8');
    // 剔除单行注释仅检查运行时字符串与代码体
    const codeOnly = raw.replace(/\/\/.*$/gm, '');
    assert.equal(extRe.test(codeOnly), false, `External game reference found in ${rel}`);
    assert.equal(emojiRe.test(codeOnly), false, `System emoji found in ${rel}`);
  }
  console.log('[PASS] 6. All 6 new v6.0.0 modules pass strict lore & zero-emoji purity check');
}

console.log('\n=== ALL v6.0.0 FULL OVERHAUL (M2-M6) AUTOMATED TESTS PASSED ===');
