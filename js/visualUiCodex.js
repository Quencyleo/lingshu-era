// 星轨科技、八境修持、万妖录与时代演进。
import {
  ITEMS, BUILDINGS, EQUIPMENT, TECHS, ERAS, REALMS, DAO_BRANCHES, DAO_SKILLS, ENEMY_TYPES, BESTIARY_LORE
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
    weakness: '巨神拍击前有明显蓄力震圈，切勿贪刀；集结门人火枪阵与反器材狙击/火箭筒持续轰击弱点！',
  },
  titan_sea_leviathan: {
    title: '太古巨神 · 镇海', habitat: '东海群岛 · 沧溟深渊', danger: 5,
    behaviorLabel: '怒潮涡流 · 深海吐息',
    lore: '横跨沧溟的太古玄鲸巨龙，兴风作浪掀起滔天水龙卷，鳞甲蕴含万年寒渊灵力。',
    weakness: '特斯拉链式雷暴炮与电浆武器对其潮湿鳞甲极具杀伤力；注意横向规避高压水柱扫射。',
  },
  titan_magma_colossus: {
    title: '太古巨神 · 焚天', habitat: '赤煞火山口 · 熔岩地心', danger: 5,
    behaviorLabel: '地火喷发 · 熔核护甲',
    lore: '由地心玄武岩与万载地火凝聚的不灭熔岩泰坦，每踏一步皆留炽热火海，是锻造神兵仙金的终极试炼。',
    weakness: '绝对零度急冻射线与寒霜词条可显著压制其熔核高温；切忌站在熔岩裂纹带内硬扛！',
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
    if (info.done) {
      actionBtnsHtml = '<button type="button" class="btn-secondary" disabled>已悟透掌握</button>';
    } else if (!info.reqsMet) {
      actionBtnsHtml = '<button type="button" class="btn-secondary" disabled>前置星轨未悟透</button>';
    } else if (info.active) {
      if (!info.hasBench) {
        actionBtnsHtml = `<button type="button" class="btn-primary btn-gold" id="v6BuildReqBenchBtn">去营造【${ui._esc(info.reqBench.name)}】</button>`;
      } else {
        actionBtnsHtml = `<button type="button" class="btn-primary btn-gold" id="v6GotoBenchStudyBtn">前往【${ui._esc(info.reqBench.name)}】亲自研习</button>`;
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
            需设施：${ui._esc(info.reqBench.name)}${info.hasBench ? (info.hasPoweredBench ? '（已就绪）' : '（待通电）') : '（尚未建造）'}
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
          ${info.done ? '星轨已悟透' : info.active ? (info.hasBench ? '门人研习中 · 掌门可按 [F] 加速' : '等待建造对应研究台') : '选定后需在研究台实景研习'}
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
    dock.querySelector('#v6BuildReqBenchBtn')?.addEventListener('click', () => {
      const reqId = info.reqBench.id;
      const bDef = BUILDINGS[reqId];
      if (bDef?.reqTech && !g._devGodMode && !g.hasTech?.(bDef.reqTech)) {
        const reqTName = TECHS.find(x => x.id === bDef.reqTech)?.name || bDef.reqTech;
        g.toast?.(`需先悟透前置科技【${reqTName}】方可解锁建造【${info.reqBench.name}】！`, 'warn');
        return;
      }
      g.activeBlueprint = null;
      g.blueprintCaptureBox = null;
      g.buildSelection = reqId;
      ui.closeModal();
      g.audio?.play?.('click');
      g.toast?.(`已选定建造【${info.reqBench.name}】，左键放置在营地平地后即可由门人或掌门按 [F] 研习！`, 'good');
    });
    dock.querySelector('#v6GotoBenchStudyBtn')?.addEventListener('click', () => {
      const benches = ResearchSystem.findBuiltResearchBenches(g, info.reqBench.tier);
      if (benches.length > 0) {
        const b0 = benches[0];
        if (g.player && g.activeLayer === 'surface') {
          g.player.x = (b0.tx + 0.5) * 32;
          g.player.y = (b0.ty + 1.1) * 32;
          if (g.camera) { g.camera.x = g.player.x; g.camera.y = g.player.y; }
          ResearchSystem.startPlayerResearchAtBench(g, b0.tx, b0.ty);
        }
        ui.closeModal();
      }
    });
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
  const materials = req.pillars.slice(1).map(m => {
    const ids = m.req?.anyOf || (m.req ? [m.req.id] : null);
    const key = ids?.find(id => CoreOverhaul.accessibleUnits(g, id)) || ids?.[0] ||
      (m.kind === 'building' ? next.building.anyOf[0] : m.kind === 'wealth' ? 'credits' : 'grand_warehouse');
    const title = ids ? ids.map(id => `${ITEMS[id]?.name} ×${CoreOverhaul.accessibleUnits(g, id)}`).join(' / ') + '，破境时消耗'
      : m.kind === 'building' ? next.building.anyOf.map(id => BUILDINGS[id]?.name).filter(Boolean).join(' / ') + '，建成任一'
      : m.kind === 'wealth' ? '宗门资产与灵石币，不扣除' : '宗门现有建筑总数';
    const name = ids ? m.label.replace(/ ×\d+$/, '') : m.kind === 'building' ? next.building.label :
      m.kind === 'wealth' ? '宗门估值' : '建筑总数';
    return `<div class="dao-need ${m.ok ? 'met' : ''}" title="${esc(title)}">
      ${icon(key)}<span>${esc(name)}</span><b>${esc(m.detail)}</b></div>`;
  }).join('');
  const lanes = Object.entries(DISCIPLINES).map(([key, def]) => {
    const left = Math.ceil(st.pulses[key]);
    return `<div class="dao-path" tabindex="0" title="${def.hint}" style="--lane:${def.tone};--time:${left / r.limit * 100}%">
      ${icon(def.icon)}<span><b>${def.name}</b><i></i></span><small>${left ? left + '秒' : '未启'}</small></div>`;
  }).join('');
  const flow = !next ? '已至绝巅' : pct === 100 ? '修为已满' : r.rate ? `+${r.rate.toFixed(2)} / 秒` : '尚未行功';
  const tips = pct >= 100 ? '修为已满，药力保留到下一境。' : r.vigor < 1 ? '饥饿或重伤影响行功，先休养补给。'
    : r.lanes ? '同时点亮多脉，可叠加行功速度。' : '收割、动工、迎敌或探路，皆可行功。';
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
      <div class="dao-meter" style="--progress:${pct}%" title="修为 ${pct}% · ${gains}"><i></i>${positions}</div>
      ${next ? `<div class="dao-req">${materials}</div>` : ''}
      <div class="dao-rate"><b>百艺行功</b><strong>${flow}</strong><span>宗门 ×${mult.sectMult.toFixed(2)}　灵膳 ×${mult.mealMult.toFixed(2)}　药力 ×${r.boost.toFixed(2)}</span></div>
      <div class="dao-paths">${lanes}</div>
      <div class="dao-advice">${tips}</div>
      <div class="dao-kitchen"></div>
    </div>`;
  const preview = el.querySelector('.dao-preview');
  function focusRealm(index) {
    const d = REALMS[index], rule = CoreOverhaul.REALM_BREAKTHROUGH_DEFS[index - 1];
    const bonus = rule?.unlockPrivilege || '引气入体，百艺皆可入道';
    preview.innerHTML = `<b>${esc(d.name)}</b><span>气血 ${d.maxHp}　灵气 ${d.maxQi}　道攻 +${d.dmgBonus}　身法 +${d.speedBonus}</span><small>${esc(bonus)}</small>`;
    for (const btn of el.querySelectorAll('[data-step]')) btn.setAttribute('aria-pressed', Number(btn.dataset.step) === index);
  }
  focusRealm(next ? realm + 1 : realm);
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
  shell.appendChild(cultivationPanel(ui));

  const daoCard = document.createElement('div');
  daoCard.className = 'v6-dao-constellation-card';
  const pts = p.daoPoints || 0;
  const branchIcons = { sword: 'flying_sword', alchemy: 'pill_qi', cyber: 'chip' };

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
      med.innerHTML = `
        <span class="v6-dao-orb-glyph">${ui._esc(sk.icon)}</span>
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
function buildFullBestiaryEntries() {
  const list = [];
  for (const [id, def] of Object.entries(ENEMY_TYPES || {})) {
    if (!def || typeof def !== 'object') continue;
    const lore = BESTIARY_LORE?.[id] || {};
    const extra = EXTRA_BESTIARY_META[id] || {};
    const isBoss = !!(def.isBoss || def.isColossalTitan || id.startsWith('boss_') || id.startsWith('titan_'));
    const isTactical = !isBoss && !!(def.behavior || def.ranged);
    const danger = lore.danger || extra.danger || (def.isColossalTitan ? 5 : isBoss ? 4 : isTactical ? 3 : 2);
    const behaviorLabel = extra.behaviorLabel
      || (def.behavior && BEHAVIOR_LABELS[def.behavior])
      || (isBoss ? '首领二阶段狂暴 · 领域预警技' : def.ranged ? '远程灵弹压制' : '近身扑击围猎');

    // 计算公开透明的掉落表（每一项包含 itemId、数量区间、精确公示爆率 %！）
    const rawLoot = Array.isArray(def.loot) ? def.loot : [];
    const dropTable = rawLoot.map(([itemId, qty], idx) => {
      const itemDef = ITEMS[itemId];
      const isCore = itemId.startsWith('boss_core') || itemId.startsWith('scroll_') || itemId === 'dragon_scale' || itemId === 'mech_core' || itemId === 'void_crystal';
      const chancePct = isBoss
        ? (isCore || itemId === 'credits' || itemId === 'spirit_stone' ? 100 : 85)
        : (idx === 0 || itemId === 'credits' ? 100 : idx === 1 ? 70 : 45);
      return {
        itemId,
        name: itemDef?.name || itemId,
        qty: Math.max(1, Number(qty) || 1),
        chancePct,
        tier: chancePct === 100 ? '必掉' : chancePct >= 70 ? '常见' : '稀有',
      };
    });

    list.push({
      id,
      name: def.name || lore.name || id,
      title: lore.title || extra.title || (def.isColossalTitan ? '太古巨神' : isBoss ? '镇界首领' : isTactical ? '战术精锐' : '荒野妖邪'),
      category: isBoss ? 'boss' : isTactical ? 'tactical' : 'wild',
      isBoss,
      isTitan: !!def.isColossalTitan,
      hp: def.hp || 100,
      dmg: def.dmg || 15,
      def: def.def || (isBoss ? 18 : 0),
      speed: def.speed || 80,
      cult: def.cult || 20,
      danger,
      habitat: lore.habitat || extra.habitat || def.biomeTag || '九州外域荒野',
      behaviorLabel,
      lore: lore.lore || extra.lore || '盘踞于灵脉险地的凶戾生灵，击败后可夺取其灵核与随身遗珍。',
      weakness: lore.weakness || extra.weakness || '留意其抬手预警动作，结合高阶火器或破甲法宝拉扯击破。',
      dropTable,
      color: def.color || (isBoss ? '#f59e0b' : '#38bdf8'),
    });
  }
  // 排序：普通妖魔 -> 战术精锐 -> 镇界 Boss -> 太古巨神
  const catRank = { wild: 0, tactical: 1, boss: 2 };
  list.sort((a, b) => (catRank[a.category] - catRank[b.category]) || (a.hp - b.hp));
  return list;
}

export function renderIllustratedBestiaryCodex(ui, bodyEl) {
  const g = ui.game;
  const entries = buildFullBestiaryEntries();
  const killsMap = g.bestiaryKills || {};
  const huntedKinds = entries.filter(e => (killsMap[e.id] || 0) > 0).length;
  const totalKills = Object.values(killsMap).reduce((s, n) => s + (Number(n) || 0), 0);

  if (!ui._bestiaryCat) ui._bestiaryCat = 'all';
  const filtered = entries.filter(e => {
    if (ui._bestiaryCat === 'boss') return e.category === 'boss';
    if (ui._bestiaryCat === 'tactical') return e.category === 'tactical';
    if (ui._bestiaryCat === 'wild') return e.category === 'wild';
    return true;
  });
  if (!ui._selectedBestiaryId || !filtered.some(e => e.id === ui._selectedBestiaryId)) {
    ui._selectedBestiaryId = (filtered[0] || entries[0])?.id;
  }

  const shell = document.createElement('div');
  shell.className = 'v6-bestiary-shell';

  // 顶部分类导航条（明确区分荒野妖魔、战术精锐、首领与巨神 Boss 图鉴！）
  const header = document.createElement('div');
  header.className = 'v6-bestiary-topbar';
  const cats = [
    ['all', `万妖总录 (${entries.length})`],
    ['wild', `荒野妖邪 (${entries.filter(x => x.category === 'wild').length})`],
    ['tactical', `战术精锐 (${entries.filter(x => x.category === 'tactical').length})`],
    ['boss', `首领与巨神 Boss (${entries.filter(x => x.category === 'boss').length})`],
  ];
  header.innerHTML = `
    <div class="v6-bestiary-tabs" id="v6BestiaryCatTabs"></div>
    <div class="v6-bestiary-summary">
      已讨伐解锁战绩 <b style="color:#facc15">${huntedKinds}/${entries.length}</b> 种 · 累计斩妖 <b style="color:#38f9d7">${totalKills}</b> · <span style="color:#86efac">全掉落爆率已公开公示</span>
    </div>
  `;
  const tabHost = header.querySelector('#v6BestiaryCatTabs');
  for (const [cid, clbl] of cats) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `btn-sm ${ui._bestiaryCat === cid ? 'btn-primary btn-gold' : 'btn-secondary'}`;
    b.textContent = clbl;
    b.addEventListener('click', () => {
      ui._bestiaryCat = cid;
      g.audio?.play?.('click');
      ui.renderModal();
    });
    tabHost.appendChild(b);
  }
  shell.appendChild(header);

  // 主体双栏：左侧像素立绘肖像矩阵 + 右侧动态怪物舞台、四维属性条与战利品爆率公示表
  const split = document.createElement('div');
  split.className = 'v6-bestiary-split';

  const grid = document.createElement('div');
  grid.className = 'v6-bestiary-portrait-grid';

  const dossier = document.createElement('div');
  dossier.className = 'v6-bestiary-dossier';

  const drawMonsterStageCanvas = (canvas, entry) => {
    if (!canvas || !entry) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // 栖息地氛围渐变舞台 + 法阵底座
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.55, 10, w * 0.5, h * 0.55, 66);
    grad.addColorStop(0, entry.isBoss ? 'rgba(245,158,11,0.32)' : 'rgba(56,189,248,0.24)');
    grad.addColorStop(1, 'rgba(9,14,24,0.95)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 地面投影阵环
    ctx.strokeStyle = entry.isBoss ? 'rgba(250,204,21,0.55)' : 'rgba(56,249,215,0.38)';
    ctx.lineWidth = entry.isBoss ? 2 : 1.4;
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.78, entry.isBoss ? 44 : 34, 11, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.78, 26, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    const spr = g.sprites?.units?.[entry.id] || g.sprites?.enemies?.[entry.id];
    if (spr) {
      const scale = entry.isTitan ? 2.3 : entry.isBoss ? 2.15 : 2.1;
      const dw = Math.min(w - 14, Math.round((spr.width || 32) * scale));
      const dh = Math.min(h - 18, Math.round((spr.height || 32) * scale));
      ctx.drawImage(spr, Math.round((w - dw) * 0.5), Math.round(h * 0.78 - dh + 4), dw, dh);
    }
  };

  const renderDossier = (entryId) => {
    const e = entries.find(x => x.id === entryId) || filtered[0] || entries[0];
    if (!e) return;
    const kills = Math.max(0, Math.floor(killsMap[e.id] || 0));
    const stars = '◆'.repeat(Math.max(1, Math.min(5, e.danger))) + '◇'.repeat(Math.max(0, 5 - e.danger));
    const hpPct = Math.min(100, Math.round((Math.log10(Math.max(10, e.hp)) / Math.log10(14000)) * 100));
    const atkPct = Math.min(100, Math.round((e.dmg / 90) * 100));
    const defPct = Math.min(100, Math.round(((e.def || 0) / 28) * 100));
    const spdPct = Math.min(100, Math.round((e.speed / 135) * 100));

    const dropsHtml = e.dropTable.length > 0 ? e.dropTable.map(d => {
      const icoUrl = getPixelDataUrl(g, d.itemId);
      const barCol = d.chancePct === 100 ? '#facc15' : d.chancePct >= 70 ? '#38f9d7' : '#c084fc';
      return `
        <div class="v6-drop-row">
          <div class="v6-drop-ico">
            ${icoUrl ? `<img src="${icoUrl}" alt="" draggable="false" />` : '<span>宝</span>'}
          </div>
          <div class="v6-drop-info">
            <div class="v6-drop-name-line">
              <b>${ui._esc(d.name)}</b>
              <span class="v6-drop-qty">×${d.qty}</span>
              <span class="v6-drop-pct" style="color:${barCol}">${d.chancePct}% · ${d.tier}</span>
            </div>
            <div class="v6-drop-prob-track">
              <div class="v6-drop-prob-fill" style="width:${d.chancePct}%;background:${barCol}"></div>
            </div>
          </div>
        </div>
      `;
    }).join('') : '<div class="cz-muted">暂无记录掉落物</div>';

    dossier.innerHTML = `
      <div class="v6-dossier-hero">
        <canvas id="v6BestiaryStageCanvas" width="128" height="128" class="v6-dossier-canvas ${e.isBoss ? 'boss' : ''}"></canvas>
        <div class="v6-dossier-head-meta">
          <div class="v6-dossier-title-row">
            <span class="v6-cat-chip ${e.category}">${e.isTitan ? '太古巨神' : e.isBoss ? '首领 Boss' : e.category === 'tactical' ? '战术精锐' : '荒野妖邪'}</span>
            <b>${ui._esc(e.name)}</b>
          </div>
          <div class="v6-dossier-sub-row">
            <span style="color:#facc15;letter-spacing:1px;">威胁 ${stars}</span>
            <span>讨伐战绩：<b>${kills}</b> 次</span>
            <span>道行修为：<b style="color:#c084fc">+${e.cult}</b></span>
          </div>
          <div class="v6-habitat-pill">出没疆域：${ui._esc(e.habitat)}</div>
          <div class="v6-skill-badge-box">
            <span>招牌机制：<b>${ui._esc(e.behaviorLabel)}</b></span>
          </div>
        </div>
      </div>

      <div class="v6-stat-bars-grid">
        <div class="v6-stat-bar-item">
          <div class="v6-stat-lbl"><span>气血上限 HP</span><b>${e.hp}</b></div>
          <div class="v6-stat-track"><div style="width:${hpPct}%;background:#ef4444"></div></div>
        </div>
        <div class="v6-stat-bar-item">
          <div class="v6-stat-lbl"><span>凶煞攻击 ATK</span><b>${e.dmg}</b></div>
          <div class="v6-stat-track"><div style="width:${atkPct}%;background:#f97316"></div></div>
        </div>
        <div class="v6-stat-bar-item">
          <div class="v6-stat-lbl"><span>鳞甲减伤 DEF</span><b>${e.def}</b></div>
          <div class="v6-stat-track"><div style="width:${Math.max(6, defPct)}%;background:#94a3b8"></div></div>
        </div>
        <div class="v6-stat-bar-item">
          <div class="v6-stat-lbl"><span>机动移速 SPD</span><b>${e.speed}</b></div>
          <div class="v6-stat-track"><div style="width:${spdPct}%;background:#38bdf8"></div></div>
        </div>
      </div>

      <div class="v6-counterplay-card">
        <div style="color:#fde68a;font-weight:700;margin-bottom:3px;">破敌要诀 · 生态志异</div>
        <div style="color:#cbd5e1;font-size:11.5px;line-height:1.45;">${ui._esc(e.weakness)}</div>
        <div style="color:#94a3b8;font-size:11px;margin-top:4px;">${ui._esc(e.lore)}</div>
      </div>

      <div class="v6-loot-section">
        <div class="v6-loot-head">
          <b>战利品与掉落概率公示 (${e.dropTable.length} 项)</b>
          <small>击杀掉落实体物资至地面，可拾取入囊或归仓</small>
        </div>
        <div class="v6-drops-list">${dropsHtml}</div>
      </div>
    `;
    drawMonsterStageCanvas(dossier.querySelector('#v6BestiaryStageCanvas'), e);
  };

  const cardEls = new Map();
  for (const e of filtered) {
    const kills = Math.max(0, Math.floor(killsMap[e.id] || 0));
    const sprUrl = getPixelDataUrl(g, e.id) || g.sprites?.getUnitDataUrl?.(e.id) || '';
    const card = document.createElement('div');
    card.className = `v6-monster-tile ${e.isBoss ? 'boss' : ''} ${ui._selectedBestiaryId === e.id ? 'selected' : ''}`;
    card.dataset.enemyId = e.id;
    const miniDrops = e.dropTable.slice(0, 3).map(d => {
      const u = getPixelDataUrl(g, d.itemId);
      return u ? `<img src="${u}" title="${ui._esc(d.name)} ×${d.qty} (${d.chancePct}%)" alt="" draggable="false" />` : '';
    }).join('');
    card.innerHTML = `
      <div class="v6-monster-tile-top">
        <span class="v6-monster-danger">${'◆'.repeat(Math.min(5, e.danger))}</span>
        <span class="v6-monster-kills ${kills > 0 ? 'hunted' : ''}">${kills > 0 ? `斩 ${kills}` : '公示'}</span>
      </div>
      <div class="v6-monster-portrait-frame">
        ${sprUrl ? `<img src="${sprUrl}" alt="" draggable="false" />` : ''}
      </div>
      <div class="v6-monster-tile-name">${ui._esc(e.name.replace(/^【[^】]+】/, ''))}</div>
      <div class="v6-monster-mini-drops">${miniDrops}</div>
    `;
    card.addEventListener('click', () => {
      ui._selectedBestiaryId = e.id;
      for (const [id, el] of cardEls.entries()) el.classList.toggle('selected', id === e.id);
      renderDossier(e.id);
    });
    cardEls.set(e.id, card);
    grid.appendChild(card);
  }

  split.append(grid, dossier);
  shell.appendChild(split);
  renderDossier(ui._selectedBestiaryId);
  bodyEl.appendChild(shell);
}
