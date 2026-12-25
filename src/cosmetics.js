// What a car can wear besides its paint: boost flames, wheels and takedown horns. The first of each kind
// is everybody's, the rest are earned: unlock: { takedowns }, { stars } or { ach: an achievement's id }
// (achievements.js; progress.js keeps the books). None of it changes how a car drives.
import { PAINTS } from './config.js';

// colors: what the flame's sparks are made of (above 1 they glow); roll: one colour after the other instead of a mix.
export const FLAMES = [
  { id: 'afterburner', name: 'Afterburner', colors: [[1.2, 2.5, 9], [6, 2.2, 0.4]] },
  { id: 'toxic', name: 'Toxic', colors: [[0.7, 7, 0.5], [3.4, 6, 0.2]], unlock: { stars: 5 } },
  { id: 'crimson', name: 'Crimson', colors: [[8, 0.35, 0.5], [6, 0.9, 0.2]], unlock: { takedowns: 50 } },
  { id: 'frostbite', name: 'Frostbite', colors: [[0.8, 5, 7], [4, 5.5, 6.5]], unlock: { stars: 12 } },
  { id: 'plasma', name: 'Plasma', colors: [[5, 0.5, 8], [8, 0.8, 4.5]], unlock: { stars: 22 } },
  { id: 'spite', name: 'Spite', colors: [[7, 5, 0.3], [0.5, 0.4, 7]], unlock: { ach: 'payback' } },
  { id: 'ghost', name: 'Ghost', colors: [[4.5, 4.7, 5.4], [2.2, 2.6, 3.6]], unlock: { ach: 'gymnast' } },
  { id: 'prism', name: 'Prism', colors: [[8, 0.5, 0.5], [7, 4, 0.3], [0.8, 7, 0.6], [0.4, 5, 7], [1.2, 1.4, 9], [7, 0.6, 7]], roll: true, unlock: { stars: 70 } },
];

// rim: its metal (carModel.js, rimMats); look: its shape (carModel.js, wheelParts); stock = the wheels the car was drawn with
export const WHEELS = [
  { id: 'stock', name: 'Stock' },
  { id: 'cyclone', name: 'Cyclone', rim: 'chrome', look: { spokes: 9, w: 0.11, swirl: 0.55 }, unlock: { stars: 3 } },
  { id: 'lattice', name: 'Lattice', rim: 'gold', look: { spokes: 12, w: 0.05, swirl: 0.42, cross: true, bolts: true }, unlock: { takedowns: 30 } },
  { id: 'trident', name: 'Trident', rim: 'white', look: { spokes: 3, w: 0.3, lip: 'red' }, unlock: { stars: 18 } },
  { id: 'buzzsaw', name: 'Buzzsaw', rim: 'chrome', look: { spokes: 0, disc: true, teeth: 16 }, unlock: { ach: 'grinder' } },
  { id: 'neon', name: 'Neon', rim: 'black', look: { spokes: 6, w: 0.07, lip: 'neon', ring: 'neon' }, unlock: { stars: 40 } },
  { id: 'nugget', name: 'Nugget', rim: 'gold', look: { spokes: 5, w: 0.26, disc: true, bolts: true, lip: 'chrome' }, unlock: { stars: 90 } },
];

// Played by itself when you take someone down (audio.js, horn). notes: [start (s), length (s), pitches (Hz), slide to (x)];
// wave / cut: the reed and how bright it is; wah: opens and closes; shake: vibrato
export const HORNS = [
  { id: 'honk', name: 'Honk', wave: 'sawtooth', cut: 2400, notes: [[0, 0.11, [415, 523]], [0.17, 0.3, [415, 523]]] },
  { id: 'rig', name: 'Big Rig', wave: 'sawtooth', cut: 1300, vol: 1.2, notes: [[0, 0.95, [155, 185, 233, 277], 0.97]], unlock: { takedowns: 20 } },
  { id: 'clown', name: 'Clown', wave: 'square', cut: 1500, notes: [[0, 0.13, [300], 1.5], [0.15, 0.16, [440], 0.62], [0.42, 0.13, [300], 1.5], [0.57, 0.2, [440], 0.6]], unlock: { stars: 8 } },
  { id: 'womp', name: 'Womp Womp', wave: 'sawtooth', cut: 900, wah: true, notes: [[0, 0.27, [294]], [0.32, 0.27, [277]], [0.64, 0.27, [262]], [0.96, 0.85, [247], 0.9, true]], unlock: { ach: 'dummy' } },
  { id: 'stadium', name: 'Stadium', wave: 'sawtooth', cut: 3200, vol: 0.85, notes: [[0, 0.09, [466, 470, 233], 1.03], [0.13, 0.09, [466, 470, 233], 1.03], [0.26, 0.75, [466, 470, 233], 0.94]], unlock: { takedowns: 150 } },
  { id: 'train', name: 'Last Train', wave: 'triangle', cut: 2600, vol: 1.3, notes: [[0, 0.28, [311, 370, 415, 494, 622]], [0.36, 1.0, [311, 370, 415, 494, 622], 0.93]], unlock: { ach: 'train' } },
  { id: 'fanfare', name: 'Fanfare', wave: 'sawtooth', cut: 2000, notes: [[0, 0.1, [294, 440]], [0.13, 0.1, [370, 440]], [0.26, 0.1, [440, 554]], [0.4, 0.2, [370, 587]], [0.64, 0.6, [440, 587, 740], 1, true]], unlock: { stars: 55 } },
  { id: 'silent', name: 'Silent', notes: [] },
];

export const paintId = (p) => p.name.toLowerCase();
export const byId = (list, id) => list.find((x) => x.id === id) || list[0];

// everything there is to earn, as { kind, id, name, unlock, item }
const kindOf = (kind, list, id = (x) => x.id) => list.filter((x) => x.unlock).map((x) => ({ kind, id: id(x), name: x.name.toUpperCase(), unlock: x.unlock, item: x }));
export const REWARDS = [...kindOf('paint', PAINTS, paintId), ...kindOf('flame', FLAMES), ...kindOf('wheels', WHEELS), ...kindOf('horn', HORNS)];
export const REWARD_KINDS = { paint: 'PAINT', flame: 'FLAME', wheels: 'WHEELS', horn: 'HORN' };
