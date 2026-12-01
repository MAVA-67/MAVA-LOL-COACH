const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('mavaOverlay', {
  onState: callback => {
    ipcRenderer.on('overlay:state', (_event, payload) => callback(payload));
  },
  savePositions: patch => ipcRenderer.invoke('overlay:set-config', patch),
  exitEditMode: () => ipcRenderer.invoke('overlay:set-edit-mode', false),
  triggerCooldown: payload => ipcRenderer.invoke('overlay:trigger-cooldown', payload),
  setClickThrough: ignore => ipcRenderer.send('overlay:set-click-through', Boolean(ignore))
});
