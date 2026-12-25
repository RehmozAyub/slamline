// FILM STUDIO: the lap in numbers (pure data, no three.js). The lot in world metres: x east, z south.
import { filleted, startAt, LAYOUT_SCALE } from './shape.js';
import { MAJ } from '../scales.js';

const K = 1 / LAYOUT_SCALE;
const at = (x, z) => [x * K, z * K];

// The road is flat all over the lot and rises to a hill in the jungle.
export const HILL = { x: -300, z: -330, rx: 330, rz: 200, h: 13 };
export const lotY = (x, z) => { // (world metres)
  const d = Math.hypot((x - HILL.x) / HILL.rx, (z - HILL.z) / HILL.rz), t = Math.max(0, 1 - d);
  return HILL.h * t * t * (3 - 2 * t);
};

const CORNERS = [ // [x, z, radius]
  [-440, 330, 105], [470, 330, 90], [470, -120, 80], [690, -170, 90], [690, -400, 95],
  [-80, -400, 85], [-190, -215, 75], [-410, -250, 80], [-470, -410, 80], [-770, -380, 100], [-750, 20, 110], [-440, 20, 85],
];

export default {
  layout: {
    width: 20,
    points: startAt(filleted(CORNERS.map(([x, z]) => at(x, z)), CORNERS.map((c) => c[2] * K), (x, z) => lotY(x / K, z / K), 12), ...at(-180, 330)),
    features: [
      { type: 'tunnel', from: at(70, 330), to: at(275, 330), style: 'moonstage' },
      { type: 'corkscrew', from: at(118, 330), to: at(228, 330), radius: 11 },
      { type: 'crossing', at: at(470, -10) },
      { type: 'jump', at: at(240, -400), gap: 52, ramp: 26, h: 3.6, launch: 11, minSpeed: 60, sign: 'STUNT JUMP' },
      { type: 'bank', from: at(-680, -389), to: at(-765, -260), side: 1, angle: 1.35, look: { wall: 0x2f8fa0, back: 0x3a4a50, glow: 0x7ff0ff, glowIntensity: 2.4 } },
    ],
  },
  signatures: {
    landmark: { name: 'MONSTER SMASH', line: 'He was only meant to step on the houses.' },
    shortcut: { name: 'CUTTING ROOM', line: 'Left on the cutting room floor.' },
    hairpin: { name: 'PLOT TWIST', line: 'Nobody saw that turn coming.' },
    line: { name: "THAT'S A WRAP", line: 'Roll credits.' },
  },
  objectives: [
    { id: 'snack', name: 'SNACK TIME', desc: 'Drive under the snapping T-rex three times in one race', deed: 'map:jaws', need: 3 },
    { id: 'wall', name: 'THROUGH THE SCENERY', desc: 'Take the way through the fallen wall on the final lap', deed: 'map:wall', need: 1 },
    { id: 'onetake', name: 'ONE TAKE', desc: 'Finish without a single wreck', deed: 'clean', need: 1 },
  ],
  // a galloping western that turns into the big heroic theme
  song: {
    bpm: 132, root: 55, scale: MAJ, gain: 1,
    A: { ch: [5, 5, 3, 4], inst: 'guitar', oct: 0, mel: '5 . 5 5 9 . 7 5 | 4 . 5 - . . . . | 3 . 3 3 7 . 5 3 | 4 . 6 - . 8 6 4' },
    B: { ch: [0, 4, 5, 3, 0, 4, 3, 0], inst: 'saw', oct: 0, mel: '4 - 7 - - - 8 9 | 8 - - - 4 - 6 8 | 9 - 12 - - - 11 9 | 10 - - - - - 9 8 | 7 - 11 - - - 10 9 | 11 - - 8 6 - 8 - | 10 - 9 - 8 - 5 - | 7 - - - - - . .' },
    bass: 'r.rrr.rrr.rrf.rr', arp: '0.120.120.120.13', arpInst: 'guitar',
    drums: { kick: 'x...x...x...x...', snare: '..xx..xx..xxx.xx', hat: 'x.ooxxoox.oox.oo', perc: '......x.......xo' }, kit: { kick: 'punch', snare: 'crisp', perc: 'tom' },
  },
};
