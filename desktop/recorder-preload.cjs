const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('mavaRecorder', {
  onStart: callback => ipcRenderer.on('recorder:start', (_ev, opts) => callback(opts)),
  onStop: callback => ipcRenderer.on('recorder:stop', (_ev, opts) => callback(opts)),
  beginSession: info => ipcRenderer.invoke('recorder:begin-session', info),
  sendChunk: (sessionId, uint8) => ipcRenderer.send('recorder:chunk', { sessionId, data: uint8 }),
  sendStopped: info => ipcRenderer.send('recorder:stopped', info),
  sendError: msg => ipcRenderer.send('recorder:error', String(msg || 'Capture error'))
});
