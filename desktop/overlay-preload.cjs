const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('mavaOverlay', {
  onState: callback => {
    ipcRenderer.on('overlay:state', (_event, payload) => callback(payload));
  },
  savePositions: patch => ipcRenderer.invoke('overlay:set-config', patch),
  exitEditMode: () => ipcRenderer.invoke('overlay:set-edit-mode', false)
});
