// The track and car screens: a big alloy wheel standing half on screen at the left edge, with a
// picture of a track (or a car) in every gap between its spokes. The picked track's picture also fills
// the screen behind it; behind the cars it is the game itself, with the picked car on the road.
// Spinning the wheel (keys, stick, mouse wheel, a swipe, a click on a name) crossfades that picture.
// Nothing is built while browsing: the pictures (game/pics/<map id>.webp, taken in the game) are
// decoded once while the player is still on the title screen, and the 3D world is built on the way
// into the car screen, with the track's picture still up: load() turns this into the loading screen of
// every track, wherever it is loaded from. The browser is busy then and can't redraw for seconds, so
// everything that moves there (the spinning wheel, the picture, the bar) is a transform animation: the
// graphics chip runs those by itself.
// Pictures and shading are painted into canvases, never CSS gradients or <img>: Samsung Internet's
// forced dark mode flattens the one and recolours the other, and leaves canvases alone.
import { IS_MOBILE } from './config.js';

const FADE = 260; // ms, one picture into the next
const CX = -7, CY = 50, R = 47; // the wheel's centre and radius, in vh
const RIM = 0.845, IN = 0.36, OUT = 0.8; // of its radius: the tyre's inside edge, the picture windows
const TAU = Math.PI * 2, HOT = '#ff2d55', HOT2 = '#ff8a00';
const FONT = "Bahnschrift, 'Segoe UI', 'Arial Narrow', sans-serif";
const mod = (a, n) => ((a % n) + n) % n;
const ease = (t) => 1 - (1 - t) ** 3;

// draw `img` over the whole of a w x h box, pushed `dy` (part of the height) up or down
function cover(ctx, img, w, h, dy = 0, zoom = 1) {
  const k = Math.max(w / img.width, h / img.height) * zoom, iw = img.width * k, ih = img.height * k;
  ctx.drawImage(img, (w - iw) / 2, (h - ih) / 2 + dy * h, iw, ih);
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
}

export class PickWheel {
  // items: tracks or cars ({ id, name }). info(i): the HTML of one's name block; shape(i): its outline
  // (SVG), if it has one. onSelect(i): another one came up; onConfirm(): the picked one was clicked
  // pic(i): the file of its picture; focus: where its subject stands in it (across, 0 - 1)
  // random: a last window that stands for any of them (i = items.length); backdrop: the picture
  // behind the wheel, false: only its shade, over the game
  constructor(root, items, { info, shape = null, onSelect, onConfirm, pic, focus = 0.5, random = false, backdrop = true }) {
    Object.assign(this, { root, items, info, shape, onSelect, onConfirm, pic, focus, random, backdrop });
    this.n = items.length + (random ? 1 : 0);
    this.step = TAU / this.n;
    this.pos = this.target = 0; // in items, unbounded: the wheel turns on and on
    this.pics = new Array(this.n).fill(null);
    this.open = false;
    const q = (s) => root.querySelector(s);
    this.el = { bg: q('.tw-bg'), rim: q('.tw-rim'), lens: q('.tw-lens'), names: q('.tw-names'), info: q('.tw-info'), map: q('.tw-map'), bar: q('.tw-load i'), step: q('.tw-load span') };
    this.spins = [];
    this.el.names.innerHTML = [...items.map((m) => m.name), ...(random ? ['RANDOM'] : [])].map((t, i) => `<div class="tw-name" data-i="${i}">${t}</div>`).join('');
    this.names = [...this.el.names.children];
    this.mix = canvas(1, 1); // the background without its shading
    this.old = canvas(1, 1); // what was up when the current fade began
    this.bind();
    addEventListener('resize', () => { if (this.open) this.layout(); else this.size = null; });
  }

  get index() { return mod(Math.round(this.target), this.n); }

  // --- the pictures ---------------------------------------------------------------------------
  // decode them all, one after the other, the picked track's first
  async preload(first = 0) {
    if (this.loading) return;
    this.loading = true;
    const w = IS_MOBILE ? 1024 : 1600, N = this.items.length;
    for (let k = 0; k < N; k++) {
      const i = (first + k) % N, img = new Image();
      img.src = this.pic(i);
      try { await img.decode(); } catch { continue; } // (that one keeps the plain backdrop)
      const c = canvas(Math.min(w, img.width), Math.min(w, img.width) * img.height / img.width);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      this.pics[i] = c;
      if (this.size) this.paintWindow(i);
      if (this.open && this.index === i) this.fadeTo(i);
      await new Promise((r) => setTimeout(r, 30));
    }
    if (!this.random) return;
    this.pics[N] = this.montage(w);
    if (this.size) this.paintWindow(N);
    if (this.open && this.index === N) this.fadeTo(N);
  }

  // RANDOM: a slanted slice of every track
  montage(w) {
    const h = Math.round(w * 9 / 16), c = canvas(w, h), x = c.getContext('2d'), have = this.pics.filter(Boolean), sw = w / have.length, sl = h * 0.12;
    x.fillStyle = '#08090e';
    x.fillRect(0, 0, w, h);
    have.forEach((p, i) => {
      x.save();
      x.beginPath();
      const a = i ? i * sw : -sl, b = i < have.length - 1 ? (i + 1) * sw - 4 : w + sl; // (the outer two reach the edges)
      x.moveTo(a + sl, 0); x.lineTo(b + sl, 0); x.lineTo(b - sl, h); x.lineTo(a - sl, h);
      x.clip();
      x.translate((i + 0.5) * sw - w * 0.62, 0); // (each picture's subject sits right of its middle)
      x.drawImage(p, 0, 0, w, h);
      x.restore();
    });
    return c;
  }

  // --- the background -------------------------------------------------------------------------
  fadeTo(i) {
    if (!this.backdrop) return;
    const o = this.old.getContext('2d');
    o.drawImage(this.mix, 0, 0); // carry on from whatever is on screen, half way through a fade or not
    this.fade = { i, t0: performance.now(), dir: Math.sign(this.target - this.pos) || 0 };
    this.run();
  }

  drawBackground(now) {
    const { mix, fade } = this, x = mix.getContext('2d'), w = mix.width, h = mix.height;
    const t = Math.min(1, (now - fade.t0) / FADE), pic = this.pics[fade.i];
    x.globalAlpha = 1;
    x.drawImage(this.old, 0, 0);
    x.globalAlpha = t;
    if (pic) cover(x, pic, w, h, fade.dir * 0.035 * (1 - ease(t)), 1.07);
    else {
      const g = x.createLinearGradient(0, 0, 0, h), m = this.items[fade.i];
      const c = m && m.trackStyle && m.trackStyle.accent, tint = typeof c === 'number' ? `#${c.toString(16).padStart(6, '0')}` : c || HOT;
      g.addColorStop(0, '#0a0b12'); g.addColorStop(1, tint);
      x.fillStyle = '#0a0b12'; x.fillRect(0, 0, w, h);
      x.globalAlpha = t * 0.35; x.fillStyle = g; x.fillRect(0, 0, w, h);
    }
    x.globalAlpha = 1;
    const v = this.el.bg.getContext('2d');
    v.drawImage(mix, 0, 0);
    v.drawImage(this.shade, 0, 0);
    if (t >= 1) this.fade = null;
  }

  // --- layout and the wheel's picture (painted once per window size, then only turned) -----------
  layout() {
    const W = this.root.clientWidth || innerWidth, H = this.root.clientHeight || innerHeight;
    if (this.size && this.size.W === W && this.size.H === H) return;
    const vh = H / 100, dpr = Math.min(devicePixelRatio || 1, IS_MOBILE ? 2 : 1.75);
    this.size = { W, H, vh };
    const k = Math.min(1, 1920 / W) * Math.min(dpr, 1.25), bw = Math.round(W * k), bh = Math.round(H * k);
    for (const c of [this.el.bg, this.mix, this.old]) { c.width = bw; c.height = bh; }
    for (const c of [this.mix, this.old]) { const x = c.getContext('2d'); x.fillStyle = '#08090e'; x.fillRect(0, 0, bw, bh); }
    const s = this.shade = canvas(bw, bh), x = s.getContext('2d');
    const side = x.createLinearGradient(0, 0, Math.min(bw, bh * 1.35), 0);
    side.addColorStop(0, 'rgba(4,5,10,0.86)'); side.addColorStop(0.45, 'rgba(4,5,10,0.55)'); side.addColorStop(1, 'rgba(4,5,10,0)');
    x.fillStyle = side; x.fillRect(0, 0, bw, bh);
    const foot = x.createLinearGradient(0, bh * 0.7, 0, bh);
    foot.addColorStop(0, 'rgba(4,5,10,0)'); foot.addColorStop(1, 'rgba(4,5,10,0.6)');
    x.fillStyle = foot; x.fillRect(0, 0, bw, bh);
    // the wheel's shadow (painted here: a CSS filter on it would be worked out again every frame)
    const u = bh / 100, dark = x.createRadialGradient(CX * u, CY * u, R * 0.94 * u, CX * u, CY * u, (R + 9) * u);
    dark.addColorStop(0, 'rgba(0,0,0,0.75)'); dark.addColorStop(0.45, 'rgba(0,0,0,0.32)'); dark.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = dark; x.fillRect(0, 0, bw, bh);

    const d = Math.min(2048, Math.round(R * 2 * vh * dpr));
    for (const c of [this.el.rim, this.el.lens]) {
      c.width = c.height = d;
      Object.assign(c.style, { width: `${R * 2 * vh}px`, height: `${R * 2 * vh}px`, left: `${(CX - R) * vh}px`, top: `${(CY - R) * vh}px` });
    }
    this.paintRim();
    this.paintLens();
    if (!this.backdrop) { const v = this.el.bg.getContext('2d'); v.clearRect(0, 0, bw, bh); v.drawImage(s, 0, 0); return; }
    if (this.open) { this.fade = { i: this.index, t0: -1e9, dir: 0 }; this.run(); }
  }

  // a picture window's outline, for the window at angle 0
  windowPath(x, r, grow = 0) {
    const h = this.step / 2, gap = r * 0.02 - grow, a0 = h - gap / (r * IN), a1 = h - gap / (r * OUT);
    x.beginPath();
    x.arc(0, 0, r * OUT + grow, -a1, a1);
    x.arc(0, 0, r * IN - grow, a0, -a0, true);
    x.closePath();
  }

  paintRim() {
    const c = this.el.rim, x = c.getContext('2d'), r = c.width / 2;
    x.setTransform(1, 0, 0, 1, r, r);
    x.clearRect(-r, -r, r * 2, r * 2);
    const ring = (rr, fill) => { x.beginPath(); x.arc(0, 0, rr, 0, TAU); x.fillStyle = fill; x.fill(); };
    // the tyre: tread blocks round the edge, a coloured compound line and its name on the wall
    const rubber = x.createRadialGradient(0, 0, r * RIM, 0, 0, r);
    rubber.addColorStop(0, '#08080b'); rubber.addColorStop(0.35, '#1c1d23'); rubber.addColorStop(0.8, '#121318'); rubber.addColorStop(1, '#050507');
    ring(r * 0.985, rubber);
    x.fillStyle = '#17181d';
    for (let i = 0; i < 96; i++) { x.save(); x.rotate(i * TAU / 96); x.beginPath(); x.moveTo(r * 0.96, -r * 0.022); x.lineTo(r, -r * 0.014); x.lineTo(r, r * 0.02); x.lineTo(r * 0.96, r * 0.012); x.fill(); x.restore(); }
    x.lineWidth = r * 0.011; x.strokeStyle = HOT;
    for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(0, 0, r * 0.945, i * TAU / 4 + 0.36, (i + 1) * TAU / 4 - 0.36); x.stroke(); }
    x.fillStyle = 'rgba(255,255,255,0.82)';
    x.font = `italic 700 ${r * 0.062}px ${FONT}`;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    for (let i = 0; i < 4; i++) [...'SLAMLINE'].forEach((ch, j) => { x.save(); x.rotate(i * TAU / 4 + (j - 3.5) * 0.056 + Math.PI / 2); x.fillText(ch, 0, -r * 0.915); x.restore(); });
    // the rim: a bright lip, then the dish the spokes sit in
    const lip = x.createLinearGradient(-r, -r, r, r);
    lip.addColorStop(0, '#f4f6fa'); lip.addColorStop(0.5, '#7c828e'); lip.addColorStop(1, '#d6dae2');
    ring(r * RIM, lip);
    const alloy = x.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 0.83);
    alloy.addColorStop(0, '#5a606c'); alloy.addColorStop(0.45, '#2b2f38'); alloy.addColorStop(1, '#4a505c');
    ring(r * 0.828, alloy);
    // the hub and its nuts
    ring(r * 0.27, '#15171c');
    x.lineWidth = r * 0.012; x.strokeStyle = '#8d94a2';
    x.beginPath(); x.arc(0, 0, r * 0.27, 0, TAU); x.stroke();
    for (let i = 0; i < 6; i++) { x.beginPath(); x.arc(Math.cos(i * TAU / 6) * r * 0.2, Math.sin(i * TAU / 6) * r * 0.2, r * 0.026, 0, TAU); x.fillStyle = '#aab0bc'; x.fill(); }
    ring(r * 0.12, HOT);
    for (let i = 0; i < this.n; i++) this.paintWindow(i);
  }

  // the picture in window i, upright when that window comes round to the pointer
  paintWindow(i) {
    const c = this.el.rim, x = c.getContext('2d'), r = c.width / 2, pic = this.pics[i];
    x.setTransform(1, 0, 0, 1, r, r);
    x.rotate(i * this.step);
    x.save();
    this.windowPath(x, r);
    x.clip();
    x.fillStyle = '#0b0c12';
    x.fillRect(0, -r, r, r * 2);
    const w = r * (OUT - IN) + 2, h = r * OUT * 2 * Math.sin(this.step / 2), x0 = r * IN - 1;
    if (this.random && i === this.n - 1) {
      const g = x.createLinearGradient(x0, -h / 2, x0 + w, h / 2);
      g.addColorStop(0, HOT); g.addColorStop(1, HOT2);
      x.fillStyle = g; x.fillRect(x0, -h / 2, w, h);
      x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = `italic 700 ${h * 0.7}px ${FONT}`;
      x.fillText('?', x0 + w * 0.56, h * 0.03);
    } else if (pic) {
      const k = Math.max(w / pic.width, h / pic.height) * (this.backdrop ? 1.25 : 1), sw = w / k, sh = h / k; // the part round its subject
      x.drawImage(pic, Math.min(pic.width - sw, pic.width * this.focus - sw / 2), (pic.height - sh) * 0.45, sw, sh, x0, -h / 2, w, h);
    }
    x.restore();
    this.windowPath(x, r);
    x.lineWidth = r * 0.008; x.strokeStyle = 'rgba(225,230,240,0.55)'; x.stroke();
    x.setTransform(1, 0, 0, 1, 0, 0);
  }

  // what stays put over the turning wheel: everything dimmed but the picked window, and its pointer
  paintLens() {
    const c = this.el.lens, x = c.getContext('2d'), r = c.width / 2;
    x.setTransform(1, 0, 0, 1, r, r);
    x.clearRect(-r, -r, r * 2, r * 2);
    x.beginPath(); x.arc(0, 0, r * 0.829, 0, TAU);
    x.fillStyle = 'rgba(5,6,12,0.5)'; x.fill();
    x.globalCompositeOperation = 'destination-out';
    x.fillStyle = '#000';
    this.windowPath(x, r, r * 0.006); x.fill();
    x.globalCompositeOperation = 'source-over';
    x.shadowColor = HOT; x.shadowBlur = r * 0.06;
    this.windowPath(x, r, r * 0.006);
    x.lineWidth = r * 0.02; x.lineJoin = 'round'; x.strokeStyle = '#fff'; x.stroke();
    x.beginPath(); x.moveTo(r * 0.855, 0); x.lineTo(r * 0.985, -r * 0.055); x.lineTo(r * 0.985, r * 0.055); x.closePath();
    x.fillStyle = HOT; x.fill();
    x.shadowBlur = 0;
  }

  // --- turning ----------------------------------------------------------------------------------
  show(index) {
    this.open = true;
    this.stop();
    this.pos = this.target = index;
    this.layout();
    this.fade = this.backdrop ? { i: index, t0: -1e9, dir: 0 } : null;
    this.describe(index);
    this.frame(performance.now());
  }

  // the track is being built: the wheel spins up as if the car pulled away, the picture moves in
  // slowly, and a bar follows the work (progress)
  load() {
    if (this.root.classList.contains('go')) return;
    this.pos = this.target;
    this.place();
    this.progress(0, '', 0);
    void this.el.bar.offsetWidth;
    this.root.classList.add('go');
    const rim = this.el.rim, a = -this.pos * this.step, at = (turns) => ({ transform: `rotate(${a + turns * TAU}rad)` });
    if (!rim.animate) return;
    // from standing to one turn in 1.1 s, then on at that speed
    this.spins = [
      rim.animate([at(0), at(0.6)], { duration: 1500, easing: 'cubic-bezier(.4,0,.73,.4)', fill: 'forwards' }),
      rim.animate([at(0.6), at(1.6)], { duration: 1100, delay: 1500, iterations: Infinity }),
    ];
  }

  // p: how far the work is (0 - 1); ms: the bar takes that long to get there, so that it keeps moving
  // through a step that blocks the browser
  progress(p, text, ms = 300) {
    this.el.bar.style.transitionDuration = `${ms}ms`;
    this.el.bar.style.transform = `scaleX(${p})`;
    this.el.step.textContent = text;
  }

  // back to the still wheel
  stop() {
    for (const s of this.spins) s.cancel();
    this.spins = [];
    this.root.classList.remove('go');
  }

  // another screen comes up (what is moving stops once it has faded out)
  hide() {
    this.open = false;
    setTimeout(() => { if (!this.open) this.stop(); }, 400);
  }

  // turn by d (down the list: positive)
  spin(d) { this.turnTo(Math.round(this.target) + d); }

  turnTo(t) {
    const was = this.index;
    this.target = t;
    if (this.index !== was) { this.describe(this.index); this.fadeTo(this.index); this.onSelect(this.index); }
    this.run();
  }

  // the picked one's name block and outline; refresh() after its numbers changed
  describe(i) {
    this.el.info.innerHTML = this.info(i);
    // the names next to the picked one keep clear of its block of text (an angle on the wheel)
    this.clear = this.size ? Math.asin(Math.min(0.8, (this.el.info.offsetHeight / this.size.vh / 2 + 4.4) / (R + 3))) : 0;
    if (this.shape) this.el.map.innerHTML = i < this.items.length ? this.shape(i) : '';
    for (const e of [this.el.info, this.el.map].filter(Boolean)) { e.classList.remove('in'); void e.offsetWidth; e.classList.add('in'); }
  }

  run() { if (!this.raf && this.open) { this.last = performance.now(); this.raf = requestAnimationFrame((t) => { this.raf = 0; this.frame(t); }); } }

  frame(now) {
    if (!this.open || !this.size) return;
    const dt = Math.min(0.05, Math.max(0, (now - (this.last ?? now)) / 1000));
    if (!this.drag || !this.drag.moved) this.pos += (this.target - this.pos) * (1 - Math.exp(-dt * 13));
    const still = Math.abs(this.target - this.pos) < 0.002;
    if (still) this.pos = this.target;
    if (this.fade) this.drawBackground(now);
    this.place();
    if (this.fade || !still) this.run(); // (at rest nothing is drawn at all)
  }

  place() {
    const { vh } = this.size, N = this.n;
    this.el.rim.style.transform = `rotate(${-this.pos * this.step}rad)`;
    this.names.forEach((el, i) => {
      const d = mod(i - this.pos + N / 2, N) - N / 2, a = d * this.step, on = Math.abs(a) < 1.42 && Math.abs(d) > 0.4;
      el.style.visibility = on ? 'visible' : 'hidden';
      if (!on) return;
      el.style.opacity = Math.min(1, (Math.abs(d) - 0.4) * 2.2) * (1 - Math.max(0, Math.abs(a) - 0.6) * 0.75);
      const b = Math.sign(a) * Math.max(Math.abs(a), (this.clear || 0) * Math.min(1, Math.abs(d)));
      el.style.transform = `translate(${(CX + (R + 3) * Math.cos(b)) * vh}px, ${(CY + (R + 3) * Math.sin(b)) * vh}px) translateY(-50%)`;
    });
  }

  // --- mouse and touch ----------------------------------------------------------------------------
  bind() {
    const el = this.root;
    const stepPx = () => R * this.step * this.size.vh; // a window's length along the tyre
    el.addEventListener('pointerdown', (e) => {
      if (!this.size || e.button > 0 || e.target.closest('.tnav') || el.classList.contains('go')) return;
      this.drag = { id: e.pointerId, y: e.clientY, from: this.pos, moved: false, v: 0, ly: e.clientY, lt: performance.now() };
    });
    addEventListener('pointermove', (e) => {
      const D = this.drag;
      if (!D || e.pointerId !== D.id) return;
      if (!D.moved && Math.abs(e.clientY - D.y) < 8) return;
      if (!D.moved) { D.moved = true; D.y = e.clientY; D.from = this.pos; }
      const t = performance.now(), dt = Math.max(1, t - D.lt);
      D.v = D.v * 0.6 + (-(e.clientY - D.ly) / stepPx() / dt) * 0.4; // windows per ms
      D.ly = e.clientY; D.lt = t;
      this.pos = D.from - (e.clientY - D.y) / stepPx();
      this.turnTo(Math.round(this.pos));
    });
    const up = (e) => {
      const D = this.drag;
      if (!D || e.pointerId !== D.id) return;
      this.drag = null;
      if (!D.moved) return;
      this.swallow = performance.now(); // (the click that ends a swipe picks nothing)
      if (performance.now() - D.lt < 80) this.turnTo(Math.round(this.pos + Math.max(-3, Math.min(3, D.v * 160))));
      this.run();
    };
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
    let roll = 0, rolled = 0;
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (el.classList.contains('go')) return;
      const t = performance.now();
      if (t - rolled > 250) roll = 0;
      roll += e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
      if (Math.abs(roll) < 50 || t - rolled < 70) return;
      this.spin(Math.sign(roll));
      roll = 0; rolled = t;
    }, { passive: false });
    el.addEventListener('click', (e) => {
      if (!this.size || e.target.closest('.tnav') || el.classList.contains('go')) return;
      if (this.swallow && performance.now() - this.swallow < 120) return;
      const name = e.target.closest('.tw-name');
      if (name) { this.spin(mod(Number(name.dataset.i) - this.index + (this.n >> 1), this.n) - (this.n >> 1)); return; }
      if (e.target.closest('.tw-info')) { this.onConfirm(); return; }
      const { vh } = this.size, box = el.getBoundingClientRect(), x = (e.clientX - box.left) / vh - CX, y = (e.clientY - box.top) / vh - CY, d = Math.hypot(x, y);
      if (d > R || d < R * 0.28) return;
      const k = Math.round(Math.atan2(y, x) / this.step);
      if (k) this.spin(k); else this.onConfirm();
    });
  }
}
