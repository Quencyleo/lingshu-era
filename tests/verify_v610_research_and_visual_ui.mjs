// v6.1.0 实景研究台驱动科研 + 统一天工星盘 UI & 尊享角色纸娃娃 验证套件
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { TILE_SIZE, BUILDINGS, TECHS } from '../js/config.js';
import * as World from '../js/world.js';
import * as ResearchSystem from '../js/researchSystem.js';
import { pickHighestPriorityJob } from '../js/colonyZones.js';
import { resolveOffworldAct } from '../js/raidDirector.js';
import * as SaveMigrator from '../js/saveMigrator.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

let passed = 0;
let failed = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`  [PASS] ${name}`);
    passed++;
  } catch (err) {
    console.error(`  [FAIL] ${name}:`, err?.stack || err);
    failed++;
  }
}

function makeMockGame(seed = 6101) {
  const surface = World.createSurfaceWorld(seed, { humbleStart: false });
  const ctr = World.getSafeZoneCenter(surface);
  const g = {
    era: 0,
    day: 3,
    elapsed: 10,
    activeLayer: 'surface',
    sectName: '太初天工宗',
    unlockedTechs: [],
    activePolicies: [],
    inv: { wood: 100, stone: 100, iron: 60, copper: 40, chip: 12, spirit_stone: 30, science: 999, credits: 500 },
    power: { ratio: 1.0, gen: 120, use: 30 },
    worlds: { surface },
    player: {
      name: '林玄机',
      x: (ctr.tx + 0.5) * TILE_SIZE,
      y: (ctr.ty + 0.5) * TILE_SIZE,
      hp: 200, maxHp: 200, qi: 150, maxQi: 150, realm: 1, daoSkills: [],
    },
    audio: { play() {} },
    toast() {},
    addLog() {},
    addItem(k, v) { this.inv[k] = (this.inv[k] || 0) + v; },
    spawnParticles() {},
    ui: { updateHud() {}, renderModal() {} },
  };
  ResearchSystem.ensureResearchState(g);
  return { g, ctr, surface };
}

function placeBench(surface, tx, ty, id) {
  const t = World.getTile(surface, tx, ty, true);
  t.rock = null;
  t.resource = null;
  t.ground = 'stone_floor';
  t.building = { id, hp: 200, maxHp: 200, blueprint: false, hostile: false };
  World.syncBuildingIndexForTile?.(surface, t);
  return t;
}

console.log('=== v6.1.0 Bench-Driven Research & Visual UI Overhaul Suite ===');

test('1. All 3 progressive Research Benches exist in BUILDINGS & RESEARCH_BENCH_DEFS', () => {
  assert.ok(BUILDINGS.research_bench && BUILDINGS.research_bench.isResearchBench && BUILDINGS.research_bench.researchTier === 1);
  assert.ok(BUILDINGS.academy && BUILDINGS.academy.isResearchBench && BUILDINGS.academy.researchTier === 2);
  assert.ok(BUILDINGS.hi_tech_research_bench && BUILDINGS.hi_tech_research_bench.isResearchBench && BUILDINGS.hi_tech_research_bench.researchTier === 3);
  assert.equal(ResearchSystem.getRequiredBenchForTech('agriculture').id, 'research_bench');
  assert.equal(ResearchSystem.getRequiredBenchForTech('steam_runes').id, 'academy');
  assert.equal(ResearchSystem.getRequiredBenchForTech('star_ascension').id, 'hi_tech_research_bench');
});

test('2. Selecting a tech NEVER instant-unlocks with science points; requires bench progress', () => {
  const { g } = makeMockGame(6101);
  assert.equal(g.inv.science, 999);
  const res = ResearchSystem.selectResearchProject(g, 'agriculture', { silent: true });
  assert.equal(res.ok, true);
  assert.equal(g.research.activeTechId, 'agriculture');
  assert.equal(g.unlockedTechs.includes('agriculture'), false, 'Must NOT instant unlock on click');
  assert.equal(g.inv.science, 999, 'Must NOT silently consume science points');
});

test('3. Bench tier & power gating strictly enforced across Era 0-5 techs', () => {
  const { g, ctr, surface } = makeMockGame(6102);
  placeBench(surface, ctr.tx + 2, ctr.ty, 'research_bench');
  g.unlockedTechs.push('metallurgy');

  // Tier-1 research_bench cannot research Era-2 steam_runes
  const chk1 = ResearchSystem.canBenchResearchTech('research_bench', 'steam_runes', g);
  assert.equal(chk1.ok, false);
  assert.equal(chk1.reason, 'bench_tier_low');

  // Tier-2 academy CAN research Era-2 steam_runes
  const chk2 = ResearchSystem.canBenchResearchTech('academy', 'steam_runes', g);
  assert.equal(chk2.ok, true);

  // Tier-3 hi_tech_research_bench requires power for Era-5 star_ascension
  g.power.ratio = 0.0;
  const chkNoPow = ResearchSystem.canBenchResearchTech('hi_tech_research_bench', 'star_ascension', g);
  assert.equal(chkNoPow.ok, false);
  assert.equal(chkNoPow.reason, 'no_power');

  g.power.ratio = 1.0;
  const chkPow = ResearchSystem.canBenchResearchTech('hi_tech_research_bench', 'star_ascension', g);
  assert.equal(chkPow.ok, true);
});

test('4. Player self-research at Research Bench & Colonist contribution unlock tech & clear active state', () => {
  const { g, ctr, surface } = makeMockGame(6103);
  const bx = ctr.tx + 1, by = ctr.ty;
  placeBench(surface, bx, by, 'research_bench');
  ResearchSystem.selectResearchProject(g, 'agriculture', { silent: true });

  // Player sits at bench and studies
  const startRes = ResearchSystem.startPlayerResearchAtBench(g, bx, by);
  assert.equal(startRes.ok, true);
  assert.ok(g.player.researchingBench);

  // Step 4 seconds of player self-research -> partial progress
  for (let i = 0; i < 40; i++) {
    g.elapsed += 0.1;
    ResearchSystem.updateResearchSystem(g, 0.1);
  }
  const midInfo = ResearchSystem.getResearchProgressInfo(g, 'agriculture');
  assert.ok(midInfo.cur > 20 && midInfo.pct > 20 && !midInfo.done, `Expected partial progress, got ${midInfo.cur}/${midInfo.total}`);
  assert.ok(g.research.activeResearchers.some(r => r.role === 'player'));

  // Colonist also contributes work at the bench until breakthrough!
  for (let i = 0; i < 40; i++) {
    if (g.unlockedTechs.includes('agriculture')) break;
    ResearchSystem.contributeResearchWork(g, 'research_bench', 5, { name: '苏清秋', role: 'disciple', tx: bx, ty: by, rate: 5 });
  }
  assert.equal(g.unlockedTechs.includes('agriculture'), true, 'Tech must unlock at 100% progress');
  assert.equal(g.research.activeTechId, null);
  assert.equal(g.player.researchingBench, null);
});

test('5. SaveMigrator round-trip preserves active research project & partial work progress', () => {
  const { g, ctr, surface } = makeMockGame(6104);
  placeBench(surface, ctr.tx + 1, ctr.ty, 'research_bench');
  ResearchSystem.selectResearchProject(g, 'metallurgy', { silent: true });
  ResearchSystem.contributeResearchWork(g, 'research_bench', 42.5, { name: '苏清秋', role: 'disciple', tx: ctr.tx + 1, ty: ctr.ty });

  const ext = SaveMigrator.serializeExtensions(g);
  assert.equal(ext.research.data.activeTechId, 'metallurgy');
  assert.equal(ext.research.data.progress.metallurgy, 42.5);

  const { g: g2 } = makeMockGame(6105);
  SaveMigrator.hydrateExtensions(g2, ext);
  assert.equal(g2.research.activeTechId, 'metallurgy');
  assert.equal(g2.research.progress.metallurgy, 42.5);
});

test('Research rank remains independent of craft, and offline precision benches yield to available desks', () => {
  const {g,ctr,surface} = makeMockGame();
  const d = { hp:100, workPriorities:{ farm:2, craft:4 }, colonyWorkPriorities:{research:1} };
  const farm = { jobKey:'farm',kind:'farm' }, desk = { jobKey:'craft',kind:'research' };
  assert.equal(pickHighestPriorityJob(g,d,[farm,desk]),desk);
  d.colonyWorkPriorities.research=0;
  d.workPriorities.craft=1;
  assert.equal(pickHighestPriorityJob(g,d,[farm,desk]),farm);
  g.power.industryRatio=.08;
  g.power.otherRatio=0;
  placeBench(surface,ctr.tx+1,ctr.ty,'academy');
  placeBench(surface,ctr.tx+2,ctr.ty,'hi_tech_research_bench');
  const b=ResearchSystem.findBuiltResearchBenches(g);
  assert.equal(b[0].id,'academy');
  assert.equal(b[0].speedMult,.78);
  assert.equal(b[1].available,false);
  assert.equal(ResearchSystem.canBenchResearchTech('hi_tech_research_bench','star_ascension',g).reason,'no_power');
  assert.equal(ResearchSystem.getHighestBuiltBenchTier(g),3);
  g.power.industryRatio=1;
  g.power.otherRatio=1;
  assert.equal(ResearchSystem.researchBenchStatus(g,'academy').speedMult,1.55);
  assert.equal(ResearchSystem.findBuiltResearchBenches(g)[0].speedMult,2.25);
});

test('Defeating an orbital scout or vanguard preserves prerequisites and awards partial research only', () => {
  const {g} = makeMockGame();
  g.enemies={surface:[]};
  g.multiplayer={connected:true,isHost:false};
  assert.equal(resolveOffworldAct(g,'act2_orbital_scout').reason,'host_only');
  g.multiplayer=null;
  for(const [act,id] of [['act2_orbital_scout','cyber_xianxia'],['act3_starsea_vanguard','star_ascension']]) {
    assert.equal(resolveOffworldAct(g,act).ok,true);
    assert.equal(g.unlockedTechs.includes(id),false);
    assert.equal(ResearchSystem.getResearchProgressInfo(g,id).pct,25);
    assert.equal(ResearchSystem.selectResearchProject(g,id).reason,'prereq_missing');
    assert.equal(resolveOffworldAct(g,act).alreadyCompleted,true);
    assert.equal(ResearchSystem.recoverResearchNotes(g,id),0);
  }
});

test('6. Purity gate: Zero emojis & zero external commercial names in new v6.1.0 modules', () => {
  const files = ['js/researchSystem.js', 'js/visualUiOverhaul.js', 'js/visualUiCodex.js'];
  const forbidden = ['环世界', 'RimWorld', '星露谷', 'Stardew', '泰拉瑞亚', 'Terraria', '传奇世界', '热血传奇', '魔兽世界', '暗黑破坏神'];
  const emojiRe = /\p{Extended_Pictographic}/u;
  for (const rel of files) {
    const src = fs.readFileSync(path.join(rootDir, rel), 'utf8');
    for (const w of forbidden) {
      assert.ok(!src.includes(w), `Forbidden name "${w}" found in ${rel}`);
    }
    assert.ok(!emojiRe.test(src), `Emoji found in ${rel}`);
  }
});

console.log(`\nSUMMARY: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
