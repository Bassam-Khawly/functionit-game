'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('functionitDesktop', {
  isDesktop: true,
  platform: process.platform,
  toggleFullscreen: () => ipcRenderer.invoke('functionit:toggle-fullscreen'),
  isFullscreen: () => ipcRenderer.invoke('functionit:is-fullscreen'),
  loadLocalSave: () => ipcRenderer.invoke('functionit:load-save'),
  writeLocalSave: (payload) => ipcRenderer.invoke('functionit:write-save', payload),
});
