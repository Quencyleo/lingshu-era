// 实景研究台驱动科研系统 (Bench-Driven Research System)
// 科技不再直接花费科研点一键买断：必须建造对应阶位研究台，由掌门按 [F] 亲自研习或门人入驻研习积累进度至 100% 后突破解锁！

import { TILE_SIZE, TECHS, ERAS, BUILDINGS } from './config.js';
import { getTile } from './world.js';
import { isCompletedSectBuilding } from './coreOverhaul.js';
import * as CoreRegistry from './coreRegistry.js';
import * as SaveMigrator from './saveMigrator.js';

export const RESEARCH_BENCH_DEFS = Object.freeze({
  research_bench: Object.freeze({
    id: 'research_bench',
    name: '太初研习台',
    tier: 1,
    maxEra: 1,
    speedMult: 1.0,
    needsPower: false,
    desc: '一阶木石研习台（免通电），支持研习第一至二纪（太初蛮荒 / 宗门农耕）基础科技。',
  }),
  academy: Object.freeze({
    id: 'academy',
    name: '天工悟道书院',
    tier: 2,
    maxEra: 3,
    speedMult: 1.55,
    needsPower: false,
    unpoweredMult: 0.78,
    desc: '二阶进阶书院研究台，支持研习第一至四纪（含天工蒸汽 / 灵能电气）科技，通电后速率 +55%。',
  }),
  hi_tech_research_bench: Object.freeze({
    id: 'hi_tech_research_bench',
    name: '星枢精密研究台',
    tier: 3,
    maxEra: 5,
    speedMult: 2.25,
    needsPower: true,
    unpoweredMult: 0.25,
    desc: '三阶灵电精密研究台，通电后支持研习全部六纪（含赛博修仙 / 星海量子大道）终极科技，速率 2.25 倍！',
  }),
});

export const RESEARCH_BENCH_IDS = Object.freeze(Object.keys(RESEARCH_BENCH_DEFS));

export function isResearchBenchId(id) {
  return Boolean(id && Object.prototype.hasOwnProperty.call(RESEARCH_BENCH_DEFS, id));
}

export function getTechWorkTotal(tech) {
  const cost = Number(tech?.cost) || 25;
  return Math.max(45, Math.round(cost * 3.6));
}

// Recovered notes can cover the first quarter of a project. They never bypass
// prerequisites, the required bench, power supply, or completion at the bench.
export function recoverResearchNotes(game, techId) {
  const tech = TECHS.find(t => t.id === techId);
  if (!tech || game?.unlockedTechs?.includes(techId) || !CoreRegistry.hasSimulationAuthority(game)) return 0;
  const st = ensureResearchState(game);
  const prev = Number(st.progress[techId]) || 0;
  const next = Math.floor(getTechWorkTotal(tech) / 4);
  if (next <= prev) return 0;
  st.progress[techId] = next;
  return next - prev;
}

// The academy is on the general circuit, the advanced bench on the industrial one.
// A manual desk never needs a grid. Offline academies keep their manual work rate.
export function researchBenchStatus(game, id) {
  const def = RESEARCH_BENCH_DEFS[id];
  if (!def) return { powered:false, available:false, speedMult:0 };
  if (def.tier === 1) return { powered:true, available:true, speedMult:1 };
  const grid = game?.power;
  const allocated = def.tier === 2 ? grid?.otherRatio : grid?.industryRatio;
  const ratio = Number.isFinite(allocated) ? allocated : Number(grid?.ratio ?? 0);
  const powered = ratio >= .25 && (!Number.isFinite(grid?.gen) || grid.gen > 0);
  const available = powered || !def.needsPower;
  return { powered, available, speedMult: powered ? def.speedMult : available ? def.unpoweredMult : 0 };
}

export function getRequiredBenchForTech(techOrId) {
  const tech = typeof techOrId === 'string' ? TECHS.find(t => t.id === techOrId) : techOrId;
  const era = Math.max(0, Math.floor(Number(tech?.era) || 0));
  if (era <= 1) return RESEARCH_BENCH_DEFS.research_bench;
  if (era <= 3) return RESEARCH_BENCH_DEFS.academy;
  return RESEARCH_BENCH_DEFS.hi_tech_research_bench;
}

export function ensureResearchState(game) {
  if (!game) return null;
  if (!game.research || typeof game.research !== 'object') {
    game.research = {
      activeTechId: null,
      progress: {},
      activeResearchers: [],
    };
  }
  if (!game.research.progress || typeof game.research.progress !== 'object') {
    game.research.progress = {};
  }
  if (!Array.isArray(game.research.activeResearchers)) {
    game.research.activeResearchers = [];
  }
  // 若当前主攻课题已解锁，自动清空
  if (game.research.activeTechId && Array.isArray(game.unlockedTechs) && game.unlockedTechs.includes(game.research.activeTechId)) {
    game.research.activeTechId = null;
  }
  return game.research;
}

export function findBuiltResearchBenches(game, minTier = 1) {
  const world = game?.worlds?.surface;
  const out = [];
  if (!world) return out;
  const scanTile = (t) => {
    const b = t?.building;
    if (!isCompletedSectBuilding(b)) return;
    const def = RESEARCH_BENCH_DEFS[b.id];
    if (!def || def.tier < minTier) return;
    const { powered, available, speedMult } = researchBenchStatus(game, b.id);
    out.push({
      tx: t.x,
      ty: t.y,
      id: b.id,
      name: def.name,
      tier: def.tier,
      maxEra: def.maxEra,
      speedMult, available,
      powered,
      tile: t,
    });
  };

  if (world.buildingIndex && typeof world.buildingIndex.values === 'function') {
    for (const t of world.buildingIndex.values()) scanTile(t);
  } else if (world._buildingCoords && typeof world._buildingCoords.values === 'function') {
    for (const key of world._buildingCoords.values()) {
      const [xs, ys] = String(key).split(',');
      const t = getTile(world, Number(xs), Number(ys), false);
      if (t) scanTile(t);
    }
  } else if (Array.isArray(world.tiles)) {
    for (const row of world.tiles) {
      if (!Array.isArray(row)) continue;
      for (const t of row) scanTile(t);
    }
  }
  out.sort((a, b) => Number(b.available) - Number(a.available) || b.speedMult - a.speedMult || b.tier - a.tier);
  return out;
}

// 玩家与同伴在同一范围内操作。优先可用台，再比较距离，不用远处高速台替换脚边的木台。
export const RESEARCH_REACH = 68;
export function nearestResearchBench(game, techId) {
  const p = game?.player;
  if (!p) return null;
  const minTier = getRequiredBenchForTech(techId).tier;
  let best = null;
  for (const b of findBuiltResearchBenches(game, minTier)) {
    const dx = (b.tx + .5) * TILE_SIZE - p.x, dy = (b.ty + .5) * TILE_SIZE - p.y;
    const distance = Math.hypot(dx, dy);
    if (!Number.isFinite(distance)) continue;
    if (best && (best.available && !b.available || best.available === b.available && best.distance <= distance)) continue;
    const bearing = ['东','东南','南','西南','西','西北','北','东北'][(8+Math.round(Math.atan2(dy,dx)*4/Math.PI))%8];
    best = { ...b, distance, near:distance<=RESEARCH_REACH, bearing, tiles:Math.ceil(distance/TILE_SIZE) };
  }
  return best;
}

export function getHighestBuiltBenchTier(game) {
  const benches = findBuiltResearchBenches(game, 1);
  return benches.reduce((tier, b) => Math.max(tier, b.tier), 0);
}

export function canBenchResearchTech(benchId, techOrId, game) {
  const bench = RESEARCH_BENCH_DEFS[benchId];
  const tech = typeof techOrId === 'string' ? TECHS.find(t => t.id === techOrId) : techOrId;
  if (!bench || !tech) return { ok: false, reason: 'invalid' };
  const reqBench = getRequiredBenchForTech(tech);
  if (bench.tier < reqBench.tier) {
    return { ok: false, reason: 'bench_tier_low', requiredBench: reqBench };
  }
  if (!researchBenchStatus(game, benchId).available) {
    return { ok: false, reason: 'no_power', requiredBench: reqBench };
  }
  return { ok: true, bench, requiredBench: reqBench };
}

export function getResearchProgressInfo(game, techId) {
  const tech = TECHS.find(t => t.id === techId);
  if (!tech) return null;
  const st = ensureResearchState(game);
  const done = Boolean(game?.unlockedTechs?.includes(techId));
  const total = getTechWorkTotal(tech);
  const cur = done ? total : Math.min(total, Math.max(0, Number(st?.progress?.[techId]) || 0));
  const pct = done ? 100 : Math.min(99, Math.floor((cur / Math.max(1, total)) * 100));
  const reqBench = getRequiredBenchForTech(tech);
  const matchingBenches = findBuiltResearchBenches(game, reqBench.tier);
  const hasBench = matchingBenches.length > 0;
  const hasPoweredBench = matchingBenches.some(b => b.powered);
  const hasManualBench = matchingBenches.some(b => b.available && !b.powered);
  const reqsMet = (tech.reqs || []).every(r => game?.unlockedTechs?.includes(r));
  const active = !done && st?.activeTechId === techId;
  return {
    tech,
    done,
    active,
    cur,
    total,
    pct,
    reqsMet,
    reqBench,
    hasBench,
    hasPoweredBench, hasManualBench,
    benchCount: matchingBenches.length,
  };
}

export function selectResearchProject(game, techId, opts = null) {
  const tech = TECHS.find(t => t.id === techId);
  if (!tech) return { ok: false, reason: 'unknown_tech' };
  const st = ensureResearchState(game);
  if (game.unlockedTechs?.includes(techId)) {
    return { ok: false, reason: 'already_unlocked' };
  }
  const reqsMet = (tech.reqs || []).every(r => game.unlockedTechs?.includes(r));
  if (!reqsMet) {
    if (!opts?.silent) game.toast?.('请先完成前置星轨课题的研习！', 'warn');
    return { ok: false, reason: 'prereq_missing' };
  }

  // 联机客机通过 Tier-0 CoreRegistry 权威总线转发至房主
  if (!opts?.fromAuthority) {
    return CoreRegistry.dispatchNetCommand(game, 'research:select', { techId });
  }

  if (!CoreRegistry.hasSimulationAuthority(game)) return { ok: false, reason: 'host_only' };
  st.activeTechId = techId;
  if (!Number.isFinite(st.progress[techId])) st.progress[techId] = 0;

  const total = getTechWorkTotal(tech);
  if (st.progress[techId] >= total) {
    completeResearchedTech(game, techId);
    return { ok: true, completed: true, techId };
  }

  const reqBench = getRequiredBenchForTech(tech);
  const benches = findBuiltResearchBenches(game, reqBench.tier);
  if (!opts?.silent) {
    game.audio?.play?.('click');
    if (benches.length === 0) {
      game.toast?.(`已设【${tech.name}】为主攻课题！请先建造【${reqBench.name}】，由掌门按 [F] 或门人入驻研习。`, 'warn');
    } else {
      game.toast?.(`主攻课题已切换为【${tech.name}】：门人将自动前往【${benches[0].name}】研习，掌门亦可靠近按 [F] 亲自研习！`, 'good');
    }
  }
  game.ui?.updateHud?.();
  return { ok: true, techId, hasBench: benches.length > 0, reqBench };
}

export function completeResearchedTech(game, techId) {
  if (!CoreRegistry.hasSimulationAuthority(game)) return false;
  const tech = TECHS.find(t => t.id === techId);
  if (!tech || !game) return false;
  if (!Array.isArray(game.unlockedTechs)) game.unlockedTechs = [];
  if (game.unlockedTechs.includes(techId)) return false;

  const st = ensureResearchState(game);
  game.unlockedTechs.push(techId);
  st.progress[techId] = getTechWorkTotal(tech);
  if (st.activeTechId === techId) st.activeTechId = null;
  st.remoteBenches?.clear();
  st.activeResearchers = [];
  if (game.player?.researchingBench) game.player.researchingBench = null;

  game.audio?.play?.('gong');
  game.toast?.(`研习突破！【${tech.name}】已彻底悟透掌握！`, 'good');
  game.addLog?.(`科研突破：宗门经研究台潜心研习，掌握了【${tech.name}】！${tech.desc}`, 'gold');

  // 检查是否晋升新纪元并颁发纪元里程碑奖励
  const count = game.unlockedTechs.length;
  let newEra = game.era || 0;
  for (const e of ERAS) {
    if (count >= e.reqTechs) newEra = e.id;
  }
  if (newEra > (game.era || 0)) {
    game.era = newEra;
    const eraDef = ERAS[newEra];
    if (eraDef?.eraReward && Object.keys(eraDef.eraReward).length > 0) {
      for (const [k, v] of Object.entries(eraDef.eraReward)) {
        game.addItem?.(k, v);
      }
    } else {
      game.addItem?.('credits', 120 * newEra);
    }
    game.addLog?.(`纪元跨越：${game.sectName || '本宗'} 正式迈入【${eraDef.name}】！${eraDef.bonus || ''}`, 'gold');
    game.toast?.(`文明晋升！宗门迈入【${eraDef.name}】！`, 'gold');
  }

  game.ui?.updateHud?.();
  if (game.ui?.currentModal === 'tech') game.ui.renderModal?.();
  return true;
}

export function pickNextEligibleTechForBench(game, benchId) {
  const bench = RESEARCH_BENCH_DEFS[benchId];
  if (!bench || !game) return null;
  for (const t of TECHS) {
    if (game.unlockedTechs?.includes(t.id)) continue;
    const reqsMet = (t.reqs || []).every(r => game.unlockedTechs?.includes(r));
    if (!reqsMet) continue;
    if ((t.era || 0) <= bench.maxEra) return t;
  }
  return null;
}

export function startPlayerResearchAtBench(game, tx, ty) {
  if (!game?.player || game.activeLayer !== 'surface') return { ok: false, reason: 'invalid_layer' };
  const world = game.worlds?.surface;
  const tile = getTile(world, tx, ty, false);
  const b = tile?.building;
  if (!isCompletedSectBuilding(b) || !isResearchBenchId(b.id)) {
    return { ok: false, reason: 'not_bench' };
  }
  const p=game.player;
  if (p.downed || p.hp <= 0 || !(Math.hypot(p.x-(tx+.5)*TILE_SIZE,p.y-(ty+.5)*TILE_SIZE) <= RESEARCH_REACH)) {
    game.toast?.('请先走到研习台两格内，按 F 研习。', 'warn');
    return {ok:false, reason:'out_of_reach'};
  }
  const st = ensureResearchState(game);

  // 若已在同一座研究台研习，再按 [F] 即退出研习状态
  if (game.player.researchingBench && game.player.researchingBench.tx === tx && game.player.researchingBench.ty === ty) {
    stopPlayerResearch(game, true);
    return { ok: true, stopped: true };
  }

  // 若尚未选定课题，自动选定此研究台可研习的第一项星轨课题
  if (!CoreRegistry.hasSimulationAuthority(game)) {
    const rb = { tx, ty, benchId: b.id, particleAccum: 0, lease: 0 };
    game.player.researchingBench = rb;
    const req = requestBench(game, rb);
    if (!req.ok) game.player.researchingBench = null;
    return req;
  }
  if (!st.activeTechId) {
    const autoTech = pickNextEligibleTechForBench(game, b.id);
    if (!autoTech) {
      game.toast?.('当前研究台阶位下的可研课题已全部悟透，请在【演化树 K】查看更高纪元星轨！', 'warn');
      game.ui?.openModal?.('tech', 'tree');
      return { ok: false, reason: 'no_eligible_tech' };
    }
    selectResearchProject(game, autoTech.id, { silent: true });
  }

  const check = canBenchResearchTech(b.id, st.activeTechId, game);
  if (!check.ok) {
    const tech = TECHS.find(t => t.id === st.activeTechId);
    if (check.reason === 'bench_tier_low') {
      game.toast?.(`当前课题【${tech?.name || ''}】需要更高级的【${check.requiredBench.name}】方可研习！`, 'warn');
    } else if (check.reason === 'no_power') {
      game.toast?.(`【${RESEARCH_BENCH_DEFS[b.id].name}】尚未接入灵能电网，请先连接发电设施！`, 'warn');
    }
    return check;
  }

  game.player.researchingBench = {
    tx,
    ty,
    benchId: b.id,
    startedAt: game.elapsed || 0,
    particleAccum: 0,
  };
  const tech = TECHS.find(t => t.id === st.activeTechId);
  game.audio?.play?.('click');
  game.toast?.(`掌门端坐【${RESEARCH_BENCH_DEFS[b.id].name}】开始亲自研习【${tech?.name || ''}】（移动或再按 F 结束）`, 'good');
  game.ui?.updateHud?.();
  return { ok: true, techId: st.activeTechId, benchId: b.id };
}

export function stopPlayerResearch(game, notify = false) {
  if (!game?.player?.researchingBench) return false;
  game.player.researchingBench = null;
  if (game.multiplayer?.connected && !game.multiplayer.isHost) {
    CoreRegistry.dispatchNetCommand(game, 'research:bench', { stop: true });
  }
  if (notify) game.toast?.('已起身结束潜心研习。', 'info');
  return true;
}

export function contributeResearchWork(game, benchId, workAmount, actor = null) {
  if (!CoreRegistry.hasSimulationAuthority(game)) return { ok: false, reason: 'host_only' };
  if (!game || !(workAmount > 0)) return { ok: false, reason: 'zero_work' };
  const st = ensureResearchState(game);
  const techId = st.activeTechId;
  if (!techId) return { ok: false, reason: 'no_active_tech' };
  if (game.unlockedTechs?.includes(techId)) {
    st.activeTechId = null;
    return { ok: false, reason: 'already_unlocked' };
  }
  const check = canBenchResearchTech(benchId, techId, game);
  if (!check.ok) return check;

  const tech = TECHS.find(t => t.id === techId);
  if (!tech) return { ok: false, reason: 'unknown_tech' };

  const prev = Number(st.progress[techId]) || 0;
  const total = getTechWorkTotal(tech);
  const next = Math.min(total, prev + workAmount);
  st.progress[techId] = next;

  // 记录正在研习的活跃人员用于画布进度环与 UI 状态条（2 秒自然过期）
  if (actor && actor.name) {
    const now = Number(game.elapsed) || 0;
    const existing = st.activeResearchers.find(r => r.name === actor.name);
    if (existing) {
      existing.tx = actor.tx;
      existing.ty = actor.ty;
      existing.benchId = benchId;
      existing.rate = actor.rate || workAmount;
      existing.until = now + 2.2;
    } else {
      st.activeResearchers.push({
        name: actor.name,
        role: actor.role || 'disciple',
        tx: actor.tx,
        ty: actor.ty,
        benchId,
        rate: actor.rate || workAmount,
        until: now + 2.2,
      });
    }
  }

  if (next >= total) {
    completeResearchedTech(game, techId);
    return { ok: true, completed: true, progress: total, total };
  }
  return { ok: true, completed: false, progress: next, total };
}

export function updateResearchSystem(game, dt) {
  if (!game || !(dt > 0)) return;
  const st = ensureResearchState(game);
  const now = Number(game.elapsed) || 0;

  // 清理过期研习人员状态
  if (st.activeResearchers.length > 0) {
    st.activeResearchers = st.activeResearchers.filter(r => (r.until || 0) >= now);
  }

  // 掌门亲自潜心研习驱动
  const authoritative = CoreRegistry.hasSimulationAuthority(game);
  if (authoritative && st.remoteBenches?.size) {
    for (const [id, seat] of st.remoteBenches) {
      seat.ttl -= dt;
      const actor = remoteResearcher(game, id, seat.tx, seat.ty);
      if (!actor || seat.ttl <= 0 || !st.activeTechId || seat.techId !== st.activeTechId) {
        st.remoteBenches.delete(id);
        continue;
      }
      const rate = playerRate(game, actor.benchId, actor.peer);
      const result = contributeResearchWork(game, actor.benchId, rate * dt, {
        name: actor.peer.nickname || id, role: 'player', tx: seat.tx, ty: seat.ty, rate,
      });
      if (!result.ok) st.remoteBenches.delete(id);
    }
  }
  const rb = game.player?.researchingBench;
  if (!rb) return;
  if (game.activeLayer !== 'surface' || !game.player || game.player.hp <= 0 || game.player.downed) {
    stopPlayerResearch(game, false);
    return;
  }
  const world = game.worlds?.surface;
  const tile = getTile(world, rb.tx, rb.ty, false);
  const b = tile?.building;
  if (!isCompletedSectBuilding(b) || !isResearchBenchId(b.id) || (rb.benchId && b.id !== rb.benchId)) {
    stopPlayerResearch(game, false);
    game.toast?.('研习台损毁或已移走，当前进度保留。可在演化树补建。','warn');
    return;
  }
  if (authoritative && !researchBenchStatus(game,b.id).available) {
    stopPlayerResearch(game, false);
    game.toast?.('精密研究台断电，研习暂停。恢复工业供电后按 F 继续。','warn');
    return;
  }
  const bx = (rb.tx + 0.5) * TILE_SIZE;
  const by = (rb.ty + 0.5) * TILE_SIZE;
  if (!(Math.hypot(game.player.x - bx, game.player.y - by) <= RESEARCH_REACH)) {
    stopPlayerResearch(game, false);
    return;
  }
  if (!authoritative) {
    if (!rb.pending && !st.activeTechId && rb.lease <= 0) return void stopPlayerResearch(game);
    rb.lease -= dt;
    if (!rb.pending && rb.lease <= 0 && !requestBench(game, rb).ok) stopPlayerResearch(game);
    return;
  }
  if (!st.activeTechId) {
    stopPlayerResearch(game, false);
    return;
  }

  const ratePerSec = playerRate(game, b.id, game.player);
  const res = contributeResearchWork(game, b.id, ratePerSec * dt, {
    name: game.player.name || '掌门',
    role: 'player',
    tx: rb.tx,
    ty: rb.ty,
    rate: ratePerSec,
  });

  if (!res.ok) {
    stopPlayerResearch(game, false);
    return;
  }

  rb.particleAccum = (rb.particleAccum || 0) + dt;
  if (rb.particleAccum >= 0.55) {
    rb.particleAccum = 0;
    game.spawnParticles?.(bx, by - 10, '#38f9d7', 2);
  }
}

// 注册到 SaveMigrator（存入 save.ext.research，零破坏 Schema v5！）与 CoreRegistry 联机命令总线
SaveMigrator.registerModuleState('research', {
  serialize(game) {
    const st = ensureResearchState(game);
    const cleanProgress = {};
    for (const [k, v] of Object.entries(st?.progress || {})) {
      if (Number.isFinite(Number(v)) && Number(v) > 0) {
        cleanProgress[k] = Math.round(Number(v) * 10) / 10;
      }
    }
    return {
      activeTechId: st?.activeTechId || null,
      progress: cleanProgress,
    };
  },
  hydrate(game, data) {
    const st = ensureResearchState(game);
    if (!st || !data || typeof data !== 'object') return;
    st.activeTechId = typeof data.activeTechId === 'string' && TECHS.some(t => t.id === data.activeTechId)
      ? data.activeTechId
      : null;
    st.progress = {};
    if (data.progress && typeof data.progress === 'object') {
      for (const [k, v] of Object.entries(data.progress)) {
        if (TECHS.some(t => t.id === k) && Number.isFinite(Number(v)) && Number(v) >= 0) {
          st.progress[k] = Number(v);
        }
      }
    }
    if (st.activeTechId && game.unlockedTechs?.includes(st.activeTechId)) {
      st.activeTechId = null;
    }
  },
});

function playerRate(game, benchId, player) {
  const benchMult = researchBenchStatus(game, benchId).speedMult;
  const realmMult = 1 + (Math.max(0, Number(player.realm) || 0) * 0.14);
  const policyMult = game.activePolicies?.includes('dao_resonance') ? 1.35 : 1.0;
  const daoMult = player.daoSkills?.includes('cyber_root') ? 1.25 : 1.0;
  return 9.5 * benchMult * realmMult * policyMult * daoMult;
}

function requestBench(game, rb) {
  rb.pending = true;
  rb.lease = 1;
  return CoreRegistry.dispatchNetCommand(game, 'research:bench', {
    tx: rb.tx, ty: rb.ty, techId: game.research.activeTechId,
  }, { onAck(result) {
    if (game.player?.researchingBench !== rb) return;
    rb.pending = false;
    rb.lease = 1;
    if (!result.ok) {
      game.player.researchingBench = null;
      game.toast?.(result.reason === 'no_power' ? '精密研究台断电，请恢复工业供电。' : '研究台已失效或超出范围，请靠近后重试。', 'warn');
    }
  } });
}

function remoteResearcher(game, id, tx, ty) {
  if (!Number.isSafeInteger(tx) || !Number.isSafeInteger(ty)) return null;
  const peer = game.multiplayer?.remotePlayers?.find(p => p.playerId === id);
  if (!peer || peer.layer !== 'surface' || !(peer.hp > 0) || peer.downed) return null;
  const x = peer.targetX ?? peer.x, y = peer.targetY ?? peer.y;
  if (!(Math.hypot(x - (tx + 0.5) * TILE_SIZE, y - (ty + 0.5) * TILE_SIZE) <= RESEARCH_REACH)) return null;
  const b = getTile(game.worlds.surface, tx, ty, false)?.building;
  if (!isCompletedSectBuilding(b) || !isResearchBenchId(b.id)) return null;
  return { peer, benchId: b.id };
}

// Guests request a seat. Only the host clock and the live bench determine earned work.
CoreRegistry.registerNetCommand('research:bench', {
  syncChannel: 'research',
  rateLimitMs: 80,
  executeHost(game, payload, ctx) {
    if (!ctx.isRemoteGuest) return payload.stop
      ? { ok: stopPlayerResearch(game) }
      : startPlayerResearchAtBench(game, payload.tx, payload.ty);
    const st = ensureResearchState(game);
    const seats = st.remoteBenches ??= new Map();
    seats.delete(ctx.actorId);
    if (payload.stop) return { ok: true };
    const { tx, ty } = payload;
    const actor = remoteResearcher(game, ctx.actorId, tx, ty);
    if (!actor) return { ok: false, reason: 'invalid_bench' };
    if (payload.techId && payload.techId !== st.activeTechId) return { ok: false, reason: 'stale_tech' };
    const techId = st.activeTechId || pickNextEligibleTechForBench(game, actor.benchId)?.id;
    const check = canBenchResearchTech(actor.benchId, techId, game);
    if (!check.ok) return check;
    if (!st.activeTechId) {
      const selected = selectResearchProject(game, techId, { fromAuthority: true, silent: true });
      if (!selected.ok) return selected;
    }
    seats.set(ctx.actorId, { tx, ty, techId, ttl: 3 });
    return { ok: true, techId };
  },
});

CoreRegistry.registerSyncChannel('research', {
  intervalSec: 0.5,
  serializeHost(game) {
    const st = ensureResearchState(game);
    const progress = {};
    for (const t of TECHS) {
      if (st.progress[t.id] > 0) progress[t.id] = Math.round(st.progress[t.id] * 100) / 100;
    }
    return {
      active: st.activeTechId, progress, unlocked: [...(game.unlockedTechs || [])], era: game.era || 0,
      workers: st.activeResearchers.slice(0, 32).map(({ name, role, tx, ty, benchId, rate }) =>
        ({ name, role, tx, ty, benchId, rate })),
    };
  },
  hydrateGuest(game, data) {
    if (!Array.isArray(data?.unlocked) || !data.progress) return;
    const st = ensureResearchState(game);
    const before = st.activeTechId;
    const unlocked = [...new Set(data.unlocked.filter(id => typeof id === 'string' && id.length <= 64))];
    const changed = before !== data.active || JSON.stringify(game.unlockedTechs) !== JSON.stringify(unlocked);
    game.unlockedTechs = unlocked;
    if (ERAS.some(e => e.id === data.era)) game.era = data.era;
    st.progress = {};
    for (const t of TECHS) {
      const n = data.progress[t.id];
      if (Number.isFinite(n) && n > 0) st.progress[t.id] = Math.min(n, getTechWorkTotal(t));
    }
    st.activeTechId = TECHS.some(t => t.id === data.active) && !unlocked.includes(data.active) ? data.active : null;
    st.activeResearchers = (Array.isArray(data.workers) ? data.workers : []).slice(0, 32)
      .filter(w => w && isResearchBenchId(w.benchId))
      .map(w => ({ ...w, until: (game.elapsed || 0) + 2.2 }));
    if (!st.activeTechId && game.player && !game.player.researchingBench?.pending) game.player.researchingBench = null;
    if (changed) game.ui?.updateHud?.();
    if (game.ui?.currentModal === 'tech') game.ui.renderModal?.();
  },
  onHostMigrate(game) { game.research?.remoteBenches?.clear(); },
});

CoreRegistry.registerNetCommand('research:select', {
  syncChannel: 'research',
  executeHost(game, payload) {
    return selectResearchProject(game, payload?.techId, { fromAuthority: true });
  },
});
