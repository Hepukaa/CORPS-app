'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('corpsDesktop', {
  isDesktop: true,
  platform: process.platform,
  getInfo: () => ipcRenderer.invoke('corps:get-info'),
  checkForUpdates: (repoSlug) => ipcRenderer.invoke('corps:check-updates', repoSlug),
  applyUpdate: (repoSlug) => ipcRenderer.invoke('corps:apply-update', repoSlug),
  saveRepoConfig: (repoSlug) => ipcRenderer.invoke('corps:save-repo', repoSlug),
  openExternal: (url) => ipcRenderer.invoke('corps:open-external', url),
});
