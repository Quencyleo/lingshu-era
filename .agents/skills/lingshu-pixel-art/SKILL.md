---
name: lingshu-pixel-art
description: Author, refine, lint, and visually inspect Hi-Bit pixel art assets (buildings, props, tiles, 32x32 item icons, 4-direction chibi characters, portraits, and emissive masks) in lingshu-era using js/pixelKernel.js and tools/pixel_workbench.mjs.
---

# Lingshu Era Hi-Bit Pixel Art Engineering Handbook

Use this skill whenever creating, upgrading, debugging, or reviewing procedural pixel sprites, animations, tiles, item icons, character appearances, or pixel lighting in `lingshu-era`.

## 1. Texel Density, Canvas Dimensions & Lighting Charter

Maintain uniform 2x Hi-Bit texel density (`hdScale = 2`) across the world and never mix blurry interpolation with pixel art (`imageSmoothingEnabled = false`):

| Asset Class | Art Canvas (px) | World Draw (`drawW x drawH`) | `hdScale` | Grounding / Margin Rule |
|---|---|---|---|---|
| Seamless terrain tile (`tiles:*`) | `64x64` (or legacy `32x32`) | `32x32` | `2` | `100%` opaque, `botPad === 0`, `MAT.NO_OUTLINE` |
| Standard building (`buildings:*`) | `64x68` .. `128x152` (up to `192x224` 3x3) | `pxW/2 x pxH/2` | `2` | `botPad` in `[1..4]`; tall structures protrude `12..18` world px upward |
| Props / crops / ores (`props:*`, `crops:*`) | `64x64` .. `96x128` | `pxW/2 x pxH/2` | `2` | `botPad` in `[2..8]`, bottom-4-row center within `+/-4.0px` of midline |
| Gameplay item icon (`items:*`, `icon32`) | `32x32` | `16x16` | `2` | Mandatory 1px margin `[1..30]`, ZERO Part-AO, ZERO emissive |
| 4-dir map chibi (`chibi:*`) | `64x80` | `32x40` | `2` | `botPad` in `[2..8]` (reference = `5`), bottom-4-row centered |
| Dialogue portrait (`portrait:*`) | `128x128` | `64x64` | `2` | Framed bust with Bayer ink backdrop |

### Unified Lighting & Zero-Jitter Snapping Law
- **Key Light Vector**: All non-tile, non-emissive assets share one top-left key light `(-0.6, -0.7)` (normalized `(-0.6508, -0.7593)`). Avoid pillow shading (bright center ringed symmetrically by dark edges).
- **Keep `roundPixels: false`** in `js/gpuRenderer.js`: enabling `roundPixels` shears rotated quads and snaps `(0.5, 0.5)` centered sprites onto half-pixels under fractional zoom, triggering `NEAREST` column/row flicker.
- **Camera Quantization (`1 / (zoom * dpr)`)**: Snap camera coordinates to device-pixel steps in `js/gpuRenderer.js` (`Math.round(cam * zoom * dpr) / (zoom * dpr)`) and use a single unified `ctx.setTransform(eff, 0, 0, eff, ...)` in `js/renderer.js` (`eff = zoom * dpr`). Keep `lightCanvas` zoom fallback synced to `DEFAULT_CAMERA_ZOOM`.
- **Sprite Origin Snap**: Snap unrotated `hdScale = 2` world sprites to `0.5` world-unit boundaries (`Math.round(v * 2) * 0.5`).

---

## 2. Song-Xianxia Material System, Hue-Shift & Night Emissive Law

### Hue-Shifted 5-Stop Ramps
Never shade by mixing straight toward black or white. Always shift shadows cool toward Song-ink violet-slate `#110c1e` and highlights warm toward parchment-gold `#fff2d6`:
- Built-in frozen `PALETTES`: `ink, stone, timber, terracotta, jade, bronze, gold, ember, foliage, water, ice, lacquer, crystal` (each has `{ hi, lt, b, md, dk }` pre-packed as little-endian `0xAABBGGRR` `uint32` ints).
- Custom materials: call `ramp(baseHex, opts?)`. All `PixelSurface` draw methods accept both packed `uint32` stops and `'#hex'` strings.

### 1-Byte `MAT` Bitmask & Material-Aware `finish()` Matrix
`PixelSurface` stores 3 tight typed arrays (`rgba`, `part`, `mat` — **no scalar `nz` buffer**). `MAT` uses all 8 bits of 1 byte:
- `SOLID = 0`, `EMISSIVE = 1`, `SPARKLE = 2`, `NO_OUTLINE = 4`, `ORGANIC = 8`, `CRYSTAL = 16`, `METAL = 32`, `DITHER = 64`, `STAMP_LOCK = 128`.

| Material / Profile | `Sel-Out` | `Part-AO` | `Rim / Anchor` | `De-Orphan` | `_emissiveCanvas` |
|---|---|---|---|---|---|
| `NO_OUTLINE` / `SPARKLE` | OFF (`a=0`) | `0` | `0` | Immune | NEVER |
| `EMISSIVE` | Chromatic ember `[153,27,27]` or cyan qi `[14,116,144]` (`a=165`), **zero black ink** | `0` | No BR shadow | Immune | YES (world only) |
| `CRYSTAL` | Saturated teal-indigo `[10,46,68]` (`a=230`), lighter at bright tips | `0.32` toward `[12,74,110]` | `+0.20` `#e0f2fe` facet rim | Interior guarded | Only pixels also tagged `EMISSIVE` |
| `SOLID` / `ORGANIC` / `METAL` (`>=64px`) | Song-ink `#110c1e` (top `a=240`, mid `a=245`, ground `a=252`) | Asymmetric 1px ONLY on `part[p] < part[q]` (`0.42` organic, `0.52` solid, `0.58` metal) | TL rim `0.14` (`0.24` metal), BR anchor `0.15` | Interior guarded | NEVER |
| `icon32` (`32x32` `bank.items`) | Crisp `mix(darken(rgb,0.62), [12,15,20], 0.52)` (`a=255`) | **`0.0` OFF** (prevents `12x12` mud!) | **`0.0` OFF** | Interior guarded | **FORBIDDEN (hard FAIL)** |

### Destructive Filter Guardrails
- **Stroke-Time ONLY L-Corner Pruning**: Prune redundant L-corners (`|x_{i+1}-x_{i-1}|===1 && |y_{i+1}-y_{i-1}|===1`) exclusively during 1px `line`/`curve` rasterization (`pp: true`). NEVER run post-pass L-corner pruning on composited canvases (it amputates eyelash hooks, rivets, and fine tips).
- **Guarded Interior-Only `De-Orphan`**: Runs FIRST in `finish()`, strictly on interior pixels (`all 4-neighbors alpha >= 160`), immune to `SPARKLE | EMISSIVE | DITHER | STAMP_LOCK` (`surf.stamp()` auto-ORs `MAT.STAMP_LOCK`).

### Chroma-Preserving Night Emissive Law & VRAM Budget
- **NEVER composite `_emissiveCanvas` with high-alpha additive `'lighter'` / `'add'`**: world light sources already punch `destination-out` cutouts in `lightCanvas`, so additive blending double-exposes RGB (`~1.86x`) and bleaches Song-gold and celadon-cyan into clipped whiteout.
- **Locked Night Blend**: Draw sparse `_emissiveCanvas` **ABOVE** `lightCanvas` (`js/renderer.js`, strictly before boss telegraphs and HUD) and **ABOVE** `screenContainer._ambientSprite` (`js/gpuRenderer.js` `emissiveWorldContainer`) using **`source-over` / `blendMode = 'normal'` at `alpha = Math.min(0.92, darkness * 1.18)`**. Inside cutouts `lerp(C, C, a) === C` (idempotent, zero blowout); outside cutouts it restores pure authored chroma.
- **Strict VRAM Cap**: `blitSurfaceToCanvas` sets `c._emissiveCanvas = null` whenever `emissivePx === 0`. Never allocate emissive canvases on `items:*` or `tiles:*`. Keep total self-luminous world frames `<= 32` (`<= 0.4 MB` VRAM; warning at `> 24`).

---

## 3. 4-Direction Character & Asset Bank Rules

### 4-Direction Character Standards (`js/characterAppearance.js`)
- **Sokumen Side Profile (`east` / `west`)**: Rounded 1:1 skull depth, single side-profile eye (never squeezing a second eye onto the bridge of the nose), anatomically centered ear, and smooth back-of-head taper to the neck.
- **True `交领右衽` Handedness**: On East and West views, the character's left lapel always overlaps the right lapel, and asymmetric worn accessories stay on their true anatomical side — never fake East/West by blindly mirroring asymmetric garments.
- **Parallel 3D Depth Offset**: Ears, horns, and ear-wings in side profile are drawn as parallel depth-offset pairs (far appendage shifted subtly forward-up behind the crown), never as flat opposing V-splits.

### Exact Sprite Bank Routing & Pitfalls (`js/sprites.js`, `js/hdSprites.js`)
- **`bank.items[id]` vs `js/uiIcons.js`**: All gameplay icons (hotbar, inventory, detail cards, conveyor belts, artisan bubbles, loot drops, drone carry, tool swings) read from **`bank.items[id]`** (`32x32`, `drawW=16, drawH=16, hdScale=2`). `js/uiIcons.js` is strictly `16x16` inline SVG HUD chrome and fallback UI icons.
- **Call-Order Protection**: `registerHdSprites(this)` runs BEFORE `registerArsenalSprites(this)` in `PixelSpriteBank._buildAll()`. Do not register colliding arsenal weapon keys inside `hdSprites.js` unless call order is intentionally coordinated.
- **Tiered Tool Rule**: `js/renderer.js` resolves swinging tools via `items[id + '_t' + tier] || items[id]`. Whenever upgrading pickaxes, axes, or hoes, update ALL tiers (`tool_{pick,axe,hoe}_t0..t3`) plus base aliases (`tool_pick`, `tool_axe`, `tool_hoe`).
- **Split World vs Item Keys**: Remember world props/buildings and inventory icons can occupy distinct keys (e.g., `bank.props.spirit_ore_0..3` + `bank.props.spirit_ore` vs `bank.items.spirit_ore`; `bank.buildings.campfire_0..3` + `bank.buildings.campfire`).

---

## 4. `js/pixelKernel.js` Quick Cookbook

Exact 8 exports (100% DOM-free core until `blitSurfaceToCanvas`):
1. `PALETTES`
2. `MAT`
3. `ramp(baseHex, opts?)`
4. `PixelSurface`
5. `createSurface(w, h, opts?)` (allocates owned buffers by default; `{ pooled: true }` opt-in)
6. `makeHdSprite(pxW, pxH, drawW, drawH, drawFn, finishOpts?)` (borrows static `256x256` scratch arena — zero per-sprite boot GC, `< 35ms` total boot budget)
7. `applySelOutRGBA(rgba, w, h, opts?)` (full `0..w-1, 0..h-1` border-safe Hue-Shifted Sel-Out for legacy `makeHdCanvas` upgrades)
8. `blitSurfaceToCanvas(surface, drawW, drawH)`

### Minimal Authoring Pattern
```js
import { PALETTES, MAT, ramp, makeHdSprite } from './pixelKernel.js';

const timber = PALETTES.timber;
const flame = PALETTES.ember;

bank.buildings.example_lantern = makeHdSprite(64, 68, 32, 34, (surf) => {
  // 1. Grounded plinth (part 1, botPad=2 -> bottom row y=65)
  surf.box25D(14, 52, 36, 14, 5, PALETTES.stone, 1, MAT.SOLID);
  // 2. Timber posts & eaves (part 2..3)
  surf.box25D(20, 28, 24, 24, 4, timber, 2, MAT.SOLID);
  surf.roof25D(10, 14, 44, 16, PALETTES.terracotta, 3, MAT.SOLID);
  // 3. Self-luminous core (part 4, MAT.EMISSIVE -> chromatic aura + sparse _emissiveCanvas)
  surf.disc(32, 40, 5, 6, flame.lt, 4, MAT.EMISSIVE);
  surf.disc(32, 39, 2.5, 3, flame.hi, 4, MAT.EMISSIVE);
  // 4. Pixel-perfect 1px accent stroke (stroke-time L-pruning enabled)
  surf.line(12, 29, 20, 21, PALETTES.gold.hi, 5, MAT.METAL, { w: 1, pp: true });
  // 5. Hand-crafted glyph stamp (auto-tagged MAT.STAMP_LOCK, immune to De-Orphan)
  surf.stamp(['.g.', 'gGg', '.g.'], { g: PALETTES.gold.b, G: PALETTES.gold.hi }, 30, 56, 6, MAT.METAL);
}, { profile: 'building' });
```
- For foliage clusters, call `surf.canopy(clusters, PALETTES.foliage, partId, MAT.ORGANIC)` instead of noisy single-pixel radial confetti loops.
- For `icon32`, pass `makeHdSprite(32, 32, 16, 16, drawFn, { profile: 'icon32' })`, stay strictly inside `[1..30]x[1..30]`, and never paint `MAT.EMISSIVE`.

---

## 5. Mandatory Verification Loop

Run these exact steps after EVERY pixel-art authoring or editing pass:

1. **Discover exact bank keys**:
   ```powershell
   node tools/pixel_workbench.mjs --list "buildings:campfire*,props:spirit_ore*,items:tool_*"
   ```
2. **Run strict mechanical lint** (`ORPHAN_PX`, `L_CORNER`, `LIGHT_DIR`, `PILLOW_SHADING`, `BASELINE`, `BORDER_CLIP`, `LOOP_COG`, `EMISSIVE_FORBIDDEN`, `EMISSIVE_BUDGET`):
   ```powershell
   node tools/pixel_workbench.mjs --lint "buildings:campfire*,buildings:workbench,props:spirit_ore*,items:spirit_ore" --strict
   ```
3. **Surgical coordinate inspection** — paste any `(x,y)` reported by `--lint` directly into `--grid --at x,y --radius 6 --mark`:
   ```powershell
   node tools/pixel_workbench.mjs --grid buildings:workbench --at 31,60 --radius 6 --mark
   node tools/pixel_workbench.mjs --grid props:spirit_ore_0 --at 32,34 --radius 6 --layer mat
   ```
4. **4x Contact Sheet Visual Inspection** — render into `qa_shots/` (gitignored) across Day meadow (`#517a54`), Night shroud (`rgba(10,19,36,0.74)` + `source-over` `alpha=0.92` emissive), and Alpha checkerboard, then visually inspect the generated PNG:
   ```powershell
   node tools/pixel_workbench.mjs --sheet "buildings:campfire*,buildings:workbench,props:spirit_ore*,items:wood_sword,items:tool_pick_t0" --out qa_shots/pixel_review.png --scale 4 --bg day,night,checker --emissive
   ```
5. **Manifest & Purity Check** (mandatory whenever adding/renaming any `js/*.js` module):
   ```powershell
   node scripts/sync_manifest.mjs --check
   ```
6. **Live Browser Verification**: Verify zero console errors, crisp nearest-neighbor rendering at default & zoomed scales, clean night emissive chroma inside and outside light cutouts, and zero camera jitter.

---

## 6. Purity Redline (Zero-Emoji & Zero-External-IP)

- **ZERO Emojis**: Never emit any character matching `/\p{Extended_Pictographic}/u` in code, comments, logs, or docs. Use plain ASCII tags (`[PASS]`, `[WARN]`, `[FAIL]`) or geometric symbols (`◆`, `◇`).
- **ZERO External Game, Engine, or Software Names**: Never cite third-party games, engines, or art tools in comments, identifiers, docs, or skills. Use pure pixel-art engineering terminology exclusively: *Hi-Bit*, *Pixel-Perfect L-corner pruning*, *Hue-Shifted Cluster Shading*, *Sel-Out*, *Part-AO*, *Sokumen side profile*, and *Emissive Mask*.
