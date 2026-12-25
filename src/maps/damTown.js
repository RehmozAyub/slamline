// What stands still in DAM BREAK: the town with its church, the mill, the powerhouse and its pipes,
// the pylons, the towers on the crest, the farm, the woods, signs and sirens.
import * as THREE from 'three';
import { colored, merge, instanced, scatter } from '../scenery.js';
import { textTexture, markText } from '../textures.js';
import { DAM, riverZ } from './dam.data.js';
import { breakable } from './damWater.js';

export const box = (w, h, d, c, x = 0, y = 0, z = 0) => colored(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c);
export const tube = (r0, r1, h, c, x = 0, y = 0, z = 0, n = 10) => colored(new THREE.CylinderGeometry(r1, r0, h, n).translate(x, y, z), c);
// a gable: a triangle w wide and h high, d deep, its foot at y, middle at (x, z)
function prism(w, h, d, c, x = 0, y = 0, z = 0) {
  const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]);
  return colored(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(x, y, z - d / 2), c);
}
// two slopes of roof over a w x d plan, ridge along z
function roof(w, h, d, c, x, y, z, t = 0.35, over = 0.9) {
  const run = w / 2 + over, rise = (h * run) / (w / 2), L = Math.hypot(run, rise), a = Math.atan2(rise, run);
  return [-1, 1].map((s) => colored(new THREE.BoxGeometry(L, t, d + over * 2).rotateZ(-s * a).translate(x + (s * run) / 2, y + h - rise / 2 + t * 0.4, z), c));
}
const turn = (geo, ry, x, y, z) => geo.rotateY(ry).translate(x, y, z);

// where the lanes run: the main street, the river walk, the way over the covered bridge to the farm
const LANES = [
  [[-436, -92], [-330, -84], [-222, -84], [-60, -96]], [[-400, -52], [-300, -54], [-222, -60], [-170, -58], [-90, -36]],
  [[-150, -86], [-150, 62]], [[-330, -118], [-330, -54]], [[-250, -112], [-246, -58]], [[-96, -128], [-92, -40]], [[-150, 62], [-108, 84]],
];
const segDist = (x, z, [ax, az], [bx, bz]) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
export const laneDist = (x, z) => {
  let d = Infinity;
  if (x > -40 || x < -450 || z < -130 || z > 95) return d;
  for (const l of LANES) for (let i = 1; i < l.length; i++) d = Math.min(d, segDist(x, z, l[i - 1], l[i]));
  return d;
};
export const CHURCH = [-203, -95], MILL = [-262, -47], COVERED = -150, FARM = [-100, 92];

// a village house: plaster below, timber above, a wide roof, a balcony of flowers. 9 x 10 m, front to +z
function houseParts(plaster, timber, tiles, shutter, gable = true) {
  const p = [box(9, 4.6, 10, plaster, 0, 0.8, 0), box(9.3, 2.7, 10.3, timber, 0, 4.4, 0), box(9.6, 0.25, 10.6, 0x6a4a30, 0, 3.05, 0)];
  const g = [], win = (x, y, z, ry, w = 1.1, h = 1.3) => {
    const at = (geo) => turn(geo, ry, x, y, z);
    p.push(at(box(w + 1.3, h + 0.1, 0.1, shutter, 0, 0, 0)), at(box(w + 0.3, h + 0.3, 0.14, 0xf4efe2, 0, 0, 0)));
    if (!ry) p.push(at(box(w + 1.3, 0.22, 0.36, 0xc8344a, 0, -h / 2 - 0.2, 0.12)));
    g.push(at(new THREE.PlaneGeometry(w, h).translate(0, 0, 0.09)));
  };
  for (const x of [-3, 3]) win(x, 1.75, 5.02, 0);
  for (const x of [-2.9, 0, 2.9]) win(x, 4.55, 5.17, 0);
  for (const s of [-1, 1]) for (const z of [-2.6, 2.4]) { win(s * 4.52, 1.75, z, (s * Math.PI) / 2); win(s * 4.67, 4.55, z, (s * Math.PI) / 2); }
  p.push(box(1.5, 2.4, 0.2, 0x5a3418, 0, 1.2, 5.02), box(2.3, 0.2, 1.2, 0x8a8478, 0, 0.1, 5.5));
  p.push(box(9.4, 0.16, 1.3, 0x7a5636, 0, 3.15, 5.75), box(9.4, 0.12, 0.1, 0x7a5636, 0, 4.1, 6.35), box(9.2, 0.5, 0.3, 0xe04a6a, 0, 3.55, 6.45), box(9.2, 0.3, 0.32, 0x3f7a2c, 0, 3.28, 6.45));
  if (gable) p.push(prism(9.3, 2.7, 10.3, timber, 0, 5.75, 0), ...roof(9.3, 2.7, 10.3, tiles, 0, 5.75, 0, 0.35, 1.3));
  else p.push(prism(10.3, 3, 9.3, timber, 0, 5.75, 0).rotateY(Math.PI / 2), ...roof(10.3, 3, 9.3, tiles, 0, 5.75, 0, 0.35, 1.1).map((q) => q.rotateY(Math.PI / 2)));
  p.push(box(0.9, 2.6, 0.9, 0xb8a890, 2.2, 7.9, -2), box(1.1, 0.2, 1.1, 0x7a6a5a, 2.2, 9.25, -2));
  return { solid: merge(p), glass: mergePlain(g) };
}
const mergePlain = (list) => merge(list.map((g) => colored(g, 0xffffff)));
export const HOUSE_RIDGE = 8.6; // the ridge over a house's floor

function pylonGeo() {
  const H = 30, p = [], bar = (a, b, r = 0.16) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), l = A.distanceTo(B), g = new THREE.BoxGeometry(r, l, r); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize())); p.push(colored(g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2), 0x8e979c)); };
  const w = (y) => 2.9 * (1 - y / H) + 0.55, C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [a, b] of C) bar([a * w(-2), -2, b * w(-2)], [a * w(H), H, b * w(H)], 0.3);
  for (let y = 0; y < H - 1; y += 6) for (let k = 0; k < 4; k++) {
    const [a, b] = C[k], [c, d] = C[(k + 1) % 4], y1 = Math.min(H, y + 6);
    bar([a * w(y), y, b * w(y)], [c * w(y1), y1, d * w(y1)]); bar([c * w(y), y, d * w(y)], [a * w(y1), y1, b * w(y1)]);
  }
  for (const [y, r] of [[19, 5.4], [24, 6.4], [28.5, 4.4]]) for (const s of [-1, 1]) { bar([0, y, 0], [s * r, y, 0], 0.32); bar([0, y + 1.8, 0], [s * r, y, 0]); bar([s * r, y, 0], [s * r, y - 1.6, 0], 0.26); }
  return merge(p);
}
export const ARMS = [[19, 5.4], [24, 6.4], [28.5, 4.4]].flatMap(([y, r]) => [[-r, y - 1.6], [r, y - 1.6]]);

const pineGeo = () => merge([tube(0.34, 0.24, 2.6, 0x4a3422, 0, 1, 0, 5), ...[[3.1, 4.4, 1.9], [2.4, 3.8, 4.3], [1.5, 3.6, 6.7]].map(([r, h, y]) => colored(new THREE.ConeGeometry(r, h, 7).translate(0, y + h / 2 - 0.4, 0), 0x1c3a22, 0x41753a))]);
const leafGeo = () => merge([tube(0.4, 0.26, 3.4, 0x5a4630, 0, 1.4, 0, 6), ...[[0, 5.2, 0, 2.7], [1.5, 4.4, 0.8, 1.9], [-1.4, 4.6, -0.7, 2], [0.2, 6.9, -0.4, 1.8]].map(([x, y, z, r]) => colored(new THREE.IcosahedronGeometry(r, r > 2.5 ? 1 : 0).translate(x, y, z), 0x3c6e26, 0x86b444))]);

export function damTown(env) {
  const { scene, track, index, rand, density, ground, at, face, mesh, concrete, bridge, shortcut, bed, level } = env;
  const vc = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }), steel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.55 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x2c3a48, roughness: 0.15, metalness: 0.3, emissive: 0xffb860, emissiveIntensity: 0 });
  const bright = (c, k = 1) => { const m = new THREE.MeshBasicMaterial({ color: c }); m.color.multiplyScalar(k); return m; };
  const hw = track.halfWidth, V = (s, l) => track.pointAt(track.wrapS(s), l, {});
  const off = (x, z) => index.nearest(x, z, 3).dist - hw; // metres to the nearest road's edge
  const put = (parts, mat = vc, parent = scene) => mesh(merge(parts), mat, parent);
  const low = (x, z, r) => Math.min(ground(x - r, z - r), ground(x + r, z - r), ground(x - r, z + r), ground(x + r, z + r), ground(x, z));

  // --- the town -------------------------------------------------------------------------------------
  const STYLES = [[0xf3ead6, 0x7c5130, 0x8a3f2c, 0x2f6b4a], [0xf0d9b0, 0x5f4128, 0x6e4634, 0x9c3030], [0xe8e8e2, 0x8a6240, 0x9a4a30, 0x2c5a8a], [0xf2c9a0, 0x6b4a30, 0x5c4a44, 0x3c6e40], [0xdfe6da, 0x4f3a2a, 0x84402e, 0xb8862c]];
  const spots = [], taken = [[...CHURCH, 24], [...MILL, 12], [COVERED, -30, 10], [-222, -72, 12]];
  const tryHouse = (x, z, ry, r = 8.4) => {
    if (off(x, z) < r + 3.5 || laneDist(x, z) < 7.6 || Math.abs(z - riverZ(x)) < 41 || taken.some(([a, b, c]) => Math.hypot(a - x, b - z) < c + 5) || spots.some((h) => Math.hypot(h.x - x, h.z - z) < 13.2)) return;
    const y = ground(x, z); if (Math.abs(y - low(x, z, 5)) > 1.6) return;
    spots.push({ x, y: low(x, z, 5) + 0.35, z, ry, s: 0.92 + rand() * 0.2, sy: 0.92 + rand() * 0.26, k: Math.floor(rand() * 5) });
  };
  for (const lane of LANES.slice(0, 2).concat(LANES.slice(3, 6))) for (let i = 1; i < lane.length; i++) {
    const [a, b] = [lane[i - 1], lane[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
    for (const sd of [-1, 1]) for (let s = 6; s < L; s += 7) { const o = 11.5 + rand() * 2.5; tryHouse(a[0] + dx * s - dz * o * sd, a[1] + dz * s + dx * o * sd, Math.atan2(dz * sd, -dx * sd) + (rand() - 0.5) * 0.16); }
  }
  // along the main road, on its outside, and a few by the river's south bank
  for (let s = 20; s < 470; s += 15) { const p = V(s, hw + 16 + rand() * 6); tryHouse(p.x, p.z, p.heading + Math.PI / 2 + Math.PI + (rand() - 0.5) * 0.2); }
  for (let s = 4240; s < 4400; s += 18) { const p = V(s, hw + 18 + rand() * 6); tryHouse(p.x, p.z, p.heading - Math.PI / 2); }
  for (let k = 0; k < 5; k++) {
    const list = spots.filter((h) => h.k === k), g = houseParts(...STYLES[k], k % 2 === 0);
    if (!list.length) continue;
    // (only those by the main road throw a shadow anybody sees)
    for (const cast of [true, false]) { const some = list.filter((h) => off(h.x, h.z) < 32 === cast); if (some.length) scene.add(instanced(g.solid, vc, some, { receive: true, cast })); }
    scene.add(instanced(g.glass, glass, list, { cast: false }));
  }

  // the church on its rise: nave, tower with a clock, a green spire
  {
    const [x, z] = CHURCH, y = low(x, z, 8), p = [], wall = 0xf5f0e4, tile = 0x7a3a2a, cop = 0x4f8a78;
    p.push(box(11, 14, 20, wall, 0, 2, 0), prism(11, 6.5, 20, wall, 0, 9, 0), ...roof(11, 6.5, 20, tile, 0, 9, 0, 0.4, 0.8), box(11.5, 1.6, 20.5, 0xa8a090, 0, -0.2, 0));
    p.push(box(6.4, 25, 6.4, wall, 0, 8, 12.4), box(7, 0.6, 7, 0xb8ad98, 0, 14.5, 12.4), box(7.2, 0.7, 7.2, 0xb8ad98, 0, 20.6, 12.4), box(6.9, 1.6, 6.9, 0xa8a090, 0, -0.2, 12.4));
    p.push(colored(new THREE.ConeGeometry(4.9, 15, 4).rotateY(Math.PI / 4).translate(0, 28.4, 12.4), cop), box(0.22, 2.6, 0.22, 0xe8c050, 0, 37, 12.4), box(1.3, 0.22, 0.22, 0xe8c050, 0, 37.4, 12.4));
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { p.push(box(0.3, 4.8, 1.7, 0xd8cdb4, s * 5.5, 5.2, -7 + i * 4.4), box(1, 7, 0.9, 0xe0d8c4, s * 5.8, 3.5, -9.2 + i * 4.4)); }
    p.push(box(2.4, 3.8, 0.3, 0x5a3418, 0, 2.2, 15.7));
    for (const r of [0, 1, 2, 3]) { const q = [box(1.8, 3, 0.2, 0x2a2420, 0, 0, 0), colored(new THREE.CircleGeometry(1.5, 20), 0xf8f4e8), box(0.14, 1.2, 0.05, 0x1a1a1a, 0, 0.5, 0.04), box(0.85, 0.14, 0.05, 0x1a1a1a, 0.35, 0, 0.04)]; q[0].translate(0, 18, 3.2); for (const g of q.slice(1)) g.translate(0, 12.4, 3.28); for (const g of q) p.push(g.rotateY((r * Math.PI) / 2).translate(0, 0, 12.4)); }
    const m = put(p); m.position.set(x, y + 0.4, z); m.rotation.y = Math.PI + 0.12;
    const gl = [];
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) gl.push(new THREE.PlaneGeometry(1.2, 4.2).rotateY((s * Math.PI) / 2).translate(s * 5.67, 5.2, -7 + i * 4.4));
    const w = mesh(mergePlain(gl), glass, m, false); w.castShadow = false;
    env.church = { x, y: y + 0.4, z, ry: Math.PI + 0.12, ridge: y + 0.4 + 15.6 };
  }

  // --- the powerhouse round the road, its pipes, the switchyard ------------------------------------------
  const hall = env.tunnels[0];
  if (hall) {
    const p = [], shine = [], glassy = [], n = 7, len = hall.b - hall.a, W = hw + 18.6;
    for (const sd of [-1, 1]) for (let i = 0; i <= n; i++) {
      const s = hall.a + (len * i) / n, q = V(s, sd * W), pil = turn(box(2.2, 26, 2.4, 0xb8ae98, 0, 12, 0), q.heading, q.x, q.y - 1.5, q.z);
      p.push(pil);
      if (i < n) { const m = V(s + len / n / 2, sd * (W + 0.1)); for (const [w, h, y] of [[7, 11, 10]]) { glassy.push(new THREE.PlaneGeometry(w, h).rotateY((sd > 0 ? -1 : 1) * Math.PI / 2 + m.heading).translate(m.x + m.rx * sd * 0.25, m.y + y, m.z + m.rz * sd * 0.25)); p.push(turn(box(0.3, h + 1, w + 1, 0xe2dac6, 0, y, 0), m.heading, m.x, m.y, m.z)); for (const f of [-1.2, 1.2]) p.push(turn(box(0.7, h, 0.2, 0x3a4a48, 0, y, f), m.heading, m.x, m.y, m.z)); } }
    }
    // the generators either side of the road inside: drums with a yellow collar, a spinning shaft on top
    env.shafts = [];
    for (const sd of [-1, 1]) for (let i = 0; i < 5; i++) {
      const q = V(hall.a + len * (0.1 + 0.2 * i), sd * (hw + 8.5)), c = [tube(4.4, 4.1, 3.4, 0x2f8f88, 0, 1.7, 0, 20), tube(4.6, 4.6, 0.5, 0xf0b820, 0, 3.5, 0, 20), tube(3, 2.6, 1.6, 0x3a6a70, 0, 4.5, 0, 16), ...[0, 1, 2, 3, 4, 5].map((k) => box(0.5, 2.6, 0.7, 0x24605c, Math.cos(k * 1.047) * 4.3, 1.5, Math.sin(k * 1.047) * 4.3))];
      for (const g of c) p.push(g.translate(q.x, q.y, q.z));
      env.shafts.push({ x: q.x, y: q.y + 6, z: q.z });
    }
    put(p);
    mesh(mergePlain(glassy), glass, scene, false);
    const board = (text, s, lat, y, w, h, opt, flip = 1) => { const q = V(s, lat), m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: markText(textTexture(text, { w: 1024, h: Math.round((1024 * h) / w), stripes: false, ...opt })) })); m.position.set(q.x, q.y + y, q.z); m.rotation.y = q.heading + (flip > 0 ? Math.PI : 0); scene.add(m); return m; };
    env.board = board;
    board('STILLWATER HYDRO', hall.a - 1.2, 0, 20.2, 30, 4.2, { bg: '#1c5f58', fg: '#fff6e0', font: '900 104px Bahnschrift, "Segoe UI", sans-serif' });
  }
  const pipe = (pts, r, name = 0xb9c0c2) => {
    const c = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)), false, 'centripetal'), L = c.getLength(), parts = [colored(new THREE.TubeGeometry(c, Math.ceil(L / 7), r, 14), name)], up = new THREE.Vector3(0, 0, 1);
    for (let k = 1; k < L / 12; k++) { const t = (k * 12) / L; parts.push(colored(new THREE.TorusGeometry(r + 0.12, 0.28, 5, 14).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, c.getTangentAt(t))).translate(...c.getPointAt(t).toArray()), 0xd06a28)); }
    put(parts, steel);
    return { c, L };
  };
  {
    // from the dam's south shoulder down to the powerhouse: three abreast
    for (const k of [-1, 0, 1]) {
      const pts = [], a = [-560, 262 + k * 7], b = [-372 + k * 9, 186];
      for (let i = 0; i <= 8; i++) { const t = i / 8, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; pts.push([x, Math.max(ground(x, z) + 1.9, 14), z]); }
      pts.push([b[0], 11, 178]);
      pipe(pts, 2.1);
    }
    // the great pipe the corkscrew winds round: out of the mountain, along its axis, then down to the switchyard
    const rl = env.rails[0], i0 = Math.round(rl.sA / track.step), i1 = Math.round(rl.sB / track.step), A = (s) => { const q = V(s, 0); return [q.x, q.y + 11, q.z]; };
    const a = V(rl.sA, 0), b = V(rl.sB, 0), T = [b.tx, b.tz];
    const line = [];
    line.push([a.x - a.tx * 70 + a.rx * -34, a.y + 30, a.z - a.tz * 70 + a.rz * -34], [a.x - a.tx * 30 + a.rx * -8, a.y + 16.5, a.z - a.tz * 30 + a.rz * -8]);
    const A0 = [a.x, rl.axis ? rl.axis(0).y : a.y + 11, a.z], B0 = [b.x, b.y + 11, b.z];
    for (const t of [0, 0.25, 0.5, 0.75, 1]) line.push(A0.map((v, k) => v + (B0[k] - v) * t));
    line.push([b.x + T[0] * 26 + b.rx * 5, b.y + 9.5, b.z + T[1] * 26 + b.rz * 5], [b.x + T[0] * 52 + b.rx * 28, b.y + 3, b.z + T[1] * 52 + b.rz * 28]);
    const E = [-222, -196], F = line[line.length - 1];
    for (let i = 1; i <= 5; i++) { const t = i / 5, x = F[0] + (E[0] - F[0]) * t, z = F[2] + (E[1] - F[2]) * t; line.push([x, Math.max(ground(x, z) + 2.4, 9), z]); }
    env.bigPipe = pipe(line, 2.3, 0xc4cacb);
    // the switchyard: transformers behind a fence, by the road
    const p = [], y = ground(...E);
    p.push(box(26, 2.4, 18, 0x9a958a, 0, -0.6, 0), box(10, 7, 9, 0xcfc6b2, -6, 3.5, -3), box(10.8, 0.6, 9.8, 0x7a4030, -6, 7.2, -3));
    for (const [dx, dz] of [[4, -4], [9, -4], [4, 4], [9, 4]]) p.push(box(3, 3, 3.2, 0x5f7a78, dx, 2.1, dz), ...[-0.8, 0, 0.8].map((o) => tube(0.24, 0.16, 1.7, 0xa85a38, dx + o, 4.4, dz, 6)));
    for (const g of p) g.translate(E[0], y, E[1]);
    put(p);
    env.yard = { x: E[0] + 6, y: y + 5.4, z: E[1] };
  }

  // --- pylons and their cables ------------------------------------------------------------------------
  {
    const LINES = [
      [[-352, 112], [-262, 92], [-24, 82], [96, 88], [150, 40], [290, 20], [420, 40], [560, 60], [720, 40]],
      [[-216, -186], [-120, -196], [-10, -192], [92, -182], [148, -72], [290, -62], [420, -70], [560, -60]],
    ];
    const list = [], seg = [], a3 = new THREE.Vector3(), b3 = new THREE.Vector3();
    env.pylons = [];
    for (const ln of LINES) {
      const tops = ln.map(([x, z], i) => {
        const p = ln[Math.max(0, i - 1)], q = ln[Math.min(ln.length - 1, i + 1)], ry = -Math.atan2(q[1] - p[1], q[0] - p[0]) + Math.PI / 2;
        const y = low(x, z, 3); list.push({ x, y, z, ry }); env.pylons.push({ x, y: y + 22, z, ry });
        return ARMS.map(([ax, ay]) => [x + Math.cos(ry) * ax, y + ay, z - Math.sin(ry) * ax]);
      });
      for (let i = 1; i < tops.length; i++) for (let k = 0; k < ARMS.length; k++) {
        a3.set(...tops[i - 1][k]); b3.set(...tops[i][k]);
        const sag = a3.distanceTo(b3) * 0.045; let last = null;
        for (let j = 0; j <= 10; j++) { const t = j / 10, q = [a3.x + (b3.x - a3.x) * t, a3.y + (b3.y - a3.y) * t - sag * 4 * t * (1 - t), a3.z + (b3.z - a3.z) * t]; if (last) seg.push(...last, ...q); last = q; }
      }
    }
    scene.add(instanced(pylonGeo(), steel, list, { cast: false }));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3));
    scene.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x2a3036, transparent: true, opacity: 0.8 })));
  }

  // --- the crest: two gate towers beside the road, lamps, a crane; the quays and the bridge at the foot ------
  {
    const p = [], glow = [];
    const crestBox = (u, a, w, h, d, c, y) => { const q = V(env.sDam + u, a); p.push(turn(box(w, h, d, c, 0, y, 0), q.heading, q.x, DAM.crestY, q.z)); return q; };
    for (const u of [env.B - 62, env.B + 50]) for (const a of [-17.5, 18]) {
      crestBox(u, a, 8, 30, 12, 0xc6c1b2, -2); crestBox(u, a, 9, 1, 13, 0x9a9688, 13); crestBox(u, a, 6.5, 4.4, 10, 0x4a7f78, 15.4); crestBox(u, a, 9, 0.6, 13, 0x3a4a48, 17.9);
      for (const s of [-1, 1]) { const q = V(env.sDam + u, a + s * 3.3); glow.push(new THREE.BoxGeometry(0.2, 2.6, 7).rotateY(q.heading).translate(q.x, DAM.crestY + 15.6, q.z)); }
    }
    for (let u = -230; u <= 230; u += 23) if (Math.abs(u - env.B) > 34 && Math.abs(u - env.B + 62) > 7 && Math.abs(u - env.B - 50) > 7) for (const s of [-1, 1]) { crestBox(u, s * 12.4, 0.24, 8, 0.24, 0x4a5258, 3.6); const q = V(env.sDam + u, s * 11.3); p.push(turn(box(2.4, 0.18, 0.24, 0x4a5258, 0, 7.6, 0), q.heading, q.x, DAM.crestY, q.z)); glow.push(new THREE.BoxGeometry(1.2, 0.14, 0.4).rotateY(q.heading).translate(q.x, DAM.crestY + 7.45, q.z)); }
    put(p);
    env.crestGlow = mesh(mergePlain(glow), bright(0xffe0a0, 1), scene, false); env.crestGlow.castShadow = false;
    // walls of the stilling basin and the apron up to the dam's face either side
    const q = [], wall = (x0, z0, x1, z1, top, bottom = -9, t = 2) => { const L = Math.hypot(x1 - x0, z1 - z0); q.push(new THREE.BoxGeometry(L, top - bottom, t).rotateY(-Math.atan2(z1 - z0, x1 - x0)).translate((x0 + x1) / 2, (top + bottom) / 2, (z0 + z1) / 2)); };
    for (const s of [-1, 1]) { wall(s < 0 ? -593 : -634, s * 27, -520, s * 27, 6.2); wall(-520, s * 27, -486, s * 40, 5.4); }
    const cg = merge(q.map((g) => colored(g, 0xffffff))); cg.computeBoundingBox();
    const cm = new THREE.MeshStandardMaterial({ color: 0xaaa698, roughness: 0.92 });
    mesh(cg, cm);
    // the river bridge: girders and piers under the road; the girders go with the flood
    const bits = [], y0 = bridge.y ?? V(bridge.sLip, 0).y, N = 6;
    for (let i = 0; i < N; i++) for (const l of [-1, 0, 1]) {
      const s0 = bridge.sLip + (DAM.gap * i) / N, s1 = bridge.sLip + (DAM.gap * (i + 1)) / N, c = [];
      for (const s of [s0, s1]) for (const [dl, dy] of [[-3.4, -0.55], [3.4, -0.55], [2.4, -2.3], [-2.4, -2.3]]) { const v = V(s, l * 6.8 + dl); c.push([v.x, v.y + dy, v.z, (dl + l) * 0.1, s * 0.05]); }
      bits.push({ c, v: [22 + rand() * 16, 4 + rand() * 7, (rand() - 0.5) * 14], w: [(rand() - 0.5) * 3, (rand() - 0.5) * 2, (rand() - 0.5) * 4], late: rand() * 0.15 });
    }
    const br = breakable(bits, new THREE.MeshStandardMaterial({ color: 0x9c988c, roughness: 0.9 }), 'bridge');
    br.mesh.castShadow = true; scene.add(br.mesh); env.bridgeT = br.uT;
    put([-1, 1].map((s) => box(3, 13, 17, 0x8f8b80, DAM.footX, y0 - 9, s * 9)));
  }

  // --- the farm on the island, the high meadows ----------------------------------------------------------
  {
    const [x, z] = FARM, y = low(x, z, 8), p = [];
    p.push(box(13, 7, 20, 0x9a3b2a, 0, 2.5, 0), prism(13, 5, 20, 0x9a3b2a, 0, 6, 0), ...roof(13, 5, 20, 0x5a4a44, 0, 6, 0), box(4.4, 4.6, 0.3, 0xf0e8d8, 0, 2.5, 10.1), box(3.8, 4, 0.36, 0x6a2a1e, 0, 2.5, 10.1), tube(3, 3, 15, 0xcfd4d4, 13, 6.5, -4, 16), colored(new THREE.SphereGeometry(3, 16, 6, 0, 6.3, 0, 1.57).translate(13, 14, -4), 0x9aa4a8));
    for (const g of p) g.translate(x, y, z); put(p);
    // (alpine huts up on both slopes)
    const huts = [];
    for (const [s, l] of [[1990, -34], [2160, 30], [2430, -36], [3560, 34], [3680, -36], [3890, -40], [1840, -34], [4080, -30]]) { const q = V(s, l); if (off(q.x, q.z) > 12) huts.push({ x: q.x, y: low(q.x, q.z, 5) + 0.6, z: q.z, ry: q.heading + Math.PI / 2 + (l < 0 ? Math.PI : 0), s: 0.95 }); }
    const hut = houseParts(0xb8ab94, 0x5a3c26, 0x6a6258, 0x9c3030); hut.solid.computeBoundingBox();
    scene.add(instanced(merge([hut.solid, box(9.2, 6, 10.2, 0x8a8274, 0, -3, 0)]), vc, huts, { receive: true }), instanced(hut.glass, glass, huts, { cast: false }));
    env.huts = huts;
  }

  // --- woods, bushes, stones -------------------------------------------------------------------------------
  // (kept clear for what damHills.js builds: s along the road, metres to its side, radius)
  for (const [s, l, r] of [[1716, -16, 9], [1735, -16, 11], [1755, -16, 11], [1790, -16, 11], [1810, -16, 11], [1830, -16, 10], [2032, 30, 21], [2020, 48, 14], [2030, 14, 12], [2050, 14, 12], ...[-86, -60, -34, -14, 18, 45, 72, 100, 130, 160, 190].map((o) => [1985, -o, 9]), ...Array.from({ length: 17 }, (_, i) => [3640 + i * 19, -19.5, 9]), [3944, -25, 13]]) { const q = V(s, l); taken.push([q.x, q.z, r]); }
  const free = (x, z, r) => off(x, z) > r && laneDist(x, z) > 5 && !spots.some((h) => Math.abs(h.x - x) < 9 && Math.abs(h.z - z) < 9) && !taken.some(([a, b, c]) => Math.hypot(a - x, b - z) < c) && Math.hypot(x - FARM[0], z - FARM[1]) > 24 && Math.hypot(x + 222, z + 196) > 24 && !(x < -300 && x > -440 && z > 112 && z < 188) && !env.huts.some((h) => Math.hypot(h.x - x, h.z - z) < 13);
  const clearPipes = (x, z) => !(x > -575 && x < -340 && z > 175 && z < 285 && Math.abs((z - 262) * 188 + (x + 560) * 76) / 203 < 20) && Math.hypot(x + 270, z + 255) > 34 && Math.hypot(x + 245, z + 215) > 24;
  // brooks down the cliffs on the outside of the slope roads, each into a pool beside the road; the big
  // ones only come with the rain, from lap 2 on: seen from all over the valley
  const brooks = [[2330, -1, 1], [3610, -1, 1], [3980, -1, 1], [2068, -1, 3.4], [2590, -1, 4], [3285, -1, 4], [3470, -1, 3.2]].map(([s, sd, big]) => {
    const rows = [], q = V(s, sd * (hw + 15)), px = q.x, pz = q.z, nx = q.rx * sd, nz = q.rz * sd;
    const top = big > 1 ? 46 : 34;
    for (let k = top; k >= 0; k--) { const d = k * 5, w = (2.2 + 1.8 * (1 - k / top)) * big, wob = Math.sin(k * 0.6 + s) * 3 * (k / 34); rows.push(Array.from({ length: 5 }, (_, i) => { const o = (i / 2 - 1) * w + wob, x = px + nx * d + q.tx * o, z = pz + nz * d + q.tz * o; return [x, ground(x, z) + (big > 1 ? 1.8 : 0.45) + (i % 4 ? 0.35 * big : -0.3), z]; })); }
    env.fall(rows, big > 1 ? 'storm' : 'brooks');
    taken.push([px, pz, 12], [px + nx * 25, pz + nz * 25, 10], [px + nx * 50, pz + nz * 50, 9], [px + nx * 80, pz + nz * 80, 9], [px + nx * 110, pz + nz * 110, 9]);
    if (big > 1) for (let d = 10; d < 230; d += 12) taken.push([px + nx * d, pz + nz * d, 5 + big * 3]);
    return [px, ground(px, pz) + 0.35, pz];
  });
  for (const [x, y, z] of brooks) { const m = new THREE.Mesh(new THREE.CircleGeometry(5.5, 18).rotateX(-Math.PI / 2).translate(x, y, z), new THREE.MeshStandardMaterial({ color: 0x4a8a94, roughness: 0.08, metalness: 0.2 })); m.receiveShadow = true; scene.add(m); }
  const steep = (x, z) => Math.hypot(ground(x + 4, z) - ground(x - 4, z), ground(x, z + 4) - ground(x, z - 4)) / 8;
  const pines = scatter(Math.round(1400 * density), rand, [-560, 620, -640, 640], (x, z) => {
    if (Math.abs(z) < 168 || !free(x, z, 9) || !clearPipes(x, z)) return null;
    const clump = Math.sin(x * 0.021 + 1.3) * Math.sin(z * 0.027 + x * 0.008); if (clump < -0.15 + rand() * 0.3) return null;
    const y = ground(x, z); if (y > 235 || steep(x, z) > 0.85) return null;
    return { x, y: y - 0.4, z, ry: rand() * 6.3, s: 0.8 + rand() * 0.9 };
  });
  scene.add(instanced(pineGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }), pines));
  const leafy = scatter(Math.round(330 * density), rand, [-520, 700, -210, 230], (x, z) => {
    const d = Math.abs(z - riverZ(x)); if (!free(x, z, 6) || d < 36) return null;
    if (x < 260 && d > 55 && rand() < 0.62) return null;
    const y = ground(x, z); if (y < 1.7 || steep(x, z) > 0.45) return null;
    return { x, y: y - 0.3, z, ry: rand() * 6.3, s: 0.75 + rand() * 0.75 };
  });
  scene.add(instanced(leafGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }), leafy));
  const stone = colored(new THREE.IcosahedronGeometry(1, 1), 0x8e8a80, 0xb4aea0);
  const stones = scatter(Math.round(260 * density), rand, [-500, 420, -70, 220], (x, z) => {
    const y = ground(x, z); if (y > 0.8 || y < -5.6 || off(x, z) < 2.5) return null;
    return { x, y, z, ry: rand() * 6, rx: rand(), sx: 0.4 + rand() * 1.5, sy: 0.3 + rand() * 0.8, sz: 0.4 + rand() * 1.4 };
  });
  scene.add(instanced(stone, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }), stones, { receive: true }));

  // --- by the road: level posts, warning boards, siren towers, the festival ------------------------------------
  env.sirens = []; env.warn = [];
  {
    const p = [], posts = [];
    // red-and-white level posts where the road floods, a metre a band
    for (const [a, b] of [[1410, 1590], [200, 420]]) for (let s = a; s <= b; s += 30) for (const sd of [-1, 1]) posts.push(V(s, sd * (hw + 1.9)));
    for (const q of posts) for (let k = 0; k < 4; k++) p.push(box(0.34, 0.8, 0.34, k % 2 ? 0xf4f0e6 : 0xd02a20, q.x, q.y + 0.4 + k * 0.8, q.z));
    for (const [s, l] of [[150, 14], [400, -15], [905, 15], [1290, -15], [1770, 15], [4180, -15], [2560, 17], [3120, -17]]) {
      const q = V(s, l), y = Math.min(q.y, ground(q.x, q.z) ?? q.y) - 1, h = q.y + 11 - y;
      p.push(tube(0.42, 0.28, h, 0x5c666c, q.x, y + h / 2, q.z, 8), box(1.6, 0.3, 1.6, 0x4a5258, q.x, y + h, q.z));
      for (let k = 0; k < 4; k++) p.push(colored(new THREE.CylinderGeometry(0.75, 0.2, 1.5, 10, 1, true).rotateX(Math.PI / 2).translate(0, 0, 1).rotateY((k * Math.PI) / 2).translate(q.x, y + h - 1, q.z), 0xe0a820));
      env.sirens.push({ x: q.x, y: y + h + 0.6, z: q.z });
    }
    // boards before the two dips
    for (const [s, l] of [[1335, 14.5], [1335, -14.5], [120, 14.5], [120, -14.5]]) {
      const q = V(s, l); p.push(turn(merge([box(0.3, 7, 0.3, 0x4a5258, -2.2, 2.5, 0), box(0.3, 7, 0.3, 0x4a5258, 2.2, 2.5, 0), box(6, 3, 0.24, 0x23282c, 0, 5.4, 0)]), q.heading, q.x, q.y, q.z));
      env.warn.push({ x: q.x, y: q.y + 7.3, z: q.z, h: q.heading, s });
      env.board('FLOOD', s - 0.2, l, 5.4, 5.6, 2.6, { w: 512, bg: '#f2b41c', fg: '#1a1a1a', font: '900 158px Bahnschrift, "Segoe UI", sans-serif' });
    }
    // the town is having its fete: a banner over the road, bunting along it
    for (const sd of [-1, 1]) { const q = V(238, sd * 12.6); p.push(tube(0.3, 0.24, 13, 0xe8e0d0, q.x, q.y + 5, q.z, 8)); }
    put(p);
    env.board('100 YEARS WITHOUT A CRACK', 238, 0, 9.4, 24.6, 2.8, { w: 1536, bg: '#b8232a', fg: '#fff6e0', font: '900 96px Bahnschrift, "Segoe UI", sans-serif' });
    env.board('DAYS SINCE LAST LEAK: 0', 905, 17.5, 4.6, 10, 2.4, { bg: '#f4efe2', fg: '#22303a', font: '900 70px Bahnschrift, "Segoe UI", sans-serif' });
    const flags = [], COL = [0xd8323a, 0xf4c430, 0x2f7fc4, 0xf6f0e2, 0x3f9a54];
    for (let s = 20; s < 400; s += 38) if (Math.abs(s - 238) > 20) for (let k = 0; k <= 22; k++) { const f = k / 11 - 1, q = V(s + f * 3, f * 13), g = new THREE.BufferGeometry(), y = q.y + 8.4 + f * f * 2.6; g.setAttribute('position', new THREE.Float32BufferAttribute([q.x + q.rx * 0.45, y, q.z + q.rz * 0.45, q.x - q.rx * 0.45, y, q.z - q.rz * 0.45, q.x, y - 1.1, q.z], 3)); g.computeVertexNormals(); flags.push(colored(g, COL[k % 5])); }
    const fm = mesh(merge(flags), new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 }), scene, false);
    fm.receiveShadow = false;
    const poles = []; for (let s = 20; s < 400; s += 38) if (Math.abs(s - 238) > 20) for (const sd of [-1, 1]) { const q = V(s + sd * 3, sd * 13); poles.push({ x: q.x, y: q.y + 4.5, z: q.z }); }
    scene.add(instanced(tube(0.16, 0.12, 14, 0xe8e0d0, 0, 0, 0, 6), vc, poles));
  }

  return {
    houses: spots, vc, steel, glass, free, off, low, bright,
    update(dt, time, { state }) {
      // lamps come on in the windows and on the crest as it darkens
      glass.emissiveIntensity = 0.08 + 1.5 * state.gloom;
      env.crestGlow.material.color.setRGB(1.0 + 2.4 * state.gloom, 0.86 + 1.9 * state.gloom, 0.62 + 1.1 * state.gloom);
      env.bridgeT.value = state.tBridge < 0 ? 0 : state.tBridge;
    },
  };
}
