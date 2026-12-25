// Car specs, paint colours, quality presets.
import { abilityOf } from './abilities.js';

// Car balance: every car gets points (1-10 per trait) for SPEED, ACCEL, HANDLING and STRENGTH (weight in
// collisions), spread wide so that each drives like itself. The physics numbers are derived from the
// points. A point is not worth the same everywhere: CAR_WORTH says how much shorter a lap one makes
// (%, measured in races on all the tracks), and every car's points add up to about CAR_BUDGET of that.
export const CAR_WORTH = { speed: 1.9, accel: 0.57, handling: 1.14, strength: 0.34 };
export const CAR_BUDGET = 23.5;
export function carPhysics({ speed, accel, handling, strength }) {
  return {
    topSpeed: 68.5 + speed * 2.5, // m/s
    accel: 10 + accel * 1.9,
    grip: 4.8 + handling * 0.6,
    turn: 1.68 + handling * 0.14,
    mass: 0.55 + strength * 0.12,
  };
}

// ability: see abilities.js. rival: how hard an AI drives this car (it gets more out of top speed than a
// player does, and never drifts), so that no kind of car always leads the field.
const CAR_DEFS = [
  { id: 'viper', rival: 1.015, name: 'VIPER', desc: 'Folded-steel wedge. Explosive launch.', style: 'wedge', ability: 'kick', points: { speed: 5, accel: 10, handling: 6, strength: 1 } },
  { id: 'bolt', rival: 0.99, name: 'BOLT', desc: 'Sixties grand tourer. Stable at speed.', style: 'gt', ability: 'slip', points: { speed: 7, accel: 3, handling: 5, strength: 6 } },
  { id: 'raptor', rival: 1.035, name: 'RAPTOR', desc: 'Pocket-sized hot hatch. Razor handling.', style: 'hatch', ability: 'daredevil', points: { speed: 4, accel: 6, handling: 9, strength: 2 } },
  { id: 'titan', rival: 1.02, name: 'TITAN', desc: 'Blown muscle brute. Wins every shoving match.', style: 'muscle', ability: 'ram', points: { speed: 6, accel: 4, handling: 4, strength: 10 } },
  { id: 'phantom', rival: 0.92, name: 'PHANTOM', desc: 'Le Mans prototype. Blistering top end.', style: 'hyper', ability: 'flow', points: { speed: 8, accel: 6, handling: 5, strength: 4 } },
  { id: 'rogue', rival: 1.025, name: 'ROGUE', desc: 'Desert race truck. Loves to slide.', style: 'rally', ability: 'terrain', points: { speed: 5, accel: 6, handling: 6, strength: 5 } },
  { id: 'jetstream', rival: 0.95, name: 'JETSTREAM', desc: 'Grounded fighter jet. Owns the long straights.', style: 'jet', ability: 'wash', points: { speed: 9, accel: 2, handling: 5, strength: 4 } },
  { id: 'pulsar', rival: 0.99, name: 'PULSAR', desc: 'Twin-hull starfighter. Happiest off the ground.', style: 'star', ability: 'glide', points: { speed: 6, accel: 5, handling: 7, strength: 2 } },
];

export const CARS = CAR_DEFS.map((d) => {
  const p = d.points;
  return {
    ...d, ...carPhysics(p),
    ability: abilityOf(d.ability), // what only this car can do (abilities.js)
    total: Object.entries(CAR_WORTH).reduce((sum, [k, w]) => sum + p[k] * w, 0),
    stats: { speed: p.speed / 10, accel: p.accel / 10, handling: p.handling / 10, strength: p.strength / 10 },
  };
});

export const PAINTS = [
  { name: 'Inferno', hex: 0xd4101e },
  { name: 'Blaze', hex: 0xff6a00 },
  { name: 'Solar', hex: 0xffc400 },
  { name: 'Venom', hex: 0x2ee86a },
  { name: 'Cyan', hex: 0x00b8ff },
  { name: 'Ultra', hex: 0x6a2cff },
  { name: 'Pearl', hex: 0xeef0f2 },
  { name: 'Carbon', hex: 0x16181c },
  // earned paints: lifetime takedowns or stars
  { name: 'Sunburst', hex: 0xffb000, unlock: { takedowns: 10 } },
  { name: 'Toxic', hex: 0x9dff00, unlock: { takedowns: 25 } },
  { name: 'Sakura', hex: 0xff8fc4, unlock: { takedowns: 40 } },
  { name: 'Midnight', hex: 0x1b2d7a, unlock: { takedowns: 60 } },
  { name: 'Copper', hex: 0xb5652b, unlock: { takedowns: 80 }, finish: 'metal' },
  { name: 'Glacier', hex: 0x8fe3ff, unlock: { takedowns: 100 } },
  { name: 'Chrome', hex: 0xd9dee6, unlock: { stars: 15 }, finish: 'chrome' },
  { name: 'Gold', hex: 0xd4a32a, unlock: { stars: 30 }, finish: 'chrome' },
];
export const BASE_PAINTS = PAINTS.filter((p) => !p.unlock).length; // AI rivals only use these

export const AI_NAMES = ['VORTEX', 'KAZE', 'NOVA', 'RAZOR', 'HAVOC', 'STRYKER', 'ONYX', 'BLITZ', 'VIXEN', 'DIESEL', 'COMET', 'RIPTIDE'];
// some rivals drive a set way (about one AI in six of each, whatever the field size; session.js):
//   bully - rams you whenever it gets the chance; sneak - takes every shortcut;
//   clean - never makes contact if it can steer clear (the rest are all-rounders)
export const AI_STYLES = ['bully', 'sneak', 'clean'];

// cars per race (players + AI), chosen in Settings (online: by the host in the lobby)
export const CAR_COUNT = { min: 2, max: 12, def: 8 };
export const clampCars = (n) => Math.max(CAR_COUNT.min, Math.min(CAR_COUNT.max, Math.round(Number(n) || CAR_COUNT.def)));

// Device: phones and tablets get touch controls, phone graphics presets and no split screen.
const UA = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
export const IS_APP = /SlamlineAndroid/.test(UA); // the Android app (android/)
export const IS_MOBILE = IS_APP || /Android|iPhone|iPad|iPod|Mobile/i.test(UA)
  || (/Macintosh/.test(UA) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1); // iPadOS

// pixelRatio: the canvas resolution cap; the scene renders at between minScale and maxScale x
// that (dynamic resolution, renderer.js). ULTRA is the extra-work level: MSAA instead of FXAA,
// supersampling when the GPU has room, sharper and further-reaching shadows, sun shafts.
const DESKTOP_QUALITY = {
  low: { label: 'LOW', pixelRatio: 0.75, minScale: 0.8, shadow: 1024, bloom: true, blurSamples: 6, density: 0.45, shadows: true },
  medium: { label: 'MEDIUM', pixelRatio: 1.0, minScale: 0.75, shadow: 2048, bloom: true, blurSamples: 8, density: 0.75, shadows: true },
  high: { label: 'HIGH', pixelRatio: 1.5, minScale: 0.7, shadow: 2048, bloom: true, blurSamples: 12, density: 1.0, shadows: true },
  ultra: { label: 'ULTRA', pixelRatio: 2, minScale: 0.75, maxScale: 1.5, msaa: 4, sharpen: 0.08, shadow: 4096, shadowRadius: 1.6, shadowExtent: 105, bloom: true, blurSamples: 16, density: 1.0, shadows: true, shafts: true },
};
// phones run out of fill rate first: render resolution and post-fx samples come down before scenery
const MOBILE_QUALITY = {
  low: { label: 'LOW', pixelRatio: 0.9, minScale: 0.8, shadow: 1024, bloom: false, blurSamples: 4, density: 0.4, shadows: false },
  medium: { label: 'MEDIUM', pixelRatio: 1.25, minScale: 0.75, shadow: 1024, bloom: true, blurSamples: 6, density: 0.6, shadows: true },
  high: { label: 'HIGH', pixelRatio: 1.75, minScale: 0.7, shadow: 2048, bloom: true, blurSamples: 8, density: 0.85, shadows: true },
  // a phone's ULTRA: the extras phone GPUs do cheaply (MSAA resolves on-chip, the shafts run at
  // quarter resolution) but no supersampling, and a 3072 shadow map rather than 4096 for memory
  ultra: { label: 'ULTRA', pixelRatio: 2, minScale: 0.7, msaa: 4, sharpen: 0.08, shadow: 3072, shadowRadius: 1.4, shadowExtent: 90, bloom: true, blurSamples: 12, density: 1.0, shadows: true, shafts: true },
};
export const QUALITY = IS_MOBILE ? MOBILE_QUALITY : DESKTOP_QUALITY;
export const QUALITY_ORDER = ['low', 'medium', 'high', 'ultra'];
export const QUALITY_CHOICES = ['auto', ...QUALITY_ORDER]; // the GRAPHICS setting

// GRAPHICS AUTO: the starting level for this device, from the GPU name. The game then steps it
// down when the frame rate stays low and back up after a smooth race, never past HIGH (ULTRA is
// only ever picked by hand).
export function autoQuality(gpu = '', mobile = IS_MOBILE) {
  if (!mobile) return 'high';
  const g = gpu.toLowerCase();
  const num = (re) => { const m = g.match(re); return m ? Number(m[1]) : 0; };
  if (num(/adreno[^0-9]*(\d{3})/) >= 730 || num(/mali-g(\d{3})/) >= 715 || /immortalis|xclipse|apple/.test(g)) return 'medium';
  return 'low';
}

export const STEERING = ['slider', 'buttons', 'tilt']; // touch steering modes
export const STEERING_LABEL = { slider: 'THUMB SLIDER', buttons: '◀ ▶ BUTTONS', tilt: 'TILT' };

export const LAPS = 3;
export const AI_COUNT = 7;
export const BOOST_SPEED = 1.32;
export const BOOST_ACCEL = 1.7;

const SETTINGS_KEY = 'slamline.settings';

// Saves from before the rename used 'apexrush.' keys: carry the settings over once, drop the rest.
function migrateStorage() {
  try {
    const old = localStorage.getItem('apexrush.settings');
    if (old !== null && localStorage.getItem(SETTINGS_KEY) === null) localStorage.setItem(SETTINGS_KEY, old);
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && k.startsWith('apexrush.')) localStorage.removeItem(k);
    }
  } catch { /* storage unavailable */ }
}

export function loadSettings() {
  const def = { quality: 'auto', autoQ: null, steering: 'buttons', vibration: true, motionBlur: true, mirror: true, shareStats: true, master: 0.8, music: 0.55, assist: true, assist2: true, cars: 8, bestLaps: {}, progress: { stars: {}, signatures: {}, totalTakedowns: 0 } };
  migrateStorage();
  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    const p = s.progress || {};
    // ◀ ▶ BUTTONS is the default since v2.17: a steering mode is kept only if the player picked it
    if (!s.steeringPicked) delete s.steering;
    return { ...def, ...s, bestLaps: { ...(s.bestLaps || {}) }, progress: { ...p, stars: { ...(p.stars || {}) }, signatures: { ...(p.signatures || {}) }, totalTakedowns: p.totalTakedowns || 0 } };
  } catch {
    return def;
  }
}

export function saveSettings(s) {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch { /* storage unavailable */ }
}
