'use strict';

/**
 * 灵枢纪元：万象宗门 (LingShu Era: Myriad Sect)
 * Electron Main Process + Embedded Zero-Dependency Local HTTP/Save/LLM Server
 *
 * 100% 兼容原有 HTML5/Canvas/ES-Module 游戏前端，无需 Python 运行时。
 * 存档写入 Electron 标准用户目录: app.getPath('userData')/saves
 * (Windows: %APPDATA%\LingShuEra\saves，可直接配置 Steam Auto-Cloud 云存档)
 */

const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const { URL } = require('url');
const { app, BrowserWindow, Menu, ipcMain, screen, shell } = require('electron');

// ============================================================================
// 可选 Steamworks SDK 集成钩子 (steamworks.js)
// ----------------------------------------------------------------------------
// 启用步骤:
//   1. 在 desktop/ 目录运行: npm install steamworks.js
//   2. 在 desktop/ 目录放置 steam_appid.txt (开发测试可填 480，上线改为正式 AppID)
//   3. 取消下方注释块，将 STEAM_APP_ID 替换为你的 Steam AppID
//   4. 打包前注意：desktop/package.json 已配置 "asarUnpack": ["**/*.node"]
// ============================================================================
let steamClient = null;
/*
const STEAM_APP_ID = 480; // TODO: 上架前替换为正式 Steam AppID
try {
  const steamworks = require('steamworks.js');
  steamClient = steamworks.init(STEAM_APP_ID);
  // 关键：启用 Electron 内的 Steam Overlay (Shift+Tab) 图形钩子
  steamworks.electronEnableSteamOverlay();
  console.log('[Steamworks] 初始化成功，当前玩家:', steamClient.localplayer.getName());
} catch (err) {
  console.warn('[Steamworks] 未初始化（Steam 未运行或本地无 steam_appid.txt）:', err.message);
}
*/

const PREFERRED_PORT = Number(process.env.LINGSHU_PORT) || 18765;
const MAX_BODY_BYTES = 32 * 1024 * 1024; // 32 MB，支持大世界后期存档
const LLM_TIMEOUT_MS = 20000;
const DEVTOOLS_REQUESTED = process.argv.includes('--devtools');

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
 * 清洗存档槽位名称，防止路径穿越（与 server.py 保持一致）
 */
function sanitizeSlot(rawSlot) {
  const cleaned = String(rawSlot || 'autosave').replace(/[^a-zA-Z0-9_-]/g, '');
  return cleaned || 'autosave';
}

/**
 * 可选：同步写入 Steam Cloud（当启用 steamworks.js 时自动生效）
 */
function syncSaveToSteamCloud(slot, jsonText) {
  if (!steamClient || !steamClient.cloud) return false;
  try {
    return Boolean(steamClient.cloud.writeFile(`${slot}.json`, jsonText));
  } catch (err) {
    console.warn('[SteamCloud] 写入失败:', err.message);
    return false;
  }
}

/**
 * 可选：当本地存档不存在时尝试从 Steam Cloud 拉取
 */
function readSaveFromSteamCloud(slot) {
  if (!steamClient || !steamClient.cloud) return null;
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

function setCommonHeaders(res) {
  res.setHeader('Cache-Control', 'no-store, must-revalidate');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function sendJson(res, statusCode, payload) {
  const buf = Buffer.from(JSON.stringify(payload), 'utf8');
  setCommonHeaders(res);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': buf.length,
  });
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
 * 启动内置本地 HTTP 服务器（静态游戏资源 + 存档读写 + 本地 GPT 代理）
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
          steam: Boolean(steamClient),
        });
        return;
      }

      // ---- API: 列出存档槽位 ----
      if (method === 'GET' && pathname === '/api/saves') {
        fs.mkdirSync(savesDir, { recursive: true });
        const slots = [];
        const entries = fs.readdirSync(savesDir, { withFileTypes: true });
        entries
          .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
          .sort((a, b) => a.name.localeCompare(b.name))
          .forEach((entry) => {
            try {
              const raw = fs.readFileSync(path.join(savesDir, entry.name), 'utf8');
              const parsed = JSON.parse(raw);
              slots.push({
                slot: entry.name.slice(0, -5),
                meta: parsed.meta || {},
              });
            } catch (_) {
              // 忽略损坏的单个存档，避免阻塞列表
            }
          });
        sendJson(res, 200, { slots });
        return;
      }

      // ---- API: 读取存档 (/api/load/:slot) ----
      if (method === 'GET' && pathname.startsWith('/api/load/')) {
        const rawSlot = pathname.slice('/api/load/'.length);
        const slot = sanitizeSlot(rawSlot);
        const savePath = path.join(savesDir, `${slot}.json`);

        let rawContent = null;
        if (fs.existsSync(savePath)) {
          rawContent = fs.readFileSync(savePath, 'utf8');
        } else {
          // 若本地没有则尝试从 Steam Cloud 恢复
          rawContent = readSaveFromSteamCloud(slot);
          if (rawContent) {
            fs.writeFileSync(savePath, rawContent, 'utf8');
          }
        }

        if (!rawContent) {
          sendJson(res, 404, { error: 'Save slot not found' });
          return;
        }

        try {
          const data = JSON.parse(rawContent);
          sendJson(res, 200, data);
        } catch (err) {
          sendJson(res, 500, { error: `Failed to parse save: ${err.message}` });
        }
        return;
      }

      // ---- API: 写入存档 (/api/save) ----
      if (method === 'POST' && pathname === '/api/save') {
        try {
          fs.mkdirSync(savesDir, { recursive: true });
          const body = await readJsonBody(req);
          const slot = sanitizeSlot(body.slot);
          const jsonText = JSON.stringify(body.data || {});
          const savePath = path.join(savesDir, `${slot}.json`);
          const tmpPath = path.join(savesDir, `${slot}.${process.pid}.${Date.now()}.tmp`);

          // 原子写入：先写临时文件再 rename，避免异常断电损坏存档；若 Windows 杀毒软件短暂锁文件则安全回退
          fs.writeFileSync(tmpPath, jsonText, 'utf8');
          try {
            fs.renameSync(tmpPath, savePath);
          } catch (renameErr) {
            fs.writeFileSync(savePath, jsonText, 'utf8');
            try {
              fs.unlinkSync(tmpPath);
            } catch (_) {}
          }
          syncSaveToSteamCloud(slot, jsonText);

          sendJson(res, 200, { ok: true, slot });
        } catch (err) {
          sendJson(res, 500, { error: err.message });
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

      // ---- 静态资源服务 (index.html, css/*, js/*) ----
      if (method !== 'GET' && method !== 'HEAD') {
        res.writeHead(405);
        res.end('Method Not Allowed');
        return;
      }

      const relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      const fullPath = path.resolve(normalizedRoot, relPath);

      // 安全校验：禁止跳出游戏资源根目录
      if (fullPath !== normalizedRoot && !fullPath.startsWith(normalizedRoot + path.sep)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }

      let targetFile = fullPath;
      if (fs.existsSync(targetFile) && fs.statSync(targetFile).isDirectory()) {
        targetFile = path.join(targetFile, 'index.html');
      }

      if (!fs.existsSync(targetFile) || !fs.statSync(targetFile).isFile()) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }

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

  // 优先绑定固定本地端口以保持 localStorage（如本地 GPT 配置）跨启动持久化；冲突时自动降级为随机端口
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
    backgroundColor: '#0b1017',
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
    steamEnabled: Boolean(steamClient),
    steamName: steamClient?.localplayer?.getName?.() || null,
  }));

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

  // ---- Steamworks IPC 桥接（未接入 SDK 时安全降级为无操作） ----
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
