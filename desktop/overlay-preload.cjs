const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('mavaOverlay', {
  onState: callback => {
    ipcRenderer.on('overlay:state', (_event, payload) => callback(payload));
  }
});
