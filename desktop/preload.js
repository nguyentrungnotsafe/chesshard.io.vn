const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('chessHardDesktop', {
  isDesktop: true,
  platform: process.platform,
  retry: () => ipcRenderer.send('chesshard:retry'),
});
