// 统一天工星盘图形化 UI 引擎 (Unified Celestial Star-Astrolabe & Prestige Hero UI)
// 全面统一 [U] 尊享角色纸娃娃殿堂 · [B] 营造星盘库 · [I] 锻造神兵坊 · [K] 文明演进/宗门国策/万象供奉/功业录 · [P] 军团/房间室温/天机叙事者
// 零纯文字方框堆砌，零 Emoji，零外部商业名称，100% 遵循 Tier-0 CoreRegistry 架构边界！

import * as Config from './config.js';
import { buildingThumbnail } from './landscapeArt.js';
import { accessibleUnits, spendPersonalGoods, medicineReadout } from './coreOverhaul.js';
import { getRealmForm } from './duelRealm.js';
import { SHOOTING_ARTS } from './duelArms.js';
import { ALL_TEMPERINGS as TEMPERINGS, temperQuote, temperWeapon } from './duelForge.js';
import { drawTechniqueLesson } from './armoryArt.js';
import {
  ITEMS, BUILDINGS, EQUIPMENT, RECIPES, TECHS, ERAS, POLICIES, REALMS,
  ARMY_UNITS, BEAST_SPECIES, DAO_SKILLS, TILE_SIZE,
  ITEM_CATEGORY_ORDER, ITEM_CATEGORY_META, getRecipeCategory,
} from './config.js';
import * as Strategy from './strategy.js';
import { togglePolicy, evaluateTutorial } from './strategy.js';
import * as Entities from './entities.js';
import { createDisciple, createSiegeUnit, triggerBreakthrough } from './entities.js';
import * as Factory from './factory.js';
import * as Armory from './armory.js';
import * as SandboxFusion from './sandboxFusion.js';
import * as ArtisanMachines from './artisanMachines.js';
import { PASTORAL_DISH_BUFFS } from './pastoralCatalog.js';
import { getUltimateQuestStatus } from './landmarks.js';
import * as ColonySim from './colonySim.js';
import * as ResearchSystem from './researchSystem.js';
import * as CoreRegistry from './coreRegistry.js';
import * as CharAppearance from './characterAppearance.js';
import * as Achievements from './achievements.js';
import { getPortraitDataUrl } from './portraits.js';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

const POLICY_EMBLEMS = Object.freeze({
  farming_first: 'rice',
  industrial_rush: 'assembler',
  martial_dao: 'steel_sword',
  dao_resonance: 'spirit_stone',
  mercantile: 'credits',
  iron_bastion: 'arrow_turret',
});

const ERA_EMBLEMS = Object.freeze([
  'campfire',
  'sprinkler',
  'drill',
  'assembler',
  'spirit_reactor',
  'void_dimension_blade',
]);

const STORYTELLER_EMBLEMS = Object.freeze({
  peaceful_keeper: 'rice',
  classic_chronicler: 'academy',
  chaos_weaver: 'spirit_reactor',
});

function pxUrl(game, key) {
  if (!game?.sprites || !key) return '';
  if (BUILDINGS[key]) {
    const image = buildingThumbnail(game, key);
    if (image) return image;
  }
  if (!game._v600IconUrlCache) game._v600IconUrlCache = {};
  if (game._v600IconUrlCache[key] !== undefined) return game._v600IconUrlCache[key];
  const src = game.sprites.buildings?.[key]
    || game.sprites.items?.[key]
    || game.sprites.beasts?.[key]
    || game.sprites.units?.[key]
    || game.sprites.crops?.[key]?.[3]
    || (BEAST_SPECIES[key] ? (game.sprites.beasts?.spirit_stag || game.sprites.units?.spirit_stag) : null)
    || null;
  let url = '';
  if (src && typeof src.toDataURL === 'function') {
    try { url = src.toDataURL(); } catch (_) { url = ''; }
  } else if (typeof game.sprites.getItemDataUrl === 'function') {
    try { url = game.sprites.getItemDataUrl(key) || ''; } catch (_) { url = ''; }
  }
  game._v600IconUrlCache[key] = url;
  return url;
}

function makeStarfieldSvg(w, h, count = 44) {
  let circles = '';
  for (let i = 0; i < count; i++) {
    const sx = ((i * 157 + 31) % Math.max(40, w - 20)) + 10;
    const sy = ((i * 89 + 23) % Math.max(40, h - 20)) + 10;
    const r = i % 6 === 0 ? '1.7' : '1.0';
    const col = i % 7 === 0 ? 'rgba(250,204,21,0.42)' : 'rgba(148,163,184,0.26)';
    circles += `<circle cx="${sx}" cy="${sy}" r="${r}" fill="${col}"/>`;
  }
  return circles;
}

function quoteArmory(game, eq) {
  const cost = { ...eq.cost };
  if (cost.leather && !cost.beast_leather) {
    const remainder = Math.max(0,cost.leather-accessibleUnits(game,'leather'));
    if (remainder) {
      cost.beast_leather = remainder;
      cost.leather -= remainder;
      if (!cost.leather) delete cost.leather;
    }
  }
  const stock = Object.fromEntries(Object.keys(cost).map(id=>[id,accessibleUnits(game,id)]));
  const owned = game.ownedEquip?.includes(eq.id);
  const locked = !owned && !game._devGodMode && eq.reqTech && !game.hasTech?.(eq.reqTech);
  const canForge = !owned && !locked && Object.entries(cost).every(([id,n])=>stock[id]>=n);
  return { cost, stock, owned, locked, canForge };
}

// 装备和携带材料均为角色私有；调用方只能指定装备，品类、成本与解锁全部在执行时复核。
CoreRegistry.registerNetCommand('armory:forge_equip', {
  actorLocal:true, allowWhilePaused:true, source:'visualUiOverhaul',
  executeHost(game, { id }) {
    const groups = [['weapon',EQUIPMENT.weapons],['armor',EQUIPMENT.armors],['relic',EQUIPMENT.relics]];
    const entry = groups.find(([,list])=>Object.hasOwn(list,id));
    if (!entry || !game.player || !Array.isArray(game.ownedEquip)) return {ok:false,reason:'invalid_equipment'};
    const [slot,list]=entry, eq=list[id], quote=quoteArmory(game,eq);
    if (quote.locked) return {ok:false,reason:'tech_locked'};
    if (!quote.owned) {
      if (!quote.canForge || !spendPersonalGoods(game,quote.cost)) return {ok:false,reason:'materials'};
      game.ownedEquip.push(eq.id);
      game.stats ||= {};
      game.stats.craftsDone=(game.stats.craftsDone||0)+1;
    }
    if (slot==='weapon' && typeof game.selectAndEquipWeapon==='function') game.selectAndEquipWeapon(eq.id);
    else game.player[slot]=eq.id;
    game.syncBackpack?.();
    return { ok:true, id:eq.id, forged:!quote.owned };
  }
});

function temperPanel(ui,g,q) {
  if (!q) return '';
  const icon=pxUrl(g,q.icon);
  const learned=q.reason==='already_tempered';
  const source=Config.ENEMY_TYPES[q.source].name.replace(/^【[^】]+】/,'');
  const prices=q.reason==='weapon_required' || learned ? '' : Object.entries(q.cost).map(([id,n])=>{
    const url=pxUrl(g,id), name=ui._esc(ITEMS[id].name), have=q.stock[id];
    return `<span class="v6-unlock-pill ${have>=n?'ok':'lack'}" title="${name} · ${have}/${n}">
      ${url?`<img src="${url}" alt="${name}" title="${name}">`:name}<b>${have}/${n}</b></span>`;
  }).join('');
  return `<div class="v6-dock-unlock-strip" style="align-items:center;color:#c5d8db">
    ${icon?`<img src="${icon}" alt="" width="19" height="19" style="image-rendering:pixelated">`:''}
    <b style="color:${learned?'#7eefc7':'#ffd793'}">${learned?'已锻':'锻印'} · ${ui._esc(q.title)}</b>
    <span>${ui._esc(q.result)}</span>
    ${q.mastery?`<span style="color:${q.mastered?'#7eefc7':'#cba6f3'}">${q.mastered?'极诣已成':'极诣'} · ${ui._esc(q.mastery)}</span>`:''}
    ${learned && (!q.mastery || q.mastered)?'':`<button class="armory-source temper-source" type="button">${q.mastery?'邀战':'寻材'} · ${ui._esc(source)}</button>`}
    ${prices}
  </div>`;
}

function armoryFilter(ui, game, entries, shell, nodes, stage, selectedKey, renderDock) {
  const filter=document.createElement('div');
  filter.className='armory-filter';
  const modes=[['all','全部'],['owned','已藏'],['ready','可锻'],['temper','锻印'],['shoot','射术'],['melee','近战'],['ranged','远射'],['magic','御术'],['free','无消耗']];
  const listFor = key=>entries.filter(e=>{
    if (key==='all') return true;
    if (key==='owned') return game.ownedEquip?.includes(e.id);
    if (key==='ready') return quoteArmory(game,e).canForge;
    if (key==='temper') return Object.hasOwn(TEMPERINGS,e.id);
    if (key==='shoot') return Object.hasOwn(SHOOTING_ARTS,e.id);
    if (key==='free') return !e.ammo && !e.qiCost && !e.batteryCost;
    return e.type===key;
  });
  const activate = key=>{
    const ids=new Set(listFor(key).map(e=>e.id));
    if (!ids.size) return key==='all' ? undefined : activate('all');
    ui._armoryView=key;
    shell.dataset.filter=key;
    for (const btn of filter.children) {
      btn.classList.toggle('active',btn.dataset.mode===key);
      btn.setAttribute('aria-pressed',String(btn.dataset.mode===key));
    }
    const selected=ids.has(ui[selectedKey]) ? ui[selectedKey] : ids.values().next().value;
    ui[selectedKey]=selected;
    for (const [id,node] of nodes) {
      node.hidden=!ids.has(id);
      node.classList.toggle('selected',id===selected);
    }
    renderDock(selected);
    const node=nodes.get(selected);
    if (node) {
      stage.scrollTop=Math.max(0,node.offsetTop-stage.offsetTop-28);
      stage.scrollLeft=Math.max(0,node.offsetLeft-stage.offsetLeft-(stage.clientWidth-node.clientWidth)/2);
    }
  };
  for (const [key,label] of modes) {
    const btn=document.createElement('button');
    btn.type='button';
    const n=listFor(key).length;
    btn.textContent=label+' '+n;
    btn.disabled=n===0;
    btn.dataset.mode=key;
    btn.addEventListener('click',()=>activate(key));
    filter.appendChild(btn);
  }
  shell.insertBefore(filter,stage);
  activate(ui._armoryView||'all');
}

function costPillsHtml(ui, g, costObj, available = null) {
  const entries = Object.entries(costObj || {});
  if (entries.length === 0) return '<span class="v6-unlock-pill">免耗材</span>';
  return entries.map(([k, v]) => {
    const have = available ? available(k) : Math.floor(Number(g.inv?.[k]) || 0);
    const ok = have >= v;
    const u = pxUrl(g, k);
    const nm = ITEMS[k]?.name || k;
    return `<span class="v6-unlock-pill ${ok ? 'ok' : 'lack'}" title="${ui._esc(nm)}：拥有 ${have} / 需要 ${v}">
      ${u ? `<img src="${u}" alt="" draggable="false" />` : ''}
      <span>${ui._esc(nm)} <b class="mono">${have}/${v}</b></span>
    </span>`;
  }).join('');
}

function canAffordCost(g, costObj) {
  for (const [k, v] of Object.entries(costObj || {})) {
    if ((Number(g.inv?.[k]) || 0) < v) return false;
  }
  return true;
}

// =========================================================================
// 1. [U] 尊享角色 · 个人属性纸娃娃神殿（经典网游级动态立绘台 + 8 神槽环绕 + 战力金徽 + 六维雷达）
// =========================================================================
export function renderPrestigeCharacterSheet(ui, bodyEl) {
  const g = ui.game;
  const p = g?.player;
  if (!p || !bodyEl) {
    if (bodyEl) bodyEl.innerHTML = '<div class="cz-empty">尚未入世，暂无个人属性</div>';
    return;
  }

  let st = null;
  try { st = Entities.getPlayerStats(g); } catch (_) { st = null; }
  const fus = st?.fusionMods || SandboxFusion.getFusionStatModifiers?.(g) || {};
  const past = st?.pastoralMods || ArtisanMachines.getActivePastoralBuffModifiers?.(g) || {};
  const W = EQUIPMENT?.weapons || {};
  const A = EQUIPMENT?.armors || {};
  const R = EQUIPMENT?.relics || {};

  const wDef = st?.weapon || W[p.weapon] || W.wood_sword || { id: 'wood_sword', name: '桃木灵剑', dmg: 12, range: 64 };
  const aDef = st?.armor || A[p.armor] || A.cloth_robe || { id: 'cloth_robe', name: '青云布袍', def: 2, hpBonus: 0 };
  const rDef = p.relic ? (R[p.relic] || null) : null;
  const mountBeast = p.mountId ? (g.beasts || []).find(b => b && b.id === p.mountId) : null;
  const mountSp = mountBeast ? BEAST_SPECIES[mountBeast.speciesId || mountBeast.species] : null;

  const maxIdx = Math.max(0, (REALMS?.length || 1) - 1);
  const realmIdx = Math.max(0, Math.min(maxIdx, Math.floor(Number(p.realm) || 0)));
  const realm = REALMS[realmIdx] || REALMS[0];
  const isMaxRealm = realmIdx >= maxIdx;
  const cultCur = Math.floor(Number(p.cult) || 0);
  const cultReq = Math.max(1, Number(realm.reqCult) || 1);
  const cultPct = isMaxRealm ? 100 : Math.min(100, Math.round((cultCur / cultReq) * 100));

  const dmgVal = Math.round(Number(st?.dmg ?? (wDef.dmg || 12) + (realm.dmgBonus || 0)));
  const defVal = Math.round(Number(st?.def ?? (aDef.def || 0)));
  const maxHp = Math.max(1, Math.round(Number(st?.maxHp ?? p.maxHp ?? 120)));
  const maxQi = Math.max(1, Math.round(Number(st?.maxQi ?? p.maxQi ?? 100)));
  const spdVal = Math.round(Number(st?.speed ?? (165 + (realm.speedBonus || 0))));
  const critPct = Math.round((Number(st?.critChance ?? 0.08) + Number(fus?.critBonus || 0)) * 100);
  const critMult = Number(st?.critMult ?? (1.6 + (fus?.critDmgBonus || 0))).toFixed(2);
  const cultMult = Number(st?.cultMult ?? 1).toFixed(2);

  // 综合战力评估 (Combat Power)
  const eqTitle = Achievements.getAchievementTitle?.(g) || null;
  const bionicsCount = Array.isArray(g.anatomy?.implants) ? g.anatomy.implants.length : 0;
  const daoCount = Array.isArray(p.daoSkills) ? p.daoSkills.length : 0;
  const combatPower = Math.round(
    dmgVal * 14 + defVal * 26 + maxHp * 1.4 + maxQi * 1.1 + spdVal * 2.2
    + critPct * 18 + realmIdx * 320 + daoCount * 160 + bionicsCount * 220
  );

  // 4-方向预览状态
  const DIRS = [
    { id: 'south', label: '南·正' },
    { id: 'east', label: '东·侧' },
    { id: 'north', label: '北·背' },
    { id: 'west', label: '西·侧' },
  ];
  if (!ui._profileFacingDir) ui._profileFacingDir = 'south';

  const getRarityInfo = (equipId) => {
    if (!equipId || typeof Config.getEquipAffixInfo !== 'function') return { cls: 'common', name: '凡品', color: '#94a3b8', mult: 1 };
    const info = Config.getEquipAffixInfo(g, equipId);
    if (!info) return { cls: 'common', name: '凡品', color: '#94a3b8', mult: 1 };
    return {
      cls: ['spirit', 'immortal', 'primordial'].includes(info.rarity) ? info.rarity : 'common',
      name: info.rarityDef?.name || '凡品',
      color: info.rarityDef?.color || '#cbd5e1',
      affix: info.affixDef?.name || '',
      affixDesc: info.affixDef?.desc || '',
      mult: Number(info.bonusMult || info.rarityDef?.mult || 1),
    };
  };

  const wRar = getRarityInfo(wDef?.id);
  const aRar = getRarityInfo(aDef?.id);
  const rRar = getRarityInfo(rDef?.id);

  const pickTier = SandboxFusion.getToolTier?.(g, 'tool_pick') || 1;
  const axeTier = SandboxFusion.getToolTier?.(g, 'tool_axe') || 1;
  const hoeTier = SandboxFusion.getToolTier?.(g, 'tool_hoe') || 1;
  const pickRune = g.sandboxFusion?.toolRunes?.tool_pick || '';
  const axeRune = g.sandboxFusion?.toolRunes?.tool_axe || '';
  const hoeRune = g.sandboxFusion?.toolRunes?.tool_hoe || '';
  const RUNE_CN = { fortune: '鸿运', efficiency: '神速', mending: '聚灵' };

  const leftSlots = [
    {
      slotName: '主手神兵', iconKey: wDef.id, name: wDef.name, rar: wRar.cls, badge: `攻 ${dmgVal}`,
      detail: `${wRar.name}${wRar.affix ? ` · ${wRar.affix}` : ''} · 射程 ${wDef.range || 64}`,
      action: () => ui.openModal('craft', 'weapons'),
    },
    {
      slotName: '护身宝甲', iconKey: aDef.id, name: aDef.name, rar: aRar.cls, badge: `防 ${aDef.def || 0}`,
      detail: `${aRar.name}${aRar.affix ? ` · ${aRar.affix}` : ''} · 气血 +${aDef.hpBonus || 0}`,
      action: () => ui.openModal('craft', 'armors'),
    },
    {
      slotName: '本命法宝', iconKey: rDef?.id || '', name: rDef?.name || '未佩法宝', rar: rDef ? rRar.cls : 'empty',
      badge: rDef ? '法宝' : '空槽',
      detail: rDef ? (rDef.desc || '护体本命灵宝') : '前往锻造坊炼制本命法宝',
      action: () => ui.openModal('craft', 'armors'),
    },
    {
      slotName: '灵兽坐骑', iconKey: mountBeast ? ((mountBeast.speciesId && BEAST_SPECIES[mountBeast.speciesId] ? mountBeast.speciesId : null) || (mountBeast.species && BEAST_SPECIES[mountBeast.species] ? mountBeast.species : null) || 'spirit_stag') : '',
      name: mountBeast ? (mountBeast.name || mountSp?.name || '坐骑') : '徒步御行',
      rar: mountBeast ? 'spirit' : 'empty', badge: mountBeast ? '骑乘' : '空槽',
      detail: mountBeast ? `${mountSp?.name || '灵兽'} · 移速加成生效中` : '驯服灵兽后可在门人灵兽页骑乘',
      action: () => ui.openModal('colony', 'beasts'),
    },
  ];

  const rightSlots = [
    {
      slotName: '开山灵镐', iconKey: `tool_pick_t${Math.min(3, pickTier - 1)}`, name: `灵镐 · ${pickTier}阶`,
      rar: pickTier >= 3 ? 'immortal' : pickTier === 2 ? 'spirit' : 'common', badge: `T${pickTier}`,
      detail: pickRune ? `符文：${RUNE_CN[pickRune] || pickRune}` : '点击前往淬炼熔合升级范围',
      action: () => ui.openModal('craft', 'tools_fusion'),
    },
    {
      slotName: '伐木神斧', iconKey: `tool_axe_t${Math.min(3, axeTier - 1)}`, name: `灵斧 · ${axeTier}阶`,
      rar: axeTier >= 3 ? 'immortal' : axeTier === 2 ? 'spirit' : 'common', badge: `T${axeTier}`,
      detail: axeRune ? `符文：${RUNE_CN[axeRune] || axeRune}` : '点击前往淬炼熔合升级范围',
      action: () => ui.openModal('craft', 'tools_fusion'),
    },
    {
      slotName: '灵田玉锄', iconKey: `tool_hoe_t${Math.min(3, hoeTier - 1)}`, name: `灵锄 · ${hoeTier}阶`,
      rar: hoeTier >= 3 ? 'immortal' : hoeTier === 2 ? 'spirit' : 'common', badge: `T${hoeTier}`,
      detail: hoeRune ? `符文：${RUNE_CN[hoeRune] || hoeRune}` : '点击前往淬炼熔合升级耕幅',
      action: () => ui.openModal('craft', 'tools_fusion'),
    },
    {
      slotName: '丹田义体', iconKey: bionicsCount > 0 ? 'chip' : 'pill_qi',
      name: bionicsCount > 0 ? `已装 ${bionicsCount} 件义体` : '纯天然灵体',
      rar: bionicsCount >= 3 ? 'primordial' : bionicsCount > 0 ? 'spirit' : 'common',
      badge: `${bionicsCount} 嵌`,
      detail: bionicsCount > 0 ? '点击管理五部位义体与经脉伤势' : '解锁赛博本草后可植入强力仿生义体',
      action: () => ui.openModal('craft', 'anatomy'),
    },
  ];

  // 六维战斗雷达坐标 (6 轴：攻击 / 防御 / 气血 / 身法 / 暴击 / 灵力)
  const radarAxes = [
    { label: '攻击', pct: Math.min(1, dmgVal / 140) },
    { label: '防御', pct: Math.min(1, defVal / 45) },
    { label: '气血', pct: Math.min(1, maxHp / 900) },
    { label: '身法', pct: Math.min(1, spdVal / 280) },
    { label: '暴击', pct: Math.min(1, critPct / 65) },
    { label: '灵力', pct: Math.min(1, maxQi / 600) },
  ];
  const rCx = 110, rCy = 98, rMax = 66;
  const polyPts = (scale) => radarAxes.map((ax, i) => {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / 6;
    const rr = rMax * scale * Math.max(0.16, ax.pct);
    return `${(rCx + Math.cos(a) * rr).toFixed(1)},${(rCy + Math.sin(a) * rr).toFixed(1)}`;
  }).join(' ');
  const hexRing = (scale) => radarAxes.map((_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / 6;
    return `${(rCx + Math.cos(a) * rMax * scale).toFixed(1)},${(rCy + Math.sin(a) * rMax * scale).toFixed(1)}`;
  }).join(' ');
  const radarSpokes = radarAxes.map((_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / 6;
    return `<line x1="${rCx}" y1="${rCy}" x2="${(rCx + Math.cos(a) * rMax).toFixed(1)}" y2="${(rCy + Math.sin(a) * rMax).toFixed(1)}" stroke="rgba(148,163,184,0.22)" stroke-width="1" stroke-dasharray="2,2"/>`;
  }).join('');
  const radarDots = radarAxes.map((ax, i) => {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / 6;
    const rr = rMax * Math.max(0.16, ax.pct);
    return `<circle cx="${(rCx + Math.cos(a) * rr).toFixed(1)}" cy="${(rCy + Math.sin(a) * rr).toFixed(1)}" r="3.3" fill="#38f9d7" stroke="#fef08a" stroke-width="1"/>`;
  }).join('');
  const radarLabels = radarAxes.map((ax, i) => {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / 6;
    const lx = rCx + Math.cos(a) * (rMax + 19);
    const ly = rCy + Math.sin(a) * (rMax + 16) + 4;
    return `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" fill="#e2e8f0" font-size="11.2" font-weight="700">${ax.label}</text>`;
  }).join('');

  // 四维圆环进度 (气血 / 灵气 / 饱食 / 道心)
  const vitals = [
    { lbl: '气血', cur: Math.round(p.hp || 0), max: maxHp, col: '#ef4444' },
    { lbl: '灵气', cur: Math.round(p.qi || 0), max: maxQi, col: '#38f9d7' },
    { lbl: '饱食', cur: Math.round(p.hunger ?? 100), max: 100, col: '#f59e0b' },
    { lbl: '道心', cur: Math.round(p.sanity ?? 100), max: 100, col: '#c084fc' },
  ];
  const vCirc = 2 * Math.PI * 22;

  // 生效增益与已悟道果徽章集合
  const activeMedallions = [];
  for (const skId of (p.daoSkills || [])) {
    const sk = DAO_SKILLS.find(x => x.id === skId);
    if (sk) activeMedallions.push({ kind: 'dao', label: sk.name, glyph: sk.icon, desc: sk.desc, col: '#38f9d7' });
  }
  for (const pid of (g.activePolicies || [])) {
    const pol = POLICIES.find(x => x.id === pid);
    if (pol) activeMedallions.push({ kind: 'policy', label: pol.name, icon: POLICY_EMBLEMS[pid], desc: pol.desc, col: '#facc15' });
  }
  for (const buff of (past?.activeBuffs || [])) {
    activeMedallions.push({ kind: 'buff', label: buff.name, icon: buff.itemId || 'rice', desc: `${buff.desc || '仙膳祝福'}（余 ${Math.round(buff.remainingSec || 0)}s）`, col: '#4ade80' });
  }

  const shell = document.createElement('div');
  shell.className = 'v6-hero-shell';

  const heroAvatarUrl = typeof CharAppearance.getCharacterPortraitDataUrl === 'function'
    ? CharAppearance.getCharacterPortraitDataUrl(p, { dir: 'south' })
    : (getPortraitDataUrl?.('player') || '');

  // 1) 顶部尊享掌门金徽条
  const topBar = document.createElement('div');
  topBar.className = 'v6-astrolabe-topbar v6-hero-crest-bar';
  topBar.innerHTML = `
    <div class="v6-hero-id-group">
      ${heroAvatarUrl ? `<div class="v6-hero-avatar-orb"><img src="${heroAvatarUrl}" alt="" draggable="false" /></div>` : ''}
      <div class="v6-hero-realm-crest">${ui._esc(realm.name)}</div>
      <div class="v6-hero-name-block">
        <div class="v6-hero-name-line">
          <b>${ui._esc(p.name || '掌门')}</b>
          ${eqTitle ? `<span class="v6-title-banner">「${ui._esc(eqTitle.title)}」</span>` : ''}
          <span class="v6-sect-pill">${ui._esc(g.sectName || '太初天工宗')} · 第 ${realmIdx + 1}/${maxIdx + 1} 重天</span>
        </div>
        <div class="v6-hero-cult-strip">
          <span>周天修为 <b class="mono">${cultCur}</b>${isMaxRealm ? '（飞升圆满）' : ` / ${cultReq} (${cultPct}%)`}</span>
          <div class="v6-mini-xp-bar"><i style="width:${cultPct}%"></i></div>
          <span style="color:#fde68a">道果点 <b class="mono">${Math.floor(p.daoPoints || 0)}</b></span>
        </div>
      </div>
    </div>
    <div class="v6-hero-cp-group">
      <div class="v6-cp-emblem" title="由攻防气血、灵力、暴击、境界、道果与义体综合评定">
        <small>综合战力</small>
        <b class="mono">${combatPower.toLocaleString()}</b>
      </div>
      <div class="v6-hero-quick-acts">
        <button type="button" class="btn-primary btn-sm btn-gold" id="v6HeroBreakBtn">周天破境</button>
        <button type="button" class="btn-secondary btn-sm" id="v6HeroForgeBtn">神兵淬炼</button>
      </div>
    </div>
  `;
  topBar.querySelector('#v6HeroBreakBtn')?.addEventListener('click', () => ui.openModal('tech', 'dao'));
  topBar.querySelector('#v6HeroForgeBtn')?.addEventListener('click', () => ui.openModal('craft', 'weapons'));
  shell.appendChild(topBar);

  // 2) 主体左右双殿：左【纸娃娃神台 + 8 神槽环绕 + 四维圆环】 | 右【六维战力雷达 + 英雄属性铭牌 + 生效神通徽章】
  const mainGrid = document.createElement('div');
  mainGrid.className = 'v6-hero-main-grid';

  // --- 左侧：纸娃娃神台 ---
  const shrine = document.createElement('div');
  shrine.className = 'v6-hero-shrine';

  const makeSlotHtml = (sl, side, idx) => {
    const u = sl.iconKey ? pxUrl(g, sl.iconKey) : '';
    return `
      <button type="button" class="v6-paperdoll-slot rar-${sl.rar}" data-pd-side="${side}" data-pd-idx="${idx}" title="${ui._esc(sl.slotName)} · ${ui._esc(sl.name)}：${ui._esc(sl.detail)}">
        <span class="v6-pd-slot-cat">${ui._esc(sl.slotName)}</span>
        <div class="v6-pd-slot-frame">
          ${u ? `<img src="${u}" alt="" draggable="false" />` : `<span class="v6-pd-empty-glyph">${ui._esc(sl.slotName.slice(0, 1))}</span>`}
          <span class="v6-pd-slot-badge">${ui._esc(sl.badge)}</span>
        </div>
        <div class="v6-pd-slot-lbl">${ui._esc(sl.name)}</div>
      </button>
    `;
  };

  shrine.innerHTML = `
    <div class="v6-paperdoll-stage">
      <svg class="v6-pd-tether-svg" viewBox="0 0 460 330" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M 88 46 Q 150 48 182 110 M 88 122 Q 145 124 176 142 M 88 198 Q 145 194 176 168 M 88 274 Q 150 264 184 198" fill="none" stroke="rgba(250,204,21,0.28)" stroke-width="1.3" stroke-dasharray="4,4"/>
        <path d="M 372 46 Q 310 48 278 110 M 372 122 Q 315 124 284 142 M 372 198 Q 315 194 284 168 M 372 274 Q 310 264 276 198" fill="none" stroke="rgba(56,249,215,0.28)" stroke-width="1.3" stroke-dasharray="4,4"/>
      </svg>
      <div class="v6-pd-col">${leftSlots.map((s, i) => makeSlotHtml(s, 'L', i)).join('')}</div>
      <div class="v6-pd-center">
        <div class="v6-pd-aura-backdrop">
          <svg class="v6-pd-pedestal-svg" viewBox="0 0 180 210" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <radialGradient id="v6HeroAura" cx="50%" cy="48%" r="50%">
                <stop offset="0%" stop-color="#38f9d7" stop-opacity="0.28"/>
                <stop offset="55%" stop-color="#facc15" stop-opacity="0.12"/>
                <stop offset="100%" stop-color="#070c16" stop-opacity="0"/>
              </radialGradient>
            </defs>
            <circle cx="90" cy="96" r="82" fill="url(#v6HeroAura)"/>
            <circle cx="90" cy="96" r="68" fill="none" stroke="rgba(250,204,21,0.22)" stroke-width="1.2" stroke-dasharray="6,6"/>
            <ellipse cx="90" cy="176" rx="64" ry="18" fill="rgba(250,204,21,0.14)" stroke="rgba(250,204,21,0.62)" stroke-width="1.6"/>
            <ellipse cx="90" cy="176" rx="46" ry="12" fill="rgba(56,249,215,0.16)" stroke="rgba(56,249,215,0.68)" stroke-width="1.2" stroke-dasharray="5,4"/>
          </svg>
          <canvas id="v6HeroDollCanvas" width="160" height="184" class="v6-pd-canvas"></canvas>
        </div>
        <div class="v6-pd-turn-bar">
          ${DIRS.map(d => `<button type="button" class="v6-turn-btn ${ui._profileFacingDir === d.id ? 'active' : ''}" data-turn-dir="${d.id}">${d.label}</button>`).join('')}
          <button type="button" class="v6-turn-btn v6-turn-mode ${ui._profileDollMode === 'portrait' ? 'active' : ''}" id="v6PdModeToggle">${ui._profileDollMode === 'portrait' ? '切·全身像' : '切·星绘像'}</button>
        </div>
        <div id="v6PdTooltipStrip" class="v6-pd-tooltip-strip">点击左右任意神槽即可快速换装、锻造或灵火淬炼</div>
      </div>
      <div class="v6-pd-col">${rightSlots.map((s, i) => makeSlotHtml(s, 'R', i)).join('')}</div>
    </div>
    <div class="v6-hero-vitals-row">
      ${vitals.map(v => {
        const pct = Math.max(0, Math.min(100, Math.round((v.cur / Math.max(1, v.max)) * 100)));
        const off = (vCirc * (1 - pct / 100)).toFixed(1);
        return `
          <div class="v6-vital-orb-card">
            <svg width="54" height="54" viewBox="0 0 54 54">
              <circle cx="27" cy="27" r="22" fill="rgba(10,16,28,0.9)" stroke="rgba(148,163,184,0.2)" stroke-width="4.5"/>
              <circle cx="27" cy="27" r="22" fill="none" stroke="${v.col}" stroke-width="4.5" stroke-linecap="round"
                      stroke-dasharray="${vCirc.toFixed(1)}" stroke-dashoffset="${off}" transform="rotate(-90 27 27)"/>
            </svg>
            <div class="v6-vital-orb-info">
              <span>${v.lbl}</span>
              <b class="mono" style="color:${v.col}">${v.cur}/${v.max}</b>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;

  // 绘制实时 4 方向高密角色纸娃娃（原生 64×80 四向全身小人 & 128×128 四向宋韵星绘无缝切换）
  const drawHeroDoll = () => {
    const cvs = shrine.querySelector('#v6HeroDollCanvas');
    if (!cvs) return;
    const ctx = cvs.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, cvs.width, cvs.height);
    const dir = ui._profileFacingDir || 'south';
    const mode = ui._profileDollMode || 'chibi';
    let drawn = false;
    try {
      CharAppearance.ensureEntityAppearance?.(p);
      if (mode === 'portrait' && typeof CharAppearance.getCharacterPortraitCanvas === 'function') {
        const pCvs = CharAppearance.getCharacterPortraitCanvas(p, { dir });
        if (pCvs) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(80, 92, 62, 0, Math.PI * 2);
          ctx.clip();
          ctx.drawImage(pCvs, 16, 28, 128, 128);
          ctx.restore();
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(80, 92, 62, 0, Math.PI * 2);
          ctx.stroke();
          drawn = true;
        }
      } else if (typeof CharAppearance.getCharacterMapSprite === 'function') {
        const spr = CharAppearance.getCharacterMapSprite(p, 0, { dir });
        if (spr) {
          // 64×80 精确 2× 整数像素缩放为 128×160，脚踏金色八卦星台！
          const dw = 128, dh = 160;
          ctx.drawImage(spr, Math.round((cvs.width - dw) * 0.5), 14, dw, dh);
          drawn = true;
        }
      }
    } catch (_) {}
    if (!drawn) {
      const fallback = g.sprites?.units?.player || g.sprites?.player;
      if (fallback) {
        const dw = 96, dh = 128;
        ctx.drawImage(fallback, Math.round((cvs.width - dw) * 0.5), 32, dw, dh);
        drawn = true;
      }
    }
    if (!drawn && heroAvatarUrl) {
      const img = new Image();
      img.onload = () => {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, 16, 28, 128, 128);
      };
      img.src = heroAvatarUrl;
    }
  };
  drawHeroDoll();

  const tipEl = shrine.querySelector('#v6PdTooltipStrip');
  shrine.querySelectorAll('[data-pd-side]').forEach(btn => {
    const side = btn.getAttribute('data-pd-side');
    const idx = Number(btn.getAttribute('data-pd-idx'));
    const sl = side === 'L' ? leftSlots[idx] : rightSlots[idx];
    if (!sl) return;
    btn.addEventListener('mouseenter', () => {
      if (tipEl) tipEl.innerHTML = `<b style="color:#fde68a">[${ui._esc(sl.slotName)}] ${ui._esc(sl.name)}</b> · ${ui._esc(sl.detail)}`;
    });
    btn.addEventListener('click', () => sl.action?.());
  });
  shrine.querySelectorAll('[data-turn-dir]').forEach(btn => {
    btn.addEventListener('click', () => {
      ui._profileFacingDir = btn.getAttribute('data-turn-dir') || 'south';
      shrine.querySelectorAll('[data-turn-dir]').forEach(b => b.classList.toggle('active', b === btn));
      drawHeroDoll();
    });
  });
  shrine.querySelector('#v6PdModeToggle')?.addEventListener('click', (e) => {
    ui._profileDollMode = ui._profileDollMode === 'portrait' ? 'chibi' : 'portrait';
    e.currentTarget.textContent = ui._profileDollMode === 'portrait' ? '切·全身像' : '切·星绘像';
    e.currentTarget.classList.toggle('active', ui._profileDollMode === 'portrait');
    drawHeroDoll();
  });

  // --- 右侧：六维战力雷达 + 英雄属性条 + 生效神通徽章 + 一键配装 ---
  const telem = document.createElement('div');
  telem.className = 'v6-hero-telemetry';

  const heroStats = [
    { name: '综合攻击 ATK', val: `${dmgVal}`, pct: Math.min(100, Math.round((dmgVal / 140) * 100)), col: '#f97316' },
    { name: '护体防御 DEF', val: `${defVal}`, pct: Math.min(100, Math.round((defVal / 45) * 100)), col: '#38bdf8' },
    { name: '会心暴击 CRIT', val: `${critPct}% · ×${critMult}`, pct: Math.min(100, Math.round((critPct / 65) * 100)), col: '#facc15' },
    { name: '御风身法 SPD', val: `${spdVal}`, pct: Math.min(100, Math.round((spdVal / 280) * 100)), col: '#38f9d7' },
    { name: '悟道倍率 CULT', val: `×${cultMult}`, pct: Math.min(100, Math.round((Number(cultMult) / 3) * 100)), col: '#c084fc' },
    { name: '穿戴品阶 BONUS', val: `${wRar.name} · ${aRar.name}`, pct: wRar.cls === 'primordial' ? 100 : wRar.cls === 'immortal' ? 78 : wRar.cls === 'spirit' ? 54 : 28, col: wRar.color },
  ];

  telem.innerHTML = `
    <div class="v6-hero-radar-box">
      <div class="v6-meridian-card-title">
        <span>六维战力星图</span>
        <span style="font-size:11px;color:#94a3b8">装备 / 境界 / 道果实时汇总</span>
      </div>
      <div class="v6-hero-radar-split">
        <svg class="v6-hex-radar-svg" viewBox="0 0 220 198" xmlns="http://www.w3.org/2000/svg">
          <polygon points="${hexRing(1)}" fill="rgba(15,23,42,0.78)" stroke="rgba(250,204,21,0.34)" stroke-width="1.2"/>
          <polygon points="${hexRing(0.66)}" fill="none" stroke="rgba(148,163,184,0.2)" stroke-width="1"/>
          <polygon points="${hexRing(0.33)}" fill="none" stroke="rgba(148,163,184,0.16)" stroke-width="1"/>
          ${radarSpokes}
          <polygon points="${polyPts(1)}" fill="rgba(56,249,215,0.24)" stroke="#38f9d7" stroke-width="2"/>
          ${radarDots}
          ${radarLabels}
        </svg>
        <div class="v6-hero-stat-list">
          ${heroStats.map(hs => `
            <div class="v6-stat-bar-item">
              <div class="v6-stat-lbl"><span>${hs.name}</span><b style="color:${hs.col}">${ui._esc(hs.val)}</b></div>
              <div class="v6-stat-track"><div style="width:${Math.max(8, hs.pct)}%;background:${hs.col}"></div></div>
            </div>
          `).join('')}
        </div>
      </div>
    </div>

    <div class="v6-hero-medallions-box">
      <div class="v6-meridian-card-title">
        <span>已激活神通 · 国策 · 仙膳星印 (${activeMedallions.length})</span>
      </div>
      <div class="v6-hero-buff-orbs">
        ${activeMedallions.length > 0 ? activeMedallions.slice(0, 12).map(m => {
          const u = m.icon ? pxUrl(g, m.icon) : '';
          return `<div class="v6-buff-medallion" style="border-color:${m.col}" title="${ui._esc(m.label)}：${ui._esc(m.desc)}">
            ${u ? `<img src="${u}" alt="" draggable="false" />` : `<span style="color:${m.col}">${ui._esc(m.glyph || '道')}</span>`}
            <small>${ui._esc(m.label.slice(0, 4))}</small>
          </div>`;
        }).join('') : '<div class="v6-empty-hint">参悟道果神通、颁布宗门国策或享用灵膳后，星印将在此亮起。</div>'}
      </div>
    </div>
  `;

  if (typeof ui._createLoadoutBar === 'function') {
    const lb = ui._createLoadoutBar();
    lb.style.marginTop = 'auto';
    telem.appendChild(lb);
  }

  mainGrid.append(shrine, telem);
  shell.appendChild(mainGrid);
  bodyEl.appendChild(shell);
}

// =========================================================================
// 2. [B] 营造天工星盘库（圆形高密建筑徽章 + 顶部电网/捷径条 + 底部建筑检视舱）
// =========================================================================
export function renderGraphicalBuildVault(ui, bodyEl, tab) {
  const g = ui.game;
  const tp = g.factoryThroughput || { deliveredPerMin: 0, activeMachines: 0, droneCount: 0 };
  const list = Object.values(BUILDINGS).filter(b => {
    if (b.hostileOnly || b.legacyOnly) return false;
    if (b.minUnlock && !g._devGodMode && !g.isUnlocked?.(b.minUnlock)) return false;
    return tab === 'survival' ? (b.cat === 'basic' || b.cat === 'survival' || b.cat === 'farming') : b.cat === tab;
  });

  if (!ui._selectedBuildId || !list.some(b => b.id === ui._selectedBuildId)) {
    ui._selectedBuildId = list[0]?.id || null;
  }

  const shell = document.createElement('div');
  shell.className = 'v6-constellation-shell';

  // 顶部星盘状态与快捷工具条（把旧版 4 条文字大框压缩成 1 条清爽星盘条！）
  const topBar = document.createElement('div');
  topBar.className = 'v6-astrolabe-topbar';
  const genKw = Number((Number(g.power?.gen) || 0).toFixed(1));
  const useKw = Number((Number(g.power?.use) || 0).toFixed(1));
  const powerWarn = useKw > genKw;

  topBar.innerHTML = `
    <div class="v6-astro-era-pill">
      <span class="v6-astro-orb"></span>
      <span>营造设施：<b>${list.length}</b> 项</span>
      <span class="v6-astro-progress" style="${powerWarn ? 'color:#fb923c;border-color:rgba(251,146,60,0.45)' : ''}">电网 ${genKw}/${useKw} kW</span>
      ${tab === 'factory' ? `<span class="v6-astro-progress">入库 ${Math.round(tp.deliveredPerMin || 0)}/分 · 机器 ${tp.activeMachines || 0}</span>` : ''}
    </div>
    <div class="v6-astro-legend" id="v6BuildQuickTools">
      <button type="button" class="btn-secondary btn-sm" id="v6BuildZoneBtn">划区 [Z]</button>
      <button type="button" class="btn-danger btn-sm" id="v6BuildDemolishBtn">拆除工具</button>
    </div>
  `;
  topBar.querySelector('#v6BuildZoneBtn')?.addEventListener('click', () => {
    ui.closeModal();
    g.setZoneTool?.('growing');
  });
  topBar.querySelector('#v6BuildDemolishBtn')?.addEventListener('click', () => {
    g.activeBlueprint = null;
    g.blueprintCaptureBox = null;
    g.buildSelection = '__demolish__';
    ui.closeModal();
    g.toast?.('已进入拆除模式：左键点击我方建筑即可拆除并返还一半材料', 'warn');
  });

  // 产线页签一键产线模组紧凑捷径
  const toolsRight = topBar.querySelector('#v6BuildQuickTools');
  if (tab === 'factory') {
    for (const st of Object.values(Factory.FACTORY_STAMPS || {})) {
      const locked = !g._devGodMode && st.reqTech && !g.hasTech?.(st.reqTech);
      const sb = document.createElement('button');
      sb.type = 'button';
      sb.className = 'btn-secondary btn-sm';
      sb.style.opacity = locked ? '0.55' : '1';
      sb.textContent = st.name;
      sb.title = st.desc || st.name;
      sb.addEventListener('click', () => {
        if (locked) {
          const rn = TECHS.find(t => t.id === st.reqTech)?.name || st.reqTech;
          g.toast?.(`需先研习科技【${rn}】方可铺设【${st.name}】`, 'warn');
          return;
        }
        g.activeBlueprint = null;
        g.blueprintCaptureBox = null;
        g.buildSelection = `__stamp__:${st.id}`;
        ui.closeModal();
        g.toast?.(`已选定一键模组【${st.name}】，左键落地整条产线！`, 'good');
      });
      toolsRight.insertBefore(sb, toolsRight.firstChild);
    }
  }
  shell.appendChild(topBar);

  // 特殊功能紧凑条（城防护山大阵控制保留在顶部折叠态，不占满屏）
  if (tab === 'defense' && typeof ui._createFormationControlBox === 'function') {
    const fBox = ui._createFormationControlBox();
    if (fBox) shell.appendChild(fBox);
  }

  // 主星盘徽章画廊
  const stage = document.createElement('div');
  stage.className = 'v6-medallion-vault-stage';

  const dock = document.createElement('div');
  dock.className = 'v6-tech-inspector-dock';

  const pickBuilding = (b) => {
    const locked = !g._devGodMode && b.reqTech && !g.hasTech?.(b.reqTech);
    if (locked) {
      const rn = TECHS.find(t => t.id === b.reqTech)?.name || b.reqTech;
      g.toast?.(`需先在研究台研习科技【${rn}】！`, 'warn');
      return;
    }
    g.activeBlueprint = null;
    g.blueprintCaptureBox = null;
    g.buildSelection = b.id;
    ui.closeModal();
    g.audio?.play?.('click');
    g.toast?.(`已选择营造【${b.name}】，左键放置在地图上，按 R/T 旋转，右键取消`, 'good');
  };

  const renderDock = (bid) => {
    const b = list.find(x => x.id === bid) || list[0];
    if (!b) return;
    const locked = !g._devGodMode && b.reqTech && !g.hasTech?.(b.reqTech);
    const reqName = b.reqTech ? (TECHS.find(t => t.id === b.reqTech)?.name || b.reqTech) : '';
    const afford = canAffordCost(g, b.cost);
    const sizeW = Math.max(1, Math.floor(Number(b.sizeW) || 1));
    const sizeH = Math.max(1, Math.floor(Number(b.sizeH) || 1));
    const u = pxUrl(g, b.id);
    const tags = [`${sizeW}×${sizeH} 格`];
    if (b.powerGen) tags.push(`发电 +${b.powerGen}W`);
    if (b.powerUse) tags.push(`耗电 ${b.powerUse}W`);
    if (b.hp) tags.push(`耐久 ${b.hp}`);
    if (b.dmg) tags.push(`火力 ${b.dmg}`);
    if (b.isResearchBench) tags.push(`${b.researchTier}阶研究台`);

    dock.innerHTML = `
      <div class="v6-dock-emblem ${locked ? 'locked' : afford ? 'avail' : 'done'}">
        ${u ? `<img src="${u}" alt="" draggable="false" />` : `<span>${ui._esc(b.icon || '建')}</span>`}
      </div>
      <div class="v6-dock-main">
        <div class="v6-dock-title-row">
          <b>${ui._esc(b.name)}</b>
          ${tags.map(t => `<span class="v6-dock-era-tag">${ui._esc(t)}</span>`).join('')}
          ${locked ? `<span class="v6-dock-bench-req lack">需科技：${ui._esc(reqName)}</span>` : ''}
        </div>
        <div class="v6-dock-desc">${ui._esc(b.desc || '宗门基础营造设施')}</div>
        <div class="v6-dock-unlock-strip">${costPillsHtml(ui, g, b.cost)}</div>
      </div>
      <div class="v6-dock-action">
        <div class="v6-dock-cost ${locked ? 'lack' : afford ? 'ok' : 'lack'}">
          ${locked ? '科技尚未悟透' : afford ? '建材齐备 · 双击徽章直选' : '部分建材不足'}
        </div>
        <button type="button" class="${!locked ? 'btn-primary btn-gold' : 'btn-secondary'}" id="v6BuildPickBtn" ${locked ? 'disabled' : ''}>
          ${locked ? `需【${ui._esc(reqName)}】` : '选定营造'}
        </button>
      </div>
    `;
    dock.querySelector('#v6BuildPickBtn')?.addEventListener('click', () => pickBuilding(b));
  };

  const orbEls = new Map();
  for (const b of list) {
    const locked = !g._devGodMode && b.reqTech && !g.hasTech?.(b.reqTech);
    const afford = !locked && canAffordCost(g, b.cost);
    const u = pxUrl(g, b.id);
    const sizeW = Math.max(1, Math.floor(Number(b.sizeW) || 1));
    const sizeH = Math.max(1, Math.floor(Number(b.sizeH) || 1));
    const rimBadge = b.isResearchBench ? `T${b.researchTier}研` : b.powerGen ? `+${b.powerGen}W` : (sizeW > 1 || sizeH > 1) ? `${sizeW}×${sizeH}` : b.dmg ? `攻${b.dmg}` : `${b.hp || 100}`;
    const matKeys = Object.keys(b.cost || {}).slice(0, 3);

    const node = document.createElement('div');
    node.className = `v6-vault-orb ${locked ? 'locked' : afford ? 'ready' : 'available'} ${ui._selectedBuildId === b.id ? 'selected' : ''}`;
    node.innerHTML = `
      <div class="v6-star-medallion">
        <div class="v6-star-ring"></div>
        ${u ? `<img class="v6-star-icon" src="${u}" alt="" draggable="false" />` : `<span class="v6-star-glyph">${ui._esc(b.icon || '建')}</span>`}
        <span class="v6-star-cost-badge">${ui._esc(rimBadge)}</span>
      </div>
      <div class="v6-star-label">${ui._esc(b.name)}</div>
      <div class="v6-star-mini-unlocks">
        ${matKeys.map(k => {
          const mu = pxUrl(g, k);
          return mu ? `<img src="${mu}" title="${ui._esc(ITEMS[k]?.name || k)} ×${b.cost[k]}" alt="" draggable="false" />` : '';
        }).join('')}
      </div>
    `;
    node.addEventListener('mouseenter', () => renderDock(b.id));
    node.addEventListener('click', () => {
      const again = ui._selectedBuildId === b.id;
      ui._selectedBuildId = b.id;
      for (const [id, el] of orbEls.entries()) el.classList.toggle('selected', id === b.id);
      renderDock(b.id);
      if (again && !locked) pickBuilding(b);
    });
    orbEls.set(b.id, node);
    stage.appendChild(node);
  }

  shell.append(stage, dock);
  if (ui._selectedBuildId) renderDock(ui._selectedBuildId);
  bodyEl.appendChild(shell);
}

// =========================================================================
// 3. [I] 锻造与炼丹星盘坊（合成 / 武器 / 护甲与法宝 / 丹药服用）
// =========================================================================
export function renderGraphicalCraftForge(ui, bodyEl, tab) {
  const g = ui.game;
  const shell = document.createElement('div');
  shell.className = 'v6-constellation-shell';

  if (tab === 'recipes') {
    const favSet = new Set(Array.isArray(g.favoriteRecipes) ? g.favoriteRecipes : []);
    const supply = SandboxFusion.recipePreview(g);
    const maximum = new Map();
    const maxBatchOf = r => {
      if (!maximum.has(r)) maximum.set(r,supply.maxBatch(r));
      return maximum.get(r);
    };
    const recipeReason = reason => ({
      slots_full:'行囊缺空格', weight_full:'行囊超重', warehouse_full:'仓容不足', craft_pending:'上批成品正在交付',
      host_only:'请由掌门主持炼制', insufficient_stock:supply.field ? '随身原料不足' : '原料不足',
    })[reason] || '未能成炉，材料已保留';
    const visibleRecipes = RECIPES.filter(r => !(r.minUnlock && !g._devGodMode && !g.isUnlocked?.(r.minUnlock)));
    const lockedByTech = r => !g._devGodMode && r.reqTech && !g.hasTech?.(r.reqTech);
    const batch = r => lockedByTech(r) ? 0 : maxBatchOf(r);
    const rank = r => lockedByTech(r) ? 2 : batch(r) > 0 ? 0 : 1;
    // 同档先放收藏，锁定配方仍可查看原料与前置科技。满包时一次可能不够腾位，整批却能做。
    const ordered = [...visibleRecipes].sort((a, b) =>
      rank(a) - rank(b) || Number(favSet.has(b.id)) - Number(favSet.has(a.id)));
    const byId = new Map(ordered.map(r => [r.id, r]));
    const common = {rice:'稻米 大米 水稻', wood:'木头 木材', stone:'石头 石料', iron:'铁矿', copper:'铜矿',
      ration:'口粮 干粮', hay_bundle:'草料 干草', meat:'生肉 鲜肉'};
    const indexed = new Map(ordered.map(r => {
      const names = Object.keys({...r.in, ...r.out}).map(k => (ITEMS[k]?.name || k) + ' ' + (common[k] || ''));
      return [r.id, [r.name, ...names].join(' ').toLowerCase()];
    }));
    const techName = r => TECHS.find(t => t.id === r.reqTech)?.name || r.reqTech;
    const titles = [
      ['all', '全部', ordered.length],
      ['ready', '能做', ordered.filter(r => batch(r) > 0).length],
      ['favorites', '收藏', ordered.filter(r => favSet.has(r.id)).length],
      ...ITEM_CATEGORY_ORDER.filter(k => ordered.some(r => getRecipeCategory(r) === k)).map(k => [k, ITEM_CATEGORY_META[k].label]),
    ];
    let mode = ui.recipeFavOnly ? 'favorites' : ui.craftRecipeFilter;
    if (!titles.some(([key]) => key === mode)) mode = 'all';
    shell.classList.add('ls-craft-book');
    const topBar = document.createElement('div');
    topBar.className = 'v6-astrolabe-topbar';
    const filters = document.createElement('div');
    filters.id = 'v6CraftFilterHost';
    filters.setAttribute('role', 'group');
    filters.setAttribute('aria-label', '筛选配方');
    const search = document.createElement('input');
    search.type = 'search';
    search.maxLength = 36;
    search.placeholder = '搜原料或成品';
    search.setAttribute('aria-label', '搜索配方、原料或成品');
    search.value = ui._craftRestore?.query || '';
    topBar.append(filters, search);
    shell.appendChild(topBar);
    const refresh = focusId => {
      if (shell.isConnected === false) return;
      // 只在本页交付或收藏刷新时保留搜索，图鉴与修行页直达配方不继承旧筛选。
      ui._craftRestore = {query: search.value, focusId};
      try { ui.renderModal(); } finally { delete ui._craftRestore; }
    };

    const doCraft = (r, times) => {
      const qty = Math.max(1, Math.min(times, maxBatchOf(r)));
      if (qty < 1 || maxBatchOf(r) < 1) { g.toast?.('材料不足，请查看红色缺料项', 'warn'); return; }
      const onRes = (result) => {
        if (!result?.ok) { g.toast?.(recipeReason(result?.reason), 'warn'); return; }
        const { critDouble, outMult = 1 } = result;
        g.audio?.play?.('harvest');
        const outTxt = Object.entries(r.out).map(([k, v]) => `${ITEMS[k]?.name || k}×${v * qty * outMult}`).join(' ');
        g.toast?.(`炼制完成 (×${qty})${critDouble ? '【百工双成暴击！】' : ''}：${outTxt}`, 'good');
        evaluateTutorial(g);
        refresh('v6Craft1');
      };
      if (g.multiplayer?.connected && !g.multiplayer.isHost) {
        const rpc = CoreRegistry.dispatchNetCommand(g, 'fusion:craft', { recipeId: r.id, qty, inputs: r.in }, { onAck: onRes });
        if (!rpc?.ok) onRes(rpc);
        return;
      }
      onRes(CoreRegistry.dispatchNetCommand(g, 'fusion:craft', { recipeId:r.id, qty }));
    };

    const stage = document.createElement('div');
    stage.className = 'v6-medallion-vault-stage';
    const dock = document.createElement('div');
    dock.className = 'v6-tech-inspector-dock';

    stage.setAttribute('role', 'group');
    stage.setAttribute('aria-label', '配方，方向键选择');
    dock.setAttribute('aria-live', 'polite');
    const renderDock = rid => {
      const r = byId.get(rid);
      if (!r) {
        const hint = search.value.trim() ? '没有匹配的配方' : mode === 'favorites' ? '暂无收藏，在配方详情中收藏常用配方' :
          mode === 'ready' ? '暂时没有能做的配方，检查材料与存放空间' : '当前分类暂无配方';
        dock.innerHTML = '<div class="v6-empty-hint">' + hint + '</div><button type="button" class="btn-secondary btn-sm">查看全部</button>';
        dock.querySelector('button').addEventListener('click', () => activate('all'));
        return;
      }
      const locked = lockedByTech(r);
      const reqName = locked ? techName(r) : '';
      const maxC = batch(r);
      const firstOut = Object.keys(r.out)[0];
      const u = pxUrl(g, firstOut);
      const isFav = favSet.has(r.id);
      const outTxt = Object.entries(r.out).map(([k, v]) => `${ITEMS[k]?.name || k}×${v}`).join(' · ');

      dock.innerHTML = `
        <div class="v6-dock-emblem ${locked ? 'locked' : maxC > 0 ? 'avail' : 'done'}">
          ${u ? `<img src="${u}" alt="" draggable="false" />` : '<span>炼</span>'}
        </div>
        <div class="v6-dock-main">
          <div class="v6-dock-title-row">
            <b>${ui._esc(r.name)}</b>
            <span class="v6-dock-era-tag">产出：${ui._esc(outTxt)}</span>
            <button type="button" class="btn-secondary btn-sm" id="v6RecFavBtn" aria-pressed="${isFav}">${isFav ? '已收藏' : '收藏'}</button>
          </div>
          <div class="v6-dock-desc">${ui._esc(r.desc || ITEMS[firstOut]?.desc || '')}</div>
          <div class="v6-dock-unlock-strip">${costPillsHtml(ui, g, r.in, supply.available)}</div>
        </div>
        <div class="v6-dock-action">
          <div class="v6-dock-cost ${locked ? 'lack' : maxC > 0 ? 'ok' : 'lack'}">
            ${locked ? `需科技：${ui._esc(reqName)}` : maxC > 0 ? `${supply.field ? '随身' : '入仓'} · 最多 ${maxC} 炉` : recipeReason(supply.plan(r,1).reason)}
          </div>
          <div style="display:flex;gap:5px;">
            <button type="button" class="btn-primary btn-gold btn-sm" id="v6Craft1" ${maxC < 1 || !supply.plan(r,1).ok ? 'disabled' : ''}>炼制 ×1</button>
            <button type="button" class="btn-secondary btn-sm" id="v6Craft5" ${maxC < 5 || !supply.plan(r,5).ok ? 'disabled' : ''}>×5</button>
            <button type="button" class="btn-secondary btn-sm" id="v6CraftAll" ${maxC < 1 ? 'disabled' : ''}>全部(${maxC})</button>
          </div>
        </div>
      `;
      dock.querySelector('#v6RecFavBtn')?.addEventListener('click', () => { g.toggleFavoriteRecipe?.(r.id); refresh('v6RecFavBtn'); });
      dock.querySelector('#v6Craft1')?.addEventListener('click', () => doCraft(r, 1));
      dock.querySelector('#v6Craft5')?.addEventListener('click', () => doCraft(r, 5));
      dock.querySelector('#v6CraftAll')?.addEventListener('click', () => doCraft(r, maxC));
    };

    const orbEls = new Map();
    let visible = [];
    const select = (rid, focus = false) => {
      const prior = orbEls.get(ui._selectedRecipeId);
      const node = orbEls.get(rid);
      if (prior && prior !== node) {
        prior.classList.remove('selected');
        prior.setAttribute('aria-pressed', 'false');
        prior.tabIndex = -1;
      }
      ui._selectedRecipeId = rid || null;
      if (node) {
        node.classList.add('selected');
        node.setAttribute('aria-pressed', 'true');
        node.tabIndex = 0;
      }
      renderDock(rid);
      if (!node) return;
      if (focus) node.focus({preventScroll:true});
      // 仅滚动配方列表，不能带动整个弹窗或已选配方的操作栏。
      const top = node.offsetTop - 6, bottom = node.offsetTop + node.offsetHeight + 6;
      if (top < stage.scrollTop) stage.scrollTop = Math.max(0, top);
      else if (bottom > stage.scrollTop + stage.clientHeight) stage.scrollTop = bottom - stage.clientHeight;
    };
    for (const r of ordered) {
      const locked = lockedByTech(r), maxC = batch(r);
      const u = pxUrl(g, Object.keys(r.out)[0]);
      const node = document.createElement('button');
      node.type = 'button';
      node.dataset.recipe = r.id;
      node.tabIndex = -1;
      node.className = 'v6-vault-orb ' + (locked ? 'locked' : maxC > 0 ? 'ready' : 'available');
      const status = locked ? '需要' + techName(r) : maxC > 0 ? '能做 ' + maxC + ' 次' : recipeReason(supply.plan(r, 1).reason);
      const name = (favSet.has(r.id) ? '已收藏 ' : '') + r.name + ' · ' + status;
      node.title = name;
      node.setAttribute('aria-label', name);
      node.setAttribute('aria-pressed', 'false');
      node.innerHTML = `
        <span class="v6-star-medallion">
          ${u ? `<img class="v6-star-icon" src="${u}" alt="" draggable="false" />` : '<span class="v6-star-glyph">炼</span>'}
          <span class="v6-star-cost-badge">${locked ? '锁' : maxC > 0 ? `×${maxC}` : '缺'}</span>
        </span>
        <span class="v6-star-label">${favSet.has(r.id) ? '◆ ' : ''}${ui._esc(r.name)}</span>
      `;
      // 浏览与消耗材料严格分离。移动鼠标及再次点击图标均不会改用另一张配方或开炉。
      node.addEventListener('click', () => select(r.id));
      orbEls.set(r.id, node);
      stage.appendChild(node);
    }
    const activate = (key, reset = true) => {
      if (reset) search.value = '';
      mode = key;
      ui.recipeFavOnly = mode === 'favorites';
      ui.craftRecipeFilter = ui.recipeFavOnly ? 'all' : mode;
      for (const button of filters.children) button.setAttribute('aria-pressed', String(button.dataset.filter === mode));
      const words = search.value.toLowerCase().trim().split(/\s+/);
      visible = [];
      for (const r of ordered) {
        const match = mode === 'all' || (mode === 'ready' ? batch(r) > 0 :
          mode === 'favorites' ? favSet.has(r.id) : getRecipeCategory(r) === mode);
        const node = orbEls.get(r.id);
        node.hidden = !match || !words.every(word => indexed.get(r.id).includes(word));
        if (!node.hidden) visible.push(node);
      }
      stage.scrollTop = 0;
      const selected = orbEls.get(ui._selectedRecipeId);
      select(selected && !selected.hidden ? ui._selectedRecipeId : visible[0]?.dataset.recipe);
    };
    for (const [key, label, n] of titles) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.filter = key;
      button.textContent = n == null ? label : label + ' ' + n;
      button.addEventListener('click', () => activate(key));
      filters.appendChild(button);
    }
    search.addEventListener('input', () => activate(mode, false));
    search.addEventListener('keydown', e => {
      if (e.isComposing || !visible.length || !['Enter','ArrowDown'].includes(e.key)) return;
      e.preventDefault();
      e.stopPropagation();
      select(ui._selectedRecipeId, true);
    });
    stage.addEventListener('keydown', e => {
      if (e.altKey || e.metaKey || e.ctrlKey || !visible.length) return;
      const i = visible.indexOf(e.target);
      if (i < 0) return;
      const row = visible.findIndex(node => node.offsetTop !== visible[0].offsetTop);
      const cols = row > 0 ? row : visible.length;
      const next = {Home:0, End:visible.length - 1, ArrowLeft:i - 1, ArrowRight:i + 1, ArrowUp:i - cols, ArrowDown:i + cols}[e.key];
      if (!Number.isInteger(next)) return;
      e.preventDefault();
      e.stopPropagation();
      select(visible[Math.max(0, Math.min(next, visible.length - 1))].dataset.recipe, true);
    });
    shell.append(stage, dock);
    bodyEl.appendChild(shell);
    activate(mode, false);
    if (ui._craftRestore?.focusId) {
      const control = dock.querySelector('#' + ui._craftRestore.focusId);
      (control && !control.disabled ? control : orbEls.get(ui._selectedRecipeId))?.focus({preventScroll:true});
    }
    return;
  }

  if (tab === 'weapons' || tab === 'armors') {
    const entries = tab === 'weapons'
      ? Object.values(EQUIPMENT.weapons || {}).map(x => ({ ...x, slot: 'weapon' }))
      : [
          ...Object.values(EQUIPMENT.armors || {}).map(x => ({ ...x, slot: 'armor' })),
          ...Object.values(EQUIPMENT.relics || {}).map(x => ({ ...x, slot: 'relic' })),
        ];
    const selKey = tab === 'weapons' ? '_selectedWeaponId' : '_selectedArmorId';
    if (!ui[selKey] || !entries.some(e => e.id === ui[selKey])) {
      ui[selKey] = (tab === 'weapons' ? g.player?.weapon : g.player?.armor) || entries[0]?.id;
    }

    const topBar = document.createElement('div');
    topBar.className = 'v6-astrolabe-topbar';
    const ownedCount = entries.filter(e => g.ownedEquip?.includes(e.id)).length;
    topBar.innerHTML = `
      <div class="v6-astro-era-pill">
        <span class="v6-astro-orb"></span>
        <span>${tab === 'weapons' ? '百兵宝库' : '宝甲与法宝阁'}：已藏 <b>${ownedCount}</b> / ${entries.length}</span>
      </div>
      <div class="v6-astro-legend" id="v6EquipTopRight"></div>
    `;
    if (typeof ui._createLoadoutBar === 'function') {
      const lb = ui._createLoadoutBar();
      lb.style.margin = '0';
      lb.style.padding = '0';
      lb.style.border = 'none';
      lb.style.background = 'transparent';
      topBar.querySelector('#v6EquipTopRight').appendChild(lb);
    }
    shell.appendChild(topBar);

    const stage = document.createElement('div');
    stage.className = 'v6-medallion-vault-stage';
    const dock = document.createElement('div');
    dock.className = 'v6-tech-inspector-dock';

    const lesson=document.createElement('div');
    lesson.className='temper-lesson';
    lesson.hidden=true;
    if (tab==='weapons') shell.classList.add('armory-browser');
    const renderDock = (eid) => {
      const eq = entries.find(x => x.id === eid) || entries[0];
      if (!eq) return;
      const temper=tab==='weapons'?temperQuote(g,eq.id):null;
      const shooting=tab==='weapons' && SHOOTING_ARTS[eq.id];
      if ((shooting || (temper && ui._armoryView==='temper')) && g.sprites) {
        const hero=CharAppearance.getCharacterMapSprite(g.player,0,{dir:'east'});
        const target=eq.id==='matchlock_musket'?'shield_sentinel':'runner_zombie';
        drawTechniqueLesson(lesson,g.sprites,hero,shooting?target:temper.source,eq.id,temper?.reason==='already_tempered');
      } else lesson.hidden=true;
      const owned = Boolean(g.ownedEquip?.includes(eq.id));
      const equipped = (eq.slot === 'weapon' ? g.player.weapon : eq.slot === 'armor' ? g.player.armor : g.player.relic) === eq.id;
      const { locked, stock, cost, canForge } = quoteArmory(g,eq);
      const coreId = Object.keys(cost).find(id=>id.startsWith('boss_core_') && ITEMS[id]);
      const reqName = eq.reqTech ? (TECHS.find(t => t.id === eq.reqTech)?.name || eq.reqTech) : '';
      const affInfo = owned && typeof Config.getEquipAffixInfo === 'function' ? Config.getEquipAffixInfo(g, eq.id) : null;
      const mult = Number(affInfo?.bonusMult || affInfo?.rarityDef?.mult || 1);
      const rarName = affInfo?.rarityDef?.name || '凡品';
      const rarCol = affInfo?.rarityDef?.color || '#cbd5e1';
      const u = pxUrl(g, eq.id);
      const effDmg = eq.dmg ? Math.round(eq.dmg * mult) : 0;

      const school = eq.slot === 'weapon' ? getRealmForm(eq.id) : null;
      const awakened = school && g.player.realm >= school.realm;
      const statHtml = eq.slot === 'weapon'
        ? `<div class="v6-mini-stats-inline">
            <span>伤害 <b style="color:#fca5a5">${effDmg}</b></span>
            <span>射程 <b style="color:#67e8f9">${eq.range || 64}</b></span>
          <span>${eq.cd} 秒</span>
          <span>${eq.ammo?'弹药 ×'+eq.ammo:eq.qiCost?'灵气 ×'+eq.qiCost:eq.batteryCost?'电池 ×'+eq.batteryCost:'无消耗'}</span>
            ${eq.eraTag ? `<span>时代 <b>${ui._esc(eq.eraTag)}</b></span>` : ''}
            ${school ? `<span title="${ui._esc(school.name + ' · ' + school.desc + ' 招式间隔 ' + school.cooldown + ' 秒。')}"><b style="color:${awakened?'#83e6c6':'#e7bc8c'}">${awakened?'已悟':school.name.split(' · ')[0]} · ${ui._esc(school.cue)}</b></span>` : ''}
          </div>`
        : eq.slot === 'armor'
          ? `<div class="v6-mini-stats-inline">
              <span>护甲 <b style="color:#38bdf8">+${eq.def || 0}</b></span>
              <span>气血 <b style="color:#4ade80">+${eq.hpBonus || 0}</b></span>
            </div>`
          : `<div class="v6-mini-stats-inline"><span>本命法宝槽位</span></div>`;

      dock.innerHTML = `
        <div class="v6-dock-emblem ${equipped ? 'done' : owned ? 'avail' : locked ? 'locked' : 'avail'}" style="${owned ? `border-color:${rarCol}` : ''}">
          ${u ? `<img src="${u}" alt="" draggable="false" />` : `<span>${ui._esc(eq.icon || '器')}</span>`}
        </div>
        <div class="v6-dock-main">
          <div class="v6-dock-title-row">
            <b>${ui._esc(eq.name)}</b>
            ${owned ? `<span class="v6-dock-era-tag" style="color:${rarCol};border-color:${rarCol}">${ui._esc(rarName)} ×${mult.toFixed(2)}</span>` : ''}
            ${affInfo?.affixDef ? `<span class="v6-dock-era-tag" title="${ui._esc(affInfo.affixDef.desc || '')}">词条：${ui._esc(affInfo.affixDef.name)}</span>` : ''}
            ${statHtml}
          </div>
          ${!owned && coreId ? '<button type="button" class="armory-source">追查灵核来源</button>' : ''}
          <div class="v6-dock-desc">${ui._esc(eq.desc || '')}</div>
          ${temperPanel(ui,g,temper)}
          ${!owned ? `<div class="v6-dock-unlock-strip">${costPillsHtml(ui, {sprites:g.sprites, inv:stock}, cost)}</div>` : ''}
        </div>
        <div class="v6-dock-action">
          <div class="v6-dock-cost ${equipped ? 'done' : owned ? 'ok' : locked ? 'lack' : canForge ? 'ok' : 'lack'}">
            ${equipped ? '当前已装备' : owned ? '已在宝库中' : locked ? `需科技：${ui._esc(reqName)}` : canForge ? '可锻造入库' : '材料不足，近仓可取'}
          </div>
          <div style="display:flex;gap:5px;">
            <button type="button" class="${equipped ? 'btn-secondary' : 'btn-primary btn-gold'} btn-sm" id="v6EqMainBtn" ${equipped || locked || (!owned && !canForge) ? 'disabled' : ''}>
              ${equipped ? '已穿戴' : owned ? '立即装备' : locked ? '未解锁' : '锻造并装备'}
            </button>
            ${owned && typeof Config.rollEquipmentAffix === 'function' ? '<button type="button" class="btn-reforge btn-sm" id="v6EqReforgeBtn">灵火淬炼</button>' : ''}
            ${owned && (g.inv?.void_pearl || 0) >= 1 ? '<button type="button" class="btn-reforge btn-sm" id="v6EqPearlBtn" style="border-color:#c084fc">保仙重铸</button>' : ''}
          </div>
          ${owned && temper && temper.reason!=='already_tempered' ?
            `<button type="button" class="btn-primary btn-sm" id="armoryTemperBtn" ${temper.reason?'disabled':''}>
              ${temper.reason==='materials'?'锻印缺料':temper.reason==='tech_locked'?'需解锁科技':temper.reason==='trial_required'?'需胜真身':'锻印 · '+ui._esc(temper.title)}
            </button>`:''}
        </div>
      `;

      dock.querySelector('#armoryTemperBtn')?.addEventListener('click',()=>{
        const out=temperWeapon(g,eq.id);
        if (out.ok) {
          g.audio?.play?.('gong');
          g.toast?.(eq.name+' · '+temper.title+'已锻成','good');
          g.ui?.updateHud?.();
        } else g.toast?.('无法锻印，请核对材料和装备。','warn');
        renderDock(eq.id);
      });
      dock.querySelector('.temper-source')?.addEventListener('click',()=>{
        ui._bestiaryCat='all';
        ui._bestiaryQuery='';
        ui._selectedBestiaryId=temper.source;
        ui.openModal('tech','bestiary');
      });
      dock.querySelector('#v6EqMainBtn')?.addEventListener('click', () => {
        const result=CoreRegistry.dispatchNetCommand(g,'armory:forge_equip',{ id:eq.id });
        if (!result.ok) {
          g.toast?.(result.reason==='tech_locked' ? '科技尚未解锁' : '随身材料不足，可回仓补给', 'warn');
          ui.renderModal();
          return;
        }
        if (result.forged) {
          g.audio?.play?.('gong');
          g.toast?.(`锻造并装备【${eq.name}】`, 'good');
          evaluateTutorial(g);
        }
        ui.renderModal();
      });
      dock.querySelector('.armory-source:not(.temper-source)')?.addEventListener('click',()=>{
        ui._bestiaryCat='boss';
        ui._bestiaryQuery=ITEMS[coreId].name;
        ui._selectedBestiaryId=null;
        ui.openModal('tech','bestiary');
      });
      dock.querySelector('#v6EqReforgeBtn')?.addEventListener('click', () => {
        if (Config.rollEquipmentAffix(g, eq.id)?.ok) { g.syncBackpack?.(); ui.renderModal(); }
      });
      dock.querySelector('#v6EqPearlBtn')?.addEventListener('click', () => {
        if (Config.rollEquipmentAffix(g, eq.id, null, { useVoidPearl: true })?.ok) { g.syncBackpack?.(); ui.renderModal(); }
      });
    };

    const orbEls = new Map();
    for (const eq of entries) {
      const owned = Boolean(g.ownedEquip?.includes(eq.id));
      const equipped = (eq.slot === 'weapon' ? g.player.weapon : eq.slot === 'armor' ? g.player.armor : g.player.relic) === eq.id;
      const { locked } = quoteArmory(g,eq);
      const u = pxUrl(g, eq.id);
      const badge = equipped ? '装' : eq.slot === 'weapon' ? `${eq.dmg}` : eq.slot === 'armor' ? `防${eq.def}` : '宝';
      const node = document.createElement('div');
      node.className = `v6-vault-orb ${equipped ? 'done' : owned ? 'ready' : locked ? 'locked' : 'available'} ${ui[selKey] === eq.id ? 'selected' : ''}`;
      node.innerHTML = `
        <div class="v6-star-medallion">
          <div class="v6-star-ring"></div>
          ${u ? `<img class="v6-star-icon" src="${u}" alt="" draggable="false" />` : `<span class="v6-star-glyph">${ui._esc(eq.icon || '器')}</span>`}
          <span class="v6-star-cost-badge">${ui._esc(badge)}</span>
        </div>
        <div class="v6-star-label" title="${ui._esc(eq.name)}">${ui._esc(SHOOTING_ARTS[eq.id]?.short || eq.name)}</div>
      `;
      node.tabIndex=0;
      node.setAttribute('role','button');
      node.setAttribute('aria-label',eq.name);
      node.addEventListener('keydown',e=>{
        if(e.key==='Enter'||e.key===' ') { e.preventDefault(); node.click(); }
      });
      node.addEventListener('click', () => {
        ui[selKey] = eq.id;
        for (const [id, el] of orbEls.entries()) el.classList.toggle('selected', id === eq.id);
        renderDock(eq.id);
      });
      orbEls.set(eq.id, node);
      stage.appendChild(node);
    }
    shell.append(stage, dock);
    if (tab==='weapons') shell.appendChild(lesson);
    bodyEl.appendChild(shell);
    if (tab === 'weapons') armoryFilter(ui,g,entries,shell,orbEls,stage,selKey,renderDock);
    else renderDock(ui[selKey]);
    return;
  }

  // tab === 'bag' (丹药与仙膳星盘匣)
  const usable = Object.entries(ITEMS).filter(([id, def]) =>
    (g.inv?.[id] || 0) >= 1 && (typeof g.isItemUsable === 'function'
      ? g.isItemUsable(id)
      : Boolean(def.hunger || def.hp || def.qi || def.sanity || def.cult || def.moodAll || def.cureBleed || def.cureInfect || def.cat === 'boss' || id === 'formation_patch_box' || id === 'battery'))
  );
  if (usable.length === 0) {
    shell.innerHTML = '<div class="v6-astrolabe-topbar"><div class="v6-astro-era-pill"><span class="v6-astro-orb"></span><span>丹药仙膳匣：暂无可服用物品</span></div></div>';
    bodyEl.appendChild(shell);
    return;
  }
  if (!ui._selectedBagItemId || !usable.some(([id]) => id === ui._selectedBagItemId)) ui._selectedBagItemId = usable[0][0];

  const topBar = document.createElement('div');
  topBar.className = 'v6-astrolabe-topbar';
  topBar.innerHTML = `<div class="v6-astro-era-pill"><span class="v6-astro-orb"></span><span>随身丹药仙膳匣：共 <b>${usable.length}</b> 种可用</span></div>`;
  shell.appendChild(topBar);

  const stage = document.createElement('div');
  stage.className = 'v6-medallion-vault-stage';
  const dock = document.createElement('div');
  dock.className = 'v6-tech-inspector-dock';

  const useOne = (id, def) => {
    g.useConsumable(id);
    if (def.cat === 'boss' || id === 'sky_lantern') ui.closeModal(); else ui.renderModal();
  };

  const renderDock = (iid) => {
    const pair = usable.find(([id]) => id === iid) || usable[0];
    if (!pair) return;
    const [id, def] = pair;
    const qty = Math.floor(g.inv?.[id] || 0);
    const u = pxUrl(g, id);
    const medicine = medicineReadout(g,id);
    const offsite = accessibleUnits(g,id)<1;
    const effs = [];
    if (def.hp) effs.push(`气血+${def.hp}`);
    if (def.hunger) effs.push(`饱食+${def.hunger}`);
    if (def.sanity) effs.push(`道心+${def.sanity}`);
    if (def.qi) effs.push(`灵气+${def.qi}`);
    if (def.cult && !medicine) effs.push(`修为+${def.cult}`);
    if (def.moodAll) effs.push(`全宗心情+${def.moodAll}`);
    if (def.cureBleed) effs.push('止血');
    if (def.cureInfect) effs.push('根治尸毒');
    if (PASTORAL_DISH_BUFFS[id]) effs.push(`增益·${PASTORAL_DISH_BUFFS[id].name}`);

    dock.innerHTML = `
      <div class="v6-dock-emblem avail">${u ? `<img src="${u}" alt="" draggable="false" />` : '<span>丹</span>'}</div>
      <div class="v6-dock-main">
        <div class="v6-dock-title-row"><b>${ui._esc(def.name)}</b><span class="v6-dock-era-tag">库存 ×${qty}</span></div>
        <div class="v6-dock-desc">${ui._esc(medicine?.description || effs.join(' · ') || def.desc || '奇珍丹药')}</div>
      </div>
      <div class="v6-dock-action">
        <button type="button" class="${def.cat === 'boss' ? 'btn-danger' : 'btn-primary btn-gold'} btn-sm" id="v6BagUseBtn" ${offsite || medicine?.blocked ? 'disabled' : ''}>
          ${offsite ? '请先装袋' : medicine ? medicine.status : def.cat === 'boss' ? '祭出召唤首领' : PASTORAL_DISH_BUFFS[id] ? '享用仙膳' : '立即服用 / 使用'}
        </button>
      </div>
    `;
    dock.querySelector('#v6BagUseBtn')?.addEventListener('click', () => useOne(id, def));
  };

  const orbEls = new Map();
  for (const [id, def] of usable) {
    const u = pxUrl(g, id);
    const qty = Math.floor(g.inv?.[id] || 0);
    const node = document.createElement('div');
    node.className = `v6-vault-orb ready ${ui._selectedBagItemId === id ? 'selected' : ''}`;
    node.innerHTML = `
      <div class="v6-star-medallion">
        <div class="v6-star-ring"></div>
        ${u ? `<img class="v6-star-icon" src="${u}" alt="" draggable="false" />` : '<span class="v6-star-glyph">丹</span>'}
        <span class="v6-star-cost-badge">×${qty}</span>
      </div>
      <div class="v6-star-label">${ui._esc(def.name)}</div>
    `;
    node.addEventListener('mouseenter', () => renderDock(id));
    node.addEventListener('click', () => {
      const again = ui._selectedBagItemId === id;
      ui._selectedBagItemId = id;
      for (const [k, el] of orbEls.entries()) el.classList.toggle('selected', k === id);
      renderDock(id);
      if (again) useOne(id, def);
    });
    orbEls.set(id, node);
    stage.appendChild(node);
  }
  shell.append(stage, dock);
  renderDock(ui._selectedBagItemId);
  bodyEl.appendChild(shell);
}

// =========================================================================
// 4. [K] 文明演进星轨时间轴（六纪元发光星环连线 + 六重天终极大道 + 底部检视舱）
// =========================================================================
export function renderGraphicalEraTimeline(ui, bodyEl) {
  const g = ui.game;
  const ult = getUltimateQuestStatus(g);
  if (typeof ui._selectedEraIdx !== 'number' || ui._selectedEraIdx < 0 || ui._selectedEraIdx >= ERAS.length) {
    ui._selectedEraIdx = Math.max(0, Math.min(ERAS.length - 1, g.era || 0));
  }

  const shell = document.createElement('div');
  shell.className = 'v6-constellation-shell';

  // 顶部：六重天终极大道星链条
  const topBar = document.createElement('div');
  topBar.className = 'v6-astrolabe-topbar';
  topBar.innerHTML = `
    <div class="v6-astro-era-pill">
      <span class="v6-astro-orb"></span>
      <span>${ui._esc(ult.title)}</span>
      <span class="v6-astro-progress">${ult.victory ? '永恒自由纪元' : `第 ${Math.min(ult.stageIndex + 1, ult.total)}/${ult.total} 重天`}</span>
    </div>
    <div class="v6-ult-orb-chain">
      ${ult.stages.map((s, idx) => `
        <span class="v6-ult-node ${s.done ? 'done' : s.current ? 'current' : ''}" title="${ui._esc(s.name)}：${ui._esc(s.progressText || s.desc)}">
          <i>${idx + 1}</i>${ui._esc(s.name.slice(0, 4))}
        </span>
      `).join('')}
    </div>
  `;
  shell.appendChild(topBar);

  // 中央：6 纪元星轨横轴画布
  const scroll = document.createElement('div');
  scroll.className = 'v6-constellation-scroll';
  const totalW = 940, totalH = 228;
  const stage = document.createElement('div');
  stage.className = 'v6-constellation-stage';
  stage.style.width = `${totalW}px`;
  stage.style.height = `${totalH}px`;

  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('class', 'v6-constellation-svg');
  svg.setAttribute('viewBox', `0 0 ${totalW} ${totalH}`);
  svg.innerHTML = makeStarfieldSvg(totalW, totalH, 48);

  const eraCenters = ERAS.map((_, idx) => ({
    cx: 82 + idx * 155,
    cy: idx % 2 === 0 ? 96 : 126,
  }));

  for (let i = 0; i < eraCenters.length - 1; i++) {
    const a = eraCenters[i], b = eraCenters[i + 1];
    const lit = i < (g.era || 0);
    const active = i === (g.era || 0);
    const p = document.createElementNS(svgNS, 'path');
    p.setAttribute('d', `M ${a.cx + 34} ${a.cy} C ${a.cx + 76} ${a.cy}, ${b.cx - 76} ${b.cy}, ${b.cx - 34} ${b.cy}`);
    p.setAttribute('fill', 'none');
    p.setAttribute('stroke', lit ? '#facc15' : active ? '#38f9d7' : 'rgba(148,163,184,0.28)');
    p.setAttribute('stroke-width', lit ? '3' : '2.4');
    if (!lit) p.setAttribute('stroke-dasharray', '6,5');
    if (active) p.setAttribute('class', 'v6-conduit-flow');
    svg.appendChild(p);
  }
  stage.appendChild(svg);

  const dock = document.createElement('div');
  dock.className = 'v6-tech-inspector-dock';

  const renderDock = (eIdx) => {
    const era = ERAS[eIdx] || ERAS[0];
    const status = eIdx < (g.era || 0) ? 'done' : eIdx === (g.era || 0) ? 'avail' : 'locked';
    const eraTechIds = TECHS.filter(t => t.era === era.id).map(t => t.id);
    const unlocks = [];
    for (const b of Object.values(BUILDINGS)) if (b.reqTech && eraTechIds.includes(b.reqTech)) unlocks.push({ id: b.id, name: b.name });
    for (const w of Object.values(EQUIPMENT.weapons || {})) if (w.reqTech && eraTechIds.includes(w.reqTech)) unlocks.push({ id: w.id, name: w.name });
    const u = pxUrl(g, ERA_EMBLEMS[eIdx] || 'academy');

    dock.innerHTML = `
      <div class="v6-dock-emblem ${status}">${u ? `<img src="${u}" alt="" draggable="false" />` : `<span>${ROMAN[eIdx]}</span>`}</div>
      <div class="v6-dock-main">
        <div class="v6-dock-title-row">
          <b>${ui._esc(era.name)}</b>
          <span class="v6-dock-era-tag">${status === 'done' ? '已跨越纪元' : status === 'avail' ? '当前纪元' : `需累计研习 ${era.reqTechs} 项科技`}</span>
        </div>
        <div class="v6-dock-desc">${ui._esc(era.desc || '')}${era.bonus ? ` · <b style="color:#fde68a">永久红利：${ui._esc(era.bonus)}</b>` : ''}</div>
        <div class="v6-dock-unlock-strip">
          ${unlocks.slice(0, 9).map(x => {
            const xu = pxUrl(g, x.id);
            return `<span class="v6-unlock-pill">${xu ? `<img src="${xu}" alt="" draggable="false" />` : ''}<span>${ui._esc(x.name)}</span></span>`;
          }).join('') || '<span class="v6-unlock-pill">基础开宗基石设施</span>'}
        </div>
      </div>
      <div class="v6-dock-action">
        <button type="button" class="btn-primary btn-gold btn-sm" id="v6EraGoTechBtn">查看星轨科技</button>
      </div>
    `;
    dock.querySelector('#v6EraGoTechBtn')?.addEventListener('click', () => ui.openModal('tech', 'tree'));
  };

  const orbEls = new Map();
  ERAS.forEach((era, idx) => {
    const pos = eraCenters[idx];
    const cls = idx < (g.era || 0) ? 'done' : idx === (g.era || 0) ? 'ready' : 'locked';
    const u = pxUrl(g, ERA_EMBLEMS[idx] || 'academy');
    const orb = document.createElement('div');
    orb.className = `v6-star-node ${cls} ${ui._selectedEraIdx === idx ? 'selected' : ''}`;
    orb.style.left = `${pos.cx - 56}px`;
    orb.style.top = `${pos.cy - 40}px`;
    orb.innerHTML = `
      <div class="v6-star-medallion">
        <div class="v6-star-ring"></div>
        ${u ? `<img class="v6-star-icon" src="${u}" alt="" draggable="false" />` : `<span class="v6-star-glyph">${ROMAN[idx]}</span>`}
        <span class="v6-star-cost-badge">${ROMAN[idx]}</span>
      </div>
      <div class="v6-star-label">${ui._esc(era.name.split('·')[1]?.trim() || era.name)}</div>
    `;
    orb.addEventListener('mouseenter', () => renderDock(idx));
    orb.addEventListener('click', () => {
      ui._selectedEraIdx = idx;
      for (const [k, el] of orbEls.entries()) el.classList.toggle('selected', k === idx);
      renderDock(idx);
    });
    orbEls.set(idx, orb);
    stage.appendChild(orb);
  });

  scroll.appendChild(stage);
  shell.append(scroll, dock);
  renderDock(ui._selectedEraIdx);
  bodyEl.appendChild(shell);
}

// =========================================================================
// 5. [K] 宗门国策玉玺殿（三座发光玉玺坛位 + 六大国策星徽连线 + 底部颁布舱）
// =========================================================================
export function renderGraphicalPolicyHall(ui, bodyEl) {
  const g = ui.game;
  const activeIds = Array.isArray(g.activePolicies) ? g.activePolicies : [];
  if (!ui._selectedPolicyId || !POLICIES.some(p => p.id === ui._selectedPolicyId)) {
    ui._selectedPolicyId = activeIds[0] || POLICIES[0]?.id;
  }

  const shell = document.createElement('div');
  shell.className = 'v6-constellation-shell';

  const topBar = document.createElement('div');
  topBar.className = 'v6-astrolabe-topbar';
  topBar.innerHTML = `
    <div class="v6-astro-era-pill">
      <span class="v6-astro-orb"></span>
      <span>宗门国策玉玺殿：已颁布 <b>${activeIds.length} / 3</b></span>
      <span class="v6-astro-progress">随时免费切换以配合农耕、工业或征伐周期</span>
    </div>
    <div class="v6-seal-pedestals">
      ${[0, 1, 2].map(slot => {
        const pid = activeIds[slot];
        const pol = pid ? POLICIES.find(x => x.id === pid) : null;
        const u = pid ? pxUrl(g, POLICY_EMBLEMS[pid]) : '';
        return `<span class="v6-seal-slot ${pol ? 'active' : ''}">
          ${u ? `<img src="${u}" alt="" draggable="false" />` : ''}
          <span>${pol ? ui._esc(pol.name) : `玉玺槽 ${slot + 1}`}</span>
        </span>`;
      }).join('')}
    </div>
  `;
  shell.appendChild(topBar);

  const stage = document.createElement('div');
  stage.className = 'v6-medallion-vault-stage v6-policy-stage';

  const dock = document.createElement('div');
  dock.className = 'v6-tech-inspector-dock';

  const renderDock = (pid) => {
    const pol = POLICIES.find(x => x.id === pid) || POLICIES[0];
    if (!pol) return;
    const active = activeIds.includes(pol.id);
    const u = pxUrl(g, POLICY_EMBLEMS[pol.id]);
    dock.innerHTML = `
      <div class="v6-dock-emblem ${active ? 'done' : 'avail'}">${u ? `<img src="${u}" alt="" draggable="false" />` : `<span>${ui._esc(pol.icon)}</span>`}</div>
      <div class="v6-dock-main">
        <div class="v6-dock-title-row"><b>${ui._esc(pol.name)}</b><span class="v6-dock-era-tag">${active ? '当前生效中' : '未颁布'}</span></div>
        <div class="v6-dock-desc">${ui._esc(pol.desc)}</div>
      </div>
      <div class="v6-dock-action">
        <button type="button" class="${active ? 'btn-danger' : 'btn-primary btn-gold'} btn-sm" id="v6PolicyToggleBtn">
          ${active ? '卸下此国策' : '颁布此国策'}
        </button>
      </div>
    `;
    dock.querySelector('#v6PolicyToggleBtn')?.addEventListener('click', () => {
      togglePolicy(g, pol.id);
      ui.renderModal();
    });
  };

  const orbEls = new Map();
  for (const pol of POLICIES) {
    const active = activeIds.includes(pol.id);
    const u = pxUrl(g, POLICY_EMBLEMS[pol.id]);
    const node = document.createElement('div');
    node.className = `v6-vault-orb ${active ? 'done' : 'available'} ${ui._selectedPolicyId === pol.id ? 'selected' : ''}`;
    node.innerHTML = `
      <div class="v6-star-medallion">
        <div class="v6-star-ring"></div>
        ${u ? `<img class="v6-star-icon" src="${u}" alt="" draggable="false" />` : `<span class="v6-star-glyph">${ui._esc(pol.icon)}</span>`}
        <span class="v6-star-cost-badge">${active ? '令' : '◇'}</span>
      </div>
      <div class="v6-star-label">${ui._esc(pol.name)}</div>
    `;
    node.addEventListener('mouseenter', () => renderDock(pol.id));
    node.addEventListener('click', () => {
      const again = ui._selectedPolicyId === pol.id;
      ui._selectedPolicyId = pol.id;
      for (const [k, el] of orbEls.entries()) el.classList.toggle('selected', k === pol.id);
      renderDock(pol.id);
      if (again) { togglePolicy(g, pol.id); ui.renderModal(); }
    });
    orbEls.set(pol.id, node);
    stage.appendChild(node);
  }
  shell.append(stage, dock);
  renderDock(ui._selectedPolicyId);
  bodyEl.appendChild(shell);
}

// =========================================================================
// 6. [K] 万象供奉六殿星阵（六芒星祭坛 SVG 连线中央总核 + 底部 4 圆形供奉槽）
// =========================================================================
export function renderGraphicalOfferingAltars(ui, bodyEl) {
  const g = ui.game;
  const sf = SandboxFusion.ensureSandboxFusionState(g);
  const bundles = SandboxFusion.OFFERING_BUNDLES || [];
  const doneCount = SandboxFusion.getCompletedBundleIds(g).length;
  if (!ui._selectedBundleId || !bundles.some(b => b.id === ui._selectedBundleId)) {
    ui._selectedBundleId = bundles[0]?.id;
  }

  const shell = document.createElement('div');
  shell.className = 'v6-constellation-shell';

  const topBar = document.createElement('div');
  topBar.className = 'v6-astrolabe-topbar';
  topBar.innerHTML = `
    <div class="v6-astro-era-pill">
      <span class="v6-astro-orb"></span>
      <span>万象六殿星阵供奉：已圆满 <b>${doneCount} / ${bundles.length}</b> 殿</span>
      <span class="v6-astro-progress">六殿全兴永久激活全属性 +8%</span>
    </div>
  `;
  shell.appendChild(topBar);

  // 六芒星环阵画布（充盈高挑天穹比例，消除弹窗下方黑边留白）
  const stageW = 820, stageH = 344;
  const centerStage = document.createElement('div');
  centerStage.className = 'v6-constellation-scroll';
  const stage = document.createElement('div');
  stage.className = 'v6-constellation-stage';
  stage.style.width = `${stageW}px`;
  stage.style.height = `${stageH}px`;
  stage.style.margin = '0 auto';

  const cx = stageW * 0.5, cy = stageH * 0.5;
  const rx = 272, ry = 118;
  const positions = bundles.map((_, i) => {
    const ang = -Math.PI / 2 + (i * Math.PI * 2) / Math.max(1, bundles.length);
    return { x: cx + Math.cos(ang) * rx, y: cy + Math.sin(ang) * ry };
  });

  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('class', 'v6-constellation-svg');
  svg.setAttribute('viewBox', `0 0 ${stageW} ${stageH}`);
  svg.innerHTML = makeStarfieldSvg(stageW, stageH, 42);

  bundles.forEach((b, i) => {
    const pos = positions[i];
    const submitted = new Set(Array.isArray(sf.bundles?.[b.id]) ? sf.bundles[b.id] : []);
    const complete = b.slots.every(s => submitted.has(s.itemId));
    const line = document.createElementNS(svgNS, 'line');
    line.setAttribute('x1', String(cx));
    line.setAttribute('y1', String(cy));
    line.setAttribute('x2', String(pos.x));
    line.setAttribute('y2', String(pos.y));
    line.setAttribute('stroke', complete ? '#facc15' : 'rgba(56,249,215,0.32)');
    line.setAttribute('stroke-width', complete ? '2.8' : '1.8');
    if (!complete) line.setAttribute('stroke-dasharray', '5,5');
    svg.appendChild(line);
  });
  stage.appendChild(svg);

  // 中央六殿核心球
  const coreOrb = document.createElement('div');
  coreOrb.className = `v6-altar-core-orb ${doneCount >= bundles.length ? 'complete' : ''}`;
  coreOrb.style.left = `${cx - 46}px`;
  coreOrb.style.top = `${cy - 46}px`;
  coreOrb.innerHTML = `<b>${doneCount}/${bundles.length}</b><small>六殿全兴</small>`;
  stage.appendChild(coreOrb);

  const dock = document.createElement('div');
  dock.className = 'v6-tech-inspector-dock';

  const renderDock = (bid) => {
    const bundle = bundles.find(x => x.id === bid) || bundles[0];
    if (!bundle) return;
    const submitted = new Set(Array.isArray(sf.bundles?.[bundle.id]) ? sf.bundles[bundle.id] : []);
    const complete = bundle.slots.every(s => submitted.has(s.itemId));
    const leadU = pxUrl(g, bundle.slots[0]?.itemId);

    dock.innerHTML = `
      <div class="v6-dock-emblem ${complete ? 'done' : 'avail'}" style="border-color:${bundle.color}">
        ${leadU ? `<img src="${leadU}" alt="" draggable="false" />` : '<span>殿</span>'}
      </div>
      <div class="v6-dock-main">
        <div class="v6-dock-title-row">
          <b style="color:${bundle.color}">${ui._esc(bundle.name)}</b>
          <span class="v6-dock-era-tag">${submitted.size}/${bundle.slots.length} ${complete ? '已圆满' : '供奉中'}</span>
          <span class="v6-dock-era-tag" style="color:#fde68a">奇效：${ui._esc(bundle.rewardTitle)}</span>
        </div>
        <div class="v6-dock-desc">${ui._esc(bundle.desc)}</div>
        <div class="v6-offering-orb-slots" id="v6OfferingSlotRow"></div>
      </div>
    `;
    const slotRow = dock.querySelector('#v6OfferingSlotRow');
    for (const slot of bundle.slots) {
      const isDone = submitted.has(slot.itemId);
      const have = Math.floor(Number(g.inv?.[slot.itemId]) || 0);
      const canSub = !isDone && have >= slot.qty;
      const su = pxUrl(g, slot.itemId);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `v6-offering-slot-pill ${isDone ? 'done' : canSub ? 'ready' : 'lack'}`;
      btn.disabled = isDone || !canSub;
      btn.innerHTML = `
        ${su ? `<img src="${su}" alt="" draggable="false" />` : ''}
        <span>${ui._esc(ITEMS[slot.itemId]?.name || slot.itemId)}</span>
        <b class="mono">${isDone ? '已供' : `${have}/${slot.qty}`}</b>
      `;
      btn.addEventListener('click', () => {
        const onRes = (res) => {
          if (!res?.ok) g.toast?.('库存不足，尚未满足该项供奉数量', 'warn');
          ui.renderModal();
        };
        if (g.multiplayer?.connected && !g.multiplayer.isHost) {
          const rpc = CoreRegistry.dispatchNetCommand(g, 'fusion:submit_offering', { bundleId: bundle.id, itemId: slot.itemId }, { onAck: onRes });
          if (!rpc?.ok) onRes(rpc);
          return;
        }
        onRes(SandboxFusion.submitOfferingSlot(g, bundle.id, slot.itemId));
      });
      slotRow.appendChild(btn);
    }
  };

  const orbEls = new Map();
  bundles.forEach((b, i) => {
    const pos = positions[i];
    const submitted = new Set(Array.isArray(sf.bundles?.[b.id]) ? sf.bundles[b.id] : []);
    const complete = b.slots.every(s => submitted.has(s.itemId));
    const u = pxUrl(g, b.slots[0]?.itemId);
    const orb = document.createElement('div');
    orb.className = `v6-star-node ${complete ? 'done' : 'ready'} ${ui._selectedBundleId === b.id ? 'selected' : ''}`;
    orb.style.left = `${pos.x - 56}px`;
    orb.style.top = `${pos.y - 38}px`;
    orb.innerHTML = `
      <div class="v6-star-medallion" style="border-color:${b.color}">
        <div class="v6-star-ring"></div>
        ${u ? `<img class="v6-star-icon" src="${u}" alt="" draggable="false" />` : '<span>殿</span>'}
        <span class="v6-star-cost-badge">${submitted.size}/${b.slots.length}</span>
      </div>
      <div class="v6-star-label">${ui._esc(b.name)}</div>
    `;
    orb.addEventListener('mouseenter', () => renderDock(b.id));
    orb.addEventListener('click', () => {
      ui._selectedBundleId = b.id;
      for (const [k, el] of orbEls.entries()) el.classList.toggle('selected', k === b.id);
      renderDock(b.id);
    });
    orbEls.set(b.id, orb);
    stage.appendChild(orb);
  });

  centerStage.appendChild(stage);
  shell.append(centerStage, dock);
  renderDock(ui._selectedBundleId);
  bodyEl.appendChild(shell);
}

// =========================================================================
// 7. [K]/[H] 宗门功业录星盘奖杯殿（圆形收集环 + 圆形像素奖章星盘 + 底部称号检视舱）
// =========================================================================
export function renderGraphicalAchievementsHall(ui, container, game) {
  const g = game || ui?.game;
  if (!container || !g?.stats) return;
  const prog = Achievements.getAchievementProgress(g);
  const col = Achievements.getCollectionProgress(g);
  const eq = Achievements.getAchievementTitle(g);
  const pct = Math.round((prog.unlocked / Math.max(1, prog.total)) * 100);

  if (!ui._achFilterCh) ui._achFilterCh = 0; // 0 = all
  const list = prog.list.filter(x => ui._achFilterCh === 0 || x.chapter === ui._achFilterCh);
  if (!ui._selectedAchId || !list.some(x => x.id === ui._selectedAchId)) {
    ui._selectedAchId = (list.find(x => x.unlocked) || list[0])?.id;
  }

  const shell = document.createElement('div');
  shell.className = 'v6-constellation-shell';

  // 顶部：功业总览 + 5 大收集进度环 + 章节筛选
  const topBar = document.createElement('div');
  topBar.className = 'v6-astrolabe-topbar';
  const collList = col ? [
    ['奇观', col.landmarks],
    ['灵兽', col.beasts],
    ['科技', col.techs],
    ['功法', col.scrolls],
    ['疆域', col.cosmos],
  ] : [];
  topBar.innerHTML = `
    <div class="v6-astro-era-pill">
      <span class="v6-astro-orb"></span>
      <span>灵枢功业录：<b>${prog.unlocked} / ${prog.total}</b> (${pct}%)</span>
      ${eq ? `<span class="v6-title-banner">佩戴中「${ui._esc(eq.title)}」</span>` : ''}
    </div>
    <div class="v6-astro-legend" id="v6AchCollStrip">
      ${collList.map(([lbl, d]) => `<span class="v6-astro-progress">${lbl} ${d.cur}/${d.total || d.cur}</span>`).join('')}
    </div>
  `;
  shell.appendChild(topBar);

  // 奖章星盘画廊
  const stage = document.createElement('div');
  stage.className = 'v6-medallion-vault-stage';

  const dock = document.createElement('div');
  dock.className = 'v6-tech-inspector-dock';

  const achMap = new Map(Achievements.ACHIEVEMENTS.map(a => [a.id, a]));
  const renderDock = (aid) => {
    const st = list.find(x => x.id === aid) || list[0];
    if (!st) return;
    const ach = achMap.get(st.id);
    if (!ach) return;
    const bUrl = Achievements.getAchievementBadgeURL(ach, st.unlocked);
    const isEq = eq && eq.id === ach.id;
    const rwParts = [];
    if (ach.reward?.credits) rwParts.push(`灵币 +${ach.reward.credits}`);
    if (ach.reward?.science) rwParts.push(`科研 +${ach.reward.science}`);
    if (ach.reward?.daoPoints) rwParts.push(`道果 +${ach.reward.daoPoints}`);

    dock.innerHTML = `
      <div class="v6-dock-emblem ${st.unlocked ? 'done' : 'locked'}">
        <img src="${bUrl}" alt="" draggable="false" />
      </div>
      <div class="v6-dock-main">
        <div class="v6-dock-title-row">
          <b>${ui._esc(ach.name)}</b>
          <span class="v6-dock-era-tag">称号「${ui._esc(ach.title)}」</span>
          ${rwParts.map(r => `<span class="v6-dock-era-tag" style="color:#fde68a">${r}</span>`).join('')}
        </div>
        <div class="v6-dock-desc">${ui._esc(ach.desc)}${st.unlocked && ach.lore ? ` · 「${ui._esc(ach.lore)}」` : ''}</div>
        <div class="v6-dock-prog-row">
          <div class="v6-dock-prog-track"><div class="v6-dock-prog-fill ${st.unlocked ? 'done' : ''}" style="width:${Math.round((st.pct || 0) * 100)}%"></div></div>
          <span class="v6-dock-prog-text mono">${st.unlocked ? '已达成' : `${st.cur}/${st.target}`}</span>
        </div>
      </div>
      <div class="v6-dock-action">
        <button type="button" class="${st.unlocked && !isEq ? 'btn-primary btn-gold' : 'btn-secondary'} btn-sm" id="v6AchEquipBtn" ${!st.unlocked || isEq ? 'disabled' : ''}>
          ${isEq ? '正在佩戴' : st.unlocked ? '佩戴此称号' : '尚未达成'}
        </button>
      </div>
    `;
    dock.querySelector('#v6AchEquipBtn')?.addEventListener('click', () => {
      if (Achievements.equipAchievementTitle(g, ach.id)) {
        g.audio?.play?.('click');
        g.toast?.(`已佩戴称号「${ach.title}」`, 'good');
        renderGraphicalAchievementsHall(ui, container, g);
      }
    });
  };

  const orbEls = new Map();
  for (const st of list) {
    const ach = achMap.get(st.id);
    if (!ach) continue;
    const bUrl = Achievements.getAchievementBadgeURL(ach, st.unlocked);
    const isEq = eq && eq.id === ach.id;
    const node = document.createElement('div');
    node.className = `v6-vault-orb ${st.unlocked ? 'done' : 'locked'} ${ui._selectedAchId === st.id ? 'selected' : ''}`;
    node.innerHTML = `
      <div class="v6-star-medallion">
        <div class="v6-star-ring"></div>
        <img class="v6-star-icon" src="${bUrl}" alt="" draggable="false" />
        <span class="v6-star-cost-badge">${isEq ? '冠' : st.unlocked ? '◆' : `${Math.round((st.pct || 0) * 100)}%`}</span>
      </div>
      <div class="v6-star-label">${ui._esc(ach.name)}</div>
    `;
    node.addEventListener('mouseenter', () => renderDock(st.id));
    node.addEventListener('click', () => {
      ui._selectedAchId = st.id;
      for (const [k, el] of orbEls.entries()) el.classList.toggle('selected', k === st.id);
      renderDock(st.id);
    });
    orbEls.set(st.id, node);
    stage.appendChild(node);
  }

  container.innerHTML = '';
  shell.append(stage, dock);
  renderDock(ui._selectedAchId);
  container.appendChild(shell);
}

// =========================================================================
// 8. [P] 军团整编星盘 / 房间室温星盘 / 天机叙事者神坛
// =========================================================================
export function renderGraphicalArmyDock(ui, bodyEl) {
  const g = ui.game;
  const soldiers = (g.disciples || []).filter(d => d.hp > 0 && (d.role === 'soldier' || d.unitClass));
  const units = Object.values(ARMY_UNITS || {});
  if (!ui._selectedArmyUnitId || !units.some(u => u.id === ui._selectedArmyUnitId)) {
    ui._selectedArmyUnitId = units[0]?.id;
  }

  const shell = document.createElement('div');
  shell.className = 'v6-constellation-shell';

  const stock = Armory.getArmoryStock?.(g) || {};
  const topBar = document.createElement('div');
  topBar.className = 'v6-astrolabe-topbar';
  topBar.innerHTML = `
    <div class="v6-astro-era-pill">
      <span class="v6-astro-orb"></span>
      <span>天工军团整编：现役战团 <b>${soldiers.length}</b> 名</span>
      <span class="v6-astro-progress">军械库弹药 ${stock.ammo || 0} · 枪械 ${stock.rifle || 0}</span>
    </div>
  `;
  shell.appendChild(topBar);

  const stage = document.createElement('div');
  stage.className = 'v6-medallion-vault-stage';
  const dock = document.createElement('div');
  dock.className = 'v6-tech-inspector-dock';

  const recruitUnit = (u) => {
    const locked = !g._devGodMode && u.reqTech && !g.hasTech?.(u.reqTech);
    if (locked) return;
    if (!g.consumeCost(u.cost)) {
      g.toast?.('军备物资不足！可在工坊 [I] 或装配机量产军备套件', 'warn');
      return;
    }
    const w = g.worlds.surface;
    const ang = Math.random() * Math.PI * 2;
    const sx = w.spawnX * TILE_SIZE + Math.cos(ang) * 44;
    const sy = w.spawnY * TILE_SIZE + 38 + Math.sin(ang) * 26;
    const unit = typeof createSiegeUnit === 'function' ? createSiegeUnit(sx, sy, u.id) : createDisciple(sx, sy, 'soldier');
    g.disciples.push(unit);
    g.spawnParticles?.(sx, sy, '#e6bc66', 12);
    g.audio?.play?.('build');
    g.toast?.(`【${u.name} · ${unit.name}】已整编入列！`, 'good');
    ui.renderModal();
  };

  const renderDock = (uid) => {
    const u = units.find(x => x.id === uid) || units[0];
    if (!u) return;
    const locked = !g._devGodMode && u.reqTech && !g.hasTech?.(u.reqTech);
    const reqName = u.reqTech ? (TECHS.find(t => t.id === u.reqTech)?.name || u.reqTech) : '';
    const owned = soldiers.filter(d => d.unitClass === u.id).length;
    const spr = ui._unitSpriteUrl?.(u.id) || pxUrl(g, u.id);

    dock.innerHTML = `
      <div class="v6-dock-emblem ${locked ? 'locked' : 'avail'}">${spr ? `<img src="${spr}" alt="" draggable="false" />` : '<span>兵</span>'}</div>
      <div class="v6-dock-main">
        <div class="v6-dock-title-row">
          <b>${ui._esc(u.name)}</b>
          <span class="v6-dock-era-tag">已列装 ${owned}</span>
          <span class="v6-dock-era-tag">血 ${u.hp} · 攻 ${u.dmg} · 射程 ${u.range} · 破城 ×${u.siegeMult}</span>
        </div>
        <div class="v6-dock-desc">${ui._esc(u.desc)}</div>
        <div class="v6-dock-unlock-strip">${costPillsHtml(ui, g, u.cost)}</div>
      </div>
      <div class="v6-dock-action">
        <button type="button" class="${locked ? 'btn-secondary' : 'btn-primary btn-gold'} btn-sm" id="v6ArmyRecruitBtn" ${locked ? 'disabled' : ''}>
          ${locked ? `需科技：${ui._esc(reqName)}` : '整编入列'}
        </button>
      </div>
    `;
    dock.querySelector('#v6ArmyRecruitBtn')?.addEventListener('click', () => recruitUnit(u));
  };

  const orbEls = new Map();
  for (const u of units) {
    const locked = !g._devGodMode && u.reqTech && !g.hasTech?.(u.reqTech);
    const owned = soldiers.filter(d => d.unitClass === u.id).length;
    const spr = ui._unitSpriteUrl?.(u.id) || pxUrl(g, u.id);
    const node = document.createElement('div');
    node.className = `v6-vault-orb ${locked ? 'locked' : owned > 0 ? 'done' : 'ready'} ${ui._selectedArmyUnitId === u.id ? 'selected' : ''}`;
    node.innerHTML = `
      <div class="v6-star-medallion">
        <div class="v6-star-ring"></div>
        ${spr ? `<img class="v6-star-icon" src="${spr}" alt="" draggable="false" />` : '<span class="v6-star-glyph">兵</span>'}
        <span class="v6-star-cost-badge">${owned > 0 ? `×${owned}` : `攻${u.dmg}`}</span>
      </div>
      <div class="v6-star-label">${ui._esc(u.name)}</div>
    `;
    node.addEventListener('mouseenter', () => renderDock(u.id));
    node.addEventListener('click', () => {
      ui._selectedArmyUnitId = u.id;
      for (const [k, el] of orbEls.entries()) el.classList.toggle('selected', k === u.id);
      renderDock(u.id);
    });
    orbEls.set(u.id, node);
    stage.appendChild(node);
  }
  shell.append(stage, dock);
  renderDock(ui._selectedArmyUnitId);
  bodyEl.appendChild(shell);
}

export function renderGraphicalRoomsConstellation(ui, bodyEl) {
  const g = ui.game;
  const cs = ColonySim.ensureColonySimState(g);
  const rooms = ColonySim.scanRoomsAndTemperatures(g);
  const wealth = ColonySim.computeColonyWealth(g);
  const amb = cs?.ambientTempC ?? 21;

  const shell = document.createElement('div');
  shell.className = 'v6-constellation-shell';

  const topBar = document.createElement('div');
  topBar.className = 'v6-astrolabe-topbar';
  topBar.innerHTML = `
    <div class="v6-astro-era-pill">
      <span class="v6-astro-orb"></span>
      <span>室外气温：<b>${amb}°C</b>${cs?.activeCondition ? ` · ${ui._esc(cs.activeCondition.name)}` : ''}</span>
      <span class="v6-astro-progress">已识别封闭房间 ${rooms.length} 间</span>
    </div>
    <div class="v6-astro-legend">
      <span class="v6-astro-progress">冷库 ${rooms.filter(r => r.isFreezer).length}</span>
      <span class="v6-astro-progress">宗门财富 ${wealth.total}</span>
      <span class="v6-astro-progress">远古密室 ${cs?.ancientDangerOpened ? '已破封' : '封印完好'}</span>
    </div>
  `;
  shell.appendChild(topBar);

  const stage = document.createElement('div');
  stage.className = 'v6-medallion-vault-stage';
  if (rooms.length === 0) {
    stage.innerHTML = '<div class="v6-empty-hint">尚未检测到封闭房间。用墙体与门围出 4 格以上室内空间并放置制冷空调、电暖器、宗门餐桌或监牢床，星盘将实时感应室温与房间品级。</div>';
  } else {
    for (const r of rooms) {
      const iconKey = r.isFreezer ? 'cooler' : r.tables > 0 ? 'dining_table' : r.prisonBeds > 0 ? 'prison_bed' : 'bed_house';
      const u = pxUrl(g, iconKey);
      const node = document.createElement('div');
      node.className = `v6-vault-orb ${r.isFreezer ? 'ready' : 'done'}`;
      node.title = `${r.role} · ${r.grade} · 面积 ${r.area} 格 · 华丽度 ${r.impressiveness}`;
      node.innerHTML = `
        <div class="v6-star-medallion" style="border-color:${r.isFreezer ? '#38bdf8' : '#facc15'}">
          <div class="v6-star-ring"></div>
          ${u ? `<img class="v6-star-icon" src="${u}" alt="" draggable="false" />` : '<span class="v6-star-glyph">室</span>'}
          <span class="v6-star-cost-badge">${r.tempC}°C</span>
        </div>
        <div class="v6-star-label">${ui._esc(r.role)}</div>
        <div style="font-size:10px;color:#94a3b8;margin-top:2px;">${r.grade} · ${r.area}格</div>
      `;
      stage.appendChild(node);
    }
  }

  const dock = document.createElement('div');
  dock.className = 'v6-tech-inspector-dock';
  const hasDining = rooms.some(r => r.tables > 0);
  dock.innerHTML = `
    <div class="v6-dock-emblem ${hasDining ? 'done' : 'avail'}">
      ${pxUrl(g, 'cooler') ? `<img src="${pxUrl(g, 'cooler')}" alt="" draggable="false" />` : '<span>温</span>'}
    </div>
    <div class="v6-dock-main">
      <div class="v6-dock-title-row">
        <b>温控冷库与宗门食堂准则</b>
        <span class="v6-dock-era-tag">${hasDining ? '食堂就绪 (+5 心情)' : '未建食堂 (-3 心情)'}</span>
      </div>
      <div class="v6-dock-desc">封闭室内安装【制冷空调】降至 0°C 以下即成永不腐烂低温冷库；放置【宗门餐桌】消除门人无餐桌吃饭惩罚。</div>
    </div>
    <div class="v6-dock-action">
      <button type="button" class="btn-primary btn-gold btn-sm" id="v6RoomsBuildCoolerBtn">去营造制冷空调</button>
    </div>
  `;
  dock.querySelector('#v6RoomsBuildCoolerBtn')?.addEventListener('click', () => {
    g.buildSelection = 'cooler';
    ui.closeModal();
    g.toast?.('已选定【制冷空调】，装在封闭房间内通电即可制冷至 0°C 以下！', 'good');
  });

  shell.append(stage, dock);
  bodyEl.appendChild(shell);
}

export function renderGraphicalStorytellerAltar(ui, bodyEl) {
  const g = ui.game;
  const cs = ColonySim.ensureColonySimState(g);
  const wealth = ColonySim.computeColonyWealth(g);
  const curId = cs.storyteller || 'classic_chronicler';
  const sts = Object.values(ColonySim.STORYTELLERS);

  const shell = document.createElement('div');
  shell.className = 'v6-constellation-shell';

  const topBar = document.createElement('div');
  topBar.className = 'v6-astrolabe-topbar';
  topBar.innerHTML = `
    <div class="v6-astro-era-pill">
      <span class="v6-astro-orb"></span>
      <span>宗门总财富：<b class="mono">${wealth.total.toLocaleString()}</b></span>
      <span class="v6-astro-progress">建筑 ${wealth.buildings} · 物资 ${wealth.items} · 门人 ${wealth.colonists}</span>
    </div>
    <div class="v6-astro-legend">
      <button type="button" class="btn-primary btn-gold btn-sm" id="v6TriggerIncidentBtn">立即推演一次天机事件</button>
    </div>
  `;
  topBar.querySelector('#v6TriggerIncidentBtn')?.addEventListener('click', () => {
    ColonySim.triggerStorytellerIncident(g);
    ui.renderModal();
  });
  shell.appendChild(topBar);

  // 3 位天道叙事者大星徽
  const stage = document.createElement('div');
  stage.className = 'v6-medallion-vault-stage v6-storyteller-stage';
  for (const st of sts) {
    const active = st.id === curId;
    const u = pxUrl(g, STORYTELLER_EMBLEMS[st.id] || 'academy');
    const card = document.createElement('div');
    card.className = `v6-storyteller-orb-card ${active ? 'active' : ''}`;
    card.innerHTML = `
      <div class="v6-star-medallion" style="width:72px;height:72px;">
        <div class="v6-star-ring"></div>
        ${u ? `<img class="v6-star-icon" style="width:42px;height:42px;" src="${u}" alt="" draggable="false" />` : '<span class="v6-star-glyph">道</span>'}
        <span class="v6-star-cost-badge">${active ? '主宰' : `×${st.raidMult}`}</span>
      </div>
      <div class="v6-storyteller-name">${ui._esc(st.name)}</div>
      <div class="v6-storyteller-desc">${ui._esc(st.desc)}</div>
    `;
    card.addEventListener('click', () => {
      cs.storyteller = st.id;
      g.audio?.play?.('click');
      g.toast?.(`天道叙事者已切换为【${st.name}】`, 'good');
      ui.renderModal();
    });
    stage.appendChild(card);
  }

  // 底部编年纪事舱
  const dock = document.createElement('div');
  dock.className = 'v6-tech-inspector-dock';
  const logs = [...(cs.historyLog || [])].reverse().slice(0, 4);
  dock.innerHTML = `
    <div class="v6-dock-main">
      <div class="v6-dock-title-row"><b>近期天机事件编年</b><span class="v6-dock-era-tag">按财富动态演化</span></div>
      <div class="v6-story-log-list">
        ${logs.length > 0 ? logs.map(l => `<div class="v6-story-log-row"><span class="mono" style="color:#fde68a">第${l.day}日</span><span>${ui._esc(l.event)}</span></div>`).join('') : '<div class="v6-empty-hint">宗门初立风平浪静，点击右上角可立即推演一次天机事件。</div>'}
      </div>
    </div>
  `;

  shell.append(stage, dock);
  bodyEl.appendChild(shell);
}
