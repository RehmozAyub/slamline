// VERSION X.Y IS OUT · UPDATE NOW / LATER: looked up once the title screen is up (and again when a game
// left open comes back to it), shown only there, never over a race or a room. No connection, a
// slow or an odd answer: nothing happens. LATER: not again until the next start.
//   website      compares with the version.js this same site serves; UPDATE NOW reloads past the caches
//                (on itch.io a build never changes under its address: a page load is always the newest one)
//   Windows exe  electron/updater.cjs looks, downloads, checks and swaps the exe
//   Android app  asks itch.io, where its apk lives, which one is up; UPDATE NOW opens the page there
// Nothing about the player is sent (PRIVACY.md).
import { VERSION } from './version.js';

const RELEASES = 'https://github.com/RehmozAyub/slamline/releases/latest';
const PAGES = 'https://rehmozayub.github.io/slamline/';
const ITCH_PAGE = 'https://rehmozayub.itch.io/slamline';
const AGAIN = 30 * 60e3; // a title screen shown this long (ms) after the last look looks again
const RELOADED = 'slamline.reloaded'; // the version this tab last reloaded for

// version numbers part by part: 2.10 is newer than 2.9 (updater.cjs has the same for the exe)
export function newer(a, b) {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}

// an answer ({ version, line }) worth a prompt, or null
export function usable(v, now = VERSION) {
  if (!v || !/^\d{1,4}\.\d{1,4}$/.test(v.version) || !newer(v.version, now)) return null;
  return { version: v.version, line: typeof v.line === 'string' ? v.line.slice(0, 300) : '' };
}

const within = (ms, promise) => Promise.race([promise, new Promise((r, fail) => setTimeout(fail, ms, new Error('slow')))]);
const json = (url) => within(8000, fetch(url, { cache: 'no-store', credentials: 'omit' }).then((r) => (r.ok ? r.json() : null)));
const open = (url) => { const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.click(); };

const WEB = {
  async look() {
    const v = await within(8000, import(`./version.js?${Date.now()}`));
    // (reloaded for it already and still the old one: the site isn't through with it yet)
    return sessionStorage.getItem(RELOADED) === v.VERSION ? null : { version: v.VERSION, line: v.LINE };
  },
  // fetch every file of the game anew, so the reload can't pick old ones out of the browser's cache
  async go(up, { fail, say }) {
    say(`LOADING <b>VERSION ${up.version}</b>`);
    const files = new Set([location.href.split('#')[0], ...performance.getEntriesByType('resource').map((e) => e.name).filter((u) => u.startsWith(location.origin) && /\.(js|css)$/.test(u))]);
    try { await within(30000, Promise.all([...files].map((u) => fetch(u, { cache: 'reload' })))); } catch { fail('NO CONNECTION. CHECK IT AND TRY AGAIN.'); return; }
    try { sessionStorage.setItem(RELOADED, up.version); } catch {}
    location.reload();
  },
};

const APP = {
  note: 'Opens the itch.io page: download it there and open it. Your progress stays.',
  async look() {
    // (MainActivity.java passes this one on to itch.io: { latest: '2.28-abc1234' })
    const version = String((await json('/itch-latest')).latest).split('-')[0];
    if (!usable({ version })) return null;
    const site = await json(`${PAGES}version.json`).catch(() => null);
    return { version, line: site && site.version === version ? site.line : '' };
  },
  go(up, { later }) { open(ITCH_PAGE); later(); },
};

const EXE_FAILS = {
  offline: 'THE DOWNLOAD BROKE OFF.', damaged: 'THE DOWNLOAD CAME THROUGH DAMAGED, SO IT WAS THROWN AWAY.', disk: 'NOT ENOUGH ROOM ON THE DISK.',
  start: 'THE NEW VERSION DID NOT START.', folder: 'THE GAME CAN\'T REPLACE ITSELF IN THIS FOLDER. THE DOWNLOAD PAGE IS OPEN IN YOUR BROWSER.',
};
const EXE = {
  look: () => window.SlamlineUpdate.ask('check'),
  async go(up, { fail, say, prompt }) {
    say(`GETTING <b>VERSION ${up.version}</b>`, { bar: 0, items: [['CANCEL', () => window.SlamlineUpdate.ask('cancel')]] });
    const { error } = await window.SlamlineUpdate.ask('install');
    if (error === 'cancelled') prompt();
    else if (error) { if (error === 'folder') open(RELEASES); fail(`${EXE_FAILS[error] || EXE_FAILS.offline} YOU STILL HAVE VERSION ${VERSION}.`, error !== 'folder'); }
  },
};

export class Updates {
  constructor(game) {
    this.game = game;
    this.how = window.SlamlineUpdate ? EXE : window.SlamlineAndroid ? APP : /^https?:$/.test(location.protocol) ? WEB : null;
    this.found = null; // { version, line }
    this.over = false; // LATER, until the next start
    this.checked = -Infinity;
    const t = document.createElement('template');
    t.innerHTML = `<section id="s-update" class="screen dim">
      <h1 class="head"></h1>
      <div class="up-text"><p class="up-line"></p><div class="loadbar"><i></i></div><p class="up-note"></p><div class="menu" id="m-update"></div></div>
    </section>`;
    this.screen = t.content.firstChild;
    game.ui.root.insertBefore(this.screen, game.ui.root.querySelector('#rotate'));
    game.ui.screens.update = this.screen;
    game.ui.onMenuClick('m-update', (i) => { this.index = i; this.pick(i); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && game.state === 'title') this.onTitle(); });
    if (window.SlamlineUpdate) window.SlamlineUpdate.on((m) => this.progress(m));
  }

  // every time the title screen comes up
  onTitle() {
    if (this.stuck || (this.found && !this.over)) this.offer();
    else if (this.how && !this.over && Date.now() - this.checked > AGAIN) this.check();
  }

  async check() {
    this.checked = Date.now();
    try { this.found = usable(await this.how.look()); } catch {} // offline or slow: next time
    if (this.found) this.offer();
  }

  // a moment after the title (if the player is off somewhere by then: next time)
  offer() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { if (this.game.state === 'title' && !this.game.onlineFlow.active) this.prompt(); }, 600);
  }

  prompt() {
    this.game.state = 'update';
    this.game.audio.blip(760, 0.06, 0.08);
    if (this.stuck) { this.say(`<b>VERSION ${VERSION}</b> IS RUNNING`, { line: `THE OLD FILE COULD NOT BE REPLACED. FROM NOW ON START ${this.stuck}, IN THE SAME FOLDER.`, items: [['OK', () => this.later()]] }); this.stuck = null; }
    else this.say(`<b>VERSION ${this.found.version}</b> IS OUT`, { line: this.found.line, note: this.how.note, items: [['UPDATE NOW', () => this.go()], ['LATER', () => this.later()]] });
  }

  go() {
    this.how.go(this.found, {
      say: (...a) => this.say(...a),
      later: () => this.later(),
      prompt: () => this.prompt(),
      fail: (line, again = true) => this.say('<b>UPDATE</b> FAILED', { line, items: again ? [['TRY AGAIN', () => this.go()], ['LATER', () => this.later()]] : [['OK', () => this.later()]] }),
    });
  }

  later() {
    this.over = true;
    this.game.showTitle();
  }

  // the exe's download: { got, size } in bytes, { starting }, or { stuck: file } after a swap that failed
  progress({ got, size, starting, stuck }) {
    if (stuck) { this.stuck = stuck; if (this.game.state === 'title') this.offer(); }
    else if (starting) this.say(`STARTING <b>VERSION ${this.found.version}</b>`, { bar: 1, note: 'It opens by itself. This can take a minute.' });
    else if (size) this.bar(got / size, `${Math.round(got / 1e6)} / ${Math.round(size / 1e6)} MB`);
  }

  // head: html of our own; line and note are plain text. items: [label, what it does], Esc takes the last
  say(head, { line = '', note = '', bar = null, items = [] } = {}) {
    const q = (s) => this.screen.querySelector(s);
    q('.head').innerHTML = head;
    q('.up-line').textContent = line;
    q('.loadbar').style.display = bar === null ? 'none' : '';
    this.bar(bar || 0, note);
    this.items = items;
    this.index = 0;
    this.since = performance.now();
    this.game.ui.show('update');
    this.render();
  }

  bar(share, note) {
    this.screen.querySelector('.loadbar i').style.transform = `scaleX(${share})`;
    this.screen.querySelector('.up-note').textContent = note;
  }

  render() { this.game.ui.menu('m-update', this.items.map(([label]) => ({ label })), this.index); }

  // (a press meant for the screen before doesn't count)
  pick(i) { if (this.items[i] && performance.now() - this.since > 450) { this.game.audio.blip(900, 0.06, 0.1); this.items[i][1](); } }

  onAction(a) {
    const n = this.items.length;
    if (n > 1 && ['up', 'down', 'left', 'right'].includes(a)) { this.index = (this.index + (a === 'up' || a === 'left' ? n - 1 : 1)) % n; this.game.audio.blip(600, 0.03, 0.06); this.render(); }
    if (a === 'confirm') this.pick(this.index);
    if (a === 'back') this.pick(n - 1);
  }
}
