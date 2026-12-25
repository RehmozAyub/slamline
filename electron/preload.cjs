// The one thing the game's page can ask of the exe: its update (updater.cjs).
// ask: 'check' | 'install' | 'cancel'; on(fn) hears how the download is going.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('SlamlineUpdate', {
  ask: (what) => ipcRenderer.invoke('slamline-update', String(what)),
  on: (fn) => { ipcRenderer.on('slamline-update', (e, msg) => fn(msg)); },
});
