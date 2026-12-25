// More of THE BACKLOT: sets of films nobody finished (a castle, a temple, a crooked house, the North Pole)
// and what stands about between them: prop trucks, flight cases, columns, cannons, giant dice.
import * as THREE from 'three';
import { colored, merge } from '../scenery.js';
import { box, cyl, ball, bar, TIMBER, STEEL } from './studioSets.js';

const cone = (r, h, x, y, z, hex, n = 10) => colored(new THREE.ConeGeometry(r, h, n).translate(x, y, z), hex);
// a roof or a gable: a triangle w wide and h high, d deep
const gable = (w, h, d, x, y, z, hex) => { const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]); return colored(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).toNonIndexed().translate(x, y, z - d / 2), hex); };
const only = (g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'uv'].includes(k)) g.deleteAttribute(k); return g; };

// all of them face +z and are open at the back, where the timber props show
export function castle(rand) {
  const p = [], stone = 0x9c9ca4, dark = 0x7c7c86;
  p.push(box(46, 13, 0.8, 0, 6.5, 0, stone), box(8, 9, 0.4, 0, 4.5, 0.5, 0x2a2018), colored(new THREE.CircleGeometry(4, 16, 0, Math.PI).translate(0, 9, 0.62), 0x2a2018), box(9.6, 0.8, 0.8, 0, 0.4, 0.6, dark));
  for (let k = 0; k < 90; k++) { const x = (rand() - 0.5) * 44, y = 0.8 + rand() * 11.4; if (Math.abs(x) > 5.4) p.push(box(1.5, 0.6, 0.1, x, y, 0.42, rand() < 0.5 ? dark : 0xb4b2b4)); }
  for (let x = -22; x <= 22; x += 2.6) p.push(box(1.4, 1.5, 0.9, x, 13.7, 0, stone));
  for (const [x, h, r] of [[-22, 18, 3.6], [-7.6, 17, 2.8], [7.6, 17, 2.8], [22, 21, 3.6]]) {
    p.push(colored(new THREE.CylinderGeometry(r, r * 1.08, h, 12, 1, true, -Math.PI / 2, Math.PI).translate(x, h / 2, 0), stone), colored(new THREE.CylinderGeometry(r * 1.2, r, 1.6, 12, 1, true, -Math.PI / 2, Math.PI).translate(x, h + 0.6, 0), dark));
    p.push(colored(new THREE.ConeGeometry(r * 1.3, r * 2.2, 12, 1, true, -Math.PI / 2, Math.PI).translate(x, h + 1.4 + r * 1.1, 0), 0x2f5a8a), box(0.14, 3.4, 0.14, x, h + 2.6 + r * 2.2, 0.2, TIMBER), box(2, 1.1, 0.08, x + 1.05, h + 3.6 + r * 2.2, 0.2, 0xd8402a), box(0.7, 2, 0.2, x, h * 0.62, r * 0.98, 0x1c1a20));
  }
  return merge(p.map(only));
}

export function temple() {
  const m = 0xf4ead4, sh = 0xdccfb0, p = [];
  for (let k = 0; k < 3; k++) p.push(box(34 - k * 2, 0.7, 14 - k * 2, 0, 0.35 + k * 0.7, 0, k % 2 ? sh : m));
  for (let k = 0; k < 7; k++) for (const z of [4, -4]) { if (z < 0 && k % 2) continue; const x = -13.5 + k * 4.5, h = z < 0 && k === 4 ? 5 : 11; p.push(cyl(0.95, 1.15, h, x, 2.1 + h / 2, z, m, 12)); if (h > 8) p.push(box(2.6, 0.7, 2.6, x, 13.4, z, sh)); p.push(box(2.6, 0.5, 2.6, x, 2.3, z, sh)); }
  p.push(box(31, 1.6, 2.6, 0, 14.5, 4, m), box(32, 0.5, 3.2, 0, 15.5, 4, sh), gable(32, 5, 2.4, 0, 15.7, 4, m), gable(24, 3.4, 0.2, 0, 16.2, 5.3, 0xb04a28));
  for (const x of [-6, 0, 6]) p.push(ball(0.8, x, 17.2, 5.5, 0xffd060, 1, x ? 1 : 1.6, 0.4, 8));
  return merge(p.map(only));
}

// nobody on this film owned a spirit level
export function crookedHouse() {
  const w = 0x5a4a6e, r = 0x2c2438, p = [], lean = (g, a) => g.rotateZ(a);
  p.push(lean(box(15, 10, 1, 0, 5, 0, w), 0.04), lean(box(6, 17, 1.4, -6.4, 8.5, 0.3, 0x6a567e), -0.05), lean(box(5, 6, 1.2, 5, 12.6, 0, 0x6a567e), 0.12), box(26, 0.5, 1.4, 0, 0.3, 0.6, 0x3a3044));
  p.push(lean(gable(18, 6.5, 1.6, 0, 10, 0, r), 0.04), lean(gable(8, 9, 2, -6.4, 17, 0.3, r), -0.05), lean(gable(7, 6, 1.8, 5, 15.4, 0, r), 0.12), lean(box(1.4, 5, 1, 9, 14, -0.2, 0x7a3a34), -0.2));
  for (let k = 0; k < 9; k++) p.push(box(0.2, 2.4, 0.14, -12 + k * 1.1 + (k > 4 ? 14 : 0), 1.2, 3.4, r));
  p.push(box(2.6, 4.4, 0.3, 1, 2.4, 0.6, 0x241a20));
  const tree = [[[0, 0, 0], [0.6, 5, 0], 0.8], [[0.6, 5, 0], [-1.6, 9, 0.4], 0.45], [[0.6, 5, 0], [3, 8.4, 0], 0.45], [[-1.6, 9, 0.4], [-3.6, 10, 0], 0.24], [[3, 8.4, 0], [3.6, 11.4, 0], 0.24], [[3, 8.4, 0], [5.4, 9, 0], 0.2]];
  for (const s of [-13, 13]) for (const [a, b, t] of tree) p.push(bar([a[0] + s, a[1], a[2] + 1.5], [b[0] + s, b[1], b[2] + 1.5], t, 0x3a2e2a));
  return merge(p.map(only));
}
export const crookedLights = () => merge([[-6.2, 14, 1.1], [-6.6, 8.6, 1.1], [3.4, 6.6, 0.7], [5.6, 6.4, 0.7], [3.6, 12.8, 0.8], [-2, 6.6, 0.7]].map(([x, y, z], k) => box(1.3, 2, 0.12, x, y, z, k % 3 ? 0xffc040 : 0x90f060)));

export function northPole(rand) {
  const p = [], snow = 0xf4f8ff, ice = 0xb8dcf0;
  p.push(ball(20, 0, 0, 0, snow, 1.2, 0.045, 0.62, 22));
  for (const [x, w, h] of [[-13, 18, 17], [0, 24, 23], [13, 17, 15]]) p.push(gable(w, h, 0.5, x, 0, -8 + x * 0.05, 0x7a92b8), gable(w * 0.44, h * 0.44, 0.7, x, h * 0.56, -8 + x * 0.05, snow));
  p.push(colored(new THREE.SphereGeometry(4, 14, 7, 0, 6.3, 0, 1.6).translate(-9, 0.4, 0), ice), box(2.6, 2.6, 2.4, -9, 1.6, 3.8, ice), box(1.6, 1.8, 0.2, -9, 1.4, 5.05, 0x18283c));
  p.push(ball(1.6, 3, 1.9, 3, snow, 1, 1, 1, 12), ball(1.1, 3, 4.1, 3, snow, 1, 1, 1, 10), ball(0.8, 3, 5.6, 3, snow, 1, 1, 1, 10), colored(new THREE.ConeGeometry(0.16, 1, 6).rotateX(Math.PI / 2).translate(3, 5.6, 4.2), 0xff8020), cyl(0.6, 0.6, 1, 3, 6.7, 3, 0x1c1c22), cyl(1, 1, 0.12, 3, 6.25, 3, 0x1c1c22), box(1.8, 0.3, 1.4, 3, 4.9, 3, 0xd8402a));
  for (let k = 0; k < 9; k++) { const x = 7 + (k % 4) * 1.5 + rand(), z = 1 + Math.floor(k / 4) * 1.8; p.push(ball(0.5, x, 1.4, z, 0x20242c, 1, 1.5, 0.9, 7), ball(0.4, x, 1.35, z + 0.16, 0xffffff, 0.9, 1.4, 0.9, 7), ball(0.3, x, 2.2, z, 0x20242c, 1, 1, 1, 7), cone(0.1, 0.34, x, 2.1, z + 0.4, 0xffa020, 5)); }
  return merge(p.map(only));
}

// what stands about: each fits in a circle of about 3 m
export function clutter() {
  const truck = (hex) => merge([box(2.6, 3.1, 6, 0, 2.3, -1.2, 0xf4ecdc), box(2.62, 0.7, 6, 0, 1.6, -1.2, hex), box(2.4, 2.2, 2, 0, 1.7, 3, hex), box(2.2, 0.9, 0.1, 0, 2.2, 4.02, 0x20303a), box(2.42, 0.7, 1, 0, 2.2, 3.2, 0x20303a), ...[-1.05, 1.05].flatMap((x) => [-3, 2.8].map((z) => colored(new THREE.CylinderGeometry(0.52, 0.52, 0.4, 10).rotateZ(Math.PI / 2).translate(x, 0.52, z), 0x161618)))]);
  const flight = merge([[0, 0, 0], [1.9, 0, 0.2], [-1.8, 0, -0.1], [0.8, 1.4, 0], [-1, 1.4, 0.1], [0, 2.8, 0]].flatMap(([x, y, z], k) => [box(1.7, 1.3, 1.3, x, y + 0.7, z, k % 2 ? 0x24282e : 0x343a44), box(1.74, 0.12, 1.34, x, y + 1.2, z, 0xb8bcc4)]));
  const column = merge([box(2.6, 0.6, 2.6, 0, 0.3, 0, 0xe8dcc0), cyl(0.9, 1.05, 7, 0, 4, 0, 0xf4ead4, 12), box(2.6, 0.6, 2.6, 0, 7.7, 0, 0xe8dcc0), colored(new THREE.CylinderGeometry(0.9, 0.95, 4, 12).rotateZ(1.57).translate(0.6, 0.9, 2.6), 0xf4ead4)]);
  const dice = merge([box(3, 3, 3, 0, 1.5, 0, 0xd8362a, 0.3), box(2.4, 2.4, 2.4, 0.3, 4.2, 0, 0xf4efe4, 0.9), ...[[-0.8, 0.8], [0.8, -0.8], [0, 0], [0.8, 0.8], [-0.8, -0.8]].map(([x, y]) => ball(0.3, 0, 0, 0, 0xffffff, 1, 1, 0.3, 8).translate(x, y + 1.5, 1.5).rotateY(0.3))]);
  const cannon = merge([colored(new THREE.CylinderGeometry(0.55, 0.85, 5, 14).rotateX(1.2).translate(0, 2.2, 0.6), 0x2c2e34), ...[-1, 1].map((s) => colored(new THREE.TorusGeometry(1.15, 0.2, 6, 16).rotateY(Math.PI / 2).translate(s * 1.1, 1.3, 0), 0x7a4a26)), box(1.8, 0.4, 3, 0, 1.3, -1, 0x7a4a26), ...[[0, 0], [0.9, 0], [0.45, 0.75]].map(([x, y]) => ball(0.45, 2 + x, 0.45 + y, 1.4, 0x2c2e34, 1, 1, 1, 8))]);
  const rail = merge([box(5, 0.1, 0.1, 0, 2.2, 0, STEEL), ...[-2.4, 2.4].map((x) => box(0.1, 2.2, 0.1, x, 1.1, 0, STEEL)), ...[-2.4, 2.4].map((x) => box(0.1, 0.1, 1.4, x, 0.1, 0, STEEL)), ...[0xd8362a, 0xf0c030, 0x3a6ab8, 0x8440c0, 0xf4efe4, 0x3a9a5a, 0xe87ab0].map((c, i) => box(0.16, 1.5, 0.9, -2 + i * 0.66, 1.4, 0, c))]);
  const shoe = merge([box(2, 0.5, 6, 0, 0.25, 0, 0x3a2418), ball(1.2, 0, 1, 1.6, 0xd8362a, 0.9, 0.8, 1.5, 12), box(1.9, 3, 2.4, 0, 2, -1.6, 0xd8362a), box(1.96, 0.5, 2.5, 0, 3.5, -1.6, 0xf4efe4), ...[0, 1, 2].map((k) => box(1.4, 0.18, 0.3, 0, 2.6 - k * 0.45, -0.2 + k * 0.6, 0xf4efe4))]);
  const boothRed = 0xc8281c, booth = merge([box(1.8, 0.4, 1.8, 0, 0.2, 0, boothRed), box(1.8, 0.7, 1.8, 0, 4.3, 0, boothRed), box(1.4, 3.6, 1.4, 0, 2.2, 0, 0x7ab0c0), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => box(0.24, 4, 0.24, x * 0.78, 2.2, z * 0.78, boothRed)), ...[1, 1.8, 2.6, 3.4].map((y) => box(1.62, 0.08, 1.62, 0, y, 0, boothRed))]);
  return [truck(0xc2542e), truck(0x2f7a8a), truck(0xe0a83a), flight, column, dice, cannon, rail, shoe, booth];
}
