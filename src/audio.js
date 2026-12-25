// Web Audio synthesis: engine, tyre squeal, wind, impacts, boost and UI blips; the music is in
// music.js. No audio files.
import { SONGS, Deck, Kit, LEAD_IN } from './music.js';

const RACE_CUTOFF = 11000, MENU_CUTOFF = 7000; // music low-pass: the menus are a little softer
// engine character per car style: pitch and how throaty the firing pulses are
const ENGINE_TONE = {
  wedge: { pitch: 1.0, burble: 0.35 }, gt: { pitch: 0.9, burble: 0.3 }, hatch: { pitch: 1.14, burble: 0.25 },
  muscle: { pitch: 0.78, burble: 0.55 }, hyper: { pitch: 1.1, burble: 0.28 }, rally: { pitch: 1.05, burble: 0.4 },
  star: { pitch: 1.22, burble: 0.1 }, // PULSAR: a turbine whine
  jet: { pitch: 1.32, burble: 0.06 }, // JETSTREAM: a jet engine scream
};

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = 0.8;
    this.musicVol = 0.55;
    this.song = null; // the song playing, or to play once sound is allowed
    this.deck = null;
    this.kit = new Kit();
    this.intensity = 0; // final lap: faster, busier music
  }

  setIntensity(k) {
    if (k === this.intensity) return;
    this.intensity = k;
    if (this.deck) this.deck.setFinal(k > 0);
    if (k > 0) this.whoosh(true, 0.35);
  }

  // Must be called from a user gesture.
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.out = ctx.createDynamicsCompressor();
    this.out.threshold.value = -14;
    this.out.ratio.value = 4;
    this.out.connect(ctx.destination);
    // take the edge off everything: gentle high-shelf cut before the limiter
    this.shelf = ctx.createBiquadFilter();
    this.shelf.type = 'highshelf';
    this.shelf.frequency.value = 5000;
    this.shelf.gain.value = -5;
    this.shelf.connect(this.out);
    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.master;
    this.masterGain.connect(this.shelf);
    this.sfx = ctx.createGain();
    this.sfx.connect(this.masterGain);
    this.musicFilter = ctx.createBiquadFilter();
    this.musicFilter.type = 'lowpass';
    this.musicFilter.frequency.value = this.menuMode ? MENU_CUTOFF : RACE_CUTOFF;
    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = this.musicVol * 0.5;
    this.musicFilter.connect(this.musicGain);
    this.musicGain.connect(this.masterGain);
    // small synthetic room reverb for the music
    this.reverb = ctx.createConvolver();
    const rl = Math.floor(ctx.sampleRate * 2.2);
    const ir = ctx.createBuffer(2, rl, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < rl; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / rl, 3.2);
    }
    this.reverb.buffer = ir;
    this.reverbGain = ctx.createGain();
    this.reverbGain.gain.value = 0.35;
    this.reverb.connect(this.reverbGain);
    this.reverbGain.connect(this.musicFilter);

    const len = ctx.sampleRate * 2;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    this.engines = [];
    const song = Object.keys(SONGS).find((id) => SONGS[id] === this.song);
    if (song) this.playMusic(song, { again: true });
    this.timer = setInterval(() => this.schedule(), 25);
    if (this.pendingAmbience) { this.setAmbience(this.pendingAmbience); this.pendingAmbience = null; }
  }

  setVolumes(master, music) {
    this.master = master;
    this.musicVol = music;
    if (!this.ctx) return;
    this.masterGain.gain.setTargetAtTime(master, this.ctx.currentTime, 0.05);
    this.musicGain.gain.setTargetAtTime(music * 0.5, this.ctx.currentTime, 0.05);
  }

  noise(loop = true) {
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuf;
    n.loop = loop;
    return n;
  }

  // One synthesized engine (plus tyres, wind, boost) per human player.
  buildEngine() {
    const ctx = this.ctx;
    const e = {};
    e.gain = ctx.createGain();
    e.gain.gain.value = 0;
    e.filter = ctx.createBiquadFilter();
    e.filter.type = 'lowpass';
    e.filter.Q.value = 0.9;
    e.filter2 = ctx.createBiquadFilter();
    e.filter2.type = 'lowpass';
    e.filter2.Q.value = 0.5;
    e.shaper = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) { const x = i / 128 - 1; curve[i] = Math.tanh(x * 1.5); }
    e.shaper.curve = curve;
    e.o1 = ctx.createOscillator(); e.o1.type = 'sawtooth';
    e.o2 = ctx.createOscillator(); e.o2.type = 'triangle';
    e.o3 = ctx.createOscillator(); e.o3.type = 'sine';
    const g1 = ctx.createGain(); g1.gain.value = 0.32;
    const g2 = ctx.createGain(); g2.gain.value = 0.6;
    const g3 = ctx.createGain(); g3.gain.value = 0.22;
    e.o1.connect(g1); e.o2.connect(g2); e.o3.connect(g3);
    g1.connect(e.shaper); g2.connect(e.shaper); g3.connect(e.shaper);
    // sub an octave down for weight, and a slightly detuned saw for thickness
    e.o4 = ctx.createOscillator(); e.o4.type = 'sine';
    e.o5 = ctx.createOscillator(); e.o5.type = 'sawtooth'; e.o5.detune.value = 14;
    const g4 = ctx.createGain(); g4.gain.value = 0.45;
    const g5 = ctx.createGain(); g5.gain.value = 0.2;
    e.o4.connect(g4); e.o5.connect(g5); g4.connect(e.shaper); g5.connect(e.shaper);
    e.shaper.connect(e.filter);
    e.filter.connect(e.filter2);
    // firing pulses: the level throbs at the firing rate, strongest at idle (the burble)
    e.am = ctx.createGain(); e.am.gain.value = 0.7;
    e.pulse = ctx.createOscillator(); e.pulse.type = 'sine';
    e.pulseDepth = ctx.createGain(); e.pulseDepth.gain.value = 0.3;
    e.pulse.connect(e.pulseDepth); e.pulseDepth.connect(e.am.gain);
    e.filter2.connect(e.am);
    e.am.connect(e.gain);
    e.rev = 0.18; e.lastT = ctx.currentTime; e.lastGear = 1; e.lastThrottle = 0; e.crackleUntil = 0;
    e.gain.connect(this.sfx);
    // turbo / boost whine
    e.whine = ctx.createOscillator(); e.whine.type = 'sine';
    e.whineGain = ctx.createGain(); e.whineGain.gain.value = 0;
    e.whine.connect(e.whineGain); e.whineGain.connect(this.sfx);
    // boost hiss
    e.hiss = this.noise();
    e.hissFilter = ctx.createBiquadFilter(); e.hissFilter.type = 'bandpass'; e.hissFilter.frequency.value = 1800; e.hissFilter.Q.value = 0.7;
    e.hissGain = ctx.createGain(); e.hissGain.gain.value = 0;
    e.hiss.connect(e.hissFilter); e.hissFilter.connect(e.hissGain); e.hissGain.connect(this.sfx);
    // tyres
    e.tyre = this.noise();
    e.tyreFilter = ctx.createBiquadFilter(); e.tyreFilter.type = 'bandpass'; e.tyreFilter.frequency.value = 1000; e.tyreFilter.Q.value = 1.4;
    e.tyreGain = ctx.createGain(); e.tyreGain.gain.value = 0;
    e.tyre.connect(e.tyreFilter); e.tyreFilter.connect(e.tyreGain); e.tyreGain.connect(this.sfx);
    // wind
    e.wind = this.noise();
    e.windFilter = ctx.createBiquadFilter(); e.windFilter.type = 'lowpass'; e.windFilter.frequency.value = 600;
    e.windGain = ctx.createGain(); e.windGain.gain.value = 0;
    e.wind.connect(e.windFilter); e.windFilter.connect(e.windGain); e.windGain.connect(this.sfx);
    // scrape
    e.scrape = this.noise();
    e.scrapeFilter = ctx.createBiquadFilter(); e.scrapeFilter.type = 'bandpass'; e.scrapeFilter.frequency.value = 600; e.scrapeFilter.Q.value = 0.9;
    e.scrapeGain = ctx.createGain(); e.scrapeGain.gain.value = 0;
    e.scrape.connect(e.scrapeFilter); e.scrapeFilter.connect(e.scrapeGain); e.scrapeGain.connect(this.sfx);
    for (const n of [e.o1, e.o2, e.o3, e.o4, e.o5, e.pulse, e.whine, e.hiss, e.tyre, e.wind, e.scrape]) n.start();
    return e;
  }

  engineState(i = 0) {
    return this.state?.[i] || {};
  }

  // Called every frame while a car is driven.
  updateEngine({ speed, top, throttle, boost, slip, scraping, active, slowmo = 0, volume = 1, style = 'wedge' }, i = 0) {
    const ratios = [0, 0.18, 0.32, 0.47, 0.62, 0.8, 1.05];
    let gear = 1;
    while (gear < 6 && speed > ratios[gear] * top) gear++;
    const lo = ratios[gear - 1] * top * 0.75, hi = ratios[gear] * top;
    let rpm = Math.max(0, Math.min(1, (speed - lo) / Math.max(1, hi - lo)));
    rpm = 0.25 + rpm * 0.75;
    const onGrid = speed < 1;
    if (onGrid) rpm = 0.16 + throttle * 0.8; // revving on the grid: all the way up to the limiter
    if (!this.ctx) {
      this.state ||= [];
      this.state[i] = { gear, rpm };
      return;
    }
    if (!this.engines[i]) this.engines[i] = this.buildEngine();
    const e = this.engines[i], t = this.ctx.currentTime;
    const dt = Math.min(0.1, Math.max(0.001, t - e.lastT));
    e.lastT = t;
    // revs have inertia: they climb quickly and fall back more slowly; bounce off the limiter
    const tau = rpm > e.rev ? 0.09 : 0.3;
    e.rev += (rpm - e.rev) * Math.min(1, dt / tau);
    if (onGrid && e.rev > 0.93) e.rev -= 0.07 * Math.random();
    this.state ||= [];
    this.state[i] = { gear, rpm: e.rev };
    if (i === 0) { this.gear = gear; this.rpm = e.rev; }
    active = active && volume > 0;
    const tone = ENGINE_TONE[style] || ENGINE_TONE.wedge;
    const pitch = (1 - slowmo * 0.45) * tone.pitch;
    const f = (36 + e.rev * 150) * pitch;
    e.o1.frequency.setTargetAtTime(f, t, 0.02);
    e.o5.frequency.setTargetAtTime(f, t, 0.02);
    e.o2.frequency.setTargetAtTime(f * 0.5, t, 0.02);
    e.o4.frequency.setTargetAtTime(f * 0.5, t, 0.02);
    e.o3.frequency.setTargetAtTime(f * 2, t, 0.02);
    e.pulse.frequency.setTargetAtTime(f * 0.5, t, 0.02);
    e.pulseDepth.gain.setTargetAtTime(tone.burble * (1 - e.rev * 0.7) * (0.6 + throttle * 0.4), t, 0.05);
    // the note opens up under load
    const cut = 240 + throttle * 900 + e.rev * 1300 + boost * 500;
    e.filter.frequency.setTargetAtTime(cut, t, 0.04);
    e.filter2.frequency.setTargetAtTime(cut * 1.7, t, 0.04);
    e.gain.gain.setTargetAtTime(active ? (0.1 + throttle * 0.1 + e.rev * 0.03 + boost * 0.03) * volume : 0, t, 0.06);
    if (active && !onGrid) {
      // gear change: a short dip and a thump
      if (gear > e.lastGear) this.shiftThump(volume);
      // lift off at high revs: exhaust crackle
      if (e.lastThrottle > 0.5 && throttle < 0.2 && e.rev > 0.55) e.crackleUntil = t + 0.5 + Math.random() * 0.4;
      if (t < e.crackleUntil && Math.random() < dt * 22) this.pop(volume * (0.6 + Math.random() * 0.4));
    }
    e.lastGear = gear;
    e.lastThrottle = throttle;
    e.whine.frequency.setTargetAtTime(f * 5 + 300, t, 0.05);
    e.whineGain.gain.setTargetAtTime(active ? (boost * 0.014 + rpm * 0.002) * volume : 0, t, 0.1);
    e.hissGain.gain.setTargetAtTime(active ? boost * 0.045 * volume : 0, t, 0.08);
    e.tyreGain.gain.setTargetAtTime(active ? Math.min(0.11, slip * 0.2) * volume : 0, t, 0.06);
    e.tyreFilter.frequency.setTargetAtTime(900 + slip * 350, t, 0.05);
    const w = Math.min(1, speed / 90);
    e.windGain.gain.setTargetAtTime(active ? w * w * 0.08 * volume : 0, t, 0.1);
    e.windFilter.frequency.setTargetAtTime(280 + w * 1000, t, 0.1);
    e.scrapeGain.gain.setTargetAtTime(active ? scraping * 0.12 * volume : 0, t, 0.03);
  }

  shiftThump(vol = 1) {
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    const g = ctx.createGain();
    o.connect(g); g.connect(this.sfx);
    this.env(g, t, 0.004, 0.16 * vol, 0.12);
    o.start(t); o.stop(t + 0.2);
    this.pop(vol * 0.7);
  }

  // one exhaust pop: a tiny filtered noise burst with a low body
  pop(vol = 1) {
    const ctx = this.ctx, t = ctx.currentTime;
    const n = this.noise(false);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700 + Math.random() * 900; f.Q.value = 1.2;
    const g = ctx.createGain();
    n.connect(f); f.connect(g); g.connect(this.sfx);
    this.env(g, t, 0.002, 0.13 * vol, 0.05 + Math.random() * 0.04);
    n.start(t, Math.random()); n.stop(t + 0.12);
  }

  // app in the background: stop all sound (resume() brings it back)
  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); }
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }

  silenceEngine() {
    if (!this.ctx) return;
    this.roar(0);
    for (let i = 0; i < this.engines.length; i++) this.updateEngine({ speed: 0, top: 1, throttle: 0, boost: 0, slip: 0, scraping: 0, active: false }, i);
  }

  // --- set pieces ---------------------------------------------------------------
  // the wormhole's roar: a looping bed (filtered noise over a low saw, wobbling) held at
  // `level` (0..1) every frame; it stops itself once it has been quiet a while
  roar(level) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    let b = this.roarBed;
    if (!b) {
      if (level < 0.01) return;
      const src = this.noise(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'lowpass'; f.frequency.value = 300; f.Q.value = 4;
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 36;
      const og = ctx.createGain(); og.gain.value = 0.35;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.7;
      const lg = ctx.createGain(); lg.gain.value = 220;
      lfo.connect(lg); lg.connect(f.frequency);
      src.connect(f); o.connect(og); og.connect(f); f.connect(g); g.connect(this.sfx);
      g.gain.value = 0;
      src.start(); o.start(); lfo.start();
      b = this.roarBed = { src, o, lfo, f, g, quiet: 0 };
    }
    b.g.gain.setTargetAtTime(level * 0.55, t, 0.15);
    b.f.frequency.setTargetAtTime(260 + level * 900, t, 0.2);
    b.o.frequency.setTargetAtTime(32 + level * 30, t, 0.2);
    b.quiet = level < 0.01 ? b.quiet || t : 0;
    if (b.quiet && t - b.quiet > 2) { b.src.stop(); b.o.stop(); b.lfo.stop(); this.roarBed = null; }
  }

  // an old drawbridge's iron groan (two stick-slip saws), then a clank of chain
  creak(vol = 1, out = this.sfx, t = this.ctx && this.ctx.currentTime) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    for (let k = 0; k < 2; k++) {
      const t0 = t + k * 0.55, base = 70 + k * 25;
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(base, t0);
      for (let i = 1; i <= 12; i++) o.frequency.setValueAtTime(base * (1 + i * 0.04) * (0.92 + Math.random() * 0.16), t0 + i * 0.05);
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 650 + k * 200; f.Q.value = 6;
      const g = ctx.createGain();
      o.connect(f); f.connect(g); g.connect(out);
      this.env(g, t0, 0.08, 0.35 * vol, 0.55);
      o.start(t0); o.stop(t0 + 0.8);
    }
    for (const fr of [1150, 1720, 2430]) {
      const m = ctx.createOscillator(); m.type = 'triangle'; m.frequency.value = fr;
      const mg = ctx.createGain();
      m.connect(mg); mg.connect(out);
      this.env(mg, t + 1.15, 0.002, 0.05 * vol, 0.35);
      m.start(t + 1.15); m.stop(t + 1.6);
    }
  }

  // a grandstand roaring as a car flies: three bands of noise for the mass of voices, swelling
  // and fading, with a few whoops sliding up through it
  cheer(vol = 1, dur = 2.6, out = this.sfx, t = this.ctx && this.ctx.currentTime) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    for (const [fr, q, peak] of [[700, 1.2, 0.22], [1400, 1.5, 0.16], [2600, 2, 0.08]]) {
      const n = this.noise(false), f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'bandpass'; f.frequency.value = fr; f.Q.value = q;
      n.connect(f); f.connect(g); g.connect(out);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak * vol, t + 0.5);
      g.gain.setValueAtTime(peak * vol, t + dur * 0.5);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      n.start(t, Math.random()); n.stop(t + dur + 0.1);
    }
    for (let k = 0; k < 6; k++) {
      const t0 = t + 0.1 + Math.random() * 1.2, f0 = 300 + Math.random() * 200;
      const o = ctx.createOscillator(); o.type = 'triangle';
      o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(f0 * 1.6, t0 + 0.3);
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 1.5;
      const g = ctx.createGain();
      o.connect(f); f.connect(g); g.connect(out);
      this.env(g, t0, 0.04, 0.03 * vol, 0.35);
      o.start(t0); o.stop(t0 + 0.5);
    }
  }

  env(node, t, a, peak, dec) {
    node.gain.setValueAtTime(0.0001, t);
    node.gain.exponentialRampToValueAtTime(peak, t + a);
    node.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }

  impact(power = 1) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const n = this.noise(false);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900 + power * 1400;
    const g = ctx.createGain();
    n.connect(f); f.connect(g); g.connect(this.sfx);
    this.env(g, t, 0.003, Math.min(0.8, 0.2 + power * 0.4), 0.22 + power * 0.25);
    n.start(t); n.stop(t + 1);
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(35, t + 0.3);
    const og = ctx.createGain();
    o.connect(og); og.connect(this.sfx);
    this.env(og, t, 0.005, Math.min(1, 0.4 + power * 0.5), 0.35);
    o.start(t); o.stop(t + 0.5);
    // metallic ring
    for (const fr of [620, 910, 1370]) {
      const m = ctx.createOscillator(); m.type = 'triangle';
      m.frequency.value = fr * (0.9 + Math.random() * 0.2);
      const mg = ctx.createGain();
      m.connect(mg); mg.connect(this.sfx);
      this.env(mg, t, 0.002, 0.012 * power, 0.3);
      m.start(t); m.stop(t + 0.4);
    }
  }

  crash() {
    this.impact(1.6);
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(22, t + 1.4);
    const g = ctx.createGain();
    o.connect(g); g.connect(this.sfx);
    this.env(g, t, 0.01, 0.9, 1.4);
    o.start(t); o.stop(t + 1.6);
    const n = this.noise(false);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(1800, t); f.frequency.exponentialRampToValueAtTime(250, t + 1.2);
    const ng = ctx.createGain();
    n.connect(f); f.connect(ng); ng.connect(this.sfx);
    this.env(ng, t, 0.01, 0.3, 1.2);
    n.start(t); n.stop(t + 1.5);
  }

  whoosh(up = true, vol = 0.3) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const n = this.noise(false);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2;
    f.frequency.setValueAtTime(up ? 400 : 3000, t);
    f.frequency.exponentialRampToValueAtTime(up ? 4000 : 500, t + 0.35);
    const g = ctx.createGain();
    n.connect(f); f.connect(g); g.connect(this.sfx);
    this.env(g, t, 0.06, vol, 0.35);
    n.start(t); n.stop(t + 0.6);
  }

  blip(freq = 880, dur = 0.08, vol = 0.2, type = 'triangle') {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
    const g = ctx.createGain();
    o.connect(g); g.connect(this.sfx);
    this.env(g, t, 0.005, vol, dur);
    o.start(t); o.stop(t + dur + 0.05);
  }

  chime(level = 1) {
    // rising two-note sting for scoring events
    if (!this.ctx) return;
    const base = 660 * Math.pow(2, Math.min(4, level - 1) / 12 * 2);
    this.blip(base, 0.1, 0.08, 'sine');
    setTimeout(() => { this.blip(base * 1.5, 0.22, 0.08, 'sine'); this.blip(base * 3, 0.16, 0.015, 'sine'); }, 70);
  }

  // an objective or achievement done: a bright run of bells, one step longer per star
  star(n = 1) {
    if (!this.ctx) return;
    [784, 988, 1175, 1568, 1976].slice(0, 2 + n).forEach((f, i) => setTimeout(() => { this.blip(f, 0.32, 0.1, 'sine'); this.blip(f * 2.76, 0.16, 0.018, 'sine'); }, i * 85));
  }

  // a takedown horn (cosmetics.js, HORNS), `wait` seconds from now; one at a time (a shockwave takes several down at once)
  horn(h, vol = 1, wait = 0) {
    if (!this.ctx || !h || !h.notes.length) return;
    const ctx = this.ctx, t0 = ctx.currentTime + wait;
    if (t0 < (this.hornUntil || 0)) return;
    const end = Math.max(...h.notes.map((n) => n[0] + n[1]));
    this.hornUntil = t0 + end * 0.8;
    const f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'lowpass'; f.frequency.value = h.cut; f.Q.value = h.wah ? 4 : 0.8;
    g.gain.value = 0.26 * vol * (h.vol || 1);
    f.connect(g); g.connect(this.sfx);
    for (const [at, dur, pitches, slide = 1, shake] of h.notes) {
      const t = t0 + at, e = ctx.createGain(), v = 1 / Math.sqrt(pitches.length);
      e.gain.setValueAtTime(0.0001, t);
      e.gain.exponentialRampToValueAtTime(v, t + 0.018);
      e.gain.setValueAtTime(v, t + dur * 0.75);
      e.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.06);
      e.connect(f);
      if (h.wah) { f.frequency.setValueAtTime(h.cut * 0.45, t); f.frequency.linearRampToValueAtTime(h.cut * 1.7, t + dur * 0.35); f.frequency.linearRampToValueAtTime(h.cut * 0.5, t + dur); }
      for (const p of pitches) for (const d of [-5, 5]) {
        const o = ctx.createOscillator(), k = ctx.createGain();
        o.type = h.wave; o.detune.value = d; k.gain.value = 0.5;
        o.frequency.setValueAtTime(p, t);
        if (slide !== 1) o.frequency.exponentialRampToValueAtTime(p * slide, t + dur);
        o.connect(k); k.connect(e);
        if (shake) {
          const l = ctx.createOscillator(), a = ctx.createGain();
          l.frequency.value = 5.5; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(p * 0.022, t + dur * 0.5);
          l.connect(a); a.connect(o.frequency); l.start(t); l.stop(t + dur + 0.1);
        }
        o.start(t); o.stop(t + dur + 0.1);
      }
    }
  }
  hornStop() { this.hornUntil = 0; } // (picking one on the car screen: the next plays at once)

  setSlowmo(k) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.musicFilter.frequency.setTargetAtTime(k > 0.01 ? 500 : this.menuMode ? MENU_CUTOFF : RACE_CUTOFF, t, 0.15);
  }

  setMenuMode(on) {
    this.menuMode = on;
    if (!this.ctx) return;
    this.musicFilter.frequency.setTargetAtTime(on ? MENU_CUTOFF : RACE_CUTOFF, this.ctx.currentTime, 0.4);
  }

  pickup(power = false) {
    if (!this.ctx) return;
    const notes = power ? [523, 659, 784, 1047] : [880, 1320];
    notes.forEach((f, i) => setTimeout(() => this.blip(f, 0.12, 0.09, power ? 'triangle' : 'sine'), i * 55));
  }

  shockwave(vol = 1) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(28, t + 0.8);
    const g = ctx.createGain();
    o.connect(g); g.connect(this.sfx);
    this.env(g, t, 0.01, 0.9 * vol, 0.8);
    o.start(t); o.stop(t + 1);
    this.whoosh(false, 0.45 * vol);
  }

  fire(vol = 1) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(1100, t + 0.18);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1800;
    const g = ctx.createGain();
    o.connect(f); f.connect(g); g.connect(this.sfx);
    this.env(g, t, 0.005, 0.25 * vol, 0.25);
    o.start(t); o.stop(t + 0.35);
    this.whoosh(true, 0.3 * vol);
  }

  ping(vol = 1) {
    this.blip(1300 + Math.random() * 400, 0.07, 0.07 * vol, 'sine');
  }

  splat(vol = 1) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const n = this.noise(false);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(1600, t); f.frequency.exponentialRampToValueAtTime(200, t + 0.4);
    const g = ctx.createGain();
    n.connect(f); f.connect(g); g.connect(this.sfx);
    this.env(g, t, 0.01, 0.45 * vol, 0.4);
    n.start(t, Math.random()); n.stop(t + 0.6);
    this.blip(140, 0.2, 0.2 * vol, 'sine');
  }

  thunder(vol = 1) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const n = this.noise(false);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(2400, t); f.frequency.exponentialRampToValueAtTime(120, t + 2.5);
    const g = ctx.createGain();
    n.connect(f); f.connect(g); g.connect(this.sfx);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.05, 0.7 * vol), t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.3 * vol + 0.01, t + 0.5);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 3);
    n.start(t); n.stop(t + 3.2);
  }

  // Continuous weather bed: 'rain' | 'wind' | null
  setAmbience(type) {
    if (!this.ctx) { this.pendingAmbience = type; return; }
    const ctx = this.ctx, t = ctx.currentTime;
    if (this.amb) {
      const old = this.amb;
      old.gain.gain.setTargetAtTime(0, t, 0.3);
      setTimeout(() => old.src.stop(), 1500);
      this.amb = null;
    }
    if (!type) return;
    const src = this.noise();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    if (type === 'rain') { f.type = 'bandpass'; f.frequency.value = 2200; f.Q.value = 0.4; }
    else { f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.6; }
    src.connect(f); f.connect(g); g.connect(this.sfx);
    g.gain.value = 0;
    g.gain.setTargetAtTime(type === 'rain' ? 0.08 : 0.07, t, 0.8);
    if (type === 'wind') {
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.15;
      const lg = ctx.createGain(); lg.gain.value = 180;
      lfo.connect(lg); lg.connect(f.frequency); lfo.start();
    }
    src.start();
    this.amb = { src, gain: g };
  }

  // --- music (the songs and the synth that plays them are in music.js) ----------
  // the menus' theme: it plays on, untouched, from the title to the car screen
  menuMusic() { this.playMusic('menu'); }

  // a race's song: it builds up during the countdown, and its first chorus drops at GO (in goIn s)
  raceMusic(id, goIn) {
    const song = SONGS[id] || SONGS.coast, step = 15 / song.bpm;
    const lead = Math.max(0, Math.min(LEAD_IN, Math.floor(goIn / step / 4) * 4)); // from a beat on
    this.playMusic(id, { from: LEAD_IN - lead, startIn: goIn - lead * step, again: true });
  }

  // the countdown goes on: GO is in goIn seconds
  raceAim(goIn) { if (this.deck && !this.song.menu) this.deck.aim(this.ctx.currentTime + goIn); }

  // work out a song's instruments ahead of time: at once, or (idle) one by one in quiet moments
  prepareMusic(id, idle = false) {
    const song = SONGS[id] || SONGS.coast;
    if (!idle) { Deck.prepare(this.kit, song); return; }
    const names = [...Deck.instruments(song)], next = () => { if (names.length) { this.kit.get(names.shift()); setTimeout(next, 60); } };
    next();
  }

  // a song that is already playing is left alone (again: start it over)
  playMusic(id, { from = 0, startIn = 0.1, again = false } = {}) {
    const song = SONGS[id] || SONGS.coast;
    if (song === this.song && !again) return;
    this.song = song;
    if (!this.ctx) return; // (before the first click or key press: init starts it)
    const t = this.ctx.currentTime;
    if (this.deck) this.deck.stop(0.7);
    Deck.prepare(this.kit, song);
    this.deck = new Deck(this.ctx, this.kit, song, this.musicFilter, { reverb: this.reverb, startAt: Math.max(this.ctx.currentTime + 0.05, t + startIn), from, fadeIn: this.deck ? 0.25 : 0 });
    this.deck.setFinal(this.intensity > 0);
  }

  schedule() {
    if (!this.deck || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    this.deck.schedule(t + 0.18, t);
  }

  // the browser is about to be busy (a track being built): write the next seconds of music now, so
  // it doesn't stop meanwhile
  bridge(sec) {
    if (this.deck && this.ctx.state === 'running') this.deck.schedule(this.ctx.currentTime + sec, this.ctx.currentTime);
  }
}
