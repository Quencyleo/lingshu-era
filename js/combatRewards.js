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

export function victoryRewards(enemy, def, opts = {}) {
  const fixed = [], draw = [];
  const mult = Math.max(1, Number(opts.lootMult) || 1);
  const boss = enemy.isBoss ?? def?.isBoss;
  const guardian = !!enemy.isGuardian;
  const direct = [];
  if (enemy._isWonderTrialGuardian) return { fixed, draw, direct, dao: 0, bounty: 0 };
  const bonus=boss ? invitationLoot(enemy) : null;
  for (const [itemId, count] of def?.loot || []) {
    if (guardian) direct.push([itemId, count]);
    else fixed.push([itemId, Math.max(1, Math.round(count * mult)) + (itemId===bonus?.core ? bonus.qty : 0)]);
  }
  if (boss) {
    fixed.push(['void_pearl', 1]);
    for (const scroll of scrollPool(enemy.typeId || enemy.id)) draw.push([scroll, 1]);
  }
  const bounty = Math.max(0, Math.round((enemy.bonusCredits || 0) * mult));
  if (bounty) fixed.push(['credits', bounty]);
  return { fixed, draw, dao: boss ? 1 : 0, bounty, direct };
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
