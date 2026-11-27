// Electron Preload Bridge for MAVA#NKP Desktop Coach (Itero Mode)
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('mavaDesktop', {
  isDesktop: true,
  toggleAlwaysOnTop: () => ipcRenderer.invoke('win:toggle-pin'),
  toggleCompactMode: () => ipcRenderer.invoke('win:toggle-compact'),
  getState: () => ipcRenderer.invoke('win:get-state'),
  onStateChange: callback => {
    ipcRenderer.on('win:state-changed', (_event, data) => callback(data));
  },
  getOverlayConfig: () => ipcRenderer.invoke('overlay:get-config'),
  setOverlayConfig: cfg => ipcRenderer.invoke('overlay:set-config', cfg),
  setOverlayEditMode: enable => ipcRenderer.invoke('overlay:set-edit-mode', enable),
  onOverlayConfigChange: callback => {
    ipcRenderer.on('overlay:config-changed', (_event, data) => callback(data));
  },
  onOverlayEditModeChange: callback => {
    ipcRenderer.on('overlay:edit-mode-changed', (_event, data) => callback(data));
  }
});
