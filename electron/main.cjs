// Electron shell for SLAMLINE: serves the game from a privileged app:// protocol
// (ES modules don't load reliably from file://) and prefers the discrete GPU.
const { app, BrowserWindow, protocol, net, Menu, session, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const updater = require('./updater.cjs');

updater.begin(); // (just updated: waits for the old version to close)

// settings and progress live in %APPDATA%\Slamline; saves from before the rename sit in
// %APPDATA%\ApexRush and move over on the first run (if that fails, keep using them where they are)
if (!app.commandLine.hasSwitch('user-data-dir')) {
  const appData = app.getPath('appData');
  let dir = path.join(appData, 'Slamline');
  const old = path.join(appData, 'ApexRush');
  if (!fs.existsSync(dir) && fs.existsSync(old)) {
    try { fs.renameSync(old, dir); } catch { dir = old; }
  }
  app.setPath('userData', dir);
}
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

// SLAMLINE_GAME_DIR lets a dev run point Electron at the live source folder
const GAME_DIR = path.resolve(process.env.SLAMLINE_GAME_DIR || path.join(__dirname, 'game'));

app.whenReady().then(async () => {
  await session.defaultSession.clearCache();
  protocol.handle('app', async (req) => {
    let p = decodeURIComponent(new URL(req.url).pathname);
    if (p === '/' || p === '') p = '/index.html';
    const file = path.normalize(path.join(GAME_DIR, p));
    if (file !== GAME_DIR && !file.startsWith(GAME_DIR + path.sep)) return new Response('Forbidden', { status: 403 }); // (a sibling like game2\ is outside too)
    // local files: skip the HTTP cache so an updated game never runs stale modules
    const res = await net.fetch(pathToFileURL(file).toString());
    const headers = new Headers(res.headers);
    headers.set('Cache-Control', 'no-store');
    return new Response(res.body, { status: res.status, headers });
  });

  // videos from RECORD (recorder.js) go straight into Videos\SLAMLINE
  session.defaultSession.on('will-download', (e, item) => {
    if (!/\.(mp4|webm)$/i.test(item.getFilename())) return;
    const dir = path.join(app.getPath('videos'), 'SLAMLINE');
    fs.mkdirSync(dir, { recursive: true });
    item.setSavePath(path.join(dir, item.getFilename()));
  });

  Menu.setApplicationMenu(null);
  const win = new BrowserWindow({
    width: 1600,
    height: 900,
    backgroundColor: '#000000',
    title: 'SLAMLINE',
    show: false,
    autoHideMenuBar: true,
    webPreferences: { backgroundThrottling: false, sandbox: true, contextIsolation: true, preload: path.join(__dirname, 'preload.cjs') },
  });
  // links (GitHub issues, the privacy notice) open in the normal browser, never inside the game
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://')) { e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url); } });
  win.maximize();
  win.once('ready-to-show', () => win.show());
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen());
      e.preventDefault();
    }
  });
  updater.attach(win, GAME_DIR);
  win.loadURL('app://game/index.html');
});

app.on('window-all-closed', () => app.quit());
