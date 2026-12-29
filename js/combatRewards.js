// 万妖录与战斗共享的掉落表。固定战利品逐项结算，卷轴只从同一组抽取一项。
import { invitationLoot } from './duelTrials.js';

const SCROLL_POOLS = Object.freeze({
  high: ['scroll_meteor', 'scroll_star_domain'],
  bronze: ['scroll_lightning', 'scroll_heal_array'],
  ordinary: ['scroll_sword_rain', 'scroll_fireball'],
});

function scrollPool(typeId) {
  if (['boss_deerclops', 'boss_crystal_dragon', 'boss_cosmic_deity'].includes(typeId)) return SCROLL_POOLS.high;
  return typeId === 'boss_bronze' ? SCROLL_POOLS.bronze : SCROLL_POOLS.ordinary;
}

// 亲战的固定石数和低道心条件供结算、图鉴共用。分身只延续险情。
export function shadowEssence(enemy, def) {
  if (!enemy || enemy.isSplitChild || enemy._isWonderTrialGuardian) return null;
  const shadow = enemy.typeId === 'shadow_fiend' || enemy.typeId === 'shadow_splitter';
  const boss = !!(enemy.isBoss ?? def?.isBoss);
  if (!shadow && !boss && !enemy.isElite && !(Number(enemy.maxHp ?? def?.hp) >= 140)) return null;
  return {
    shadow, stoneBonus: shadow ? 2 : 1, sanityGain: shadow ? 18 : 12, cultBonus: shadow ? 35 : 22,
    threshold: 45, rareId: boss ? 'realm_core' : 'void_crystal', chancePct: boss ? 65 : 28,
  };
}

export function victoryRewards(enemy, def, opts = {}) {
  const fixed = [], draw = [];
  const mult = Math.max(1, Number(opts.lootMult) || 1);
  const boss = enemy.isBoss ?? def?.isBoss;
  const guardian = !!enemy.isGuardian;
  const direct = [];
  if (enemy._isWonderTrialGuardian || enemy.isSplitChild) return { fixed, draw, direct, dao: 0, bounty: 0 };
  const essence = opts.personal === false ? null : shadowEssence(enemy, def);
  const bonus=boss ? invitationLoot(enemy) : null;
  for (const [itemId, count] of def?.loot || []) {
    if (guardian) direct.push([itemId, count]);
    else fixed.push([itemId, Math.max(1, Math.round(count * mult)) + (itemId===bonus?.core ? bonus.qty : 0)]);
  }
  if (essence?.shadow) {
    const stones = fixed.find(([id]) => id === 'spirit_stone');
    if (stones) stones[1] += essence.stoneBonus;
    else fixed.push(['spirit_stone', essence.stoneBonus]);
  }
  if (boss) {
    fixed.push(['void_pearl', 1]);
    for (const scroll of scrollPool(enemy.typeId || enemy.id)) draw.push([scroll, 1]);
  }
  const bounty = Math.max(0, Math.round((enemy.bonusCredits || 0) * mult));
  if (bounty) fixed.push(['credits', bounty]);
  return { fixed, draw, dao: boss ? 1 : 0, bounty, direct, essence };
}

export function rollVictoryRewards(table, rng = Math.random) {
  const scroll = table.draw.length ? table.draw[Math.floor(rng() * table.draw.length)] : null;
  const drops = scroll ? [...table.fixed, scroll] : table.fixed.slice();
  return { drops, scroll: scroll?.[0], dao: table.dao, bounty: table.bounty };
}

export function previewVictoryRewards(table, blessingMult = 1) {
  const amt = qty => Math.max(1, Math.round(qty * Math.max(1, blessingMult)));
  return [
    ...(table.direct || []).map(([itemId, qty]) => ({ itemId, qty, chancePct: 100, tier: '入库' })),
    ...table.fixed.map(([itemId, qty]) => ({ itemId, qty: amt(qty), chancePct: 100, tier: '必得' })),
    ...table.draw.map(([itemId, qty]) => ({
      itemId, qty: amt(qty), chancePct: 100 / table.draw.length, tier: '择一',
    })),
  ];
}

// 首领战利品先按条目结算祝福，再合并相同物品。固定与随机卷轴可能同名。
export function battleBatches(goods,boost=1) {
  const batches=new Map();
  for (const [id,n] of goods) {
    const qty=Math.round(n*boost);
    if (qty>0) batches.set(id,(batches.get(id)||0)+qty);
  }
  return batches;
}

// 共享战利品的领取延时不可超过房间协议的 1800 毫秒。
export function trophyDelay(itemId,shared=false) {
  if (itemId.startsWith('boss_core_')) return shared?1.42:2.05;
  if (itemId.startsWith('scroll_')) return shared?1.63:2.32;
  return itemId==='void_pearl'?(shared?1.72:2.44):(shared?1.8:2.58);
}

// 对应地面爆落的指数阻尼，分散在约一格内，不改入袋、搬运或回收规则。
export function scatterTrophies(piles,enemy) {
  const r=Math.min(44,Math.max(29,piles.length*5.15));
  for (let i=0;i<piles.length;i++) {
    const d=piles[i];
    if (!d || d.age>0 || d.harvest || d.timber || d.felledLog || d._claimedBy) continue;
    const a=i*2*Math.PI/piles.length;
    d.vx=4.6*r*Math.sin(a);
    d.vy=-4.6*r*.84*Math.cos(a);
    d.vz=126+(i%3)*11;
    d.pickupDelay=Math.max(d.pickupDelay||0,trophyDelay(d.itemId));
    d.trophySource=enemy.typeId || 'boss';
  }
}
