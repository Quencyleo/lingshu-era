# LingShu Era (`lingshu-era`) — Route-A Multiplayer Authority & Protocol v3.5 Architecture

This document is the complete engineering reference for `lingshu-era`'s Protocol v3.5.0 Route-A Multiplayer Authority architecture, Dual-Runtime `CoopRoom` (Cloudflare Durable Object + built-in Python 3 RFC 6455 WebSocket server), Unified Solo+Coop `NetAuthority` bus, Split-Wallet Conservation, Host Migration, Shared Co-op Treasury, and Endgame Co-op modules.

---

## 1. Architecture Overview (Route-A Authority Split)

```mermaid
flowchart TD
  subgraph Clients["Clients (Browser / Desktop / Headless)"]
    HOST["Host Client\njs/netAuthority.js + Domain Simulation"]
    GUEST["Guest Client(s)\njs/netAuthority.js + Local Escrow / 60FPS Interp"]
  end

  subgraph Server["Dual-Runtime CoopRoom (Protocol v3.5.0)"]
    DO["Cloudflare Durable Object\ncoop_worker/src/index.js"]
    PY["Built-in Zero-Dep RFC 6455\nserver.py (PyCoopRoom)"]
  end

  subgraph Tier0["Tier-0 Pure Leaf Registry (Zero Network Imports)"]
    REG["js/coreRegistry.js\nregisterNetCommand / registerSyncChannel / dispatchNetCommand"]
    BUS["js/eventBus.js\nauthority:command / authority:sync"]
  end

  HOST <-->|"host_snapshot (<=128KB), enemy_sync (5Hz),\ncoop_state_sync, coop_rpc_ack"| Server
  GUEST <-->|"20Hz state (ap/facingDir), coop_rpc_req,\ncoop_drop_claim, realm_*, space_*"| Server
  HOST --> REG
  GUEST --> REG
  REG --> BUS
```

### Responsibility Boundary Matrix
- **Server Arbitration (`CoopRoom` / `PyCoopRoom`)**: Room membership (max `8` peers), atomic single-Host election & automatic Host Migration on disconnect, role-based UTF-8 byte caps, depth-16 / 25,000-node JSON safety checks, 5 split sliding-window rate-limit buckets, identity-stamped `coop_rpc_req` / Host-only `coop_rpc_ack` unicast, atomic single-winner `coop_drop_claim`, participant-scoped once-only `rift_*` / `realm_*` / `space_*` settlements, and `host_snapshot` + `2048`/layer (`4096` total) tile patch replay.
- **Host World Simulation Authority (`js/netAuthority.js`)**: Executes all shared-world mutations (farming, ranching, artisan machines, sandbox fusion, shipping bin economy, fortress mechanisms, factory drill relocation, shared treasury), drives `5Hz` `enemy_sync` (suppressing divergent dynamic spawns on Guests), maintains 4 hash-deduped sync channels, and produces compact `<128KB` `host_snapshot` state.
- **Solo Zero-Overhead Execution**: When `!game.multiplayer?.connected`, `CoreRegistry.dispatchNetCommand` runs `validate` + `executeHost` synchronously with zero network framing, while direct legacy domain calls with `{ isHost: false }` preserve `{ ok: false, reason: 'host_only' }`.

---

## 2. Protocol v3.5.0 Dual-Runtime `CoopRoom`

Both `coop_worker/src/index.js` (Cloudflare Workers + Durable Objects with WebSocket Hibernation API) and `server.py` (`PyCoopRoom` on Python 3 stdlib `ThreadingHTTPServer`) implement **100% wire-protocol parity** (`version: "3.5.0"`).

### HTTP & WebSocket Endpoints
| Route | Method | Response / Behavior |
|---|---|---|
| `/api/coop/health`, `/coop/health` (and `/`, `/health` on Worker) | `GET` | `200 JSON`: `{ ok: true, service, version: "3.5.0", hibernation, maxPlayersPerRoom: 8, tickHz: 20, ts }` |
| `/room/:code/info`, `/ws/:code/info` | `GET` | `200 JSON`: `{ ok: true, roomCode, playerCount, maxPlayers: 8, full, hostId, worldMeta, players }` |
| `/room/:code`, `/ws/:code` | `GET` (`Upgrade: websocket`) | WebSocket upgrade (`101`), sends `welcome` to joiner and broadcasts `player_joined` to peers |
| `/api/health` (`server.py`) | `GET` | Includes `coopEnabled: true`, `coopVersion: "3.5.0"`, and conditional `lanOrigin: "http://<rfc1918>:<port>"` strictly for direct local/RFC 1918 requests when bound to `0.0.0.0`/`::` |

### Atomic Join & Storage Efficiency (`coop_worker/src/index.js`)
- **Zero Dual-Host Split-Brain**: Capacity checks (`liveSockets.length >= 8`), liveness-verified host check (`!m.hostId || !this._hasLiveSocketFor(m.hostId, liveSockets)`), `ctx.acceptWebSocket(server, [playerId])`, and `this._setAttachment(server, attachment)` all execute synchronously inside the serialized `_withRoomMeta` critical section (and `room.lock` in `server.py`).
- **Cached Metadata & Split Snapshot Storage**: `CoopRoom` caches hydrated `this._meta` in memory per DO wake-up and stores `latestSnapshot` under a separate `'roomSnapshot'` key (keeping `'roomMeta'` well below the 128KiB DO value cap). High-frequency frames (`state`, `enemy_sync`, `raid_announce`, `coop_rpc_req`, `coop_rpc_ack`, `realm_sync`, `space_sync`, `space_fire`) perform **zero** `ctx.storage.put` writes.

### Zero-Dep Python 3 RFC 6455 & Windows Threading Invariants (`server.py`)
1. **HTTP/1.1 Loop & `rfile` Buffer Safety**: Routes `^/(?:room|ws)/([^/]+)(/info)?$` at the top of `do_GET`, sets `self.close_connection = True` on entry and in `finally`, and reads ALL frame bytes strictly via `_ws_read_exact(self.rfile, n)` (never mixing `self.rfile` and raw `self.connection.recv()`).
2. **RFC 6455 Handshake & CSWSH Defense**: Validates `Upgrade: websocket`, tokenized `Connection` containing `upgrade`, `Sec-WebSocket-Version: 13` (else `426`), 16-byte decoded `Sec-WebSocket-Key`, and `Origin` allowlist against Cross-Site WebSocket Hijacking on `127.0.0.1`; omits `Sec-WebSocket-Extensions`; flushes raw `101` response.
3. **Winsock Latency, Dead-Peer Timeout & Fast Unmasking**: Sets `TCP_NODELAY = 1` and `settimeout(45.0)` once immediately after `101` flush (preventing Nagle stalls and zombie threads that block Host Migration). Enforces client `MASK == 1` and `RSV1..3 == 0` (`1002`), validates `frame_len <= role_cap` before allocation (`1009`), reassembles `FIN == 0` / `0x0` fragments (`<= 32`) before UTF-8 decoding (`1007`), handles interleaved control frames (`0x8` Close, `0x9` Ping -> `0xA` Pong), and unmasks payloads via C-speed big-int XOR.
4. **Deadlock-Free Lock Hierarchy & Non-Blocking Backpressure**: Strict lock order `_COOP_ROOMS_LOCK -> room.lock -> client.send_lock` with **zero socket I/O inside `room.lock`**. Coalescible `state`/`enemy_sync` frames drop immediately if `client.send_lock.acquire(blocking=False)` fails; reliable frames (`welcome`, `host_snapshot`, `coop_rpc_*`, `coop_drop_claim_ack`, actions) wait up to `1.5s` and force-close stalled peers. Enforces `MAX_PLAYERS = 8`, `64` active rooms, `16` conns/IP (`64` loopback), `20` upgrades/10s per IP, and a cancellable `60s` empty-room eviction timer.
5. **Reverse-Proxy Nginx Support (`deploy/nginx.conf`)**: Forward `Upgrade` and `Connection` headers via `map $http_upgrade $connection_upgrade { default upgrade; '' close; }` with `proxy_http_version 1.1` and `proxy_read_timeout 120s` for self-hosted VPS WebSockets.

### Smart Endpoint & Invite URL Resolution (`js/multiplayer.js`)
- `isApprovedCoopEndpoint(rawUrl, { trustConfig = false })` parses with `new URL`, requires `ws:` or `wss:`, rejects `username`/`password`/`search`/`hash` smuggling, strips trailing `/`, blocks `ws:` on `https:` pages, always allows `wss://*.liuqinci.com` and same-origin WS, allows loopback/RFC 1918 LAN only from local/LAN pages, and permits arbitrary third-party `wss://` only when `trustConfig === true` (never from `?coopWs=`).
- `resolveCoopWsBase()` priority: `1) window.LINGSHU_COOP_WS` (`trustConfig: true`) -> `2) ?coopWs=` (`trustConfig: false`) -> `3) wss://coop.liuqinci.com` on headless/`file:`/`*.liuqinci.com`/`*.pages.dev` -> `4)` same-origin `${ws:|wss:}//${window.location.host}` on local/LAN/VPS.
- `getInviteUrl(roomCode, opts)` uses `opts.origin` if provided; else `https://lingshu.liuqinci.com` when targeting `*.liuqinci.com`; else cached `mp._lanOrigin` from `/api/health` when running on loopback; else `window.location.origin`.

---

## 3. Role-Based UTF-8 Caps, Safety Scanning & Split Rate-Limit Buckets

### UTF-8 Payload Byte Caps
| Role / Action Kind | Pre-Parse Cap | Post-Parse Cap | Notes |
|---|---|---|---|
| Non-Host (`state`, standard actions, `coop_rpc_req`, `coop_drop_claim`) | `32,768 B` | `8,192 B` | `tile_mutate` allowed up to `32,768 B` |
| Host `coop_rpc_ack` | `131,072 B` | `32,768 B` | Accommodates batch grant payloads |
| Host `enemy_sync`, `coop_state_sync`, `realm_sync`, `space_sync` | `131,072 B` | `65,536 B` | Prevents silent drop on large battle / colony syncs |
| Host `host_snapshot` | `131,072 B` | `131,072 B` | Compact delta snapshot (<128KB target `122,000 B`) |

- **JSON Safety Scanner**: `hasDangerousKeys` / `_coop_has_dangerous_keys` enforces max depth `16` and max node count `25,000`, rejecting forbidden prototype keys (`__proto__`, `constructor`, `prototype`, `toString`, `valueOf`, `toJSON`, `hasOwnProperty`) and non-finite numbers.

### 5 Split Sliding-Window Rate-Limit Buckets
Host sync and RPC acknowledgments are isolated from standard client actions so 7 active Guests never starve Host `coop_rpc_ack` or `enemy_sync`:

| Bucket | Scope | Limit | Covered Messages |
|---|---|---|---|
| `STATE` | Per client | Min interval `35ms` | 20Hz `state` |
| `CLIENT_ACTION` | Per client / Per room | `35 / 2s` client, `220 / 2s` room | `coop_rpc_req`, `coop_drop_claim`, combat, `build`, `mine`, `tile_mutate`, `realm_*`/`space_*` client actions |
| `HOST_SYNC` | Host only | `40 / 2s` | `enemy_sync`, `coop_state_sync`, `raid_announce`, Host `coop_drop_spawn`/`realm_sync`/`space_sync` |
| `HOST_RPC_ACK` | Host only | `120 / 2s` | `coop_rpc_ack` |
| `HOST_SNAPSHOT` | Host only | `4 / 10s` | `host_snapshot` (caps 128KB x 7 peers egress amplification) |

*(Additional guards: `ping` `6 / 10s`, `chat_bubble` min interval `400ms`.)*

### Anti-Spoof Invariants
1. Server authority checks ALWAYS compare `att.playerId === meta.hostId` (never trusting cached `att.isHost`).
2. Non-Host frames with `kind` in `HOST_ONLY_ACTION_KINDS` (`world_sync`, `host_snapshot`, `coop_rpc_ack`, `coop_state_sync`, `enemy_sync`, `raid_announce`) are dropped silently by the server AND ignored by clients unless `msg.playerId === mp.hostId` (except server-originated `ok: false` `host_unavailable` rejections).
3. On `coop_rpc_req`, the server unconditionally overwrites `fromPlayerId = att.playerId` and `fromNickname = att.nickname`, strips `isHost` and `authoritative` from `args`, and unicasts strictly to `meta.hostId` (or replies `{ ok: false, reason: 'host_unavailable' }` from `'server'` if Host is absent).

---

## 4. World Persistence: `host_snapshot` (128KB, `patchSeq`) & `2048`/Layer Tile Patch Replay

- **Extended Tile Patch History**: Both runtimes retain up to `MAX_TILE_PATCHES_PER_LAYER = 2048` for `surface`, `cavern`, `cavern_z2` and `cavern_z3` (`MAX_TILE_PATCHES = 4096` total), preserving v3.7/v3.8 tile, crop, and building fields: `bWidth`, `bHeight`, `buildingPartOf`, `artisan`, `feedBuffer`, `allowedSpecies`, `sluiceOpen`, `pulled`, `linkedTargets`, `moisture`, `soilQuality`, `fertType`, `cycleId`, `draining`, `growth`, `maxGrowth`, `quality`, `dryStress`, `excessWet`, `regrowing`, `engraving`, `smoothed`, `beauty`.
- **Monotonic `patchSeq` Ordering**: Every persisted `build`, `mine`, and `tile_mutate` increments `worldMeta.patchSeq`. When Host pushes `host_snapshot`, the server stamps `patchSeq` / `snapshotPatchSeq`, prunes all stored `tilePatches` with `seq <= patchSeq`, persists `latestSnapshot`, and broadcasts it to peers.
- **Compact Delta Serialization (`NetAuthority.serializeCompactModifiedTiles`)**: Omits default falsy keys and prioritizes buildings/crops/tilled tiles before terrain deltas, fitting `1,000+` modified tiles under `122KB` (`< 128KB` wire limit).
- **Direct Isolated Hydration (`NetAuthority.applyGuestFullSnapshot`)**: Hydrates directly onto `game.worlds.surface` and `game.worlds.cavern` inside a single `_suppressMultiBlockAutoRecompute` transaction (`reconcileMultiTileBuildingsLocal -> rebuildBuildingIndex -> rebuildCropIndex -> recomputeMultiBlockStructures`), then updates `coopTreasury` and registered sync channels. It **NEVER** invokes `game._applySaveData` (which would exit co-op and clear save isolation).
- **Stale Patch Replay Prevention**: Guests track `mp._appliedPatchSeq`, apply `worldMeta.latestSnapshot` first, replay ONLY `tilePatches` with `seq > mp._appliedPatchSeq`, and consume `worldMeta.tilePatches` / `worldMeta.latestSnapshot` so 12s `world_sync` heartbeats never resurrect demolished tiles.

---

## 5. `NetAuthority` Lifecycle, Built-in Commands, Sync Channels & Split-Wallet Conservation

### Lifecycle Across Solo, Host & Guest
1. **Boot**: `js/netAuthority.js` auto-binds `NET_TRANSPORT_ADAPTER` to `CoreRegistry.setNetTransportAdapter` and registers 41 commands and four channels. The research, wonder and space modules register their commands when loaded. `Game` calls `NetAuthority.initNetAuthority(this)` alongside `Multiplayer.initMultiplayer(this)`.
2. **Solo Mode (`!mp?.connected`)**: `CoreRegistry.dispatchNetCommand(game, id, payload)` validates and invokes `executeHost` synchronously, emitting `STANDARD_GAME_EVENTS.AUTHORITY_COMMAND` (`'authority:command'`) with `_mode: 'solo'`.
3. **Host Mode (`mp.connected && isAuthoritativeHost(game)`)**:
   - Local calls execute synchronously (`_mode: 'host'`) and mark `def.syncChannel` dirty.
   - Remote `coop_rpc_req` arrives at `handleIncomingRpcReq(game, msg)`: verifies Host authority, checks prototype keys, enforces bounded `processedRpcIds` (512) idempotency and per-actor token-bucket rate limit, runs `validate` + `executeHost` with `ctx.isRemoteGuest = true`, unicasts `coop_rpc_ack` to `fromPlayerId`, and flushes dirty sync channels.
   - `tickNetAuthority(game, dt)` drives `5Hz` `enemy_sync` (`ENEMY_SYNC_INTERVAL_SEC = 0.20`, max `64` alive enemies per occupied layer sorted Boss-first then nearest-to-any-player), periodic hash-deduped sync channel flushes, and `45s` `host_snapshot` heartbeats.
4. **Guest Mode (`mp.connected && !isAuthoritativeHost(game)`)**:
   - `dispatchNetCommand` runs `validate` + `validateGuest`, calls `prepareGuestEscrow` -> `escrowGuestItems(game, reqId, items)` to lock local inventory + ledger lots in `st.escrow`, sends `coop_rpc_req`, and returns `{ ok: true, pending: true, reqId, _mode: 'guest' }`.
   - `handleIncomingRpcAck(game, msg)` verifies sender (`mp.hostId` or `'server'` reject) and `toPlayerId === mp.playerId`, pops `pendingRpcs.get(reqId)` immediately (once-only), commits escrow + credits `grantedBatches` + runs `def.applyAck` on `ok: true`, or calls `refundGuestEscrow(game, reqId)` on `ok: false`.
   - `tickNetAuthority(game, dt)` runs `60FPS` exponential enemy interpolation (`alpha = 1 - Math.exp(-16 * dt)`) and auto-refunds any `pendingRpcs` exceeding `RPC_TIMEOUT_MS = 8000`.
   - Divergent Guest world spawns (`RaidDirector`, `LivingWorld`, `ColonySim`, `PassSiege`, `OrbitalDescent`, `Strategy` random raids/blood moons/bosses) are suppressed while Host drives authoritative `enemy_sync` + `raid_announce`.

### Net commands by domain
- **Farming (3)**: `farming:set_sluice`, `farming:fertilize`, `farming:harvest`
- **Ranching (8)**  `ranching:feed`, `ranching:tranq`, `ranching:toggle_species`, `ranching:set_slaughter_limit`, `ranching:mark_hunt`, `ranching:butcher`, `ranching:damage_beast`, `ranching:slaughter`
- **Artisan (4)**: `artisan:load`, `artisan:collect`, `artisan:crack_geode`, `artisan:consume_dish`
- **Sandbox Fusion (11)**: `fusion:add_bill`, `fusion:update_bill`, `fusion:remove_bill`, `fusion:set_stockpile_priority`, `fusion:craft`, `fusion:brew_alchemy`, `fusion:submit_offering`, `fusion:compost`, `fusion:upgrade_tool`, `fusion:engrave_rune`, `fusion:fuse_relic`
- **Economy (4)**  `economy:accept_contract`, `economy:settle_contract`, `economy:shipping_add`, `economy:shipping_remove`
- **Fortress & Factory (8)**  `fortress:travel`, `fortress:harvest_depth`, `fortress:pull_lever`, `fortress:link_lever`, `fortress:craft_magma`, `fortress:engrave_tile`, `fortress:comfort_disciple`, `factory:move_drill`
- **Treasury & Drops (3)**: `treasury:deposit`, `treasury:withdraw`, `coop:drop_gift`
- **Space Battle (1, `js/spacebattle.js`)**: `space:reinforce`
- **Research (2)**  `research:select`, `research:bench`
- **Wonders (4)**  `wonder:upgrade_sanctuary`, `wonder:trigger_rite`, `wonder:teleport`, `wonder:claim_trial`

### Sync channels and ownership
| Channel ID | Interval | Synced Authoritative State |
|---|---|---|
| `coop_treasury` | `1.0s` | Shared sect vault `items`, `rev`, last 32 audit `logs` |
| `pastoral_artisan` | `1.5s` | `farm` sluice/drain state, `ranch` stats & auto-slaughter limits, `beastsSummary` (up to 80), offers and shipping close date, surface `artisans` machine progress (up to 64) |
| `sandbox_fusion` | `1.5s` | Tool tiers & runes, shared work bills, offering bundles, fused relics, discovered alchemy formulas, stockpile priorities |
| `fortress_state` | `2.0s` | Z-2 and Z-3 edits, stairs, engravings (also synced to cavern tiles), artifacts, chronicle, captives, moods, melancholy, nobles, mandates |
| `research` | `0.5s` | Selected project, progress, unlocked techs, era and active researchers |
| `world_depth` | `1.0s` | Sanctuary tiers, ritual cooldowns, shared effects and guardian trials |

The host checks station availability, player position and power on each research tick. Guest activity expires after three simulation seconds without renewal. Teleportation, sword souls, reforging and ritual rewards apply to the initiator. A trial requires confirmed defeat before its summoner can claim it.

A guest's shipping bin, ledger, freshness, waystone cooldown and current depth stay local. The host selects the closing day and verifies contract batch quality, source and harvest day. A guest's deferred work bills and magma orders use shared treasury stock for both inputs and outputs. Private orders are excluded from a successor's workload.

Use `actorLocal` only for personal operations that do not mutate shared state. Host command handlers publish any new tile changes immediately. The remote replay guard applies when consuming the resulting world updates. The tests in `tests/verify_coop_progression.mjs` cover refunds, duplicate delivery, migration, deep caves and paused message handling.

### The 4 Split-Wallet Conservation Guarantees
1. **Guest Input Escrow**: Inputs are deducted from `guestGame.inv` + `farmEconomy.ledger` into `st.escrow` before RPC transmission; Host executes inside `runWithIsolatedWallet` (never touching `hostGame.inv`, clamping untrusted/market lots to `'market'` anti-laundering). Failures/timeouts/migrations restore exact original ledger batches.
2. **Host Output Batch Export**: Guest harvest/collect outputs are captured from `tempEco.ledger` / `extraGrants` inside `runWithIsolatedWallet` and shipped via `grantedBatches` so Host gains `0` items and Guest gains exact minted batches once.
3. **Actor-Local Consumables**: `runWithIsolatedWallet(..., { isolatePlayer: true })` captures `hp`/`qi`/`hunger`/`sanity`/`cult` deltas and `pastoralBuffs` on a sandbox dummy player so Host's avatar is untouched while Guest applies `statDeltas` + `buff` in `applyAck`.
4. **Atomic Treasury & Drops**: `treasury:withdraw` synchronously checks integer bounds, decrements `coopTreasury.items[itemId]`, and marks `reqId` in `processedRpcIds` before sending `ack`. Ground drops (`coop_drop_spawn` -> `coop_drop_claim`) are resolved inside the server's serialized room lock so strictly 1 peer wins per `dropId` with server-stamped `itemId`/`qty`.

---

## 6. Host Migration (`_coopSaveIsolated` vs `isHost`)

When the original Host disconnects, the server elects the earliest remaining peer and emits `player_left` + `host_changed`.

- **Decoupled Save Isolation**: Entering a Guest co-op world or Title-Screen Co-op sets `game._coopSaveIsolated = true`. Save gates (`saveGame`, `quickSaveF5`, 2-day autosave) check `this._coopSaveIsolated || ...`, which remains `true` even AFTER Guest is promoted to `mp.isHost = true` — guaranteeing promoted Guests never overwrite their solo save slots.
- **Unlocked Simulation Authority**: `NetAuthority.isAuthoritativeHost(game)` checks `game.isHost !== false && (game.multiplayer?.connected ? game.multiplayer.isHost === true : (!game._isCoopIsolatedWorld && !game._inCoopIsolatedWorld))`. Upon promotion, `game.isHost = true`, `game._suppressGuestIndependentSpawns = false`, and `onHostMigrated(game, { wasHost, isNowHost, prevHostId })`:
  1. Refunds and clears all `pendingRpcs` and `st.escrow` entries targeted at `prevHostId`.
  2. Notifies every sync channel's `onHostMigrate(game, isNowHost, info)`.
  3. On promotion (`!wasHost && isNowHost`): calls `EntitiesMod.syncUidCounter(game)` (preventing enemy ID collisions), recomputes pen enclosures (`Ranching.computePenEnclosures`) and multi-block structures (`WorldMod.recomputeMultiBlockStructures`), clears `channelHashes`, and immediately broadcasts `host_snapshot`, `coop_state_sync`, and `enemy_sync`.
- **Clean Solo Restoration**: Before rebuilding a Guest co-op world from a running solo session, `game.reconcileCoopWorldFromHost` stashes `mp._stashedSoloState = this._captureRuntimeRollbackSnapshot()` (preserving `playerAppearance` and `playerProfile` across rebuilds). Leaving the room, a rejected join and reconnect exhaustion cancel pending requests and restore the saved world before releasing its backup. Only a successful restore clears the save guard for an isolated session. A room launched from the title screen has no prior world to restore, so its automatic slot remains protected even after leaving.
- **Paused joins** defer room actions and host transitions until the guest world is ready. Commands return `world_not_ready` during that interval. A new host announced on reconnect starts a fresh sequence of channel and snapshot revisions.

---

## 7. Shared Co-op Treasury & Ground Gift Drops

- **Shared Co-op Treasury (`game.coopTreasury`)**:
  - Structure: `{ items: Record<string, number>, logs: Array<{ ts, type, actorId, actorName, itemId, qty }>, rev: number }`.
  - Mutations go through `treasury:deposit` (Guest pre-escrows locally) and `treasury:withdraw` (Host validates integer stock, atomically decrements, returns `grantedBatches` for Guest).
  - Mirrored on the room server in `worldMeta.coopTreasury` on `coop_state_sync` and `host_snapshot` so late joiners and migrated Hosts retain exact balances.
- **Ground Gift Drops**:
  - `NetAuthority.dropCoopGift(game, itemId, qty, opts)` dispatches `coop:drop_gift` -> Host broadcasts `coop_drop_spawn` -> server registers `activeDrops[dropId]` (cap 64) and broadcasts to ALL peers (including sender).
  - Any nearby peer calls `NetAuthority.requestClaimCoopDrop(game, dropId)` -> sends `coop_drop_claim { dropId }`. Server ignores client `itemId`/`qty`, moves `dropId` into `claimedDrops` (cap 512) atomically, broadcasts `coop_drop_claim_ack` (`accepted: true`, `winnerPlayerId`, authoritative `drop`) to ALL peers, and unicasts `accepted: false, reason: 'already_claimed'` to losing racers.

---

## 8. Visual Parity (`ap`, 4-Dir `64x80` Sprites & `CombatAnim`)

- **Compact 12-Field Appearance (`ap`)**: `{ s, g, l, b, f, sk, h, hc, br, e, ec, ft, o }` maps 1:1 to `CharAppearance.normalizeAppearance` (`seed`, `gender`, `lineageIdx`, `bodyIdx`, `faceIdx`, `skinIdx`, `hairIdx`, `hairColIdx`, `browIdx`, `eyeIdx`, `eyeColIdx`, `featIdx`, `outfitIdx`). Persisted on server socket attachment and propagated in `welcome.players`, `player_joined`, and `state`.
- **Zero Per-Frame Rebuild Cache**: Remote player `rp.appearance` is normalized strictly when `ap` changes (`8 peers * 4 walk frames * 4 dirs * 2 weapon modes = 256 << 1280` cache slots).
- **4-Direction Rendering**: `_drawRemotePlayer` and Secret Realm rendering use `CharAppearance.getCharacterMapSprite` (`64x80` -> `32x40`, `hdScale = 2`), pass `dt` into `CombatAnim.stepAndSampleRig`, render `CombatAnim.drawRigVfxOverlay`, and strictly forbid `ctx.scale(-1, 1)` on 4-dir sprites and dash trails.

---

## 9. Endgame Co-op Modules

### 6-Floor Procedural Ancient Secret Realm (`js/realm.js`)
- **Wire Actions**: `realm_invite`, `realm_join`, `realm_leave`, `realm_sync`, `realm_puzzle`, `realm_loot` (plus `enemy_hit`, `attack`, `revive_complete` on `layer: 'realm'`, alias `'secret_realm'`). Distinct from 4-wave `rift_*` (`js/expeditions.js`).
- **6-Floor Deterministic DAG**: In Co-op, `enterSecretRealm` / `startSecretRealm` locks preset index `3` (`[1,2,2,2,1,1]`, 6 layers / 9 rooms) and shares `(runId, themeId, seed, nodeId, hardMode)`. All positions sync in `[0..920]x[0..560]` logical arena coordinates via `game.secretRealm.coopPlayerPos`.
- **Simulation & Settlement**: Local modal pause is disabled in Co-op (only local input is gated); Wuxing pillars (`realm_puzzle`) and room portals are Host-authoritative; Altar/Spring/Qiankun Safe Vault/Extract remain per-participant with 20s downed revive. Server tracks bounded `realmRuns` (32) and `clearedRealms` (64), rejects unknown/settled/`joinLocked` joins, and unicasts per-step `${runId}:${stepId}` and final boss `realm_loot` strictly to live `run.participants` (zero bystander leakage, idempotent once-only).

### 360-Degree Deep Space Armada Battle (`js/spacebattle.js`)
- **Wire Actions**: `space_invite`, `space_join`, `space_leave`, `space_sync`, `space_fire`, `space_victory` on `layer: 'space'` (alias `'space_battle'`), plus CoreRegistry NetCommand `'space:reinforce'` (`[G]` warp reinforcement).
- **Dual-Role Gameplay**: Host pilots the main `flagship`. Guests join via `joinCoopSpaceBattle` as `'wingman'` (independent 360-degree escort cruiser) and can switch live with `[Tab]` or `#sbCoopRoleBtn` (`toggleCoopSpaceRole(game)`) to `'flagship_gunner'` (hull-locked twin 360-degree turret + `[R]` Flagship Shield Overdrive `+18%` / `8s` CD).
- **World Sync & Settlement**: All ships, Boss (`spires[0..5]`, `deathRay`), `subTitan`, and `apex` (`stage 1..3`, `crystals`) sync in `[0..3400]x[0..2200]` world coordinates at `5Hz` (`space_sync`), guarding `sb.boss.hiddenByZone`. Co-op disables unilateral `sb.hitstopTimer` clock scaling and makes Guest `Escape` local-only. Only Host mutates `targetNode.faction = 'player'` and `cosmos.pendingRelicChoices`; `space_victory` settles once per `(battleId, playerId)` strictly to live `battle.participants` (granting rewards + `ACH_SPACE_ADMIRAL`).

---

## 10. Copy-Paste Template: Adding a New Solo+Coop Feature

```js
// js/spiritForgeCoop.js — imports ONLY coreRegistry.js (Tier-0 leaf rule!)
import * as CoreRegistry from './coreRegistry.js';

// 1. Register authoritative command (works in Solo, Host, and Guest)
CoreRegistry.registerNetCommand('forge:temper_blade', {
  domain: 'forge',
  syncChannel: 'spirit_forge',
  rateLimitMs: 120,
  validate(_game, payload) {
    if (typeof payload?.bladeId !== 'string' || !payload.bladeId) {
      return { ok: false, reason: 'invalid_blade' };
    }
    return { ok: true };
  },
  // Guest pre-escrows materials locally before sending coop_rpc_req
  prepareGuestEscrow(_game, _payload) {
    return { ok: true, items: { spirit_stone: 3, iron: 2 } };
  },
  // Runs synchronously in Solo/Host, and via RPC on Host for remote Guests
  executeHost(game, payload, ctx) {
    if (!ctx.isRemoteGuest) {
      if ((game.inv.spirit_stone || 0) < 3 || (game.inv.iron || 0) < 2) {
        return { ok: false, reason: 'insufficient_stock' };
      }
      game.inv.spirit_stone -= 3;
      game.inv.iron -= 2;
    }
    game.spiritForgeLevel = (game.spiritForgeLevel || 0) + 1;
    const output = [{ itemId: 'refined_ingot', qty: 1, quantity: 1, quality: 'silver', source: 'crafted' }];
    if (!ctx.isRemoteGuest) {
      game.inv.refined_ingot = (game.inv.refined_ingot || 0) + 1;
      return { ok: true, level: game.spiritForgeLevel };
    }
    // Export minted output to requesting Guest only (zero duplication)
    return { ok: true, level: game.spiritForgeLevel, grantItems: output, grantedBatches: output };
  },
  applyAck(game, result) {
    if (result?.ok) game.toast?.(`淬炼完成，灵炉品阶升至 ${result.level}！`, 'good');
  },
});

// 2. Register hash-deduped sync channel for shared world state
CoreRegistry.registerSyncChannel('spirit_forge', {
  intervalSec: 1.5,
  scope: 'world',
  dirtySig: (game) => String(game.spiritForgeLevel || 0),
  serializeHost: (game) => ({ level: game.spiritForgeLevel || 0 }),
  hydrateGuest: (game, data) => {
    game.spiritForgeLevel = Math.max(0, Math.floor(Number(data?.level) || 0));
  },
});

// 3. Dispatch from UI / interact handler:
export function temperBlade(game, bladeId) {
  return CoreRegistry.dispatchNetCommand(game, 'forge:temper_blade', { bladeId });
}
```

### Verification Commands
```powershell
node scripts/sync_manifest.mjs --check
node tests/verify_multiplayer_authority.mjs
node tests/verify_coop_progression.mjs
node tests/verify_release_runtime.mjs
```
