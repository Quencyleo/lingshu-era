'use strict';

/**
 * 灵枢纪元：万象宗门 (v2.7.0) — Electron Preload Bridge
 * 通过 contextBridge 安全暴露桌面窗口控制、存档健康检查与动态 Steamworks 能力给前端。
 * 浏览器模式下该对象不存在，前端自动降级，零报错。
 */

const { contextBridge, ipcRenderer } = require('electron');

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

  /** 动态 Steamworks 能力桥接（未安装 steamworks.js 或 Steam 离线时安全返回 false/null） */
  steam: {
    getStatus: () => ipcRenderer.invoke('steam:get-status'),
    getPlayerName: () => ipcRenderer.invoke('steam:get-player-name'),
    unlockAchievement: (achievementId) =>
      ipcRenderer.invoke('steam:unlock-achievement', String(achievementId || '')),
    isAchievementUnlocked: (achievementId) =>
      ipcRenderer.invoke('steam:is-achievement-unlocked', String(achievementId || '')),
    cloudWrite: (filename, content) =>
      ipcRenderer.invoke('steam:cloud-write', String(filename || ''), String(content || '')),
    cloudRead: (filename) =>
      ipcRenderer.invoke('steam:cloud-read', String(filename || '')),
  },
});
