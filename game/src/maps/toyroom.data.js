// TOY ROOM's plain data (no three.js): the layout, the song, the signature spots, the objectives,
// and the few places the map and its layout share.
import { filleted, startAt, LAYOUT_SCALE, LOOP_JOG } from './shape.js';
import { MAJ } from '../scales.js';

// (layout numbers are design size, see LAYOUT_SCALE; everything in ROOM is in metres)
const JOG = { x: -100, z: -265 }; // first corner of the loop's jog (the road runs west here, under the window)
const jogTo = { x: JOG.x - LOOP_JOG.along / LAYOUT_SCALE, z: JOG.z - LOOP_JOG.offset / LAYOUT_SCALE };

const FLOOR = 0.9; // the road's height on the floor (m)
const smooth = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
// over a pile of picture books on the south side (design x): up, flat, the jump over the railway, down
export const BOOKS = { z: 305, up: [0, 88], down: [152, 240], h: 8 };
function roadY(x, z) {
  const B = BOOKS;
  if (Math.abs(z - B.z) > 30 || x < B.up[0] || x > B.down[1]) return FLOOR;
  return FLOOR + B.h * Math.min(smooth((x - B.up[0]) / (B.up[1] - B.up[0])), 1 - smooth((x - B.down[0]) / (B.down[1] - B.down[0])));
}

// the bedroom (metres): 1 cm of a real one is 2 m here
export const ROOM = { x0: -612, x1: 652, z0: -512, z1: 512, h: 430, floor: FLOOR };

export default {
  layout: {
    width: 20,
    points: startAt(filleted(
      [[40, 200], [40, -265], [JOG.x, JOG.z], [jogTo.x, jogTo.z], [-390, -285], [-390, 305], [-265, 305], [-222, 180], [-85, 180], [-42, 305],
        [405, 305], [405, -285], [260, -285], [180, -120], [265, 40], [180, 200]],
      [60, 80, 3, 3, 80, 80, 55, 58, 58, 55, 90, 75, 62, 85, 85, 65],
      roadY,
      12,
    ), 40, 115),
    // the plastic loop under the window, the dark under the bed, off a pile of picture books over the
    // toy railway, its crossing under the desk, the banked curve round the marble run, a cardboard box
    features: [
      { type: 'loop', from: [JOG.x, JOG.z], to: [jogTo.x, jogTo.z] },
      { type: 'tunnel', from: [-390, -84], to: [-390, 200], style: 'underbed' },
      { type: 'jump', at: [108, 305], gap: 52, ramp: 24, h: 3.4, launch: 10.5, minSpeed: 60, bridge: 160, deck: 0xe8541a, sign: 'MIND THE GAP' },
      { type: 'crossing', at: [405, 55] },
      { type: 'bank', from: [405, -185], to: [272, -272], side: 1, angle: 1.35, look: { road: 0xff7a1e, wall: 0xf0641c, back: 0xd8480e, glow: 0xffd23f, glowIntensity: 2.6 } },
      { type: 'tunnel', from: [236, -236], to: [191, -143], style: 'cardboard' },
    ],
  },
  signatures: {
    landmark: { name: 'CAT AND MOUSE', line: 'Nine lives. None of them theirs.' },
    shortcut: { name: 'LOST UNDER THE SOFA', line: 'Will be found again in ten years.' },
    hairpin: { name: 'LOST THEIR MARBLES', line: 'Every last one of them.' },
    line: { name: 'TIDY YOUR ROOM', line: 'Somebody has left their toys lying about.' },
  },
  objectives: [
    { id: 'toyroom-cat', name: 'CAT AND MOUSE', desc: "Slip past the cat's paw while it is down", deed: 'map:paw', need: 1 },
    { id: 'toyroom-wall', name: 'HOUSE OF BRICKS', desc: 'Race through the gap in the block wall', deed: 'map:wall', need: 1 },
    { id: 'toyroom-train', name: 'TICKETS, PLEASE', desc: 'Cross the rails right in front of the train', deed: 'map:train', need: 1 },
  ],
  // Toy Room: a music box and toy drums, then the whole toy box joins in
  song: {
    bpm: 138, root: 48, scale: MAJ, gain: 1, swing: 0.16,
    A: { ch: [0, 3, 0, 4], inst: 'marimba', oct: 12, mel: '4 2 4 . 7 . 4 . | 5 3 5 . 7 - 5 . | 4 2 4 . 7 . 9 . | 8 . 6 . 4 - - .' },
    B: { ch: [0, 5, 3, 4, 0, 5, 1, 4], inst: 'bell', double: 'square', oct: 12, mel: '7 - 9 7 4 - 7 - | 9 - 7 5 7 - - . | 10 - 9 7 5 - 7 - | 8 - 7 6 8 - - . | 11 - 9 7 9 - 7 - | 9 - 7 5 7 - 9 - | 8 - 7 5 8 - 10 - | 11 - 9 - 8 - 6 -' },
    bass: 'r...f...r...f.o.', arp: '0.2.1.2.3.2.1.2.', arpInst: 'marimba',
    drums: { kick: 'x...x...x...x...', snare: '....x..o....x.oo', hat: '..x...x...x...x.', tek: 'o.....o...o.....' }, kit: { kick: 'punch', snare: 'crisp' },
  },
};
