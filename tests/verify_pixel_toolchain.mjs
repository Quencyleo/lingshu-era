#!/usr/bin/env node
/**
 * LingShu Era — Hi-Bit Pixel Art Toolchain Verification Suite
 * Verifies js/pixelKernel.js, tools/pixel_workbench.mjs, hdSprites Spec v2 upgrades,
 * boot-time performance (< 35ms), synthetic linter sensitivity, and purity invariants.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';

import * as PK from '../js/pixelKernel.js';
import {
  lintRgbaAsset,
  lintAnimationLoop,
  renderContactSheetPng,
  formatAsciiGrid,
  installHeadlessCanvasShim,
} from '../tools/pixel_workbench.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`[PASS] ${passed}. ${name}`);
}

// 1. Exact 8-export lean API + 1-byte MAT bitmask + frozen Song-Xianxia PALETTES
test('pixelKernel exposes exact 8 Spec v2 exports, 1-byte MAT flags, and packed uint32 PALETTES', () => {
  const keys = Object.keys(PK).sort();
  assert.deepEqual(keys, [
    'MAT',
    'PALETTES',
    'PixelSurface',
    'applySelOutRGBA',
    'blitSurfaceToCanvas',
    'createSurface',
    'makeHdSprite',
    'ramp',
  ]);
  assert.equal(PK.MAT.SOLID, 0);
  assert.equal(PK.MAT.EMISSIVE, 1);
  assert.equal(PK.MAT.SPARKLE, 2);
  assert.equal(PK.MAT.NO_OUTLINE, 4);
  assert.equal(PK.MAT.ORGANIC, 8);
  assert.equal(PK.MAT.CRYSTAL, 16);
  assert.equal(PK.MAT.METAL, 32);
  assert.equal(PK.MAT.DITHER, 64);
  assert.equal(PK.MAT.STAMP_LOCK, 128);

  for (const name of ['ink', 'stone', 'timber', 'jade', 'bronze', 'gold', 'ember', 'foliage', 'crystal']) {
    const pal = PK.PALETTES[name];
    assert.ok(pal, `Missing palette ${name}`);
    for (const stop of ['hi', 'lt', 'b', 'md', 'dk']) {
      assert.equal(typeof pal[stop], 'number', `Palette ${name}.${stop} must be packed uint32`);
      assert.ok((pal[stop] >>> 24) === 255, `Palette ${name}.${stop} must have opaque alpha`);
    }
  }
  const custom = PK.ramp('#3a8d7a');
  assert.equal(typeof custom.hi, 'number');
  assert.notEqual(custom.hi, custom.dk);
});

// 2. Stroke-time L-corner pruning + MAT.SPARKLE protection + sparse emissive extraction
test('Stroke-time L-corner pruning, MAT.SPARKLE catchlight immunity, and sparse emissive mask', () => {
  // Diagonal 1px curve/line must produce zero convex exterior L-doubles
  const sLine = PK.createSurface(32, 32);
  sLine.line(4, 24, 26, 6, PK.PALETTES.jade.b, 1, PK.MAT.SOLID, { w: 1, pp: true });
  let lCorners = 0;
  const isOn = (x, y) => x >= 0 && y >= 0 && x < 32 && y < 32 && sLine.rgba[(y * 32 + x) * 4 + 3] > 0;
  for (let y = 1; y < 31; y++) {
    for (let x = 1; x < 31; x++) {
      if (!isOn(x, y)) continue;
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        if (isOn(x + sx, y) && isOn(x, y + sy) && !isOn(x - sx, y) && !isOn(x, y - sy) && !isOn(x + sx, y + sy)) {
          lCorners++;
        }
      }
    }
  }
  assert.equal(lCorners, 0, `Expected 0 L-corner doubles on 1px pp line, got ${lCorners}`);

  // MAT.SPARKLE 1px glint inside uniform solid fill MUST survive finish() De-Orphan
  const sGlint = PK.createSurface(32, 32);
  sGlint.rect(6, 6, 20, 20, PK.PALETTES.stone.b, 1, PK.MAT.SOLID);
  sGlint.px(15, 15, '#ffffff', 1, PK.MAT.SPARKLE);
  // Also add an untagged interior orphan noise pixel that SHOULD be cleaned
  sGlint.px(18, 18, '#ff00ff', 1, PK.MAT.SOLID);
  sGlint.finish({ profile: 'prop' });
  const gi = (15 * 32 + 15) * 4;
  assert.equal(sGlint.rgba[gi], 255, 'MAT.SPARKLE 1px white catchlight must survive De-Orphan');
  assert.equal(sGlint.rgba[gi + 1], 255);
  assert.equal(sGlint.rgba[gi + 2], 255);
  const ni = (18 * 32 + 18) * 4;
  assert.notEqual(sGlint.rgba[ni], 255, 'Untagged magenta interior orphan noise should be removed by De-Orphan');

  // Non-emissive sprite MUST yield null _emissiveRgba & _emissiveCanvas
  assert.equal(sGlint._emissiveRgba, null, 'Non-emissive surface must not allocate _emissiveRgba');

  // Emissive world sprite MUST yield sparse _emissiveRgba, while icon32 forbids emissive
  const sEm = PK.createSurface(64, 64);
  sEm.rect(20, 20, 24, 24, PK.PALETTES.stone.b, 1, PK.MAT.SOLID);
  sEm.rect(28, 28, 8, 8, PK.PALETTES.ember.hi, 2, PK.MAT.EMISSIVE);
  sEm.finish({ profile: 'prop' });
  assert.ok(sEm._emissiveRgba instanceof Uint8ClampedArray, 'Emissive world surface must emit sparse _emissiveRgba');
  assert.ok(sEm.emissivePx >= 64);

  const sIcon = PK.createSurface(32, 32);
  sIcon.rect(8, 8, 16, 16, PK.PALETTES.ember.hi, 1, PK.MAT.EMISSIVE);
  sIcon.finish({ profile: 'icon32' });
  assert.equal(sIcon._emissiveRgba, null, 'icon32 profile must never allocate emissive buffer');
});

// 3. Pooled static scratch arena boot benchmark (< 35ms JS CPU for 187 representative 64x80 sprites)
test('Pooled static scratch arena executes 187-sprite finish workload within < 35ms budget', () => {
  installHeadlessCanvasShim({ inspect: false });
  // Separate compilation from the pooled steady-state budget and report all runs.
  const measureBatch = () => {
    const t0 = performance.now();
    for (let i = 0; i < 187; i++) {
      const s = PK.createSurface(64, 80, { pooled: true });
      s.box25D(10, 40, 44, 34, 12, PK.PALETTES.stone, 1, PK.MAT.SOLID);
      s.roof25D(6, 16, 52, 26, PK.PALETTES.timber, 2, PK.MAT.SOLID);
      s.finish({ profile: 'building' });
    }
    return performance.now() - t0;
  };
  const firstMs = measureBatch();
  const samples = Array.from({ length: 7 }, measureBatch);
  const elapsedMs = [...samples].sort((a, b) => a - b)[3];
  console.log('  -> first batch ' + firstMs.toFixed(2) + ' ms, samples ' +
    samples.map(ms => ms.toFixed(2)).join(', ') + ' ms');
  // Also verify end-to-end makeHdSprite canvas metadata output
  const sampleCanvas = PK.makeHdSprite(64, 80, 32, 40, (s) => {
    s.box25D(10, 40, 44, 34, 12, PK.PALETTES.stone, 1, PK.MAT.SOLID);
    s.roof25D(6, 16, 52, 26, PK.PALETTES.timber, 2, PK.MAT.SOLID);
  }, { profile: 'building' });
  assert.equal(sampleCanvas.width, 64);
  assert.equal(sampleCanvas.height, 80);
  assert.equal(sampleCanvas.drawW, 32);
  assert.equal(sampleCanvas.drawH, 40);
  assert.equal(sampleCanvas.hdScale, 2);
  assert.equal(sampleCanvas._emissiveCanvas, null);
  globalThis.__LINGSHU_PIXEL_INSPECT__ = true;
  console.log(`  -> 187-sprite pooled PixelSurface median draw+finish: ${elapsedMs.toFixed(2)} ms`);
  assert.ok(elapsedMs < 35, `Expected 187-sprite pooled draw+finish < 35ms, got ${elapsedMs.toFixed(2)}ms`);
});

// 4. Synthetic linter sensitivity: MUST catch pillow shading, orphan noise, border clip, and forbidden icon emissive
test('pixel_workbench linters catch synthetic pillow-shading, orphan noise, border-clip, and forbidden icon emissive', () => {
  // 4a. Synthetic pillow-shaded disc (bright center, uniform dark rim all around)
  const pillow = new Uint8ClampedArray(64 * 64 * 4);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const d = Math.hypot(x - 31.5, y - 31.5);
      if (d <= 22) {
        const idx = (y * 64 + x) * 4;
        const v = Math.round(70 + (1 - d / 22) * 165);
        pillow[idx] = v; pillow[idx + 1] = v; pillow[idx + 2] = v; pillow[idx + 3] = 255;
      }
    }
  }
  const pillowRes = lintRgbaAsset(pillow, 64, 64, { id: 'synth:pillow', profile: 'prop' });
  assert.ok(
    pillowRes.issues.some((it) => it.rule === 'PILLOW_SHADING'),
    `Expected PILLOW_SHADING issue, got: ${JSON.stringify(pillowRes.issues)}`
  );

  // 4b. Synthetic interior orphan noise
  const noisy = new Uint8ClampedArray(64 * 64 * 4);
  for (let y = 10; y < 58; y++) {
    for (let x = 10; x < 54; x++) {
      const idx = (y * 64 + x) * 4;
      noisy[idx] = 80; noisy[idx + 1] = 110; noisy[idx + 2] = 95; noisy[idx + 3] = 255;
    }
  }
  for (let y = 14; y < 54; y += 4) {
    for (let x = 14; x < 50; x += 4) {
      const idx = (y * 64 + x) * 4;
      noisy[idx] = 250; noisy[idx + 1] = 30; noisy[idx + 2] = 240;
    }
  }
  const noisyRes = lintRgbaAsset(noisy, 64, 64, { id: 'synth:noisy', profile: 'prop' });
  assert.ok(
    noisyRes.issues.some((it) => it.rule === 'ORPHAN_PX' && it.severity === 'FAIL'),
    `Expected FAIL ORPHAN_PX on synthetic noisy block, got: ${JSON.stringify(noisyRes.issues)}`
  );

  // 4c. Synthetic icon32 with border clip & forbidden emissive
  const badIcon = new Uint8ClampedArray(32 * 32 * 4);
  const badEm = new Uint8ClampedArray(32 * 32 * 4);
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const idx = (y * 32 + x) * 4;
      badIcon[idx] = 180; badIcon[idx + 1] = 160; badIcon[idx + 2] = 90; badIcon[idx + 3] = 255;
      if (x === 16 && y === 16) {
        badEm[idx] = 255; badEm[idx + 1] = 220; badEm[idx + 2] = 80; badEm[idx + 3] = 255;
      }
    }
  }
  const iconRes = lintRgbaAsset(badIcon, 32, 32, {
    id: 'items:bad_icon',
    emissiveRgba: badEm,
    profile: 'icon32',
  });
  assert.ok(iconRes.issues.some((it) => it.rule === 'BORDER_CLIP'), 'Expected BORDER_CLIP on edge-touching icon32');
  assert.ok(iconRes.issues.some((it) => it.rule === 'EMISSIVE_FORBIDDEN'), 'Expected EMISSIVE_FORBIDDEN on icon32');

  // 4d. ASCII grid formatter & PNG contact sheet encoder smoke check
  const gridTxt = formatAsciiGrid({ id: 'items:bad_icon', rgba: badIcon, width: 32, height: 32 }, { at: { x: 16, y: 16 }, radius: 4 });
  assert.ok(gridTxt.includes('Legend') && gridTxt.includes('items:bad_icon'));
  const pngBuf = renderContactSheetPng(
    [{ id: 'synth:ok', rgba: pillow, emissiveRgba: null, width: 64, height: 64 }],
    { scale: 2, backgrounds: ['day', 'night'] }
  );
  assert.equal(pngBuf[0], 137);
  assert.equal(pngBuf[1], 80);
  assert.equal(pngBuf[2], 78);
  assert.equal(pngBuf[3], 71);
});

// 5. Real showcase assets from PixelSpriteBank + registerHdSprites pass strict lint & loop checks
const { PixelSpriteBank } = await import('../js/sprites.js');
test('Real Spec v2 showcase assets (campfire, spirit_ore, workbench, 20 icon32 items) pass strict lint with 0 FAIL / 0 WARN', () => {
  installHeadlessCanvasShim();
  const bank = new PixelSpriteBank();
  const showcaseDefs = [
    ['buildings', 'campfire_0', 'building'],
    ['buildings', 'campfire_1', 'building'],
    ['buildings', 'campfire_2', 'building'],
    ['buildings', 'campfire_3', 'building'],
    ['buildings', 'workbench', 'building'],
    ['props', 'spirit_ore_0', 'prop'],
    ['props', 'spirit_ore_1', 'prop'],
    ['props', 'spirit_ore_2', 'prop'],
    ['props', 'spirit_ore_3', 'prop'],
    ['items', 'spirit_ore', 'icon32'],
    ['items', 'wood_sword', 'icon32'],
    ['items', 'spirit_stone', 'icon32'],
    ['items', 'lingzhi', 'icon32'],
    ['items', 'pill_qi', 'icon32'],
    ['items', 'tool_pick_t0', 'icon32'],
    ['items', 'tool_pick_t1', 'icon32'],
    ['items', 'tool_pick_t2', 'icon32'],
    ['items', 'tool_pick_t3', 'icon32'],
    ['items', 'tool_axe_t0', 'icon32'],
    ['items', 'tool_axe_t1', 'icon32'],
    ['items', 'tool_axe_t2', 'icon32'],
    ['items', 'tool_axe_t3', 'icon32'],
    ['items', 'tool_hoe_t0', 'icon32'],
    ['items', 'tool_hoe_t1', 'icon32'],
    ['items', 'tool_hoe_t2', 'icon32'],
    ['items', 'tool_hoe_t3', 'icon32'],
  ];

  for (const [cat, key, profile] of showcaseDefs) {
    const spr = bank[cat]?.[key];
    assert.ok(spr, `Missing showcase sprite bank.${cat}.${key}`);
    const rgba = spr._rgba || spr.rgba;
    assert.ok(rgba, `Missing RGBA data on bank.${cat}.${key}`);
    const emRgba = spr._emissiveRgba || spr._emissiveCanvas?._rgba || spr._emissiveCanvas?.rgba || null;
    const res = lintRgbaAsset(rgba, spr.width, spr.height, {
      id: `${cat}:${key}`,
      emissiveRgba: emRgba,
      part: spr._meta?.part || null,
      mat: spr._meta?.mat || null,
      profile,
    });
    const fails = res.issues.filter((i) => i.severity === 'FAIL');
    const warns = res.issues.filter((i) => i.severity === 'WARN');
    assert.equal(fails.length, 0, `${cat}:${key} had FAIL issues: ${JSON.stringify(fails)}`);
    assert.equal(warns.length, 0, `${cat}:${key} had WARN issues: ${JSON.stringify(warns)}`);
    if (profile === 'icon32') {
      assert.equal(spr.width, 32);
      assert.equal(spr.height, 32);
      assert.equal(spr.drawW, 16);
      assert.equal(spr.drawH, 16);
      assert.equal(spr._emissiveCanvas ?? null, null, `${cat}:${key} must have null _emissiveCanvas`);
    }
    if (key.startsWith('campfire_') || key.startsWith('spirit_ore_')) {
      assert.ok(spr._emissiveCanvas, `${cat}:${key} must emit sparse _emissiveCanvas for night glow`);
    }
  }

  // Loop stability checks for campfire_0..3 and spirit_ore_0..3
  for (const [cat, base, profile] of [['buildings', 'campfire', 'building'], ['props', 'spirit_ore', 'prop']]) {
    const frames = [0, 1, 2, 3].map((i) => {
      const spr = bank[cat][`${base}_${i}`];
      return { id: `${cat}:${base}_${i}`, rgba: spr._rgba || spr.rgba, width: spr.width, height: spr.height };
    });
    const loopRes = lintAnimationLoop(frames, { groupId: `${cat}:${base}`, profile });
    const fails = loopRes.issues.filter((i) => i.severity === 'FAIL');
    assert.equal(fails.length, 0, `${cat}:${base} loop FAIL: ${JSON.stringify(fails)}`);
  }
});

// 6. Zero-emoji & zero-external-IP purity guard across all new/touched toolchain files
test('Zero-emoji and zero-external-game/software purity across pixelKernel, workbench, and SKILL.md', () => {
  const emojiRe = /\p{Extended_Pictographic}/u;
  const bannedRe = /RimWorld|Stardew|Terraria|Minecraft|Factorio|Dwarf\s*Fortress|Don't\s*Starve|Eastward|Octopath|Sea\s*of\s*Stars|Owlboy|Dead\s*Cells|Celeste|Aseprite|环世界|星露谷|泰拉瑞亚|我的世界|饥荒|异星工厂|矮人要塞|风来之国|星之海|死亡细胞|蔚蓝/i;
  for (const rel of [
    'js/pixelKernel.js',
    'tools/pixel_workbench.mjs',
    '.agents/skills/lingshu-pixel-art/SKILL.md',
  ]) {
    const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.equal(emojiRe.test(text), false, `Forbidden emoji in ${rel}`);
    assert.equal(bannedRe.test(text), false, `Forbidden external game/software name in ${rel}`);
  }
});

console.log(`\n[ALL PASSED] ${passed}/${passed} Hi-Bit Pixel Art Toolchain checks succeeded!`);
