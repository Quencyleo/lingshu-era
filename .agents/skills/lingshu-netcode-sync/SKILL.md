---
name: lingshu-netcode-sync
description: Author Solo+Coop gameplay features, Host-authoritative RPC commands, hash-deduped sync channels, split-wallet conservation, 4-direction visual parity, and endgame co-op activities in lingshu-era under Route-A Protocol v3.5.
---

# LingShu Era Route-A Netcode & Authority Sync Handbook

Use this skill whenever adding gameplay mutations, shared colony/sect state, inventory transactions, ground loot/gifts, remote teammate visuals, or endgame co-op activities in `lingshu-era`.

## 1. Route-A Authority Model

`lingshu-era` uses a strict 3-layer Route-A authority split across Protocol v3.5.0:

| Runtime Role | Modules | Authoritative Scope |
|---|---|---|
| **Server Arbitration** | `coop_worker/src/index.js` (Cloudflare Durable Object `CoopRoom`) & `server.py` (built-in stdlib RFC 6455 `PyCoopRoom`) | Room membership (max 8), atomic single-Host election & disconnect Host Migration, role-based UTF-8 byte caps & 5 split rate-limit buckets, identity-stamped `coop_rpc_req` / Host-only `coop_rpc_ack` unicast, atomic single-winner `coop_drop_claim`, participant-scoped once-only `rift_*`/`realm_*`/`space_*` settlements, `host_snapshot` (128KB, `patchSeq`) + `2048`/layer (`4096` total) tile patch replay. |
| **Host World Simulation Authority** | `js/netAuthority.js` + domain modules | Dynamic enemy AI & spawns (`5Hz` `enemy_sync`, max 64/layer boss+nearest priority, `60FPS` Guest interpolation), farming/ranching/artisan/fusion/economy/fortress/factory mutations (35 built-in commands + `space:reinforce`), 4 hash-deduped sync channels (`coop_treasury`, `pastoral_artisan`, `sandbox_fusion`, `fortress_state`), Shared Co-op Treasury (`game.coopTreasury`), compact delta `host_snapshot` (`< 128KB`). |
| **Solo Zero-Overhead Execution** | `js/coreRegistry.js` (`dispatchNetCommand`) | When `!game.multiplayer?.connected`, `dispatchNetCommand` runs `validate` + `executeHost` synchronously in-process with zero JSON serialization, zero network round-trips, and zero latency. Direct raw calls to legacy domain exports with `{ isHost: false }` still return `{ ok: false, reason: 'host_only' }`. |

---

## 2. Acyclic 3-Tier DAG & 15-Line Unified Solo+Coop Pattern

### Tier-0 Leaf DAG Rule (Mandatory)
- **Tier 0**: `js/coreRegistry.js` imports ONLY `./eventBus.js`. It MUST NEVER import `netAuthority.js` or `multiplayer.js`.
- **Tier 1 (Gameplay & Visual Modules)**: Import ONLY `./coreRegistry.js` (and domain helpers) — **NEVER** import `./multiplayer.js`! Static cycles (`coreRegistry -> netAuthority -> multiplayer -> entities -> coreRegistry`) trigger immediate ESM TDZ crashes.
- **Tier 2**: `js/netAuthority.js` binds the transport adapter via `CoreRegistry.setNetTransportAdapter(...)` on module load and executes Guest RPCs / Host sync ticks.
- **Tier 3**: `js/multiplayer.js`, `js/game.js`, `js/ui.js`, and `js/colonyHud.js` wire inbound WebSocket frames and UI inputs to `NetAuthority`.

### Add Any Solo+Coop Feature in ~15 Lines
```js
import * as CoreRegistry from './coreRegistry.js';

CoreRegistry.registerNetCommand('altar:infuse', {
  syncChannel: 'sect_altar',
  rateLimitMs: 120,
  validate(_game, payload) {
    return Number.isSafeInteger(payload?.qty) && payload.qty > 0
      ? { ok: true }
      : { ok: false, reason: 'invalid_quantity' };
  },
  prepareGuestEscrow(_game, payload) {
    return { ok: true, items: { spirit_stone: payload.qty } };
  },
  executeHost(game, payload, ctx) {
    if (!ctx.isRemoteGuest) {
      if ((game.inv.spirit_stone || 0) < payload.qty) return { ok: false, reason: 'insufficient_stock' };
      game.inv.spirit_stone -= payload.qty;
    }
    game.sectAltarCharge = (game.sectAltarCharge || 0) + payload.qty;
    return { ok: true, charge: game.sectAltarCharge };
  },
});

CoreRegistry.registerSyncChannel('sect_altar', {
  intervalSec: 1.5,
  dirtySig: (game) => String(game.sectAltarCharge || 0),
  serializeHost: (game) => ({ charge: game.sectAltarCharge || 0 }),
  hydrateGuest: (game, data) => { game.sectAltarCharge = Number(data?.charge) || 0; },
});

// UI / keybind call site (works identically in Solo, Host, and Guest):
// CoreRegistry.dispatchNetCommand(game, 'altar:infuse', { qty: 5 });
```

---

## 3. The 4 Split-Wallet Conservation Rules

Host `game.inv` and Guest `game.inv` are **independent private wallets**. Never mirror `hostGame.inv` to Guests, and obey all 4 conservation invariants:

1. **Guest Escrow for World Inputs** (`artisan:load`, `farming:fertilize`, `ranching:butcher`, `fusion:submit_offering`, `fusion:compost`, `treasury:deposit`, `coop:drop_gift`):
   - Implement `prepareGuestEscrow(game, payload)` returning `{ ok: true, items: { itemId: qty } }`.
   - `NetAuthority` debits `guestGame.inv` + `farmEconomy.ledger` into `st.escrow` (`mp._rpcEscrow`) keyed by `reqId` BEFORE sending `coop_rpc_req`.
   - On Host, `ctx.isRemoteGuest === true` MUST run inside an isolated wallet without debiting `hostGame.inv` (and clamp unverified/market `lotMeta.source` to `'market'` so market stock never launders into `'crafted'`).
   - On `coop_rpc_ack`: commit escrow if `ok === true`; refund exact lots on `ok === false`, `8s` RPC timeout, or Host Migration (`onHostMigrated`).
2. **Host Batch Export for Collect / Harvest** (`artisan:collect`, `farming:harvest`, `ranching:butcher`, `treasury:withdraw`):
   - When `ctx.isRemoteGuest === true`, run domain mutations in an isolated wallet so newly produced items NEVER enter `hostGame.inv`.
   - Return `grantedBatches: [{ itemId, qty, quantity, quality, source }]` (and `grantItems`) in the Host result; `NetAuthority` removes `reqId` from `pendingRpcs` before crediting ONLY the requesting `toPlayerId` once.
3. **Actor-Local Consumables & Personal Buffs** (`artisan:consume_dish`, `artisan:crack_geode`, `fusion:brew_alchemy`):
   - Isolate `game.player` (`isolatePlayer: true`) on Host so healing, hunger, sanity, and `pastoralBuffs` never apply to `hostGame.player`.
   - Return `statDeltas` / `buff` / loot batches in `ack` and apply them to `guestGame.player` inside `applyAck(game, result, payload, ctx)`.
4. **Atomic Host Decrement for Treasury & Single-Winner Ground Drops**:
   - `treasury:withdraw` validates `Number.isSafeInteger(qty) && qty > 0`, records `reqId` in bounded `processedRpcIds` (512) for idempotency, and synchronously decrements `game.coopTreasury.items[itemId]` before emitting `coop_rpc_ack`.
   - Ground drops (`dropCoopGift` -> `coop_drop_spawn` -> `requestClaimCoopDrop` -> `coop_drop_claim`) are arbitrated atomically by the room server (`activeDrops <= 64`, `claimedDrops <= 512`), ignoring client-claimed `itemId`/`qty` and broadcasting `coop_drop_claim_ack` with server-stamped `drop` and `winnerPlayerId` to ALL peers (including sender).

---

## 4. Visual Parity, Host Migration & Endgame Co-op Rules

### Visual Parity (`js/multiplayer.js`, `js/renderer.js`, `js/realm.js`)
- **Compact Appearance (`ap`)**: Pack the 12 canonical appearance indices via `packAppearance` / `unpackAppearance` (`{ s, g, l, b, f, sk, h, hc, br, e, ec, ft, o }`). Send on join and change-only; normalize ONCE per change via `CharAppearance.normalizeAppearance` so `getCharacterMapSprite` hits O(1) cache (`8 peers * 4 wf * 4 dir * 2 wKind = 256 << 1280`). Preserve `playerAppearance` across Title-Screen Co-op start and `reconcileCoopWorldFromHost`.
- **4-Direction `64x80` Sprites (No Horizontal Mirroring)**: Render remote teammates and Secret Realm avatars with `CharAppearance.getCharacterMapSprite(entity, walkFrame, { isPlayer: true, dir })` (`drawW = 32, drawH = 40, hdScale = 2`). **NEVER** apply `ctx.scale(-1, 1)` to 4-dir sprites or dash afterimages (snapshot `dir` into `dashTrail` points).
- **`CombatAnim` Rig Triggers**: Always pass `dt` into `_drawRemotePlayer`, sample `CombatAnim.stepAndSampleRig(rp, safeDt, frameToken)`, draw `CombatAnim.drawRigVfxOverlay`, and trigger `CombatAnim.triggerStrike` / `CombatAnim.triggerHurt` from `attack`/`shoot`/`strikeSeq`/`hurtSeq`.

### Host Migration & Save Isolation
- Keep `game._coopSaveIsolated = true` on every isolated co-op world (Guest join or Title-Screen Co-op) even AFTER Guest promotion to Host so autosave / `F5` / `saveGame` never overwrite the player's solo save slot.
- Compute runtime simulation authority via `NetAuthority.isAuthoritativeHost(game)` (`game.isHost !== false && (mp.connected ? mp.isHost === true : (!game._isCoopIsolatedWorld && !game._inCoopIsolatedWorld))`).
- Never hydrate `host_snapshot` via `game._applySaveData`; always use `NetAuthority.applyGuestFullSnapshot` (and replay only `tilePatches` with `seq > snapshotPatchSeq`).

### Endgame Co-op Parity (`realm_*` & `space_*`)
- **6-Floor Secret Realm (`js/realm.js`)**: Distinct from 4-wave `rift_*` (`expeditions.js`). Lock 6-layer preset index `3` (`[1,2,2,2,1,1]`), sync `[0..920]x[0..560]` arena coords on `layer: 'realm'`, keep simulation live during modals in Co-op, use 20s downed revive, and settle `realm_loot` once per `(runId, stepId)` strictly to live `run.participants`.
- **360-Degree Space Battle (`js/spacebattle.js`)**: Sync `[0..3400]x[0..2200]` world coords on `layer: 'space'`, support Guest `[Tab]` role switching (`wingman` <-> `flagship_gunner` with `[R]` +18% Flagship Shield Overdrive), route `[G]` warp reinforcement through `'space:reinforce'` NetCommand, disable unilateral `hitstopTimer` in Co-op, restrict galactic node capture (`targetNode.faction`) to Host, and settle `space_victory` once per `(battleId, playerId)` strictly to `battle.participants`.
- **Main-Loop & HUD Guards**: Always tick `Multiplayer.updateMultiplayer` + `NetAuthority.tickNetAuthority` inside exclusive Realm/Space branches in `game.js`, guard capture-phase `ColonyHudController` keys (`KeyB`/`KeyR`/`Escape`), and keep `#coopChatBar` visible above mode HUDs.

---

## 5. Mandatory Verification Gate

Run both commands after ANY netcode, authority command, sync channel, room server, or co-op endgame edit:

```powershell
node tests/verify_multiplayer_authority.mjs
node scripts/sync_manifest.mjs --check
```

### Purity Redline
- **Zero Emojis**: Never include `/\p{Extended_Pictographic}/u` characters in code, tests, docs, or skills.
- **Zero External Game/Engine/Tool Names**: Use pure networking and game-architecture terminology exclusively.
