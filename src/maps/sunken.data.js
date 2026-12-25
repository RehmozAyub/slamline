// SUNKEN CITY (design-size coordinates): out of the grand dome (west), through a glass tube over the
// kelp (north), over the abyss into the station dome, round the kraken, down through the drowned old
// town and the cathedral (east), back across the abyss in a second tube (south) and home round the
// hull of a wrecked liner. That second tube bursts: its road falls on the final lap.
import { filleted, startAt, LAYOUT_SCALE } from './shape.js';
import { MIN } from '../scales.js';

// the road's height at metre s of the lap (world), smooth from one to the next
const HEIGHTS = [[0, 4], [340, 4], [600, 7], [780, 10], [880, 14], [1020, 19], [1130, 18], [1700, 18], [1940, 7], [2160, 3], [2530, 3], [2710, 5], [2850, 5], [3050, 11], [3170, 14], [3545, 14], [3800, 5], [3920, 4], [4311, 4]];
function raised(points) {
  let s = 0;
  return points.map(([x, , z], i) => {
    if (i) s += Math.hypot(x - points[i - 1][0], z - points[i - 1][2]) * LAYOUT_SCALE;
    let k = 0;
    while (k < HEIGHTS.length - 2 && s > HEIGHTS[k + 1][0]) k++;
    const [a, ya] = HEIGHTS[k], [b, yb] = HEIGHTS[k + 1], t = Math.max(0, Math.min(1, (s - a) / (b - a)));
    return [x, ya + (yb - ya) * t * t * (3 - 2 * t), z];
  });
}

export default {
  layout: {
    width: 20,
    points: raised(startAt(filleted(
      [[-540, 310], [-560, -210], [-480, -450], [-220, -270], [200, -270], [385, -400], [560, -290], [540, -70], [400, 40], [540, 180], [450, 350], [230, 280], [-200, 280], [-360, 390]],
      [75, 90, 72, 100, 95, 75, 85, 80, 72, 85, 90, 100, 100, 75],
      () => 0,
      14,
    ), -540, 120)),
    // the tube over the kelp, the floaty jump over the abyss, the kraken's corkscrew, the tube that
    // bursts (its road falls into the abyss on the final lap), the wall-ride along the liner's hull
    features: [
      { type: 'tunnel', from: [-335, -348], to: [-105, -270], style: 'seaglass' },
      { type: 'bridge', from: [-335, -348], to: [-105, -270] },
      { type: 'jump', at: [-60, -270], gap: 70, ramp: 26, h: 3.4, launch: 9, minSpeed: 56, lowG: 0.4, bridge: 26, sign: 'THE ABYSS' },
      { type: 'corkscrew', from: [220, -284], to: [302, -342], radius: 11 },
      { type: 'tunnel', from: [180, 280], to: [-120, 280], style: 'seaglass' },
      { type: 'bridge', from: [180, 280], to: [-120, 280] },
      { type: 'jump', at: [60, 280], gap: 52, ramp: 26, h: 3.4, launch: 11, minSpeed: 60, fromLap: 'final', bridge: 40, sign: 'THE ABYSS' },
      { type: 'bank', from: [-420, 374], to: [-538, 270], side: -1, angle: 1.35, look: { wall: 0x8a3a2c, back: 0x5a2a22, glow: 0x5affe0, glowIntensity: 2.6, strips: false } },
    ],
  },
  signatures: {
    landmark: { name: 'BURIAL AT SEA', line: 'A lovely service. Very short.' },
    shortcut: { name: 'DEPTH CHARGE', line: 'Took the deep end. Stayed there.' },
    hairpin: { name: 'MAN OVERBOARD', line: 'Went over the side without a word.' },
    line: { name: 'WASHED OUT', line: 'So close to dry land.' },
  },
  objectives: [
    { id: 'whale', name: 'WHALE WATCHER', desc: 'Drive under the whale twice in one race.', deed: 'map:whale', need: 2 },
    { id: 'breakout', name: 'ABANDON SHIP', desc: 'Take the way out that opens on the final lap.', deed: 'map:breakout', need: 1 },
    { id: 'chapel', name: 'LAST RITES', desc: 'Take a rival down in the sunken cathedral.', deed: 'sig:landmark', need: 1 },
  ],
  // a slow, deep breakbeat: bells dripping over a rolling bass, a wide tune for the chorus
  song: {
    bpm: 98, root: 47, scale: MIN, gain: 1, swing: 0.14,
    A: { ch: [0, 5, 3, 4], inst: 'bell', oct: 12, mel: '7 . 4 . 2 . 4 . | 9 - 8 - 7 - - . | 10 . 7 . 5 . 7 . | 8 - 6 - 4 - - .' },
    B: { ch: [0, 5, 2, 6, 0, 5, 3, 4], inst: 'saw', double: 'bell', oct: 0, mel: '11 - - - 9 - 7 - | 9 - - - 12 - - - | 11 - 9 - 8 - 6 - | 8 - - - - - 6 8 | 9 - - - 11 - 14 - | 12 - - - 9 - 7 - | 10 - - 12 - - 10 - | 11 - - 8 - - . .' },
    bass: 'r--r..r-..r-o-f-', bassInst: 'reese', arp: '0.2.3.2.1.2.3.2.', arpInst: 'marimba',
    drums: { kick: 'x..x......x..x..', snare: '....x..o.o..x...', hat: 'x.xox.xox.xox.xo', perc: '......o......o..' }, kit: { kick: 'deep', snare: 'crisp', perc: 'tom' },
  },
};
