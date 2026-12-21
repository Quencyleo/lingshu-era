// 诸天星域无限升维引擎 (九州大陆 → 沧澜灵星 → 太初星系 → 紫微星河 → 鸿蒙星海 → 大千宇宙 → 第N重多元宇宙 ∞)
// 100% 离线确定性生成 + JSON 可存档 + 7种像素风动态星图渲染器

import { FACTIONS, ITEMS, INITIAL_SETTLEMENTS, COSMIC_LAYER_LAWS, COSMIC_RELICS, APEX_TRIAL_CONFIG, NG_PLUS_LAWS } from './config.js';
export { COSMIC_LAYER_LAWS, COSMIC_RELICS, APEX_TRIAL_CONFIG, NG_PLUS_LAWS };

// 诸天宇宙巨构建筑（可在任意我方已统御的外域星域 scale >= 1 上建造）
export const COSMIC_MEGASTRUCTURES = {
  dyson_ring: {
    id: 'dyson_ring',
    name: '戴森聚灵环',
    icon: '☀️',
    color: '#fde047',
    powerBonus: 120,
    warPowerMult: 0.30,
    cost: { alloy_plate: 6, spirit_stone: 35, chip: 6, credits: 450 },
    desc: '环绕星域的聚灵戴森巨环：跨维直供地面宗门电网 +120kW，且全星域远征战力 +30%！',
  },
  dim_cannon: {
    id: 'dim_cannon',
    name: '降维律令炮',
    icon: '☄️',
    color: '#f43f5e',
    siegeGateHalve: true,
    warPowerMult: 0.50,
    cost: { void_crystal: 2, mech_core: 2, siege_kit: 4, credits: 650 },
    desc: '星际法则级重炮：攻城与深空要塞战开局敌方城防与城门耐久直接削半，且全星域战力 +50%！',
  },
  star_hub: {
    id: 'star_hub',
    name: '星海商贸枢纽',
    icon: '💫',
    color: '#38f9d7',
    tributeMult: 2.0,
    cost: { alloy_plate: 5, chip: 6, credits: 520 },
    desc: '跨维自由贸易港：每日跨维朝贡灵币、科研与灵石翻倍，铸就诸天商贸霸业！',
  },
};

function seededRand(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SCALE_PRESETS = [
  {
    index: 0, name: '九州大陆', shortName: '九州', icon: '🗺️',
    visualMode: 'continent', subtitle: '山海九域 · 诸侯逐鹿',
    unitLabel: '城池', taxMult: 1, sealText: '九州灵域图',
  },
  {
    index: 1, name: '沧澜灵星', shortName: '星球', icon: '🌍',
    visualMode: 'planet', subtitle: '环宇八洲 · 灵脉航路',
    unitLabel: '大洲', taxMult: 4, sealText: '沧澜星舆图',
  },
  {
    index: 2, name: '太初星系', shortName: '星系', icon: '🪐',
    visualMode: 'system', subtitle: '九耀凌日 · 戴森天工',
    unitLabel: '行星', taxMult: 16, sealText: '太初星系图',
  },
  {
    index: 3, name: '紫微星河', shortName: '银河', icon: '🌀',
    visualMode: 'galaxy', subtitle: '四臂旋云 · 跃迁星道',
    unitLabel: '星区', taxMult: 64, sealText: '紫微星河图',
  },
  {
    index: 4, name: '鸿蒙星海', shortName: '星海', icon: '✨',
    visualMode: 'starsea', subtitle: '万河互联 · 虫洞仙桥',
    unitLabel: '星系团', taxMult: 256, sealText: '鸿蒙星海图',
  },
  {
    index: 5, name: '大千宇宙', shortName: '宇宙', icon: '🌌',
    visualMode: 'universe', subtitle: '大道织网 · 星辰王座',
    unitLabel: '天域', taxMult: 1024, sealText: '大千宇宙图',
  },
];

export function getScaleMeta(scaleIndex = 0) {
  const s = Math.max(0, Math.floor(Number(scaleIndex) || 0));
  if (s < SCALE_PRESETS.length) return { ...SCALE_PRESETS[s] };
  const tier = s - 5;
  return {
    index: s,
    name: `第 ${tier} 重多元宇宙`,
    shortName: `多元#${tier}`,
    icon: '♾️',
    visualMode: 'multiverse',
    subtitle: `无限叠盒 · 第 ${tier} 重维度鸿蒙战争`,
    unitLabel: '泡宇宙',
    taxMult: Math.round(1024 * Math.pow(4, Math.min(8, tier))),
    sealText: `多元${tier}重图`,
  };
}

const COSMIC_ROSTER = {
  1: [
    { name: '蓬莱浮空洲',   factionName: '东海仙盟',     specialty: '浮空灵晶与商路',   color: '#60a5fa', rel: 35 },
    { name: '昆仑冰晶陆',   factionName: '太阴剑阁',     specialty: '寒冰玄铁与剑阵',   color: '#7dd3fc', rel: 15 },
    { name: '西漠机械佛土', factionName: '赛博禅院',     specialty: '量子舍利与芯片',   color: '#facc15', rel: 25 },
    { name: '南溟玄武海国', factionName: '山海驭兽邦',   specialty: '沧溟巨兽与灵药',   color: '#34d399', rel: 20 },
    { name: '赤道熔核工带', factionName: '赤炎重工联邦', specialty: '聚变核心与火炮',   color: '#f97316', rel: -20 },
    { name: '北极量子神殿', factionName: '硅基先知会',   specialty: '超导算力矩阵',     color: '#a78bfa', rel: -35 },
    { name: '幽冥尸潮暗陆', factionName: '白骨冥渊教',   specialty: '亡灵血煞魔源',     color: '#ef4444', rel: -80 },
  ],
  2: [
    { name: '太白玄铁星',   factionName: '天工矿业星邦', specialty: '高纯星际玄铁',     color: '#e2e8f0', rel: 25 },
    { name: '荧惑赤炎星',   factionName: '火星机甲军团', specialty: '轨道重炮与机甲核', color: '#f97316', rel: -15 },
    { name: '岁星灵木巨环', factionName: '万木仙宗星港', specialty: '星际灵田生态环',   color: '#69db7c', rel: 30 },
    { name: '镇星八卦环星', factionName: '墨家戴森同盟', specialty: '行星环灵能电网',   color: '#e9c46a', rel: 20 },
    { name: '辰星硅基水星', factionName: '太乙量子神朝', specialty: '太阳熔炉芯片厂',   color: '#38bdf8', rel: -10 },
    { name: '紫微天宫星港', factionName: '硅基南天庭',   specialty: '天兵跃迁母舰',     color: '#c084fc', rel: -45 },
    { name: '计都暗影死星', factionName: '熵寂死星帝国', specialty: '反物质尸煞星核',   color: '#ef4444', rel: -85 },
  ],
  3: [
    { name: '天狼剑修星区', factionName: '北斗御剑圣域', specialty: '光年剑阵与星铁',   color: '#60a5fa', rel: 20 },
    { name: '须弥机械佛国', factionName: '机械佛国净土', specialty: '万佛算力莲座',     color: '#facc15', rel: 30 },
    { name: '太乙量子星朝', factionName: '太乙量子神朝', specialty: '银河级曲率引擎',   color: '#38bdf8', rel: 0 },
    { name: '万象星商枢纽', factionName: '青云星河商会', specialty: '跨旋臂灵石期货',   color: '#e9c46a', rel: 45 },
    { name: '硅基凌霄星域', factionName: '硅基南天庭',   specialty: '南天门星舰舰队',   color: '#c084fc', rel: -35 },
    { name: '母巢深渊悬臂', factionName: '虚空虫族魔宗', specialty: '虫潮噬星生物核',   color: '#f43f5e', rel: -70 },
    { name: '归墟黑洞死域', factionName: '熵寂死星帝国', specialty: '奇点坍缩湮灭炮',   color: '#ef4444', rel: -90 },
  ],
  4: [
    { name: '仙女座剑海团', factionName: '九霄剑海星盟', specialty: '跨星系剑道长河',   color: '#60a5fa', rel: 15 },
    { name: '鸿蒙算力巨网', factionName: '墨家超维议会', specialty: '星系级量子天网',   color: '#a78bfa', rel: 25 },
    { name: '净土莲华星团', factionName: '机械佛国星海', specialty: '恒星舍利供能塔',   color: '#facc15', rel: 20 },
    { name: '阿修罗战神团', factionName: '修罗赛博帝国', specialty: '星海无畏泰坦舰',   color: '#f97316', rel: -30 },
    { name: '轮回虫海星渊', factionName: '虚空虫族魔宗', specialty: '吞噬星河菌毯网',   color: '#ec4899', rel: -65 },
    { name: '拉莱耶迷雾海', factionName: '克苏鲁星海教', specialty: '不可名状星海古符', color: '#8b5cf6', rel: -75 },
    { name: '暗物质帝庭团', factionName: '混沌古神议会', specialty: '暗能法则结晶',     color: '#ef4444', rel: -85 },
  ],
  5: [
    { name: '太上维度神国', factionName: '太上量子道庭', specialty: '法则重写灵枢核',   color: '#38bdf8', rel: 10 },
    { name: '永恒戴森莲域', factionName: '机械佛国大千', specialty: '宇宙级灵能莲海',   color: '#facc15', rel: 20 },
    { name: '光速御剑天穹', factionName: '太初剑尊宇宙', specialty: '斩断因果诛仙阵',   color: '#60a5fa', rel: 15 },
    { name: '逆熵天工仙界', factionName: '墨家逆熵神盟', specialty: '永动宇宙装配矩阵', color: '#a78bfa', rel: 25 },
    { name: '深空梦魇神域', factionName: '克苏鲁星海教', specialty: '群星旧日支配核',   color: '#c084fc', rel: -60 },
    { name: '混沌古神议会', factionName: '混沌古神议会', specialty: '鸿蒙初开古神血',   color: '#f97316', rel: -75 },
    { name: '终焉熵寂魔庭', factionName: '熵寂死星帝国', specialty: '热寂终结神兵',     color: '#ef4444', rel: -90 },
  ],
};

const MULTI_PREFIX = ['太虚', '鸿蒙', '量子', '混沌', '九霄', '赛博', '无量', '紫霄', '玄黄', '星穹', '归墟', '太乙', '青冥', '万象'];
const MULTI_CORE = ['仙朝', '机械佛国', '硅基天庭', '虚空虫宗', '古神议会', '星海剑域', '天工矩阵', '克苏鲁教', '熵寂帝国', '灵枢商盟'];
const MULTI_SUFFIX = ['泡宇宙', '超弦域', '维度海', '奇点境', '星渊界', '法则庭'];
const MULTI_SPECS = ['超维因果律芯片', '多元灵脉共振炉', '无限折叠剑阵', '高维机甲星核', '混沌太极本源', '逆熵星海算力', '鸿蒙不灭金丹'];
const MULTI_COLORS = ['#60a5fa', '#facc15', '#a78bfa', '#f97316', '#f43f5e', '#34d399', '#e879f9', '#fb7185'];

function _homeNameForScale(game, scaleIndex) {
  const sect = game?.sectName || '太初宗';
  if (scaleIndex === 1) return `${sect}·母陆`;
  if (scaleIndex === 2) return '沧澜母星';
  if (scaleIndex === 3) return '太初主星系';
  if (scaleIndex === 4) return '紫微母银河';
  if (scaleIndex === 5) return '鸿蒙母星海';
  return `第${scaleIndex - 5}重母宇宙`;
}

function _generateLayerLaws(scaleIndex) {
  const s = Math.max(0, Math.floor(Number(scaleIndex) || 0));
  if (s < 2) return [];
  const allLaws = Object.values(COSMIC_LAYER_LAWS);
  const rand = seededRand(s * 5417 + 773);
  const count = s === 2 ? 1 : 2;
  const pool = [...allLaws];
  const picked = [];
  for (let i = 0; i < count && pool.length > 0; i++) {
    const idx = Math.floor(rand() * pool.length);
    const law = pool.splice(idx, 1)[0];
    picked.push({ id: law.id, name: law.name, icon: law.icon, color: law.color, tag: law.tag, desc: law.desc, effects: { ...law.effects } });
  }
  return picked;
}

function _generateCosmicLayer(game, scaleIndex) {
  const meta = getScaleMeta(scaleIndex);
  const rand = seededRand(scaleIndex * 9187 + 2026);
  // 真实成长曲线守军（与无领地雪球的真实实力、巨构、遗物平滑匹配）
  const baseGarrison = Math.round(135 * Math.pow(1.65, Math.min(12, scaleIndex - 1)));
  const taxScale = Math.pow(3.0, Math.min(9, scaleIndex - 1));
  const cx = 310;
  const cy = 280;

  // 预设各视觉模式的清晰布局坐标，避免重叠
  const planetSlots = [
    [220, 260], [385, 200], [280, 155], [185, 345],
    [355, 365], [435, 295], [290, 415], [415, 130],
  ];
  const starSeaSlots = [
    [135, 280], [235, 135], [415, 125], [515, 240],
    [475, 405], [320, 445], [165, 425], [315, 265],
  ];
  const universeSlots = [
    [310, 280], [160, 140], [460, 140], [525, 285],
    [455, 435], [310, 465], [160, 430], [100, 275],
  ];

  const nodes = [];
  const roster = COSMIC_ROSTER[scaleIndex];

  for (let i = 0; i < 8; i++) {
    const isHome = i === 0;
    let x = cx;
    let y = cy;
    let orbitR = 0;
    let orbitAngle = 0;
    let orbitSpeed = 0;

    if (meta.visualMode === 'planet') {
      [x, y] = planetSlots[i];
    } else if (meta.visualMode === 'system') {
      orbitR = 54 + i * 27;
      orbitAngle = i * 0.92 + rand() * 0.4;
      orbitSpeed = (i % 2 === 0 ? 1 : -1) * (0.28 / (1 + i * 0.28));
      x = Math.round(cx + Math.cos(orbitAngle) * orbitR);
      y = Math.round(cy + Math.sin(orbitAngle) * orbitR * 0.86);
    } else if (meta.visualMode === 'galaxy') {
      const arm = i % 4;
      const dist = isHome ? 64 : 88 + i * 20;
      const ang = arm * (Math.PI / 2) + dist * 0.0115 + 0.35;
      x = Math.round(cx + Math.cos(ang) * dist);
      y = Math.round(cy + Math.sin(ang) * dist * 0.86);
    } else if (meta.visualMode === 'starsea') {
      [x, y] = starSeaSlots[i];
    } else if (meta.visualMode === 'universe') {
      [x, y] = universeSlots[i];
    } else {
      // multiverse: 中心母宇宙 + 外环七重八卦泡宇宙
      if (isHome) {
        x = cx; y = cy;
      } else {
        const ang = ((i - 1) / 7) * Math.PI * 2 - Math.PI / 2;
        orbitR = 178 + (i % 2) * 18;
        orbitAngle = ang;
        orbitSpeed = 0.08;
        x = Math.round(cx + Math.cos(ang) * orbitR);
        y = Math.round(cy + Math.sin(ang) * orbitR * 0.9);
      }
    }

    if (isHome) {
      nodes.push({
        id: `s${scaleIndex}_home`,
        name: _homeNameForScale(game, scaleIndex),
        faction: 'player',
        factionName: game?.sectName || '我方宗门',
        isHome: true,
        scaleIndex,
        cosmicScale: scaleIndex,
        megastructures: [],
        x, y, orbitR, orbitAngle, orbitSpeed,
        pop: Math.round(1200 * Math.pow(5, Math.min(7, scaleIndex))),
        garrison: Math.round(baseGarrison * 0.6),
        tax: 0,
        sciTax: 0,
        spiritTax: 0,
        specialty: '升维母巢 · 万界枢纽',
        relation: 100,
        color: '#38f9d7',
      });
      continue;
    }

    let name, factionName, specialty, color, rel;
    if (roster && roster[i - 1]) {
      const r = roster[i - 1];
      name = r.name;
      factionName = r.factionName;
      specialty = r.specialty;
      color = r.color;
      rel = r.rel;
    } else {
      const pfx = MULTI_PREFIX[(scaleIndex * 3 + i * 5) % MULTI_PREFIX.length];
      const core = MULTI_CORE[(scaleIndex * 2 + i * 3) % MULTI_CORE.length];
      const sfx = MULTI_SUFFIX[(scaleIndex + i) % MULTI_SUFFIX.length];
      name = `${pfx}${core.slice(0, 2)}${sfx}`;
      factionName = `${pfx}${core}`;
      specialty = MULTI_SPECS[(scaleIndex + i * 2) % MULTI_SPECS.length];
      color = MULTI_COLORS[(scaleIndex + i) % MULTI_COLORS.length];
      rel = Math.round(30 - i * 16 + (rand() - 0.5) * 18);
    }

    const tierFactor = 0.65 + i * 0.24;
    nodes.push({
      id: `s${scaleIndex}_n${i}`,
      name,
      faction: `cosmic_${scaleIndex}_${i}`,
      factionName,
      isHome: false,
      scaleIndex,
      cosmicScale: scaleIndex,
      megastructures: [],
      x, y, orbitR, orbitAngle, orbitSpeed,
      pop: Math.round((800 + i * 450) * Math.pow(4.5, Math.min(7, scaleIndex))),
      garrison: Math.round(baseGarrison * tierFactor),
      tax: Math.round((95 + i * 32) * taxScale),
      sciTax: Math.round((16 + i * 6) * Math.pow(1.9, Math.min(8, scaleIndex - 1))),
      spiritTax: Math.round((6 + i * 3) * Math.pow(1.75, Math.min(8, scaleIndex - 1))),
      specialty,
      relation: Math.max(-95, Math.min(60, rel)),
      color,
    });
  }

  return nodes;
}

export const MAX_COSMIC_SCALE = 64;

function _isPlainObj(v) {
  return !!(v && typeof v === 'object' && !Array.isArray(v));
}

function _sanitizeCosmicNode(node, scaleIndex) {
  if (!_isPlainObj(node)) return null;
  if (typeof node.id !== 'string' || !node.id.trim() || node.id.length > 64) return null;
  const x = (typeof node.x === 'number' && Number.isFinite(node.x)) ? node.x : 310;
  const y = (typeof node.y === 'number' && Number.isFinite(node.y)) ? node.y : 280;
  const garrison = (typeof node.garrison === 'number' && Number.isFinite(node.garrison) && node.garrison >= 0)
    ? Math.min(1e7, Math.round(node.garrison))
    : 10;
  const tax = (typeof node.tax === 'number' && Number.isFinite(node.tax) && node.tax >= 0) ? Math.min(1e9, node.tax) : 0;
  const sciTax = (typeof node.sciTax === 'number' && Number.isFinite(node.sciTax) && node.sciTax >= 0) ? Math.min(1e9, node.sciTax) : 0;
  const spiritTax = (typeof node.spiritTax === 'number' && Number.isFinite(node.spiritTax) && node.spiritTax >= 0) ? Math.min(1e9, node.spiritTax) : 0;
  const relation = (typeof node.relation === 'number' && Number.isFinite(node.relation))
    ? Math.max(-100, Math.min(100, Math.round(node.relation)))
    : 0;
  const megastructures = Array.isArray(node.megastructures)
    ? Array.from(new Set(node.megastructures.filter(mid => typeof mid === 'string' && Object.hasOwn(COSMIC_MEGASTRUCTURES, mid))))
    : [];
  return {
    ...node,
    id: node.id.trim(),
    name: (typeof node.name === 'string' && node.name.trim()) ? node.name.trim().slice(0, 48) : '未知星域',
    faction: (typeof node.faction === 'string' && node.faction.trim()) ? node.faction.trim().slice(0, 32) : 'neutral',
    factionName: (typeof node.factionName === 'string' && node.factionName.trim()) ? node.factionName.trim().slice(0, 48) : '星域诸侯',
    x,
    y,
    garrison,
    tax,
    sciTax,
    spiritTax,
    relation,
    cosmicScale: scaleIndex,
    scaleIndex,
    megastructures,
  };
}

export function sanitizeCosmicState(raw, { strictUnlockedLayers = true } = {}) {
  const base = {
    maxScale: 0, viewingScale: 0, layers: {}, layerLaws: {}, relics: [],
    pendingRelicChoices: [], scaleProofs: {}, spaceWinsByScale: {},
    orbitalShipLocation: null, orbitalSupportBuff: null, lastOrbitalSupportAt: -999,
  };
  if (!_isPlainObj(raw)) return base;

  const cleanLayers = {};
  let highestLayerScale = 0;
  if (_isPlainObj(raw.layers)) {
    for (const [key, nodes] of Object.entries(raw.layers)) {
      if (!/^[1-9]\d*$/.test(key)) continue;
      const s = Number(key);
      if (!Number.isSafeInteger(s) || s < 1 || s > MAX_COSMIC_SCALE) continue;
      if (!Array.isArray(nodes)) continue;
      const validNodes = [];
      for (const n of nodes.slice(0, 32)) {
        const clean = _sanitizeCosmicNode(n, s);
        if (clean) validNodes.push(clean);
      }
      if (validNodes.length > 0) {
        cleanLayers[String(s)] = validNodes;
        if (s > highestLayerScale) highestLayerScale = s;
      }
    }
  }

  let maxScale = 0;
  if (typeof raw.maxScale === 'number' && Number.isSafeInteger(raw.maxScale) && raw.maxScale >= 0) {
    if (strictUnlockedLayers) {
      maxScale = Math.min(MAX_COSMIC_SCALE, raw.maxScale, highestLayerScale);
    } else if (raw.maxScale <= MAX_COSMIC_SCALE) {
      maxScale = raw.maxScale;
    } else {
      // 运行时被篡改至超大尺度（如 1e20）时立即收敛至真实已解锁层上限，彻底防死循环
      maxScale = Math.min(MAX_COSMIC_SCALE, highestLayerScale);
    }
  } else {
    maxScale = Math.min(MAX_COSMIC_SCALE, highestLayerScale);
  }

  let viewingScale = 0;
  if (typeof raw.viewingScale === 'number' && Number.isSafeInteger(raw.viewingScale) && raw.viewingScale >= 0) {
    viewingScale = Math.min(maxScale, raw.viewingScale);
  }

  const cleanLayerLaws = {};
  if (_isPlainObj(raw.layerLaws)) {
    for (const [key, laws] of Object.entries(raw.layerLaws)) {
      if (!/^[1-9]\d*$/.test(key)) continue;
      const s = Number(key);
      if (!Number.isSafeInteger(s) || s < 1 || s > MAX_COSMIC_SCALE) continue;
      if (Array.isArray(laws)) {
        cleanLayerLaws[String(s)] = laws.filter(l => typeof l === 'string' && Object.hasOwn(COSMIC_LAYER_LAWS, l)).slice(0, 8);
      }
    }
  }

  const relics = Array.isArray(raw.relics)
    ? Array.from(new Set(raw.relics.filter(r => typeof r === 'string' && Object.hasOwn(COSMIC_RELICS, r))))
    : [];
  const pendingRelicChoices = Array.isArray(raw.pendingRelicChoices)
    ? Array.from(new Set(raw.pendingRelicChoices.filter(r => typeof r === 'string' && Object.hasOwn(COSMIC_RELICS, r)))).slice(0, 6)
    : [];

  const cleanProofs = {};
  if (_isPlainObj(raw.scaleProofs)) {
    for (const [key, val] of Object.entries(raw.scaleProofs)) {
      if (!/^\d+$/.test(key)) continue;
      const s = Number(key);
      if (!Number.isSafeInteger(s) || s < 0 || s > MAX_COSMIC_SCALE || !_isPlainObj(val)) continue;
      cleanProofs[String(s)] = {
        manualWins: (typeof val.manualWins === 'number' && Number.isFinite(val.manualWins) && val.manualWins >= 0) ? Math.floor(val.manualWins) : 0,
        allies: (typeof val.allies === 'number' && Number.isFinite(val.allies) && val.allies >= 0) ? Math.floor(val.allies) : 0,
      };
    }
  }

  const cleanWins = {};
  if (_isPlainObj(raw.spaceWinsByScale)) {
    for (const [key, val] of Object.entries(raw.spaceWinsByScale)) {
      if (!/^\d+$/.test(key)) continue;
      const s = Number(key);
      if (!Number.isSafeInteger(s) || s < 0 || s > MAX_COSMIC_SCALE) continue;
      if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
        cleanWins[String(s)] = Math.floor(val);
      }
    }
  }

  const orbitalShipLocation = _isPlainObj(raw.orbitalShipLocation)
    ? {
        ...raw.orbitalShipLocation,
        scale: (typeof raw.orbitalShipLocation.scale === 'number' && Number.isSafeInteger(raw.orbitalShipLocation.scale) && raw.orbitalShipLocation.scale >= 0)
          ? Math.min(maxScale, raw.orbitalShipLocation.scale)
          : 0,
        nodeId: typeof raw.orbitalShipLocation.nodeId === 'string' ? raw.orbitalShipLocation.nodeId.slice(0, 64) : null,
      }
    : null;
  const orbitalSupportBuff = _isPlainObj(raw.orbitalSupportBuff) ? { ...raw.orbitalSupportBuff } : null;
  const lastOrbitalSupportAt = Number.isFinite(raw.lastOrbitalSupportAt) ? raw.lastOrbitalSupportAt : -999;

  return {
    maxScale,
    viewingScale,
    layers: cleanLayers,
    layerLaws: cleanLayerLaws,
    relics,
    pendingRelicChoices,
    scaleProofs: cleanProofs,
    spaceWinsByScale: cleanWins,
    orbitalShipLocation,
    orbitalSupportBuff,
    lastOrbitalSupportAt,
  };
}

export function ensureCosmicState(game) {
  if (!game) {
    return sanitizeCosmicState(null, { strictUnlockedLayers: false });
  }
  if (!_isPlainObj(game.cosmos)) {
    game.cosmos = sanitizeCosmicState(null, { strictUnlockedLayers: false });
    return game.cosmos;
  }
  const c = game.cosmos;
  if (!_isPlainObj(c.layers)) c.layers = {};
  let highestLayerScale = 0;
  for (const [key, nodes] of Object.entries(c.layers)) {
    if (!/^[1-9]\d*$/.test(key)) {
      delete c.layers[key];
      continue;
    }
    const s = Number(key);
    if (!Number.isSafeInteger(s) || s < 1 || s > MAX_COSMIC_SCALE || !Array.isArray(nodes)) {
      delete c.layers[key];
      continue;
    }
    let hasBad = false;
    for (let i = 0; i < nodes.length; i++) {
      if (!_isPlainObj(nodes[i]) || typeof nodes[i].id !== 'string' || !nodes[i].id.trim()) {
        hasBad = true;
        break;
      }
    }
    if (hasBad) {
      const filtered = nodes.map(n => _sanitizeCosmicNode(n, s)).filter(Boolean);
      if (filtered.length > 0) c.layers[key] = filtered;
      else { delete c.layers[key]; continue; }
    }
    if (c.layers[key].length > 0 && s > highestLayerScale) highestLayerScale = s;
  }
  if (typeof c.maxScale !== 'number' || !Number.isSafeInteger(c.maxScale) || c.maxScale < 0) {
    c.maxScale = highestLayerScale;
  } else if (c.maxScale > MAX_COSMIC_SCALE) {
    c.maxScale = Math.min(MAX_COSMIC_SCALE, highestLayerScale);
  }
  if (typeof c.viewingScale !== 'number' || !Number.isSafeInteger(c.viewingScale) || c.viewingScale < 0) {
    c.viewingScale = 0;
  }
  if (c.viewingScale > c.maxScale) c.viewingScale = c.maxScale;
  if (!_isPlainObj(c.layerLaws)) c.layerLaws = {};
  if (!Array.isArray(c.relics)) c.relics = [];
  if (!Array.isArray(c.pendingRelicChoices)) c.pendingRelicChoices = [];
  if (!_isPlainObj(c.scaleProofs)) c.scaleProofs = {};
  if (!_isPlainObj(c.spaceWinsByScale)) c.spaceWinsByScale = {};
  if (c.orbitalShipLocation === undefined) c.orbitalShipLocation = null;
  if (c.orbitalSupportBuff === undefined) c.orbitalSupportBuff = null;
  if (!Number.isFinite(c.lastOrbitalSupportAt)) c.lastOrbitalSupportAt = -999;
  return c;
}

// ============================================================================
// v3.0 轨道【巡天母舰】诸天战力解析、船坞跨星域跃迁与悬停支援
// ============================================================================

function _collectOrbitalShipPartTokens(ship) {
  const tokens = [];
  if (!ship || typeof ship !== 'object') return tokens;
  const pushCell = (cell) => {
    if (!cell) return;
    if (typeof cell === 'string') {
      tokens.push(cell);
    } else if (typeof cell === 'object') {
      if (cell.hp !== undefined && Number(cell.hp) <= 0) return;
      const id = cell.moduleId || cell.type || cell.partId || cell.id || cell.itemId || cell.kind;
      if (typeof id === 'string' && id) tokens.push(id);
    }
  };
  // 优先读取 vehicles.js 权威甲板映射 ship.modules ({ "gx,gy": { gx, gy, moduleId, hp, maxHp } })
  if (ship.modules && typeof ship.modules === 'object') {
    if (Array.isArray(ship.modules)) {
      for (const m of ship.modules) pushCell(m);
    } else {
      for (const m of Object.values(ship.modules)) pushCell(m);
    }
  }
  if (tokens.length === 0 && Array.isArray(ship.grid)) {
    for (const row of ship.grid) {
      if (Array.isArray(row)) {
        for (const cell of row) pushCell(cell);
      } else {
        pushCell(row);
      }
    }
  } else if (tokens.length === 0 && ship.grid && typeof ship.grid === 'object') {
    for (const val of Object.values(ship.grid)) pushCell(val);
  }
  if (tokens.length === 0 && Array.isArray(ship.parts)) {
    for (const p of ship.parts) pushCell(p);
  } else if (tokens.length === 0 && ship.parts && typeof ship.parts === 'object') {
    for (const val of Object.values(ship.parts)) pushCell(val);
  }
  return tokens;
}

/** 统一解析 game.vehicles.orbitalShip（巡天母舰）的诸天战力、曲率航程与悬停支援规格 */
export function getOrbitalShipCosmicMetrics(game) {
  const cosmos = ensureCosmicState(game);
  const ship = game?.vehicles?.orbitalShip;
  const defaultLocScale = Number.isFinite(ship?.scaleIndex)
    ? Math.max(0, Math.floor(ship.scaleIndex))
    : (Number.isFinite(cosmos.orbitalShipLocation?.scale)
      ? Math.max(0, Math.floor(cosmos.orbitalShipLocation.scale))
      : (Number.isFinite(ship?.currentScale) ? Math.max(0, Math.floor(ship.currentScale)) : 0));
  const defaultLocNode = (typeof ship?.nodeId === 'string' && ship.nodeId)
    ? ship.nodeId
    : (cosmos.orbitalShipLocation?.nodeId || ship?.currentNodeId || null);

  if (!ship || typeof ship !== 'object') {
    return {
      active: false,
      operational: false,
      name: '巡天仙舰',
      moduleCount: 0,
      crewCount: 0,
      powerBonus: 0,
      warpRange: 0,
      canWarpToScale: 0,
      shieldBonus: 0,
      lanceDamage: 0,
      hasBridge: false,
      hasWarp: false,
      hasLance: false,
      hasDropPod: false,
      tributeBonusMult: 1,
      siegeReduction: 0,
      currentScale: 0,
      currentNodeId: null,
      supportActive: false,
      supportMode: null,
    };
  }

  const tokens = _collectOrbitalShipPartTokens(ship);
  const st = (ship.stats && typeof ship.stats === 'object') ? ship.stats : {};

  let hullCount = 0;
  let bridgeCount = 0;
  let warpCount = 0;
  let reactorCount = 0;
  let shieldCount = 0;
  let lanceCount = 0;
  let ecoCount = 0;
  let cultCount = 0;
  let dropPodCount = 0;

  for (const tok of tokens) {
    const k = String(tok).toLowerCase();
    if (k === 'ship_hull' || k === 'ship_hull_core') { hullCount++; bridgeCount++; continue; }
    if (k === 'warp_engine' || k === 'ship_warp_reactor') { warpCount++; reactorCount++; continue; }
    if (k === 'orbital_lance' || k === 'ship_shield_lance') { shieldCount++; lanceCount++; continue; }
    if (k === 'bio_dome' || k === 'ship_habitat_pod') { ecoCount++; cultCount++; dropPodCount++; continue; }
    if (k === 'command_bridge' || k.includes('bridge') || k.includes('cockpit')) bridgeCount++;
    else if (k === 'warp_drive' || k.includes('warp')) warpCount++;
    else if (k === 'fusion_reactor' || k.includes('reactor') || k.includes('fusion')) reactorCount++;
    else if (k === 'shield_gen' || k.includes('shield')) shieldCount++;
    else if (k === 'bow_orbital_lance' || k.includes('lance') || k.includes('cannon') || k.includes('weapon') || k.includes('turret')) lanceCount++;
    else if (k === 'eco_farm_bay' || k.includes('eco') || k.includes('farm')) ecoCount++;
    else if (k === 'cultivation_chamber' || k.includes('cultiv') || k.includes('medit') || k.includes('habitat')) cultCount++;
    else if (k === 'drop_pod_bay' || k.includes('drop') || k.includes('pod') || k.includes('lander')) dropPodCount++;
    else hullCount++;
  }

  const moduleCount = Math.max(tokens.length, Math.max(0, Math.floor(Number(st.moduleCount || st.partsCount || 0))));

  // 统计实际存活并登舰驻守的活体门人
  const rawCrew = Array.isArray(ship.crewIds) ? ship.crewIds
    : (Array.isArray(ship.crew) ? ship.crew
      : (Array.isArray(ship.assignedDisciples) ? ship.assignedDisciples : []));
  const disciples = Array.isArray(game?.disciples) ? game.disciples : [];
  let crewCount = 0;
  let crewRealmSum = 0;
  if (rawCrew.length > 0) {
    for (const c of rawCrew) {
      if (typeof c === 'string') {
        const d = disciples.find(x => x && (x.id === c || x.name === c));
        if (d) {
          if (d.hp > 0 && !d.dead) {
            crewCount++;
            crewRealmSum += Math.max(1, Number(d.level || d.realm || 1));
          }
        } else {
          crewCount++;
          crewRealmSum += 1;
        }
      } else if (c && typeof c === 'object' && (c.hp === undefined || c.hp > 0) && !c.dead) {
        crewCount++;
        crewRealmSum += Math.max(1, Number(c.level || c.realm || 1));
      }
    }
  } else if (Number.isFinite(st.crewCount) && st.crewCount > 0) {
    crewCount = Math.floor(st.crewCount);
    crewRealmSum = crewCount;
  }

  const hasBridge = !!(bridgeCount > 0 || st.hasBridge || st.isOperational || ship.operational);
  const effectiveWarpCount = Math.max(warpCount, Math.floor(Number(st.warpCount) || 0));
  const hasWarp = !!(st.hasWarp === true || (st.hasWarp === undefined && (effectiveWarpCount > 0 || (Number(st.warpRange) || 0) > 0)));
  const hasLance = !!(st.hasLance === true || (st.hasLance === undefined && (lanceCount > 0 || (Number(st.lanceDmg || st.firepower || st.attack) || 0) > 0)));
  const hasDropPod = !!(st.hasDropPod === true || (st.hasDropPod === undefined && dropPodCount > 0));

  const active = !!(ship.unlocked || st.isOperational || ship.operational || ship.launched || moduleCount > 0);
  const operational = !!(
    (st.isOperational === true)
    || (ship.operational === true)
    || (st.isOperational === undefined && active && moduleCount >= 1 && (hasBridge || hullCount + warpCount + reactorCount + shieldCount + lanceCount >= 2))
  );

  // 综合巡天母舰诸天战力：优先融合 vehicles.js 权威 stats.combatPower 与网格模块权重，不吃领地 25% 上限
  const gridScore = hullCount * 18 + bridgeCount * 32 + warpCount * 28 + reactorCount * 26
    + shieldCount * 34 + lanceCount * 48 + ecoCount * 14 + cultCount * 18 + dropPodCount * 24;
  const statPower = Number.isFinite(st.warPower) ? st.warPower
    : (Number.isFinite(st.combatPower) ? st.combatPower
      : (Number.isFinite(st.power) ? st.power : 0));
  // 若 vehicles.js 已将 crewMult 乘入 combatPower，避免重复双算，仅取两者较高值
  const crewPower = crewCount * 16 + crewRealmSum * 6;
  const rawPower = operational
    ? Math.max(gridScore + crewPower, Math.round(statPower))
    : 0;
  const powerBonus = Math.max(0, Math.min(2400, Math.round(rawPower)));

  const warpRange = operational
    ? Math.max(
        Math.floor(Number(st.warpRange) || 0),
        hasWarp ? Math.min(12, 1 + Math.max(1, effectiveWarpCount) * 2) : 0
      )
    : 0;
  const canWarpToScale = operational ? Math.min(cosmos.maxScale, Math.max(defaultLocScale, warpRange)) : 0;
  const shieldBonus = operational
    ? Math.max(Math.round(Number(st.shieldCap || st.maxShield || st.shield) || 0), shieldCount * 240 + reactorCount * 40)
    : 0;
  const lanceDamage = operational
    ? Math.max(Math.round(Number(st.lanceDmg || st.firepower) || 0), lanceCount * 320 + bridgeCount * 60)
    : 0;
  const tributeBonusMult = operational
    ? Number(Math.min(1.40, 1 + ecoCount * 0.08 + cultCount * 0.04).toFixed(3))
    : 1;
  const siegeReduction = operational && hasLance
    ? Number(Math.min(0.35, 0.16 + Math.max(1, lanceCount) * 0.06).toFixed(3))
    : 0;

  const buff = cosmos.orbitalSupportBuff;
  const curDay = Math.max(1, Math.floor(Number(game?.day) || 1));
  const supportActive = !!(operational && buff && Number(buff.expiresDay || 0) >= curDay);

  return {
    active,
    operational,
    name: typeof ship.name === 'string' && ship.name.trim() ? ship.name.trim() : '太初·巡天仙舰',
    moduleCount,
    crewCount,
    powerBonus,
    warpRange,
    canWarpToScale,
    shieldBonus,
    lanceDamage,
    hasBridge,
    hasWarp,
    hasLance,
    hasDropPod,
    tributeBonusMult,
    siegeReduction,
    currentScale: defaultLocScale,
    currentNodeId: defaultLocNode,
    hoveringContinent: !!(ship.hoveringContinent || defaultLocScale === 0),
    supportActive,
    supportMode: supportActive ? buff.mode : null,
  };
}

export function getCosmicLayerLaws(game, scaleIndex = 0) {
  const s = Math.max(0, Math.floor(Number(scaleIndex) || 0));
  if (s < 2) return [];
  const cosmos = ensureCosmicState(game);
  const key = String(s);
  if (!Array.isArray(cosmos.layerLaws[key]) || cosmos.layerLaws[key].length === 0) {
    cosmos.layerLaws[key] = _generateLayerLaws(s);
  }
  const laws = cosmos.layerLaws[key].map(entry => {
    const id = typeof entry === 'string' ? entry : entry?.id;
    const def = (typeof id === 'string' && Object.hasOwn(COSMIC_LAYER_LAWS, id)) ? COSMIC_LAYER_LAWS[id] : null;
    return def ? { ...def, effects: { ...def.effects } } : null;
  }).filter(Boolean);

  // 若处于轮回飞升 (NG+)，其携带的宇宙法则恒定铭刻于高维星域（去重）
  const carriedId = game?.ngPlus?.active ? game.ngPlus.carriedLawId : null;
  if (typeof carriedId === 'string' && Object.hasOwn(COSMIC_LAYER_LAWS, carriedId)) {
    if (!laws.some(l => l.id === carriedId)) {
      const cDef = COSMIC_LAYER_LAWS[carriedId];
      laws.push({ ...cDef, fromNgPlus: true, effects: { ...cDef.effects } });
    }
  }
  return laws;
}

export function getNgPlusState(game) {
  const raw = game?.ngPlus;
  if (!raw || typeof raw !== 'object' || !raw.active) {
    return {
      active: false,
      cycle: Math.max(0, Number(raw?.cycle || 0)),
      carriedLawId: null,
      carriedLawName: '',
      carriedRelicId: null,
      title: '',
      enemyHpMult: 1,
      enemyDmgMult: 1,
      history: Array.isArray(raw?.history) ? raw.history : [],
      pastBonds: raw?.pastBonds && typeof raw.pastBonds === 'object' ? raw.pastBonds : {},
    };
  }
  const lawId = (typeof raw.carriedLawId === 'string' && Object.hasOwn(NG_PLUS_LAWS, raw.carriedLawId))
    ? raw.carriedLawId : null;
  const relicId = (typeof raw.carriedRelicId === 'string' && Object.hasOwn(COSMIC_RELICS, raw.carriedRelicId))
    ? raw.carriedRelicId : null;
  const lawDef = lawId ? NG_PLUS_LAWS[lawId] : null;
  const cycle = Math.max(1, Math.floor(Number(raw.cycle || 1)));
  return {
    active: true,
    cycle,
    carriedLawId: lawId,
    carriedLawName: lawDef?.name || raw.carriedLawName || '',
    carriedRelicId: relicId,
    title: raw.title || (lawDef ? `${lawDef.title} · 第${cycle}世` : `轮回飞升 · 第${cycle}世`),
    enemyHpMult: Number.isFinite(raw.enemyHpMult) && raw.enemyHpMult > 0 ? raw.enemyHpMult : Number(((lawDef?.effects?.enemyHpMult || 1.25) * (1 + (cycle - 1) * 0.18)).toFixed(2)),
    enemyDmgMult: Number.isFinite(raw.enemyDmgMult) && raw.enemyDmgMult > 0 ? raw.enemyDmgMult : Number(((lawDef?.effects?.enemyDmgMult || 1.15) * (1 + (cycle - 1) * 0.14)).toFixed(2)),
    history: Array.isArray(raw.history) ? raw.history : [],
    pastBonds: raw.pastBonds && typeof raw.pastBonds === 'object' ? raw.pastBonds : {},
  };
}

export function getNgPlusModifiers(game) {
  const st = getNgPlusState(game);
  const base = {
    active: false,
    cycle: 0,
    lawId: null,
    lawDef: null,
    playerSpeedMult: 1,
    speedMult: 1,
    hullMult: 1,
    hpMult: 1,
    dmgMult: 1,
    heavyDmgMult: 1,
    shieldMult: 1,
    cdMult: 1,
    dashCdMult: 1,
    cultMult: 1,
    sciMult: 1,
    factoryMult: 1,
    powerMult: 1,
    cropMult: 1,
    tributeMult: 1,
    lootMult: 1,
    reforgeLuck: 1,
    critBonus: 0,
    reinforceDiscount: 0,
    wormholeRateMult: 1,
    sanityDrainMult: 1,
    incomingDmgMult: 1,
    bossHpMult: 1,
    enemyHpMult: 1,
    enemyDmgMult: 1,
    enemySpeedMult: 1,
    warPowerMult: 0,
    starterRealmCores: 0,
    twinTitans: false,
    rawEffects: {},
  };
  if (!st.active || !st.carriedLawId) return base;
  const lawDef = NG_PLUS_LAWS[st.carriedLawId];
  const ef = lawDef?.effects || {};
  const cycleHpScale = 1 + (st.cycle - 1) * 0.18;
  const bossHpMult = (Number.isFinite(ef.bossHpMult) && ef.bossHpMult > 0)
    ? Number((ef.bossHpMult * cycleHpScale).toFixed(2))
    : st.enemyHpMult;
  return {
    ...base,
    active: true,
    cycle: st.cycle,
    lawId: st.carriedLawId,
    lawDef,
    playerSpeedMult: ef.playerSpeedMult || ef.speedMult || 1,
    speedMult: ef.speedMult || ef.playerSpeedMult || 1,
    hullMult: ef.hullMult || 1,
    hpMult: ef.hpMult || 1,
    dmgMult: ef.dmgMult || 1,
    heavyDmgMult: ef.heavyDmgMult || 1,
    shieldMult: ef.shieldMult || 1,
    cdMult: ef.cdMult || 1,
    dashCdMult: ef.dashCdMult || 1,
    cultMult: ef.cultMult || 1,
    sciMult: ef.sciMult || 1,
    factoryMult: ef.factoryMult || 1,
    powerMult: ef.powerMult || 1,
    cropMult: ef.cropMult || 1,
    tributeMult: ef.tributeMult || 1,
    lootMult: ef.lootMult || 1,
    reforgeLuck: ef.reforgeLuck || 1,
    critBonus: ef.critBonus || 0,
    reinforceDiscount: ef.reinforceDiscount || 0,
    wormholeRateMult: ef.wormholeRateMult || 1,
    sanityDrainMult: ef.sanityDrainMult || 1,
    incomingDmgMult: ef.incomingDmgMult || 1,
    bossHpMult,
    enemyHpMult: st.enemyHpMult,
    enemyDmgMult: st.enemyDmgMult,
    enemySpeedMult: ef.enemySpeedMult || 1,
    warPowerMult: ef.warPowerMult || 0,
    starterRealmCores: ef.starterRealmCores || 0,
    twinTitans: !!ef.twinTitans,
    rawEffects: { ...ef },
  };
}

export function hasCosmicRelic(game, relicId) {
  const cosmos = ensureCosmicState(game);
  return cosmos.relics.includes(relicId);
}

export function getCosmicRelicModifiers(game) {
  const cosmos = ensureCosmicState(game);
  const mods = {
    powerBonus: 0,
    factoryMult: 1,
    sciMult: 1,
    cultMult: 1,
    playerDmgMult: 1,
    cropMult: 1,
    cropExtraYield: 0,
    tributeMult: 1,
    spaceDmgMult: 1,
    spaceCdMult: 1,
    spaceShieldMult: 1,
    bonusStarSwords: 0,
    bonusFleet: 0,
    supplyDiscount: 0,
    warPowerMult: 0,
    moodBonus: 0,
    lootMult: 1,
  };
  for (const rid of cosmos.relics) {
    const ef = COSMIC_RELICS[rid]?.effects;
    if (!ef) continue;
    if (ef.powerBonus) mods.powerBonus += ef.powerBonus;
    if (ef.factoryMult) mods.factoryMult *= ef.factoryMult;
    if (ef.sciMult) mods.sciMult *= ef.sciMult;
    if (ef.cultMult) mods.cultMult *= ef.cultMult;
    if (ef.playerDmgMult) mods.playerDmgMult *= ef.playerDmgMult;
    if (ef.cropMult) mods.cropMult *= ef.cropMult;
    if (ef.cropExtraYield) mods.cropExtraYield += ef.cropExtraYield;
    if (ef.tributeMult) mods.tributeMult *= ef.tributeMult;
    if (ef.spaceDmgMult) mods.spaceDmgMult *= ef.spaceDmgMult;
    if (ef.spaceCdMult) mods.spaceCdMult *= ef.spaceCdMult;
    if (ef.spaceShieldMult) mods.spaceShieldMult *= ef.spaceShieldMult;
    if (ef.bonusStarSwords) mods.bonusStarSwords += ef.bonusStarSwords;
    if (ef.bonusFleet) mods.bonusFleet += ef.bonusFleet;
    if (ef.supplyDiscount) mods.supplyDiscount = Math.min(0.6, mods.supplyDiscount + ef.supplyDiscount);
    if (ef.warPowerMult) mods.warPowerMult += ef.warPowerMult;
    if (ef.moodBonus) mods.moodBonus += ef.moodBonus;
    if (ef.lootMult) mods.lootMult *= ef.lootMult;
  }
  return mods;
}

export function rollCosmicRelicChoices(game, reason = '') {
  const cosmos = ensureCosmicState(game);
  const unowned = Object.values(COSMIC_RELICS).filter(r => !cosmos.relics.includes(r.id));
  if (unowned.length === 0) {
    // 6 件永久宇宙遗物已全收集：改赐高维余晖厚礼
    game.addItem?.('spirit_stone', 300);
    game.addItem?.('science', 200);
    game.addItem?.('mech_core', 2);
    game.toast?.('✦ 六大诸天宇宙遗物已圆满集齐！获赐【鸿蒙余晖】：+300灵石 +200科研 +2机甲核！', 'good');
    return [];
  }
  if (cosmos.pendingRelicChoices.length > 0) {
    return cosmos.pendingRelicChoices.map(id => COSMIC_RELICS[id]).filter(Boolean);
  }
  const pool = [...unowned];
  const picked = [];
  for (let i = 0; i < 3 && pool.length > 0; i++) {
    const idx = Math.floor(Math.random() * pool.length);
    picked.push(pool.splice(idx, 1)[0]);
  }
  cosmos.pendingRelicChoices = picked.map(r => r.id);
  const reasonTxt = reason ? `（${reason}）` : '';
  game.addLog?.(`✦ 诸天机缘降临${reasonTxt}：获得【宇宙遗物 · 三选一】抉择机会！`, 'gold');
  game.toast?.(`✦ 诸天遗物觉醒${reasonTxt}！快选取 1 件永久宇宙遗物！`, 'good');
  return picked;
}

export function pickCosmicRelic(game, relicId) {
  const cosmos = ensureCosmicState(game);
  const relic = COSMIC_RELICS[relicId];
  if (!relic) return null;
  if (!cosmos.relics.includes(relicId)) {
    cosmos.relics.push(relicId);
  }
  cosmos.pendingRelicChoices = [];
  game.audio?.play('gong');
  game.toast?.(`✦ 永久获得诸天遗物【${relic.icon} ${relic.name}】！${relic.desc}`, 'good');
  game.addLog?.(`✦ 诸天遗物铭刻宗门气运：【${relic.icon} ${relic.name}】——${relic.desc}`, 'gold');
  return relic;
}

export function recordCosmicManualVictory(game, scaleIndex = 0) {
  const cosmos = ensureCosmicState(game);
  const s = Math.max(0, Math.floor(Number(scaleIndex) || 0));
  const key = String(s);
  if (!cosmos.scaleProofs[key]) cosmos.scaleProofs[key] = { manualWins: 0, allies: 0 };
  cosmos.scaleProofs[key].manualWins += 1;
  if (s >= 2) {
    cosmos.spaceWinsByScale[key] = (cosmos.spaceWinsByScale[key] || 0) + 1;
  }
  return cosmos.scaleProofs[key];
}

export function recordCosmicAlliance(game, scaleIndex = 0) {
  const cosmos = ensureCosmicState(game);
  const key = String(Math.max(0, Math.floor(Number(scaleIndex) || 0)));
  if (!cosmos.scaleProofs[key]) cosmos.scaleProofs[key] = { manualWins: 0, allies: 0 };
  cosmos.scaleProofs[key].allies += 1;
  return cosmos.scaleProofs[key];
}

export function getCosmicNodes(game, scaleIndex = 0) {
  const rawS = Math.floor(Number(scaleIndex) || 0);
  const s = Math.max(0, Math.min(MAX_COSMIC_SCALE, rawS));
  const cosmos = ensureCosmicState(game);
  if (s === 0) {
    return Array.isArray(game?.settlements) ? game.settlements.filter(n => _isPlainObj(n)) : [];
  }
  const key = String(s);
  if (!Array.isArray(cosmos.layers[key]) || cosmos.layers[key].length === 0) {
    cosmos.layers[key] = _generateCosmicLayer(game, s);
  }
  if (s >= 2 && (!Array.isArray(cosmos.layerLaws[key]) || cosmos.layerLaws[key].length === 0)) {
    cosmos.layerLaws[key] = _generateLayerLaws(s);
  }
  for (const node of cosmos.layers[key]) {
    if (!node || typeof node !== 'object') continue;
    if (node.cosmicScale !== s) node.cosmicScale = s;
    if (!Array.isArray(node.megastructures)) node.megastructures = [];
  }
  return cosmos.layers[key];
}

export function getCosmicMegastructureCounts(game) {
  const cosmos = ensureCosmicState(game);
  const counts = { dyson_ring: 0, dim_cannon: 0, star_hub: 0, total: 0 };
  for (const [key, nodes] of Object.entries(cosmos.layers || {})) {
    const s = Number(key);
    if (!Number.isSafeInteger(s) || s < 1 || s > MAX_COSMIC_SCALE || !Array.isArray(nodes)) continue;
    for (const n of nodes) {
      if (!n || typeof n !== 'object' || n.faction !== 'player' || !Array.isArray(n.megastructures)) continue;
      for (const mid of n.megastructures) {
        if (counts[mid] !== undefined) counts[mid] += 1;
        counts.total += 1;
      }
    }
  }
  return counts;
}

export function buildCosmicMegastructure(game, scaleIndex, node, megaId) {
  const s = Math.max(0, Math.floor(Number(scaleIndex) || 0));
  const mega = COSMIC_MEGASTRUCTURES[megaId];
  if (!mega || !node) return false;
  if (s < 1) {
    game.toast?.('宇宙巨构需在星球及以上星域（scale ≥ 1）的已统御领地上建造！', 'warn');
    return false;
  }
  if (node.faction !== 'player') {
    game.toast?.(`需先统御【${node.name}】方可建造宇宙巨构！`, 'warn');
    return false;
  }
  if (!Array.isArray(node.megastructures)) node.megastructures = [];
  if (node.megastructures.includes(megaId)) {
    game.toast?.(`【${node.name}】已建成【${mega.name}】，无需重复建造！`, 'warn');
    return false;
  }

  const canPay = typeof game.consumeCost === 'function'
    ? game.consumeCost(mega.cost)
    : (() => {
        for (const [k, v] of Object.entries(mega.cost || {})) {
          if ((game.inv?.[k] || 0) < v) return false;
        }
        for (const [k, v] of Object.entries(mega.cost || {})) {
          game.inv[k] -= v;
        }
        return true;
      })();

  if (!canPay) {
    game.toast?.(`建造【${mega.name}】材料不足！`, 'warn');
    return false;
  }

  node.megastructures.push(megaId);
  game.audio?.play('gong');
  game.toast?.(`🏗️ 宇宙巨构落成！在【${node.name}】建成【${mega.icon} ${mega.name}】！`, 'good');
  game.addLog?.(`🌌 宇宙巨构：我宗于【${node.name}】竣工【${mega.icon} ${mega.name}】——${mega.desc}`, 'gold');
  return true;
}

export function getNodeDisplayPos(node, visualMode, elapsed = 0) {
  if (!node) return { x: 310, y: 280 };
  if (visualMode === 'system' && node.orbitR > 0) {
    const ang = (node.orbitAngle || 0) + elapsed * (node.orbitSpeed || 0.08);
    return {
      x: 310 + Math.cos(ang) * node.orbitR,
      y: 280 + Math.sin(ang) * node.orbitR * 0.86,
    };
  }
  if (visualMode === 'multiverse' && !node.isHome && node.orbitR > 0) {
    const bob = Math.sin(elapsed * 1.4 + (node.orbitAngle || 0) * 3) * 5;
    return { x: node.x, y: node.y + bob };
  }
  return { x: node.x, y: node.y };
}

export function findCosmicNodeAt(game, scaleIndex, mx, my, elapsed = 0, hitRadius = 32) {
  const meta = getScaleMeta(scaleIndex);
  const nodes = getCosmicNodes(game, scaleIndex);
  for (const node of nodes) {
    const pos = getNodeDisplayPos(node, meta.visualMode, elapsed);
    if (Math.hypot(pos.x - mx, pos.y - my) <= hitRadius) {
      return node;
    }
  }
  return null;
}

export function calculateCosmicPower(game) {
  const cosmos = ensureCosmicState(game);
  const p = game?.player || {};
  const realm = (p.realm || 0) * 16;
  const daoSkills = (p.daoSkills?.length || 0) * 14;
  let affixPower = 0;
  if (game?.equipAffixes && typeof game.equipAffixes === 'object') {
    const equippedIds = [p.weapon, p.armor, p.relic].filter(Boolean);
    for (const eid of equippedIds) {
      const af = game.equipAffixes[eid];
      if (!af) continue;
      if (af.rarity === 'primordial') affixPower += 32;
      else if (af.rarity === 'immortal') affixPower += 18;
      else if (af.rarity === 'spirit') affixPower += 8;
    }
  }
  const equipment = (game?.ownedEquip?.length || 0) * 8 + affixPower;

  const disciples = Array.isArray(game?.disciples) ? game.disciples : [];
  const soldiers = disciples.filter(d => d.hp > 0 && (d.role === 'soldier' || d.drafted));
  const workers = disciples.filter(d => d.hp > 0 && d.role !== 'soldier' && !d.drafted);
  // 精锐兵种按实力加权：机甲卫 > 破城冲车 > 火枪/先锋 > 普通战兵
  const soldierPower = soldiers.reduce((acc, d) => {
    if (d.unitClass === 'mecha_guard') return acc + 26;
    if (d.unitClass === 'siege_ram') return acc + 18;
    if (d.unitClass === 'rifleman' || d.unitClass === 'vanguard') return acc + 13;
    return acc + 9;
  }, 0);
  const army = soldierPower + workers.length * 2;

  const tamedBeasts = (game?.beasts || []).filter(b => b.tamed && b.hp > 0);
  const beasts = tamedBeasts.reduce((acc, b) => acc + (b.speciesId === 'mecha_qilin' ? 42 : 14), 0);

  // 灵田灵脉基业：地上每一块灵田与聚灵滋养作物皆为诸天远征提供灵气后勤
  let planted = 0;
  let infused = 0;
  const surfaceTiles = game?.worlds?.surface?.tiles;
  if (surfaceTiles && typeof surfaceTiles[Symbol.iterator] === 'function') {
    for (const row of surfaceTiles) {
      if (!row || typeof row[Symbol.iterator] !== 'function') continue;
      for (const t of row) {
        if (!t) continue;
        if (t.crop) planted++;
        if (t.spiritInfused) infused++;
      }
    }
  }
  const farming = Math.min(180, planted * 2 + infused * 3);

  const relicMods = getCosmicRelicModifiers(game);
  // game.power.gen 已在 factory.js 计入宇宙遗物电网加成，此处直接读取避免重复叠加
  const factory = Math.round((game?.power?.gen || 0) * 0.4) + (game?.hasWonderTaiji ? 55 : 0);
  const tech = (game?.unlockedTechs?.length || 0) * 12;

  // P0-1 修复：真实战力核心必须来自掌门境界、军团、灵兽、工厂电网、科技与轨道巡天母舰；
  // 已统御领地主要提供税收与科研，直接战力占比严格封顶 ≤ 基础真实战力的 25%！
  const shipMetrics = getOrbitalShipCosmicMetrics(game);
  const orbitalShip = shipMetrics.powerBonus || 0;
  const realCorePower = 12 + realm + daoSkills + equipment + army + beasts + farming + factory + tech + orbitalShip;

  const safeMaxScale = Math.min(MAX_COSMIC_SCALE, Math.max(0, cosmos.maxScale || 0));
  let territoryRaw = safeMaxScale * 18;
  const surfaceNodes = Array.isArray(game?.settlements) ? game.settlements : [];
  const surfaceConquered = surfaceNodes.filter(n => n && typeof n === 'object' && n.faction === 'player' && n.id !== 'capital' && !n.isHome).length;
  if (surfaceConquered > 0) {
    territoryRaw += surfaceConquered * 10;
  }
  for (const [key, nodes] of Object.entries(cosmos.layers || {})) {
    const s = Number(key);
    if (!Number.isSafeInteger(s) || s < 1 || s > safeMaxScale || !Array.isArray(nodes)) continue;
    const conquered = nodes.filter(n => n && typeof n === 'object' && n.faction === 'player' && n.id !== 'capital' && !n.isHome).length;
    if (conquered > 0) {
      territoryRaw += conquered * (10 + s * 8);
    }
  }
  const territoryCap = Math.floor(realCorePower * 0.25);
  const territory = Math.min(territoryRaw, territoryCap);

  let policyMult = 1.0;
  if (game?.hasPolicy?.('martial_dao')) policyMult *= 1.2;
  if (game?.hasTech?.('war_logistics')) policyMult *= 1.2;
  if (disciples.some(d => d.hp > 0 && d.elderTitle === 'war_elder')) policyMult *= 1.2;

  // 读取六势力三级军械改造（若有）
  let upgradeBonusMult = 0;
  if (game?.factionUpgrades && typeof game.factionUpgrades === 'object') {
    for (const val of Object.values(game.factionUpgrades)) {
      const tier = typeof val === 'number' ? val : (val?.tier || 0);
      if (tier > 0) upgradeBonusMult += tier * 0.06;
    }
  }

  const ngMods = getNgPlusModifiers(game);
  const megaCounts = getCosmicMegastructureCounts(game);
  const megaPowerMult = 1 + megaCounts.dyson_ring * 0.30 + megaCounts.dim_cannon * 0.50;
  const relicPowerMult = 1 + relicMods.warPowerMult + upgradeBonusMult + (ngMods.warPowerMult || 0);
  const baseBeforeMults = realCorePower + territory;
  const megastructures = Math.round(baseBeforeMults * (megaPowerMult - 1));
  const relicsPower = Math.round((baseBeforeMults + megastructures) * (relicPowerMult - 1));
  const total = Math.round((baseBeforeMults + megastructures + relicsPower) * policyMult);

  const pillars = [
    { key: 'cultivation',    label: '掌门境界与道果', value: realm + daoSkills + equipment },
    { key: 'army',           label: '宗门战团兵力',   value: army },
    { key: 'beasts',         label: '驯服山海灵兽',   value: beasts },
    { key: 'farming',        label: '灵田灵脉基业',   value: farming },
    { key: 'factory',        label: '天工电网产能',   value: factory },
    { key: 'tech',           label: '宗门纪元科技',   value: tech },
    ...(orbitalShip > 0 ? [{ key: 'orbitalShip', label: `${shipMetrics.name}战力`, value: orbitalShip }] : []),
    { key: 'territory',      label: `领地协同(封顶25%)`, value: territory },
    ...(megastructures > 0 ? [{ key: 'megastructures', label: '宇宙巨构增幅', value: megastructures }] : []),
    ...(relicsPower > 0 ? [{ key: 'relics', label: '诸天遗物与军械', value: relicsPower }] : []),
  ];
  return {
    total,
    realCorePower,
    territoryCap,
    territoryCapped: territoryRaw > territoryCap,
    breakdown: {
      realm, daoSkills, equipment, army, beasts, farming, factory, tech, orbitalShip,
      territory, territoryRaw, territoryCap, megastructures, relicsPower,
      policyMult, megaPowerMult, relicPowerMult,
    },
    pillars,
  };
}

export function getNodeEnemyPower(scaleIndex = 0, node = null) {
  const s = Math.max(0, Math.floor(Number(scaleIndex) || 0));
  const garrison = node?.garrison || 10;
  return s === 0 ? Math.round(garrison * 5.8) : Math.round(garrison * 1.45);
}

export function getAutoConquerSupplyCost(game, scaleIndex = 0, node = null) {
  const s = Math.max(0, Math.floor(Number(scaleIndex) || 0));
  const g = node?.garrison || 15;
  const shipMetrics = getOrbitalShipCosmicMetrics(game);
  const shipHoverHere = shipMetrics.operational && shipMetrics.currentScale === s;
  const disc = (1 - (getCosmicRelicModifiers(game).supplyDiscount || 0)) * (shipHoverHere ? 0.85 : 1.0);
  const scaleAmt = (n) => Math.max(1, Math.round(n * disc));

  if (s === 0) {
    return {
      credits: scaleAmt(Math.max(60, g * 4)),
      war_gear: scaleAmt(Math.max(1, Math.ceil(g / 14))),
      rice: scaleAmt(Math.max(4, Math.ceil(g / 4))),
    };
  }
  if (s === 1) {
    return {
      credits: scaleAmt(180 + Math.round(g * 0.5)),
      war_gear: scaleAmt(3),
      spirit_meal: scaleAmt(3),
      battery: scaleAmt(2),
    };
  }
  return {
    credits: scaleAmt(Math.round(280 * Math.pow(1.4, Math.min(8, s - 2)))),
    war_gear: scaleAmt(Math.min(16, 2 + s)),
    battery: scaleAmt(Math.min(20, 3 + s * 2)),
    mech_core: scaleAmt(Math.min(8, Math.max(1, s - 1))),
  };
}

export function canAscendScale(game, scaleIndex = null) {
  const cosmos = ensureCosmicState(game);
  const s = scaleIndex === null ? cosmos.maxScale : Math.max(0, Math.floor(Number(scaleIndex) || 0));
  const nodes = getCosmicNodes(game, s);
  const total = nodes.length;
  const owned = nodes.filter(n => n.faction === 'player').length;
  const needed = Math.min(total, Math.max(5, Math.ceil(total * 0.6)));
  const powerCur = calculateCosmicPower(game).total;
  const powerNeeded = s === 0 ? 115 : Math.round(180 * Math.pow(1.6, Math.min(10, s - 1)));

  // 升维至 scale >= 2（及更高重宇宙）时，须严格在本层级完成至少 1 次真实亲征胜绩或外交结盟
  const nextScale = s + 1;
  const needsProof = nextScale >= 2;
  const key = String(s);
  const proof = cosmos.scaleProofs[key] || { manualWins: 0, allies: 0 };
  const spaceWinsAtScale = Number(cosmos.spaceWinsByScale?.[key] || game?.stats?.spaceWinsByScale?.[key] || 0);
  const liveManualWins = Math.max(Number(proof.manualWins || 0), spaceWinsAtScale);
  const nodeAllies = nodes.filter(n => !n.isHome && (n.annexedByDiplomacy || (n.faction !== 'player' && (n.relation || 0) >= 80))).length;
  const liveAllies = Math.max(Number(proof.allies || 0), nodeAllies);
  const devBypass = !!(game?._devUnlocked || game?._devGodMode);
  const hasProof = !needsProof || devBypass || liveManualWins >= 1 || liveAllies >= 1;

  const hasTerritory = total > 0 && owned >= needed;
  const hasPower = devBypass || powerCur >= powerNeeded;
  const canAscend = hasTerritory && hasPower && hasProof;

  let reason = '';
  if (!hasTerritory) reason = `需统御至少 ${needed} 处领地（当前 ${owned}/${total}）`;
  else if (!hasPower) reason = `宇宙综合战力需达 ${powerNeeded}（当前 ${powerCur}）`;
  else if (!hasProof) reason = `需在本层级完成至少 1 次「真实亲征胜绩」或「外交结盟（好感≥80/和平归附）」方可破界升维！`;

  return {
    canAscend,
    owned,
    total,
    needed,
    powerCur,
    powerNeeded,
    needsProof,
    hasProof,
    manualWins: liveManualWins,
    allies: liveAllies,
    reason,
  };
}

export function ascendToNextScale(game, force = false) {
  const cosmos = ensureCosmicState(game);
  const curScale = cosmos.maxScale;
  const curMeta = getScaleMeta(curScale);
  const check = canAscendScale(game, curScale);

  if (!check.canAscend && !force && !game?._devUnlocked) {
    game.toast?.(
      `尚未满足【${curMeta.name}】破界条件：${check.reason || `需统御 ${check.needed} 处${curMeta.unitLabel}`}`,
      'warn'
    );
    return { ok: false, ...check };
  }

  if (curScale >= MAX_COSMIC_SCALE) {
    game.toast?.(`🌌 已达诸天升维边界（第 ${MAX_COSMIC_SCALE} 重多元宇宙）！`, 'warn');
    return { ok: false, reason: 'max_scale_reached', ...check };
  }

  const nextScale = curScale + 1;
  // 先生成新尺度星图与宇宙法则，再推进 maxScale / viewingScale，保持已解锁层与 maxScale 严格一致
  getCosmicNodes(game, nextScale);
  cosmos.maxScale = nextScale;
  cosmos.viewingScale = nextScale;
  const nextMeta = getScaleMeta(nextScale);
  const laws = getCosmicLayerLaws(game, nextScale);

  const creditBonus = 350 * nextScale;
  const sciBonus = 80 * nextScale;
  const spiritBonus = 24 * nextScale;
  const mechBonus = nextScale >= 2 ? Math.min(8, nextScale) : 1;

  game.addItem?.('credits', creditBonus);
  game.addItem?.('science', sciBonus);
  game.addItem?.('spirit_stone', spiritBonus);
  game.addItem?.('mech_core', mechBonus);

  // 首次突破高维星域（scale >= 2）触发永久【宇宙遗物 · 三选一】
  let relicChoices = [];
  if (nextScale >= 2) {
    relicChoices = rollCosmicRelicChoices(game, `首破【${nextMeta.name}】`);
  }

  const lawHint = laws.length > 0 ? ` · 本维法则：${laws.map(l => `${l.icon}${l.name}`).join(' / ')}` : '';
  game.audio?.play('gong');
  game.toast?.(`🚀 破界升维！宗门踏入【${nextMeta.icon} ${nextMeta.name}】！（+${creditBonus}灵币 +${sciBonus}科研 +${mechBonus}机甲核）`, 'good');
  game.addLog?.(
    `🌌 宇宙史诗：${game.sectName || '本宗'} 冲破【${curMeta.name}】界限，升维迈入【${nextMeta.icon} ${nextMeta.name}】——${nextMeta.subtitle}${lawHint}！`,
    'gold'
  );

  return { ok: true, newScale: nextScale, meta: nextMeta, laws, relicChoices };
}

export function getCosmicGiftCost(scaleIndex = 0) {
  const s = Math.max(0, Math.floor(Number(scaleIndex) || 0));
  if (s === 0) return 50;
  return Math.round(80 * Math.pow(1.85, Math.min(8, s - 1)));
}

export function diplomacyGiftCosmic(game, node, scaleIndex = null) {
  if (!node || node.faction === 'player') return false;
  if (node.isApexTrial || node.id === 'apex_trial') {
    game.toast?.('🌌 【万界归源 · 三阶终极试炼】不可外交贿赂，唯掌门亲征破阵！', 'warn');
    return false;
  }
  const s = scaleIndex !== null ? scaleIndex : (node.cosmicScale ?? node.scaleIndex ?? 0);
  const cost = getCosmicGiftCost(s);
  if ((game.inv?.credits || 0) < cost) {
    game.toast?.(`外交赠礼需要 ${cost} 灵石币！`, 'warn');
    return false;
  }
  game.inv.credits -= cost;
  const prevRel = node.relation || 0;
  node.relation = Math.min(100, prevRel + 25);
  if (prevRel < 80 && node.relation >= 80) {
    recordCosmicAlliance(game, s);
  }
  game.audio?.play('coin');
  game.toast?.(`🎁 已向【${node.name}】派遣使节赠礼，关系提升至 ${node.relation}！`, 'good');
  game.addLog?.(`外交使节：向【${node.name}】赠送 ${cost} 灵石币厚礼，双边关系升至 ${node.relation}。`, 'good');
  return true;
}

/**
 * v3.5.0 权威统一据点占领入口（主动攻城 / 自动征伐 / 诸天征伐 / 和平归附唯一合龙口）：
 * - 严格幂等：已属 player 或已标 _capturedByPlayer 的据点再次调用直接返回 { ok:false, alreadyCaptured:true }，绝不重复发奖！
 * - 自动清理原附庸关系 (subjugatedBy) 与失效列国战争状态 (factionMatrix)。
 */
export function commitCapture(game, settlement, mode = 'siege', opts = {}) {
  if (!game || !settlement || typeof settlement !== 'object') {
    return { ok: false, reason: 'invalid_target', alreadyCaptured: false, rewards: null };
  }
  if (settlement.faction === 'player' || settlement._capturedByPlayer === true) {
    return { ok: false, reason: 'already_captured', alreadyCaptured: true, rewards: null };
  }

  const captureMode = typeof mode === 'string' && mode ? mode : 'siege';
  const prevFaction = settlement.faction || null;
  const prevSubjugator = settlement.subjugatedBy || null;

  // 1. 原子切换归属与防重入标志（任何发奖/日志之前先落锁！）
  settlement.faction = 'player';
  settlement._capturedByPlayer = true;
  settlement.capturedMode = captureMode;
  settlement.capturedDay = Math.max(1, Math.floor(Number(game.day) || 1));
  settlement.subjugatedBy = null;
  settlement.relation = 100;
  settlement.color = '#38f9d7';
  if (captureMode === 'diplomacy') {
    settlement.annexedByDiplomacy = true;
  }

  // 2. 清理原附庸关系（释放曾附庸于该据点/原势力的其他城池）
  let releasedVassals = 0;
  const targetKeys = new Set([settlement.id, prevFaction].filter((k) => typeof k === 'string' && k && k !== 'player'));
  if (Array.isArray(game.settlements)) {
    for (const st of game.settlements) {
      if (!st || st === settlement) continue;
      if (st.subjugatedBy && targetKeys.has(st.subjugatedBy)) {
        st.subjugatedBy = null;
        releasedVassals++;
      }
    }
  }

  // 3. 清理失效或过期列国战争状态
  let cleanedWars = 0;
  if (game.factionMatrix && typeof game.factionMatrix === 'object') {
    for (const rec of Object.values(game.factionMatrix)) {
      if (!rec || typeof rec !== 'object') continue;
      if (targetKeys.has(rec.a) || targetKeys.has(rec.b)) {
        if (rec.status !== 'peace' || (rec.siegePressure || 0) > 0) {
          rec.status = 'peace';
          rec.siegePressure = 0;
          cleanedWars++;
        }
      }
    }
  }
  if (typeof opts?.cleanupWars === 'function') {
    try {
      const extraCleaned = Number(opts.cleanupWars(game)) || 0;
      if (extraCleaned > 0) cleanedWars += extraCleaned;
    } catch (_) {}
  }

  // 4. 按模式结算一次性占领战利品（仅首次成功占领发放）
  const grantedRewards = {};
  if (opts?.grantRewards !== false) {
    let rewardSpec = opts?.rewards && typeof opts.rewards === 'object' ? opts.rewards : null;
    if (!rewardSpec) {
      if (captureMode === 'diplomacy') {
        rewardSpec = {};
      } else if (captureMode === 'auto_cosmic') {
        const s = Math.max(0, Math.floor(Number(opts?.scaleIndex ?? settlement.cosmicScale ?? settlement.scaleIndex ?? 0) || 0));
        const relicMods = getCosmicRelicModifiers(game);
        const laws = getCosmicLayerLaws(game, s);
        const lawLootMult = laws.reduce((m, l) => m * (l.effects?.rewardMult || 1), 1);
        const lootMult = (relicMods.lootMult || 1) * lawLootMult;
        rewardSpec = {
          credits: Math.round((settlement.tax || 50) * 2.5 * lootMult),
          spirit_stone: Math.round((12 + s * 10) * lootMult),
          science: Math.round((20 + s * 30) * lootMult),
        };
        if (s >= 2) rewardSpec.mech_core = Math.min(5, s - 1);
      } else {
        rewardSpec = {
          credits: (settlement.tax || 20) * 3,
          spirit_stone: 12,
        };
      }
    }
    for (const [itemId, rawQty] of Object.entries(rewardSpec)) {
      const qty = Math.floor(Number(rawQty) || 0);
      if (qty > 0) {
        game.addItem?.(itemId, qty);
        grantedRewards[itemId] = qty;
      }
    }
  }

  return {
    ok: true,
    alreadyCaptured: false,
    settlement,
    mode: captureMode,
    prevFaction,
    prevSubjugator,
    releasedVassals,
    cleanedWars,
    rewards: grantedRewards,
  };
}

export function peacefulAnnexCosmic(game, node, scaleIndex = null) {
  if (!node || node.faction === 'player' || node._capturedByPlayer === true) return false;
  if (node.isApexTrial || node.id === 'apex_trial') {
    game.toast?.('【万界归源 · 三阶终极试炼】不可和平招降，请亲率舰队迎战太初归源星主！', 'warn');
    return false;
  }
  const s = scaleIndex !== null ? scaleIndex : (node.cosmicScale ?? node.scaleIndex ?? 0);
  if ((node.relation || 0) < 85) {
    game.toast?.(`需将与【${node.name}】的外交关系提升至 85 以上方可和平归附（当前 ${node.relation || 0}）！`, 'warn');
    return false;
  }
  const capRes = commitCapture(game, node, 'diplomacy', { scaleIndex: s, grantRewards: false });
  if (!capRes.ok) return false;
  recordCosmicAlliance(game, s);
  game.audio?.play('gong');
  game.toast?.(`兵不血刃！【${node.name}】倾心归附，并入我宗星域版图！`, 'good');
  game.addLog?.(`宇宙和平统御：【${node.name}】举域归附，每日自动上缴星际贡税！`, 'gold');

  const cosmos = ensureCosmicState(game);
  if (s === cosmos.maxScale && canAscendScale(game, s).canAscend) {
    game.toast?.('已满足破界升维条件！快点击「破界升维」开启更高维度星图！', 'good');
  }
  return true;
}

export function autoConquerCosmicNode(game, arg2, arg3) {
  // 兼容两种传参：(game, scaleIndex, node) 与 (game, node, scaleIndex)
  let scaleIndex, node;
  if (arg2 && typeof arg2 === 'object') {
    node = arg2;
    scaleIndex = Number.isFinite(Number(arg3)) ? Number(arg3) : (node.cosmicScale ?? node.scaleIndex ?? 0);
  } else {
    scaleIndex = Number.isFinite(Number(arg2)) ? Number(arg2) : 0;
    node = arg3;
  }
  if (!node || node.faction === 'player') return false;
  if (node.isApexTrial || node.id === 'apex_trial') {
    game.toast?.('🌌 【万界归源 · 三阶终极试炼】严禁自动代打，请由掌门亲自率舰出征！', 'warn');
    return false;
  }

  const s = Math.max(0, Math.floor(Number(scaleIndex) || 0));
  const power = calculateCosmicPower(game);
  const enemyPower = getNodeEnemyPower(s, node);

  if (power.total < enemyPower) {
    game.toast?.(
      `战力不足（我方综合战力 ${power.total} vs 敌方守军 ${enemyPower}）！请先提升修为、扩编军团、建设电网与科技，或亲自率军破阵！`,
      'warn'
    );
    return false;
  }

  // P0-1 修复：自动征伐必须消耗真实的战争补给（军备/粮草/灵币；高维需电池/机甲核）
  const supplyCost = getAutoConquerSupplyCost(game, s, node);
  const inv = game.inv || {};
  const missing = [];
  // 灵米不足时允许用灵米仙膳 1:2 抵扣粮草
  let useMealsForRice = 0;
  for (const [k, need] of Object.entries(supplyCost)) {
    const have = Math.floor(inv[k] || 0);
    if (k === 'rice' && have < need) {
      const mealNeed = Math.ceil((need - have) / 2);
      if (Math.floor(inv.spirit_meal || 0) >= mealNeed) {
        useMealsForRice = mealNeed;
        continue;
      }
    }
    if (have < need) {
      missing.push(`${ITEMS[k]?.name || k} ${have}/${need}`);
    }
  }
  if (missing.length > 0 && !game._devGodMode) {
    game.toast?.(`📦 远征军需不足：${missing.join(' · ')}！请先靠灵田与天工产线备齐补给，或亲自下场攻城！`, 'warn');
    return false;
  }

  // 扣除真实远征补给
  if (!game._devGodMode) {
    for (const [k, need] of Object.entries(supplyCost)) {
      if (k === 'rice' && useMealsForRice > 0) {
        const takeRice = Math.min(Math.floor(inv.rice || 0), need);
        inv.rice = Math.max(0, (inv.rice || 0) - takeRice);
        inv.spirit_meal = Math.max(0, (inv.spirit_meal || 0) - useMealsForRice);
      } else {
        inv[k] = Math.max(0, (inv[k] || 0) - need);
      }
    }
  }

  // 战力优势不足 1.45× 时的真实战损与胶着判定
  const ratio = power.total / Math.max(1, enemyPower);
  const soldiers = (game.disciples || []).filter(d => d.hp > 0 && (d.role === 'soldier' || d.drafted));

  if (ratio < 1.15 && soldiers.length === 0 && !game._devGodMode) {
    // 缺乏成建制战兵且战力几乎持平：强攻受挫但削弱敌方守军 20%
    node.garrison = Math.max(5, Math.round((node.garrison || 10) * 0.8));
    game.audio?.play('warn');
    game.toast?.(`⚔️ 苦战受挫！战力优势仅 ${ratio.toFixed(2)}× 且无战兵协同，强攻失利（敌方守军已削弱至 ${node.garrison}）！`, 'warn');
    game.addLog?.(`军报：远征【${node.name}】因兵力单薄未能一鼓作气，耗去一批军需但重创敌军 20% 守备。`, 'warn');
    return false;
  }

  let casualtyNote = '';
  if (ratio < 1.45 && !game._devGodMode) {
    const dmgFrac = Math.max(0.22, Math.min(0.55, 0.58 - (ratio - 1.0) * 0.8));
    let woundedCount = 0;
    for (const d of soldiers) {
      const dmg = Math.round(d.maxHp * dmgFrac);
      d.hp = Math.max(1, d.hp - dmg);
      d.mood = Math.max(15, (d.mood || 80) - 10);
      woundedCount++;
    }
    if (woundedCount === 0 && game.player) {
      game.player.hp = Math.max(15, game.player.hp - Math.round(game.player.maxHp * 0.28));
    }
    casualtyNote = woundedCount > 0
      ? `（战力优势 ${ratio.toFixed(2)}× < 1.45×，${woundedCount} 名战兵负伤休整）`
      : `（战力优势 ${ratio.toFixed(2)}× < 1.45×，掌门负轻伤）`;
  }

  const capRes = commitCapture(game, node, 'auto_cosmic', { scaleIndex: s });
  if (!capRes.ok) return false;
  const creditSpoils = capRes.rewards?.credits || 0;
  const sciSpoils = capRes.rewards?.science || 0;

  const meta = getScaleMeta(s);
  game.audio?.play('gong');
  game.toast?.(`征伐大捷！已攻克【${meta.shortName}·${node.name}】${casualtyNote}`, 'good');
  game.addLog?.(
    `诸天战报：我宗消耗远征军需攻克【${meta.name}·${node.name}】${casualtyNote}，缴获 ${creditSpoils} 灵石币与 ${sciSpoils} 科研点！`,
    'gold'
  );

  const cosmos = ensureCosmicState(game);
  if (s === cosmos.maxScale && canAscendScale(game, s).canAscend) {
    game.toast?.('已满足破界升维条件！快点击「破界升维」向更高宇宙进发！', 'good');
  }
  return true;
}

export function collectCosmicTribute(game) {
  const cosmos = ensureCosmicState(game);
  let count = 0;
  let credits = 0;
  let science = 0;
  let spirit = 0;
  let mechCore = 0;

  let starHubCount = 0;
  for (const [key, nodes] of Object.entries(cosmos.layers || {})) {
    const s = Number(key);
    if (!Number.isFinite(s) || s < 1 || !Array.isArray(nodes)) continue;
    const laws = getCosmicLayerLaws(game, s);
    const lawTributeMult = laws.reduce((m, l) => m * (l.effects?.tributeMult || 1), 1);
    let highOwned = 0;
    for (const n of nodes) {
      if (!n || typeof n !== 'object') continue;
      if (n.faction === 'player') {
        const hasHub = Array.isArray(n.megastructures) && n.megastructures.includes('star_hub');
        if (hasHub) starHubCount++;
        if (!n.isHome) {
          count++;
          const hubMult = (hasHub ? 2.0 : 1.0) * lawTributeMult;
          credits += Math.round((n.tax || 0) * hubMult);
          science += Math.round((n.sciTax || 0) * hubMult);
          spirit += Math.round((n.spiritTax || 0) * hubMult);
          if (s >= 3) highOwned++;
        }
      }
    }
    if (s >= 3 && highOwned > 0) {
      mechCore += Math.ceil(highOwned / 2);
    }
  }

  if (count === 0) return { count: 0, credits: 0, science: 0, spirit: 0, mechCore: 0 };

  const relicMods = getCosmicRelicModifiers(game);
  const ngMods = getNgPlusModifiers(game);
  const totalTributeMult = (relicMods.tributeMult || 1) * (ngMods.tributeMult || 1);
  if (totalTributeMult > 1) {
    credits = Math.round(credits * totalTributeMult);
    science = Math.round(science * totalTributeMult);
    spirit = Math.round(spirit * totalTributeMult);
  }
  if (starHubCount > 0) {
    // 任意星域建成【星海商贸枢纽】后，全局跨维商路额外增益 +50%
    credits = Math.round(credits * 1.5);
    science = Math.round(science * 1.5);
    spirit = Math.round(spirit * 1.5);
  }
  if (game.hasTech?.('war_logistics')) credits = Math.round(credits * 1.3);
  if (game.hasPolicy?.('mercantile')) credits = Math.round(credits * 1.4);
  const shipMetrics = getOrbitalShipCosmicMetrics(game);
  if (shipMetrics.operational && shipMetrics.tributeBonusMult > 1) {
    credits = Math.round(credits * shipMetrics.tributeBonusMult);
    science = Math.round(science * shipMetrics.tributeBonusMult);
    spirit = Math.round(spirit * shipMetrics.tributeBonusMult);
  }
  mechCore = Math.min(12, mechCore);

  game.addItem?.('credits', credits);
  game.addItem?.('science', science);
  game.addItem?.('spirit_stone', spirit);
  if (mechCore > 0) game.addItem?.('mech_core', mechCore);

  game.audio?.play('coin');
  const mechStr = mechCore > 0 ? `、+${mechCore} 机甲核` : '';
  const shipStr = shipMetrics.operational && shipMetrics.tributeBonusMult > 1
    ? `（含【${shipMetrics.name}】星海护航 ×${shipMetrics.tributeBonusMult.toFixed(2)}）`
    : '';
  game.addLog?.(
    `🌌 诸天星域每日朝贡（${count} 处外域领地）${shipStr}：+${credits} 灵币、+${science} 科研、+${spirit} 纯化灵石${mechStr}！`,
    'gold'
  );
  return { count, credits, science, spirit, mechCore };
}

/** 巡天母舰跨星域跃迁：在已解锁星图尺度（0..maxScale）间跃迁并锚定悬停节点 */
export function warpOrbitalShipToScale(game, targetScale = 0, targetNodeId = null) {
  const cosmos = ensureCosmicState(game);
  const metrics = getOrbitalShipCosmicMetrics(game);
  if (!metrics.operational && !game?._devGodMode) {
    game?.toast?.('🛸 尚未建成可运转的轨道【巡天母舰】（请先在轨道船坞装齐舰桥/龙骨模块）！', 'warn');
    return { ok: false, reason: 'ship_not_operational', metrics };
  }

  const s = Math.max(0, Math.floor(Number(targetScale) || 0));
  if (s > cosmos.maxScale) {
    game?.toast?.(`🌌 尚未破界抵达第 ${s} 重星域（当前最高尺度：${getScaleMeta(cosmos.maxScale).name}）！`, 'warn');
    return { ok: false, reason: 'scale_locked', targetScale: s, maxScale: cosmos.maxScale };
  }

  const dist = Math.abs(s - metrics.currentScale);
  if (dist > 0 && !metrics.hasWarp && !game?._devGodMode) {
    game?.toast?.(`🛸 【${metrics.name}】尚未装配曲率跃迁引擎，无法进行跨星域跃迁！`, 'warn');
    return { ok: false, reason: 'no_warp_engine', metrics };
  }
  if (dist > 0 && dist > metrics.warpRange && !game?._devGodMode) {
    game?.toast?.(`🛸 跃迁跨度（${dist} 重星域）超出【${metrics.name}】当前曲率航程（${metrics.warpRange}），请增配曲率引擎聚变堆！`, 'warn');
    return { ok: false, reason: 'out_of_warp_range', dist, warpRange: metrics.warpRange };
  }

  const fuelCost = dist > 0
    ? { battery: Math.min(12, dist * 2), spirit_stone: Math.min(24, dist * 4) }
    : { battery: 0, spirit_stone: 0 };

  if (dist > 0 && !game?._devGodMode) {
    const inv = game?.inv || {};
    const lack = [];
    if ((inv.battery || 0) < fuelCost.battery) lack.push(`聚灵电池 ${Math.floor(inv.battery || 0)}/${fuelCost.battery}`);
    if ((inv.spirit_stone || 0) < fuelCost.spirit_stone) lack.push(`纯化灵石 ${Math.floor(inv.spirit_stone || 0)}/${fuelCost.spirit_stone}`);
    if (lack.length > 0) {
      game?.toast?.(`🔋 曲率跃迁燃料不足：${lack.join(' · ')}！`, 'warn');
      return { ok: false, reason: 'insufficient_fuel', fuelCost };
    }
    inv.battery = Math.max(0, (inv.battery || 0) - fuelCost.battery);
    inv.spirit_stone = Math.max(0, (inv.spirit_stone || 0) - fuelCost.spirit_stone);
  }

  const nodes = getCosmicNodes(game, s);
  let targetNode = null;
  if (typeof targetNodeId === 'string' && targetNodeId) {
    targetNode = nodes.find(n => n && n.id === targetNodeId) || null;
  }
  if (!targetNode) {
    targetNode = nodes.find(n => n && (n.isHome || n.id === 'capital' || n.faction === 'player')) || nodes[0] || null;
  }

  const resolvedNodeId = targetNode?.id || (s === 0 ? 'capital' : `s${s}_home`);
  const nodeName = targetNode?.name || getScaleMeta(s).name;
  cosmos.orbitalShipLocation = {
    scale: s,
    nodeId: resolvedNodeId,
    warpedAtDay: Math.max(1, Math.floor(Number(game?.day) || 1)),
  };

  if (game?.vehicles?.orbitalShip && typeof game.vehicles.orbitalShip === 'object') {
    game.vehicles.orbitalShip.scaleIndex = s;
    game.vehicles.orbitalShip.nodeId = resolvedNodeId;
    game.vehicles.orbitalShip.hoveringContinent = s === 0;
    game.vehicles.orbitalShip.warps = (Number(game.vehicles.orbitalShip.warps) || 0) + (dist > 0 ? 1 : 0);
    game.vehicles.orbitalShip.currentScale = s;
    game.vehicles.orbitalShip.dockedScale = s;
    game.vehicles.orbitalShip.currentNodeId = resolvedNodeId;
    game.vehicles.orbitalShip.status = 'orbiting';
  }

  const meta = getScaleMeta(s);
  game?.audio?.play?.('formation_hum');
  game?.toast?.(`🛸 【${metrics.name}】曲率跃迁抵达【${meta.shortName} · ${nodeName}】进入悬停轨位！`, 'good');
  game?.addLog?.(`🛸 巡天母舰跃迁：【${metrics.name}】锚定于【${meta.name} · ${nodeName}】上空（远征后勤 -15%，可发动跨星域悬停支援）！`, 'gold');
  return {
    ok: true,
    scale: s,
    nodeId: resolvedNodeId,
    nodeName,
    fuelCost,
    metrics: getOrbitalShipCosmicMetrics(game),
  };
}

/** 巡天母舰跨星域悬停支援（轨道光矛压制 / 空投精锐增援 / 星穹护盾灌注） */
export function deployOrbitalShipSupport(game, mode = 'orbital_barrage', opts = {}) {
  const cosmos = ensureCosmicState(game);
  const metrics = getOrbitalShipCosmicMetrics(game);
  if (!metrics.operational && !game?._devGodMode) {
    game?.toast?.('🛸 巡天母舰尚未启航，无法提供轨道支援！', 'warn');
    return { ok: false, reason: 'ship_not_operational' };
  }

  const validModes = new Set(['orbital_barrage', 'drop_reinforcements', 'shield_overwatch']);
  const safeMode = validModes.has(mode) ? mode : 'orbital_barrage';
  const now = Number(game?.elapsed || 0);
  const cdSec = 12;
  const ignoreCd = !!(opts && opts.ignoreCooldown && game?._devGodMode);
  if (!ignoreCd && now - cosmos.lastOrbitalSupportAt < cdSec) {
    const left = Math.ceil(cdSec - (now - cosmos.lastOrbitalSupportAt));
    game?.toast?.(`⏳ 【${metrics.name}】轨道充能冷却中（剩余 ${left}s）！`, 'warn');
    return { ok: false, reason: 'cooldown', cooldownLeft: left };
  }

  const curDay = Math.max(1, Math.floor(Number(game?.day) || 1));
  const scale = Number.isFinite(Number(opts?.scale))
    ? Math.max(0, Math.floor(Number(opts.scale)))
    : metrics.currentScale;

  if (safeMode === 'orbital_barrage') {
    if (!metrics.hasLance && metrics.powerBonus < 60 && !game?._devGodMode) {
      game?.toast?.(`☄️ 【${metrics.name}】尚未装配船首轨道光矛舱！`, 'warn');
      return { ok: false, reason: 'no_orbital_lance' };
    }
    const targetNode = opts?.node || null;
    if (targetNode && (targetNode.isApexTrial || targetNode.id === 'apex_trial')) {
      game?.toast?.('🌌 【万界归源 · 终极试炼】受混沌法则庇护，轨道远程轰炸无效，请掌门亲率旗舰迎战！', 'warn');
      return { ok: false, reason: 'apex_trial_immune' };
    }
    cosmos.lastOrbitalSupportAt = now;
    const damage = Math.max(260, metrics.lanceDamage || 320);

    if (targetNode && targetNode.faction !== 'player') {
      const prevGarrison = Math.max(1, Number(targetNode.garrison) || 10);
      const cutFrac = Math.max(0.18, metrics.siegeReduction || 0.22);
      const reduced = Math.max(1, Math.round(prevGarrison * cutFrac));
      targetNode.garrison = Math.max(1, prevGarrison - reduced);
      cosmos.orbitalSupportBuff = {
        mode: safeMode,
        scale,
        nodeId: targetNode.id || null,
        dmgMult: 1.25,
        shieldBonus: 0,
        expiresDay: curDay + 1,
      };
      game?.audio?.play?.('orbital_lance_impact');
      game?.toast?.(`☄️ 【${metrics.name}】轨道光矛倾泻！【${targetNode.name}】守军重创 -${reduced}（剩余 ${targetNode.garrison}）！`, 'good');
      game?.addLog?.(`☄️ 巡天母舰火力压制：【${metrics.name}】对【${targetNode.name}】发动轨道光矛打击，削弱守军 ${reduced}！`, 'gold');
      return { ok: true, mode: safeMode, scale, nodeId: targetNode.id, garrisonReduced: reduced, remainingGarrison: targetNode.garrison, damage };
    }

    // 大陆实景轨道火力支援：若传入坐标 (x, y) 且存在表世界敌人则直接结算范围打击
    let enemiesHit = 0;
    const radius = Math.max(120, Number(opts?.radius) || 160);
    if (Number.isFinite(opts?.x) && Number.isFinite(opts?.y) && Array.isArray(game?.enemies?.surface)) {
      for (const en of game.enemies.surface) {
        if (!en || en.hp <= 0) continue;
        if (Math.hypot(en.x - opts.x, en.y - opts.y) <= radius) {
          en.hp = Math.max(0, en.hp - damage);
          en.hitFlash = 0.28;
          enemiesHit++;
        }
      }
      game?.spawnParticles?.(opts.x, opts.y, '#38bdf8', 18);
    }
    cosmos.orbitalSupportBuff = {
      mode: safeMode,
      scale,
      nodeId: metrics.currentNodeId,
      dmgMult: 1.25,
      shieldBonus: 0,
      expiresDay: curDay + 1,
    };
    game?.audio?.play?.('orbital_lance_impact');
    game?.toast?.(`☄️ 【${metrics.name}】轨道光矛支援落定！伤害 ${damage}（波及 ${enemiesHit} 敌）！`, 'good');
    return { ok: true, mode: safeMode, scale, damage, radius, enemiesHit };
  }

  if (safeMode === 'drop_reinforcements') {
    if (!metrics.hasDropPod && metrics.crewCount < 1 && !game?._devGodMode) {
      game?.toast?.(`🪂 【${metrics.name}】尚未装配空投登陆舱或未派驻门人！`, 'warn');
      return { ok: false, reason: 'no_drop_pod' };
    }
    cosmos.lastOrbitalSupportAt = now;
    let healedCount = 0;
    for (const d of (game?.disciples || [])) {
      if (!d || d.hp <= 0 || d.dead) continue;
      const heal = Math.round((d.maxHp || 100) * 0.35);
      d.hp = Math.min(d.maxHp || 100, d.hp + heal);
      d.mood = Math.min(100, (d.mood || 80) + 15);
      healedCount++;
    }
    if (game?.player && game.player.hp > 0) {
      game.player.hp = Math.min(game.player.maxHp || 110, game.player.hp + 45);
      game.player.qi = Math.min(game.player.maxQi || 100, (game.player.qi || 0) + 45);
    }
    cosmos.orbitalSupportBuff = {
      mode: safeMode,
      scale,
      nodeId: metrics.currentNodeId,
      dmgMult: 1.22,
      shieldBonus: 0,
      expiresDay: curDay + 1,
    };
    game?.audio?.play?.('drop_pod_boom');
    game?.toast?.(`🪂 【${metrics.name}】轨道空投补给舱着陆！全军气血与士气大振（${healedCount} 名门人受援）！`, 'good');
    game?.addLog?.(`🪂 巡天母舰空投支援：【${metrics.name}】投放灵能补给舱，恢复 ${healedCount} 名门人战力并开启远征攻势 +22%！`, 'gold');
    return { ok: true, mode: safeMode, scale, healedCount, dmgMult: 1.22 };
  }

  // shield_overwatch: 星穹悬停护盾灌注
  cosmos.lastOrbitalSupportAt = now;
  const shieldGrant = Math.max(160, Math.round((metrics.shieldBonus || 240) * 0.55));
  let formationRestored = 0;
  if (game?.sectFormation && game.sectFormation.active && game.sectFormation.maxShield > 0) {
    const before = Number(game.sectFormation.shield) || 0;
    game.sectFormation.shield = Math.min(game.sectFormation.maxShield, before + shieldGrant);
    game.sectFormation.hitCooldown = 0;
    formationRestored = Number((game.sectFormation.shield - before).toFixed(2));
  }
  cosmos.orbitalSupportBuff = {
    mode: safeMode,
    scale,
    nodeId: metrics.currentNodeId,
    dmgMult: 1.0,
    shieldBonus: shieldGrant,
    expiresDay: curDay + 1,
  };
  game?.audio?.play?.('formation_hum');
  game?.toast?.(`🛡️ 【${metrics.name}】开启星穹悬停护盾支援（+${shieldGrant} 轨道护盾投影）！`, 'good');
  game?.addLog?.(`🛡️ 巡天母舰护界支援：【${metrics.name}】降下星穹护盾光幕（护山阵盾回充 +${Math.round(formationRestored)}）！`, 'gold');
  return { ok: true, mode: safeMode, scale, shieldGrant, formationRestored };
}

/** 供 UI 与船坞面板读取的巡天母舰星域态势总览 */
export function getOrbitalShipSupportSummary(game) {
  const cosmos = ensureCosmicState(game);
  const metrics = getOrbitalShipCosmicMetrics(game);
  const now = Number(game?.elapsed || 0);
  const cooldownLeft = Math.max(0, Math.ceil(12 - (now - cosmos.lastOrbitalSupportAt)));
  const reachableScales = [];
  if (metrics.operational) {
    const safeMax = Math.min(MAX_COSMIC_SCALE, Math.max(0, cosmos.maxScale || 0));
    for (let s = 0; s <= safeMax; s++) {
      const dist = Math.abs(s - metrics.currentScale);
      if (dist === 0 || (metrics.hasWarp && dist <= metrics.warpRange)) {
        reachableScales.push({ scale: s, name: getScaleMeta(s).name, shortName: getScaleMeta(s).shortName, dist });
      }
    }
  }
  return {
    ...metrics,
    cooldownLeft,
    ready: metrics.operational && cooldownLeft <= 0,
    reachableScales,
    activeBuff: metrics.supportActive ? { ...cosmos.orbitalSupportBuff } : null,
  };
}

// ============================================================================
// 终极试炼 · 万界归源之战准入判定 & 携带法则轮回飞升 (NG+)
// ============================================================================

const BOND_DISPLAY_NAMES = {
  su_qingqiu: '苏清秋',
  lin_shuang: '林霜',
  taixu_fairy: '太虚仙子·云渺',
  yunmiao: '太虚仙子·云渺',
  shen_wanshan: '沈万山',
};

export function canStartApexTrial(game) {
  const cosmos = ensureCosmicState(game);
  const cfg = APEX_TRIAL_CONFIG;
  const maxScale = Math.min(MAX_COSMIC_SCALE, Math.max(0, cosmos.maxScale || 0));
  let ownedHigh = 0;
  for (const [key, nodes] of Object.entries(cosmos.layers || {})) {
    const s = Number(key);
    if (!Number.isSafeInteger(s) || s < cfg.reqScale || s > maxScale || !Array.isArray(nodes)) continue;
    ownedHigh += nodes.filter(n => n && typeof n === 'object' && n.faction === 'player' && !n.isHome).length;
  }
  const powerCur = calculateCosmicPower(game).total;
  const devBypass = !!(game?._devUnlocked || game?._devGodMode);
  const hasScale = devBypass || maxScale >= cfg.reqScale;
  const hasHighNodes = devBypass || ownedHigh >= cfg.reqOwnedHighNodes || maxScale >= cfg.reqScale + 1;
  const hasPower = devBypass || powerCur >= cfg.reqPower;
  const canStart = hasScale && hasHighNodes && hasPower;

  const bondsObj = game?.stats?.bonds && typeof game.stats.bonds === 'object' ? game.stats.bonds : {};
  const bondedKeys = Object.entries(bondsObj)
    .filter(([, v]) => v && v.completed)
    .map(([k]) => k);
  const bondedNames = bondedKeys.map(k => BOND_DISPLAY_NAMES[k] || k);

  // 检验九州和平统御状态（和平加冕路线完全独立保留，不被终极试炼取代）
  const settlements = Array.isArray(game?.settlements) ? game.settlements : [];
  const allOwnedSurface = settlements.length > 0 && settlements.every(s => s.faction === 'player');

  let reason = '';
  if (!hasScale) {
    reason = `需先破界升维至高维星域（scale ≥ ${cfg.reqScale}，当前 ${maxScale}）`;
  } else if (!hasHighNodes) {
    reason = `需在高维星域（scale ≥ ${cfg.reqScale}）统御至少 ${cfg.reqOwnedHighNodes} 处外域星域（当前 ${ownedHigh}/${cfg.reqOwnedHighNodes}）`;
  } else if (!hasPower) {
    reason = `宇宙综合战力需达 ${cfg.reqPower}（当前 ${powerCur}）`;
  }

  return {
    canStart,
    cleared: !!game?.stats?.apexTrialCleared,
    noAutoResolve: true,
    maxScale,
    reqScale: cfg.reqScale,
    ownedHigh,
    reqOwnedHigh: cfg.reqOwnedHighNodes,
    powerCur,
    reqPower: cfg.reqPower,
    bondCount: bondedKeys.length,
    bondedKeys,
    bondedNames,
    peacefulCoronationAvailable: allOwnedSurface,
    reason,
  };
}

export function canStartNgPlus(game) {
  const clearedApex = !!game?.stats?.apexTrialCleared;
  const devBypass = !!(game?._devUnlocked || game?._devGodMode);
  const st = getNgPlusState(game);
  const cosmos = ensureCosmicState(game);
  const ownedRelics = (cosmos.relics || []).filter(id => typeof id === 'string' && Object.hasOwn(COSMIC_RELICS, id));
  return {
    canAscend: clearedApex || devBypass,
    clearedApex,
    cycle: st.cycle,
    nextCycle: st.cycle + 1,
    availableLaws: Object.values(NG_PLUS_LAWS),
    availableRelics: ownedRelics.length > 0
      ? ownedRelics.map(id => COSMIC_RELICS[id])
      : [COSMIC_RELICS.taichu_star_core],
    reason: (clearedApex || devBypass)
      ? ''
      : '请先亲率舰队通关三阶段【万界归源 · 终极试炼】方可开启携带法则轮回飞升 (NG+)！',
  };
}

export function startNgPlusAscension(game, carriedLawId = 'golden_ether', carriedRelicId = null) {
  if (!game) return { ok: false, reason: 'invalid_game' };
  const check = canStartNgPlus(game);
  if (!check.canAscend) {
    game.toast?.(check.reason, 'warn');
    return { ok: false, reason: 'not_unlocked', check };
  }
  const lawKey = typeof carriedLawId === 'string' ? carriedLawId : 'golden_ether';
  if (!Object.hasOwn(NG_PLUS_LAWS, lawKey)) {
    game.toast?.('无效的轮回宇宙法则！', 'warn');
    return { ok: false, reason: 'invalid_law' };
  }
  const lawDef = NG_PLUS_LAWS[lawKey];
  const cosmos = ensureCosmicState(game);

  let relicKey = null;
  if (typeof carriedRelicId === 'string' && Object.hasOwn(COSMIC_RELICS, carriedRelicId) && cosmos.relics.includes(carriedRelicId)) {
    relicKey = carriedRelicId;
  } else {
    relicKey = (cosmos.relics || []).find(id => typeof id === 'string' && Object.hasOwn(COSMIC_RELICS, id)) || 'taichu_star_core';
  }
  const relicDef = COSMIC_RELICS[relicKey];

  const prevNg = getNgPlusState(game);
  const nextCycle = prevNg.cycle + 1;
  const title = `${lawDef.title} · 第${nextCycle}世`;
  const enemyHpMult = Number(((lawDef.effects.enemyHpMult || 1.25) * (1 + (nextCycle - 1) * 0.18)).toFixed(2));
  const enemyDmgMult = Number(((lawDef.effects.enemyDmgMult || 1.15) * (1 + (nextCycle - 1) * 0.14)).toFixed(2));

  const pastBonds = {
    ...(prevNg.pastBonds || {}),
    ...(game.stats?.bonds && typeof game.stats.bonds === 'object' ? game.stats.bonds : {}),
  };

  const ngPlus = {
    active: true,
    cycle: nextCycle,
    carriedLawId: lawKey,
    carriedLawName: lawDef.name,
    carriedRelicId: relicKey,
    title,
    enemyHpMult,
    enemyDmgMult,
    pastBonds,
    history: [
      ...(prevNg.history || []),
      {
        cycle: nextCycle,
        lawId: lawKey,
        lawName: lawDef.name,
        relicId: relicKey,
        title,
        fromDay: game.day || 1,
        fromYear: game.year || 1,
      },
    ].slice(-12),
  };

  // 若主引擎提供了完整世界重建钩子，优先委托重建并写入 ngPlus
  if (typeof game.applyNgPlusRebirth === 'function') {
    game.applyNgPlusRebirth(ngPlus);
  } else {
    // 独立兜底安全重生：保留图鉴/配装/无障碍/永久传承与 1 件核心遗物，重置纪元与星图重踏征程
    game.ngPlus = ngPlus;
    game.day = 1;
    game.year = 1;
    game.seasonIdx = 0;
    game.timeOfDay = 8.0;
    game.era = 0;
    game.tutorialDone = true;
    game.cosmos = {
      maxScale: 0,
      viewingScale: 0,
      layers: {},
      layerLaws: {},
      relics: [relicKey],
      pendingRelicChoices: [],
      scaleProofs: {},
      spaceWinsByScale: {},
    };
    if (Array.isArray(INITIAL_SETTLEMENTS)) {
      game.settlements = INITIAL_SETTLEMENTS.map(s => ({ ...s }));
    }
    if (game.stats && typeof game.stats === 'object') {
      game.stats.apexTrialsTotal = (game.stats.apexTrialsTotal || 0) + (game.stats.apexTrialCleared ? 1 : 0);
      game.stats.apexTrialCleared = false;
      game.stats.ngPlusCycles = nextCycle;
    }
    if (game.player) {
      game.player.realm = Math.max(1, Math.min(2, game.player.realm || 1));
      game.player.hp = game.player.maxHp;
      game.player.qi = game.player.maxQi;
      game.player.hunger = 100;
      game.player.sanity = 100;
      game.player.bleeding = 0;
      game.player.infected = 0;
    }
    game.inv = game.inv || {};
    game.inv.credits = Math.max(game.inv.credits || 0, 280);
    game.inv.spirit_stone = Math.max(game.inv.spirit_stone || 0, 12);
    game.inv.seed_rice = Math.max(game.inv.seed_rice || 0, 8);
    game.inv.sky_lantern = Math.max(game.inv.sky_lantern || 0, 2);
    const starterCores = 1 + (lawDef.effects.starterRealmCores || 0);
    game.inv.realm_core = (game.inv.realm_core || 0) + starterCores;
  }

  game.audio?.play?.('gong');
  game.toast?.(
    `✦ 轮回飞升启幕！【${title}】已携法则【${lawDef.icon} ${lawDef.name}】与遗物【${relicDef.icon} ${relicDef.name}】踏入第 ${nextCycle} 世！`,
    'good'
  );
  game.addLog?.(
    `🌌 轮回史诗：宗门获封【${title}】，携法则【${lawDef.icon} ${lawDef.name}】（${lawDef.boon}｜代价：${lawDef.curse}）与遗物【${relicDef.name}】重燃残火，开启第 ${nextCycle} 世新征程！`,
    'gold'
  );
  if (typeof game.saveGame === 'function') {
    try { game.saveGame(); } catch (_) {}
  }

  return { ok: true, ngPlus, lawDef, relicDef };
}

// ============================================================================
// 诸天七重尺度动态像素星图绘制引擎 (620×560 像素艺术)
// ============================================================================

function pRect(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
}

function drawStarfield(ctx, W, H, seed, elapsed, tint = '#070a14') {
  pRect(ctx, 0, 0, W, H, tint);
  const rand = seededRand(seed);
  for (let i = 0; i < 120; i++) {
    const sx = Math.floor(rand() * (W / 2)) * 2;
    const sy = Math.floor(rand() * (H / 2)) * 2;
    const phase = rand() * Math.PI * 2;
    const bright = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(elapsed * (1.2 + rand() * 2) + phase));
    const sz = rand() > 0.86 ? 4 : 2;
    const col = rand() > 0.8 ? `rgba(233,196,106,${bright.toFixed(2)})`
      : rand() > 0.65 ? `rgba(87,196,173,${bright.toFixed(2)})`
      : `rgba(235,244,255,${(bright * 0.85).toFixed(2)})`;
    pRect(ctx, sx, sy, sz, sz, col);
  }
}

function drawAntiqueFrameAndSeal(ctx, W, H, meta) {
  // 古铜像素外框与四角云纹
  ctx.strokeStyle = '#7d5d36';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, W - 8, H - 8);
  ctx.strokeStyle = '#d8ae5e';
  ctx.lineWidth = 1;
  ctx.strokeRect(9, 9, W - 18, H - 18);

  // 四角青铜铆钉角饰
  const corners = [[6, 6], [W - 14, 6], [6, H - 14], [W - 14, H - 14]];
  for (const [cx, cy] of corners) {
    pRect(ctx, cx, cy, 8, 8, '#d8ae5e');
    pRect(ctx, cx + 2, cy + 2, 4, 4, '#241810');
  }

  // 左上角古风尺度题匾
  const titleText = `${meta.icon} ${meta.name} · ${meta.subtitle}`;
  ctx.font = 'bold 12px Microsoft YaHei';
  const tw = Math.min(360, ctx.measureText(titleText).width + 24);
  pRect(ctx, 16, 16, tw, 24, 'rgba(24, 18, 14, 0.88)');
  ctx.strokeStyle = '#b88b4a';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(16, 16, tw, 24);
  ctx.fillStyle = '#f3e8d2';
  ctx.textAlign = 'left';
  ctx.fillText(titleText, 26, 32);

  // 右下角朱砂篆印
  const sealW = 54;
  const sealH = 54;
  const sx = W - sealW - 18;
  const sy = H - sealH - 18;
  pRect(ctx, sx, sy, sealW, sealH, '#9f2a1f');
  ctx.strokeStyle = '#e86858';
  ctx.lineWidth = 2;
  ctx.strokeRect(sx + 2, sy + 2, sealW - 4, sealH - 4);
  const chars = (meta.sealText || '灵枢星图').slice(0, 6);
  ctx.fillStyle = '#fdf3e1';
  ctx.font = 'bold 13px "KaiTi", "STKaiti", Microsoft YaHei';
  ctx.textAlign = 'center';
  ctx.fillText(chars.slice(0, 2), sx + sealW / 2, sy + 22);
  ctx.fillText(chars.slice(2, 5), sx + sealW / 2, sy + 42);

  // 左下角像素罗盘
  const rx = 42, ry = H - 42;
  pRect(ctx, rx - 18, ry - 18, 36, 36, 'rgba(20, 15, 12, 0.8)');
  ctx.strokeStyle = '#8b683b';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(rx - 18, ry - 18, 36, 36);
  pRect(ctx, rx - 1, ry - 12, 2, 24, '#d8ae5e');
  pRect(ctx, rx - 12, ry - 1, 24, 2, '#d8ae5e');
  pRect(ctx, rx - 2, ry - 13, 4, 5, '#d64536');
  ctx.fillStyle = '#f3e8d2';
  ctx.font = 'bold 9px Microsoft YaHei';
  ctx.textAlign = 'center';
  ctx.fillText('北', rx, ry - 19);
}

function drawPixelMountain(ctx, mx, my, scale = 1, style = 'jade') {
  const w = Math.round(30 * scale);
  const h = Math.round(20 * scale);
  for (let row = 0; row < h; row += 2) {
    const span = Math.max(2, Math.floor((row / h) * w));
    let leftCol, rightCol;
    if (style === 'snow') {
      leftCol = row < h * 0.42 ? '#e6f3fa' : row < h * 0.68 ? '#7ca2b5' : '#4a6b7a';
      rightCol = row < h * 0.42 ? '#b3d1e2' : row < h * 0.68 ? '#55788a' : '#324b58';
    } else if (style === 'volcano') {
      leftCol = row < h * 0.28 ? '#ea580c' : row < h * 0.55 ? '#6b3a2e' : '#492a24';
      rightCol = row < h * 0.28 ? '#9a3412' : row < h * 0.55 ? '#4c261f' : '#321b18';
    } else if (style === 'sword') {
      leftCol = row < h * 0.35 ? '#7ea6a8' : row < h * 0.65 ? '#3f6a6c' : '#264548';
      rightCol = row < h * 0.35 ? '#557d80' : row < h * 0.65 ? '#2b4d50' : '#193033';
    } else {
      leftCol = row < h * 0.38 ? '#659072' : row < h * 0.7 ? '#416b52' : '#2a4a39';
      rightCol = row < h * 0.38 ? '#497057' : row < h * 0.7 ? '#2e503d' : '#1e362a';
    }
    const half = Math.ceil(span / 2);
    pRect(ctx, mx - half, my - h + row, half, 2, leftCol);
    pRect(ctx, mx, my - h + row, Math.max(2, span - half), 2, rightCol);
  }
}

function drawPixelPagoda(ctx, x, y, fill, isOwned, selected) {
  if (selected) {
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 2;
    ctx.strokeRect(Math.floor(x - 16), Math.floor(y - 16), 32, 32);
  }
  pRect(ctx, x - 11, y + 7, 22, 4, 'rgba(0,0,0,0.45)');
  pRect(ctx, x - 10, y + 2, 20, 7, '#2d251e');
  pRect(ctx, x - 9, y + 3, 18, 5, '#594a3d');
  pRect(ctx, x - 7, y - 4, 14, 7, '#f3e8d2');
  pRect(ctx, x - 2, y - 1, 4, 4, isOwned ? '#38f9d7' : '#8b2b20');
  pRect(ctx, x - 12, y - 6, 24, 3, fill);
  pRect(ctx, x - 9, y - 10, 18, 4, fill);
  pRect(ctx, x - 5, y - 13, 10, 3, '#e9c46a');
  pRect(ctx, x - 1, y - 16, 2, 3, isOwned ? '#38f9d7' : '#e9c46a');
}

// ============================================================================
// 九州大陆有机水墨青绿像素舆图（一次性离屏缓存地形 + 7 座专属动态像素名城）
// ============================================================================
let _continentBgCache = null;

function _hash2(ix, iy) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + 1442695041;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function _noise2(x, y, scale) {
  const sx = x / scale;
  const sy = y / scale;
  const x0 = Math.floor(sx), y0 = Math.floor(sy);
  const fx = sx - x0, fy = sy - y0;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = _hash2(x0, y0);
  const b = _hash2(x0 + 1, y0);
  const c = _hash2(x0, y0 + 1);
  const d = _hash2(x0 + 1, y0 + 1);
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}

function _fbm(x, y) {
  return _noise2(x, y, 78) * 0.56 + _noise2(x, y, 36) * 0.29 + _noise2(x, y, 16) * 0.15;
}

function _buildContinentBg(W, H) {
  if (typeof document === 'undefined') return null;
  const off = document.createElement('canvas');
  off.width = W;
  off.height = H;
  const ctx = off.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  // 有机九州大陆多半岛高度场（确保 7 座名城稳坐各具特色的真实地形上）
  const landLobes = [
    [295, 285, 215, 175, 1.05], // 中原太初主陆
    [155, 180, 108, 92,  0.86], // 西北青云水乡半岛
    [420, 155, 118, 95,  0.88], // 东北玄天剑峰崖陆
    [468, 305, 105, 98,  0.88], // 东墨家青铜高原
    [140, 405, 112, 90,  0.88], // 西南赤炎熔岩盆地
    [345, 442, 118, 80,  0.85], // 正南幽冥骨沼泽
    [506, 444, 86,  72,  0.84], // 东南赛博南天门孤崖
    [555, 112, 30,  22,  0.54], // 东海蓬莱小屿
    [66,  270, 26,  24,  0.52], // 西海灵礁岛
  ];

  const step = 2;
  for (let py = 0; py < H; py += step) {
    for (let px = 0; px < W; px += step) {
      let field = 0;
      for (const [lx, ly, rx, ry, wt] of landLobes) {
        const dx = (px - lx) / rx;
        const dy = (py - ly) / ry;
        const d2 = dx * dx + dy * dy;
        if (d2 < 1.8) {
          const v = Math.max(0, 1 - d2 * 0.62) * wt;
          if (v > field) field = v;
        }
      }

      const n = _fbm(px, py);
      const elev = field + (n - 0.5) * 0.42;
      const dither = ((px >> 1) + (py >> 1)) & 1;

      if (elev < 0.34) {
        // 深海墨碧水波
        const deep = elev < 0.16 ? '#0b1b27' : elev < 0.26 ? '#0f2534' : '#163547';
        pRect(ctx, px, py, step, step, deep);
      } else if (elev < 0.43) {
        // 浅海翡翠浅滩 + 海水岸纹
        const shoal = elev > 0.395 && dither ? '#327684' : '#1f5263';
        pRect(ctx, px, py, step, step, shoal);
      } else if (elev < 0.465) {
        // 细金沙滩海岸线
        pRect(ctx, px, py, step, step, dither ? '#b99f6b' : '#9c8353');
      } else {
        // 有机混合六大风貌地貌（由空间权重 + 噪声软过渡，绝无硬矩形！）
        const distKunlun = Math.hypot((px - 235) / 170, (py - 92) / 90);
        const distVolcano = Math.hypot((px - 125) / 135, (py - 418) / 112);
        const distCursed = Math.hypot((px - 348) / 128, (py - 455) / 96);
        const distCyber = Math.hypot((px - 512) / 95, (py - 452) / 90);
        const distSword = Math.hypot((px - 425) / 122, (py - 148) / 108);
        const distMojia = Math.hypot((px - 470) / 102, (py - 310) / 96);

        const jitter = (n - 0.5) * 0.32;
        let col = '#325f47';

        if (distCyber + jitter < 0.88) {
          // 赛博南天门：玄紫黑曜石高台 + 微妙青金电路地纹
          const circuit = ((px % 16 === 0 && py % 4 === 0) || (py % 16 === 0 && px % 4 === 0));
          col = circuit && n > 0.52 ? '#3b5878' : (elev > 0.72 ? '#2f2d52' : '#242240');
        } else if (distCursed + jitter < 0.92) {
          // 白骨幽冥荒原：紫黑阴沼 + 幽暗骨雾斑
          col = n > 0.64 ? '#4a355e' : n < 0.36 ? '#261b33' : '#362647';
        } else if (distVolcano + jitter < 0.95) {
          // 赤炎火山焦土：玄武岩灰红 + 熔岩裂隙
          const crack = Math.abs(_noise2(px, py, 14) - 0.5) < 0.022 && distVolcano < 0.65;
          col = crack ? '#e85d1a' : (n > 0.62 ? '#6d4033' : n < 0.38 ? '#422823' : '#57332a');
        } else if (distKunlun + jitter < 0.98) {
          // 北境昆仑雪域：冰青冻土 + 皑皑雪原
          col = n > 0.56 ? '#bed6e3' : n > 0.42 ? '#87abc0' : '#5f8498';
        } else if (distSword + jitter < 0.95) {
          // 东境玄天青崖：苍青雾石峻岭
          col = n > 0.6 ? '#467473' : n < 0.38 ? '#254a4d' : '#336062';
        } else if (distMojia + jitter < 0.88) {
          // 墨家青铜矿原：赭石青铜坡地
          col = n > 0.58 ? '#6e5c45' : n < 0.38 ? '#4b4135' : '#5c4e3d';
        } else {
          // 中原太初 & 青云灵竹青原：多层青绿翠野
          col = elev > 0.82 ? '#4d825d' : n > 0.58 ? '#3e7251' : n < 0.38 ? '#28503c' : '#326046';
        }
        pRect(ctx, px, py, step, step, col);
      }
    }
  }

  // 蜿蜒苍澜灵江（主干 + 双支流 + 东海三角洲入海口）
  const drawPixelRiver = (pts, baseW) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[i + 1];
      const segs = Math.max(8, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 3));
      for (let k = 0; k <= segs; k++) {
        const t = k / segs;
        const rx = x1 + (x2 - x1) * t + Math.sin((i + t) * 3.1) * 3;
        const ry = y1 + (y2 - y1) * t + Math.cos((i + t) * 2.4) * 2;
        const w = Math.max(4, Math.round(baseW + t * 1.2));
        pRect(ctx, rx - w / 2 - 2, ry - w / 2 - 1, w + 4, w + 2, '#224a52');
        pRect(ctx, rx - w / 2, ry - w / 2, w, w, '#2f8ea3');
        pRect(ctx, rx - w / 4, ry - w / 4, Math.max(2, w / 2), 2, '#6ae0e6');
      }
    }
  };
  // 主河道：昆仑发源 → 绕青云商镇南侧 → 太初本宗灵泉 → 东海入海口
  drawPixelRiver([[105, 118], [132, 165], [168, 206], [228, 232], [295, 250], [362, 238], [430, 246], [505, 236], [568, 226]], 7);
  // 东海入海三角洲分汊
  drawPixelRiver([[485, 238], [526, 258], [564, 266]], 5);
  // 北部剑峰山涧支流
  drawPixelRiver([[348, 114], [326, 165], [304, 244]], 4);
  // 南境灵潭支流
  drawPixelRiver([[258, 252], [244, 326], [272, 378]], 4);

  // 手绘层叠像素山脉群
  const mountains = [
    [176, 110, 1.15, 'snow'], [208, 102, 1.3, 'snow'], [246, 108, 1.1, 'snow'], [286, 116, 1.0, 'snow'],
    [364, 128, 1.1, 'sword'], [392, 116, 1.2, 'sword'], [458, 134, 1.0, 'sword'], [478, 162, 0.9, 'sword'],
    [94,  344, 1.15, 'volcano'], [128, 356, 1.0, 'volcano'], [172, 370, 1.1, 'volcano'], [196, 442, 0.9, 'volcano'],
    [216, 174, 0.85, 'jade'], [324, 198, 0.9, 'jade'], [404, 294, 0.95, 'jade'], [396, 366, 0.9, 'jade'],
  ];
  for (const [mx, my, sc, st] of mountains) {
    drawPixelMountain(ctx, mx, my, sc, st);
  }

  // 翠竹微林与幽冥碎骨细节装饰
  const rand = seededRand(8801);
  for (let i = 0; i < 42; i++) {
    const bx = 175 + rand() * 195;
    const by = 185 + rand() * 155;
    if (Math.hypot(bx - 260, by - 280) < 34) continue;
    pRect(ctx, bx, by, 2, 6, '#1f4230');
    pRect(ctx, bx - 2, by - 2, 6, 3, '#4da368');
  }
  for (let i = 0; i < 16; i++) {
    const sx = 285 + rand() * 130;
    const sy = 408 + rand() * 72;
    pRect(ctx, sx, sy, 4, 2, 'rgba(226, 232, 240, 0.45)');
    pRect(ctx, sx + 1, sy - 1, 2, 4, 'rgba(226, 232, 240, 0.35)');
  }

  // 淡淡的古舆图经纬罗盘暗线
  ctx.strokeStyle = 'rgba(216, 174, 94, 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(20, 280); ctx.lineTo(W - 20, 280);
  ctx.moveTo(310, 20); ctx.lineTo(310, H - 20);
  ctx.stroke();

  return off;
}

// 飘扬像素势力旌旗（已归附我宗则化为青玉金顶宗门大旗！）
function drawFactionBanner(ctx, bx, by, color, isOwned, elapsed) {
  const wave = Math.round(Math.sin(elapsed * 5.2 + bx * 0.1) * 1.5);
  pRect(ctx, bx, by - 16, 2, 18, '#d8ae5e');
  pRect(ctx, bx - 1, by - 18, 4, 2, isOwned ? '#38f9d7' : '#fde047');
  const flagCol = isOwned ? '#24c8b0' : color;
  pRect(ctx, bx + 2, by - 15, 6, 7, flagCol);
  pRect(ctx, bx + 8, by - 15 + wave, 5, 6, flagCol);
  pRect(ctx, bx + 4, by - 13, 3, 3, isOwned ? '#fef08a' : '#f8fafc');
}

// 7 座绝无雷同的手工像素名城地标
function drawUniqueCityLandmark(ctx, st, selected, elapsed) {
  const x = st.x;
  const y = st.y;
  const isOwned = st.faction === 'player';

  // 领地微光圈与选中金框
  const auraCol = isOwned ? 'rgba(56, 249, 215, 0.22)' : 'rgba(233, 196, 106, 0.14)';
  ctx.fillStyle = auraCol;
  ctx.beginPath();
  ctx.arc(x, y, selected ? 30 : 22, 0, Math.PI * 2);
  ctx.fill();

  if (selected) {
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 2;
    ctx.strokeRect(Math.floor(x - 21), Math.floor(y - 21), 42, 42);
  }

  // 统一地面投影
  pRect(ctx, x - 14, y + 8, 28, 5, 'rgba(0, 0, 0, 0.45)');

  if (st.id === 'capital') {
    // 1. 太初本宗：鎏金双檐太初大殿 + 青玉护宗灵环
    const pulse = 18 + Math.sin(elapsed * 3.2) * 2;
    ctx.strokeStyle = 'rgba(56, 249, 215, 0.58)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y - 1, pulse, 0, Math.PI * 2);
    ctx.stroke();
    // 白玉高台台阶
    pRect(ctx, x - 14, y + 4, 28, 6, '#94a3b8');
    pRect(ctx, x - 12, y + 2, 24, 4, '#e2e8f0');
    pRect(ctx, x - 4, y + 4, 8, 6, '#f8fafc');
    // 朱红廊柱大殿
    pRect(ctx, x - 10, y - 6, 20, 9, '#991b1b');
    pRect(ctx, x - 8, y - 5, 16, 7, '#f3e8d2');
    pRect(ctx, x - 3, y - 3, 6, 6, '#38f9d7');
    pRect(ctx, x - 1, y - 2, 2, 4, '#ffffff');
    // 双层鎏金飞檐屋顶
    pRect(ctx, x - 15, y - 8, 30, 3, '#b45309');
    pRect(ctx, x - 13, y - 10, 26, 3, '#eab308');
    pRect(ctx, x - 10, y - 14, 20, 4, '#facc15');
    pRect(ctx, x - 5, y - 17, 10, 3, '#fef08a');
    pRect(ctx, x - 1, y - 20, 2, 4, '#38f9d7');
  } else if (st.id === 'qingyun') {
    // 2. 青云商镇：临水聚宝阁 + 红灯笼 + 摇曳商船
    const sway = Math.round(Math.sin(elapsed * 3.5) * 1.2);
    // 木质临河码头与小商船
    pRect(ctx, x - 17, y + 5, 10, 3, '#78350f');
    pRect(ctx, x - 22, y + 7 + sway, 12, 4, '#92400e');
    pRect(ctx, x - 19, y + 5 + sway, 6, 3, '#facc15'); // 金货箱
    pRect(ctx, x - 16, y + 1 + sway, 1, 5, '#e2e8f0');
    pRect(ctx, x - 15, y + 1 + sway, 4, 3, '#fef3c7'); // 小帆
    // 聚宝阁楼体
    pRect(ctx, x - 9, y - 5, 20, 12, '#7c2d12');
    pRect(ctx, x - 7, y - 4, 16, 9, '#fef3c7');
    pRect(ctx, x - 1, y + 1, 4, 5, '#b45309');
    // 飞檐青金商阁顶
    pRect(ctx, x - 12, y - 7, 26, 3, '#b45309');
    pRect(ctx, x - 9, y - 11, 20, 4, '#e9c46a');
    pRect(ctx, x - 5, y - 15, 12, 4, '#d97706');
    pRect(ctx, x - 1, y - 18, 4, 3, '#fde047');
    // 两侧发光红灯笼
    pRect(ctx, x - 11, y - 4 + sway, 3, 4, '#ef4444');
    pRect(ctx, x + 10, y - 4 - sway, 3, 4, '#ef4444');
    pRect(ctx, x - 10, y - 3 + sway, 1, 2, '#fef08a');
    pRect(ctx, x + 11, y - 3 - sway, 1, 2, '#fef08a');
  } else if (st.id === 'xuantian') {
    // 3. 玄天剑城：险峻万剑峰 + 三柄悬空青冥巨剑
    // 绝壁山体
    pRect(ctx, x - 13, y + 2, 26, 8, '#334155');
    pRect(ctx, x - 10, y - 5, 20, 8, '#475569');
    pRect(ctx, x - 6, y - 11, 12, 7, '#64748b');
    pRect(ctx, x - 5, y - 4, 10, 5, '#e2e8f0'); // 峰腰剑阁
    pRect(ctx, x - 7, y - 6, 14, 2, '#60a5fa');
    // 三柄悬浮青冥巨剑（上下呼吸律动！）
    const swords = [[-13, -10, 0], [0, -18, 2.1], [13, -9, 4.2]];
    for (const [ox, oy, ph] of swords) {
      const bob = Math.round(Math.sin(elapsed * 3.4 + ph) * 2.5);
      const sx = x + ox;
      const sy = y + oy + bob;
      pRect(ctx, sx - 1, sy - 8, 2, 13, '#bae6fd'); // 剑刃
      pRect(ctx, sx, sy - 7, 1, 10, '#ffffff');
      pRect(ctx, sx - 4, sy + 4, 8, 2, '#38bdf8');  // 剑格
      pRect(ctx, sx - 1, sy + 6, 2, 3, '#e9c46a');  // 剑柄
    }
  } else if (st.id === 'mojia') {
    // 4. 墨家天工城：青铜巨齿轮机关塔（真实旋转齿轮！）
    // 旋转青铜巨齿轮背景
    ctx.save();
    ctx.translate(x, y - 4);
    ctx.rotate(elapsed * 1.15);
    ctx.fillStyle = '#b45309';
    ctx.fillRect(-11, -11, 22, 22);
    for (let t = 0; t < 8; t++) {
      const a = (t / 8) * Math.PI * 2;
      ctx.fillStyle = '#e9c46a';
      ctx.fillRect(Math.round(Math.cos(a) * 12) - 2, Math.round(Math.sin(a) * 12) - 2, 4, 4);
    }
    ctx.fillStyle = '#292524';
    ctx.fillRect(-6, -6, 12, 12);
    ctx.restore();
    // 机关塔主身与紫青灵枢核
    pRect(ctx, x - 9, y + 2, 18, 8, '#57534e');
    pRect(ctx, x - 7, y - 6, 14, 9, '#78716c');
    pRect(ctx, x - 3, y - 4, 6, 6, '#a78bfa');
    pRect(ctx, x - 1, y - 2, 2, 2, '#ffffff');
    pRect(ctx, x - 10, y - 9, 20, 3, '#d97706');
    pRect(ctx, x - 5, y - 14, 10, 5, '#92400e');
    pRect(ctx, x - 1, y - 18, 2, 4, '#38f9d7');
  } else if (st.id === 'chiyan') {
    // 5. 赤炎重工堡：喷火钢铁高炉要塞 + 浓烟双烟囱
    // 双高炉烟囱
    pRect(ctx, x - 11, y - 16, 5, 16, '#3f3f46');
    pRect(ctx, x + 6, y - 18, 5, 18, '#3f3f46');
    pRect(ctx, x - 11, y - 14, 5, 2, '#f97316');
    pRect(ctx, x + 6, y - 16, 5, 2, '#f97316');
    // 跳动火焰与升腾烟雾
    const fl = Math.floor(elapsed * 10) % 2;
    pRect(ctx, x - 10, y - 20 - fl, 3, 4 + fl, '#f97316');
    pRect(ctx, x - 9, y - 19, 2, 2, '#fde047');
    pRect(ctx, x + 7, y - 22 + fl, 3, 4, '#ef4444');
    pRect(ctx, x + 8, y - 21 + fl, 2, 2, '#fde047');
    const smY = (elapsed * 12) % 10;
    pRect(ctx, x + 9, y - 24 - smY, 4, 3, 'rgba(148, 163, 184, 0.55)');
    // 钢铁重堡主墙 + 熔炉炉口
    pRect(ctx, x - 14, y - 5, 28, 15, '#27272a');
    pRect(ctx, x - 12, y - 3, 24, 11, '#52525b');
    pRect(ctx, x - 5, y + 1, 10, 7, '#18181b');
    pRect(ctx, x - 4, y + 2, 8, 5, fl ? '#f97316' : '#ea580c');
    pRect(ctx, x - 2, y + 4, 4, 3, '#fde047');
    // 堡顶城垛
    for (let cx = -13; cx <= 9; cx += 6) pRect(ctx, x + cx, y - 8, 4, 3, '#71717a');
  } else if (st.id === 'baigu') {
    // 6. 白骨尸煞坛：森白骨刺祭坛 + 脉动血月魔珠
    const pulse = Math.sin(elapsed * 4.2) * 2;
    // 紫黑阶梯祭坛底座
    pRect(ctx, x - 14, y + 4, 28, 6, '#2e1065');
    pRect(ctx, x - 10, y - 1, 20, 6, '#4c1d95');
    // 两侧弯曲森白骨刺
    pRect(ctx, x - 14, y - 8, 3, 12, '#e2e8f0');
    pRect(ctx, x - 12, y - 12, 3, 5, '#f8fafc');
    pRect(ctx, x + 11, y - 8, 3, 12, '#e2e8f0');
    pRect(ctx, x + 9, y - 12, 3, 5, '#f8fafc');
    pRect(ctx, x - 7, y - 6, 2, 7, '#cbd5e1');
    pRect(ctx, x + 5, y - 6, 2, 7, '#cbd5e1');
    // 脉动血月煞球 + 幽绿鬼火
    ctx.fillStyle = 'rgba(239, 68, 68, 0.35)';
    ctx.beginPath();
    ctx.arc(x, y - 11, 8 + pulse * 0.6, 0, Math.PI * 2);
    ctx.fill();
    pRect(ctx, x - 4, y - 15, 8, 8, '#dc2626');
    pRect(ctx, x - 2, y - 13, 4, 4, '#fca5a5');
    const wispX = Math.round(Math.cos(elapsed * 3) * 11);
    pRect(ctx, x + wispX, y - 14 + Math.round(Math.sin(elapsed * 4) * 3), 3, 3, '#a855f7');
  } else if (st.id === 'cybertianting') {
    // 7. 赛博南天门：浮空金霓南天门 + 全息八卦星环
    const hover = Math.round(Math.sin(elapsed * 2.8) * 2);
    const ty = y + hover;
    // 底部青蓝反重力推进光柱
    pRect(ctx, x - 9, y + 7, 4, 4, 'rgba(56, 249, 215, 0.7)');
    pRect(ctx, x + 5, y + 7, 4, 4, 'rgba(56, 249, 215, 0.7)');
    // 背后旋转全息金环
    ctx.save();
    ctx.translate(x, ty - 7);
    ctx.rotate(elapsed * 0.9);
    ctx.strokeStyle = 'rgba(56, 249, 215, 0.75)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 17, 7, 0.25, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    // 浮空玄黑底座 + 发光双立柱
    pRect(ctx, x - 13, ty + 3, 26, 4, '#1e1b4b');
    pRect(ctx, x - 11, ty - 10, 4, 14, '#e9c46a');
    pRect(ctx, x + 7, ty - 10, 4, 14, '#e9c46a');
    pRect(ctx, x - 10, ty - 9, 2, 12, '#38f9d7');
    pRect(ctx, x + 8, ty - 9, 2, 12, '#38f9d7');
    // 霓虹天门门楣与中心全息星门
    pRect(ctx, x - 6, ty - 8, 12, 11, 'rgba(244, 63, 94, 0.35)');
    pRect(ctx, x - 3, ty - 5, 6, 6, '#38f9d7');
    pRect(ctx, x - 15, ty - 13, 30, 4, '#f59e0b');
    pRect(ctx, x - 11, ty - 17, 22, 4, '#fde047');
    pRect(ctx, x - 4, ty - 20, 8, 3, '#f43f5e');
  } else {
    drawPixelPagoda(ctx, x, y, isOwned ? '#38f9d7' : st.color, isOwned, selected);
  }

  // 右侧飘扬势力旌旗
  drawFactionBanner(ctx, x + 14, y + 6, st.color || '#e9c46a', isOwned, elapsed);
}

function drawContinentMap(ctx, W, H, nodes, selectedNodeId, elapsed) {
  if (!_continentBgCache || _continentBgCache.width !== W || _continentBgCache.height !== H) {
    _continentBgCache = _buildContinentBg(W, H);
  }
  if (_continentBgCache) {
    ctx.drawImage(_continentBgCache, 0, 0);
  } else {
    pRect(ctx, 0, 0, W, H, '#122633');
  }

  // 轻微动态海面波光与灵江水闪
  for (let i = 0; i < 16; i++) {
    const wx = ((i * 79 + Math.floor(elapsed * 9)) % (W - 60)) + 30;
    const wy = i % 2 === 0 ? 28 + (i * 19) % 45 : H - 48 - (i * 13) % 32;
    pRect(ctx, wx, wy, 10, 2, 'rgba(125, 220, 232, 0.28)');
  }

  // 九州商道与战线（柔和曲线古道 + 动态金商队/红劫掠点）
  const cap = nodes[0];
  const byId = Object.fromEntries(nodes.map(n => [n.id, n]));
  const extraLinks = [
    ['qingyun', 'chiyan'],
    ['xuantian', 'mojia'],
    ['mojia', 'cybertianting'],
  ];

  // 次级城际暗路
  ctx.strokeStyle = 'rgba(216, 174, 94, 0.22)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([4, 6]);
  for (const [aId, bId] of extraLinks) {
    const a = byId[aId], b = byId[bId];
    if (!a || !b) continue;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  if (cap) {
    for (const st of nodes.slice(1)) {
      const isOwned = st.faction === 'player';
      const isFriendly = !isOwned && (st.relation || 0) >= 70;
      const isHostile = !isOwned && (st.relation || 0) < -50;
      const midX = (cap.x + st.x) / 2 + (st.y - cap.y) * 0.1;
      const midY = (cap.y + st.y) / 2 - (st.x - cap.x) * 0.08;

      ctx.strokeStyle = isOwned
        ? 'rgba(56, 249, 215, 0.72)'
        : isFriendly
          ? 'rgba(250, 204, 21, 0.75)'
          : isHostile
            ? 'rgba(239, 68, 68, 0.45)'
            : 'rgba(216, 182, 128, 0.34)';
      ctx.lineWidth = (isOwned || isFriendly) ? 2 : 1.4;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(cap.x, cap.y);
      ctx.quadraticCurveTo(midX, midY, st.x, st.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // 友好/已占城池：金色像素商队沿曲线古道往返
      if (isOwned || isFriendly) {
        const t = (elapsed * 0.26 + st.x * 0.013) % 1;
        const inv = 1 - t;
        const cx = inv * inv * cap.x + 2 * inv * t * midX + t * t * st.x;
        const cy = inv * inv * cap.y + 2 * inv * t * midY + t * t * st.y;
        pRect(ctx, cx - 3, cy - 3, 6, 6, '#facc15');
        pRect(ctx, cx - 1, cy - 1, 2, 2, '#ffffff');
      } else if (isHostile) {
        // 敌对死敌：暗红警戒哨点缓慢逼近
        const t = (elapsed * 0.18 + st.y * 0.01) % 1;
        const inv = 1 - t;
        const rx = inv * inv * st.x + 2 * inv * t * midX + t * t * cap.x;
        const ry = inv * inv * st.y + 2 * inv * t * midY + t * t * cap.y;
        pRect(ctx, rx - 2, ry - 2, 5, 5, '#ef4444');
      }
    }
  }

  // 7 座各具特色的像素地标名城与标签
  for (const st of nodes) {
    const selected = st.id === selectedNodeId;
    const isOwned = st.faction === 'player';
    drawUniqueCityLandmark(ctx, st, selected, elapsed);
    drawNodeLabels(ctx, st.x, st.y - 4, st, '城池', isOwned);
  }
}

function drawPlanetMap(ctx, W, H, nodes, selectedNodeId, elapsed) {
  drawStarfield(ctx, W, H, 101, elapsed, '#060c18');
  const cx = 310, cy = 280, R = 216;

  // 外层大气青光晕
  const halo = ctx.createRadialGradient(cx, cy, R - 10, cx, cy, R + 28);
  halo.addColorStop(0, 'rgba(56, 249, 215, 0.24)');
  halo.addColorStop(1, 'rgba(56, 249, 215, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, R + 28, 0, Math.PI * 2);
  ctx.fill();

  // 像素化星球球体 (4px 步长栅格绘制)
  const step = 4;
  for (let py = cy - R; py <= cy + R; py += step) {
    for (let px = cx - R; px <= cx + R; px += step) {
      const dx = px - cx;
      const dy = py - cy;
      const d = Math.hypot(dx, dy);
      if (d > R) continue;
      // 简单像素经纬海洋/大陆噪声
      const nx = dx / R;
      const ny = dy / R;
      const continentWave = Math.sin(nx * 5.2 + 0.6) * Math.cos(ny * 4.4 - 0.3) + Math.sin((nx + ny) * 3.1) * 0.5;
      const shade = (dx * 0.45 + dy * 0.55) / R;
      let col = '#144263';
      if (Math.abs(ny) > 0.84) col = '#cce5f5';
      else if (continentWave > 0.24) col = shade > 0.35 ? '#264d3b' : '#3d7857';
      else if (continentWave > 0.14) col = '#6d7854';
      else col = shade > 0.35 ? '#0e2d47' : '#185078';

      // 飘浮像素云层
      const cloud = Math.sin(nx * 7 + elapsed * 0.25) * Math.cos(ny * 9 - 0.5);
      if (cloud > 0.78 && d < R - 10) col = 'rgba(235, 248, 255, 0.72)';

      pRect(ctx, px, py, step, step, col);
    }
  }

  // 赤道灵脉经纬环
  ctx.strokeStyle = 'rgba(233, 196, 106, 0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(cx, cy, R - 4, 52, -0.14, 0, Math.PI * 2);
  ctx.stroke();

  // 全球航线与节点
  const home = nodes[0];
  for (const n of nodes.slice(1)) {
    const owned = n.faction === 'player';
    ctx.strokeStyle = owned ? 'rgba(56,249,215,0.62)' : 'rgba(233,196,106,0.22)';
    ctx.lineWidth = owned ? 2 : 1;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.moveTo(home.x, home.y);
    ctx.quadraticCurveTo(cx, cy - 35, n.x, n.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  for (const n of nodes) {
    const selected = n.id === selectedNodeId;
    const isOwned = n.faction === 'player';
    drawPixelPagoda(ctx, n.x, n.y, isOwned ? '#38f9d7' : n.color, isOwned, selected);
    drawNodeLabels(ctx, n.x, n.y, n, '大洲', isOwned);
  }
}

function drawSystemMap(ctx, W, H, nodes, selectedNodeId, elapsed) {
  drawStarfield(ctx, W, H, 202, elapsed, '#060812');
  const cx = 310, cy = 280;

  // 轨道虚线
  for (const n of nodes) {
    if (!n.orbitR) continue;
    ctx.strokeStyle = n.faction === 'player' ? 'rgba(56, 249, 215, 0.26)' : 'rgba(233, 196, 106, 0.16)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.ellipse(cx, cy, n.orbitR, n.orbitR * 0.86, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 中心炽阳像素恒星
  const sunPulse = Math.sin(elapsed * 4) * 3;
  const sunGrad = ctx.createRadialGradient(cx, cy, 8, cx, cy, 46 + sunPulse);
  sunGrad.addColorStop(0, 'rgba(255, 238, 150, 0.95)');
  sunGrad.addColorStop(0.5, 'rgba(249, 115, 22, 0.45)');
  sunGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 46 + sunPulse, 0, Math.PI * 2);
  ctx.fill();
  pRect(ctx, cx - 16, cy - 16, 32, 32, '#f59e0b');
  pRect(ctx, cx - 12, cy - 12, 24, 24, '#facc15');
  pRect(ctx, cx - 6, cy - 6, 12, 12, '#fffbeb');

  // 运动中的像素行星 + 戴森环
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const pos = getNodeDisplayPos(n, 'system', elapsed);
    const selected = n.id === selectedNodeId;
    const isOwned = n.faction === 'player';
    const r = n.isHome ? 13 : 10 + (i % 3) * 2;

    if (isOwned) {
      // 已占领行星的戴森灵能供能光束
      ctx.strokeStyle = 'rgba(56, 249, 215, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
    }

    if (selected) {
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 2;
      ctx.strokeRect(Math.floor(pos.x - r - 5), Math.floor(pos.y - r - 5), (r + 5) * 2, (r + 5) * 2);
    }

    // 像素行星球体
    pRect(ctx, pos.x - r, pos.y - r + 2, r * 2, r * 2 - 4, isOwned ? '#38f9d7' : n.color);
    pRect(ctx, pos.x - r + 2, pos.y - r, r * 2 - 4, r * 2, isOwned ? '#38f9d7' : n.color);
    pRect(ctx, pos.x - r + 3, pos.y - r + 3, r - 2, r - 3, 'rgba(255,255,255,0.35)');
    pRect(ctx, pos.x, pos.y, r - 1, r - 1, 'rgba(0,0,0,0.28)');

    // 戴森星环 / 土星八卦环
    if (isOwned || i === 4) {
      ctx.strokeStyle = isOwned ? '#fde047' : '#e9c46a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y, r + 7, Math.max(4, r * 0.42), -0.3, 0, Math.PI * 2);
      ctx.stroke();
    }

    drawNodeLabels(ctx, pos.x, pos.y - 2, n, '行星', isOwned);
  }
}

function drawGalaxyMap(ctx, W, H, nodes, selectedNodeId, elapsed) {
  drawStarfield(ctx, W, H, 303, elapsed, '#070614');
  const cx = 310, cy = 280;

  // 四臂发光像素螺旋银河
  const rand = seededRand(3333);
  const spin = elapsed * 0.04;
  for (let arm = 0; arm < 4; arm++) {
    for (let i = 0; i < 90; i++) {
      const dist = 16 + i * 2.55;
      const spread = (rand() - 0.5) * (0.28 + dist * 0.0014);
      const ang = arm * (Math.PI / 2) + dist * 0.0145 + spin + spread;
      const gx = cx + Math.cos(ang) * dist;
      const gy = cy + Math.sin(ang) * dist * 0.84;
      const col = dist < 60 ? '#fde68a'
        : arm % 2 === 0 ? 'rgba(96, 165, 250, 0.55)'
        : 'rgba(192, 132, 252, 0.5)';
      pRect(ctx, gx, gy, dist < 80 ? 4 : 2, dist < 80 ? 4 : 2, col);
    }
  }

  // 银心炽亮核心
  const core = ctx.createRadialGradient(cx, cy, 4, cx, cy, 52);
  core.addColorStop(0, 'rgba(255, 250, 210, 0.95)');
  core.addColorStop(0.5, 'rgba(233, 196, 106, 0.35)');
  core.addColorStop(1, 'rgba(124, 58, 237, 0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(cx, cy, 52, 0, Math.PI * 2);
  ctx.fill();

  // 星区跃迁超空间航道
  const home = nodes[0];
  for (const n of nodes.slice(1)) {
    const owned = n.faction === 'player';
    ctx.strokeStyle = owned ? 'rgba(56, 249, 215, 0.72)' : 'rgba(167, 139, 250, 0.22)';
    ctx.lineWidth = owned ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(home.x, home.y);
    ctx.lineTo(n.x, n.y);
    ctx.stroke();

    if (owned) {
      const t = (elapsed * 0.45 + n.x * 0.01) % 1;
      pRect(ctx, home.x + (n.x - home.x) * t - 2, home.y + (n.y - home.y) * t - 2, 4, 4, '#ffffff');
    }
  }

  for (const n of nodes) {
    const selected = n.id === selectedNodeId;
    const isOwned = n.faction === 'player';
    drawCosmicBeacon(ctx, n.x, n.y, isOwned ? '#38f9d7' : n.color, isOwned, selected, elapsed);
    drawNodeLabels(ctx, n.x, n.y, n, '星区', isOwned);
  }
}

function drawStarSeaMap(ctx, W, H, nodes, selectedNodeId, elapsed) {
  drawStarfield(ctx, W, H, 404, elapsed, '#050914');

  // 星海虫洞连网
  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i];
    const b = nodes[(i + 1) % nodes.length];
    const bothOwned = a.faction === 'player' && b.faction === 'player';
    ctx.strokeStyle = bothOwned ? 'rgba(56, 249, 215, 0.7)' : 'rgba(56, 189, 248, 0.22)';
    ctx.lineWidth = bothOwned ? 2.5 : 1.2;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();

    if (i > 0) {
      const home = nodes[0];
      ctx.strokeStyle = a.faction === 'player' ? 'rgba(233, 196, 106, 0.5)' : 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(home.x, home.y);
      ctx.lineTo(a.x, a.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // 每个节点都是一座微型旋转像素星系团！
  for (const n of nodes) {
    const selected = n.id === selectedNodeId;
    const isOwned = n.faction === 'player';
    const col = isOwned ? '#38f9d7' : n.color;

    if (selected) {
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 2;
      ctx.strokeRect(Math.floor(n.x - 20), Math.floor(n.y - 20), 40, 40);
    }

    for (let arm = 0; arm < 3; arm++) {
      for (let k = 1; k <= 7; k++) {
        const ang = arm * ((Math.PI * 2) / 3) + k * 0.42 + elapsed * 0.65;
        const r = k * 2.4;
        pRect(ctx, n.x + Math.cos(ang) * r - 1, n.y + Math.sin(ang) * r * 0.72 - 1, 3, 3, col);
      }
    }
    pRect(ctx, n.x - 4, n.y - 4, 8, 8, '#fffbeb');
    drawNodeLabels(ctx, n.x, n.y - 4, n, '星团', isOwned);
  }
}

function drawUniverseMap(ctx, W, H, nodes, selectedNodeId, elapsed) {
  drawStarfield(ctx, W, H, 505, elapsed, '#090514');
  const cx = 310, cy = 280;

  // 鸿蒙紫金星云气团
  const nebulae = [
    [180, 170, 150, 'rgba(124, 58, 237, 0.18)'],
    [450, 210, 160, 'rgba(56, 189, 248, 0.15)'],
    [320, 410, 170, 'rgba(233, 196, 106, 0.14)'],
  ];
  for (const [nx, ny, nr, col] of nebulae) {
    const g = ctx.createRadialGradient(nx, ny, 10, nx, ny, nr);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(nx, ny, nr, 0, Math.PI * 2);
    ctx.fill();
  }

  // 大道法则金线网
  const home = nodes[0];
  for (let i = 1; i < nodes.length; i++) {
    const n = nodes[i];
    const next = nodes[i === nodes.length - 1 ? 1 : i + 1];
    ctx.strokeStyle = n.faction === 'player' ? 'rgba(233, 196, 106, 0.75)' : 'rgba(192, 132, 252, 0.24)';
    ctx.lineWidth = n.faction === 'player' ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(home.x, home.y);
    ctx.lineTo(n.x, n.y);
    ctx.lineTo(next.x, next.y);
    ctx.stroke();
  }

  // 旋转太极法则大圆阵
  ctx.strokeStyle = 'rgba(233, 196, 106, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 195, 0, Math.PI * 2);
  ctx.stroke();

  for (const n of nodes) {
    const selected = n.id === selectedNodeId;
    const isOwned = n.faction === 'player';
    drawCosmicBeacon(ctx, n.x, n.y, isOwned ? '#38f9d7' : n.color, isOwned, selected, elapsed);
    drawNodeLabels(ctx, n.x, n.y, n, '天域', isOwned);
  }
}

function drawMultiverseMap(ctx, W, H, nodes, selectedNodeId, elapsed, meta) {
  drawStarfield(ctx, W, H, 606 + meta.index * 37, elapsed, '#070412');
  const cx = 310, cy = 280;

  // 中心旋转八卦维度金环
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(elapsed * 0.14);
  ctx.strokeStyle = 'rgba(233, 196, 106, 0.36)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const px = Math.cos(a) * 195;
    const py = Math.sin(a) * 195;
    if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();

  // 跨维度彩虹裂隙桥
  const home = nodes[0];
  for (const n of nodes.slice(1)) {
    const pos = getNodeDisplayPos(n, 'multiverse', elapsed);
    const owned = n.faction === 'player';
    ctx.strokeStyle = owned ? 'rgba(56, 249, 215, 0.78)' : 'rgba(232, 121, 249, 0.28)';
    ctx.lineWidth = owned ? 2.5 : 1.2;
    ctx.setLineDash(owned ? [] : [5, 5]);
    ctx.beginPath();
    ctx.moveTo(home.x, home.y);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 霓虹虹彩泡宇宙节点
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const pos = getNodeDisplayPos(n, 'multiverse', elapsed);
    const selected = n.id === selectedNodeId;
    const isOwned = n.faction === 'player';
    const r = n.isHome ? 28 : 22;
    const col = isOwned ? '#38f9d7' : n.color;

    // 气泡渐变内部星云
    const bg = ctx.createRadialGradient(pos.x - 5, pos.y - 5, 3, pos.x, pos.y, r);
    bg.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
    bg.addColorStop(0.55, isOwned ? 'rgba(56, 249, 215, 0.34)' : 'rgba(192, 132, 252, 0.28)');
    bg.addColorStop(1, 'rgba(15, 23, 42, 0.1)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
    ctx.fill();

    // 双层维度虹环
    ctx.strokeStyle = selected ? '#fde68a' : col;
    ctx.lineWidth = selected ? 3 : 2;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
    ctx.stroke();

    // 泡内微型旋转星点
    for (let s = 0; s < 5; s++) {
      const a = elapsed * (0.9 + s * 0.2) + s * 1.25 + i;
      const sr = 5 + (s % 3) * 4;
      pRect(ctx, pos.x + Math.cos(a) * sr - 1, pos.y + Math.sin(a) * sr - 1, 2, 2, s === 0 ? '#fde68a' : '#ffffff');
    }
    pRect(ctx, pos.x - 3, pos.y - 3, 6, 6, col);

    drawNodeLabels(ctx, pos.x, pos.y - 6, n, '泡宇宙', isOwned);
  }
}

function drawCosmicBeacon(ctx, x, y, col, isOwned, selected, elapsed) {
  const pulse = Math.sin(elapsed * 3.5 + x) * 2;
  if (selected) {
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 2;
    ctx.strokeRect(Math.floor(x - 18), Math.floor(y - 18), 36, 36);
  }
  ctx.fillStyle = isOwned ? 'rgba(56, 249, 215, 0.22)' : 'rgba(233, 196, 106, 0.14)';
  ctx.beginPath();
  ctx.arc(x, y, 16 + pulse, 0, Math.PI * 2);
  ctx.fill();

  // 菱形像素星枢
  pRect(ctx, x - 8, y - 8, 16, 16, '#140f0c');
  pRect(ctx, x - 6, y - 6, 12, 12, col);
  pRect(ctx, x - 2, y - 2, 4, 4, '#ffffff');
  if (isOwned) {
    pRect(ctx, x - 11, y - 1, 3, 2, '#fde68a');
    pRect(ctx, x + 8, y - 1, 3, 2, '#fde68a');
    pRect(ctx, x - 1, y - 11, 2, 3, '#fde68a');
    pRect(ctx, x - 1, y + 8, 2, 3, '#fde68a');
  }
}

function drawMegastructureRings(ctx, x, y, node, elapsed) {
  const megas = node?.megastructures;
  if (!Array.isArray(megas) || megas.length === 0) return;

  if (megas.includes('dyson_ring')) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(elapsed * 0.7);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 26, 11, 0.35, 0, Math.PI * 2);
    ctx.stroke();
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      pRect(ctx, Math.cos(a) * 26 - 2, Math.sin(a) * 11 - 2, 4, 4, '#fffbeb');
    }
    ctx.restore();
  }

  if (megas.includes('dim_cannon')) {
    const pulse = 28 + Math.sin(elapsed * 4.5) * 2;
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.85)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(x, y, pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    const a = elapsed * 1.6;
    pRect(ctx, x + Math.cos(a) * pulse - 2, y + Math.sin(a) * pulse - 2, 5, 5, '#fb7185');
    pRect(ctx, x - Math.cos(a) * pulse - 2, y - Math.sin(a) * pulse - 2, 5, 5, '#fb7185');
  }

  if (megas.includes('star_hub')) {
    ctx.strokeStyle = 'rgba(56, 249, 215, 0.88)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, 22, 0, Math.PI * 2);
    ctx.stroke();
    for (let k = 0; k < 3; k++) {
      const a = -elapsed * 1.2 + (k * Math.PI * 2) / 3;
      pRect(ctx, x + Math.cos(a) * 22 - 2, y + Math.sin(a) * 22 - 2, 4, 4, '#38f9d7');
    }
  }
}

function drawNodeLabels(ctx, x, y, node, unitLabel, isOwned) {
  ctx.font = 'bold 11px Microsoft YaHei';
  ctx.textAlign = 'center';
  const megaIcons = Array.isArray(node.megastructures) && node.megastructures.length > 0
    ? ' ' + node.megastructures.map(id => COSMIC_MEGASTRUCTURES[id]?.icon || '').join('')
    : '';
  const name = (node.name || unitLabel) + megaIcons;
  const nw = ctx.measureText(name).width + 10;
  pRect(ctx, x - nw / 2, y - 31, nw, 15, 'rgba(18, 13, 10, 0.84)');
  ctx.fillStyle = isOwned ? '#6ee7d8' : '#f3e8d2';
  ctx.fillText(name, x, y - 20);

  ctx.font = '10px Consolas, Microsoft YaHei';
  const sub = isOwned ? '【我方统御】' : `军:${node.garrison} 税:${node.tax}`;
  const sw = ctx.measureText(sub).width + 8;
  pRect(ctx, x - sw / 2, y + 14, sw, 13, 'rgba(18, 13, 10, 0.78)');
  ctx.fillStyle = isOwned ? '#38f9d7' : '#fca5a5';
  ctx.fillText(sub, x, y + 24);
}

export function renderCosmicCanvas(canvas, game, scaleIndex = 0, selectedNodeId = null, elapsed = 0) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const W = canvas.width || 620;
  const H = canvas.height || 560;
  ctx.imageSmoothingEnabled = false;

  const meta = getScaleMeta(scaleIndex);
  const nodes = getCosmicNodes(game, scaleIndex);

  if (meta.visualMode === 'continent') {
    drawContinentMap(ctx, W, H, nodes, selectedNodeId, elapsed);
  } else if (meta.visualMode === 'planet') {
    drawPlanetMap(ctx, W, H, nodes, selectedNodeId, elapsed);
  } else if (meta.visualMode === 'system') {
    drawSystemMap(ctx, W, H, nodes, selectedNodeId, elapsed);
  } else if (meta.visualMode === 'galaxy') {
    drawGalaxyMap(ctx, W, H, nodes, selectedNodeId, elapsed);
  } else if (meta.visualMode === 'starsea') {
    drawStarSeaMap(ctx, W, H, nodes, selectedNodeId, elapsed);
  } else if (meta.visualMode === 'universe') {
    drawUniverseMap(ctx, W, H, nodes, selectedNodeId, elapsed);
  } else {
    drawMultiverseMap(ctx, W, H, nodes, selectedNodeId, elapsed, meta);
  }

  // 在所有已建造宇宙巨构的星域节点周围叠加动态戴森/律令/星海发光巨环
  if (scaleIndex >= 1) {
    for (const n of nodes) {
      if (Array.isArray(n.megastructures) && n.megastructures.length > 0) {
        const pos = getNodeDisplayPos(n, meta.visualMode, elapsed);
        drawMegastructureRings(ctx, pos.x, pos.y, n, elapsed);
      }
    }
  }

  // v3.0：若轨道【巡天母舰】正悬停于当前星图尺度，绘制发光轨道跃迁环与旗舰徽标
  const shipMetrics = getOrbitalShipCosmicMetrics(game);
  if (shipMetrics.operational && shipMetrics.currentScale === scaleIndex) {
    const anchor = nodes.find(n => n && n.id === shipMetrics.currentNodeId)
      || nodes.find(n => n && (n.isHome || n.id === 'capital' || n.faction === 'player'))
      || nodes[0];
    if (anchor) {
      const pos = getNodeDisplayPos(anchor, meta.visualMode, elapsed);
      const orbitAng = elapsed * 1.1;
      const sx = pos.x + Math.cos(orbitAng) * 26;
      const sy = pos.y + Math.sin(orbitAng) * 18;
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 249, 215, 0.72)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y, 26, 18, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      // 巡天母舰像素棱形剪影
      ctx.fillStyle = '#38f9d7';
      ctx.beginPath();
      ctx.moveTo(sx, sy - 6);
      ctx.lineTo(sx + 9, sy);
      ctx.lineTo(sx, sy + 5);
      ctx.lineTo(sx - 9, sy);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.font = 'bold 10px Microsoft YaHei';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde047';
      ctx.fillText(`🛸 ${shipMetrics.name}`, pos.x, pos.y - 36);
      ctx.restore();
    }
  }

  drawAntiqueFrameAndSeal(ctx, W, H, meta);

  // 高维星域（scale >= 2）右上角展示当前维度【宇宙法则】微型词条徽章
  if (scaleIndex >= 2) {
    const laws = getCosmicLayerLaws(game, scaleIndex);
    if (laws.length > 0) {
      let curY = 16;
      ctx.font = 'bold 11px Microsoft YaHei';
      for (const law of laws) {
        const txt = `${law.icon} 法则·${law.name}`;
        const bw = Math.min(200, ctx.measureText(txt).width + 18);
        const bx = W - bw - 16;
        pRect(ctx, bx, curY, bw, 20, 'rgba(20, 14, 18, 0.88)');
        ctx.strokeStyle = law.color || '#c084fc';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(bx, curY, bw, 20);
        ctx.fillStyle = law.color || '#f3e8d2';
        ctx.textAlign = 'center';
        ctx.fillText(txt, bx + bw / 2, curY + 14);
        curY += 24;
      }
    }
  }
}

export function getCosmicFactionLabel(node) {
  if (!node) return '';
  if (node.faction === 'player') return FACTIONS.player?.name || '我方宗门';
  if (node.factionName) return node.factionName;
  return FACTIONS[node.faction]?.name || node.faction;
}
