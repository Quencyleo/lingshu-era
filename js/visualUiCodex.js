import { SIGILS,chooseSigil,pendingSigil } from './hillSigils.js';
import { FIELD_ACTS } from './duelField.js';
import { ALL_TEMPERINGS as TEMPERINGS, temperingSource } from './duelForge.js';
import { INVITATIONS, invitationQuote, invitationProgress, inviteBoss } from './duelTrials.js';
import { getPlayerStats, GUARDIAN_BOSS_TEMPLATES } from './entities.js';
import { encounterPattern } from './bossPatterns.js';
import { victoryRewards, previewVictoryRewards } from './combatRewards.js';
// 星轨科技、八境修持、万妖录与时代演进。
import {
  ITEMS, BUILDINGS, EQUIPMENT, TECHS, ERAS, REALMS, DAO_BRANCHES, DAO_SKILLS, ENEMY_TYPES, BESTIARY_LORE, RECIPES
} from './config.js';
import { researchTech, evaluateTutorial, hasDaoSkill, unlockDaoSkill } from './strategy.js';
import { dispatchNetCommand } from './coreRegistry.js';
import { getCharacterPortraitDataUrl } from './characterAppearance.js';
import { practice, practiceReading, trainingCycle, brewCost, cultivationUse, INFUSIONS, DISCIPLINES } from './cultivationPath.js';
import * as CoreOverhaul from './coreOverhaul.js';
import * as ResearchSystem from './researchSystem.js';

const ROMAN_NUMS = ['I', 'II', 'III', 'IV', 'V', 'VI'];

// 每项科技对应的代表性高清像素图标键（优先取解锁的核心建筑/武器/物品贴图）
const TECH_EMBLEM_MAP = Object.freeze({
  agriculture: 'sprinkler',
  metallurgy: 'iron_halberd',
  beast_taming: 'meat',
  alchemy_array: 'pill_foundation',
  steam_runes: 'drill',
  fortification: 'arrow_turret',
  modern_med: 'antibiotic',
  electric_qi: 'assembler',
  war_logistics: 'hand_mortar',
  mecha_beasts: 'mech_core',
  cyber_xianxia: 'spirit_reactor',
  star_ascension: 'void_dimension_blade',
});

// 战术行为标签与克制指南补全表（覆盖新增 5 类战术敌怪与 3 尊巨神泰坦）
const EXTRA_BESTIARY_META = Object.freeze({
  burrow_scorpion: {
    title: '潜沙毒螯', habitat: '赤炎大漠 · 丹霞赤壁', danger: 3,
    behaviorLabel: '潜沙突袭',
    lore: '栖息于滚烫赤砂之下的重甲巨蝎，能感知脚步震动钻入地底高速潜行，在猎物脚下破土暴起震击。',
    weakness: '钻地扬沙时无法被弹道锁定，看准沙尘逼近轨迹提前横移或冲刺，趁其破土硬直集火斩杀！',
  },
  iron_halberdier: {
    title: '玄甲铁壁', habitat: '峻岭矿谷 · 敌方要塞', danger: 3,
    behaviorLabel: '正面铁壁 -70%',
    lore: '披挂重型玄铁札甲、左手擎巨盾右手持方天长戟的精锐卫士，结阵推进时正面刀枪难入。',
    weakness: '正面轻弹与普通挥砍会被铁盾减免 70%！宜使用火绳重铳穿盾、战锤震击破甲、高爆榴弹或双刺绕背背刺！',
  },
  flame_gunner: {
    title: '硝烟游匪', habitat: '幽冥古墟 · 荒野商道', danger: 2,
    behaviorLabel: '游射火铳',
    lore: '掌握黑火药配方的荒野铳匪，善于保持中距离横向游走齐射铅弹与燃烧火雷。',
    weakness: '护甲薄弱但火力密集，可用流星铁链锤直接钩拽至面前，或持防暴重盾顶进贴脸霰弹轰杀。',
  },
  frost_wraith: {
    title: '极寒幽魅', habitat: '北境冻原 · 太阴冰盖', danger: 3,
    behaviorLabel: '寒潮折跃',
    lore: '凝聚千年冰川寒魄而成的浮空霜魅，投射刺骨冰锥冻结生灵血脉，被贴近时化作寒雾瞬移脱身。',
    weakness: '近战追砍易被其折跃风筝，推荐使用烈焰喷火器、电浆脉冲枪或九霄御剑匣自动索敌克制！',
  },
  void_stalker: {
    title: '裂空猎手', habitat: '赤煞火山 · 深层秘境', danger: 4,
    behaviorLabel: '折跃狂暴',
    lore: '自虚空裂隙迁徙而来的高维掠食兽，能撕裂空间瞬移至猎物背后猛扑，半血后双爪紫电狂暴加速。',
    weakness: '听闻空间撕裂声立即向侧前方闪避；利用急冻射线或重锤眩晕打断其半血狂暴连扑。',
  },
  titan_mountain_ape: {
    title: '太古巨神 · 镇岳', habitat: '崇山绝岭 · 巨神讨伐战', danger: 5,
    behaviorLabel: '裂岳震地 · 巨神霸体',
    lore: '身躯如山岳般巍峨的太古移山巨猿，双拳捶地可掀翻整片岩层，乃九州陆地力量之巅。',
    terrainMoves:'踏岳崩山冲 / 拔山投岩 / 裂地重捶',
    terrainHint:'横移避开冲锋与落石。重捶砸向正面扇区，贴近时绕到它身后。',
  },
  titan_sea_leviathan: {
    title: '太古巨神 · 镇海', habitat: '东海群岛 · 沧溟深渊', danger: 5,
    behaviorLabel: '怒潮涡流 · 深海吐息',
    lore: '横跨沧溟的太古玄鲸巨龙，兴风作浪掀起滔天水龙卷，鳞甲蕴含万年寒渊灵力。',
    terrainMoves:'跨海奔腾 / 潜涛破浪 / 回旋潮眼',
    terrainHint:'水面挡不住沧龙。海潮成环时，回到潮眼三格内，或退出整圈。',
  },
  titan_magma_colossus: {
    title: '太古巨神 · 焚天', habitat: '赤煞火山口 · 熔岩地心', danger: 5,
    behaviorLabel: '地火喷发 · 熔核护甲',
    lore: '由地心玄武岩与万载地火凝聚的不灭熔岩泰坦，每踏一步皆留炽热火海，是锻造神兵仙金的终极试炼。',
    terrainMoves:'裂山踏火 / 火山天火 / 地核十字',
    terrainHint:'避开冲锋留下的熔岩。两道灼线相交时，斜向离开十字中心。',
  },
});

const BEHAVIOR_LABELS = Object.freeze({
  shield_reflect: '金盾弹反弹幕',
  shield_wall: '正面铁盾减伤 70%',
  qi_leech: '远程汲灵 + 友军套盾',
  volatile_explode: '濒死红圈自爆',
  shadow_split: '阵亡一化双影',
  burrow_ambush: '潜沙无敌突袭',
  skirmish_gunner: '中距游走火铳',
  frost_kite: '冰锥减速 + 雾化侧闪',
  blink_ambush: '空间折跃绕背 + 半血狂暴',
});

function getPixelDataUrl(game, key) {
  if (!game?.sprites || !key) return '';
  if (!game._v600IconUrlCache) game._v600IconUrlCache = {};
  if (game._v600IconUrlCache[key] !== undefined) return game._v600IconUrlCache[key];
  const src = game.sprites.buildings?.[key]
    || game.sprites.items?.[key]
    || game.sprites.props?.[key]
    || game.sprites.units?.[key]
    || game.sprites.crops?.[key]?.[3]
    || null;
  let url = '';
  if (src && typeof src.toDataURL === 'function') {
    try { url = src.toDataURL(); } catch (_) { url = ''; }
  } else if (typeof game.sprites.getIconDataUrl === 'function') {
    try { url = game.sprites.getIconDataUrl(key) || ''; } catch (_) { url = ''; }
  }
  game._v600IconUrlCache[key] = url;
  return url;
}

function getTechUnlocks(techId) {
  const list = [];
  for (const b of Object.values(BUILDINGS || {})) {
    if (b?.reqTech === techId) list.push({ id: b.id, name: b.name, kind: '建筑' });
  }
  for (const w of Object.values(EQUIPMENT?.weapons || {})) {
    if (w?.reqTech === techId) list.push({ id: w.id, name: w.name, kind: w.eraTag || '兵器' });
  }
  for (const a of Object.values(EQUIPMENT?.armors || {})) {
    if (a?.reqTech === techId) list.push({ id: a.id, name: a.name, kind: '护甲' });
  }
  return list;
}

// =========================================================================
// 1. 图形化星轨连线科技树（Constellation Star-Node Tech Graph）
// =========================================================================
// 界面上只给方向与近身操作。点击时重新查台，防止旧面板操作已毁坏或断电的席位。
export function attendResearch(ui, techId) {
  const g=ui.game, p=g.player;
  const info=ResearchSystem.getResearchProgressInfo(g,techId);
  const warn=(reason,msg)=>{
    g.toast?.(msg,'warn');
    return {ok:false,reason};
  };
  if (!info?.active) {
    ui.renderModal?.();
    return warn('inactive','课题已变更，请重新选定。');
  }
  if (!p || p.downed || p.hp<=0 || g.activeLayer!=='surface' || g.expeditions?.active ||
      g.secretRealm?.active || g.spaceBattle?.active) {
    return warn('invalid_layer','回到地表营地并脱离重伤后再研习。');
  }
  const bench=ResearchSystem.nearestResearchBench(g,techId);
  if (!bench) {
    openBreakthroughSource(ui,{kind:'building',key:info.reqBench.id});
    return warn('missing_bench','未找到可用研习台，补建后进度保留。');
  }
  if (!bench.available) {
    const generator=g.hasTech?.('steam_runes')?'wind_gen':'solar_bagua';
    openBreakthroughSource(ui,{kind:'building',key:generator});
    return warn('no_power','精密研究台缺电。增建发电设施或调高工业供电，恢复后按 F 续研。');
  }
  if (!bench.near) {
    ui.closeModal();
    g.toast?.(`${bench.name}在${bench.bearing}方约${bench.tiles}格（${bench.tx},${bench.ty}），靠近按 F 研习。`,'info');
    return {ok:false,reason:'out_of_reach'};
  }
  const seat=p.researchingBench;
  const result=seat && seat.tx===bench.tx && seat.ty===bench.ty
    ? {ok:true,alreadySeated:true} : ResearchSystem.startPlayerResearchAtBench(g,bench.tx,bench.ty);
  if (result?.ok) ui.closeModal();
  return result;
}

export function renderGraphicalTechConstellation(ui, bodyEl) {
  const g = ui.game;
  const rState = ResearchSystem.ensureResearchState(g);
  if (!ui._selectedTechId || !TECHS.some(t => t.id === ui._selectedTechId)) {
    const firstAvail = rState?.activeTechId
      ? TECHS.find(t => t.id === rState.activeTechId)
      : TECHS.find(t => !g.unlockedTechs.includes(t.id) && (t.reqs || []).every(r => g.unlockedTechs.includes(r)));
    ui._selectedTechId = (firstAvail || TECHS[0])?.id || 'agriculture';
  }

  const curEra = ERAS[g.era] || ERAS[0];
  const builtBenches = ResearchSystem.findBuiltResearchBenches(g, 1);
  const builtIds = new Set(builtBenches.map(b => b.id));
  const activeInfo = rState?.activeTechId ? ResearchSystem.getResearchProgressInfo(g, rState.activeTechId) : null;
  const activeNames = (rState?.activeResearchers || []).map(r => r.name);

  const wrap = document.createElement('div');
  wrap.className = 'v6-constellation-shell';

  // 顶部星盘状态栏（显示当前正在研习的课题进度 + 三阶研究台建成状态！）
  const topBar = document.createElement('div');
  topBar.className = 'v6-astrolabe-topbar';
  const benchStatusHtml = Object.values(ResearchSystem.RESEARCH_BENCH_DEFS).map(bd => {
    const built = builtIds.has(bd.id);
    const bUrl = getPixelDataUrl(g, bd.id);
    return `<span class="v6-bench-pill ${built ? 'built' : 'missing'}" title="${ui._esc(bd.desc)}">
      ${bUrl ? `<img src="${bUrl}" alt="" draggable="false" />` : ''}
      <span>${ui._esc(bd.name)}</span>
      <b>${built ? '已建' : '未建'}</b>
    </span>`;
  }).join('');

  topBar.innerHTML = `
    <div class="v6-astro-era-pill">
      <span class="v6-astro-orb"></span>
      <span>当前纪元：<b>${ui._esc(curEra.name)}</b></span>
      <span class="v6-astro-progress">${g.unlockedTechs.length} / ${TECHS.length} 星轨已悟透</span>
      ${activeInfo ? `<span class="v6-astro-active-pill">研习中：<b>${ui._esc(activeInfo.tech.name)}</b> ${activeInfo.pct}%${activeNames.length ? `（${ui._esc(activeNames.join('、'))}）` : ''}</span>` : ''}
    </div>
    <div class="v6-astro-legend">
      ${benchStatusHtml}
    </div>
  `;
  wrap.appendChild(topBar);

  // 星盘主画布（6 纪元星区紧凑排布一屏尽览 × 圆形徽章星辰节点 + 动态流光 SVG 灵脉连线）
  const COL_W = 162;
  const ROW_H = 110;
  const TOP_PAD = 44;
  const LEFT_PAD = 14;
  const totalW = ERAS.length * COL_W + 20;
  const totalH = TOP_PAD + 3 * ROW_H + 18;

  const posMap = {};
  const usedPerEra = {};
  for (const t of TECHS) {
    const e = t.era || 0;
    const row = typeof t.row === 'number' ? t.row : (usedPerEra[e] || 0);
    usedPerEra[e] = Math.max(usedPerEra[e] || 0, row + 1);
    const cx = LEFT_PAD + e * COL_W + COL_W * 0.5 - 10;
    const cy = TOP_PAD + row * ROW_H + 46;
    posMap[t.id] = { cx, cy, era: e, row };
  }

  const scroll = document.createElement('div');
  scroll.className = 'v6-constellation-scroll';
  const stage = document.createElement('div');
  stage.className = 'v6-constellation-stage';
  stage.style.width = `${totalW}px`;
  stage.style.height = `${totalH}px`;

  // 纪元天穹柱带（清晰标注每纪所需的最低研究台阶位）
  for (let e = 0; e < ERAS.length; e++) {
    const era = ERAS[e];
    const reqB = ResearchSystem.getRequiredBenchForTech({ era: e });
    const band = document.createElement('div');
    band.className = `v6-era-band ${e === g.era ? 'current' : e < g.era ? 'passed' : ''}`;
    band.style.left = `${e * COL_W + 8}px`;
    band.style.width = `${COL_W - 8}px`;
    band.innerHTML = `<div class="v6-era-band-title">${ROMAN_NUMS[e] || (e + 1)} · ${ui._esc(era.name.split('·')[1]?.trim() || era.name)}<small class="v6-era-bench-tag">需 ${ui._esc(reqB.name)}</small></div>`;
    stage.appendChild(band);
  }

  // SVG 星轨能量导管 + 背景微星
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('class', 'v6-constellation-svg');
  svg.setAttribute('viewBox', `0 0 ${totalW} ${totalH}`);

  for (let s = 0; s < 58; s++) {
    const sx = ((s * 173 + 29) % (totalW - 20)) + 10;
    const sy = ((s * 97 + 41) % (totalH - 20)) + 10;
    const star = document.createElementNS(svgNS, 'circle');
    star.setAttribute('cx', String(sx));
    star.setAttribute('cy', String(sy));
    star.setAttribute('r', s % 5 === 0 ? '1.8' : '1.0');
    star.setAttribute('fill', s % 7 === 0 ? 'rgba(250,204,21,0.45)' : 'rgba(148,163,184,0.28)');
    svg.appendChild(star);
  }

  for (const t of TECHS) {
    const to = posMap[t.id];
    const toDone = g.unlockedTechs.includes(t.id);
    const toActive = rState?.activeTechId === t.id;
    for (const reqId of (t.reqs || [])) {
      const from = posMap[reqId];
      if (!from || !to) continue;
      const fromDone = g.unlockedTechs.includes(reqId);
      const x1 = from.cx + 34;
      const y1 = from.cy;
      const x2 = to.cx - 34;
      const y2 = to.cy;
      const dx = Math.max(36, (x2 - x1) * 0.52);
      const dPath = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;

      if (fromDone) {
        const glow = document.createElementNS(svgNS, 'path');
        glow.setAttribute('d', dPath);
        glow.setAttribute('fill', 'none');
        glow.setAttribute('stroke', toDone ? 'rgba(250,204,21,0.26)' : toActive ? 'rgba(56,249,215,0.38)' : 'rgba(56,249,215,0.20)');
        glow.setAttribute('stroke-width', toActive ? '10' : '8');
        glow.setAttribute('stroke-linecap', 'round');
        svg.appendChild(glow);
      }

      const line = document.createElementNS(svgNS, 'path');
      line.setAttribute('d', dPath);
      line.setAttribute('fill', 'none');
      line.setAttribute('stroke-linecap', 'round');
      if (fromDone && toDone) {
        line.setAttribute('stroke', '#facc15');
        line.setAttribute('stroke-width', '3');
      } else if (fromDone) {
        line.setAttribute('stroke', '#38f9d7');
        line.setAttribute('stroke-width', toActive ? '3.2' : '2.4');
        line.setAttribute('stroke-dasharray', '7,5');
        line.setAttribute('class', 'v6-conduit-flow');
      } else {
        line.setAttribute('stroke', 'rgba(148,163,184,0.25)');
        line.setAttribute('stroke-width', '1.8');
        line.setAttribute('stroke-dasharray', '4,5');
      }
      svg.appendChild(line);
    }
  }
  stage.appendChild(svg);

  // 底部图形化星轨研习检视舱（无一键买断！必须造对应研究台并由门人/掌门亲自研习！）
  const dock = document.createElement('div');
  dock.className = 'v6-tech-inspector-dock';

  const renderDock = (techId) => {
    const info = ResearchSystem.getResearchProgressInfo(g, techId) || ResearchSystem.getResearchProgressInfo(g, TECHS[0].id);
    if (!info) return;
    const t = info.tech;
    const emblemUrl = getPixelDataUrl(g, TECH_EMBLEM_MAP[t.id] || 'science');
    const benchUrl = getPixelDataUrl(g, info.reqBench.id);
    const unlocks = getTechUnlocks(t.id);
    const reqNames = (t.reqs || []).map(rid => TECHS.find(x => x.id === rid)?.name || rid);

    let actionBtnsHtml = '';
    let status = info.done ? '星轨已悟透' : info.reqsMet ? '选定课题后，近台按 F 研习' : '先研习前置课题';
    if (info.done) {
      actionBtnsHtml = '<button type="button" class="btn-secondary" disabled>已悟透掌握</button>';
    } else if (!info.reqsMet) {
      const next=(t.reqs || []).find(id=>!g.unlockedTechs?.includes(id));
      const title=TECHS.find(t=>t.id===next)?.name || '前置星轨';
      actionBtnsHtml = `<button type="button" class="btn-secondary" id="v6PrereqBtn">查看${ui._esc(title)}</button>`;
    } else if (info.active) {
      const bench=ResearchSystem.nearestResearchBench(g,t.id);
      if (!bench) {
        status='等待建造对应研究台';
        actionBtnsHtml = `<button type="button" class="btn-primary btn-gold" id="v6BuildReqBenchBtn">去营造【${ui._esc(info.reqBench.name)}】</button>`;
      } else {
        const seated=g.player?.researchingBench;
        const here=seated?.tx===bench.tx && seated?.ty===bench.ty;
        const surface=g.activeLayer==='surface' && !g.expeditions?.active && !g.secretRealm?.active && !g.spaceBattle?.active;
        status=!surface ? '回地表营地研习' : !bench.available ? '精密台等待工业供电'
          : here ? '掌门研习中 · 移动时停止' : bench.near ? bench.name+' · 可亲自研习' : bench.name+' · '+bench.bearing+'方约'+bench.tiles+'格';
        const title=!surface ? '查看研习条件' : !bench.available ? '查看发电设施' : here ? '继续研习' : bench.near ? '就近研习' : '查看方位';
        actionBtnsHtml = `<button type="button" class="btn-primary btn-gold" id="v6GotoBenchStudyBtn">${title}</button>`;
      }
    } else {
      actionBtnsHtml = `
        <button type="button" class="btn-primary btn-gold" id="v6SelectResearchBtn">设为主攻课题</button>
        ${!info.hasBench ? `<button type="button" class="btn-secondary btn-sm" id="v6BuildReqBenchBtn">先去营造【${ui._esc(info.reqBench.name)}】</button>` : ''}
      `;
    }

    dock.innerHTML = `
      <div class="v6-dock-emblem ${info.done ? 'done' : info.active ? 'active' : info.reqsMet ? 'avail' : 'locked'}">
        ${emblemUrl ? `<img src="${emblemUrl}" alt="" draggable="false" />` : `<span>${ui._esc(t.icon || '星')}</span>`}
      </div>
      <div class="v6-dock-main">
        <div class="v6-dock-title-row">
          <b>${ui._esc(t.name)}</b>
          <span class="v6-dock-era-tag">${ROMAN_NUMS[t.era] || ''} · ${ui._esc((ERAS[t.era] || ERAS[0]).name)}</span>
          <span class="v6-dock-bench-req ${info.hasBench ? 'ok' : 'lack'}">
            ${benchUrl ? `<img src="${benchUrl}" alt="" draggable="false" />` : ''}
            需设施：${ui._esc(info.reqBench.name)}${info.hasBench ? (info.hasPoweredBench ? '（已就绪）' : info.hasManualBench ? '（手工研习 78%）' : '（待通电）') : '（尚未建造）'}
          </span>
          ${reqNames.length ? `<span class="v6-dock-req-tag">前置：${ui._esc(reqNames.join(' + '))}</span>` : ''}
        </div>
        <div class="v6-dock-desc">${ui._esc(t.desc || '')}</div>
        <div class="v6-dock-prog-row">
          <div class="v6-dock-prog-track"><div class="v6-dock-prog-fill ${info.done ? 'done' : ''}" style="width:${info.pct}%"></div></div>
          <span class="v6-dock-prog-text mono">${info.done ? '100% · 已圆满' : `${Math.floor(info.cur)} / ${info.total} 研习进度 (${info.pct}%)`}</span>
        </div>
        <div class="v6-dock-unlock-strip">
          ${unlocks.length > 0 ? unlocks.slice(0, 8).map(u => {
            const uUrl = getPixelDataUrl(g, u.id);
            return `<span class="v6-unlock-pill" title="${ui._esc(u.kind)}：${ui._esc(u.name)}">
              ${uUrl ? `<img src="${uUrl}" alt="" draggable="false" />` : ''}
              <span>${ui._esc(u.name)}</span>
            </span>`;
          }).join('') : '<span class="v6-unlock-pill">全局宗门被动法则增幅</span>'}
        </div>
      </div>
      <div class="v6-dock-action">
        <div class="v6-dock-cost ${info.done ? 'done' : info.active ? 'ok' : info.hasBench ? 'ok' : 'lack'}">
          ${ui._esc(status)}
        </div>
        ${actionBtnsHtml}
      </div>
    `;

    dock.querySelector('#v6SelectResearchBtn')?.addEventListener('click', () => {
      const res = ResearchSystem.selectResearchProject(g, t.id);
      if (res?.ok) {
        evaluateTutorial(g);
        ui.renderModal();
      }
    });
    dock.querySelector('#v6PrereqBtn')?.addEventListener('click', () => {
      const first=(t.reqs || []).find(id=>!g.unlockedTechs?.includes(id));
      if (first) ui._selectedTechId=first;
      ui.renderModal();
    });
    dock.querySelector('#v6BuildReqBenchBtn')?.addEventListener('click', () => {
      openBreakthroughSource(ui,{kind:'building',key:info.reqBench.id});
    });
    dock.querySelector('#v6GotoBenchStudyBtn')?.addEventListener('click', () => attendResearch(ui,t.id));
  };

  // 绘制每一颗圆形星辰徽章节点（研习中的星辰带有动态 SVG 进度光环与百分比！）
  const nodeEls = new Map();
  const ringCirc = 2 * Math.PI * 27;
  for (const t of TECHS) {
    const pos = posMap[t.id];
    const info = ResearchSystem.getResearchProgressInfo(g, t.id);
    const stateCls = info.done ? 'done' : info.active ? 'researching' : info.reqsMet ? 'available' : 'locked';
    const emblemUrl = getPixelDataUrl(g, TECH_EMBLEM_MAP[t.id] || 'science');
    const unlocks = getTechUnlocks(t.id).slice(0, 3);
    const ringOff = (ringCirc * (1 - (info.pct || 0) / 100)).toFixed(1);

    const orb = document.createElement('div');
    orb.className = `v6-star-node ${stateCls} ${ui._selectedTechId === t.id ? 'selected' : ''}`;
    orb.dataset.techId = t.id;
    orb.style.left = `${pos.cx - 56}px`;
    orb.style.top = `${pos.cy - 42}px`;
    orb.innerHTML = `
      <div class="v6-star-medallion">
        ${info.active || (info.pct > 0 && !info.done) ? `
          <svg class="v6-star-prog-ring" viewBox="0 0 60 60">
            <circle cx="30" cy="30" r="27" fill="none" stroke="rgba(56,249,215,0.22)" stroke-width="3.5"/>
            <circle cx="30" cy="30" r="27" fill="none" stroke="#38f9d7" stroke-width="3.5" stroke-linecap="round"
                    stroke-dasharray="${ringCirc.toFixed(1)}" stroke-dashoffset="${ringOff}" transform="rotate(-90 30 30)"/>
          </svg>` : '<div class="v6-star-ring"></div>'}
        ${emblemUrl ? `<img class="v6-star-icon" src="${emblemUrl}" alt="" draggable="false" />` : `<span class="v6-star-glyph">${ui._esc(t.icon)}</span>`}
        <span class="v6-star-cost-badge">${info.done ? '◆' : info.active ? `${info.pct}%` : info.pct > 0 ? `${info.pct}%` : `T${info.reqBench.tier}`}</span>
      </div>
      <div class="v6-star-label">${ui._esc(t.name)}</div>
      <div class="v6-star-mini-unlocks">
        ${unlocks.map(u => {
          const uUrl = getPixelDataUrl(g, u.id);
          return uUrl ? `<img src="${uUrl}" title="解锁：${ui._esc(u.name)}" alt="" draggable="false" />` : '';
        }).join('')}
      </div>
    `;
    orb.addEventListener('mouseenter', () => renderDock(t.id));
    orb.addEventListener('click', () => {
      const alreadySel = ui._selectedTechId === t.id;
      ui._selectedTechId = t.id;
      for (const [id, el] of nodeEls.entries()) {
        el.classList.toggle('selected', id === t.id);
      }
      renderDock(t.id);
      // 再次点击可研星辰：直接设为主攻课题（绝不消耗点数秒解！）
      if (alreadySel && !info.done && info.reqsMet && !info.active) {
        ResearchSystem.selectResearchProject(g, t.id);
        ui.renderModal();
      }
    });
    nodeEls.set(t.id, orb);
    stage.appendChild(orb);
  }

  scroll.appendChild(stage);
  wrap.appendChild(scroll);
  wrap.appendChild(dock);
  renderDock(ui._selectedTechId);
  bodyEl.appendChild(wrap);
}

// =========================================================================
// 2. 八境星盘与随身调制
function hillPanel(ui) {
  const game=ui.game, p=game.player;
  const root=document.createElement('section');
  root.className='dao-imprints';
  const unlocked=game.hillSigils?.wins||0, worn=game.hillSigils?.worn??-1;
  const marked=game.hillSigils?.target?.i;
  const img=key=>'<img alt="" draggable="false" src="'+getPixelDataUrl(game,key)+'">';
  const tag=i=>i===worn?'在佩':(unlocked&(1<<i))?'已结':i===marked?'循迹':i<=p.realm?'可寻':'未至';
  const title=i=>SIGILS[i].name+'印 · '+REALMS[i].name+' · '+tag(i);
  const sel=ui._hillViewing??marked??pendingSigil(game);
  const n=SIGILS.filter((s,i)=>unlocked&(1<<i)).length;
  root.innerHTML='<header><b>山河八印</b><span>已结 '+n+' / 8</span><small>'+ (worn>=0?'佩着'+SIGILS[worn].name+'印':'择一佩戴')+'</small></header>'+
    '<div class="dao-seals">'+SIGILS.map((s,i)=>
      '<button type="button" data-seal="'+i+'" class="'+(i>p.realm?'sealed':'')+'" title="'+title(i)+'" aria-label="'+title(i)+
      '" style="--seal:'+s.color+'">'+img(s.icon)+'<small>'+s.name+'</small>'+(worn===i?'<i aria-hidden="true"></i>':'')+'</button>').join('')+'</div>'+
    '<div class="dao-legend" aria-live="polite"></div>';
  const pane=root.querySelector('.dao-legend');
  const select=i=>{
    const s=SIGILS[i];
    for(const b of root.querySelectorAll('[data-seal]')) b.setAttribute('aria-pressed',String(+b.dataset.seal===i));
    const known=!!(unlocked&(1<<i)), active=worn===i, wait=i>p.realm, seeking=marked===i;
    const label=wait?'待'+REALMS[i].name:active?'已佩':known?'换佩':seeking?'收起路标':'入野寻印';
    pane.style.setProperty('--seal',s.color);
    pane.innerHTML='<div class="dao-token">'+img('hill_'+s.icon)+img(s.icon)+'</div>'+
      '<div><b>'+s.place+' · '+s.name+'</b><span>'+s.effect+'</span><small>'+ (known?s.verse:s.guide)+'</small></div>'+
      '<aside><button type="button" data-imprint="'+i+'"'+ (active||wait?' disabled':'')+'>'+label+'</button>'+
      (seeking?'<button type="button" data-seek-again="'+i+'">另寻空地</button>':'')+'</aside>';
  };
  select(SIGILS[sel]?sel:worn>=0?worn:0);
  root.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b||b.disabled)return;
    if(b.dataset.seal!=null){
      ui._hillViewing=+b.dataset.seal;
      select(ui._hillViewing);
      return;
    }
    const i=Number(b.dataset.imprint??b.dataset.seekAgain);
    const op=(unlocked&(1<<i))?'wear':marked===i&&b.dataset.seekAgain==null?'cancel':'seek';
    const result=chooseSigil(game,i,op);
    if(!result.ok)return;
    ui._hillViewing=i;
    if(op==='seek') ui.closeModal();
    else ui.renderModal();
  });
  return root;
}

const stationNames = Object.freeze({
  campfire:'篝火', alchemy_stove:'丹灶', alchemy_hall:'丹坊', grand_warehouse:'巨仓',
  spirit_pillar:'灵柱', academy:'书院', spirit_reactor:'聚变炉', wonder_taiji:'聚灵塔',
  wonder_stargate:'星门', research_bench:'研习台', storage_chest:'储物箱',
});
function buildingSource(game,pillar) {
  const count = pillar.kind==='building_count';
  const rule=CoreOverhaul.REALM_BREAKTHROUGH_DEFS[game.player?.realm]?.building;
  const ids=count ? ['storage_chest','research_bench','campfire'] : rule?.anyOf;
  if (!ids?.length) return null;
  const actions=ids.map(id=>({kind:'building',key:id,text:stationNames[id] || BUILDINGS[id].name,item:id}));
  const ready=ids.find(id=>!BUILDINGS[id].reqTech || game.hasTech?.(BUILDINGS[id].reqTech));
  const pick=BUILDINGS[ready || ids[0]];
  const tech=TECHS.find(t=>t.id===pick.reqTech);
  const title=count ? '还需建成 '+(pillar.need-pillar.have)+' 座' : '任选一座 · 修复或重建';
  const tip=count ? '宗门已建成的建筑才计数。可增建仓储、研习台或篝火，蓝图和废墟不计。'
    : !ready && tech ? pick.name+'需先研究'+tech.name+'。点选设施查看配方。'
    : pick.name+'需'+Object.entries(pick.cost || {}).map(([k,n])=>(ITEMS[k]?.name || k)+'×'+n).join('、')+'。';
  return {title,tip,name:count?'建筑总数':rule.label,actions,stored:0};
}

// 需求总数与扣除仍由破境账册独占。这里只解释当前位置可用量，路标不替玩家付费或开战。
export function breakthroughSource(g,pillar) {
  if (!pillar || pillar.ok) return null;
  if (pillar.kind==='building' || pillar.kind==='building_count') return buildingSource(g,pillar);
  if (!pillar.req) return null;
  const ids=pillar.req.anyOf || [pillar.req.id];
  const id=ids[0];
  const onHand=pillar.have, total=ids.reduce((sum,k)=>sum+Math.max(0,Math.floor(g.inv?.[k]||0)),0);
  const stored=Math.max(0,total-onHand);
  const actions=[];
  const route={title:ITEMS[id]?.name,name:null,tip:'',actions,stored};
  const add=(kind,key,text,item)=>actions.push({kind,key,text,item});
  const recipe=(key,text)=>{
    const r=RECIPES.find(row=>row.id===key);
    if (r) add('recipe',key,text,Object.keys(r.out)[0]);
  };
  const research=(key)=>add('research',key,'研究',TECH_EMBLEM_MAP[key] || 'chip');
  const hunt=()=>{
    recipe('craft_boss_summon_bronze','煞铃');
    add('hunt','boss_bronze','古煞','boss_core_bronze');
  };
  const raid=()=>add('realm','realm','秘境','realm_core');
  const unlocked=tech=>g.hasTech?.(tech) || g.unlockedTechs?.includes(tech);
  if (ids.includes('boss_core_bronze')) route.title=route.name='首领妖核或秘境阵芯';
  else if (id==='realm_core') route.name=route.title;
  else if (id==='pill_nine_turn' && ids.length>1) route.name=route.title='元婴护神药';
  if (stored>0 && total>=pillar.need) {
    route.tip=`随身 ${onHand} · 仓中 ${stored}。回山门或靠近箱仓七格内，仓货即可用于破境。`;
    add('pocket','grid','查行囊',id);
    return route;
  }
  if (ids.includes('realm_core')) {
    route.tip='选剑墟，过宝箱、机关或精锐房各得阵芯一枚，清房后走撤离门。';
    raid();
    if (id!=='realm_core') {
      route.tip='剑墟的宝箱、机关或精锐房必得阵芯，清房可撤。摇铃斩古煞也能取核。';
      hunt();
    } else route.tip+='守完三波血月也得一枚。';
  } else if (id==='pill_foundation') {
    route.tip='血参、寒冰莲各一份，灵石六枚。青铜古煞也必掉一颗丹，记得拾取。';
    if (!unlocked('alchemy_array')) {
      route.tip=unlocked('agriculture') ? '选丹鼎筑基法，靠近研习台按 F 研习。按丹方炼制，或摇铃斩古煞取丹。'
        : '先研习灵田水利术，再学丹鼎筑基法。选定课题后，靠近研习台按 F。';
      research('alchemy_array');
    }
    recipe('brew_found','丹方');
    if (actions.length===1) hunt();
    else recipe('craft_boss_summon_bronze','煞铃');
  } else if (id==='pill_nine_turn') {
    if (ids.length>1) {
      route.tip='九转金丹、蟠桃延寿露、星辉悟道茶任选其一。查看配方挑选手头够料的药。';
      recipe('brew_nine_turn','金丹');
      recipe('brew_peach_elixir','桃露');
      recipe('brew_star_tea','星茶');
    } else {
      route.tip='先炼筑基灵丹，再用血参、寒冰莲各二份和灵石十枚合炼九转金丹。';
      if (!unlocked('cyber_xianxia')) research('cyber_xianxia');
      recipe('brew_found','筑基丹');
      recipe('brew_nine_turn','九转丹');
    }
  } else if (id==='spirit_stone') {
    route.tip='开采原灵矿，每两份可提纯成灵石。猎取虚空影魔也有固定掉落。';
    recipe('refine_spirit','提纯');
    add('hunt','shadow_fiend','影魔','spirit_stone');
  } else if (id==='chip') {
    route.tip='用铜锭、灵石和废料组装芯片。斩青铜古煞也能获得。';
    recipe('craft_chip','组装');
    hunt();
  } else return null;
  if (stored>0) route.tip=`另有 ${stored} 份存在仓内。`+route.tip;
  return route;
}

export function openBreakthroughSource(ui,action) {
  const g=ui.game;
  if (!action) return;
  if (action.kind==='building') {
    const b=BUILDINGS[action.key];
    if (!b) return;
    ui._selectedBuildId=b.id;
    ui.openModal('build',b.cat==='basic'?'survival':b.cat,{forceModal:true});
    return;
  }
  if (action.kind==='pocket') ui.openModal('inventory','grid');
  if (action.kind==='recipe') {
    ui.recipeFavOnly=false;
    ui.craftRecipeFilter='all';
    ui._selectedRecipeId=action.key;
    ui.openModal('craft','recipes');
  }
  if (action.kind==='research') {
    ui._selectedTechId=action.key;
    ui.openModal('tech','tree');
  }
  if (action.kind==='hunt') {
    ui._bestiaryCat='all';
    ui._bestiaryQuery='';
    ui._selectedBestiaryId=action.key;
    ui.openModal('tech','bestiary');
  }
  if (action.kind==='realm') {
    if (g.expeditions?.active || g.secretRealm?.active || g.spaceBattle?.active || g.activeLayer==='siege' || g.player?.downed) {
      g.toast?.('先结束当前行动并脱离重伤，再进入剑墟。','warn');
      return;
    }
    ui.realmHardMode=false;
    ui.openModal('realm');
  }
}

function cultivationPanel(ui) {
  const g = ui.game, p = g.player;
  const el = document.createElement('section');
  el.className = 'dao-lake';
  const realm = Math.min(REALMS.length - 1, Math.max(0, p.realm | 0));
  const req = CoreOverhaul.evaluateBreakthroughRequirements(g);
  const next = CoreOverhaul.REALM_BREAKTHROUGH_DEFS[realm];
  const here = REALMS[realm];
  const mult = CoreOverhaul.getCultivationSpeedBreakdown(g);
  const st = practice(g), r = practiceReading(g, mult, st);
  const pct = next ? Math.min(100, Math.floor((p.cult || 0) * 100 / req.reqCult)) : 100;
  const esc = str => ui._esc(String(str));
  const icon = id => {
    const url = getPixelDataUrl(g, id);
    return url ? `<img src="${url}" alt="" draggable="false">` : '';
  };
  const cycle = trainingCycle(p);
  const positions = Array.from({ length: Math.max(0, cycle.count - 1) }, (_, i) =>
    `<span style="left:${(i+1) / cycle.count * 100}%" class="${i < cycle.done ? 'met' : ''}"></span>`).join('');
  const timing = cycle.done < cycle.count - 1 ? '下一周天 ' + cycle.need.toLocaleString() : '等待破境';
  const gains = `本境周天所得 · 气血 +${cycle.hp}　灵气 +${cycle.qi}　道攻 +${cycle.dmg}　身法 +${cycle.speed}`;
  const portrait = getCharacterPortraitDataUrl(p, { dir: 'south' });
  const pedestal = getPixelDataUrl(g, 'dao_lotus');
  const nodes = ['凡', '气', '满', '基', '丹', '婴', '神', '升'].map((c, i) => {
    const a = Math.PI * (0.7 + i * 1.6 / 7);
    return `<button type="button" data-step="${i}" class="dao-step ${i === realm ? 'current' : i < realm ? 'past' : ''}"
      style="left:${50 + 44 * Math.cos(a)}%; top:${50 + 44 * Math.sin(a)}%"
      title="${esc(REALMS[i].name)}" aria-label="${esc(REALMS[i].name)}" aria-pressed="${i === realm}">${c}</button>`;
  }).join('');
  const needs = req.pillars.slice(1);
  const routes = needs.map(m=>breakthroughSource(g,m));
  const materials = needs.map((m,i) => {
    const ids = m.req?.anyOf || (m.req ? [m.req.id] : null);
    const key = ids?.find(id => CoreOverhaul.accessibleUnits(g, id)) || ids?.[0] ||
      (m.kind === 'building' ? next.building.anyOf[0] : m.kind === 'wealth' ? 'credits' : 'grand_warehouse');
    const title = ids ? ids.map(id => `${ITEMS[id]?.name} ×${CoreOverhaul.accessibleUnits(g, id)}`).join(' / ') + '，破境时消耗'
      : m.kind === 'building' ? next.building.anyOf.map(id => BUILDINGS[id]?.name).filter(Boolean).join(' / ') + '，建成任一'
      : m.kind === 'wealth' ? '宗门资产与灵石币，不扣除' : '宗门现有建筑总数';
    const name = ids ? m.label.replace(/ ×\d+$/, '') : m.kind === 'building' ? next.building.label :
      m.kind === 'wealth' ? '宗门估值' : '建筑总数';
    const route=routes[i];
    if (route) {
      const label=route.name || name;
      return `<button type="button" class="dao-need dao-seek" data-supply="${i}" aria-pressed="false"
        title="${esc(title)} · ${esc(route.tip)}" aria-label="查看${esc(label)}来源">
        ${icon(key)}<span>${esc(label)}</span><b>${esc(m.detail)}</b><i aria-hidden="true">›</i></button>`;
    }
    return `<div class="dao-need ${m.ok ? 'met' : ''}" title="${esc(title)}">
      ${icon(key)}<span>${esc(name)}</span><b>${esc(m.detail)}</b></div>`;
  }).join('');
  const lanes = Object.entries(DISCIPLINES).map(([key, def]) => {
    const left = Math.ceil(st.pulses[key]);
    return `<div class="dao-path" tabindex="0" title="${def.hint}" style="--lane:${def.tone};--time:${left / r.limit * 100}%">
      ${icon(def.icon)}<span><b>${def.name}</b><i></i></span><small>${left ? left + '秒' : '未启'}</small></div>`;
  }).join('');
  const med = r.medicine, speed = r.rate + (med?.rate || 0);
  const flow = !next ? '已至绝巅' : pct === 100 ? '修为已满' : speed ? `+${speed.toFixed(2)} / 秒` : '尚未行功';
  const tips = pct >= 100 ? '修为已满，调制药膳保留到下一境。' : r.vigor < 1 ? '饥饿或重伤影响行功，先休养补给。'
    : r.triumph ? `凯旋余${Math.ceil(r.triumph.left)}秒 · ${r.active ? '三脉配同境药膳，行功加快15%' : '需三脉与同境药膳，提速15%'}`
    : med ? (med.sec ? '化药约'+med.sec+'秒 · '+(med.alchemy?'炼丹房提速中':'入炼丹房可提速')+'，调制药膳可加快消化。'
      : '收割、动工、退敌、探新地或进炼丹房化药。')
    : realm === 5 || realm === 6 ? '通关秘境或星战得凯旋，三脉配同境药膳提速15%。'
    : r.lanes ? '同时点亮多脉，可叠加行功速度。' : '收割、动工、迎敌或探路，皆可行功。';
  const pending = med ? Math.min(100,((p.cult||0) + med.left)*100/req.reqCult) : 0;
  const projection = med ? `;background:linear-gradient(90deg,#a7824e ${pending}%,#334750 ${pending}%)` : '';
  const drug = med ? `<span title="金色进度为本境待吸收修为。强药可以替换，补给不打断行功。"
      style="display:inline-flex;align-items:center;gap:4px;color:#ecc783">${ui._pxIconHtml?.(med.id,'','px-icon-sm') || ''}
      ${esc(ITEMS[med.id].name)} · 余${Math.ceil(med.left)}</span>` : '';
  el.innerHTML = `
    <div class="dao-mandala">
      <div class="dao-wheel">
        <div class="dao-stars"></div>
        <div class="dao-moon" style="--progress:${pct}%"><img src="${portrait}" alt="" draggable="false"></div>
        ${pedestal ? `<img class="dao-lotus" src="${pedestal}" alt="" draggable="false">` : ''}
        ${nodes}
      </div>
      <div class="dao-preview" aria-live="polite"></div>
    </div>
    <div class="dao-study">
      <div class="dao-stage">
        <h3>${here.name}<small>${next ? esc(timing) : '八境圆满'}</small></h3>
        <div class="dao-counter"><b>${Math.floor(p.cult || 0).toLocaleString()}</b>${next ? ' / ' + req.reqCult.toLocaleString() : ''}</div>
        ${next ? `<button class="dao-advance" type="button" ${req.ok ? '' : 'disabled'}>${req.ok ? '渡劫破境' : '尚缺 ' + req.missing.length + ' 项'}</button>` : ''}
      </div>
      <div class="dao-meter" style="--progress:${pct}%${projection}" title="修为 ${pct}% · ${gains}"><i></i>${positions}</div>
      ${next ? `<div class="dao-req">${materials}</div>` : ''}
      <div class="dao-rate" title="宗门 ×${mult.sectMult.toFixed(2)}　灵膳 ×${mult.mealMult.toFixed(2)}　药膳 ×${r.boost.toFixed(2)}">
        <b>百艺行功</b><strong>${flow}</strong>${drug || `<span>宗门 ×${mult.sectMult.toFixed(2)}　灵膳 ×${mult.mealMult.toFixed(2)}　药膳 ×${r.boost.toFixed(2)}</span>`}</div>
      <div class="dao-paths">${lanes}</div>
      <div class="dao-advice"${realm === 5 || realm === 6 ? ' title="秘境或星战胜利点亮远游，刷新本境480秒凯旋。三脉与同境药膳齐备才消耗，只加快自然行功。"' : ''}>${tips}</div>
      <div class="dao-kitchen"></div>
    </div>`;
  const preview = el.querySelector('.dao-preview');
  const sourceBtns=el.querySelectorAll('[data-supply]');
  const selectSource=(index)=>{
    for (const btn of sourceBtns) btn.setAttribute('aria-pressed',String(Number(btn.dataset.supply)===index));
  };
  function focusSupply(index) {
    const route=routes[index];
    if (!route) return;
    selectSource(index);
    for (const btn of el.querySelectorAll('[data-step]')) btn.setAttribute('aria-pressed','false');
    preview.innerHTML=`<b class="dao-supply-title">${esc(route.title)}</b>
      <span class="dao-supply-tip">${esc(route.tip)}</span>
      <div class="dao-source-links">${route.actions.map((a,i)=>`<button type="button" data-get="${i}"
        title="${esc(BUILDINGS[a.item]?.name || ITEMS[a.item]?.name || a.text)}">${icon(a.item)}${esc(a.text)}</button>`).join('')}</div>`;
    for (const btn of preview.querySelectorAll('[data-get]')) {
      btn.addEventListener('click',()=>openBreakthroughSource(ui,route.actions[Number(btn.dataset.get)]));
    }
  }
  for (const btn of sourceBtns) btn.addEventListener('click',()=>focusSupply(Number(btn.dataset.supply)));
  function focusRealm(index) {
    selectSource(-1);
    const d = REALMS[index], rule = CoreOverhaul.REALM_BREAKTHROUGH_DEFS[index - 1];
    const bonus = rule?.unlockPrivilege || '引气入体，百艺皆可入道';
    preview.innerHTML = `<b>${esc(d.name)}</b><span>气血 ${d.maxHp}　灵气 ${d.maxQi}　道攻 +${d.dmgBonus}　身法 +${d.speedBonus}</span><small>${esc(bonus)}</small>`;
    for (const btn of el.querySelectorAll('[data-step]')) btn.setAttribute('aria-pressed', Number(btn.dataset.step) === index);
  }
  const missing=routes.findIndex(Boolean);
  if (missing>=0 && realm>=2) focusSupply(missing);
  else focusRealm(next ? realm + 1 : realm);
  for (const btn of el.querySelectorAll('[data-step]')) {
    btn.addEventListener('click', () => focusRealm(Number(btn.dataset.step)));
  }
  for (const lane of el.querySelectorAll('.dao-path')) {
    const show = () => { el.querySelector('.dao-advice').textContent = lane.title + '，积蓄这一脉的行功时间。'; };
    const hide = () => { el.querySelector('.dao-advice').textContent = tips; };
    lane.addEventListener('mouseenter', show);
    lane.addEventListener('focus', show);
    lane.addEventListener('mouseleave', hide);
    lane.addEventListener('blur', hide);
  }
  el.querySelector('.dao-advance')?.addEventListener('click', () => {
    g.attemptBreakthrough();
    ui.renderModal();
  });

  const kitchen = el.querySelector('.dao-kitchen');
  if (!next) {
    kitchen.innerHTML = `<div class="dao-rate"><b>肉身横渡</b>行功圆满，可徒身前往星海。</div>`;
    return el;
  }
  const stockSnapshot = new Map();
  const stock = id => {
    if (!stockSnapshot.has(id)) stockSnapshot.set(id, CoreOverhaul.accessibleUnits(g, id));
    return stockSnapshot.get(id);
  };
  const crops = Object.values(INFUSIONS).flatMap(d => d.inputs);
  const yieldByCrop = Object.fromEntries(crops.map(id => [id, stock(id) / brewCost(g, id)[id]]));
  crops.sort((a, b) => yieldByCrop[b] - yieldByCrop[a]);
  const available = r.capacity - st.queue.length;
  const slots = Array.from({ length: r.capacity }, (_, i) => {
    const d = st.queue[i];
    if (!d) return '<span class="dao-dose empty"></span>';
    const title = `${cultivationUse(d.crop).name} · ${ITEMS[d.crop].name} · 余 ${Math.ceil(d.left)} 秒`;
    return `<span class="dao-dose" title="${esc(title)}">${icon(d.crop)}</span>`;
  }).join('');
  const blend = r.dose && cultivationUse(r.dose.crop);
  const active = !blend ? '仅行功时消耗' : `${blend.name}　${Math.ceil(r.dose.left)}秒`;
  const options = crops.map(id => `<option value="${id}" ${id === ui._infusionCrop ? 'selected' : ''}>${esc(ITEMS[id].name)}　×${stock(id)}</option>`).join('');
  kitchen.innerHTML = `<div class="dao-rate"><b>随身调制</b><select class="dao-herb" aria-label="选择原料">${options}</select>
    <span>${active}</span><div class="dao-slots">${slots}</div></div>
    <div class="dao-formula"></div>`;
  const select = kitchen.querySelector('select'), formula = kitchen.querySelector('.dao-formula');
  function renderCost() {
    const crop = select.value, def = cultivationUse(crop);
    const cost = brewCost(g, crop);
    const amount = Math.min(available, ...Object.entries(cost).map(([id, n]) => Math.floor(stock(id) / n)));
    const price = Object.entries(cost).map(([id, n]) => {
      const label = `${ITEMS[id].name}　现有 ${stock(id)}，每份消耗 ${n}`;
      return `<div class="dao-ingredient ${stock(id) < n ? 'short' : ''}" title="${esc(label)}">${icon(id)}×${n}</div>`;
    }).join('');
    formula.innerHTML = `<div class="dao-recipe"><b style="color:${def.color}">${def.name}</b>　8 分钟 ×1.6<small>${def.note}</small></div>
      <div class="dao-price">${price}</div>
      <button type="button" data-brew="1" ${amount ? '' : 'disabled'}>${!available ? '已备满' : amount ? '制一份' : '缺原料'}</button>
      ${amount > 1 ? `<button type="button" data-brew="${amount}">制${amount}份</button>` : ''}`;
    for (const b of formula.querySelectorAll('[data-brew]')) b.addEventListener('click', () => {
      const count = Number(b.dataset.brew);
      const res = dispatchNetCommand(g, 'cultivation:brew', { crop, count, realm });
      if (res.ok) g.audio?.play?.('harvest');
      else g.toast?.('原料或境界已变，请重新调制。', 'warn');
      ui._infusionCrop = crop;
      ui.renderModal();
    });
  }
  select.addEventListener('change', () => { ui._infusionCrop = select.value; renderCost(); });
  renderCost();
  return el;
}

export function renderGraphicalMeridianCultivation(ui, bodyEl) {
  const g = ui.game, p = g.player;
  const shell = document.createElement('div');
  shell.className = 'v6-meridian-shell';
  shell.append(cultivationPanel(ui), hillPanel(ui));

  const daoCard = document.createElement('div');
  daoCard.className = 'v6-dao-constellation-card';
  const pts = p.daoPoints || 0;
  const branchIcons = { sword: 'flying_sword', alchemy: 'pill_qi', cyber: 'chip' };
  const artByBranch = {
    sword:['wood_sword','seal_wind','flying_sword'],
    alchemy:['pill_qi','lingzhi','peach_elixir'],
    cyber:['seal_dipper','chip','spirit_reactor'],
  };

  daoCard.innerHTML = `
    <div class="v6-meridian-card-title">
      <span>道果星脉</span>
      <span class="v6-dao-pts-pill">可用道果：<b>${pts}</b> 点</span>
    </div>
  `;

  const tracksWrap = document.createElement('div');
  tracksWrap.className = 'v6-dao-tracks';
  const daoHintBar = document.createElement('div');
  daoHintBar.className = 'v6-dao-hint-bar';
  daoHintBar.textContent = '破境、讨伐首领可得道果。悬停查看详情，点击参悟。';

  for (const br of DAO_BRANCHES) {
    const skills = DAO_SKILLS.filter(s => s.branch === br.id).sort((a, b) => a.tier - b.tier);
    const track = document.createElement('div');
    track.className = 'v6-dao-track';
    const brUrl = getPixelDataUrl(g, branchIcons[br.id] || 'science');
    track.innerHTML = `
      <div class="v6-dao-track-head" style="border-left:3px solid ${br.color}">
        ${brUrl ? `<img src="${brUrl}" alt="" draggable="false" />` : ''}
        <div>
          <b style="color:${br.color}">${ui._esc(br.name)}</b>
          <small>${ui._esc(br.desc)}</small>
        </div>
      </div>
      <div class="v6-dao-medallion-chain"></div>
    `;
    const chain = track.querySelector('.v6-dao-medallion-chain');
    skills.forEach((sk, idx) => {
      const owned = hasDaoSkill(g, sk.id);
      const reqMet = !sk.req || hasDaoSkill(g, sk.req);
      const avail = !owned && reqMet && pts >= (sk.cost || 1);

      if (idx > 0) {
        const link = document.createElement('div');
        link.className = `v6-dao-chain-link ${owned ? 'done' : reqMet ? 'ready' : ''}`;
        chain.appendChild(link);
      }

      const med = document.createElement('button');
      med.type = 'button';
      med.className = `v6-dao-medallion ${owned ? 'owned' : avail ? 'avail' : 'locked'}`;
      med.style.setProperty('--branch-col', br.color);
      const url=getPixelDataUrl(g,artByBranch[br.id]?.[idx]);
      med.title=sk.name+' · '+sk.desc;
      med.innerHTML = `
        <span class="v6-dao-orb-glyph">${url?'<img alt="" src="'+url+'">':ui._esc(sk.icon)}</span>
        <span class="v6-dao-orb-name">${ui._esc(sk.name)}</span>
        <small>${owned ? '已贯通' : avail ? '可参悟' : reqMet ? '缺道果' : '待前置'}</small>
      `;
      med.addEventListener('mouseenter', () => {
        daoHintBar.innerHTML = `<b style="color:${br.color}">【${ui._esc(br.name)} · ${ui._esc(sk.name)}】</b> ${ui._esc(sk.desc)} <span style="color:#fde68a;margin-left:8px;">${owned ? '（已永久生效）' : `（消耗 ${sk.cost} 道果点）`}</span>`;
      });
      med.addEventListener('click', () => {
        daoHintBar.innerHTML = `<b style="color:${br.color}">【${ui._esc(br.name)} · ${ui._esc(sk.name)}】</b> ${ui._esc(sk.desc)}`;
        if (!owned && reqMet) {
          if (unlockDaoSkill(g, sk.id)) ui.renderModal();
        }
      });
      chain.appendChild(med);
    });
    tracksWrap.appendChild(track);
  }

  daoCard.append(tracksWrap, daoHintBar);
  shell.appendChild(daoCard);
  bodyEl.appendChild(shell);
}

// =========================================================================
// 3. 《万妖录》图形化怪物图鉴 & Boss 图鉴（含动态精灵预览、四维属性条与完整掉落物/爆率公示！）
// =========================================================================
const TERRITORIES = {
  guardian_frost_stag: '北境 · 听雪谷', guardian_furnace_rhino: '西境 · 铸岳岭',
  guardian_hundred_eye: '东境 · 归墟道', guardian_spring_salamander: '南境 · 渡云泽',
  cavern_spider: '地底洞穴', magma_crab: '熔岩洞层', forgotten_beast: '深渊矿层',
  boss_lord: '敌方领地', boss_crystal_dragon: '地宫深处', boss_cosmic_deity: '星穹战场',
};
const BOSS_HINT = {
  slam_circle: '离开落点，提防第二次震地。', line_charge: '横移避开冲锋，引它撞墙后追击。',
  cone_breath: '向近侧绕出扇面，后撤容易留在吐息内。', ring_barrage: '沿弹幕缺口穿过，保留一次闪避。',
};
const coreForge = {boss_core_bronze:'thunder_standard',boss_core_dragon:'dragon_prism',boss_core_frost:'moon_guard'};

export function buildFullBestiaryEntries(game = null) {
  const stats = game?.player ? getPlayerStats(game) : null;
  const lootMult = stats?.ngMods?.active ? stats.ngMods.lootMult : 1;
  const list = [];
  for (const [id, def] of Object.entries({ ...ENEMY_TYPES, ...GUARDIAN_BOSS_TEMPLATES })) {
    const lore = BESTIARY_LORE?.[id] || {}, extra = EXTRA_BESTIARY_META[id] || {};
    const isBoss = Boolean(def.isBoss || def.isColossalTitan);
    const isTactical = !isBoss && Boolean(def.behavior || def.ranged);
    const table = victoryRewards({ ...def, typeId:id }, def, { lootMult });
    const dropTable = previewVictoryRewards(table,stats?.blessingMods?.lootMult || 1)
      .map(d=>({ ...d, name:ITEMS[d.itemId]?.name || d.itemId }));
    const profile = encounterPattern(id);
    const first = profile?.phase1Pool?.[0];
    const technique = FIELD_ACTS[id];
    const behaviorLabel = technique?.label || profile?.moves[first]?.label || extra.behaviorLabel
      || BEHAVIOR_LABELS[def.behavior] || (def.ranged ? '远程压制' : '近身扑击');
    const forgeId = dropTable.map(d=>coreForge[d.itemId]).find(Boolean);
    const moves = profile ? [...new Set([...profile.phase1Pool,...profile.phase2Pool])]
      .map(k=>profile.moves[k].label) : [];
    list.push({
      id, name:(def.name || lore.name || id).replace(/^【[^】]+】/,'').replace(/^太古山灵 · /,''),
      category:isBoss ? 'boss' : isTactical ? 'tactical' : 'wild', isBoss, isTitan:Boolean(def.isColossalTitan),
      hp:def.hp, dmg:def.dmg, speed:def.speed, dao:table.dao, guardian:Boolean(def.isGuardian),
      danger:lore.danger || extra.danger || (def.isColossalTitan ? 5 : isBoss ? 4 : isTactical ? 3 : 2),
      habitat:lore.habitat || extra.habitat || TERRITORIES[id] || def.biomeTag || '九州荒野',
      behaviorLabel, moves, forgeId, temperId:temperingSource(id), cast:technique?.cast,
      lore:lore.lore || extra.lore || '',
      terrainHint:extra.terrainHint, terrainMoves:extra.terrainMoves,
      weakness:technique?.hint || profile?.hint || BOSS_HINT[first] || lore.weakness || extra.weakness || '打断起手，拉开距离。',
      dropTable, essence:table.essence,
    });
  }
  const rank = {wild:0,tactical:1,boss:2};
  return list.sort((a,b)=>rank[a.category]-rank[b.category] || a.hp-b.hp);
}

// 普通战绩与世界首斩分列。每一档预览都传入实际召唤标记，按真实掉落表计算。
function invitationView(g,e,chosen,img,esc,stats) {
  const route=INVITATIONS[e.id];
  if (!route) return {row:e,html:''};
  const progress=invitationProgress(g,e.id);
  const rank=chosen??Math.min(progress,2);
  const buttons=['常规','真身','极诣'].map((title,i)=>
    `<button type="button" data-grade="${i}" aria-pressed="${rank===i}" class="${progress>i?'won':''}">
      <i aria-hidden="true">${progress>i?'◆':'◇'}</i>${title}${i?`<small>${i===1?'金丹':'化神'}</small>`:''}
    </button>`).join('');
  const q=rank?invitationQuote(g,e.id,rank):null;
  const temper=TEMPERINGS[route.weapon];
  const sigil=ITEMS[route.item].name;
  const header=`<div class="duel-select">${buttons}</div>
    <div class="duel-origin"><b>${progress?'已首斩':'首斩'}</b>${esc(route.origin)}</div>`;
  if (!q) return {row:e,html:header};
  const def=ENEMY_TYPES[e.id];
  const table=victoryRewards({...def,typeId:e.id,duelRank:rank,summonedByItem:q.item},def,
    {lootMult:stats?.ngMods?.active?stats.ngMods.lootMult:1});
  const dropTable=previewVictoryRewards(table,stats?.blessingMods?.lootMult||1)
    .map(d=>({...d,name:ITEMS[d.itemId]?.name||d.itemId}));
  const core=dropTable.find(d=>d.itemId.startsWith('boss_core_'));
  const recipe=RECIPES.find(r=>r.out?.[q.item]);
  const craft=recipe?Object.entries(recipe.in).map(([id,n])=>ITEMS[id].name+' ×'+n).join('、'):'';
  const html=header+`<div class="duel-bout">
    <div class="duel-call"><span title="${esc(craft)}">${img(q.item,sigil)}${esc(sigil)} <b>${q.stock}/1</b></span>
    <button type="button" data-invite="${rank}" ${q.reason?'disabled':''}>
      ${q.reason?esc(q.reason):'耗一件 · 邀战'+q.grade.title}
    </button></div>
    <div><b>${esc(q.move)}</b> ${esc(q.hint)}${rank===2?esc(q.master):''}</div>
    <div class="duel-prize">${core?img(core.itemId,core.name):''}<strong>灵核 ×${core?.qty}</strong>
    <span>${rank===1?'胜后可锻「'+esc(temper.title)+'」':'胜后「'+esc(temper.title)+'」追加效果'} · ${esc(rank===1?temper.result:temper.mastery)}</span></div>
    <details><summary>祭器配方及邀战地点</summary>${esc(craft)}。前往镇外十二格的荒野或地脉矿洞，联机由房主发起。每场消耗一件祭器。</details>
  </div>`;
  return {row:{...e,hp:q.hp,dmg:q.dmg,dropTable},html};
}

export function renderIllustratedBestiaryCodex(ui, bodyEl) {
  const g = ui.game, kills = g.bestiaryKills || {};
  const entries = buildFullBestiaryEntries(g);
  const esc = v=>ui._esc(String(v));
  const img = (id, alt='')=>{
    const url = getPixelDataUrl(g,id);
    return url ? `<img src="${url}" alt="${esc(alt)}" draggable="false">` : '';
  };
  const categories = [['all','万妖录'],['wild','荒野'],['tactical','精锐'],['boss','首领']];
  const shell = document.createElement('div');
  shell.className='v6-bestiary-shell';
  shell.innerHTML = `
    <div class="v6-bestiary-topbar">
      <div class="v6-bestiary-tabs" id="v6BestiaryCatTabs"></div>
      <input type="search" class="hunt-query" maxlength="36" placeholder="查妖名、栖地或掉落" aria-label="搜索妖名、栖地或掉落物">
      <span class="hunt-record">已破 ${entries.filter(e=>kills[e.id]>0).length} / ${entries.length}</span>
    </div>
    <div class="v6-bestiary-split">
      <div class="v6-bestiary-portrait-grid"></div>
      <div class="v6-bestiary-dossier"></div>
    </div>`;
  const grid=shell.querySelector('.v6-bestiary-portrait-grid');
  const dossier=shell.querySelector('.v6-bestiary-dossier');
  const search=shell.querySelector('.hunt-query');
  const bar=shell.querySelector('#v6BestiaryCatTabs');
  const fields = e=>[e.name,e.habitat,e.behaviorLabel,EQUIPMENT.weapons[e.forgeId]?.name,
    EQUIPMENT.weapons[e.temperId]?.name,TEMPERINGS[e.temperId]?.title,ITEMS[INVITATIONS[e.id]?.item]?.name,
    INVITATIONS[e.id]?.move,e.terrainMoves,ITEMS[e.essence?.rareId]?.name,...e.dropTable.map(d=>d.name)].join(' ');
  const stats=g.player?getPlayerStats(g):null;
  const show = (base,chosen)=>{
    const {row:e,html:challenge}=invitationView(g,base,chosen,img,esc,stats);
    ui._selectedBestiaryId=e.id;
    for (const btn of grid.querySelectorAll('button')) {
      const selected = btn.dataset.beast===e.id;
      btn.classList.toggle('selected',selected);
      btn.setAttribute('aria-pressed',String(selected));
    }
    const type = e.isTitan ? '太古巨神' : e.guardian ? '守境山灵' : e.isBoss ? '镇界首领' : e.category==='wild' ? '荒野妖邪' : '战术精锐';
    const meter = (k,v,max,col)=>`<div class="hunt-stat"><span>${k}</span><b>${v}</b><i style="--fill:${Math.min(100,Math.round(Math.sqrt(v/max)*100))}%;--ink:${col}"></i></div>`;
    const item = d=>`<span class="v6-drop-row${d.chancePct<100?' draw':''}" title="${esc(d.name)} · ${d.chancePct}%">
      ${img(d.itemId)}<span>${esc(d.name)}</span><strong>×${d.qty}</strong>
      <small>${d.chancePct<100 ? d.chancePct+'%' : d.tier}</small></span>`;
    const fixed=e.dropTable.filter(d=>d.chancePct===100);
    const draw=e.dropTable.filter(d=>d.chancePct<100);
    const soul=e.essence;
    const sampleQty=Math.max(1,Math.round(stats?.blessingMods?.lootMult || 1));
    const weapon = EQUIPMENT.weapons[e.forgeId], temper=TEMPERINGS[e.temperId];
    dossier.innerHTML=`
      <div class="hunt-header ${e.isBoss?'boss':''}">
        <div class="hunt-illustration">${img(e.id,e.name)}${img(e.id+'_1')}</div>
        <div class="hunt-caption">
          <small>${type} · 讨伐 ${Number(kills[e.id])||0} 次</small>
          <b>${esc(e.name)}</b>
          <span>${esc(e.habitat)}</span>
          <span class="hunt-danger" aria-label="威胁 ${e.danger} 级">${'◆'.repeat(Math.min(5,e.danger))}${'◇'.repeat(Math.max(0,5-e.danger))}</span>
        </div>
      </div>
      <div class="hunt-stats" title="图鉴基础数值，实战受难度与区域影响">
        ${meter('气血',e.hp,e.isBoss?14000:350,'#ed8471')}
        ${meter('攻击',e.dmg,100,'#ffc75d')}
        ${meter('速度',e.speed,160,'#6cdbc4')}
      </div>
      ${challenge}
      ${e.terrainMoves?`<div class="hunt-hint"><b>地势三式</b> ${esc(e.terrainMoves)}<div>${esc(e.terrainHint)}</div></div>`:''}
      <div class="hunt-hint"><b>${esc(e.behaviorLabel)}${e.cast ? ' · '+e.cast+' 秒' : ''}</b> ${esc(e.weakness)}
        ${e.moves.length ? `<div>招式 · ${e.moves.map(esc).join(' / ')}</div>` : ''}
        ${e.lore ? `<details><summary>异闻</summary>${esc(e.lore)}</details>` : ''}
      </div>
      <div class="hunt-reward-heading"><b>${soul?.shadow ? '亲战掉落' : '固定掉落'} · 100%</b>${e.dao ? '<span>道果点 +1</span>' : ''}</div>
      <div class="v6-drops-list">${fixed.map(item).join('')}</div>
      ${soul ? `<div class="hunt-fineprint">${soul.shadow?'亲战含淬魂灵石。':''}${e.id==='shadow_splitter'?'分身无掉落。':''}亲斩时道心低于${soul.threshold}，额外${soul.shadow?'':'灵石×'+sampleQty+'、'}${soul.chancePct}% 得${esc(ITEMS[soul.rareId]?.name)}×${sampleQty}。</div>` : ''}
      ${draw.length ? `<div class="hunt-reward-heading"><b>额外卷轴 · 随机一卷</b></div>
        <div class="v6-drops-list">${draw.map(item).join('')}</div>` : ''}
      ${weapon ? `<button type="button" class="hunt-forge">${img(weapon.id)}<span>灵核可铸 · <b>${esc(weapon.name)}</b></span><strong>查看配方</strong></button>` : ''}
      ${temper ? `<button type="button" class="hunt-forge hunt-temper">${img(temper.icon)}<span>锻印 · <b>${esc(temper.title)}</b></span><strong>${esc(EQUIPMENT.weapons[e.temperId].name)}</strong></button>` : ''}
      <div class="hunt-fineprint">${e.guardian ? '首斩山灵时，标有入库的材料直接收取，卷轴与沧海灵珠落地。' : '数量含当前战利品加成，额外悬赏与试炼另计。'}</div>`;
    dossier.scrollTop=0;
    for (const tab of dossier.querySelectorAll('[data-grade]')) tab.addEventListener('click',()=>show(base,+tab.dataset.grade));
    const call=dossier.querySelector('[data-invite]');
    call?.addEventListener('click',()=>{
      const out=inviteBoss(g,e.id,+call.dataset.invite);
      if (out.ok) { ui.updateHud?.(); ui.closeModal?.(); }
      else {
        if (out.reason!=='summon_failed') g.toast?.('当前无法邀战，请核对首斩、境界与祭器。','warn');
        show(base,+call.dataset.invite);
      }
    });
    dossier.querySelector('.hunt-forge:not(.hunt-temper)')?.addEventListener('click',()=>{
      ui._selectedWeaponId=weapon.id;
      ui._armoryView='all';
      ui.openModal('craft','weapons');
    });
    dossier.querySelector('.hunt-temper')?.addEventListener('click',()=>{
      ui._selectedWeaponId=e.temperId;
      ui._armoryView='temper';
      ui.openModal('craft','weapons');
    });
  };
  const redraw=()=>{
    const term=search.value.trim().toLowerCase();
    const list=entries.filter(e=>(ui._bestiaryCat==='all'||e.category===ui._bestiaryCat)&&fields(e).toLowerCase().includes(term));
    grid.replaceChildren();
    for (const btn of bar.children) {
      const active=btn.dataset.tab===ui._bestiaryCat;
      btn.classList.toggle('active',active);
      btn.setAttribute('aria-pressed',String(active));
    }
    if (!list.length) {
      grid.textContent='没有符合条件的妖物。';
      dossier.textContent='试试其他分类，或输入材料名称。';
      return;
    }
    const selected=list.find(e=>e.id===ui._selectedBestiaryId)||list[0];
    for (const e of list) {
      const card=document.createElement('button');
      card.type='button';
      card.className='v6-monster-tile '+e.category;
      card.dataset.beast=e.id;
      card.title=e.name+' · '+e.habitat;
      card.innerHTML=`<span class="hunt-counter">${kills[e.id]>0 ? '斩 '+Number(kills[e.id]) : ''}</span>
        <span class="hunt-portrait">${img(e.id)}</span><span class="v6-monster-tile-name">${esc(e.name)}</span>
        <span class="v6-monster-mini-drops">${e.dropTable.slice(0,4).map(d=>img(d.itemId,d.name)).join('')}</span>`;
      card.addEventListener('click',()=>show(e));
      grid.appendChild(card);
    }
    show(selected);
    const tile=grid.querySelector('.selected');
    if (tile) grid.scrollTop=Math.max(0,tile.offsetTop-5);
  };
  for (const [id,label] of categories) {
    const btn=document.createElement('button');
    btn.type='button';
    btn.dataset.tab=id;
    btn.textContent=label+' '+entries.filter(e=>id==='all'||e.category===id).length;
    btn.addEventListener('click',()=>{
      ui._bestiaryCat=id;
      search.value=ui._bestiaryQuery='';
      redraw();
    });
    bar.appendChild(btn);
  }
  search.addEventListener('input',()=>{ui._bestiaryQuery=search.value; redraw();});
  search.addEventListener('keydown',e=>{if(e.key!=='Escape')e.stopPropagation();});
  search.value=ui._bestiaryQuery || '';
  ui._bestiaryCat ||= 'all';
  bodyEl.appendChild(shell);
  redraw();
}
