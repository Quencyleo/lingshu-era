'use strict';

/**
 * 灵枢纪元：万象宗门 (LingShu Era: Myriad Sect) v2.7.0
 * Electron Main Process + Embedded Local HTTP/Save/LLM Server + Dynamic Steamworks Bridge
 *
 * 核心特性：
 * - 100% 兼容全部 22 个前端 ES Module，无需 Python 运行时。
 * - 动态安全加载 steamworks.js（优先读环境变量 STEAM_APP_ID / steam_appid.txt / Steam 客户端注入）；
 *   装有 SDK 且 Steam 在线时激活 Overlay/成就/云存档；未安装或离线时零报错优雅降级本地模式。
 * - 发售级存档可靠性：fsync 刷盘 + 临时文件原子替换 + 自动滚动 .bak 备份 + 损坏自动恢复。
 * - 标准存档目录: app.getPath('userData')/saves (Windows: %APPDATA%\LingShuEra\saves)
 */

const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const { URL } = require('url');
const { app, BrowserWindow, Menu, ipcMain, screen, shell } = require('electron');

const PREFERRED_PORT = Number(process.env.LINGSHU_PORT) || 18765;
const MAX_BODY_BYTES = 32 * 1024 * 1024; // 32 MB，支持多周目与大世界存档
const LLM_TIMEOUT_MS = 20000;
const DEVTOOLS_REQUESTED = process.argv.includes('--devtools');

const ALLOWED_ROOT_FILES = new Set(['index.html', 'favicon.ico']);
const ALLOWED_STATIC_DIRS = new Set(['css', 'js', 'assets']);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
};

let mainWindow = null;
let localServer = null;
let activePort = 0;

// ============================================================================
// 动态安全加载 Steamworks SDK (steamworks.js)
// - 优先级: 环境变量 STEAM_APP_ID -> Steam 启动器注入 SteamAppId -> steam_appid.txt
// - 若未安装 steamworks.js 或 Steam 客户端离线，绝不抛错崩溃，平滑降级至本地存档
// ============================================================================
let steamClient = null;
const steamStatus = {
  enabled: false,
  sdkInstalled: false,
  overlayEnabled: false,
  cloudEnabled: false,
  appId: null,
  playerName: null,
  reason: 'not-initialized',
};

function parsePositiveInt(raw) {
  if (raw === undefined || raw === null) return null;
  const trimmed = String(raw).trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const num = Number(trimmed);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

function resolveSteamAppId() {
  const fromEnv =
    parsePositiveInt(process.env.STEAM_APP_ID) ||
    parsePositiveInt(process.env.SteamAppId) ||
    parsePositiveInt(process.env.SteamGameId);
  if (fromEnv) return { appId: fromEnv, source: 'env' };

  const searchDirs = [
    path.dirname(process.execPath),
    process.resourcesPath || '',
    __dirname,
    process.cwd(),
  ].filter(Boolean);

  for (const dir of searchDirs) {
    const candidate = path.join(dir, 'steam_appid.txt');
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        const text = fs.readFileSync(candidate, 'utf8');
        const parsed = parsePositiveInt(text);
        if (parsed) return { appId: parsed, source: candidate };
      }
    } catch (_) {
      // 忽略单个路径读取失败，继续检查下一个候选目录
    }
  }
  return { appId: null, source: 'none' };
}

function initSteamworksSafe() {
  let steamworks = null;
  try {
    steamworks = require('steamworks.js');
    steamStatus.sdkInstalled = true;
  } catch (err) {
    steamStatus.sdkInstalled = false;
    steamStatus.enabled = false;
    steamStatus.reason = 'steamworks.js 未安装（已自动启用纯本地桌面模式）';
    return;
  }

  const { appId, source } = resolveSteamAppId();
  steamStatus.appId = appId;

  try {
    // 若存在明确 AppID（环境变量或 steam_appid.txt）则显式传入；否则尝试由 Steam 启动器上下文初始化
    steamClient = appId ? steamworks.init(appId) : steamworks.init();
    steamStatus.enabled = Boolean(steamClient);
    steamStatus.playerName = steamClient?.localplayer?.getName?.() || null;
    steamStatus.cloudEnabled = Boolean(steamClient?.cloud);

    if (typeof steamworks.electronEnableSteamOverlay === 'function') {
      try {
        steamworks.electronEnableSteamOverlay();
        steamStatus.overlayEnabled = true;
      } catch (overlayErr) {
        steamStatus.overlayEnabled = false;
        console.warn('[Steamworks] 叠加层启用失败（不影响游戏本体）:', overlayErr.message);
      }
    }

    steamStatus.reason = `connected (${source})`;
    console.log(
      `[Steamworks] 初始化成功 | AppID=${appId || 'launcher'} | 玩家=${steamStatus.playerName || 'Unknown'} | Overlay=${steamStatus.overlayEnabled}`
    );
  } catch (err) {
    steamClient = null;
    steamStatus.enabled = false;
    steamStatus.cloudEnabled = false;
    steamStatus.playerName = null;
    steamStatus.reason = `Steam 未在线或初始化失败，已降级本地模式: ${err.message}`;
    console.warn('[Steamworks]', steamStatus.reason);
  }
}

// 在 app.whenReady 前尽早安全初始化（确保 electronEnableSteamOverlay 在窗口创建前挂载）
initSteamworksSafe();

// ============================================================================
// 游戏资源目录与存档可靠性（原子刷盘 + .bak 自动滚动备份 + 损坏自动恢复）
// ============================================================================

/**
 * 解析游戏前端静态资源目录：
 * - 打包后 (Steam / 安装版 / 便携版): <App>/resources/game
 * - 开发模式 (desktop/ 下 npm start): 上级项目根目录 (../)
 */
function resolveGameRoot() {
  const candidates = app.isPackaged
    ? [
        path.join(process.resourcesPath, 'game'),
        path.join(__dirname, 'game'),
        path.resolve(__dirname, '..'),
      ]
    : [
        path.resolve(__dirname, '..'),
        path.join(__dirname, 'game'),
      ];

  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'index.html'))) {
      return dir;
    }
  }
  return candidates[0];
}

/**
 * 获取并确保存档目录存在: <userData>/saves
 */
function ensureSavesDir() {
  const savesDir = path.join(app.getPath('userData'), 'saves');
  fs.mkdirSync(savesDir, { recursive: true });
  return savesDir;
}

/**
 * 清洗存档槽位名称，防止路径穿越
 */
function sanitizeSlot(rawSlot) {
  const cleaned = String(rawSlot || 'autosave').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  return cleaned || 'autosave';
}

/**
 * 严格校验《灵枢纪元》存档对象完整性（拒绝空对象 {} 或缺少 player / worlds.surface 的残缺档）
 */
function isValidLingShuSave(obj) {
  return Boolean(
    obj &&
    typeof obj === 'object' &&
    !Array.isArray(obj) &&
    obj.player &&
    typeof obj.player === 'object' &&
    !Array.isArray(obj.player) &&
    obj.worlds &&
    typeof obj.worlds === 'object' &&
    !Array.isArray(obj.worlds) &&
    obj.worlds.surface &&
    typeof obj.worlds.surface === 'object' &&
    !Array.isArray(obj.worlds.surface)
  );
}

/**
 * 校验存档 JSON 文本结构合法性（必须解析为通过 isValidLingShuSave 的完整存档）
 */
function parseValidSaveText(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) return null;
  try {
    const parsed = JSON.parse(rawText);
    return isValidLingShuSave(parsed) ? parsed : null;
  } catch (_) {
    return null;
  }
}

/**
 * 同步刷盘 + 原子替换写入（最大程度防止蓝屏/断电导致半截坏档）
 */
function atomicWriteTextFile(targetPath, textContent) {
  const dir = path.dirname(targetPath);
  const base = path.basename(targetPath);
  const tmpPath = path.join(dir, `.${base}.${process.pid}.${Date.now()}.tmp`);
  const buf = Buffer.from(textContent, 'utf8');

  let fd = null;
  try {
    fd = fs.openSync(tmpPath, 'w', 0o644);
    fs.writeSync(fd, buf, 0, buf.length, 0);
    try {
      fs.fsyncSync(fd);
    } catch (_) {
      // 某些虚拟文件系统不支持 fsync，忽略即可
    }
  } finally {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch (_) {}
    }
  }

  try {
    fs.renameSync(tmpPath, targetPath);
  } catch (renameErr) {
    // Windows 杀毒软件短暂锁文件导致 EPERM/EBUSY 时安全回退覆盖写入并清理临时文件
    fs.writeFileSync(targetPath, buf);
    try {
      fs.unlinkSync(tmpPath);
    } catch (_) {}
  }
}

/**
 * 可选：同步写入 Steam Cloud（当启用 steamworks.js 时自动生效）
 */
function syncSaveToSteamCloud(slot, jsonText) {
  if (!steamClient?.cloud) return false;
  try {
    return Boolean(steamClient.cloud.writeFile(`${slot}.json`, jsonText));
  } catch (err) {
    console.warn('[SteamCloud] 写入失败:', err.message);
    return false;
  }
}

/**
 * 可选：尝试从 Steam Cloud 拉取存档
 */
function readSaveFromSteamCloud(slot) {
  if (!steamClient?.cloud) return null;
  try {
    const filename = `${slot}.json`;
    if (steamClient.cloud.fileExists(filename)) {
      const content = steamClient.cloud.readFile(filename);
      return Buffer.isBuffer(content) ? content.toString('utf8') : String(content);
    }
  } catch (err) {
    console.warn('[SteamCloud] 读取失败:', err.message);
  }
  return null;
}

/**
 * 原子写入存档并在覆盖前把上一份有效主存档滚动备份为 <slot>.json.bak
 */
function writeSaveWithBackup(savesDir, slot, dataObj) {
  if (!isValidLingShuSave(dataObj)) {
    const err = new Error('Invalid LingShu save payload: missing required player or worlds.surface');
    err.statusCode = 400;
    throw err;
  }

  fs.mkdirSync(savesDir, { recursive: true });
  const jsonText = JSON.stringify(dataObj);
  if (Buffer.byteLength(jsonText, 'utf8') > MAX_BODY_BYTES) {
    const err = new Error('Save payload exceeds maximum allowed size');
    err.statusCode = 413;
    throw err;
  }

  const savePath = path.join(savesDir, `${slot}.json`);
  const bakPath = path.join(savesDir, `${slot}.json.bak`);
  let backedUp = false;

  // 仅当现有主存档严格通过 isValidLingShuSave 时才覆盖 .bak，绝不用 {} 或坏档污染有效备份
  if (fs.existsSync(savePath)) {
    try {
      const existingRaw = fs.readFileSync(savePath, 'utf8');
      if (parseValidSaveText(existingRaw)) {
        atomicWriteTextFile(bakPath, existingRaw);
        backedUp = true;
      }
    } catch (err) {
      console.warn('[SaveBackup] 生成 .bak 备份跳过:', err.message);
    }
  }

  atomicWriteTextFile(savePath, jsonText);
  const steamSynced = syncSaveToSteamCloud(slot, jsonText);
  return { slot, backedUp, steamSynced };
}

/**
 * 读取存档（主存档损坏时自动隔离现场并按 .bak -> Steam Cloud 顺序无损恢复）
 */
function loadSaveWithRecovery(savesDir, slot) {
  fs.mkdirSync(savesDir, { recursive: true });
  const savePath = path.join(savesDir, `${slot}.json`);
  const bakPath = path.join(savesDir, `${slot}.json.bak`);

  // 1. 优先读取主存档
  let primaryCorrupted = false;
  if (fs.existsSync(savePath)) {
    try {
      const raw = fs.readFileSync(savePath, 'utf8');
      const parsed = parseValidSaveText(raw);
      if (parsed) {
        return { ok: true, data: parsed, recoveredFrom: null };
      }
      primaryCorrupted = true;
    } catch (_) {
      primaryCorrupted = true;
    }

    if (primaryCorrupted) {
      // 保留损坏现场供排查，防止二次覆盖
      const corruptPath = path.join(savesDir, `${slot}.json.corrupt.${Date.now()}`);
      try {
        fs.renameSync(savePath, corruptPath);
      } catch (_) {}
      console.warn(`[SaveRecovery] 主存档 ${slot}.json 损坏，已隔离至 ${path.basename(corruptPath)}，尝试从 .bak 恢复...`);
    }
  }

  // 2. 尝试从 .bak 滚动备份自动恢复
  if (fs.existsSync(bakPath)) {
    try {
      const bakRaw = fs.readFileSync(bakPath, 'utf8');
      const bakParsed = parseValidSaveText(bakRaw);
      if (bakParsed) {
        atomicWriteTextFile(savePath, bakRaw);
        console.log(`[SaveRecovery] 已成功从 ${slot}.json.bak 自动恢复存档！`);
        return { ok: true, data: bakParsed, recoveredFrom: 'backup' };
      }
    } catch (err) {
      console.warn('[SaveRecovery] .bak 恢复失败:', err.message);
    }
  }

  // 3. 尝试从 Steam Cloud 恢复
  const cloudRaw = readSaveFromSteamCloud(slot);
  if (cloudRaw) {
    const cloudParsed = parseValidSaveText(cloudRaw);
    if (cloudParsed) {
      atomicWriteTextFile(savePath, cloudRaw);
      console.log(`[SaveRecovery] 已成功从 Steam Cloud 恢复存档 ${slot}.json！`);
      return { ok: true, data: cloudParsed, recoveredFrom: 'steam-cloud' };
    }
  }

  if (primaryCorrupted) {
    return { ok: false, status: 500, error: 'Save file corrupted and no valid .bak or cloud backup found' };
  }
  return { ok: false, status: 404, error: 'Save slot not found' };
}

/**
 * 扫描所有可用存档槽（主存档损坏/缺失时回退 .bak；换机本地无档时自动探测 Steam Cloud autosave.json）
 */
function listSavesWithBackupFallback(savesDir) {
  fs.mkdirSync(savesDir, { recursive: true });
  const entries = fs.readdirSync(savesDir, { withFileTypes: true });
  const slotNames = new Set();

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (entry.name.startsWith('.')) continue;
    if (entry.name.endsWith('.json')) {
      slotNames.add(entry.name.slice(0, -5));
    } else if (entry.name.endsWith('.json.bak')) {
      slotNames.add(entry.name.slice(0, -9));
    }
  }

  const slots = [];
  const foundSlots = new Set();
  for (const slot of Array.from(slotNames).sort()) {
    const mainPath = path.join(savesDir, `${slot}.json`);
    const bakPath = path.join(savesDir, `${slot}.json.bak`);
    let parsed = null;
    let source = 'main';

    if (fs.existsSync(mainPath)) {
      try {
        parsed = parseValidSaveText(fs.readFileSync(mainPath, 'utf8'));
      } catch (_) {}
    }
    if (!parsed && fs.existsSync(bakPath)) {
      try {
        parsed = parseValidSaveText(fs.readFileSync(bakPath, 'utf8'));
        source = 'backup';
      } catch (_) {}
    }
    if (parsed) {
      foundSlots.add(slot);
      slots.push({
        slot,
        meta: parsed.meta || {},
        hasBackup: fs.existsSync(bakPath),
        source,
      });
    }
  }

  // 换机首次启动 / 本地无有效 autosave 时，探测 Steam Cloud 中的 autosave.json 以便首页正常展示「继续游戏」
  if (!foundSlots.has('autosave')) {
    const cloudRaw = readSaveFromSteamCloud('autosave');
    const cloudParsed = cloudRaw ? parseValidSaveText(cloudRaw) : null;
    if (cloudParsed) {
      slots.unshift({
        slot: 'autosave',
        meta: cloudParsed.meta || {},
        hasBackup: false,
        source: 'steam-cloud',
      });
    }
  }

  return slots;
}

function setCommonHeaders(res) {
  res.setHeader('Cache-Control', 'no-store, must-revalidate');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Player-Id');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

function sendJson(res, statusCode, payload, extraHeaders = null) {
  const buf = Buffer.from(JSON.stringify(payload), 'utf8');
  setCommonHeaders(res);
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': buf.length,
    ...(extraHeaders || {}),
  };
  res.writeHead(statusCode, headers);
  res.end(buf);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = chunks.length ? Buffer.concat(chunks).toString('utf8') : '{}';
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(new Error(`Invalid JSON body: ${err.message}`));
      }
    });
    req.on('error', reject);
  });
}

/**
 * 静态资源严格白名单校验（仅放行 index.html, favicon.ico, css/*, js/*, assets/*）
 */
function resolveAllowedStaticFile(normalizedRoot, pathname) {
  if (pathname.includes('\0') || pathname.includes('\\')) {
    return { status: 403, file: null };
  }
  const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const parts = rel.split('/').filter(Boolean);
  if (parts.length === 0) parts.push('index.html');

  for (const seg of parts) {
    if (seg === '.' || seg === '..' || seg.startsWith('.')) {
      return { status: 403, file: null };
    }
  }

  if (parts.length === 1) {
    if (!ALLOWED_ROOT_FILES.has(parts[0])) {
      return { status: 403, file: null };
    }
  } else if (!ALLOWED_STATIC_DIRS.has(parts[0])) {
    return { status: 403, file: null };
  }

  const fullPath = path.resolve(normalizedRoot, ...parts);
  if (fullPath !== normalizedRoot && !fullPath.startsWith(normalizedRoot + path.sep)) {
    return { status: 403, file: null };
  }
  if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
    return { status: 404, file: null };
  }
  return { status: 200, file: fullPath };
}

/**
 * 转发本地 GPT / Ollama / LM Studio / OpenAI 兼容接口（Node 原生 http/https）
 */
function proxyLlmRequest(endpoint, bodyObj, apiKey) {
  return new Promise((resolve, reject) => {
    let targetUrl;
    try {
      targetUrl = new URL(endpoint);
    } catch (_) {
      const err = new Error('Invalid endpoint URL');
      err.code = 'INVALID_URL';
      reject(err);
      return;
    }

    const isHttps = targetUrl.protocol === 'https:';
    const transport = isHttps ? https : http;
    const payload = Buffer.from(JSON.stringify(bodyObj), 'utf8');

    const headers = {
      'Content-Type': 'application/json',
      'Content-Length': payload.length,
    };
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }

    const req = transport.request(
      {
        protocol: targetUrl.protocol,
        hostname: targetUrl.hostname,
        port: targetUrl.port || (isHttps ? 443 : 80),
        path: `${targetUrl.pathname}${targetUrl.search}`,
        method: 'POST',
        headers,
        timeout: LLM_TIMEOUT_MS,
      },
      (upstreamRes) => {
        const chunks = [];
        upstreamRes.on('data', (chunk) => chunks.push(chunk));
        upstreamRes.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          const status = upstreamRes.statusCode || 500;
          if (status < 200 || status >= 300) {
            const err = new Error(`HTTP ${status}: ${text.slice(0, 200)}`);
            err.code = 'UPSTREAM_HTTP';
            reject(err);
            return;
          }
          try {
            resolve(JSON.parse(text));
          } catch (parseErr) {
            const err = new Error(`模型返回非 JSON 数据: ${parseErr.message}`);
            err.code = 'UPSTREAM_PARSE';
            reject(err);
          }
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('请求本地模型超时 (20s)'));
    });
    req.on('error', (err) => {
      err.code = err.code || 'UPSTREAM_NET';
      reject(err);
    });

    req.write(payload);
    req.end();
  });
}

/**
 * 启动内置本地 HTTP 服务器（静态游戏资源白名单 + 原子容灾存档 + 本地 GPT 代理）
 */
function startEmbeddedServer(gameRoot, savesDir) {
  const normalizedRoot = path.resolve(gameRoot);

  const server = http.createServer(async (req, res) => {
    try {
      const method = (req.method || 'GET').toUpperCase();
      const parsedUrl = new URL(req.url || '/', 'http://127.0.0.1');
      let pathname;
      try {
        pathname = decodeURIComponent(parsedUrl.pathname);
      } catch (_) {
        sendJson(res, 400, { error: 'Malformed URL path' });
        return;
      }

      if (method === 'OPTIONS') {
        setCommonHeaders(res);
        res.writeHead(204);
        res.end();
        return;
      }

      // ---- API: 健康检查 ----
      if (method === 'GET' && pathname === '/api/health') {
        sendJson(res, 200, {
          ok: true,
          game: 'LingShu Era',
          version: app.getVersion(),
          runtime: 'electron',
          steam: { ...steamStatus },
          saveRecovery: true,
        });
        return;
      }

      // ---- API: 列出存档槽位 ----
      if (method === 'GET' && pathname === '/api/saves') {
        const slots = listSavesWithBackupFallback(savesDir);
        sendJson(res, 200, { slots });
        return;
      }

      // ---- API: 读取存档 (/api/load/:slot) — 损坏自动从 .bak / Steam Cloud 恢复 ----
      if (method === 'GET' && pathname.startsWith('/api/load/')) {
        const rawSlot = pathname.slice('/api/load/'.length);
        const slot = sanitizeSlot(rawSlot);
        const result = loadSaveWithRecovery(savesDir, slot);

        if (!result.ok) {
          sendJson(res, result.status || 404, { error: result.error });
          return;
        }

        const extraHdrs = result.recoveredFrom
          ? { 'X-LingShu-Save-Recovered': result.recoveredFrom }
          : null;
        sendJson(res, 200, result.data, extraHdrs);
        return;
      }

      // ---- API: 写入存档 (/api/save) — 严格校验 + fsync 原子写 + 自动滚动 .bak 备份 ----
      if (method === 'POST' && pathname === '/api/save') {
        try {
          const body = await readJsonBody(req);
          const slot = sanitizeSlot(body.slot);
          const outcome = writeSaveWithBackup(savesDir, slot, body.data);
          sendJson(res, 200, { ok: true, ...outcome });
        } catch (err) {
          sendJson(res, err.statusCode || 500, { ok: false, error: err.message });
        }
        return;
      }

      // ---- API: 本地 GPT / Ollama / OpenAI 兼容代理 (/api/llm) ----
      if (method === 'POST' && pathname === '/api/llm') {
        try {
          const body = await readJsonBody(req);
          const endpoint = String(
            body.endpoint || 'http://127.0.0.1:11434/v1/chat/completions'
          ).trim();

          if (
            !(
              endpoint.startsWith('http://127.0.0.1') ||
              endpoint.startsWith('http://localhost') ||
              endpoint.startsWith('https://')
            )
          ) {
            sendJson(res, 400, { ok: false, error: 'Invalid endpoint URL' });
            return;
          }

          const model = String(body.model || 'qwen2.5:7b');
          const messages = Array.isArray(body.messages) ? body.messages : [];
          const apiKey = String(body.apiKey || '').trim();
          const temperature = Number.isFinite(Number(body.temperature))
            ? Number(body.temperature)
            : 0.8;
          const maxTokens = Number.isFinite(Number(body.max_tokens))
            ? Math.trunc(Number(body.max_tokens))
            : 320;

          const resData = await proxyLlmRequest(
            endpoint,
            {
              model,
              messages,
              temperature,
              max_tokens: maxTokens,
            },
            apiKey
          );

          let content = '';
          if (Array.isArray(resData.choices) && resData.choices.length > 0) {
            content = resData.choices[0]?.message?.content || '';
          } else if (resData.message && typeof resData.message.content === 'string') {
            content = resData.message.content;
          }
          sendJson(res, 200, { ok: true, content });
        } catch (err) {
          const isNetErr =
            err.code === 'UPSTREAM_NET' ||
            err.code === 'ECONNREFUSED' ||
            err.code === 'ENOTFOUND' ||
            err.code === 'ETIMEDOUT' ||
            err.code === 'UPSTREAM_HTTP';
          sendJson(res, isNetErr ? 502 : 500, {
            ok: false,
            error: isNetErr
              ? `无法连接本地模型服务: ${err.message}`
              : err.message,
          });
        }
        return;
      }

      if (pathname.startsWith('/api/')) {
        sendJson(res, 404, { error: 'Unknown API route' });
        return;
      }

      // ---- 静态资源服务（严格白名单） ----
      if (method !== 'GET' && method !== 'HEAD') {
        res.writeHead(405);
        res.end('Method Not Allowed');
        return;
      }

      const resolved = resolveAllowedStaticFile(normalizedRoot, pathname);
      if (!resolved.file) {
        res.writeHead(resolved.status);
        res.end(resolved.status === 403 ? 'Forbidden' : 'Not Found');
        return;
      }

      const targetFile = resolved.file;
      const ext = path.extname(targetFile).toLowerCase();
      const mimeType = MIME_TYPES[ext] || 'application/octet-stream';
      const stat = fs.statSync(targetFile);

      setCommonHeaders(res);
      res.writeHead(200, {
        'Content-Type': mimeType,
        'Content-Length': stat.size,
      });

      if (method === 'HEAD') {
        res.end();
        return;
      }

      const stream = fs.createReadStream(targetFile);
      stream.on('error', () => {
        if (!res.headersSent) {
          res.writeHead(500);
        }
        res.end();
      });
      stream.pipe(res);
    } catch (err) {
      if (!res.headersSent) {
        sendJson(res, 500, { error: err.message });
      }
    }
  });

  // 优先绑定固定本地端口以保持 localStorage 跨启动持久化；冲突时自动降级为随机端口
  return new Promise((resolve, reject) => {
    const onError = (err) => {
      if (err.code === 'EADDRINUSE' && PREFERRED_PORT !== 0) {
        server.removeListener('error', onError);
        server.once('error', reject);
        server.listen(0, '127.0.0.1', () => {
          const addr = server.address();
          resolve({ server, port: addr.port });
        });
      } else {
        reject(err);
      }
    };

    server.once('error', onError);
    server.listen(PREFERRED_PORT, '127.0.0.1', () => {
      server.removeListener('error', onError);
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

function createMainWindow(port) {
  const primaryWorkArea = screen.getPrimaryDisplay().workAreaSize;
  const winWidth = Math.min(Math.max(1280, Math.round(primaryWorkArea.width * 0.88)), primaryWorkArea.width);
  const winHeight = Math.min(Math.max(720, Math.round(primaryWorkArea.height * 0.88)), primaryWorkArea.height);

  const win = new BrowserWindow({
    width: winWidth,
    height: winHeight,
    minWidth: 1024,
    minHeight: 640,
    title: '灵枢纪元：万象宗门 — LingShu Era',
    backgroundColor: '#120e0b',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });

  Menu.setApplicationMenu(null);

  // F11 / Alt+Enter 全屏切换；开发模式允许 F12 调试，正式版阻止误触刷新
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;

    const key = (input.key || '').toLowerCase();
    if (key === 'f11' || (input.alt && key === 'enter')) {
      event.preventDefault();
      win.setFullScreen(!win.isFullScreen());
      return;
    }

    if (!app.isPackaged || DEVTOOLS_REQUESTED) {
      if (key === 'f12' || (input.control && input.shift && key === 'i')) {
        event.preventDefault();
        win.webContents.toggleDevTools();
      }
    } else {
      // Steam 正式包禁止误触 F5 / Ctrl+R 导致未存档丢失
      if (key === 'f5' || (input.control && key === 'r')) {
        event.preventDefault();
      }
    }
  });

  win.on('enter-full-screen', () => {
    win.webContents.send('desktop:fullscreen-changed', true);
  });
  win.on('leave-full-screen', () => {
    win.webContents.send('desktop:fullscreen-changed', false);
  });

  // 外部链接使用系统默认浏览器打开
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.once('ready-to-show', () => {
    win.show();
    if (DEVTOOLS_REQUESTED) {
      win.webContents.openDevTools({ mode: 'detach' });
    }
  });

  win.on('closed', () => {
    mainWindow = null;
  });

  win.loadURL(`http://127.0.0.1:${port}/`);
  return win;
}

function registerIpcHandlers(savesDir) {
  ipcMain.handle('desktop:get-info', () => ({
    version: app.getVersion(),
    platform: process.platform,
    isPackaged: app.isPackaged,
    savesDir,
    port: activePort,
    isFullscreen: mainWindow ? mainWindow.isFullScreen() : false,
    steamEnabled: steamStatus.enabled,
    steamName: steamStatus.playerName,
    steam: { ...steamStatus },
  }));

  ipcMain.handle('desktop:get-save-health', () => {
    const slots = listSavesWithBackupFallback(savesDir);
    return {
      savesDir,
      slotCount: slots.length,
      backupCount: slots.filter((s) => s.hasBackup).length,
      steamCloudActive: Boolean(steamClient?.cloud),
      slots,
    };
  });

  ipcMain.handle('desktop:toggle-fullscreen', () => {
    if (!mainWindow) return false;
    const next = !mainWindow.isFullScreen();
    mainWindow.setFullScreen(next);
    return next;
  });

  ipcMain.handle('desktop:set-fullscreen', (_event, flag) => {
    if (!mainWindow) return false;
    mainWindow.setFullScreen(Boolean(flag));
    return mainWindow.isFullScreen();
  });

  ipcMain.handle('desktop:open-saves-dir', async () => {
    await shell.openPath(savesDir);
    return savesDir;
  });

  ipcMain.handle('desktop:quit', () => {
    app.quit();
  });

  // ---- Steamworks IPC 桥接（未安装 SDK 或 Steam 离线时零报错降级） ----
  ipcMain.handle('steam:get-status', () => ({ ...steamStatus }));

  ipcMain.handle('steam:get-player-name', () => {
    return steamClient?.localplayer?.getName?.() || null;
  });

  ipcMain.handle('steam:unlock-achievement', (_event, achievementId) => {
    if (!steamClient?.achievement || !achievementId) return false;
    try {
      return Boolean(steamClient.achievement.activate(String(achievementId)));
    } catch (err) {
      console.warn('[Steamworks] 解锁成就失败:', achievementId, err.message);
      return false;
    }
  });

  ipcMain.handle('steam:is-achievement-unlocked', (_event, achievementId) => {
    if (!steamClient?.achievement || !achievementId) return false;
    try {
      return Boolean(steamClient.achievement.isActivated(String(achievementId)));
    } catch (_) {
      return false;
    }
  });

  ipcMain.handle('steam:cloud-write', (_event, filename, content) => {
    if (!steamClient?.cloud || !filename) return false;
    try {
      return Boolean(steamClient.cloud.writeFile(String(filename), String(content)));
    } catch (err) {
      console.warn('[Steamworks] 云存档写入失败:', filename, err.message);
      return false;
    }
  });

  ipcMain.handle('steam:cloud-read', (_event, filename) => {
    if (!steamClient?.cloud || !filename) return null;
    try {
      const name = String(filename);
      if (!steamClient.cloud.fileExists(name)) return null;
      const buf = steamClient.cloud.readFile(name);
      return Buffer.isBuffer(buf) ? buf.toString('utf8') : String(buf);
    } catch (err) {
      console.warn('[Steamworks] 云存档读取失败:', filename, err.message);
      return null;
    }
  });
}

// ============================================================================
// 应用生命周期 & 单实例锁（防止 Steam 重复启动产生冲突）
// ============================================================================
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    const gameRoot = resolveGameRoot();
    const savesDir = ensureSavesDir();

    try {
      const started = await startEmbeddedServer(gameRoot, savesDir);
      localServer = started.server;
      activePort = started.port;
      registerIpcHandlers(savesDir);
      mainWindow = createMainWindow(activePort);
    } catch (err) {
      console.error('[LingShuEra] 启动内置本地服务失败:', err);
      app.quit();
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0 && activePort) {
        mainWindow = createMainWindow(activePort);
      }
    });
  });

  app.on('before-quit', () => {
    if (localServer) {
      try {
        localServer.close();
      } catch (_) {}
      localServer = null;
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
