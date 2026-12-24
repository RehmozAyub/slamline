// Anonymous play stats and the feedback form's delivery, for SLAMLINE's own small server
// (what is sent and why is in PRIVACY.md).
// Every few minutes the game sends what happened since last time: how long it was open and
// played, races started / finished / quit (track, car, finishing place), one frame-rate sample,
// online room counts and any errors. The first message of a session also says which kind of
// browser it is, a few settings, and how many days ago this device first played (see `days`).
// There is no player ID: `sid` is made up each time the game starts and lives only in
// memory, so two sessions can't be linked. Settings → SHARE PLAY STATS turns it off. Only the
// official game sends: the web version on GitHub Pages (and its copy on itch.io), and the Windows exe and the
// Android app, whose builds carry a key in official.json (never in the repository). Dev servers send nothing
// (set localStorage 'slamline.statsDebug' to see what would go in the console).
import { VERSION } from './version.js';
import { IS_MOBILE } from './config.js';

export const SERVER = 'https://slamline-stats.slamline.workers.dev';
const PAGES = 'https://rehmozayub.github.io';
// the Android app serves its bundled game from this address inside its WebView (android/.../MainActivity.java)
const ANDROID_APP = 'https://appassets.androidplatform.net';
// itch.io serves browser games from its own hosts (one shared by every game there)
export const ITCH = /^https:\/\/(html(-classic)?\.itch\.zone|v6p9d9t4\.ssl\.hwcdn\.net)$/;
const BEAT = 5 * 60; // seconds between beats
const IDLE = 120; // seconds without any input before the time stops counting as played
const MAX_ERRORS = 20; // per session
const FIRST_DAY = 'slamline.firstDay', LAST_DAY = 'slamline.lastDay'; // only while stats are on
const utcDay = () => new Date().toISOString().slice(0, 10);

// the kind of browser, coarsely (for telling e.g. a Safari-only error from a Chrome one)
function browserKind() {
  const ua = navigator.userAgent || '';
  if (location.protocol === 'app:') return 'exe';
  if (/SlamlineAndroid/.test(ua)) return 'android-app';
  const os = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'ios' : /Android/.test(ua) ? 'android' : /Windows/.test(ua) ? 'windows' : /Mac OS X/.test(ua) ? 'mac' : /Linux|CrOS/.test(ua) ? 'linux' : 'other';
  const b = /SamsungBrowser/.test(ua) ? 'samsung' : /Edg\//.test(ua) ? 'edge' : /Firefox|FxiOS/.test(ua) ? 'firefox' : /OPR\//.test(ua) ? 'opera' : /CriOS|Chrome/.test(ua) ? 'chrome' : /Safari/.test(ua) ? 'safari' : 'other';
  return `${b}-${os}`;
}

export class PlayStats {
  constructor(game) {
    this.game = game;
    this.sid = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(36).padStart(2, '0')).join('');
    const onItch = ITCH.test(location.origin), phone = IS_MOBILE || (navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches);
    const exe = location.protocol === 'app:';
    const app = location.origin === ANDROID_APP && /SlamlineAndroid/.test(navigator.userAgent || '');
    this.platform = exe ? 'exe' : app ? 'android' : (onItch ? 'itch-' : 'web-') + (phone ? 'phone' : 'desktop');
    this.debug = false;
    try { this.debug = !!localStorage.getItem('slamline.statsDebug'); } catch {}
    this.buildKey = null;
    this.official = location.origin === PAGES || onItch;
    // the exe and the app prove they're official builds with the key their build put in official.json
    if (exe || app) {
      fetch('official.json').then((r) => (r.ok ? r.json() : null)).then((j) => { if (j && j.key) { this.buildKey = j.key; this.official = true; } }).catch(() => {});
    }
    this.reset();
    this.started = false; // the first beat (counts the session) has gone
    this.sinceBeat = 0;
    this.lastActive = performance.now();
    this.errorCount = 0;
    this.race = null; // the race under way: { t, m, mi, c, n }

    const active = () => { this.lastActive = performance.now(); };
    for (const ev of ['keydown', 'pointerdown', 'pointermove', 'wheel', 'touchstart']) window.addEventListener(ev, active, { passive: true, capture: true });
    window.addEventListener('error', (e) => this.error(e.error || e.message, e.filename, e.lineno));
    window.addEventListener('unhandledrejection', (e) => this.error(e.reason));
    // leaving: send what's left (the page may not get another chance)
    // (`away` tells the server the game went to the background, so it isn't counted as playing now)
    document.addEventListener('visibilitychange', () => this.send(document.hidden));
    window.addEventListener('pagehide', () => this.send(true));
  }

  get on() { return this.game.settings.shareStats !== false && (this.official || this.debug); }

  reset() {
    this.open = 0; this.active = 0;
    this.races = [];
    this.online = { hosted: 0, players: 0, failed: 0, ok: 0 };
    this.fps = { sum: 0, n: 0 };
    this.errors = [];
  }

  // every frame: dt in seconds, racing = a race is being driven (for the frame-rate sample)
  tick(dt, racing) {
    if (!this.on) return;
    if (!this.started) { this.started = true; this.send(); }
    this.open += dt;
    if (this.padActive() || performance.now() - this.lastActive < IDLE * 1000) this.active += dt;
    if (racing && dt > 0) { this.fps.sum += 1 / dt; this.fps.n++; }
    this.sinceBeat += dt;
    if (this.sinceBeat >= BEAT) this.send();
  }

  padActive() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p || !p.connected) continue;
      if (p.buttons.some((b) => b.pressed) || p.axes.some((a) => Math.abs(a) > 0.3)) { this.lastActive = performance.now(); return true; }
    }
    return false;
  }

  // races: mode solo | split | online; car = player 1's car index, field = cars in the race
  raceStarted(track, mode, mirrored, car, field) {
    this.raceEnded('quit');
    this.race = { t: track, m: mode, mi: mirrored ? 1 : 0, c: car, n: field };
    this.races.push({ ...this.race, r: 'start' });
  }

  // 'finish' (with player 1's place) or 'quit'; nothing if no race is under way
  raceEnded(result, pos) {
    if (!this.race) return;
    this.races.push({ ...this.race, r: result, ...(result === 'finish' && pos ? { pos } : {}) });
    this.race = null;
  }

  roomHosted() { this.online.hosted++; }
  roomPlayers(n) { this.online.players += n; }
  connectFailed() { this.online.failed++; }
  connectOk() { this.online.ok++; }

  // how many days ago this device first played (31 = a month or more, or before this was counted),
  // and whether this is its first session today. Only these two numbers are sent: the dates stay
  // on the device, and turning SHARE PLAY STATS off deletes them (forget).
  days() {
    try {
      const today = utcDay();
      let first = localStorage.getItem(FIRST_DAY);
      if (!first) {
        const p = this.game.settings.progress || {};
        const played = p.totalTakedowns > 0 || Object.keys(this.game.settings.bestLaps || {}).length > 0;
        first = played ? 'before' : today; // someone who played before this was counted isn't new
        localStorage.setItem(FIRST_DAY, first);
      }
      const firstToday = localStorage.getItem(LAST_DAY) !== today;
      localStorage.setItem(LAST_DAY, today);
      const age = first === 'before' ? 31 : Math.min(31, Math.max(0, Math.round((Date.parse(today) - Date.parse(first)) / 86400000)));
      return { age, first: firstToday ? 1 : 0 };
    } catch { return null; }
  }

  forget() { try { localStorage.removeItem(FIRST_DAY); localStorage.removeItem(LAST_DAY); } catch {} }

  // the settings worth knowing about (which defaults people keep)
  settingsSnapshot() {
    const s = this.game.settings;
    const cfg = { as: s.assist !== false ? 1 : 0, gq: s.quality || 'auto', cars: s.cars, mir: s.mirror !== false ? 1 : 0, snd: s.master > 0 ? 1 : 0, mus: s.music > 0 ? 1 : 0 };
    if (this.platform.endsWith('phone') || this.platform === 'android') cfg.st = s.steering;
    return cfg;
  }

  // an uncaught error: its kind and message, plus where in the game's own code (file name and
  // line only; the server strips anything that still looks like a path)
  error(err, file, line) {
    if (this.errorCount >= MAX_ERRORS) return;
    const kind = (err && err.name) || 'Error';
    let msg = String((err && err.message) || err || '').slice(0, 120);
    const where = (file && file.split('/').pop()) || ((err && err.stack) || '').split('\n').map((l) => l.match(/([\w.-]+\.js):(\d+)/)).find(Boolean)?.slice(1).join(':');
    if (where) msg += ` (${file ? `${where}:${line}` : where})`;
    if (!msg || this.errors.some((e) => e.m === msg)) return;
    this.errorCount++;
    this.errors.push({ k: kind, m: msg });
  }

  send(away = false) {
    if (!this.on || !this.started) return;
    const body = { sid: this.sid, v: VERSION, p: this.platform, br: this.browser || (this.browser = browserKind()), open: Math.round(this.open), active: Math.round(this.active) };
    if (!this.introduced) { this.introduced = true; const d = this.days(); if (d) body.ret = d; body.cfg = this.settingsSnapshot(); }
    if (away) body.away = 1;
    if (this.races.length) body.races = this.races.slice(0, 30);
    if (this.online.hosted || this.online.players || this.online.failed || this.online.ok) body.online = this.online;
    if (this.fps.n > 30) body.perf = { q: this.game.qualityName, fps: Math.round(this.fps.sum / this.fps.n) };
    if (this.errors.length) body.errors = this.errors.slice(0, 5);
    this.reset();
    this.sinceBeat = 0;
    post('/v1/beat', body, this);
  }
}

// POST to the server as text/plain (a "simple" request, so the browser needs no preflight and
// it still goes out while the page closes). The exe and the Android app add their build key to the body.
export function post(path, body, stats) {
  const payload = { ...body };
  if (stats && stats.buildKey) payload.bk = stats.buildKey;
  if (stats && stats.debug && !stats.official) { console.info('[stats]', path, payload); return Promise.resolve({ ok: true, debug: true }); }
  return fetch(SERVER + path, { method: 'POST', body: JSON.stringify(payload), headers: { 'content-type': 'text/plain' }, keepalive: true, mode: 'cors', credentials: 'omit' })
    .then((r) => r.json().catch(() => ({})).then((j) => ({ ok: r.ok, status: r.status, ...j })))
    .catch(() => ({ ok: false, status: 0 }));
}
