const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('uaeDentalDesktop', {
  platform: process.platform,
  readEmiratesId: () => ipcRenderer.invoke('eid:read-card'),
  chooseDbPath: () => ipcRenderer.invoke('db:choose-path')
});
