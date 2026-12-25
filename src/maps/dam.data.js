// DAM BREAK, pure data: the track, how high the water stands along the valley on each lap (the map
// and the flood zones read the same numbers), the spots' names, the objectives and the song.
//
// The valley runs east from the dam, the river down the middle. The road is a horseshoe in a
// horseshoe: in along the valley floor past the town (north bank), across the river at the foot of
// the dam, back along the south bank, round and up the southern slope to the top of the dam, over
// its crest and down the northern slope home. World metres here; the layout is divided by its scale.
import { filleted, startAt, LAYOUT_SCALE } from './shape.js';
import { DOR } from '../scales.js';

const S = LAYOUT_SCALE;
export const DAM = {
  crestY: 92, // the road over the crest
  midX: -690, R: 420, // the crest is an arc of this radius, its middle at (midX, 0)
  half: 13.5, // half the crest's thickness
  toeX: -622, // where the face meets the valley floor (middle)
  footX: -580, // the road across the river at its foot
  gap: 52, // the breach at the top; the river bridge below is as long
};

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// a value along the valley: [[x, y], ...] joined smoothly
export const curve = (pts) => (x) => {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) return pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * smooth(pts[i - 1][0], pts[i][0], x);
  return pts[pts.length - 1][1];
};
// the river's middle line: z at x
export const riverZ = curve([[-600, 0], [-420, 6], [-230, -14], [-60, 34], [120, 10], [420, -30], [900, 60], [1500, 0]]);

// How high the water stands along the valley: on lap 1 a stream in a deep bed, on lap 2 brim-full
// and over the lowest stretch of road (south bank), after the flood in the lower town and over the
// road along it (north bank). Everything else of the road stays above it.
export const LEVEL = [
  curve([[-620, -3.6], [400, -5], [1500, -6]]),
  curve([[-620, 4.6], [-300, 4.3], [-100, 3.9], [60, 3.66], [180, 3.6], [600, 2.4], [1500, 0.5]]),
  curve([[-620, 5.4], [-560, 5], [-430, 5.6], [-330, 5.85], [-200, 5.35], [-60, 4.7], [60, 4.05], [180, 3.95], [600, 3.9], [1500, 2.4]]),
];

// --- the layout ---------------------------------------------------------------------------------
// corners [x, z, radius]; the crest is the one with the radius of the dam
const CORNERS = [
  [-120, -150, 260], [-270, -128, 240], [-430, -152, 200], // along the town
  [DAM.footX, -152, 74], [DAM.footX, 152, 100], // the foot of the dam
  [-246, 146, 84], [-128, 262, 80], [-6, 140, 84], // the south bank, out round the river's old arm
  [206, 150, 84], [186, 402, 96], // round and up
  [-60, 352, 300], [-330, 316, 300],
  [-564, 306, 100], [-803, 0, DAM.R], [-564, -306, 100], // the crest
  [-330, -322, 300], [-60, -352, 300],
  [226, -372, 100], [236, -84, 92], [60, -150, 130], // down and round into the start straight
];
// the road's height: [x, z near, y], in driving order from the start
const HEIGHTS = [
  [-20, -150, 7.2], [-180, -140, 6.6], [-300, -132, 5.5], [-400, -148, 5.6], [-500, -152, 7.0], [DAM.footX, -30, 7.4], [DAM.footX, 40, 7.4],
  [-480, 152, 7.0], [-300, 150, 6.6], [-180, 200, 6.2], [-60, 195, 5.6], [60, 146, 3.45], [130, 150, 3.6],
  [186, 270, 9], [100, 378, 20], [-60, 352, 38], [-330, 316, 66], [-500, 306, 85], [-600, 258, 92], [-688, 0, 92], [-590, -268, 92], [-480, -311, 84],
  [-330, -322, 67], [-60, -350, 38], [130, -365, 21], [230, -245, 12], [150, -116, 8.4],
];
function layoutPoints() {
  const flat = startAt(filleted(CORNERS.map(([x, z]) => [x, z]), CORNERS.map((c) => c[2]), () => 0, 32), -20, -150), n = flat.length;
  const marks = HEIGHTS.map(([x, z, y]) => {
    let k = 0;
    flat.forEach((p, i) => { if (Math.hypot(p[0] - x, p[2] - z) < Math.hypot(flat[k][0] - x, flat[k][2] - z)) k = i; });
    return [k, y];
  }).sort((a, b) => a[0] - b[0]);
  // distance along the loop, then a monotone cubic through the marks
  const cum = [0];
  for (let i = 1; i <= n; i++) cum.push(cum[i - 1] + Math.hypot(flat[i % n][0] - flat[i - 1][0], flat[i % n][2] - flat[i - 1][2]));
  const L = cum[n], m = marks.length, at = (i) => cum[marks[((i % m) + m) % m][0]] + Math.floor(i / m) * L, yAt = (i) => marks[((i % m) + m) % m][1];
  const slope = (i) => { const a = (yAt(i) - yAt(i - 1)) / (at(i) - at(i - 1)), b = (yAt(i + 1) - yAt(i)) / (at(i + 1) - at(i)); return a * b <= 0 ? 0 : (2 * a * b) / (a + b); };
  return flat.map((p, i) => {
    let k = 0;
    while (k < m - 1 && at(k + 1) <= cum[i]) k++;
    if (at(0) > cum[i]) k = -1;
    const h = at(k + 1) - at(k), t = (cum[i] - at(k)) / h, a = slope(k) * h, b = slope(k + 1) * h, y0 = yAt(k), y1 = yAt(k + 1);
    return [p[0] / S, y0 + t * (a + t * (3 * (y1 - y0) - 2 * a - b + t * (2 * (y0 - y1) + a + b))), p[2] / S];
  });
}
const d = (x, z) => [x / S, z / S];

export default {
  layout: {
    width: 20, points: layoutPoints(),
    // the bridge at the foot of the dam (torn away by the flood), the wall-ride along the dam's foot, the
    // turbine hall, the avalanche gallery high on the slope, the crest (it bursts where the road from
    // the town runs straight at it), the corkscrew round the penstock; the dry riverbed sinks
    features: [
      { type: 'jump', at: d(DAM.footX, -DAM.gap / 2), gap: DAM.gap, ramp: 26, h: 3.6, launch: 11, minSpeed: 60, bridge: 14, fromLap: 'final' },
      { type: 'bank', from: d(DAM.footX, 62), to: d(-474, 151.5), side: 1, angle: 1.35, look: { wall: 0xa8a69c, back: 0x8c8a82, glow: 0xffb030, strips: false } },
      { type: 'tunnel', from: d(-420, 151), to: d(-318, 148), style: 'turbines' },
      { type: 'tunnel', from: d(-135, 341.5), to: d(-262, 324.5), style: 'gallery', side: -1 },
      { type: 'tunnel', from: d(-428, 311.6), to: d(-498, 308.6), style: 'spur' },
      { type: 'bridge', from: d(-600, 258), to: d(-598, -254) },
      { type: 'jump', at: d(-676.1, -107), gap: DAM.gap, ramp: 26, h: 3.6, launch: 11, minSpeed: 60, bridge: 14, fromLap: 'final' },
      { type: 'corkscrew', from: d(-440, -314), to: d(-330, -322), radius: 11 },
      { type: 'dip', at: d(-134, 165), depth: 5.4 },
    ],
  },
  signatures: {
    landmark: { name: 'DAM NATION', line: 'They took the quick way down.' },
    shortcut: { name: 'UP THE CREEK', line: 'Paddle not included.' },
    hairpin: { name: 'WASHED UP', line: 'Rinsed on the bend.' },
    line: { name: 'HIGH WATER MARK', line: 'Out of their depth by a bumper.' },
  },
  objectives: [
    { id: 'riverbed', name: 'LOW WATER', desc: 'Take the riverbed before the river wants it back', deed: 'map:riverbed' },
    { id: 'outrun', name: 'WAVE GOODBYE', desc: 'Overtake the flood wave on the final lap', deed: 'map:outrun' },
    { id: 'breachtrick', name: 'MIND THE GAP', desc: 'Spin or roll over the hole in the dam', deed: 'map:breachtrick' },
  ],
  // a mountain march that climbs like the water does
  song: {
    bpm: 132, root: 48, scale: DOR, gain: 1,
    A: { ch: [0, 2, 3, 6], inst: 'bell', oct: 12, mel: '0 . 2 . 4 - - 2 | 4 . 5 . 6 - - . | 5 . 4 . 3 . 5 . | 6 - - 4 . 3 1 .' },
    B: { ch: [0, 6, 3, 0, 2, 6, 3, 6], inst: 'guitar', double: 'saw', oct: 0, mel: '4 - - 7 - - 9 - | 8 - - 6 8 - 10 - | 9 - 10 9 7 - 5 - | 7 - - - - - 7 8 | 9 - - 11 - - 9 - | 10 - - 8 6 - 8 - | 12 - 11 10 9 - 7 - | 8 - - 10 - - 13 -' },
    bass: 'r--r--r-r--r--f-', arp: '0.1.2.0.1.2.3.2.', arpInst: 'pluck',
    drums: { kick: 'x..x..x.x.....x.', snare: '....x..o....x.oo', hat: 'x.o.x.o.x.o.x.o.', perc: 'o.....o...o.....' }, kit: { kick: 'deep', snare: 'gated', perc: 'tom' },
  },
};
