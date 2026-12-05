'use strict';

const { contextBridge, ipcRenderer } = require('electron');

function invoke(channel, payload) {
  return ipcRenderer.invoke(channel, payload);
}

function toImageUrl(filePath) {
  if (!filePath) return '';
  const normalized = String(filePath).replace(/\\/g, '/');
  const encoded = normalized
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/');
  // 使用固定主机名 img：appfile://img/<path>
  // 注意不能写成 appfile:///<path>，否则盘符（如 E:）会被解析成主机名
  return `appfile://img/${encoded}`;
}

contextBridge.exposeInMainWorld('studio', {
  info: () => invoke('app:info'),

  getConfig: () => invoke('config:get'),
  setConfig: (patch) => invoke('config:set', patch),
  testConfig: (override) => invoke('config:test', override),
  listModels: () => invoke('models:list'),
  setTheme: (theme) => invoke('theme:set', theme),

  createImage: (payload) => invoke('image:create', payload),
  cancelImage: (id) => invoke('image:cancel', id),

  historyList: () => invoke('history:list'),
  historyUpsert: (session) => invoke('history:upsert', session),
  historyDelete: (id) => invoke('history:delete', id),
  historyClear: () => invoke('history:clear'),

  saveAs: (filePath) => invoke('file:saveAs', filePath),
  copyImage: (filePath) => invoke('file:copyImage', filePath),
  showInFolder: (filePath) => invoke('file:showInFolder', filePath),
  openFile: (filePath) => invoke('file:open', filePath),
  deleteFile: (filePath) => invoke('file:delete', filePath),
  chooseDir: () => invoke('dir:choose'),
  pickImages: () => invoke('dialog:pickImages'),
  saveClipboardImage: (payload) => invoke('file:saveDataUrl', payload),
  readClipboardImage: () => invoke('clipboard:readImage'),
  readImageAsDataUrl: (filePath) => invoke('file:readAsDataUrl', filePath),

  openPath: (target) => invoke('shell:openPath', target),
  openExternal: (url) => invoke('shell:openExternal', url),
  copyText: (text) => invoke('clipboard:writeText', text),

  toImageUrl,

  onPartial: (callback) => {
    const listener = (_event, data) => callback(data);
    ipcRenderer.on('gen:partial', listener);
    return () => ipcRenderer.removeListener('gen:partial', listener);
  },

  onProgress: (callback) => {
    const listener = (_event, data) => callback(data);
    ipcRenderer.on('gen:progress', listener);
    return () => ipcRenderer.removeListener('gen:progress', listener);
  },
});