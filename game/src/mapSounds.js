// What there is to hear out on the tracks: world.sound(name, { x, y, z, vol, pitch, follow }) plays a
// one-shot somewhere in the world. It fades with the distance to the nearest player on this device, comes
// from the left or the right, and from far off a little later and duller. `follow`: something with x, y, z
// that it goes along with (a train, a helicopter). All of it synthesized, like the rest (audio.js).

const MAX = 8; // at a time: the faintest gives way to a louder one
const NEAR = 25; // m: full volume within
const FAINT = 0.02; // not worth starting

// how a sound at (x, y, z) reaches a car and the camera behind it: { gain, pan, wait, cut } into `out`
export function heard(out, x, y, z, reach, car, cam, mirrored) {
  const d = Math.hypot(x - car.x, y - car.y, z - car.z), near = Math.max(0, Math.min(1, (reach - d) / (reach - NEAR)));
  out.d = d;
  out.gain = near ** 1.7;
  // the camera's right, level with the ground: across the view, from -1 to 1
  const q = cam.quaternion, rx = 1 - 2 * (q.y * q.y + q.z * q.z), rz = 2 * (q.x * q.z - q.w * q.y), dx = x - cam.position.x, dz = z - cam.position.z;
  out.pan = (0.85 * (dx * rx + dz * rz)) / (Math.max(20, Math.hypot(dx, dz)) * (Math.hypot(rx, rz) || 1)) * (mirrored ? -1 : 1);
  out.wait = Math.min(0.6, d / 500);
  out.cut = Math.max(700, 16000 * Math.exp((-2.6 * d) / reach));
  return out;
}

// for a map's update(time): true once every `secs` seconds (a siren that goes on and on), at once in a new race
export function every(secs) {
  let last = Infinity;
  return (time) => { if (time >= last && time - last < secs) return false; last = time; return true; };
}

// --- one sound being put together ------------------------------------------------------------------
// Pitches and volumes are a number or a line of points [[second, value], ...]; a part lasts as long as its volume.
const rnd = (a, b) => a + Math.random() * (b - a);
class Score {
  constructor(audio, out, t, pitch = 1) { this.audio = audio; this.ctx = audio.ctx; this.out = out; this.t = t; this.k = pitch; this.end = t; }

  line(param, pts, k = 1) {
    if (typeof pts === 'number') { param.value = pts * k; return; }
    pts.forEach(([s, v], i) => { v = Math.max(0.0001, v * k); if (i) param.exponentialRampToValueAtTime(v, this.t + s); else param.setValueAtTime(v, this.t + s); });
  }

  amp(vol, into = this.out) { const g = this.ctx.createGain(); this.line(g.gain, vol); g.connect(into); return g; }

  filter(type, hz, q, into = this.out) {
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.Q.value = q; this.line(f.frequency, hz, this.k); f.connect(into);
    return f;
  }

  run(src, vol) {
    const a = this.t + vol[0][0], b = this.t + vol[vol.length - 1][0];
    if (src.buffer) src.start(a, rnd(0, 1.9)); else src.start(a);
    src.stop(b + 0.03);
    this.end = Math.max(this.end, b);
  }

  // a tone. vib: [times a second, cents] it wavers by
  tone(type, hz, vol, { into, vib, detune = 0 } = {}) {
    const o = this.ctx.createOscillator();
    o.type = type; o.detune.value = detune; this.line(o.frequency, hz, this.k);
    if (vib) { const l = this.ctx.createOscillator(), g = this.ctx.createGain(); l.frequency.value = vib[0]; g.gain.value = vib[1]; l.connect(g); g.connect(o.detune); this.run(l, vol); }
    o.connect(this.amp(vol, into)); this.run(o, vol);
  }

  // noise through a filter
  hiss(type, hz, q, vol, into) { const n = this.audio.noise(); n.connect(this.filter(type, hz, q, this.amp(vol, into))); this.run(n, vol); }

  // a throat: a buzzing tone through the resonances of a mouth, [[hz, volume, q], ...]
  voice(hz, vol, mouth, { into, vib, wave = 'sawtooth' } = {}) {
    const m = this.ctx.createGain();
    for (const [f, v, q = 6] of mouth) m.connect(this.filter('bandpass', f, q, this.amp(v, into)));
    this.tone(wave, hz, vol, { into: m, vib });
  }

  // what goes through here comes and goes `rate` times a second (a growl, a rotor), by `depth` (0-1)
  flutter(rate, depth, secs, into = this.out, wave = 'sine') {
    const g = this.ctx.createGain(), l = this.ctx.createOscillator(), k = this.ctx.createGain();
    g.gain.value = 1 - depth / 2; k.gain.value = depth / 2; l.type = wave; this.line(l.frequency, rate);
    l.connect(k); k.connect(g.gain); g.connect(into); this.run(l, [[0, 1], [secs, 1]]);
    return g;
  }

  // what goes through here comes back `n` more times, quieter each time
  echo(gap, fall, n) {
    const first = this.amp(1);
    let from = first;
    for (let i = 1; i <= n; i++) { const d = this.ctx.createDelay(2), g = this.amp(fall ** i); d.delayTime.value = gap; from.connect(d); d.connect(g); from = d; }
    this.tail = Math.max(this.tail || 0, gap * n);
    return first;
  }

  // n short knocks scattered from second a to b: crackling, rattling, falling bits
  pops(n, a, b, hz, q, vol, len) {
    const src = this.audio.noise(), g = this.ctx.createGain(), at = Array.from({ length: n }, () => rnd(a, b)).sort((x, y) => x - y);
    g.gain.setValueAtTime(0, this.t + a);
    for (const s of at) { g.gain.setValueAtTime(vol * rnd(0.3, 1) * (1 - 0.6 * (s - a) / (b - a)), this.t + s); g.gain.setTargetAtTime(0, this.t + s + 0.001, len / 3); }
    src.connect(this.filter('bandpass', hz, q, g)); g.connect(this.out); this.run(src, [[a, 1], [b + len * 2, 1]]);
  }
}

// --- the sounds: how far each one carries (m), how long (s) before it may play again, its volume, its parts --------
export const SOUNDS = {
  // a two-tone wail, up and down twice
  siren: { reach: 520, gap: 3, vol: 0.46, play(S) {
    const f = S.filter('lowpass', 2300, 0.8), hz = [[0, 420], [0.9, 980], [1.9, 460], [2.8, 980], [4, 380]], vol = [[0, 0.001], [0.25, 0.1], [3.3, 0.1], [4, 0.001]];
    for (const detune of [-9, 9]) S.tone('sawtooth', hz, vol, { into: f, detune });
    S.tone('square', hz, [[0, 0.001], [0.25, 0.04], [3.3, 0.04], [4, 0.001]], { into: f, detune: 1200 });
  } },
  // glass, ice or concrete giving way: a sharp snap, splitting on, splinters ringing
  crack: { reach: 420, gap: 0.3, vol: 0.45, play(S) {
    S.hiss('highpass', 1400, 0.7, [[0, 0.7], [0.05, 0.12], [0.12, 0.001]]);
    S.tone('triangle', [[0, 190], [0.16, 52]], [[0, 0.6], [0.2, 0.001]]);
    S.pops(9, 0.04, 0.42, 2100, 1.2, 0.9, 0.035);
    for (let i = 0; i < 7; i++) { const t = 0.05 + i * 0.07 + rnd(0, 0.05); S.tone('sine', rnd(2300, 5200), [[t, 0.05], [t + rnd(0.15, 0.4), 0.0002]]); }
  } },
  // a dam, a hillside: a blow, then a long roar pouring out
  burst: { reach: 1200, gap: 2.5, vol: 0.48, play(S) {
    S.tone('sine', [[0, 82], [1.1, 27]], [[0, 0.8], [1.2, 0.001]]);
    S.hiss('lowpass', [[0, 500], [0.5, 2600], [2.5, 1300], [5.5, 260]], 0.6, [[0, 0.05], [0.35, 0.42], [2.2, 0.3], [5.5, 0.001]], S.flutter(5.3, 0.35, 5.5));
    S.hiss('bandpass', [[0, 2600], [5, 1100]], 0.7, [[0.2, 0.001], [1, 0.16], [2.6, 0.1], [5, 0.001]], S.flutter(9, 0.5, 5));
    S.hiss('lowpass', 95, 1.5, [[0, 0.01], [0.6, 0.9], [2.8, 0.5], [5, 0.001]]);
  } },
  // something big hits the water: a slap, the hollow gulp after it, drops coming down
  splash: { reach: 340, gap: 0.5, vol: 0.42, play(S) {
    S.hiss('bandpass', [[0, 700], [0.12, 2300], [1, 700]], 0.6, [[0, 0.02], [0.05, 0.62], [0.3, 0.26], [1.1, 0.001]]);
    S.hiss('lowpass', [[0, 900], [0.5, 180]], 0.8, [[0, 0.6], [0.5, 0.001]]);
    S.tone('sine', [[0.06, 210], [0.2, 70], [0.34, 170]], [[0.06, 0.01], [0.12, 0.34], [0.36, 0.001]]);
    for (let i = 0; i < 9; i++) { const t = rnd(0.35, 1.2), f = rnd(500, 1500); S.tone('sine', [[t, f], [t + 0.06, f * 1.7]], [[t, 0.045], [t + 0.07, 0.0005]]); }
  } },
  // a steam train's: a short one, a long one, a chord with the steam in it
  whistle: { reach: 560, gap: 4, vol: 0.42, play(S) {
    for (const [a, b] of [[0, 0.38], [0.55, 2]]) {
      const vol = (v) => [[a, 0.001], [a + 0.07, v], [b - 0.15, v * 0.9], [b + 0.12, 0.001]];
      for (const f of [466, 587, 698, 880]) S.tone('triangle', [[a, f * 0.9], [a + 0.12, f], [b - 0.12, f], [b + 0.12, f * 0.86]], vol(0.085), { vib: [5.5, 14] });
      S.hiss('bandpass', 1750, 1.6, vol(0.13));
    }
  } },
  // a church's, a ship's: one stroke, ringing out
  bell: { reach: 460, gap: 0.6, vol: 0.44, play(S) {
    for (const [r, v, len] of [[0.5, 0.2, 3.4], [1, 0.22, 2.6], [1.19, 0.13, 2.1], [1.5, 0.08, 1.7], [2, 0.12, 1.4], [2.74, 0.06, 0.8], [3.76, 0.04, 0.45], [5.4, 0.025, 0.25]]) S.tone('sine', 392 * r * rnd(0.998, 1.002), [[0, 0.001], [0.006, v], [len, 0.0004]]);
    S.hiss('bandpass', 2600, 1, [[0, 0.16], [0.04, 0.001]]);
  } },
  // a level crossing's: ding-ding-ding
  crossing: { reach: 300, gap: 2.2, vol: 0.65, play(S) {
    for (let i = 0; i < 6; i++) for (const [f, v] of [[1180, 0.16], [2790, 0.07], [4460, 0.025]]) S.tone('sine', f * (i % 2 ? 0.94 : 1), [[i * 0.37, 0.001], [i * 0.37 + 0.004, v], [i * 0.37 + 0.34, 0.0008]]);
  } },
  // a station's: three hard blares
  alarm: { reach: 420, gap: 2, vol: 0.55, play(S) {
    const f = S.filter('lowpass', 1900, 2, S.flutter(31, 0.45, 2.1));
    for (const a of [0, 0.7, 1.4]) for (const [hz, v] of [[311, 0.12], [370, 0.12], [622, 0.05]]) S.tone('sawtooth', [[a, hz * 0.8], [a + 0.08, hz], [a + 0.5, hz * 0.97]], [[a, 0.001], [a + 0.03, v], [a + 0.42, v], [a + 0.52, 0.001]], { into: f });
  } },
  // a long slow song, and the deep giving it back
  whale: { reach: 620, gap: 5, vol: 0.5, play(S) {
    const e = S.echo(0.43, 0.5, 3);
    const sing = (hz, vol, vib) => { S.tone('sine', hz, vol, { into: e, vib }); S.tone('triangle', hz.map(([s, f]) => [s, f * 2.01]), vol.map(([s, v]) => [s, v * 0.3]), { into: e, vib }); };
    sing([[0, 130], [0.9, 215], [1.7, 185], [2.5, 330], [3, 240]], [[0, 0.001], [0.5, 0.3], [2.3, 0.34], [3, 0.001]], [4.2, 25]);
    sing([[2.9, 300], [3.5, 620], [4, 540], [4.7, 780], [5.3, 260]], [[2.9, 0.001], [3.4, 0.17], [4.6, 0.15], [5.3, 0.001]], [6.5, 45]);
    S.tone('sine', [[0.4, 62], [2.6, 48]], [[0.4, 0.001], [1.2, 0.3], [2.8, 0.001]]);
  } },
  // a T-rex, a monster: a growl torn open and closing again
  roar: { reach: 480, gap: 1.6, vol: 0.65, play(S) {
    const vol = [[0, 0.01], [0.22, 1], [1.2, 0.8], [2.2, 0.001]], g = S.flutter([[0, 34], [0.4, 27], [2.2, 17]], 0.75, 2.2);
    const mouth = [[[[0, 320], [0.35, 820], [1.3, 640], [2.2, 260]], 1.7, 2.5], [[[0, 900], [0.35, 1750], [2.2, 700]], 0.9, 3], [150, 0.6, 1.2]];
    for (const k of [1, 1.47]) S.voice([[0, 74 * k], [0.35, 138 * k], [1.2, 104 * k], [2.2, 46 * k]], vol, mouth.map(([f, v, q]) => [f, v * 0.42, q]), { into: g, vib: [23, 130] });
    S.hiss('bandpass', [[0, 500], [0.35, 1500], [2.2, 380]], 0.9, [[0, 0.01], [0.25, 0.34], [1.2, 0.22], [2.2, 0.001]], g);
    S.tone('sine', [[0, 58], [0.4, 72], [2, 34]], [[0, 0.01], [0.3, 0.22], [2, 0.001]]);
  } },
  explosion: { reach: 950, gap: 0.35, vol: 0.48, play(S) {
    S.tone('sine', [[0, 105], [1.2, 25]], [[0, 0.02], [0.012, 0.85], [1.3, 0.001]]);
    S.hiss('lowpass', [[0, 4200], [0.3, 1100], [2, 110]], 0.8, [[0, 0.02], [0.012, 0.75], [0.35, 0.34], [2.1, 0.001]]);
    S.hiss('bandpass', [[0, 1900], [0.4, 600]], 0.7, [[0, 0.5], [0.4, 0.001]]);
    S.pops(12, 0.4, 1.7, 1300, 1.4, 0.4, 0.05);
  } },
  // a roller coaster comes by: wheels clattering, a rush of air, and everybody on board
  coaster: { reach: 330, gap: 3, vol: 0.38, play(S) {
    const by = (v) => [[0, 0.004], [1.2, v], [1.8, v * 0.8], [3.4, 0.001]];
    S.hiss('bandpass', [[0, 1100], [1.3, 1700], [3.4, 900]], 1.6, by(0.5), S.flutter([[0, 15], [1.3, 21], [3.4, 13]], 1, 3.4, S.out, 'square'));
    S.hiss('lowpass', [[0, 160], [1.3, 420], [3.4, 130]], 1, by(0.6));
    S.hiss('bandpass', [[0, 420], [1.3, 2500], [3.4, 420]], 1.2, by(0.24));
    for (let i = 0; i < 5; i++) { // each of them a scream of their own: up, held, and down the drop
      const a = 0.25 + i * 0.16 + rnd(0, 0.2), len = rnd(1.3, 2), f = rnd(560, 980);
      S.voice([[a, f * 0.75], [a + 0.25, f * 1.25], [a + len * 0.6, f * 1.15], [a + len, f * 0.6]], [[a, 0.001], [a + 0.15, 0.17], [a + len * 0.65, 0.13], [a + len, 0.001]], [[1150, 1, 3], [2700, 0.6, 4]], { vib: [rnd(6, 9), 60] });
    }
  } },
  // whoever lives in the haunted house: a run of dry laughs, sliding down, and one long one
  cackle: { reach: 300, gap: 4, vol: 0.38, play(S) {
    const e = S.echo(0.21, 0.4, 2), mouth = [[820, 1, 5], [1350, 0.7, 6], [2900, 0.45, 7]];
    let t = 0;
    for (let i = 0; i < 8; i++) {
      const len = i === 7 ? 0.75 : 0.105, f = 560 - i * 26 + (i % 2) * 34;
      S.voice([[t, f * 1.16], [t + len * 0.5, f], [t + len, f * 0.72]], [[t, 0.002], [t + 0.02, 0.7], [t + len * 0.6, 0.5], [t + len, 0.001]], mouth, { into: e, vib: [11, 70] });
      S.hiss('bandpass', 1700, 1.2, [[t, 0.12], [t + 0.05, 0.001]], e);
      t += len + 0.05 + i * 0.006;
    }
  } },
  // a shell opening high up: the bang, the thump of it, a shower of crackles
  firework: { reach: 850, gap: 0.3, vol: 0.45, play(S) {
    S.tone('sine', [[0, 130], [0.45, 38]], [[0, 0.02], [0.008, 0.62], [0.55, 0.001]]);
    S.hiss('lowpass', [[0, 5200], [0.18, 1300], [0.9, 240]], 0.7, [[0, 0.62], [0.12, 0.26], [0.9, 0.001]]);
    S.pops(34, 0.35, 1.7, 4200, 1.1, 0.75, 0.022);
  } },
  // a cat as big as a house
  meow: { reach: 420, gap: 2, vol: 0.48, play(S) {
    const hz = [[0, 205], [0.3, 365], [0.75, 330], [1.35, 190]], vol = [[0, 0.002], [0.16, 0.5], [0.8, 0.55], [1.4, 0.001]];
    S.voice(hz, vol, [[[[0, 340], [0.35, 1050], [0.8, 860], [1.35, 380]], 1.2, 5], [[[0, 1200], [0.35, 2350], [0.8, 1500], [1.35, 800]], 0.8, 6], [270, 0.5, 2]], { vib: [6, 22] });
    S.hiss('bandpass', [[0.15, 1500], [0.4, 2600], [1.2, 1200]], 2, [[0.1, 0.002], [0.35, 0.06], [1.2, 0.001]]);
  } },
  hiss: { reach: 340, gap: 0.8, vol: 0.27, play(S) {
    S.hiss('bandpass', [[0, 2400], [0.12, 4600], [1, 3300]], 0.8, [[0, 0.01], [0.07, 0.62], [0.6, 0.4], [1.05, 0.001]]);
    S.hiss('bandpass', [[0, 700], [1, 1250]], 1.3, [[0, 0.01], [0.06, 0.4], [0.6, 0.2], [1, 0.001]], S.flutter(38, 0.6, 1));
  } },
  // an airliner low overhead: the whine before it, the roar after it
  jet: { reach: 800, gap: 2.5, vol: 0.52, play(S) {
    S.hiss('lowpass', [[0, 350], [1.5, 2300], [2.4, 1200], [4.6, 170]], 0.7, [[0, 0.006], [1.5, 0.5], [2.4, 0.4], [4.6, 0.001]], S.flutter(13, 0.3, 4.6));
    S.hiss('lowpass', 120, 1.2, [[0, 0.01], [1.8, 0.9], [4.6, 0.001]]);
    for (const [f, v] of [[2300, 0.035], [2330, 0.03], [3450, 0.014]]) S.tone('sawtooth', [[0, f], [1.3, f * 0.98], [1.9, f * 0.66], [3.4, f * 0.6]], [[0, 0.001], [1.4, v], [3.4, 0.0002]]);
  } },
  // a ship's
  horn: { reach: 900, gap: 4, vol: 0.6, play(S) {
    const f = S.filter('lowpass', [[0, 240], [0.3, 780], [2.2, 620], [2.6, 220]], 0.8);
    for (const [hz, v] of [[98, 0.16], [98.8, 0.16], [147, 0.12], [196.5, 0.08]]) S.tone('sawtooth', [[0, hz * 0.96], [0.2, hz]], [[0, 0.001], [0.18, v], [2.15, v], [2.65, 0.001]], { into: f });
  } },
  // a rotor going by; one every few seconds, each fading into the next
  chopper: { reach: 260, gap: 2, vol: 0.85, play(S) {
    const vol = (v) => [[0, 0.002], [0.7, v], [2.5, v], [3.2, 0.001]], g = S.flutter(11.5, 1, 3.2, S.out, 'sawtooth');
    S.hiss('lowpass', 420, 1.4, vol(0.55), g); S.hiss('bandpass', 1300, 0.8, vol(0.26), g); S.tone('triangle', 86, vol(0.14));
  } },
  // a wall of sand and wind, howling round the corners
  gust: { reach: 700, gap: 4, vol: 0.48, play(S) {
    const vol = (v) => [[0, 0.004], [1.6, v], [3, v * 0.7], [5.4, 0.001]];
    S.hiss('bandpass', [[0, 260], [1.8, 780], [3.2, 480], [5.4, 220]], 0.7, vol(0.6));
    S.hiss('bandpass', [[0, 430], [1.6, 860], [2.7, 590], [3.7, 760], [5.4, 380]], 14, vol(0.8));
    S.hiss('highpass', 3200, 0.7, vol(0.045), S.flutter(7, 0.7, 5.4));
  } },
  creak: { reach: 330, gap: 1.5, vol: 2.2, play(S) { S.audio.creak(1, S.out, S.t); S.end = S.t + 1.6; } },
  // something very heavy comes to lie
  thud: { reach: 420, gap: 0.3, vol: 0.75, play(S) {
    S.tone('sine', [[0, 88], [0.4, 31]], [[0, 0.02], [0.008, 0.75], [0.55, 0.001]]);
    S.hiss('lowpass', [[0, 1900], [0.35, 200]], 0.8, [[0, 0.8], [0.4, 0.001]]);
    S.pops(6, 0.12, 0.5, 700, 1.2, 0.35, 0.05);
  } },
  // blocks, planks and bricks tumbling over each other
  clatter: { reach: 300, gap: 0.6, vol: 1, play(S) {
    for (const [n, hz, v] of [[9, 620, 1.4], [10, 1150, 1.2], [8, 2100, 0.7]]) S.pops(n, 0, 1.25, hz, 7, v * 1.6, 0.06);
    S.pops(6, 0, 1, 240, 2, 1.1, 0.09);
  } },
  // two planks: a clapperboard, a big switch
  clap: { reach: 260, gap: 0.2, vol: 0.9, play(S) {
    S.hiss('bandpass', 1500, 1, [[0, 0.95], [0.03, 0.14], [0.11, 0.001]]);
    for (const [f, v] of [[430, 0.4], [910, 0.28], [1630, 0.16]]) S.tone('triangle', f, [[0, v], [0.09, 0.001]]);
  } },
  crowd: { reach: 260, gap: 2, vol: 0.8, play(S) { S.audio.cheer(1, 2.6, S.out, S.t); S.end = S.t + 2.6; } },
};

// a sound's parts into `out`, `t` on the audio clock: when it is over
export function playInto(audio, name, out, t, pitch = 1) {
  const S = new Score(audio, out, t, pitch);
  SOUNDS[name].play(S);
  return S.end + (S.tail || 0);
}

// --- the game's ears ---------------------------------------------------------------------------------
export class MapSounds {
  constructor(game) { this.game = game; this.voices = []; this.last = {}; this.tmp = {}; }

  // where it is for whoever of the players here is nearest to it
  hear(x, y, z, reach) {
    const { session, renderer } = this.game, tmp = this.tmp;
    let best = 0, d = Infinity;
    for (let i = 0; i < session.humans.length; i++) { const v = session.humans[i].car.vehicle, q = (v.x - x) ** 2 + (v.y - y) ** 2 + (v.z - z) ** 2; if (q < d) { d = q; best = i; } }
    return heard(tmp, x, y, z, reach, session.humans[best].car.vehicle, renderer.cameras[best] || renderer.cameras[0], session.mirrored);
  }

  // only while a race is on the screen (not behind a menu or the pause), and only once there is sound at all
  live() {
    const { audio, state, session } = this.game;
    return !!session && (state === 'race' || state === 'results') && !!audio.ctx && audio.ctx.state === 'running' && audio.master > 0;
  }

  // true: you can hear it. `follow`: a thing that moves, instead of x, y, z; `far`: the part of it (0-1) that carries all over the map
  play(name, { x = 0, y = 0, z = 0, vol = 1, pitch = 1, follow = null, far = 0 } = {}) {
    const snd = SOUNDS[name];
    if (!snd || !this.live()) return false;
    const audio = this.game.audio, ctx = audio.ctx, now = ctx.currentTime, h = this.hear(follow ? follow.x : x, follow ? follow.y : y, follow ? follow.z : z, snd.reach);
    vol = Math.min(1.5, vol) * snd.vol;
    h.gain = Math.max(h.gain, far);
    if (!(h.gain * vol > FAINT) || now - (this.last[name] ?? -99) < snd.gap) return false;
    this.sweep(now);
    if (this.voices.length >= MAX) {
      const weak = this.voices.reduce((a, b) => (b.gain < a.gain ? b : a));
      if (weak.gain >= h.gain * vol) return false;
      this.drop(weak, now);
    }
    this.last[name] = now;
    const g = ctx.createGain(), f = ctx.createBiquadFilter(), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null; // (none on old iPhones)
    g.gain.value = h.gain * vol; f.type = 'lowpass'; f.Q.value = 0.5; f.frequency.value = h.cut;
    f.connect(g); if (p) { p.pan.value = h.pan; g.connect(p); p.connect(audio.sfx); } else g.connect(audio.sfx);
    this.voices.push({ name, g, f, p, last: p || g, x, y, z, vol, follow, far, reach: snd.reach, gain: h.gain * vol, end: playInto(audio, name, f, now + h.wait + 0.01, pitch) + 0.1 });
    return true;
  }

  // every frame: they stay where they are while the cars go on
  frame() {
    if (!this.voices.length) return;
    if (!this.live()) { this.stop(); return; }
    const now = this.game.audio.ctx.currentTime;
    this.sweep(now);
    for (const v of this.voices) {
      const at = v.follow || v, h = this.hear(at.x, at.y, at.z, v.reach);
      v.gain = Math.max(h.gain, v.far) * v.vol;
      v.g.gain.setTargetAtTime(v.gain, now, 0.06); v.f.frequency.setTargetAtTime(h.cut, now, 0.1);
      if (v.p) v.p.pan.setTargetAtTime(h.pan, now, 0.06);
    }
  }

  // the ones that are over
  sweep(now) { for (let i = this.voices.length - 1; i >= 0; i--) if (now > this.voices[i].end) { this.voices[i].last.disconnect(); this.voices.splice(i, 1); } }

  // quickly out
  drop(v, now) { v.g.gain.cancelScheduledValues(now); v.g.gain.setTargetAtTime(0, now, 0.03); this.voices.splice(this.voices.indexOf(v), 1); setTimeout(() => v.last.disconnect(), 400); }

  // the pause, the way out of a race: all of them
  stop() {
    if (!this.voices.length) return;
    const now = this.game.audio.ctx.currentTime;
    while (this.voices.length) this.drop(this.voices[0], now);
  }
}
