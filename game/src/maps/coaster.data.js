// COASTER PARK's plain data: the road round the park, its set pieces, signature spots, objectives, song.
import { filleted, startAt, LAYOUT_SCALE, LOOP_JOG } from './shape.js';
import { MAJ } from '../scales.js';

// the road loops the loop on the north straight, next to the coaster's own loop (it needs a jog: shape.js)
const JOG = { x: -170, z: -330 }; // first corner of the jog (the road runs east here)
const jogTo = { x: JOG.x + LOOP_JOG.along / LAYOUT_SCALE, z: JOG.z + LOOP_JOG.offset / LAYOUT_SCALE };

// GOLD GULCH, the park's south-west, lies on a hill (design size); the rest of the park is flat
export const HILL = { z: 235, x0: -400, x1: 158, h: 9 };
const ease = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
// how much of the hill there is at (x, z), 0-1
export const hillAt = (x, z) => ease((z - HILL.z) / 125) * ease((HILL.x1 - x) / 140) * ease((x - HILL.x0) / 130);
const parkY = (x, z) => 0.3 + HILL.h * hillAt(x, z);

export default {
  layout: {
    width: 20,
    points: startAt(filleted(
      [[-450, 350], [-450, -180], [-330, -330], [JOG.x, JOG.z], [jogTo.x, jogTo.z], [160, -310], [245, -160], [385, -160], [505, -320], [580, -50],
        [410, 50], [565, 210], [450, 385], [20, 385], [-95, 245], [-245, 410], [-340, 280]],
      [42, 80, 80, 3, 3, 70, 65, 65, 72, 80, 70, 80, 85, 80, 75, 65, 50],
      parkY,
      12,
    ), -450, 150),
    features: [
      { type: 'loop', from: [JOG.x, JOG.z], to: [jogTo.x, jogTo.z] },
      { type: 'tunnel', from: [165, -285], to: [250, -180], style: 'spook' },
      { type: 'jump', at: [250, 385], gap: 54, ramp: 26, h: 3.6, launch: 11, minSpeed: 60, cheer: true, sign: 'RINGS OF FIRE' },
      { type: 'corkscrew', from: [12, 371], to: [-46, 315], radius: 11 },
    ],
  },  signatures: {
    landmark: { name: 'LAST LAUGH', line: 'The clown saw it coming. He is still laughing.' },
    shortcut: { name: 'QUEUE JUMPER', line: 'No fast pass. No brakes either.' },
    hairpin: { name: 'KEEP ARMS INSIDE', line: 'Please remain seated until you hit something.' },
    line: { name: 'RIDE CLOSED', line: 'Out of order until further notice.' },
  },
  objectives: [
    { id: 'thunder', name: 'UNDER THE THUNDER', desc: 'Drive under a coaster train 8 times in one race', deed: 'map:train', need: 8 },
    { id: 'twins', name: 'LOOP TWINS', desc: 'Loop the loop next to a looping train twice in one race', deed: 'map:twins', need: 2 },
    { id: 'station', name: 'MIND THE GAP', desc: 'Race through the coaster station on the last lap', deed: 'map:station', need: 1 },
  ],
  // a fairground organ at full gallop: oom-pah in the bass, a tune that runs up and falls over itself
  song: {
    bpm: 152, root: 48, scale: MAJ, gain: 1,
    A: { ch: [0, 0, 4, 4, 1, 4, 0, 0], inst: 'square', oct: 12, mel: '4 3 4 5 4 - 2 - | 4 3 4 5 7 - 4 - | 6 5 6 7 6 - 4 - | 8 7 6 5 4 - - . | 5 4 5 6 5 - 3 - | 8 - 6 - 4 5 6 - | 7 6 7 8 9 - 7 - | 4 - 2 - 0 - . .' },
    B: { ch: [3, 4, 0, 5, 1, 4, 0, 0], inst: 'epiano', double: 'square', oct: 12, mel: '7 - 5 - 3 4 5 7 | 8 - 6 - 4 5 6 8 | 9 8 9 7 4 - 7 - | 9 - 7 - 5 - . . | 8 7 8 5 3 - 5 - | 8 9 8 6 4 - 6 - | 7 - 9 - 7 - 4 - | 7 - . 7 7 - . .' },
    bass: 'r...f...r...f...', arp: '..0.1.2...0.1.2.', arpInst: 'epiano',
    drums: { kick: 'x.......x.......', snare: '....x.o.....x.oo', hat: '..x...x...x...x.', perc: '............o.oo' }, kit: { kick: 'punch', snare: 'crisp', perc: 'tom' },
  },
};
