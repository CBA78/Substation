/**
 * Контекстный мост: минимальный API для рендерера (без nodeIntegration).
 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('substation', {
  isDesktop: true,
  /** URL модели Vosk через зарегистрированный протокол models:// */
  modelUrl: (name) => `models://models/${String(name).replace(/^\/+/, '')}`,
  listModels: () => ipcRenderer.invoke('models:list'),
  modelsDir: () => ipcRenderer.invoke('models:dir'),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  platform: process.platform,
});
