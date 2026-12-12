'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const desktopBridge = {
  isDesktop: true,
  platform: process.platform,
  getInfo: () => ipcRenderer.invoke('corps:get-info'),
  checkForUpdates: (repoSlug, githubToken) =>
    ipcRenderer.invoke('corps:check-updates', repoSlug, githubToken),
  applyUpdate: (repoSlug, githubToken) =>
    ipcRenderer.invoke('corps:apply-update', repoSlug, githubToken),
  saveRepoConfig: (repoSlug, githubToken) =>
    ipcRenderer.invoke('corps:save-repo', repoSlug, githubToken),
  openExternal: (url) => ipcRenderer.invoke('corps:open-external', url),
  focusWindow: () => ipcRenderer.invoke('corps:focus-window'),
};

contextBridge.exposeInMainWorld('corpsDesktop', desktopBridge);
contextBridge.exposeInMainWorld('electronAPI', desktopBridge);
