// Electron Preload Bridge for MAVA LoL Coach Desktop (Itero Mode)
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
  },
  musicGetConfig: () => ipcRenderer.invoke('music:get-config'),
  musicSetConfig: patch => ipcRenderer.invoke('music:set-config', patch),
  syncMusicState: st => ipcRenderer.send('music:state-sync', st),
  onMusicHotkey: callback => {
    ipcRenderer.on('music:hotkey', (_event, action) => callback(action));
  },
  getUpdateState: () => ipcRenderer.invoke('app:get-update-state'),
  checkForUpdates: force => ipcRenderer.invoke('app:check-updates', Boolean(force)),
  setUpdateConfig: patch => ipcRenderer.invoke('app:set-update-config', patch || {}),
  downloadUpdate: () => ipcRenderer.invoke('app:download-update'),
  installUpdateNow: () => ipcRenderer.invoke('app:install-update'),
  cancelAutoInstall: () => ipcRenderer.invoke('app:cancel-auto-install'),
  gitPullAndRestart: () => ipcRenderer.invoke('app:git-pull-restart'),
  openExternal: url => ipcRenderer.invoke('app:open-external', url),
  onUpdateState: callback => {
    ipcRenderer.on('app:update-state', (_event, data) => callback(data));
  }
});
