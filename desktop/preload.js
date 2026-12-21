'use strict';

/**
 * 灵枢纪元：万象宗门 (v2.8.9) — Electron Preload Bridge
 * 通过 contextBridge 安全暴露桌面窗口控制、存档健康检查与四态 Steamworks 云存档桥接。
 * - 统一云存档文件名格式：lingshu_<slot>.json
 * - 规范提供 steam.getCloudCapability / steam.cloudReadStatus（四态: ok | missing | unavailable | error）
 * - 同时保留 steam.cloudWrite/cloudRead 与兼容别名 cloud.write/read/getCapability/readStatus
 * 浏览器模式下该对象不存在，前端自动降级，零报错。
 */

const { contextBridge, ipcRenderer } = require('electron');

function normalizeCloudFilename(rawName) {
  const base = String(rawName || 'autosave').replace(/\\/g, '/').split('/').pop().trim();
  const withoutExt = base.toLowerCase().endsWith('.json') ? base.slice(0, -5) : base;
  const withoutPrefix = withoutExt.toLowerCase().startsWith('lingshu_')
    ? withoutExt.slice('lingshu_'.length)
    : withoutExt;
  const slot = withoutPrefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || 'autosave';
  return `lingshu_${slot}.json`;
}

const getCloudCapability = () => ipcRenderer.invoke('steam:get-cloud-capability');

const cloudWrite = (slotOrFilename, content) =>
  ipcRenderer.invoke('steam:cloud-write', normalizeCloudFilename(slotOrFilename), String(content ?? ''));

const cloudRead = (slotOrFilename) =>
  ipcRenderer.invoke('steam:cloud-read', normalizeCloudFilename(slotOrFilename));

const cloudReadStatus = (slotOrFilename) =>
  ipcRenderer.invoke('steam:cloud-read-status', normalizeCloudFilename(slotOrFilename));

contextBridge.exposeInMainWorld('lingshuDesktop', {
  isDesktop: true,
  platform: process.platform,

  /** 获取客户端运行信息（版本、存档目录、Steam 状态等） */
  getInfo: () => ipcRenderer.invoke('desktop:get-info'),

  /** 获取本地存档与 .bak 容灾备份健康状态 */
  getSaveHealth: () => ipcRenderer.invoke('desktop:get-save-health'),

  /** 切换全屏（等同于按下 F11 / Alt+Enter） */
  toggleFullscreen: () => ipcRenderer.invoke('desktop:toggle-fullscreen'),

  /** 显式设置全屏状态 */
  setFullscreen: (enabled) => ipcRenderer.invoke('desktop:set-fullscreen', Boolean(enabled)),

  /** 在系统文件管理器中打开存档目录 */
  openSavesFolder: () => ipcRenderer.invoke('desktop:open-saves-dir'),

  /** 退出桌面客户端 */
  quit: () => ipcRenderer.invoke('desktop:quit'),

  /** 监听全屏状态变化，返回取消监听函数 */
  onFullscreenChanged: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, isFullscreen) => callback(Boolean(isFullscreen));
    ipcRenderer.on('desktop:fullscreen-changed', listener);
    return () => ipcRenderer.removeListener('desktop:fullscreen-changed', listener);
  },

  /** 动态 Steamworks 能力桥接（未安装 steamworks.js 或 Steam 离线时显式区分 unavailable，绝不与空槽混淆） */
  steam: {
    getStatus: () => ipcRenderer.invoke('steam:get-status'),
    getCloudCapability,
    getPlayerName: () => ipcRenderer.invoke('steam:get-player-name'),
    unlockAchievement: (achievementId) =>
      ipcRenderer.invoke('steam:unlock-achievement', String(achievementId || '')),
    isAchievementUnlocked: (achievementId) =>
      ipcRenderer.invoke('steam:is-achievement-unlocked', String(achievementId || '')),
    cloudWrite,
    cloudRead,
    cloudReadStatus,
  },

  /** 兼容别名（与 steam.* 共享同一 lingshu_<slot>.json 规范通道） */
  cloud: {
    getCapability: getCloudCapability,
    write: cloudWrite,
    read: cloudRead,
    readStatus: cloudReadStatus,
  },
});
