// Deferred work must outlive its requester without gaining access to the next host's wallet.
import { hasSimulationAuthority } from './coreRegistry.js';

export function exchangeTreasuryStock(game, inputs, outputs) {
  const treasury = game?.coopTreasury;
  if (!hasSimulationAuthority(game) || !game.multiplayer?.connected || !treasury?.items) {
    return { ok: false, reason: 'no_treasury' };
  }
  const items = { ...treasury.items };
  for (const [id, n] of Object.entries(inputs)) {
    if (!Number.isSafeInteger(n) || n <= 0 || !(items[id] >= n)) return { ok: false, reason: 'insufficient_stock' };
    items[id] -= n;
    if (items[id] === 0) delete items[id];
  }
  for (const [id, n] of Object.entries(outputs)) {
    const next = (items[id] || 0) + n;
    if (!Number.isSafeInteger(n) || n <= 0 || !Number.isSafeInteger(next)) return { ok: false, reason: 'invalid_output' };
    items[id] = next;
  }
  treasury.items = items;
  treasury.rev = (treasury.rev || 0) + 1;
  return { ok: true, outMult: 1 };
}
