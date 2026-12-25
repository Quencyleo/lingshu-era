# LingShu Era (`lingshu-era`) — Agent & Co-Developer Guidelines

This repository is a zero-build ES-module browser/desktop game (`灵枢纪元：万象宗门`). Every AI coding agent and human collaborator working in this repository MUST follow these rules so parallel work stays conflict-free, art quality stays unified, and automated checks remain green.

---

## 1. Architecture & Parallel Co-Development
- Read [docs/PARALLEL_DEV_ARCHITECTURE.md](docs/PARALLEL_DEV_ARCHITECTURE.md) before adding gameplay systems, buildings, items, xenotypes, incidents, or combat animations.
- Prefer one feature per independent module under `js/`, named strictly `^\w+\.js$` (letters, digits, underscores only; **never** hyphens `-`).
- Register new gameplay content declaratively via:
  - `js/coreRegistry.js` (buildings, item effects, buffs, storyteller incidents, xenotypes, appearance options, combat animations)
  - `js/eventBus.js` (`game.events` with priority and exception isolation)
  - `js/saveMigrator.js` (`registerModuleState` under `save.ext.<namespace>`)
- **Single-source manifest sync**: Never hand-edit the 7 release allowlists (`manifest.json`, `server.py`, `desktop/package.json`, `desktop/main.js`, `deploy_cloudflare.ps1`, `pack_server_release.ps1`, `index.html`). Whenever you add, rename, or remove any `js/*.js` file, run:
  ```powershell
  node scripts/sync_manifest.mjs
  ```

---

## 2. Hi-Bit Pixel Art Skill & Toolchain (Mandatory for All Visual Work)
Whenever you create or modify any sprite, building, prop, terrain tile, item/weapon icon, character portrait, Q-chibi, or combat animation:
- **Load and follow the workspace skill**: [.agents/skills/lingshu-pixel-art/SKILL.md](.agents/skills/lingshu-pixel-art/SKILL.md).
- **Read the developer reference**: [docs/PIXEL_ART_TOOLCHAIN.md](docs/PIXEL_ART_TOOLCHAIN.md).
- **Use `js/pixelKernel.js`** (exact 8 exports: `PALETTES`, `MAT`, `ramp`, `PixelSurface`, `createSurface`, `makeHdSprite`, `applySelOutRGBA`, `blitSurfaceToCanvas`) instead of raw `ctx.fillRect` + flat black outlines.
- **Core invariants**:
  - **Texel Density Charter**: `1 tile = 32 world px = 64x64 art px` (`hdScale = 2`), `icon32 = 32x32` (`drawW = 16, drawH = 16`), in-game Q-chibis `64x80` (`drawW = 32, drawH = 40`), portraits `128x128`.
  - **Lighting**: Unified top-left global light vector `(-0.6, -0.7)`; zero pillow shading.
  - **Material & Icon Rules**: `MAT` 1-byte bitmask (`SOLID`, `EMISSIVE`, `SPARKLE`, `NO_OUTLINE`, `ORGANIC`, `CRYSTAL`, `METAL`, `DITHER`, `STAMP_LOCK`). `icon32` sprites live in `bank.items` (including tiered `tool_{pick,axe,hoe}_t0..t3`, never SVG chrome `uiIcons.js`), use `Part-AO = 0` and `Rim = 0`, keep a 1px `[1..30]` margin, and **never** emit `_emissiveCanvas`.
  - **Night Emissive & Snapping**: Sparse `_emissiveCanvas` renders **above** `lightCanvas` / `screenContainer` using `source-over` / `normal` blend (`alpha <= 0.92`, never additive `'lighter'`). Keep `roundPixels: false` in `js/gpuRenderer.js` and snap camera by `1 / (zoom * dpr)`.
  - **4-Direction Characters**: East/West use 1-eye `横颜` (Sokumen) side profiles with authentic right-over-left (`交领右衽`) Hanfu handedness, parallel 3D ears/horns/wings, and never lazy `flipX()`.
- **Mandatory visual QA loop**:
  ```powershell
  node tools/pixel_workbench.mjs --lint "<cat:glob>" --strict
  node tools/pixel_workbench.mjs --grid "<cat:key>" --at 32,20 --radius 6
  node tools/pixel_workbench.mjs --sheet "<cat:glob>" --out qa_shots/preview_4x.png --scale 4 --bg day,night,checker --emissive
  ```
  Always inspect the generated `4x` Day/Night contact sheet before declaring visual work done.

---

## 3. Unified Solo+Multiplayer Authority & Netcode Sync (Mandatory for Gameplay & Coop Work)
Whenever you add or modify gameplay mutations, shared colony/economy systems, inventory transactions, ground loot/gifts, remote teammate rendering, room server logic, or co-op endgame modes:
- **Load and follow the workspace skill**: [.agents/skills/lingshu-netcode-sync/SKILL.md](.agents/skills/lingshu-netcode-sync/SKILL.md).
- **Read the developer reference**: [docs/MULTIPLAYER_AUTHORITY_ARCHITECTURE.md](docs/MULTIPLAYER_AUTHORITY_ARCHITECTURE.md).
- **Use `js/netAuthority.js` & `CoreRegistry` (Tier-0 Leaf DAG Rule)**:
  - Gameplay modules MUST import ONLY `js/coreRegistry.js` (`registerNetCommand`, `registerSyncChannel`, `dispatchNetCommand`) and **NEVER** statically import `js/multiplayer.js` or `js/netAuthority.js`.
  - Keep raw domain `host_only` guards intact for direct `{ isHost: false }` unit tests while routing interactive UI/input actions through `CoreRegistry.dispatchNetCommand` / `NetAuthority.dispatchCommand`.
- **Core invariants**:
  - **4 Split-Wallet Conservation Rules**: Guest escrow for world inputs (`prepareGuestEscrow`), Host isolated-wallet batch export (`grantedBatches`) for collect/harvest, actor-local `isolatePlayer` + `applyAck` for consumables/buffs, and atomic Host decrement (`processedRpcIds`) for Shared Treasury & server-arbitrated single-winner `coop_drop_claim`.
  - **Host Migration & Save Isolation**: Preserve `game._coopSaveIsolated = true` across Guest-to-Host promotion so solo saves are never overwritten; gate simulation authority via `NetAuthority.isAuthoritativeHost(game)`; never hydrate `host_snapshot` via `game._applySaveData`.
  - **Visual & Endgame Parity**: Sync compact 12-field `ap` on join/change-only, draw 4-dir `64x80` chibis without `ctx.scale(-1, 1)` + `CombatAnim` rig triggers, and keep `realm_*` (6-floor) and `space_*` (360-degree dual-role) settlements participant-scoped and once-only.

---

## 4. Extensible Developer Workbench (`F9` / `js/devconsole.js` v4.0 + `js/devBotPeer.js`)
- **Architecture & Extension Hooks (Tier-0 Leaf DAG)**: `js/devconsole.js` v4.0 provides a 6-tab developer workbench (`F9` / `Ctrl+Shift+D`, works even from the Title Screen) with 12 canonical stage presets (`S0_opening`..`S11_space_armada_apex`), 5 canvas debug overlays (`tile_grid`, `hitbox_ai`, `mountain_room`, `power_logistics`, `night_emissive`), and deterministic Bug Repro Bundle export/import (`exportDevReproBundle` / `importDevReproBundle`). Gameplay modules and Workshop Mods register custom stages, actions, and overlays declaratively via Tier-0 `CoreRegistry.registerDevPreset`, `CoreRegistry.registerDevAction`, and `CoreRegistry.registerDevOverlay` (import ONLY `js/coreRegistry.js`, never `js/devconsole.js`).
- **Single-Screen Co-op QA**: Use `js/devBotPeer.js` (`spawnDevBotPeer`, 6 live behaviors in `DEV_BOT_MODES`, `simulateHostDisconnectMigration`, `removeAllDevBots`) to exercise real WebSocket Protocol v3.5.0 teammates and Host migration from a single screen.
- **Zero Plaintext Passwords in Frontend JS**: NEVER hardcode plaintext developer passwords or default keys in `js/devconsole.js`, `js/devBotPeer.js`, or any frontend file. Local direct loopback auto-unlocks via `GET /api/dev/status`, while remote/proxied sessions authenticate server-side via `POST /api/dev/auth` against `LINGSHU_ADMIN_KEY` (rate-limited after 6 failures per 60s).

---

## 5. Purity Redlines & Pre-Commit Verification Gate
- **Zero Emojis**: Never write Unicode pictographic emojis (`/\p{Extended_Pictographic}/u`, including stars, fire, warning, check, or cross symbols) in `js/`, `css/`, `index.html`, `types/`, `tools/`, `docs/`, or `.agents/`. Use plain text (`[PASS]`, `[FAIL]`) or geometric glyphs (`◆`, `◇`).
- **Zero External Game/Software Names**: Never mention third-party commercial game titles, proprietary engines, or external art tools in runtime code, comments, tests, or documentation.
- **Required verification before committing**:
  ```powershell
  node scripts/sync_manifest.mjs --check
  node tests/verify_architecture_foundation.mjs
  node tests/verify_pixel_toolchain.mjs
  node tests/verify_multiplayer_authority.mjs
  node tests/verify_dev_workbench.mjs
  node tests/verify_v360_fusion.mjs
  node tests/verify_v600_full_overhaul.mjs
  ```
