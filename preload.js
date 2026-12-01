const { contextBridge, ipcRenderer } = require('electron');
const on = (ch, f) => ipcRenderer.on(ch, (_, ...a) => f(...a));
contextBridge.exposeInMainWorld('stage', {
  displays: () => ipcRenderer.invoke('displays'),
  sources: () => ipcRenderer.invoke('sources'),
  engine: () => ipcRenderer.invoke('engine'),
  start: o => ipcRenderer.invoke('start', o),
  update: o => ipcRenderer.invoke('update', o),
  live: o => ipcRenderer.invoke('live', o),
  retire: s => ipcRenderer.invoke('retire', s),
  stop: () => ipcRenderer.invoke('stop'),
  onCycle: f => on('cycle', f), onDisplays: f => on('displays', f), onStopped: f => on('stopped', f),
  onPkt: f => on('pkt', f), onSlot: f => on('slot', f), onLive: f => on('live', f)
});
