// The music: a song per track and one theme for all the menus, played by a small synth. No audio
// files: the instruments are worked out once into short sound buffers, a note is one of them played
// at the right speed (far cheaper than stacks of live oscillators, which matters on phones).
//
// How a song is written (SONGS):
//   root, scale      the key; every note is a step of the scale: 0 = root, 7 = an octave up
//   A, B             verse and chorus: ch = one chord per bar (the scale step it is built on),
//                    mel = the tune, one bar between | and |, evenly split between its tokens:
//                    a scale step, - holds the note, . is a rest
//   bass, arp, drums 16 characters = the 16ths of a bar. bass: r root, o octave, f fifth, - hold.
//                    arp: which note of the chord. drums: x hit, o soft hit
import { MAJ, MIN, DOR, PHR, HIJ } from './scales.js';
import { MAP_DATA } from './maps/layouts.js';


export const SONGS = {
  // the menus: a relaxed night-drive theme
  menu: {
    bpm: 104, root: 45, scale: MIN, gain: 1, menu: true,
    A: { ch: [0, 5, 2, 6], inst: 'epiano', oct: 12, mel: '4 - - - - - 2 4 | 5 - - - 4 - - - | 6 - - - - - 4 6 | 8 - - - - - . .' },
    B: { ch: [5, 6, 0, 2, 5, 6, 0, 0], inst: 'saw', oct: 12, mel: '7 - - 9 - - 8 7 | 8 - - 6 - - 4 - | 7 - - - - - 4 6 | 9 - - - 8 - 6 - | 7 - - 9 - - 10 9 | 8 - - 10 - - 8 - | 11 - - - - - 9 8 | 7 - - - - - . .' },
    bass: 'r-..r-r-..r-r-o-', arp: '0.1.2.3.2.1.2.1.', arpInst: 'pluck',
    drums: { kick: 'x.....x.x.......', snare: '....x.......x...', hat: '..x...x...x...xo' }, kit: { kick: 'deep', snare: 'gated' },
  },
  // Sunset Coast: sunny synthwave
  coast: {
    bpm: 114, root: 53, scale: MAJ, gain: 1,
    A: { ch: [5, 3, 0, 4], inst: 'epiano', oct: 12, mel: '9 - 7 . . . 5 7 | 5 - . . . . 3 5 | 4 - 2 . . . 0 2 | 4 - - - . . . .' },
    B: { ch: [3, 4, 2, 5, 3, 4, 0, 0], inst: 'square', oct: 0, mel: '7 - - 6 5 - 7 - | 8 - - 7 6 - 4 - | 6 - - 5 4 - 6 - | 7 - - - - - 5 6 | 7 - - 6 5 - 7 - | 8 - - 9 8 - 6 - | 9 - - - 8 - 7 - | 7 - - - - - . .' },
    bass: 'r.r.r.r.r.r.r.o.', arp: '0.2.1.3.0.2.1.3.', arpInst: 'pluck',
    drums: { kick: 'x...x...x...x...', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.xo' }, kit: { kick: 'punch', snare: 'gated' },
  },
  // Neon City: dark, pumping night drive
  city: {
    bpm: 120, root: 54, scale: MIN, gain: 1,
    A: { ch: [0, 0, 5, 6], inst: 'square', oct: 0, mel: '7 . . 7 . . 4 . | . . 6 . 7 - - . | 5 . . 5 . . 9 . | 8 - - . 6 - - .' },
    B: { ch: [0, 5, 2, 6, 0, 5, 2, 6], inst: 'saw', oct: 0, mel: '7 - 7 9 - 8 7 - | 9 - - 8 7 - 5 - | 6 - 6 9 - 8 6 - | 8 - - - 6 - 4 6 | 7 - 7 9 - 8 7 - | 9 - - 10 9 - 7 - | 11 - - 10 9 - 8 - | 8 - - - 10 - 8 -' },
    bass: '..rr..rr..rr..ro', bassInst: 'reese', arp: '0120120120120123', arpInst: 'pluck',
    drums: { kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.', open: '..............o.' }, kit: { kick: 'hard', snare: 'clap' },
  },
  // Alpine Pass: bright and uplifting
  alpine: {
    bpm: 126, root: 50, scale: MAJ, gain: 1,
    A: { ch: [5, 3, 0, 4], inst: 'bell', oct: 12, mel: '7 . 9 . 7 . 5 . | 7 - - . 5 . 3 . | 4 . 7 . 4 . 2 . | 6 - - . 8 - - .' },
    B: { ch: [0, 4, 5, 3, 0, 4, 5, 3], inst: 'saw', oct: 0, mel: '4 - 7 - 9 - 8 7 | 8 - - 6 4 - - - | 5 - 7 - 9 - 8 7 | 10 - - 9 7 - - - | 11 - - 9 7 - 9 - | 11 - - 8 6 - 8 - | 9 - - 7 5 - 7 - | 10 - 9 - 8 - 7 -' },
    bass: '..r...r...r...r.', arp: '0.1.2.3.2.3.1.2.', arpInst: 'pluck',
    drums: { kick: 'x...x...x...x...', snare: '....x.......x...', hat: 'o.o.o.o.o.o.o.oo', open: '..x...x...x...x.' }, kit: { kick: 'punch', snare: 'clap' },
  },
  // Whiteout Summit: icy drum and bass
  snow: {
    bpm: 170, root: 52, scale: MIN, gain: 1,
    A: { ch: [0, 0, 5, 5], inst: 'bell', oct: 12, mel: '7 . . 9 . . 11 . | . . 9 . . . 8 . | 7 . . 9 . . 12 . | . . 9 . . . 8 .' },
    B: { ch: [5, 5, 6, 6, 0, 0, 2, 2], inst: 'saw', oct: 0, mel: '9 - - - - - 7 - | 5 - - - 7 - - - | 10 - - - - - 8 - | 6 - - - 8 - - - | 11 - - - 9 - 7 - | 9 - - - - - 8 7 | 6 - - - 9 - - - | 11 - - - - - - -' },
    bass: 'r-----..r---..o-', bassInst: 'reese', arp: '0...2...1...3...', arpInst: 'bell',
    drums: { kick: 'x.........x.....', snare: '....x..o.o..x..o', hat: 'x.x.x.x.x.x.x.x.' }, kit: { kick: 'hard', snare: 'crisp' },
  },
  // Scorched Canyon: desert rock with a twang, shuffled
  canyon: {
    bpm: 112, root: 55, scale: DOR, gain: 1, swing: 0.3,
    A: { ch: [0, 0, 3, 0], inst: 'guitar', oct: 0, mel: '0 . 0 2 . 3 . 4 | . . 3 . 2 . 0 . | 3 . 3 5 . 7 . 5 | 4 - - . 2 . 0 .' },
    B: { ch: [0, 6, 3, 0, 0, 6, 2, 6], inst: 'guitar', oct: 0, mel: '7 - 9 8 7 - 4 - | 6 - - - 8 - 6 - | 5 - 7 5 3 - 5 - | 4 - - - - - . . | 7 - 9 8 7 - 11 - | 10 - - - 8 - 10 - | 9 - 8 - 6 - 4 - | 6 - - 8 - - 6 -' },
    bass: 'r...r.r.r...r.f.', arp: '0.1.2.1.0.1.2.1.', arpInst: 'guitar',
    drums: { kick: 'x.....x.x.....x.', snare: '....x.......x...', hat: 'x.o.x.o.x.o.x.o.', perc: '....x..o....x.oo' }, kit: { kick: 'deep', snare: 'clap', perc: 'tom' },
  },
  // Monsoon Jungle: marimbas over tribal drums
  jungle: {
    bpm: 126, root: 50, scale: DOR, gain: 1,
    A: { ch: [0, 0, 0, 6], inst: 'square', oct: 12, mel: '4 - - 6 7 - - . | . . 9 - 8 - 7 - | 4 - - 6 7 - - . | 6 - - - 8 - - .' },
    B: { ch: [0, 0, 3, 3, 0, 0, 6, 6], inst: 'marimba', oct: 12, mel: '7 . 9 7 . 11 . 9 | . 7 . 9 8 . 7 . | 7 . 10 7 . 12 . 10 | . 9 . 8 7 . 5 . | 7 . 9 7 . 11 . 9 | . 7 . 9 8 . 7 . | 8 . 10 8 . 13 . 10 | . 8 . 6 8 - - .' },
    bass: 'r..r..r...r.r.o.', arp: '0.21.02.1.02.12.', arpInst: 'marimba',
    drums: { kick: 'x...x...x...x...', snare: '............x...', hat: '..o...o...o...o.', perc: 'x..x..o.x..o.xoo' }, kit: { kick: 'deep', snare: 'crisp', perc: 'tom' },
  },
  // Canal Quarter: funky house with an electric piano
  canal: {
    bpm: 120, root: 57, scale: MAJ, gain: 1, swing: 0.12, sevenths: true,
    A: { ch: [5, 1, 4, 0], inst: 'epiano', oct: 0, mel: '9 . . 7 . . 5 . | 8 . . 5 . . 3 . | 8 . . 6 . . 4 . | 7 . . . 4 . 7 .' },
    B: { ch: [3, 2, 5, 0, 3, 2, 5, 0], inst: 'square', oct: 0, mel: '7 - 9 - . 10 9 7 | 6 - - 4 . 6 . 4 | 5 - 7 - . 9 8 7 | 9 - - - 8 7 4 - | 10 - 9 - . 7 9 10 | 11 - - 9 . 8 . 6 | 7 - 9 - . 12 11 9 | 11 - - - - - . .' },
    bass: 'r..r..o.r..r.fo.', arp: '..3...2...3..2..', arpInst: 'epiano',
    drums: { kick: 'x...x...x...x...', snare: '....x.......x...', hat: 'o.oo..oo..oo..oo', open: '..x...x...x...x.' }, kit: { kick: 'punch', snare: 'clap' },
  },
  // Skyport: big festival chords
  airport: {
    bpm: 128, root: 52, scale: MAJ, gain: 1, stab: true,
    A: { ch: [5, 5, 3, 3], inst: 'pluck', oct: 12, mel: '5 . 7 . . 5 . 7 | . 9 . 8 . 7 . . | 5 . 7 . . 5 . 7 | . 10 . 9 . 7 . .' },
    B: { ch: [5, 3, 0, 4, 5, 3, 0, 4], inst: 'saw', oct: 0, mel: '9 - 9 - 8 - 7 - | 7 - - 10 - - 9 - | 11 - 11 - 9 - 7 - | 8 - - 6 - - 8 - | 9 - 9 - 8 - 7 - | 12 - - 10 - - 9 - | 11 - - - 9 - 11 - | 13 - - 11 - - 8 -' },
    bass: '..r...r...r...r.', arp: '0.1.2.0.1.2.0.3.', arpInst: 'pluck',
    drums: { kick: 'x...x...x...x...', snare: '....x.......x...', hat: 'o.o.o.o.o.o.o.o.', open: '..x...x...x...x.' }, kit: { kick: 'hard', snare: 'clap' },
  },
  // Nebula Ring: trance
  space: {
    bpm: 136, root: 49, scale: MIN, gain: 1,
    A: { ch: [0, 0, 5, 6], inst: 'saw', oct: 0, mel: '7 - - - - - 4 - | 6 - - - 7 - - - | 9 - - - - - 7 - | 8 - - - 6 - - -' },
    B: { ch: [5, 6, 0, 0, 3, 4, 5, 6], inst: 'saw', oct: 0, mel: '9 - - 9 - - 8 - | 8 - - 10 - - 8 - | 11 - - 9 - - 7 - | 9 - - - - - 8 7 | 10 - - 10 - - 9 - | 11 - - 11 - - 10 - | 12 - - 12 - - 11 - | 13 - - - 10 - 8 -' },
    bass: '.rrr.rrr.rrr.rrr', arp: '0123120230120132', arpInst: 'pluck',
    drums: { kick: 'x...x...x...x...', snare: '....x.......x...', hat: 'o.o.o.o.o.o.o.o.', open: '..x...x...x...x.' }, kit: { kick: 'hard', snare: 'clap' },
  },
  // Magma Core: heavy and distorted
  volcano: {
    bpm: 140, root: 50, scale: PHR, gain: 1,
    A: { ch: [0, 0, 1, 0], inst: 'grit', oct: -12, mel: '0 0 . 0 1 . 0 . | 0 0 . 0 3 . 1 . | 1 1 . 1 3 . 1 . | 0 0 . 4 3 . 1 .' },
    B: { ch: [0, 1, 0, 6, 0, 1, 5, 6], inst: 'square', oct: 0, mel: '7 - . 7 8 - 7 - | 8 - . 8 10 - 8 - | 11 - . 9 7 - 9 - | 10 - - 8 6 - - - | 7 - . 7 8 - 7 - | 8 - . 10 12 - 10 - | 12 - - 9 7 - 9 - | 10 - 8 - 6 - 8 -' },
    bass: 'r.rrr.rrr.rrr.rr', bassInst: 'grit', arp: '0.2.0.1.0.2.0.3.', arpInst: 'pluck',
    drums: { kick: 'x..x..x.x..x..x.', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', perc: '..............oo' }, kit: { kick: 'hard', snare: 'crisp', perc: 'tom' },
  },
  // Mirage Bay: oud and hand drums over a modern beat
  mirage: {
    bpm: 114, root: 51, scale: HIJ, gain: 1,
    A: { ch: [0, 0, 1, 0], inst: 'oud', oct: 0, mel: '0 . 1 2 . 1 0 . | 2 . 3 4 . 3 2 . | 3 . 4 5 . 4 3 . | 2 1 2 . 0 - - .' },
    B: { ch: [0, 0, 1, 1, 0, 0, 6, 0], inst: 'oud', double: 'saw', oct: 0, mel: '7 - 8 9 - 8 7 - | 9 - 10 9 8 - 7 - | 8 - 10 12 - 11 10 - | 10 - 9 8 - - - - | 11 - 12 11 10 - 9 - | 9 - 10 9 8 - 7 - | 8 - 6 8 10 - 8 - | 7 - - - - - . .' },
    bass: 'r..r..r.r...r.f.', arp: '0.2.1.2.0.2.1.2.', arpInst: 'pluck',
    drums: { kick: 'x...x...x...x...', snare: '....o.......x...', hat: '..o...o...o...o.', dum: 'x.......x.......', tek: '..x...xo....x.oo' }, kit: { kick: 'deep', snare: 'clap' },
  },
};

for (const [id, d] of Object.entries(MAP_DATA)) if (d) SONGS[id] = d.song;

// The order the parts are played in; after the last one it goes back to `loop`. on: which
// instruments play (k kick, s snare, h hats, b bass, p pad, m tune, a arpeggio, + tune thicker).
// `intro` builds up and the first chorus drops right at GO.
const RACE_FORM = {
  loop: 2,
  parts: [
    { p: 'A', bars: 2, on: 'hbpa', build: true }, // lead-in
    { p: 'B', bars: 8, on: 'kshbpm' },
    { p: 'A', bars: 8, on: 'kshbpm' },
    { p: 'A', bars: 8, on: 'kshbpma', end: true },
    { p: 'B', bars: 8, on: 'kshbpma' },
    { p: 'B', bars: 8, on: 'kshbpma+' },
    { p: 'A', bars: 8, on: 'pma', build: true }, // a breath, then the big one
    { p: 'B', bars: 8, on: 'kshbpma+' },
    { p: 'B', bars: 8, on: 'kshbpma', end: true },
  ],
};
const MENU_FORM = {
  loop: 1,
  parts: [
    { p: 'A', bars: 4, on: 'pa' },
    { p: 'A', bars: 8, on: 'kshbpma' },
    { p: 'B', bars: 8, on: 'kshbpm' },
    { p: 'A', bars: 8, on: 'hbpa' },
    { p: 'B', bars: 8, on: 'kshbpma', end: true },
  ],
};
// the final lap: everything on, a tone higher and a touch faster
const FINAL_FORM = {
  loop: 0,
  parts: [{ p: 'B', bars: 8, on: 'kshbpma+' }, { p: 'B', bars: 8, on: 'kshbpma+', end: true }, { p: 'A', bars: 8, on: 'kshbpma' }],
};

const midiHz = (n) => 440 * Math.pow(2, (n - 69) / 12);
// a step of the scale in semitones above the root (7 = an octave up, -1 = just below it)
export const degree = (scale, d) => scale[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);

// 'mel' text -> per bar, a list of { at, len, d }: start and length in 16ths, and the scale step
const melodies = new Map();
export function parseMelody(text) {
  if (melodies.has(text)) return melodies.get(text);
  const bars = text.split('|').map((bar) => {
    const tok = bar.trim().split(/\s+/), w = 16 / tok.length, notes = [];
    tok.forEach((k, i) => {
      if (k === '-') { if (notes.length) notes[notes.length - 1].len += w; } else if (k !== '.') notes.push({ at: i * w, len: w, d: Number(k) });
    });
    return notes;
  });
  melodies.set(text, bars);
  return bars;
}

// --- instruments ------------------------------------------------------------------------------
// Each is worked out once, when a song first needs it: { note, buf, loop } per octave or so.
function rand32(a) { return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// a sawtooth / square without the harsh digital edges (polyBLEP)
function blep(p, dp) {
  if (p < dp) { const t = p / dp; return t + t - t * t - 1; }
  if (p > 1 - dp) { const t = (p - 1) / dp; return t * t + t + t + 1; }
  return 0;
}

export class Kit {
  constructor() { this.rate = 44100; this.made = new Map(); } // (needs no sound output yet, so it can be filled early)

  get(name) {
    let v = this.made.get(name);
    if (!v) { v = this.make(name); this.made.set(name, v); }
    return v;
  }

  buffer(sec, channels, fill) {
    const n = Math.max(1, Math.round(sec * this.rate)), b = new AudioBuffer({ numberOfChannels: channels, length: n, sampleRate: this.rate });
    for (let c = 0; c < channels; c++) fill(b.getChannelData(c), c, n);
    return b;
  }

  // voices slightly out of tune with each other, spread left to right, in a loop without a seam
  // (every voice fits a whole number of waves into it)
  stack(note, sec, detune, { square = 0, sub = 0, drive = 0, spread = 0.7, seed = 1 } = {}) {
    const base = Math.round(midiHz(note) * sec);
    const buf = this.buffer(sec, 2, (out, c, n) => {
      const rnd = rand32(seed);
      for (let v = 0; v < detune.length; v++) {
        const dp = (base + detune[v]) / n, pan = detune.length > 1 ? (v / (detune.length - 1)) * 2 - 1 : 0;
        const g = (1 + (c ? pan : -pan) * spread) / Math.sqrt(detune.length) / 2;
        let p = rnd();
        for (let i = 0; i < n; i++) {
          let x = 2 * p - 1 - blep(p, dp);
          if (square) { let q = p + 0.5; if (q >= 1) q -= 1; x = x * (1 - square) + (x - (2 * q - 1 - blep(q, dp))) * square; }
          out[i] += x * g;
          p += dp; if (p >= 1) p -= 1;
        }
      }
      if (sub) for (let i = 0; i < n; i++) out[i] += Math.sin((i / n) * base * 2 * Math.PI) * sub;
      if (drive) for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] * drive) * 0.6;
    });
    return { note, buf, loop: true, hz: base / sec };
  }

  // a plucked string (Karplus-Strong): noise going round a loop as long as the wave
  string(note, sec, { damp = 0.5, decay = 0.996, pick = 0.2, double = 0, seed = 3 } = {}) {
    const hz = midiHz(note);
    const buf = this.buffer(sec, 2, (out, c, n) => {
      for (const [k, det] of double ? [[0, 1], [1, 1 + double]] : [[0, 1]]) {
        const period = this.rate / (hz * det) - 1 + damp, L = Math.floor(period), frac = period - L; // (the loop's filter adds the rest)
        const line = new Float32Array(L + 1), rnd = rand32(seed + k * 7 + c);
        let last = 0;
        for (let i = 0; i <= L; i++) { const x = rnd() * 2 - 1; last += (x - last) * 0.55; line[i] = last; }
        const nut = Math.max(1, Math.floor(L * pick));
        const src = line.slice();
        for (let i = 0; i <= L; i++) line[i] = src[i] - src[(i + nut) % (L + 1)] * 0.8; // where it is plucked
        let w = 0, y1 = 0;
        for (let i = 0; i < n; i++) {
          const a = line[w], b = line[(w + 1) % (L + 1)];
          const y = (a * (1 - damp) + b * damp) * decay;
          const z = y1 * frac + y * (1 - frac); // (the part of a sample the loop is longer by)
          y1 = y;
          line[w] = z; w = (w + 1) % (L + 1);
          out[i] += a * (double ? 0.6 : 0.9) * (c === k ? 1 : 0.8);
        }
      }
      for (let i = 0; i < 400 && i < n; i++) out[n - 1 - i] *= i / 400;
    });
    return { note, buf, hz };
  }

  // tones that ring out: parts = [ratio, level, decay in s, FM amount]
  struck(note, sec, parts, click = 0) {
    const hz = midiHz(note);
    const buf = this.buffer(sec, 1, (out, c, n) => {
      const rnd = rand32(9);
      for (const [ratio, level, dec, fm = 0] of parts) {
        for (let i = 0; i < n; i++) {
          const t = i / this.rate, e = Math.exp(-t / dec) * Math.min(1, t / 0.002);
          out[i] += Math.sin(2 * Math.PI * hz * ratio * t + (fm ? Math.sin(2 * Math.PI * hz * ratio * t * 1.0005) * fm * Math.exp(-t / (dec * 0.35)) : 0)) * level * e;
        }
      }
      if (click) for (let i = 0; i < 300; i++) out[i] += (rnd() * 2 - 1) * click * (1 - i / 300) ** 3;
      for (let i = 0; i < 400 && i < n; i++) out[n - 1 - i] *= i / 400;
    });
    return { note, buf, hz };
  }

  // drums: a falling tone and / or filtered noise
  drum(sec, { from = 0, to = 0, bend = 0.03, tone = 0, toneDec = 0.1, noise = 0, noiseDec = 0.1, hp = 0, lp = 1, click = 0, gate = 0, claps = 0, drive = 0, metal = 0, seed = 5 }) {
    const buf = this.buffer(sec, noise && !tone ? 2 : 1, (out, c, n) => {
      const rnd = rand32(seed + c * 31);
      let ph = 0, l = 0, h = 0, px = 0;
      for (let i = 0; i < n; i++) {
        const t = i / this.rate;
        let x = 0;
        if (tone) { ph += (to + (from - to) * Math.exp(-t / bend)) / this.rate; x += Math.sin(ph * 2 * Math.PI) * tone * Math.exp(-t / toneDec) * Math.min(1, t / 0.0015); }
        if (noise) {
          let w = rnd() * 2 - 1;
          if (metal) for (const f of [2.0, 3.01, 4.17, 5.43, 6.79, 8.21]) w += Math.sign(Math.sin(2 * Math.PI * 1040 * f * t)) * metal; // cymbals: clashing squares
          l += (w - l) * lp; const y = l; h = hp * (h + y - px); px = y;
          let e = gate ? (t < gate ? 1 - (t / gate) * 0.45 : Math.exp(-(t - gate) / 0.018) * 0.55) : Math.exp(-t / noiseDec);
          if (claps) { const q = t / 0.011; if (q < claps) e = 0.35 + 0.65 * Math.exp(-(q % 1) * 3); else e = Math.exp(-(t - claps * 0.011) / noiseDec); }
          x += (hp ? h : l) * noise * e;
        }
        if (click && t < 0.004) x += (rnd() * 2 - 1) * click * (1 - t / 0.004);
        if (drive) x = Math.tanh(x * drive) / Math.tanh(drive);
        out[i] = x * Math.min(1, (n - i) / 200);
      }
    });
    return { buf };
  }

  make(name) {
    switch (name) {
      // looping waves, one per octave so high notes don't sound squeezed
      case 'saw': return [45, 57, 69].map((n, i) => this.stack(n, [4, 2, 2][i], [0, -1, 1, -3, 3, -5, 5].map((d) => d * [1, 1, 2][i]), { seed: 11 }));
      case 'square': return [57, 69].map((n, i) => this.stack(n, 2, [[-1, 1], [-2, 2]][i], { square: 0.85, spread: 0.35, seed: 5 }));
      case 'bass': return [this.stack(33, 2, [0, 1], { spread: 0.15, sub: 0.5, seed: 2 })];
      case 'reese': return [this.stack(33, 2, [-1, 0, 1, 2], { spread: 0.4, sub: 0.45, seed: 4 })];
      case 'grit': return [this.stack(33, 4, [-1, 0, 1], { spread: 0.3, sub: 0.4, drive: 3.2, square: 0.3, seed: 6 })];
      // plucked and struck
      case 'guitar': return [43, 55, 67, 79].map((n) => this.string(n, 2.2, { damp: 0.35, decay: 0.9965, pick: 0.13 }));
      case 'oud': return [43, 55, 67, 79].map((n) => this.string(n, 1.6, { damp: 0.5, decay: 0.994, pick: 0.28, double: 0.0022 }));
      case 'epiano': return [48, 60, 72, 84].map((n) => this.struck(n, 2, [[1, 0.8, 0.9, 1.1], [2, 0.16, 0.5], [7, 0.07, 0.07]]));
      case 'bell': return [60, 72, 84].map((n) => this.struck(n, 2, [[1, 0.6, 0.8], [2.76, 0.16, 0.35], [4, 0.2, 0.4], [5.4, 0.07, 0.15]]));
      case 'marimba': return [48, 60, 72, 84].map((n) => this.struck(n, 0.9, [[1, 0.95, 0.22], [3.93, 0.28, 0.06], [9.2, 0.1, 0.02]], 0.12));
      // drums
      case 'kick:deep': return this.drum(0.45, { from: 150, to: 46, bend: 0.028, tone: 1, toneDec: 0.16, click: 0.25 });
      case 'kick:punch': return this.drum(0.4, { from: 210, to: 50, bend: 0.022, tone: 1.05, toneDec: 0.13, click: 0.35, drive: 1.3 });
      case 'kick:hard': return this.drum(0.38, { from: 260, to: 50, bend: 0.02, tone: 1.2, toneDec: 0.12, click: 0.45, drive: 2 });
      case 'snare:gated': return this.drum(0.36, { from: 260, to: 180, bend: 0.02, tone: 0.5, toneDec: 0.09, noise: 0.62, gate: 0.17, hp: 0.93, lp: 0.55 });
      case 'snare:crisp': return this.drum(0.25, { from: 300, to: 195, bend: 0.015, tone: 0.55, toneDec: 0.06, noise: 0.7, noiseDec: 0.075, hp: 0.92, lp: 0.7 });
      case 'snare:clap': return this.drum(0.32, { noise: 0.95, noiseDec: 0.08, claps: 3, hp: 0.88, lp: 0.4 });
      case 'hat': return this.drum(0.08, { noise: 0.42, noiseDec: 0.018, hp: 0.55, lp: 1, metal: 0.16 });
      case 'open': return this.drum(0.3, { noise: 0.36, noiseDec: 0.085, hp: 0.55, lp: 1, metal: 0.18 });
      case 'crash': return this.drum(1.8, { noise: 0.42, noiseDec: 0.5, hp: 0.7, lp: 0.9, metal: 0.12 });
      case 'tom': return this.drum(0.4, { from: 175, to: 88, bend: 0.05, tone: 0.95, toneDec: 0.14, click: 0.15 });
      case 'dum': return this.drum(0.4, { from: 130, to: 78, bend: 0.03, tone: 1, toneDec: 0.15, click: 0.2 });
      case 'tek': return this.drum(0.12, { from: 520, to: 380, bend: 0.01, tone: 0.5, toneDec: 0.035, noise: 0.5, noiseDec: 0.02, hp: 0.8, lp: 0.8, click: 0.4 });
      case 'riser': return { buf: this.buffer(4, 2, (out, c, n) => { // wind coming up before a drop
        const rnd = rand32(21 + c); let l = 0, h = 0, px = 0;
        for (let i = 0; i < n; i++) { const k = i / n, a = 0.03 + 0.5 * k * k; l += (rnd() * 2 - 1 - l) * a; h = 0.95 * (h + l - px); px = l; out[i] = h * k * k * 0.9 * Math.min(1, (n - i) / 600); }
      }) };
      default: throw new Error(`no instrument ${name}`);
    }
  }
}

// how each tune / arpeggio instrument is played: level, filter (Hz above which it is dulled), attack,
// release, and how long a note without a loop rings on
const PLAY = {
  saw: { vol: 0.2, cut: 4200, q: 0.4, att: 0.012, rel: 0.12, glide: true },
  square: { vol: 0.17, cut: 3400, q: 0.6, att: 0.01, rel: 0.1, glide: true },
  grit: { vol: 0.2, cut: 2400, q: 1, att: 0.004, rel: 0.05 },
  pluck: { wave: 'saw', vol: 0.17, cut: 3600, cutEnd: 380, q: 1.6, att: 0.003, rel: 0.09, short: 0.2 },
  guitar: { vol: 0.5, cut: 5200, att: 0.001, rel: 0.25, ring: 0.5 },
  oud: { vol: 0.55, cut: 4600, att: 0.001, rel: 0.2, ring: 0.35 },
  epiano: { vol: 0.24, att: 0.002, rel: 0.25, ring: 0.3 },
  bell: { vol: 0.2, att: 0.001, rel: 0.4, ring: 0.6 },
  marimba: { vol: 0.34, att: 0.001, rel: 0.2, ring: 0.4 },
};

// One song being played. It writes its notes a little ahead of the clock (schedule), and has a
// volume of its own, so one song can fade out under the next.
export class Deck {
  // out: where the sound goes; reverb: a shared echo room (optional). startAt: when step 0 of
  // `from` (a step of the song, in 16ths) sounds
  constructor(ctx, kit, song, out, { reverb = null, startAt = 0, from = 0, fadeIn = 0 } = {}) {
    this.ctx = ctx; this.kit = kit; this.song = song;
    this.form = song.menu ? MENU_FORM : RACE_FORM;
    this.next = startAt; this.key = 0; this.speed = 1; this.final = false;
    this.seek(from);
    const G = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    this.out = G(song.gain, out);
    this.fade = this.out;
    if (fadeIn) { this.out.gain.setValueAtTime(0.0001, ctx.currentTime); this.out.gain.linearRampToValueAtTime(song.gain, ctx.currentTime + fadeIn); }
    // the bass drum pushes the rest down for a moment: that's the pumping of dance music
    this.pump = G(1, this.out);
    this.delay = ctx.createDelay(1.5);
    this.delay.delayTime.value = Math.min(1.4, (60 / song.bpm) * 0.75);
    const fb = G(0.34, this.delay), damp = ctx.createBiquadFilter();
    damp.type = 'lowpass'; damp.frequency.value = 2600;
    this.delay.connect(damp); damp.connect(fb); damp.connect(this.pump);
    this.room = reverb ? G(1, reverb) : null;
    // channels: where the sound goes, and how much of it into the echo and the room
    const ch = (to, vol, echo, room) => { const g = G(vol, to); if (echo) g.connect(G(echo, this.delay)); if (room && this.room) g.connect(G(room, this.room)); return g; };
    this.ch = {
      drums: ch(this.out, 0.37, 0, 0.05), snare: ch(this.out, 0.46, 0, 0.22), bass: ch(this.pump, 0.21, 0, 0),
      pad: ch(this.pump, 0.62, 0, 0.5), lead: ch(this.out, 0.95, 0.24, 0.3), arp: ch(this.pump, 0.62, 0.3, 0.25), fx: ch(this.out, 0.34, 0, 0.3),
    };
  }

  // go to a step of the song (16ths from its start), or into the final lap's version
  seek(step) {
    let part = 0, bar = Math.floor(step / 16);
    const P = this.form.parts;
    while (bar >= P[part].bars) { bar -= P[part].bars; part = part + 1 < P.length ? part + 1 : this.form.loop; }
    this.part = part; this.bar = bar; this.i = ((step % 16) + 16) % 16;
  }

  // the final lap: at the next bar everything comes in, a tone higher and a little faster
  setFinal(on) { this.wantFinal = on; }

  // seconds per 16th
  spb() { return this.lead || 60 / (this.song.bpm * this.speed) / 4; }

  // the build-up of a race: stretch it so the first chorus lands at time `go` (a slow computer's
  // countdown can take longer than its three seconds)
  aim(go) {
    if (this.part !== 0 || this.final) return;
    const left = this.form.parts[0].bars * 16 - this.bar * 16 - this.i, normal = 15 / this.song.bpm;
    if (left > 0) this.lead = Math.max(normal * 0.8, Math.min(normal * 1.6, (go - this.next) / left));
  }

  // write the notes up to time `until`. After a hiccup (the browser was busy) the missed ones are
  // skipped, not crammed in, and the song goes on where it would have been.
  schedule(until, now = -1) {
    while (this.next < until) {
      if (this.i === 0 && !!this.wantFinal !== this.final) {
        this.final = !!this.wantFinal;
        this.form = this.final ? FINAL_FORM : this.song.menu ? MENU_FORM : RACE_FORM;
        this.key = this.final ? 2 : 0; this.speed = this.final ? 1.05 : 1;
        this.part = this.final ? 0 : this.form.loop; this.bar = 0;
      }
      const spb = this.spb();
      if (this.next > now - 0.01) this.step(this.next, spb);
      this.next += spb;
      if (++this.i === 16) {
        this.i = 0;
        if (++this.bar >= this.form.parts[this.part].bars) { this.bar = 0; this.part = this.part + 1 < this.form.parts.length ? this.part + 1 : this.form.loop; this.lead = 0; }
      }
    }
  }

  step(t0, spb) {
    const s = this.song, P = this.form.parts[this.part], i = this.i, bar = this.bar, on = (c) => P.on.includes(c);
    const t = t0 + (i % 2 ? (s.swing || 0) * spb : 0); // shuffled songs: every other 16th a little late
    const sec = s[P.p], d = sec.ch[bar % sec.ch.length], left = P.bars - bar;
    const at = (deg, up = 0) => s.root + this.key + up + degree(s.scale, deg);
    const lastBar = left === 1, fill = lastBar && (P.end || P.build);

    // drums
    const D = s.drums, hit = (row, k) => { const c = row && row[k]; return c === 'x' ? 1 : c === 'o' ? 0.45 : 0; };
    let v;
    if (on('k') && (v = hit(D.kick, i)) && !(fill && i >= 12)) this.kick(t, v);
    if (on('s') && (v = hit(D.snare, i)) && !(fill && i >= 8)) this.hit(`snare:${s.kit.snare}`, 'snare', t, v);
    if (on('h')) {
      if ((v = hit(D.hat, i))) this.hit('hat', 'drums', t, v * (i % 4 === 2 ? 0.5 : 0.36));
      if ((v = hit(D.open, i))) this.hit('open', 'drums', t, v * 0.34);
      if ((v = hit(D.perc, i))) this.hit(s.kit.perc || 'tom', 'drums', t, v * 0.55, i % 8 < 4 ? 1.12 : 0.9);
      if ((v = hit(D.dum, i))) this.hit('dum', 'drums', t, v * 0.7);
      if ((v = hit(D.tek, i))) this.hit('tek', 'drums', t, v * 0.55);
    }
    if (bar === 0 && i === 0 && on('k')) this.hit('crash', 'fx', t, 0.75);
    // the last bar before a new part: a roll that gets louder; before a drop, wind coming up as well
    if (fill && (P.build ? i >= 0 && (i % 2 === 0 || i >= 8) : i >= 8)) this.hit(`snare:${s.kit.snare}`, 'snare', t, 0.18 + (i / 16) * 0.62, 1 + i * 0.012);
    if (P.build && left <= 2 && i === 0 && (left === 2 || P.bars === 1)) this.riser(t, spb * 16 * left);

    // bass
    if (on('b')) {
      const c = s.bass[i];
      if (c !== '.' && c !== '-') {
        let len = 1; while (i + len < 16 && s.bass[i + len] === '-') len++;
        let n = at(d); while (n > 45) n -= 12; // the low octave: 34 to 45
        if (c === 'o') n += 12; else if (c === 'f') n += degree(s.scale, d + 4) - degree(s.scale, d);
        this.bass(n, t, spb * (len - 0.15));
      }
    }

    // chords: held, or (stab) hit in the festival rhythm
    if (on('p')) {
      const steps = [0, 2, 4].concat(s.sevenths ? [6] : []), full = P.p === 'B' && on('k');
      if (s.stab && full) { if ('x..x..x...x..x..'[i] === 'x') this.chord(steps.map((k) => at(d + k)), t, spb * 2.4, 1.5, true); } else if (i === 0) this.chord(steps.map((k) => at(d + k)), t, spb * 16, full ? 1.1 : 0.9, false);
    }

    // tune
    if (on('m')) {
      const bars = parseMelody(sec.mel);
      for (const n of bars[bar % bars.length]) {
        if (Math.floor(n.at) !== i) continue;
        const tt = t + (n.at - i) * spb, len = n.len * spb, note = at(n.d, sec.oct), soft = on('k') ? 1 : 0.8;
        this.note(sec.inst, 'lead', note, tt, len, soft * (i % 8 === 0 ? 1 : 0.88));
        if (sec.double) this.note(sec.double, 'lead', note, tt, len, 0.4);
        if (on('+')) this.note(sec.inst === 'saw' ? 'square' : 'saw', 'lead', note - 12, tt, len, 0.5); // thicker: an octave below
      }
    }

    // arpeggio
    if (on('a')) {
      const c = s.arp[i];
      if (c !== '.') { const k = Number(c); this.note(s.arpInst, 'arp', at(d + [0, 2, 4, 7][k], 12), t, spb, i % 4 === 0 ? 0.9 : 0.68, ((i % 4) - 1.5) * 0.35); }
    }
  }

  // --- playing one sound ------------------------------------------------------
  play(buf, to, t, { rate = 1, vol = 1, att = 0, hold = 0, rel = 0, loop = false, cut = 0, cutEnd = 0, q = 0.5, pan = 0, glide = false }) {
    const ctx = this.ctx, src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buf; src.loop = loop;
    if (glide) { src.playbackRate.setValueAtTime(rate * 0.985, t); src.playbackRate.linearRampToValueAtTime(rate, t + 0.045); } else src.playbackRate.value = rate;
    let last = src;
    if (cut) {
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = q; f.frequency.setValueAtTime(cut, t);
      if (cutEnd) f.frequency.exponentialRampToValueAtTime(cutEnd, t + Math.max(0.05, hold + rel));
      last.connect(f); last = f;
    }
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; last.connect(p); last = p; }
    last.connect(g); g.connect(to);
    if (rel) {
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + att);
      g.gain.setValueAtTime(vol, t + Math.max(att, hold)); g.gain.linearRampToValueAtTime(0, t + Math.max(att, hold) + rel);
      src.start(t, loop ? Math.random() * buf.duration : 0); src.stop(t + Math.max(att, hold) + rel + 0.02);
    } else { g.gain.value = vol; src.start(t); }
  }

  // the version of an instrument nearest to the note
  pick(name, note) { let b = null; for (const w of this.kit.get(name)) if (!b || Math.abs(w.note - note) < Math.abs(b.note - note)) b = w; return b; }

  note(name, ch, note, t, len, vel = 1, pan = 0) {
    const p = PLAY[name], w = this.pick(p.wave || name, note), hold = p.short ? Math.min(len, p.short) : len * 0.92 + (p.ring || 0);
    this.play(w.buf, this.ch[ch], t, { rate: midiHz(note) / w.hz, vol: p.vol * vel, att: p.att, hold, rel: p.rel, loop: !!w.loop, cut: p.cut, cutEnd: p.cutEnd, q: p.q, pan, glide: p.glide && ch === 'lead' });
  }

  bass(note, t, len) {
    const name = this.song.bassInst || 'bass', w = this.pick(name, note);
    this.play(w.buf, this.ch.bass, t, { rate: midiHz(note) / w.hz, vol: name === 'grit' ? 0.55 : 0.8, att: 0.004, hold: len, rel: 0.04, loop: true, cut: name === 'reese' ? 900 : name === 'grit' ? 1500 : 1100, cutEnd: name === 'bass' ? 220 : 420, q: 1.4 });
  }

  chord(notes, t, len, vel, stab) {
    // every chord is folded into the same octave, so one flows into the next without jumping
    const seen = new Set();
    for (let n of notes) {
      while (n >= 66) n -= 12; while (n < 54) n += 12;
      if (seen.has(n)) continue;
      seen.add(n);
      const w = this.pick('saw', n);
      this.play(w.buf, this.ch.pad, t, { rate: midiHz(n) / w.hz, vol: (stab ? 0.21 : 0.13) * vel, att: stab ? 0.005 : 0.12, hold: len * (stab ? 1 : 0.96), rel: stab ? 0.1 : 0.35, loop: true, cut: stab ? 3800 : vel > 1 ? 2300 : 1500, cutEnd: stab ? 1200 : 0 });
    }
  }

  kick(t, v) {
    this.play(this.kit.get(`kick:${this.song.kit.kick}`).buf, this.ch.drums, t, { vol: v });
    const g = this.pump.gain, deep = this.song.menu ? 0.6 : 0.36;
    g.setValueAtTime(deep, t); g.linearRampToValueAtTime(1, t + Math.min(0.24, this.spb() * 3.2));
  }

  hit(name, ch, t, v, rate = 1) { this.play(this.kit.get(name).buf, this.ch[ch], t, { vol: v, rate }); }

  riser(t, len) { const b = this.kit.get('riser').buf; this.play(b, this.ch.fx, t, { vol: 0.6, rate: b.duration / len }); }

  // make every instrument of the song now, so none has to be worked out in the middle of a race
  static prepare(kit, song) { for (const n of Deck.instruments(song)) kit.get(n); }

  static instruments(song) {
    const names = new Set(['saw', 'hat', 'crash', 'riser', song.bassInst || 'bass', `kick:${song.kit.kick}`, `snare:${song.kit.snare}`]);
    for (const p of [song.A.inst, song.B.inst, song.B.double, song.arpInst, 'square']) if (p) names.add(PLAY[p].wave || p);
    for (const k of ['open', 'dum', 'tek']) if (song.drums[k]) names.add(k);
    if (song.drums.perc) names.add(song.kit.perc || 'tom');
    return names;
  }

  // fade out over `sec` and let go of everything
  stop(sec) {
    const g = this.fade.gain, t = this.ctx.currentTime;
    this.stopped = true;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + sec);
    setTimeout(() => { this.out.disconnect(); if (this.room) this.room.disconnect(); }, sec * 1000 + 200);
  }
}

// how many 16ths a race song builds up before its first chorus
export const LEAD_IN = RACE_FORM.parts[0].bars * 16;
export const songSteps = (song) => (song.menu ? MENU_FORM : RACE_FORM).parts.reduce((n, p) => n + p.bars, 0) * 16;
