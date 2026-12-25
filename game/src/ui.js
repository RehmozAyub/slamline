// DOM overlay: menus, HUD, popups, countdown, results.
import { formatTime } from './race.js';
import { POWERS, POWER_IDS } from './powerups.js';
import { CODE_LEN } from './net/protocol.js';
import { powerIconURL } from './powerIcons.js';

const icon = (id) => `<img class="picon" src="${powerIconURL(id)}" alt="">`;

const $ = (sel, el = document) => el.querySelector(sel);

// The shape of a track for the track screen (inline SVG, worked out once per map): the road, the
// start line, any set pieces and a light running round it. No scenery is built for it.
const shapes = new Map();
export function trackShape(m) {
  if (shapes.has(m.id)) return shapes.get(m.id);
  const pts = m.layout.points;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [x, , z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const W = 100, H = 62, pad = 5;
  const k = Math.min((W - pad * 2) / (x1 - x0), (H - pad * 2) / (z1 - z0));
  const map = (x, z) => [(W / 2 + (x - (x0 + x1) / 2) * k).toFixed(1), (H / 2 + (z - (z0 + z1) / 2) * k).toFixed(1)];
  const d = pts.map(([x, , z], i) => `${i ? 'L' : 'M'}${map(x, z).join(' ')}`).join('') + 'Z';
  const [sx, sy] = map(pts[0][0], pts[0][2]);
  // set pieces (loops, corkscrews, helixes, jumps, wall-rides) get a marker
  const loops = (m.layout.features || []).filter((f) => f.type !== 'tunnel').map((f) => { const c = f.at || [(f.from[0] + f.to[0]) / 2, (f.from[1] + f.to[1]) / 2]; const [lx, ly] = map(c[0], c[1]); return `<circle class="lp" cx="${lx}" cy="${ly}" r="3.4"/>`; }).join('');
  const svg = `<svg class="tmap" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet"><path class="rd0" d="${d}"/><path class="rd" pathLength="1" d="${d}"/>${loops}<rect class="st" x="${sx - 1.8}" y="${sy - 1.8}" width="3.6" height="3.6"/><circle class="go" r="1.7"><animateMotion dur="11s" repeatCount="indefinite" path="${d}"/></circle></svg>`;
  shapes.set(m.id, svg);
  return svg;
}

// touch screens: BACK / NEXT buttons in the corner of a menu screen (they send 'back' / 'confirm')
const tnav = (go = '') => `<div class="tnav"><b data-a="back">◀ BACK</b>${go ? `<b data-a="confirm" class="go">${go} ▶</b>` : ''}</div>`;

export class UI {
  constructor(root) {
    this.root = root;
    root.innerHTML = /* html */ `
      <div id="fade"></div>
      <section id="s-loading" class="screen show">
        <div class="logo"><span class="l1">SLAM</span><span class="l2">LINE</span></div>
        <div class="loadbar"><i></i></div>
        <div class="loadtext">WARMING UP ENGINES</div>
      </section>

      <section id="s-title" class="screen">
        <div class="logo big"><span class="l1">SLAM</span><span class="l2">LINE</span></div>
        <div class="tagline">TAKEDOWN RACING</div>
        <div class="menu" id="m-title"></div>
        <div class="press">PRESS ENTER</div>
      </section>

      <section id="s-tracks" class="screen">
        <canvas class="tw-bg"></canvas>
        <div class="tw-map"></div>
        <div class="tw-wheel"><canvas class="tw-rim"></canvas><canvas class="tw-lens"></canvas></div>
        <div class="tw-names"></div>
        <div class="tw-info"></div>
        <div class="tw-load"><div class="loadbar"><i></i></div><span></span></div>
        <h1 class="head"><b>SELECT</b> TRACK</h1>
        <div class="hints">↑ ↓ TURN &nbsp;·&nbsp; ENTER CONFIRM &nbsp;·&nbsp; ESC BACK</div>
        ${tnav('NEXT')}
      </section>

      <section id="s-cars" class="screen">
        <canvas class="tw-bg"></canvas>
        <div class="tw-wheel"><canvas class="tw-rim"></canvas><canvas class="tw-lens"></canvas></div>
        <div class="tw-names"></div>
        <div class="tw-info"></div>
        <h1 class="head"><b>SELECT</b> CAR</h1>
        <div class="paintshop">
          <div class="pshead"><span class="arrow">◀</span><b id="paintname"></b><em id="paintfinish"></em><span class="arrow">▶</span></div>
          <div class="swatches" id="swatches"></div>
          <div class="plock" id="paintlock"></div>
        </div>
        <div class="hints">↑ ↓ CAR &nbsp;·&nbsp; ← → PAINT &nbsp;·&nbsp; ENTER RACE &nbsp;·&nbsp; ESC BACK</div>
        ${tnav('RACE')}
      </section>

      <section id="s-settings" class="screen">
        <h1 class="head"><b>SETTINGS</b></h1>
        <div class="menu wide" id="m-settings"></div>
        <div class="hints">↑ ↓ SELECT &nbsp;·&nbsp; ← → CHANGE &nbsp;·&nbsp; ESC BACK</div>
        <div class="controls">
          <div><b>W / ↑</b> Accelerate</div><div><b>S / ↓</b> Brake / Reverse</div>
          <div><b>A D / ← →</b> Steer</div><div><b>SPACE</b> Handbrake / Drift</div>
          <div><b>SHIFT</b> Boost</div><div><b>C</b> Camera</div>
          <div><b>E</b> Use power-up</div><div><b>R</b> Reset car</div>
          <div><b>H</b> Drive assist on/off</div><div><b>ESC</b> Pause</div>
          <div class="pad">Gamepad: RT/LT drive · A boost · X drift · LB power-up · Y camera · BACK assist</div>
        </div>
        ${tnav()}
      </section>

      <section id="s-hud" class="screen hud"></section>

      <section id="s-howto" class="screen">
        <h1 class="head"><b>HOW TO</b> PLAY</h1>
        <div class="howto">
          <dl>
            <dt>RACE</dt><dd>3 laps. Finish first. Look for <b>shortcuts</b>.</dd>
            <dt>TAKEDOWNS</dt><dd>Ram rivals hard or push them into a wall. Hit a wall head-on and you crash.</dd>
            <dt>BOOST</dt><dd><b>Drift</b>, <b>squeeze past</b> cars, <b>slipstream</b> and wreck rivals to fill it.</dd>
            <dt>DRIVE ASSIST</dt><dd>Helps you off walls and round bends. Turn it off <span class="k-in">with <b>H</b></span><span class="t-in">in the pause menu</span>.</dd>
            <dt>ONLINE</dt><dd><b>HOST</b> gives you a ${CODE_LEN}-character code. Friends pick <b>JOIN</b> and type it.</dd>
          </dl>
          <dl class="touchonly">
            <dt>STEER</dt><dd><b>◀ ▶</b> on the left. The car accelerates by itself.</dd>
            <dt>DRIFT</dt><dd>Hold it as you turn into a bend.</dd>
            <dt>BRAKE</dt><dd>Hold it to stop, keep holding to reverse.</dd>
            <dt>BOOST</dt><dd>Tap to fire, tap again to stop. Tap just before GO for a <b>perfect start</b>.</dd>
            <dt>POWER</dt><dd>Tap to use the power-up you hold.</dd>
            <dt>↺</dt><dd>Puts you back on the road.</dd>
          </dl>
          <table class="keys keysonly">
            <tr><th></th><th>KEYBOARD</th><th>PLAYER 2</th><th>GAMEPAD</th></tr>
            <tr><td>Drive</td><td>WASD or arrows</td><td>Arrows</td><td>RT · LT · Stick</td></tr>
            <tr><td>Drift</td><td>Space</td><td>Right Ctrl or 0</td><td>X</td></tr>
            <tr><td>Boost</td><td>Shift</td><td>Right Shift</td><td>A</td></tr>
            <tr><td>Power-up</td><td>E</td><td>Enter</td><td>LB</td></tr>
            <tr><td>Drive assist</td><td>H</td><td>[</td><td>Back</td></tr>
            <tr><td>Camera</td><td>C</td><td>\\</td><td>Y</td></tr>
            <tr><td>Reset car</td><td>R</td><td>]</td><td></td></tr>
            <tr><td>Pause</td><td>Esc</td><td>Esc</td><td>Start</td></tr>
          </table>
          <div class="hpow">
            <h2>POWER-UPS <span>Drive through a block to grab one</span></h2>
            ${POWER_IDS.map((id) => `<p>${icon(id)}<b style="color:${POWERS[id].color}">${POWERS[id].name}</b>${POWERS[id].desc}</p>`).join('')}
          </div>
        </div>
        <div class="hints">ENTER / ESC BACK</div>
        ${tnav()}
      </section>

      <section id="s-pause" class="screen dim">
        <h1 class="head"><b>PAUSED</b></h1>
        <div class="menu" id="m-pause"></div>
      </section>

      <section id="s-results" class="screen dim">
        <h1 class="head" id="r-head"><b>RESULTS</b></h1>
        <div class="r-extra" id="r-extra"></div>
        <div class="results" id="results"></div>
        <div class="menu row" id="m-results"></div>
      </section>

      <div id="rotate"><div class="phone"></div>ROTATE YOUR PHONE</div>

      <section id="s-error" class="screen">
        <h1 class="head"><b>GRAPHICS</b> ERROR</h1>
        <p class="err" id="errtext"></p>
      </section>
    `;
    this.screens = {};
    for (const s of root.querySelectorAll('.screen')) this.screens[s.id.slice(2)] = s;
    this.current = 'loading';
    this.chainLen = 2 * Math.PI * 17;
    this.setViews(1);
  }

  // Build one HUD per player. In split screen each HUD fills its half of the screen.
  // Returns the minimap canvases.
  setViews(n) {
    const host = this.screens.hud;
    host.classList.toggle('split', n > 1);
    host.innerHTML = '';
    this.huds = [];
    for (let i = 0; i < n; i++) {
      const v = document.createElement('div');
      v.className = `hudview v${i}`;
      v.innerHTML = /* html */ `<div class="hudinner">
        <div class="h-pos">${n > 1 ? `<div class="ptag p${i + 1}">PLAYER ${i + 1}</div>` : ''}<div class="lbl">POS</div><div class="big"><span class="x-pos">1</span><small>/<span class="x-total">8</span></small></div>
          <div class="h-lap">LAP <span class="x-lap">1</span>/<span class="x-laps">3</span></div></div>
        <div class="h-times">
          <div class="row"><span class="lbl">LAP</span><span class="x-laptime">0:00.00</span></div>
          <div class="row dim"><span class="lbl">BEST</span><span class="x-best">--:--.--</span></div>
          <div class="row td"><span class="lbl">TAKEDOWNS</span><span class="x-td">0</span></div>
        </div>
        <div class="h-center"><div class="h-banner"></div></div>
        <div class="popups"></div>
        <div class="sigcards"></div>
        <div class="countdown"></div>
        <canvas class="minimap" width="200" height="200"></canvas>
        <div class="h-boost">
          <div class="mult"><span>×1</span><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" class="x-chain"/></svg></div>
          <div class="bar"><div class="fill x-boost"></div><div class="segs">${'<i></i>'.repeat(10)}</div></div>
          <div class="lbl">BOOST</div>
        </div>
        <div class="h-power"><div class="pic"><img alt=""></div><div class="pname"></div><div class="pkey">E</div></div>
        <div class="h-assist">ASSIST</div>
        <div class="h-speedo">
          <svg viewBox="0 0 200 200" class="gauge">
            <path d="M 30 150 A 80 80 0 1 1 170 150" class="track"/>
            <path d="M 30 150 A 80 80 0 1 1 170 150" class="rpm x-rpm"/>
          </svg>
          <div class="spd"><span class="x-speed">0</span><small>KM/H</small></div>
          <div class="gear">GEAR <b class="x-gear">1</b></div>
        </div>
      </div>`;
      host.appendChild(v);
      const q = (c) => v.querySelector(c);
      const el = {
        view: v, pos: q('.x-pos'), total: q('.x-total'), lap: q('.x-lap'), laps: q('.x-laps'), laptime: q('.x-laptime'), best: q('.x-best'),
        td: q('.x-td'), boost: q('.x-boost'), mult: q('.mult'), chain: q('.x-chain'), speed: q('.x-speed'), gear: q('.x-gear'),
        rpm: q('.x-rpm'), banner: q('.h-banner'), popups: q('.popups'), countdown: q('.countdown'), power: q('.h-power'),
        minimap: q('.minimap'), assist: q('.h-assist'), sigcards: q('.sigcards'), last: {},
      };
      el.chain.style.strokeDasharray = `${this.chainLen}`;
      this.huds.push(el);
    }
    this.rpmLen = this.huds[0].rpm.getTotalLength() || 380;
    for (const h of this.huds) h.rpm.style.strokeDasharray = `${this.rpmLen}`;
    return this.huds.map((h) => h.minimap);
  }

  show(name) {
    for (const [k, s] of Object.entries(this.screens)) {
      if (k === name) s.classList.add('show');
      else if (!(name === 'pause' && k === 'hud') && !(name === 'results' && k === 'hud')) s.classList.remove('show');
    }
    this.current = name;
  }

  overlay(name, on) { this.screens[name].classList.toggle('show', on); }

  // ms: how long the bar takes to get there (see PickWheel.progress)
  loading(p, text, ms = 400) {
    $('.loadbar i', this.screens.loading).style.transitionDuration = `${ms}ms`;
    $('.loadbar i', this.screens.loading).style.transform = `scaleX(${p})`;
    if (text) $('.loadtext', this.screens.loading).textContent = text;
  }

  fade(on) { $('#fade').classList.toggle('on', on); }

  // Generic vertical/horizontal menu. items: [{label, value?}]
  menu(id, items, index) {
    const el = $(`#${id}`);
    el.innerHTML = items.map((it, i) => `<div class="item${i === index ? ' sel' : ''}${it.disabled ? ' off' : ''}" data-i="${i}"><span>${it.label}</span>${it.value !== undefined ? `<em>${it.value}</em>` : ''}</div>`).join('');
    return el;
  }

  onMenuClick(id, fn) {
    $(`#${id}`).addEventListener('click', (e) => {
      const it = e.target.closest('.item');
      if (it) fn(Number(it.dataset.i), e);
    });
  }

  // the name block beside the wheel (pickWheel.js). m: the map, null for RANDOM (one of `count`);
  // length in m; prog: { stars: [bool x3], sigs: found, sigTotal }; best: best lap in s
  trackInfo(m, i, count, { length, prog, cars, best }) {
    if (!m) return `<div class="num">ANY OF THE ${count}</div><div class="name">RANDOM</div><div class="tag">Picked at the start line</div><div class="meta"><span>${cars} CARS</span></div>`;
    const stars = prog.stars.map((s) => `<i class="${s ? 'on' : ''}">★</i>`).join('');
    return `<div class="num">${String(i + 1).padStart(2, '0')} / ${count}</div><div class="name">${m.name}</div><div class="tag">${m.tagline}</div>
      <div class="meta"><span class="wx">${m.weatherLabel || ''}</span><span>${(length / 1000).toFixed(2)} KM</span><span>${cars} CARS</span>${best ? `<span>BEST ${formatTime(best)}</span>` : ''}</div>
      <div class="prog"><span class="stars">${stars}</span><span>SIGNATURES ${prog.sigs}/${prog.sigTotal}</span></div>`;
  }

  // the same for a car
  carInfo(car, i, count) {
    const bars = [['SPEED', car.stats.speed], ['ACCEL', car.stats.accel], ['HANDLING', car.stats.handling], ['STRENGTH', car.stats.strength]]
      .map(([k, v]) => `<div class="stat"><span>${k}</span><div class="sbar"><i style="width:${Math.round(v * 100)}%"></i></div></div>`).join('');
    return `<div class="num">${String(i + 1).padStart(2, '0')} / ${String(count).padStart(2, '0')}</div><div class="name">${car.name}</div><div class="tag">${car.desc}</div><div class="perk"><b>${car.ability.name}</b>${car.ability.text}</div><div class="stats">${bars}</div>`;
  }

  // whose car is being picked (split screen)
  carHead(who = '') { $('#s-cars .head').innerHTML = who ? `<b>${who}</b> SELECT CAR` : '<b>SELECT</b> CAR'; }

  // The paints in two rows: the ones everybody has, and under them the ones to earn (dark, with a
  // corner of the colour and a bar that fills up, until they are). unlocked[i]: paint i is available;
  // lockText(p): what unlocks it; progressOf(p): { have, need }
  paintPanel(paints, paintIndex, unlocked = null, lockText = () => '', progressOf = () => null) {
    const open = (i) => !unlocked || unlocked[i];
    $('#swatches').innerHTML = paints.map((p, i) => {
      const pr = open(i) ? null : progressOf(p);
      const bar = pr ? `<u><span style="width:${Math.round((pr.have / pr.need) * 100)}%"></span></u>` : '';
      return `<i class="${i === paintIndex ? 'sel' : ''}${open(i) ? '' : ' locked'}${p.finish ? ' ' + p.finish : ''}" data-i="${i}" style="--c:#${p.hex.toString(16).padStart(6, '0')}">${bar}</i>`;
    }).join('');
    this.paintInfo(paints, paintIndex, open(paintIndex), lockText, progressOf);
  }

  // name and finish of paint i (hovered or picked); for a locked one what unlocks it
  paintInfo(paints, i, isOpen = true, lockText = () => '', progressOf = () => null) {
    const p = paints[i];
    const name = $('#paintname');
    name.textContent = p.name.toUpperCase();
    name.style.setProperty('--c', `#${p.hex.toString(16).padStart(6, '0')}`);
    $('#paintfinish').textContent = { chrome: 'CHROME', metal: 'BRUSHED METAL' }[p.finish] || 'METALLIC';
    const pr = isOpen ? null : progressOf(p);
    $('#paintlock').textContent = isOpen ? '' : `LOCKED · EARN ${lockText(p)}${pr ? ` · ${pr.have} / ${pr.need}` : ''}`;
  }

  hud(d, i = 0) {
    const e = this.huds[i];
    if (!e) return;
    const L = e.last;
    const set = (k, el, v) => { if (L[k] !== v) { L[k] = v; el.textContent = v; } };
    set('pos', e.pos, d.position);
    set('total', e.total, d.total);
    set('lap', e.lap, d.lap);
    set('laps', e.laps, d.laps);
    set('lt', e.laptime, formatTime(d.lapTime));
    set('best', e.best, formatTime(d.bestLap));
    set('td', e.td, d.takedowns);
    set('speed', e.speed, Math.round(d.speed));
    set('gear', e.gear, d.gear);
    e.boost.style.width = `${(d.boost * 100).toFixed(1)}%`;
    e.view.classList.toggle('boosting', d.boosting);
    e.view.classList.toggle('crashcam', d.camera);
    const m = `×${d.multiplier}`;
    if (L.mult !== m) { L.mult = m; e.mult.firstElementChild.textContent = m; e.mult.classList.remove('bump'); void e.mult.offsetWidth; e.mult.classList.add('bump'); }
    e.mult.classList.toggle('active', d.multiplier > 1 || d.chain > 0);
    e.chain.style.strokeDashoffset = `${this.chainLen * (1 - d.chain)}`;
    e.rpm.style.strokeDashoffset = `${this.rpmLen * (1 - Math.min(1, d.rpm))}`;
    const pw = d.power || '';
    if (L.power !== pw || L.pkey !== d.powerKey) {
      L.power = pw;
      L.pkey = d.powerKey;
      const el = e.power;
      el.className = `h-power ${pw ? 'show' : ''} p-${pw}`;
      if (pw) $('.pic img', el).src = powerIconURL(pw);
      $('.pname', el).textContent = pw ? POWERS[pw].name : '';
      $('.pkey', el).textContent = d.powerKey || 'E';
    }
    if (L.assist !== d.assist) { L.assist = d.assist; e.assist.classList.toggle('on', !!d.assist); }
    const banner = d.wrongWay ? 'WRONG WAY' : d.incoming ? 'INCOMING!' : d.drama ? d.drama : d.drafting ? 'SLIPSTREAM' : '';
    const kind = d.wrongWay || d.incoming ? 'bad ' : d.drama && banner === d.drama ? 'hot ' : '';
    if (L.banner !== banner) { L.banner = banner; e.banner.textContent = banner; e.banner.className = `h-banner ${banner ? kind + 'show' : ''}`; }
  }

  popup(title, sub = '', kind = '', i = 0) {
    const box = (this.huds[i] || this.huds[0]).popups;
    const p = document.createElement('div');
    p.className = `pop ${kind}`;
    p.innerHTML = `<div class="t">${title}</div>${sub ? `<div class="s">${sub}</div>` : ''}`;
    box.prepend(p);
    while (box.children.length > 3) box.lastChild.remove();
    setTimeout(() => p.classList.add('out'), kind === 'takedown' ? 1900 : 1400);
    setTimeout(() => p.remove(), kind === 'takedown' ? 2400 : 1900);
  }

  clearPopups() { for (const h of this.huds) { h.popups.innerHTML = ''; h.countdown.innerHTML = ''; } }

  countdown(text) {
    for (const h of this.huds) {
      const c = h.countdown;
      c.innerHTML = `<span class="${text === 'GO!' ? 'go' : ''}">${text}</span>`;
      if (text === 'GO!') setTimeout(() => { if (c.textContent === 'GO!') c.innerHTML = ''; }, 900);
    }
  }

  // Signature takedown snapshot, pinned over player i's view for a few seconds.
  signatureCard(i, photo, name, line, found, total) {
    const box = (this.huds[i] || this.huds[0]).sigcards;
    const c = document.createElement('div');
    c.className = 'sigcard';
    c.innerHTML = `<div class="sc-head">SIGNATURE TAKEDOWN <em>${found}/${total}</em></div>
      <div class="sc-photo" style="background-image:url(${photo})"></div>
      <div class="sc-name">${name}</div><div class="sc-line">${line}</div>`;
    box.innerHTML = '';
    box.appendChild(c);
    setTimeout(() => c.classList.add('out'), 4200);
    setTimeout(() => c.remove(), 4800);
  }

  // headline: html; extras: lines under it (new stars, paints)
  results(list, headline, extras = []) {
    $('#r-head').innerHTML = headline;
    $('#r-extra').innerHTML = extras.map((x) => `<span>${x}</span>`).join('');
    $('#results').innerHTML = ''; // a new race: rows animate in again
    this.resultRows(list);
  }

  // (re)fill the results table; rows already shown are updated in place (no re-animation)
  resultRows(list) {
    const el = $('#results');
    el.style.setProperty('--n', list.length); // rows shrink to fit (style.css)
    const cells = (r) => `<span class="p">${r.pos}</span><span class="n"><i></i>${r.name}</span><span>${r.car}</span>
        <span>${r.time !== null ? formatTime(r.time) : '—'}</span><span>${formatTime(r.best)}</span><span>${r.takedowns ?? ''}</span>`;
    const rows = el.querySelectorAll('.rrow:not(.hdr)');
    if (rows.length === list.length) {
      list.forEach((r, i) => {
        rows[i].className = `rrow${r.isPlayer ? ' me' : ''}`;
        rows[i].style.setProperty('--c', '#' + r.paint.toString(16).padStart(6, '0'));
        rows[i].innerHTML = cells(r);
      });
      return;
    }
    el.innerHTML = `<div class="rrow hdr"><span>POS</span><span>DRIVER</span><span>CAR</span><span>TIME</span><span>BEST LAP</span><span>TAKEDOWNS</span></div>` +
      list.map((r) => `<div class="rrow${r.isPlayer ? ' me' : ''}" style="--c:#${r.paint.toString(16).padStart(6, '0')}">${cells(r)}</div>`).join('');
  }

  error(msg) {
    $('#errtext').innerHTML = msg;
    this.show('error');
  }
}
