// Updates the portable exe from inside the game (the prompt itself is game/src/updates.js).
//
// The website's version.json (written by tools/release.mjs) names the newest version, its exe on
// the GitHub release and that file's size and SHA-256. UPDATE NOW then goes like this:
//   1. download it next to the running Slamline.exe, as Slamline.new.exe.part; only once size and
//      hash are right does it get a name that can be started: Slamline.new.exe
//   2. start Slamline.new.exe, and quit as soon as it says it is alive (if it never does, the old
//      version just carries on)
//   3. a running exe can't be replaced, so the new version does that once the old one is gone:
//      it copies itself over Slamline.exe, and the next start clears Slamline.new.exe away
// Whatever breaks off on the way, there is always a whole Slamline.exe that works.
// The page can only ask for 'check', 'install' and 'cancel': no address or path ever comes from it.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { createHash } = require('crypto');

const MANIFEST = 'https://rehmozayub.github.io/slamline/version.json';
const RELEASES = 'https://github.com/RehmozAyub/slamline/releases/download/'; // the only place an exe may come from
const CHANNEL = 'slamline-update';
const CHECK_MS = 8000, STALL_MS = 30000, START_MS = 480000; // (a very busy PC took almost three minutes to unpack the exe; one that won't start is noticed at once)
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// version numbers part by part: 2.10 is newer than 2.9
function newer(a, b) {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}

// what version.json says, if it is a proper update for version `now`; anything odd counts as none
function checkManifest(m, now) {
  if (!m || typeof m !== 'object' || typeof m.version !== 'string' || !/^\d{1,4}\.\d{1,4}$/.test(m.version) || !newer(m.version, now)) return null;
  const { url, size, sha256 } = m.exe || {};
  if (url !== `${RELEASES}v${m.version}/Slamline.exe`) return null;
  if (!Number.isInteger(size) || size < 1e6 || size > 1e9 || typeof sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(sha256)) return null;
  return { version: m.version, line: typeof m.line === 'string' ? m.line.slice(0, 300) : '', url, size, sha256 };
}

const nextName = (exe) => exe.replace(/\.exe$/i, '.new.exe');
const swapTarget = (exe) => (/\.new\.exe$/i.test(exe) ? exe.replace(/\.new\.exe$/i, '.exe') : null);

const rm = (file) => { try { fs.rmSync(file, { force: true }); } catch {} };
const sizeOf = (file) => { try { return fs.statSync(file).size; } catch { return -1; } };
const problem = (code) => Object.assign(new Error(code), { code });

async function hashOf(file) {
  const h = createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) h.update(chunk);
  return h.digest('hex');
}

// download up.url to `file`, and make sure it is exactly the file version.json describes
async function download(fetch, up, file, signal, onBytes) {
  const stop = new AbortController();
  const cancel = () => stop.abort();
  signal.addEventListener('abort', cancel);
  let stall;
  const alive = () => { clearTimeout(stall); stall = setTimeout(cancel, STALL_MS); };
  let out;
  try {
    alive();
    const res = await fetch(up.url, { signal: stop.signal, cache: 'no-store' });
    if (!res.ok || !res.body || (res.url && !res.url.startsWith('https://'))) throw problem('offline');
    out = await fs.promises.open(file, 'w');
    const hash = createHash('sha256');
    let got = 0;
    for await (const chunk of res.body) {
      alive();
      got += chunk.length;
      if (got > up.size) throw problem('damaged');
      hash.update(chunk);
      await out.appendFile(chunk);
      onBytes(got);
    }
    if (got < up.size) throw problem('offline');
    if (hash.digest('hex') !== up.sha256) throw problem('damaged');
  } catch (e) {
    if (signal.aborted) throw problem('cancelled');
    if (e.code === 'ENOSPC') throw problem('disk');
    throw ['offline', 'damaged'].includes(e.code) ? e : problem('offline');
  } finally {
    clearTimeout(stall);
    signal.removeEventListener('abort', cancel);
    if (out) await out.close().catch(() => {});
  }
}

// --- starting the new version, and handing over to it ---------------------------------------
// The old version leaves this file; the new one takes it away to say "I'm up, you can go".
const flagFile = (pid) => path.join(os.tmpdir(), `slamline-update-${pid}`);

async function handOver(exe) {
  const flag = flagFile(process.pid);
  fs.writeFileSync(flag, '');
  // started the way this one was (same switches, so also the same profile folder)
  let child, gone = false;
  try {
    child = spawn(exe, process.argv.slice(1), { detached: true, stdio: 'ignore', cwd: path.dirname(exe), env: { ...process.env, SLAMLINE_UPDATE_FROM: String(process.pid) } });
    child.on('error', () => { gone = true; });
    child.on('exit', () => { gone = true; });
  } catch { gone = true; } // (Windows won't run it)
  for (const end = Date.now() + START_MS; Date.now() < end && !gone; await wait(150)) if (!fs.existsSync(flag)) { child.unref(); return; }
  rm(flag);
  if (!gone) child.kill();
  throw problem('start');
}

// First thing at startup: if an older version started this one, tell it to go and wait until it has
// (they share the folder with the settings and progress).
function begin() {
  const from = Number(process.env.SLAMLINE_UPDATE_FROM);
  delete process.env.SLAMLINE_UPDATE_FROM;
  if (!from) return;
  try { fs.unlinkSync(flagFile(from)); } catch { process.exit(0); } // it stopped waiting and carried on
  const there = () => { try { process.kill(from, 0); return true; } catch { return false; } };
  const nap = new Int32Array(new SharedArrayBuffer(4));
  for (const end = Date.now() + 20000; there() && Date.now() < end;) Atomics.wait(nap, 0, 0, 100);
}

// Once the game is up: put a new version in the old one's place, or clear away what an update left.
// Returns the running exe's name if the old one could not be replaced.
async function finish(exe, tries = 120) {
  const target = swapTarget(exe);
  if (!target) {
    const next = nextName(exe);
    if (sizeOf(next) === sizeOf(exe)) rm(next); // (another size: a newer version whose swap failed, still good)
    for (const part of [`${next}.part`, `${exe}.part`]) try { if (Date.now() - fs.statSync(part).mtimeMs > 600000) rm(part); } catch {}
    return null;
  }
  const part = `${target}.part`;
  let copied = false;
  for (let i = 0; i < tries; i++) {
    try {
      if (!copied) { await fs.promises.copyFile(exe, part); copied = true; }
      await fs.promises.rename(part, target);
      return null;
    } catch { await wait(1000); } // the old version is still closing
  }
  rm(part);
  return path.basename(exe);
}

function attach(win, gameDir) {
  const { app, ipcMain, net, session } = require('electron');
  const exe = process.env.PORTABLE_EXECUTABLE_FILE;
  const now = (fs.readFileSync(path.join(gameDir, 'src', 'version.js'), 'utf8').match(/VERSION = '([^']*)'/) || [])[1];
  const tell = (msg) => { if (!win.isDestroyed()) win.webContents.send(CHANNEL, msg); };
  let found = null, job = null;

  async function check() {
    found = null;
    if (!app.isPackaged || !now) return null;
    try {
      const res = await net.fetch(MANIFEST, { cache: 'no-store', signal: AbortSignal.timeout(CHECK_MS) });
      const text = res.ok ? await res.text() : '';
      if (text.length < 20000) found = checkManifest(JSON.parse(text), now);
    } catch {} // offline, or nothing sensible there: no update
    return found && { version: found.version, line: found.line };
  }

  async function install() {
    if (!found || job) return { error: 'offline' };
    const up = found, stop = job = new AbortController();
    const next = exe && nextName(exe), part = `${next}.part`;
    try {
      try {
        if (!exe) throw 0;
        fs.accessSync(exe, fs.constants.W_OK);
        fs.writeFileSync(part, '');
      } catch { throw problem('folder'); }
      if (sizeOf(next) !== up.size || (await hashOf(next)) !== up.sha256) { // (it may be there from last time)
        let said = 0;
        await download(net.fetch, up, part, stop.signal, (got) => { if (Date.now() - said > 100 || got === up.size) { said = Date.now(); tell({ got, size: up.size }); } });
        if (stop.signal.aborted) throw problem('cancelled');
        try { await fs.promises.rename(part, next); } catch { throw problem('folder'); }
      }
      tell({ starting: true });
      session.defaultSession.flushStorageData();
      try { await handOver(next); } catch (e) { rm(next); throw e; }
      app.quit();
      return { ok: true };
    } catch (e) {
      return { error: e.code || 'start' };
    } finally {
      rm(part);
      job = null;
    }
  }

  ipcMain.handle(CHANNEL, (e, ask) => {
    if (!e.senderFrame || !e.senderFrame.url.startsWith('app://game/')) return null;
    if (ask === 'check') return check();
    if (ask === 'install') return install();
    if (ask === 'cancel' && job) job.abort();
    return null;
  });
  if (exe) win.webContents.once('did-finish-load', () => finish(exe).then((name) => { if (name) tell({ stuck: name }); }));
}

module.exports = { begin, attach, newer, checkManifest, nextName, swapTarget, download, handOver, finish, RELEASES };
