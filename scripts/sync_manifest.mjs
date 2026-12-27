#!/usr/bin/env node
/**
 * 灵枢纪元：万象宗门 — 单源模块清单与跨端构建同步/校验工具 (Zero External Dependencies)
 *
 * 解决双人并行开发每新增一个 js/*.js 模块必须手改 5 处白名单与版本号的合并冲突痛点：
 *   1. manifest.json             (coreJsModules / version / schemaVersion)
 *   2. server.py                 (CORE_JS_MODULES)
 *   3. desktop/package.json      (version + build.extraResources[game/js].filter + scripts["verify:assets"])
 *   4. desktop/main.js           (CORE_JS_MODULE_COUNT)
 *   5. deploy_cloudflare.ps1     ($CoreJs + /api/health coreJsCount & version)
 *   6. pack_server_release.ps1   ($ExpectedCoreJsModules)
 *   7. index.html                (?v=<assetVersion> 静态资源防缓存指纹)
 *
 * 用法：
 *   node scripts/sync_manifest.mjs                 # 自动扫描 js/*.js 并一键同步全部目标文件
 *   node scripts/sync_manifest.mjs --check         # CI / 提交前只读一致性强校验（有漂移则退出码 1）
 *   node scripts/sync_manifest.mjs --set-version 5.0.0
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ITEMS, ECONOMY_CRAFTED_ITEMS } from '../js/config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const VALID_MODULE_RE = /^\w+\.js$/;
const SEMVER_RE = /^\d+\.\d+\.\d+$/;

function parseArgs(argv) {
  const opts = { checkOnly: false, setVersion: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--check' || arg === '-c') {
      opts.checkOnly = true;
    } else if (arg === '--set-version') {
      const next = argv[i + 1];
      if (!next || !SEMVER_RE.test(next)) {
        throw new Error(`Invalid --set-version value "${next || ''}" (expected X.Y.Z)`);
      }
      opts.setVersion = next;
      i += 1;
    } else if (arg.startsWith('--set-version=')) {
      const val = arg.slice('--set-version='.length);
      if (!SEMVER_RE.test(val)) {
        throw new Error(`Invalid --set-version value "${val}" (expected X.Y.Z)`);
      }
      opts.setVersion = val;
    }
  }
  return opts;
}

function readUtf8(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function detectEol(text) {
  return text.includes('\r\n') ? '\r\n' : '\n';
}

function normalizeEol(text, eol) {
  return text.replace(/\r?\n/g, eol);
}

function writeIfChanged(relPath, nextContent) {
  const abs = path.join(ROOT, relPath);
  const prev = fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : '';
  if (prev === nextContent) return false;
  fs.writeFileSync(abs, nextContent, 'utf8');
  return true;
}

function discoverCoreJsModules() {
  const jsDir = path.join(ROOT, 'js');
  const entries = fs.readdirSync(jsDir, { withFileTypes: true });
  const modules = [];
  const invalid = [];
  for (const ent of entries) {
    if (!ent.isFile() || !ent.name.endsWith('.js')) continue;
    if (!VALID_MODULE_RE.test(ent.name)) {
      invalid.push(ent.name);
      continue;
    }
    modules.push(ent.name);
  }
  if (invalid.length > 0) {
    throw new Error(
      `Invalid JS filenames in js/ (must match /^\\w+\\.js$/ with no hyphens): ${invalid.join(', ')}`
    );
  }
  modules.sort();
  return modules;
}

function chunkList(items, perLine) {
  const rows = [];
  for (let i = 0; i < items.length; i += perLine) {
    rows.push(items.slice(i, i + perLine));
  }
  return rows;
}

function buildPythonCoreJsTuple(modules, eol) {
  const rows = chunkList(modules, 9).map(
    (row) => '    ' + row.map((m) => `"${m}"`).join(', ') + ','
  );
  return `CORE_JS_MODULES = (${eol}${rows.join(eol)}${eol})`;
}

// 客户端新增物品或合法的自产批次时，保存端也必须认识它们。
function syncPythonIds(raw, name, keys, eol) {
  const start = name + ' = frozenset((';
  const pos = raw.indexOf(start);
  const end = raw.indexOf(eol + '))', pos);
  if (pos < 0 || pos !== raw.lastIndexOf(start) || end < 0) throw new Error('Missing ID table ' + name);
  if (!keys.length || keys.some(id => !/^\w+$/.test(id))) throw new Error('Invalid IDs in ' + name);
  const rows = chunkList(keys, 6).map(row => '    ' + row.map(id => JSON.stringify(id)).join(', ') + ',');
  return raw.slice(0, pos) + start + eol + rows.join(eol) + raw.slice(end);
}

function buildPs1CompactCoreJs(modules, eol) {
  const rows = chunkList(modules, 9);
  const lines = rows.map((row, idx) => {
    const suffix = idx < rows.length - 1 ? ',' : '';
    return '    ' + row.map((m) => `"${m}"`).join(',') + suffix;
  });
  return `$CoreJs = @(${eol}${lines.join(eol)}${eol})`;
}

function buildPs1VerticalExpectedJs(modules, eol) {
  const lines = modules.map((m, idx) => `    "${m}"${idx < modules.length - 1 ? ',' : ''}`);
  return `$ExpectedCoreJsModules = @(${eol}${lines.join(eol)}${eol})`;
}

function buildVerifyAssetsScript(manifest) {
  const reqList = [
    '../index.html',
    ...manifest.cssFiles.map((f) => `../css/${f}`),
    ...manifest.coreJsModules.map((f) => `../js/${f}`),
    ...manifest.vendorJsModules.map((f) => `../js/${f}`),
  ];
  const reqLiteral = reqList.map((p) => `'${p}'`).join(',');
  const releaseTag = manifest.releaseLine ? `v${manifest.releaseLine}` : `v${manifest.version}`;
  return (
    `node -e "const fs=require('fs'),p=require('path');` +
    `const req=[${reqLiteral}];` +
    `const miss=req.filter(f=>!fs.existsSync(p.resolve(__dirname,f)));` +
    `if(miss.length){console.error('Missing assets:',miss);process.exit(1);}` +
    `console.log('[OK] All',req.length,'${releaseTag} Steam runtime assets (index + ${manifest.cssFiles.length} CSS + ${manifest.coreJsModules.length} JS modules + PixiJS v8 vendor) verified.');"`
  );
}

export function syncAllTargets(options = {}) {
  const checkOnly = Boolean(options.checkOnly);
  const modules = discoverCoreJsModules();

  const manifestRaw = readUtf8('manifest.json');
  const manifestEol = detectEol(manifestRaw);
  const manifest = JSON.parse(manifestRaw);

  if (options.setVersion) {
    manifest.version = options.setVersion;
  }
  const version = String(manifest.version || '5.0.0');
  if (!SEMVER_RE.test(version)) {
    throw new Error(`manifest.json version "${version}" is not valid X.Y.Z`);
  }
  const assetVersion = version.replaceAll('.', '');
  const schemaVersion = Number(manifest.schemaVersion) || 5;
  const cssFiles = Array.isArray(manifest.cssFiles) && manifest.cssFiles.length
    ? manifest.cssFiles
    : ['style.css', 'colony_hud.css'];
  const vendorJsModules = Array.isArray(manifest.vendorJsModules) && manifest.vendorJsModules.length
    ? manifest.vendorJsModules
    : ['vendor/pixi.min.mjs'];

  const nextManifestObj = {
    name: manifest.name || 'lingshu-era',
    productName: manifest.productName || 'LingShuEra',
    version,
    releaseLine: version,
    schemaVersion,
    cssFiles,
    vendorJsModules,
    coreJsModules: modules,
  };

  const drift = [];
  const modified = [];

  const applyOrCheck = (relPath, currentText, nextText, reason) => {
    if (currentText !== nextText) {
      if (checkOnly) {
        drift.push(`${relPath} (${reason})`);
      } else if (writeIfChanged(relPath, nextText)) {
        modified.push(relPath);
      }
    }
  };

  // 1. manifest.json
  const nextManifestText = normalizeEol(JSON.stringify(nextManifestObj, null, 2) + '\n', manifestEol);
  applyOrCheck('manifest.json', manifestRaw, nextManifestText, 'coreJsModules / version out of sync');

  // 2. server.py
  const serverRaw = readUtf8('server.py');
  const serverEol = detectEol(serverRaw);
  if (!/CORE_JS_MODULES\s*=\s*\([\s\S]*?\)/.test(serverRaw)) {
    throw new Error('Could not locate CORE_JS_MODULES tuple in server.py');
  }
  let nextServer = serverRaw.replace(
    /CORE_JS_MODULES\s*=\s*\([\s\S]*?\)/,
    buildPythonCoreJsTuple(modules, serverEol)
  ).replace(/("version": ")[0-9]+\.[0-9]+\.[0-9]+(",\s*\n\s*"coreJsCount")/, `$1${version}$2`);
  const goods = Object.keys(ITEMS).filter(id => ITEMS[id].cat !== 'currency').sort();
  nextServer = syncPythonIds(nextServer, '_VALID_NON_CURRENCY_ITEMS', goods, serverEol);
  nextServer = syncPythonIds(nextServer, '_VALID_RECIPE_OUTPUT_ITEMS', ECONOMY_CRAFTED_ITEMS, serverEol);
  // 联机礼物也先托管到主机，只有主机能发布掉落。两种房间后端使用同一权限表。
  const worker = readUtf8('coop_worker/src/index.js');
  const list = /const HOST_ONLY_ACTION_KINDS = new Set\(\[([\s\S]*?)\]\);/.exec(worker)?.[1];
  if (!list || !/^([\s,]*'\w+'[\s,]*)+$/.test(list)) throw new Error('Invalid host action table');
  const hostOnly = Array.from(list.matchAll(/'(\w+)'/g), m=>m[1]);
  nextServer = syncPythonIds(nextServer, '_COOP_HOST_ONLY_KINDS', hostOnly, serverEol);
  applyOrCheck('server.py', serverRaw, nextServer, 'module, economy or authority catalogue drift');

  // 3. desktop/package.json
  const pkgRaw = readUtf8('desktop/package.json');
  const pkgEol = detectEol(pkgRaw);
  const pkg = JSON.parse(pkgRaw);
  pkg.version = version;
  pkg.description = pkg.description.replace(/v\d+\.\d+\.\d+/, 'v' + version);
  const lockRaw = readUtf8('desktop/package-lock.json');
  const lock = JSON.parse(lockRaw);
  lock.version = version;
  lock.packages[''].version = version;
  const nextLock = normalizeEol(JSON.stringify(lock, null, 2) + '\n', detectEol(lockRaw));
  applyOrCheck('desktop/package-lock.json', lockRaw, nextLock, 'desktop lock version drift');
  pkg.scripts = pkg.scripts || {};
  pkg.scripts['verify:assets'] = buildVerifyAssetsScript(nextManifestObj);
  const jsExtra = pkg.build?.extraResources?.find((r) => r.to === 'game/js');
  if (!jsExtra || !Array.isArray(jsExtra.filter)) {
    throw new Error('Could not locate build.extraResources[to="game/js"] in desktop/package.json');
  }
  const nonCorePatterns = jsExtra.filter.filter((f) => !VALID_MODULE_RE.test(f));
  jsExtra.filter = [...modules, ...nonCorePatterns];
  const nextPkgText = normalizeEol(JSON.stringify(pkg, null, 2) + '\n', pkgEol);
  applyOrCheck('desktop/package.json', pkgRaw, nextPkgText, 'extraResources / verify:assets / version drift');

  // 4. desktop/main.js
  const mainRaw = readUtf8('desktop/main.js');
  if (!/const\s+CORE_JS_MODULE_COUNT\s*=\s*\d+;/.test(mainRaw)) {
    throw new Error('Could not locate CORE_JS_MODULE_COUNT in desktop/main.js');
  }
  const nextMain = mainRaw.replace(
    /const\s+CORE_JS_MODULE_COUNT\s*=\s*\d+;/,
    `const CORE_JS_MODULE_COUNT = ${modules.length};`
  );
  applyOrCheck('desktop/main.js', mainRaw, nextMain, 'CORE_JS_MODULE_COUNT drift');

  // 5. deploy_cloudflare.ps1
  const cfRaw = readUtf8('deploy_cloudflare.ps1');
  const cfEol = detectEol(cfRaw);
  if (!/\$CoreJs\s*=\s*@\([\s\S]*?\)/.test(cfRaw)) {
    throw new Error('Could not locate $CoreJs in deploy_cloudflare.ps1');
  }
  let nextCf = cfRaw.replace(
    /\$CoreJs\s*=\s*@\([\s\S]*?\)/,
    buildPs1CompactCoreJs(modules, cfEol)
  );
  const handler = normalizeEol(readUtf8('scripts/pages_api.mjs').trimEnd(), cfEol);
  nextCf = nextCf.replace(/(\$FuncContent = @")\r?\n[\s\S]*?\r?\n"@/, (_, head) => head + cfEol + handler + cfEol + '"@');
  nextCf = nextCf.replace(/Cache-Control: public, max-age=86400, stale-while-revalidate=604800/g,
    'Cache-Control: no-cache, must-revalidate');
  nextCf = nextCf.replace(
    /version:\s*'[^']+',\s*coreJsCount:\s*\d+,\s*vendorJsCount:\s*\d+,\s*schemaVersion:\s*\d+/,
    `version: '${version}', coreJsCount: ${modules.length}, vendorJsCount: ${vendorJsModules.length}, schemaVersion: ${schemaVersion}`
  );
  nextCf = nextCf.replace(
    /Cloudflare Pages project ready:\s*\d+\/\d+\s*JS modules/,
    `Cloudflare Pages project ready: ${modules.length}/${modules.length} JS modules`
  );
  applyOrCheck('deploy_cloudflare.ps1', cfRaw, nextCf, '$CoreJs / health metadata drift');

  // 6. pack_server_release.ps1
  const packRaw = readUtf8('pack_server_release.ps1');
  const packEol = detectEol(packRaw);
  if (!/\$ExpectedCoreJsModules\s*=\s*@\([\s\S]*?\)/.test(packRaw)) {
    throw new Error('Could not locate $ExpectedCoreJsModules in pack_server_release.ps1');
  }
  const nextPack = packRaw.replace(
    /\$ExpectedCoreJsModules\s*=\s*@\([\s\S]*?\)/,
    buildPs1VerticalExpectedJs(modules, packEol)
  );
  applyOrCheck('pack_server_release.ps1', packRaw, nextPack, '$ExpectedCoreJsModules drift');

  // 7. index.html (?v= asset version fingerprint)
  const indexRaw = readUtf8('index.html');
  const nextIndex = indexRaw.replace(
    /((?:href|src)="(?:css|js)\/[^"?]+\?v=)(\d+)(")/g,
    `$1${assetVersion}$3`
  );
  applyOrCheck('index.html', indexRaw, nextIndex, `?v=${assetVersion} asset version drift`);

  // Schema version invariant assertions
  const mainCheck = checkOnly ? mainRaw : nextMain;
  const gameRaw = readUtf8('js/game.js');
  if (!new RegExp(`MAX_SCHEMA_VERSION\\s*=\\s*${schemaVersion}\\b`).test(mainCheck)) {
    drift.push(`desktop/main.js (MAX_SCHEMA_VERSION != ${schemaVersion})`);
  }
  if (!new RegExp(`schemaVersion:\\s*${schemaVersion}\\b`).test(gameRaw)) {
    drift.push(`js/game.js (schemaVersion != ${schemaVersion})`);
  }

  return {
    ok: drift.length === 0,
    checkOnly,
    version,
    assetVersion,
    schemaVersion,
    moduleCount: modules.length,
    modules,
    modified,
    drift,
  };
}

const isCliEntry = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isCliEntry) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    const res = syncAllTargets(opts);
    if (!res.ok) {
      console.error('[FAIL] Manifest drift detected:');
      for (const d of res.drift) console.error('  - ' + d);
      console.error('Run `node scripts/sync_manifest.mjs` to synchronize all targets.');
      process.exit(1);
    }
    if (res.checkOnly) {
      console.log(
        `[OK] Manifest parity verified: ${res.moduleCount} core JS modules · version ${res.version} (?v=${res.assetVersion}) · Schema v${res.schemaVersion}`
      );
    } else {
      const changedTxt = res.modified.length ? `updated ${res.modified.join(', ')}` : 'already up to date';
      console.log(
        `[OK] Manifest synchronized (${changedTxt}): ${res.moduleCount} core JS modules · version ${res.version} (?v=${res.assetVersion}) · Schema v${res.schemaVersion}`
      );
    }
  } catch (err) {
    console.error('[ERROR] sync_manifest failed:', err.message);
    process.exit(1);
  }
}
