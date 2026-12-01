const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('mirage', {
  getState: () => ipcRenderer.invoke('mirage:getState'),
  updateSettings: (patch) => ipcRenderer.invoke('mirage:updateSettings', patch),
  triggerBurst: () => ipcRenderer.invoke('mirage:triggerBurst'),
  launchApp: (appId, withCdp = true) => ipcRenderer.invoke('mirage:launchApp', { appId, withCdp }),
  injectCdp: (appId = 'all') => ipcRenderer.invoke('mirage:injectCdp', appId),
  revertAll: () => ipcRenderer.invoke('mirage:revertAll'),
  pickMedia: () => ipcRenderer.invoke('mirage:pickMedia'),
  importMediaPath: (filePath) => ipcRenderer.invoke('mirage:importMediaPath', filePath),
  getDroppedFilePath: (file) => {
    try {
      return (webUtils && typeof webUtils.getPathForFile === 'function' ? webUtils.getPathForFile(file) : '') || file?.path || '';
    } catch {
      return file?.path || '';
    }
  },
  pickAppExe: (appId) => ipcRenderer.invoke('mirage:pickAppExe', appId),
  windowControl: (action) => ipcRenderer.invoke('window:control', action),
  onState: (cb) => {
    const handler = (_ev, payload) => cb(payload);
    ipcRenderer.on('mirage:state', handler);
    return () => ipcRenderer.removeListener('mirage:state', handler);
  },
});
