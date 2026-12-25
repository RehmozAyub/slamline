// What moves in DAM BREAK. Everything is worked out from the clock and from how long the sluices have
// been open (t2) and the dam broken (tb), so a new race puts all of it back where it was: the town's
// people run for the roofs, cows and tractor for higher ground, whatever is loose floats off, the
// covered bridge goes with the wave, a helicopter lifts people off the church.
import * as THREE from 'three';
import { colored, merge, scatter } from '../scenery.js';
import { DAM, LEVEL, riverZ } from './dam.data.js';
import { smooth, spray, waveX, frontAt, WAVE_SPEED, FROM } from './damWater.js';
import { box, tube, HOUSE_RIDGE, CHURCH, MILL, COVERED } from './damTown.js';

const O = new THREE.Object3D();
O.rotation.order = 'YXZ';
// a set of like things, placed anew each frame: set(i, x, y, z, ry, rx, rz, s)
function crowd(scene, geo, mat, n, cast = true) {
  const m = new THREE.InstancedMesh(geo, mat, n);
  m.castShadow = cast; m.frustumCulled = false;
  scene.add(m);
  m.set = (i, x, y, z, ry = 0, rx = 0, rz = 0, s = 1) => { O.position.set(x, y, z); O.rotation.set(rx, ry, rz); O.scale.setScalar(s); O.updateMatrix(); m.setMatrixAt(i, O.matrix); };
  return m;
}
const lerp = (a, b, t) => a + (b - a) * t;

const personGeo = () => merge([box(0.46, 0.8, 0.3, 0xffffff, 0, 1.15, 0), box(0.2, 0.8, 0.24, 0x3a4252, -0.13, 0.4, 0), box(0.2, 0.8, 0.24, 0x3a4252, 0.13, 0.4, 0), colored(new THREE.SphereGeometry(0.2, 6, 4).translate(0, 1.76, 0), 0xe8b896), ...[-1, 1].map((s) => colored(new THREE.BoxGeometry(0.13, 0.78, 0.13).translate(0, 0.36, 0).rotateZ(-s * 0.35).translate(s * 0.29, 1.45, 0), 0xe8c0a0))]);
const cowGeo = () => merge([box(0.95, 1, 2.1, 0x8a5a38, 0, 1.25, 0), box(0.98, 0.5, 0.7, 0xf0e8da, 0, 1.2, -0.2), box(0.5, 0.55, 0.75, 0x7a4e30, 0, 1.55, 1.35), box(0.42, 0.3, 0.2, 0xe8c8b0, 0, 1.4, 1.75), box(0.95, 0.1, 0.1, 0xe8e0d0, 0, 1.88, 1.25), ...[[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([a, b]) => box(0.2, 0.85, 0.2, 0x6a4428, a * 0.33, 0.42, b * 0.78))]);
const rowboatGeo = () => { const s = new THREE.Shape(); s.moveTo(-0.9, -2.2); s.lineTo(0.9, -2.2); s.quadraticCurveTo(1.15, 0.8, 0, 2.8); s.quadraticCurveTo(-1.15, 0.8, -0.9, -2.2); const hull = (h, c, k, y) => colored(new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }).scale(k, k, 1).rotateX(Math.PI / 2).translate(0, y, 0), c); return merge([hull(0.75, 0xc8402c, 1, 0.55), hull(0.05, 0x6a4a30, 0.86, 0.6), box(1.6, 0.12, 0.4, 0xd8b888, 0, 0.66, -0.6), box(1.5, 0.12, 0.4, 0xd8b888, 0, 0.66, 0.8)]); };
const carGeo = () => merge([box(1.8, 0.7, 3.9, 0xffffff, 0, 0.75, 0), box(1.5, 0.6, 2.1, 0x26323c, 0, 1.35, -0.2), box(1.55, 0.1, 2, 0xffffff, 0, 1.68, -0.2), ...[[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([a, b]) => colored(new THREE.CylinderGeometry(0.36, 0.36, 0.25, 10).rotateZ(Math.PI / 2).translate(a * 0.85, 0.36, b * 1.2), 0x18181a))]);
const duckGeo = () => merge([colored(new THREE.SphereGeometry(0.42, 8, 6).scale(0.8, 0.62, 1.25).translate(0, 0.16, 0), 0xf6f2e6), colored(new THREE.SphereGeometry(0.22, 8, 6).translate(0, 0.58, 0.42), 0x2f7a4a), box(0.16, 0.08, 0.26, 0xf0a020, 0, 0.54, 0.7)]);

function rescueHelicopter() {
  const g = new THREE.Group(), vc = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.3 });
  const body = new THREE.Mesh(merge([
    colored(new THREE.SphereGeometry(1.7, 14, 10).scale(1, 1, 1.8), 0xf05a1e), box(3.1, 0.5, 3.6, 0xf8f4ea, 0, -0.1, 0), colored(new THREE.CylinderGeometry(0.24, 0.62, 6, 8).rotateX(Math.PI / 2).translate(0, 0.4, -5), 0xf05a1e),
    box(0.18, 2.3, 1.2, 0xf8f4ea, 0, 1.2, -7.8), tube(0.18, 0.16, 1.1, 0x30343a, 0, 2, 0, 6), box(2, 0.9, 1.2, 0x18222c, 0, 0.35, 2.2),
    ...[-1, 1].flatMap((s) => [colored(new THREE.CylinderGeometry(0.09, 0.09, 4.4, 6).rotateX(Math.PI / 2).translate(s * 1.3, -2.1, 0.2), 0x30343a), box(0.12, 1, 0.12, 0x30343a, s * 1.15, -1.6, 1.1), box(0.12, 1, 0.12, 0x30343a, s * 1.15, -1.6, -0.9)]),
  ]), vc);
  const blades = new THREE.Mesh(merge([box(12, 0.07, 0.36, 0x20242a), box(0.36, 0.07, 12, 0x20242a)]), vc), disc = new THREE.Mesh(new THREE.CircleGeometry(6, 26).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xa8b0b8, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide }));
  blades.position.y = 2.6; disc.position.y = 2.62; body.castShadow = true;
  g.add(body, blades, disc);
  return { g, blades };
}

export function damLife(env) {
  const { scene, track, rand, density, ground, level, town, bed, crest, sMid, at } = env, { vc, steel, free, off, houses } = town;
  const hw = track.halfWidth, V = (s, l) => track.pointAt(track.wrapS(s), l, {});
  const F = { y: 0, on: 0 }, float = (x, z, rest, draft = 0) => { const l = level(x, z) - draft; F.y = Math.max(l, rest); F.on = l > rest ? smooth(0, 0.5, l - rest) : 0; return F; };
  const many = (n) => Math.max(3, Math.round(n * (0.4 + 0.6 * density)));

  // --- people: by the road and in the lanes, later on the roofs ----------------------------------------
  const lowHouses = houses.filter((h) => h.z > -126 && h.x < -60), folk = [];
  const roofSpot = (h) => { const along = (rand() - 0.5) * 7, r = h.ry + (h.k % 2 ? Math.PI / 2 : 0); return [h.x + Math.sin(r) * along, h.y + HOUSE_RIDGE * h.sy - 0.1, h.z + Math.cos(r) * along]; };
  const N = many(84);
  for (let i = 0; i < N; i++) {
    let a, sd = 1;
    if (i % 3) { const s = 30 + rand() * 400, l = rand() < 0.62 ? 1 : -1; const p = V(s, l * (hw + 2.4 + rand() * 1.8)); a = [p.x, ground(p.x, p.z), p.z]; sd = p.heading - (l * Math.PI) / 2 + Math.PI; }
    else { const x = -410 + rand() * 320, z = -90 + rand() * 30; a = [x, ground(x, z), z]; sd = rand() * 6.3; }
    // the nearest roof with room; every ninth makes for the church
    const h = lowHouses.reduce((b, q) => { const d = Math.hypot(q.x - a[0], q.z - a[2]) + (q.n || 0) * 22; return !b || d < b.d ? { q, d } : b; }, null);
    if (h && i % 9) { h.q.n = (h.q.n || 0) + 1; folk.push({ a, b: roofSpot(h.q), ry: sd, late: rand() * 3, ph: rand() * 6 }); }
    else { const C = env.church, u = -8 + rand() * 13; folk.push({ a, b: [C.x + Math.sin(C.ry) * u, C.ridge, C.z + Math.cos(C.ry) * u], ry: sd, late: rand() * 2, ph: rand() * 6 }); }
  }
  // (and a few on the wall of the crest and by the farm on the high meadows)
  for (let i = 0; i < many(16); i++) { const p = V(1900 + rand() * 500, (hw + 2.6) * (rand() < 0.5 ? 1 : -1)), a = [p.x, ground(p.x, p.z), p.z]; folk.push({ a, b: a, ry: p.heading + Math.PI, late: 0, ph: rand() * 6 }); }
  for (const p of folk) p.early = p.b !== p.a && LEVEL[1](p.a[0]) > p.a[1] + 0.2; // (these get wet feet on lap 2 already)
  const people = crowd(scene, personGeo(), vc, folk.length, false), shirts = [0xf0f0f0, 0xe85a4a, 0x5aa0e8, 0xf4c84a, 0x6ac07a, 0xc88ae0, 0xf09a5a], c3 = new THREE.Color();
  folk.forEach((p, i) => people.setColorAt(i, c3.set(shirts[i % shirts.length])));

  // --- cows: grazing, then up the slope in a line ---------------------------------------------------------
  const herd = [];
  for (const [box4, n, dz] of [[[-160, 110, -206, -178], 12, -52], [[-190, 40, 268, 330], 12, 22], [[110, 170, 230, 330], 6, 26]]) for (const q of scatter(many(n), rand, box4, (x, z) => (free(x, z, 7) ? { x, z } : null))) {
    let k = 1; while (k > 0 && !free(q.x + 14 * k, q.z + dz * k, 6)) k -= 0.25;
    herd.push({ ...q, bx: q.x + 14 * Math.max(0, k), bz: q.z + dz * Math.max(0, k), y: ground(q.x, q.z), by: ground(q.x + 14 * Math.max(0, k), q.z + dz * Math.max(0, k)), ry: rand() * 6.3, late: rand() * 9, ph: rand() * 6 });
  }
  const cows = crowd(scene, cowGeo(), vc, herd.length, false);

  // --- the tractor, round its field; to higher ground when the sirens go -------------------------------------
  const tractor = new THREE.Group(), wheels = [];
  tractor.add(new THREE.Mesh(merge([box(1.5, 1.3, 3.4, 0x2f8a3a, 0, 1.6, 0.8), box(1.9, 0.25, 1.9, 0x2f8a3a, 0, 3.4, -0.9), box(1.6, 1.4, 1.5, 0x26323c, 0, 2.6, -0.9), tube(0.1, 0.1, 1.5, 0x30343a, 0.5, 2.9, 1.8, 6), box(2.6, 0.3, 4.4, 0x8a5a30, 0, 1.2, -5), box(2.3, 1.6, 3.9, 0xd8b848, 0, 2.1, -5)]), vc));
  for (const [x, y, z, r] of [[-1.1, 1, -0.9, 1], [1.1, 1, -0.9, 1], [-0.95, 0.6, 1.9, 0.6], [0.95, 0.6, 1.9, 0.6], [-1.4, 0.55, -5.4, 0.55], [1.4, 0.55, -5.4, 0.55]]) { const w = new THREE.Mesh(merge([colored(new THREE.CylinderGeometry(r, r, 0.45, 14).rotateZ(Math.PI / 2), 0x1a1a1c), colored(new THREE.CylinderGeometry(r * 0.5, r * 0.5, 0.48, 8).rotateZ(Math.PI / 2), 0xe8c030)]), vc); w.position.set(x, y, z); tractor.add(w); wheels.push(w); }
  scene.add(tractor);
  const drive = (t, t2, out) => { const k = smooth(0, 14, t2), a = t * 0.16; out[0] = lerp(66 + Math.cos(a) * 46, 40, k); out[1] = lerp(-74 + Math.sin(a) * 15, -128, k); return out; }, D0 = [0, 0], D1 = [0, 0], CP = [0, 0, 0], SP = [0, 0, 0];

  // --- loose things: in the river (they come out of the spillway's mist and pass) and lying about ----------------
  const wood = [box(1, 1, 1, 0x9a6a3c), box(1.06, 0.14, 1.06, 0x6a4424, 0, 0.4, 0), box(1.06, 0.14, 1.06, 0x6a4424, 0, -0.4, 0)];
  const KINDS = [
    merge([tube(0.55, 0.55, 1.5, 0x2f6fb0, 0, 0, 0, 12), tube(0.6, 0.6, 0.12, 0xf0f0f0, 0, 0.35, 0, 12), tube(0.6, 0.6, 0.12, 0xf0f0f0, 0, -0.35, 0, 12)]).rotateZ(Math.PI / 2), merge(wood).scale(1.5, 1.5, 1.5),
    merge([colored(new THREE.CylinderGeometry(0.42, 0.5, 8, 8).rotateX(Math.PI / 2), 0x6a4a30), colored(new THREE.CylinderGeometry(0.14, 0.2, 1.8, 5).rotateZ(1).translate(0.8, 0.5, 1), 0x6a4a30)]), colored(new THREE.CylinderGeometry(1, 1, 1.5, 14).rotateZ(Math.PI / 2), 0xd8b84a),
    merge([box(1.9, 3.2, 1.9, 0x8a5a34, 0, 0.6, 0), box(2.3, 0.2, 2.5, 0x5a3a24, 0, 2.3, 0), box(1.2, 2.3, 0.1, 0x6a4024, 0, 0.5, 0.98), box(0.3, 0.3, 0.12, 0x1a1a1a, 0, 1.3, 1)]), // (somebody's privy)
  ];
  const drifters = KINDS.map((g, k) => { const n = [8, 7, 7, 6, 1][k], m = crowd(scene, g, vc, n); m.list = Array.from({ length: n }, () => ({ off: (rand() - 0.5) * 34, from: rand(), v: 7 + rand() * 3, ph: rand() * 6, spin: (rand() - 0.5) * 0.5 })); return m; });
  // what the wave tears along: whole trees, sheds, boats, cars, tumbling in its face and behind it
  const tree = merge([tube(0.5, 0.3, 9, 0x5a4630, 0, 0, 0, 6), ...[[0, 5.4, 0, 2.6], [1.4, 4.2, 0.8, 1.9], [-1.4, 4.6, -0.7, 2]].map(([x, y, z, r]) => colored(new THREE.IcosahedronGeometry(r, 0).translate(x, y, z), 0x3c5a26, 0x6f8a3c)), ...[0, 1, 2].map((k) => box(0.24, 2.4, 0.24, 0x4a3826).rotateZ(1.1).rotateY(k * 2.1).translate(Math.cos(k * 2.1) * -1, -4.6, Math.sin(k * 2.1)))]).rotateX(Math.PI / 2);
  const shed = merge([box(4.4, 3.4, 5.4, 0x8a5a34, 0, 0, 0), ...[-1, 1].map((s) => colored(new THREE.BoxGeometry(3.2, 0.25, 6.2).rotateZ(-s * 0.6).translate(s * 1.3, 2.4, 0), 0x7a3a2a)), box(1.4, 2.4, 0.1, 0x4a2e18, 0, -0.4, 2.74)]);
  const torn = [[tree, 18], [shed, 9], [rowboatGeo().scale(1.35, 1.35, 1.35), 9], [carGeo().scale(1.15, 1.15, 1.15), 12]].map(([g, n], k) => { const m = crowd(scene, g, vc, many(n), false); m.list = Array.from({ length: m.count }, (_, i) => ({ z: ((i + rand()) / m.count * 2 - 1) * 74, lag: rand() < 0.55 ? -3 + rand() * 9 : 10 + rand() * 90, ph: rand() * 6.3, v: 0.6 + rand() * 1.1 })); if (k === 3) m.list.forEach((_, i) => m.setColorAt(i, new THREE.Color([0xd8e0e8, 0xd84a3a, 0x3a6aa8, 0xe8c860][i % 4]))); return m; });
  // (a camp site in the meadow by the south road)
  const vanGeo = merge([box(2.4, 2.2, 5.2, 0xf4f0e6, 0, 1.6, 0), box(2.46, 0.5, 5.26, 0xffffff, 0, 1.2, 0), box(2.5, 0.8, 1.6, 0x2c3a48, 0, 2, 0.8), box(0.14, 0.14, 1.6, 0x4a5258, 0, 0.7, 3.2), ...[-1, 1].map((s) => colored(new THREE.CylinderGeometry(0.4, 0.4, 0.3, 10).rotateZ(Math.PI / 2).translate(s * 1.1, 0.4, -0.2), 0x1a1a1c))]);
  const RUN = 1500;
  const rests = [], rest = (kind, x, z, ry, lift, draft, go = 0) => { if (off(x, z) > 3) rests.push({ kind, x, z, ry, y: ground(x, z) + lift, lift, draft: draft - lift, go, ph: rand() * 6 }); };
  for (let i = 0; i < 4; i++) rest(0, -292 + i * 15, riverZ(-292 + i * 15) - 21 - rand() * 2, 1.5 + rand() * 0.4, 0.1, 0.25, 6);
  rest(0, -74, 142, 0.7, 0.1, 0.25, 8); rest(0, -196, 128, 2.2, 0.1, 0.25, 8);
  for (let i = 0; i < 14; i++) { const h = houses[(i * 7) % houses.length], d = 7.4, x = h.x + Math.cos(h.ry) * d + Math.sin(h.ry) * 4, z = h.z - Math.sin(h.ry) * d + Math.cos(h.ry) * 4; if (!houses.some((q) => q !== h && Math.hypot(q.x - x, q.z - z) < 7.5)) rest(1, x, z, h.ry, 0, 0.75, 10); }
  for (let i = 0; i < 16; i++) { const x = -20 + rand() * 180, z = i % 2 ? 72 + rand() * 40 : -100 + rand() * 40; if (free(x, z, 6)) rest(2, x, z, rand() * 3, 0.95, 0.4, 22); }
  for (const [x0, x1, z0, z1, n] of [[-40, 170, 88, 128, 16], [-20, 190, -122, -84, 12]]) for (let i = 0; i < n; i++) { const x = x0 + ((x1 - x0) * (i + 0.5)) / n, z = z0 + (z1 - z0) * (i % 2 ? 0.2 : 0.85) + rand() * 5; if (free(x, z, 6)) rest(3, x, z, 0.4 * (rand() - 0.5) + (i % 2 ? 1.4 : -1.6), 0, 0.85, 5 + rand() * 9); }
  for (const [s, l] of [[1375, -19], [1430, -20], [1500, -21], [1290, -24], [4340, 24], [4395, 22], [30, -24], [95, -23], [4235, 26]]) { const p = V(s, l); rest(4, p.x, p.z, p.heading + rand(), 0.6, 0.35, 7); }
  const restMesh = [[rowboatGeo(), vc], [carGeo(), vc], [KINDS[3], vc], [vanGeo, vc], [merge([0, 1, 2].map((k) => colored(new THREE.CylinderGeometry(0.5, 0.56, 9, 8).rotateX(Math.PI / 2).translate((k - 1) * 1.1, (k % 2) * 0.1, 0), k % 2 ? 0x7a5530 : 0x8a6238)).concat([box(3.6, 0.2, 0.4, 0x4a3826, 0, 0.55, 2.6), box(3.6, 0.2, 0.4, 0x4a3826, 0, 0.55, -2.6)])), vc]].map(([g, m], k) => { const list = rests.filter((r) => r.kind === k), q = crowd(scene, g, m, Math.max(1, list.length), k < 2); q.list = list; if (!list.length) q.visible = false; if (k === 3) list.forEach((_, i) => q.setColorAt(i, c3.set([0xffffff, 0xf4e0a8, 0xb8dcd4, 0xf4c0b0][i % 4])));
    if (k === 1) list.forEach((_, i) => q.setColorAt(i, c3.set([0xd8e0e8, 0xd84a3a, 0x3a6aa8, 0xe8c860, 0x4a8a5a][i % 5]))); return q; });

  // --- ducks: two families, wherever the water is ---------------------------------------------------------------
  const ducks = crowd(scene, duckGeo(), vc, 14, false);

  // --- the covered bridge: goes with the wave ----------------------------------------------------------------------
  const cb = new THREE.Group(), zb = riverZ(COVERED), parts = [];
  {
    const L = 74, w = 0x7a4a28, d = 0x5a3820;
    parts.push(box(6.4, 0.6, L, d, 0, 0, 0), box(7.2, 0.3, L, 0x8a5a34, 0, 5, 0));
    for (const s of [-1, 1]) { parts.push(box(0.25, 1.6, L, w, s * 3.1, 1.1, 0), box(0.25, 1, L, w, s * 3.1, 4.3, 0), colored(new THREE.BoxGeometry(5, 0.3, L + 2.4).rotateZ(-s * 0.62).translate(s * 2, 6.6, 0), 0x6a3a2c)); for (let z = -L / 2; z <= L / 2; z += L / 10) parts.push(box(0.4, 4.8, 0.4, d, s * 3.1, 2.4, z)); }
    const m = new THREE.Mesh(merge(parts), vc); m.castShadow = m.receiveShadow = true; cb.add(m); scene.add(cb);
    const still = [-1, 1].map((s) => box(9, 9, 5, 0x9a9486, COVERED, 0.1, zb + s * 34)).concat([-1, 1].map((s) => box(7, 9.4, 2.4, 0x9a9486, COVERED, -0.4, zb + s * 12)));
    const st = new THREE.Mesh(merge(still), vc); st.receiveShadow = true; scene.add(st);
  }

  // --- the mill and its wheel ----------------------------------------------------------------------------------------
  const wheel = new THREE.Group();
  {
    const [x, z] = MILL, y = town.low(x, z, 5), p = [box(10, 9, 9, 0xb8ad98, x, y + 2.4, z), box(10.4, 3.4, 9.4, 0x6a4628, x, y + 8.4, z), ...[-1, 1].map((s) => colored(new THREE.BoxGeometry(12, 0.35, 7).rotateX(s * 0.72).translate(x, y + 12, z + s * 2.5), 0x5c4a44)), box(1.4, 2.4, 0.3, 0x4a2e18, x, y + 1.5, z - 4.6), box(1.2, 0.5, 26, 0x7a5636, x - 7.6, y + 5.6, z - 6), ...[0, 1, 2].map((k) => box(0.4, 9, 0.4, 0x5a3c22, x - 7.6, y + 1.2, z - 17 + k * 9))];
    const m = new THREE.Mesh(merge(p), vc); m.castShadow = m.receiveShadow = true; scene.add(m);
    const R = 5, q = [];
    for (let k = 0; k < 12; k++) for (const g of [box(1.7, 0.18, 1.3, 0x6a4424, 0, 0, R - 0.5), box(0.2, 0.24, R, 0x7a5230, 0.7, 0, R / 2), box(0.2, 0.24, R, 0x7a5230, -0.7, 0, R / 2)]) q.push(g.rotateX((k / 12) * Math.PI * 2));
    for (const s of [-1, 1]) q.push(colored(new THREE.TorusGeometry(R - 0.3, 0.16, 5, 28).rotateY(Math.PI / 2).translate(s * 0.75, 0, 0), 0x5a3a20));
    const wm = new THREE.Mesh(merge(q), vc); wm.castShadow = true; wheel.add(wm); wheel.position.set(x - 7.4, y + 0.9, z + 5); scene.add(wheel);
  }

  // --- the cable car, over the start and up the southern mountain -------------------------------------------------------
  const wire = { a: [52, 0, -206], b: [96, 0, 505] }, cabins = [];
  {
    wire.a[1] = ground(wire.a[0], wire.a[2]) + 26; wire.b[1] = ground(wire.b[0], wire.b[2]) + 9;
    const seg = [], p = [];
    for (const o of [-3.4, 3.4]) { let last = null; for (let i = 0; i <= 40; i++) { const q = cableAt(i / 40, o); if (last) seg.push(...last, ...q); last = q; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3)); scene.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x20262a })));
    for (const [e, h] of [[wire.a, 30], [wire.b, 14]]) { const y = ground(e[0], e[2]); p.push(box(14, 6, 10, 0xcfc6b2, e[0], y + 2.4, e[2]), box(15, 0.7, 12, 0x7a3a2a, e[0], y + 5.8, e[2])); for (const s of [-1, 1]) p.push(box(0.9, h, 0.9, 0x5c666c, e[0] + s * 4.6, y + h / 2 - 2, e[2])); p.push(box(11, 0.9, 1, 0x5c666c, e[0], e[1] + 0.4, e[2])); }
    const m = new THREE.Mesh(merge(p), vc); m.castShadow = true; scene.add(m);
    for (const s of [-1, 1]) { const c = new THREE.Group(), k = new THREE.Mesh(merge([box(3.2, 2.8, 4.6, s > 0 ? 0xd8323a : 0x2f7fc4, 0, -5.6, 0), box(3.26, 1.1, 4.66, 0x20303c, 0, -5.1, 0), box(0.2, 4, 0.2, 0x3a4248, 0, -2.2, 0), box(0.6, 0.5, 2, 0x3a4248, 0, 0, 0)]), vc); k.castShadow = true; c.add(k); scene.add(c); cabins.push({ c, s }); }
  }
  function cableAt(t, o, out = []) { const { a, b } = wire; out[0] = lerp(a[0], b[0], t) + o; out[1] = lerp(a[1], b[1], t) - 18 * 4 * t * (1 - t); out[2] = lerp(a[2], b[2], t); return out; }

  // --- sirens, warning lamps ------------------------------------------------------------------------------------------------
  const lampMat = new THREE.MeshBasicMaterial({ color: 0x55210c }), amber = new THREE.MeshBasicMaterial({ color: 0x5a3c08 });
  const lampList = env.sirens, lamps = crowd(scene, new THREE.CylinderGeometry(0.42, 0.5, 0.9, 10), lampMat, lampList.length, false);
  lampList.forEach((q, i) => lamps.set(i, q.x, q.y, q.z));
  const beamGeo = new THREE.ConeGeometry(2.6, 15, 14, 1, true).translate(0, -7.5, 0).rotateX(-Math.PI / 2), beamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uK: { value: 0 } },
    vertexShader: 'varying float vL; void main() { vL = abs(position.z) / 15.0; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uK; varying float vL; void main() { gl_FragColor = vec4(vec3(1.0, 0.34, 0.06) * uK * pow(1.0 - vL, 2.0) * 0.55, 1.0); }',
  });
  const beams = crowd(scene, beamGeo, beamMat, lampList.length * 2, false);
  const warn = crowd(scene, new THREE.SphereGeometry(0.42, 10, 8), amber, env.warn.length * 2, false);
  env.warn.forEach((q, i) => { for (const k of [0, 1]) { const o = (k - 0.5) * 4.4; warn.set(i * 2 + k, q.x + Math.cos(q.h) * o, q.y, q.z - Math.sin(q.h) * o); } });

  // --- sparks at the switchyard and the pylons, a rainbow over the spillway ----------------------------------------------------
  const sparks = [env.yard, env.pylons[3], env.pylons[1]].map((p) => { const s = spray([{ x: p.x, y: p.y, z: p.z, r: 1.4, up: 10, n: 70, size: 0.42 }], rand, 0xffffff); s.u.uColor.value.setRGB(9, 5.4, 1.6); s.pts.material.blending = THREE.AdditiveBlending; scene.add(s.pts); return s; });
  const bow = new THREE.Mesh(new THREE.RingGeometry(26, 32, 60, 1, 0.12, Math.PI - 0.24), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uK: { value: 0 } },
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uK; varying vec2 vP; void main() { float t = (length(vP) - 26.0) / 6.0; vec3 c = clamp(vec3(abs(t * 6.0 - 6.0 + 3.0) - 1.0, 2.0 - abs((1.0 - t) * 6.0 - 2.0), 2.0 - abs((1.0 - t) * 6.0 - 4.0)), 0.0, 1.0); if (t > 0.5) c.r = 1.0; gl_FragColor = vec4(c, uK * smoothstep(0.0, 0.3, t) * smoothstep(1.0, 0.7, t) * smoothstep(0.0, 14.0, vP.y)); }',
  }));
  bow.position.set(-560, -2, 0); bow.rotation.y = Math.PI / 2; bow.renderOrder = 5; scene.add(bow);

  // --- birds over the lake, sails on it --------------------------------------------------------------------------------------------
  const wing = new THREE.BufferGeometry();
  wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.7, 1.1, 0.25, 0.1, 0, 0, -0.5, 1.1, 0.25, 0.1, 2.5, 0, -0.3, 1.1, 0.25, -0.35, 0, 0, 0.7, 0, 0, -0.5, -1.1, 0.25, 0.1, -1.1, 0.25, 0.1, -1.1, 0.25, -0.35, -2.5, 0, -0.3], 3)); wing.computeVertexNormals();
  const birds = crowd(scene, wing, new THREE.MeshStandardMaterial({ color: 0xf4f4f0, side: THREE.DoubleSide, roughness: 0.9 }), 18, false);
  const boats = crowd(scene, merge([colored(new THREE.ConeGeometry(1.3, 7, 4).rotateX(Math.PI / 2).scale(1, 0.5, 1).translate(0, 0.4, 0), 0xf4f0e8), tube(0.09, 0.07, 9, 0xc8b08a, 0, 4.8, 0.3, 5), colored(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 1.4, 0.1, 0, 9, 0.2, 0, 1.4, -3.4, 0, 1.4, 0.5, 0, 8, 0.5, 0, 1.3, 3], 3)), 0xffffff)]), Object.assign(vc.clone(), { side: THREE.DoubleSide }), 6);
  const sails = [[-18, -40, 0], [60, -90, 1], [-90, -130, 2], [130, -150, 3], [-150, -70, 4], [30, -210, 5]];

  // --- the helicopter, a winch under it --------------------------------------------------------------------------------------------------
  const heli = rescueHelicopter(), rope = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 5).translate(0, -0.5, 0), new THREE.MeshBasicMaterial({ color: 0x202428 })), saved = new THREE.Mesh(personGeo(), vc);
  scene.add(heli.g, rope, saved);
  const hover = [env.church.x, env.church.ridge + 24, env.church.z + 2];

  let crossed = new WeakMap();
  return {
    reset() { crossed = new WeakMap(); },
    // (the map's own deeds: maps/dam.data.js, objectives)
    deed(v) {
      const f = env.flood;
      if (v.wrecked) return null;
      if (v.onSC) return v.sc === bed && f.t2 < 0 && v.scU > v.sc.path.length * 0.6 ? 'riverbed' : null;
      if (v.air && v.trick && crest.on && Math.abs(track.deltaS(sMid, v.s)) < DAM.gap / 2 + 12) return 'breachtrick';
      // eastward along the south bank, from behind the wave to in front of it
      if (f.t3 < 0 || v.s < 860 || v.s > 1660) return null;
      const was = crossed.get(v) || crossed.set(v, [0, 0, 0]).get(v); // per wave: 1 = it is ahead
      let won = false;
      env.waves.forEach((w, i) => { if (w.up < 0.05) was[i] = 0; else if (v.x < w.x) was[i] = 1; else if (was[i] && v.x > w.x + 6) { was[i] = 0; won = true; } });
      if (won) return 'outrun';
      return null;
    },
    update(dt, time, camera, focus, { flood, tb, state, light, lakeY, waves }) {
      const t2 = flood.t2, t3 = flood.t3, broke = state.tBreak, fx = waveX(t3), g3 = (x) => smooth(0, 26, fx - x);
      // people: cheering, then up to the roofs, waving for help
      people.visible = !focus || (focus.y < 60 && focus.x < 120 && focus.z < 90); // (too small to see from the slopes, the south bank and the far end)
      if (people.visible) folk.forEach((p, i) => {
        const u = Math.max(0, Math.min(1, ((p.early ? t2 : broke) - p.late * 0.6) / 4.6)), run = smooth(0, 0.62, u), climb = smooth(0.6, 1, u), x = lerp(p.a[0], p.b[0], run), z = lerp(p.a[2], p.b[2], run);
        const near = focus && Math.abs(p.a[0] - focus.x) < 60 && Math.abs(p.a[2] - focus.z) < 60, hop = (u > 0 && u < 1 ? 0.22 : near || u >= 1 ? 0.3 : 0.05) * Math.abs(Math.sin(time * (near ? 9 : 5) + p.ph));
        const y = u > 0 && u < 1 && p.b !== p.a ? lerp(Math.max(p.a[1], lerp(p.a[1], ground(x, z) ?? p.a[1], run)), p.b[1], climb) : u >= 1 ? p.b[1] : p.a[1];
        people.set(i, x, y + hop, z, u > 0 && u < 1 ? Math.atan2(p.b[0] - p.a[0], p.b[2] - p.a[2]) : p.ry, 0, Math.sin(time * 4 + p.ph) * 0.1);
      });
      people.instanceMatrix.needsUpdate = true;
      herd.forEach((c, i) => {
        const u = t2 < 0 ? 0 : smooth(0, 1, (t2 - c.late) / 22), walk = u > 0 && u < 1, x = lerp(c.x, c.bx, u), z = lerp(c.z, c.bz, u);
        cows.set(i, x, (walk ? ground(x, z) : u ? c.by : c.y) + (walk ? Math.abs(Math.sin(time * 5 + c.ph)) * 0.12 : 0), z, walk ? Math.atan2(c.bx - c.x, c.bz - c.z) : c.ry + Math.sin(time * 0.13 + c.ph) * 0.5, walk ? 0 : Math.max(0, Math.sin(time * 0.4 + c.ph)) * 0.1, 0, 1.15);
      });
      cows.instanceMatrix.needsUpdate = true;
      drive(time, t2, D0); drive(time + 0.12, t2 < 0 ? t2 : t2 + 0.12, D1);
      const tx = D0[0], tz = D0[1], nx = D1[0], nz = D1[1], mv = Math.hypot(nx - tx, nz - tz) / 0.12;
      tractor.position.set(tx, ground(tx, tz), tz);
      if (mv > 0.05 && t2 < 13) tractor.rotation.y = Math.atan2(nx - tx, nz - tz);
      for (const w of wheels) w.rotation.x += mv * dt;

      // the river's freight: only while there is a flood to carry it
      for (const m of drifters) {
        m.visible = t2 > 0;
        if (!m.visible) continue;
        m.list.forEach((d, i) => {
          const way = d.v * t2 + (t3 > 0 ? 7 * t3 : 0) - d.from * RUN * 0.55, x = -600 + (((way % RUN) + RUN) % RUN), z = riverZ(x) + d.off * (0.5 + 0.5 * smooth(-600, -480, x));
          if (way < 0) { m.set(i, x, -60, z); return; }
          m.set(i, x, level(x, z) - 0.1 + Math.sin(time * 1.7 + d.ph) * 0.2, z, d.ph + time * d.spin, Math.sin(time * 1.3 + d.ph) * 0.2, Math.sin(time * 1.1 + d.ph * 2) * 0.18);
        });
        m.instanceMatrix.needsUpdate = true;
      }
      for (const m of torn) {
        m.visible = waves.some((w) => w.up > 0.01);
        if (m.visible) { m.list.forEach((d, i) => { const q = waves[i % 3], top = d.lag < 9, x = q.x - d.lag - (top ? 0 : q.t * d.v * 2.4), z = q.z + d.z, w = top ? 1 : 0.16, y = level(x, z) + (top ? frontAt(d.z) * q.up * (0.55 + 0.4 * Math.sin(time * 1.9 * d.v + d.ph)) : 0.4); m.set(i, x, q.up > 0.01 ? y : -40, z, d.ph + time * 0.5 * d.v * w, w * (time * d.v + d.ph) + Math.sin(time + d.ph) * 0.2, Math.sin(time * 1.3 + d.ph) * 0.4 * w + 0.1); }); m.instanceMatrix.needsUpdate = true; }
      }
      // what lay about: lifts off where it is, drifts a little way, bobs
      for (const m of restMesh) {
        if (!m.visible) continue;
        m.list.forEach((r, i) => {
          const go = r.go * g3(r.x), x = r.x + go, z = r.z + go * 0.12, a = float(x, z, Math.max(r.y, go > 0 ? ground(x, z) + r.lift : -99), r.draft), s = Math.sin(time * 1.2 + r.ph);
          m.set(i, x, a.y + a.on * s * 0.12, z, r.ry + a.on * 0.3 * Math.sin(time * 0.2 + r.ph) + go * 0.03, a.on * s * 0.07, a.on * Math.cos(time * 0.9 + r.ph) * 0.08);
        });
        m.instanceMatrix.needsUpdate = true;
      }
      for (let i = 0; i < 14; i++) {
        const f = i < 7 ? 0 : 1, k = i % 7, a = time * 0.05 + f * 2.4 - k * 0.022, x0 = [-300, 40][f] + Math.sin(a) * [90, 70][f], z0 = riverZ(x0) + Math.sin(a * 3.1) * 5 - (t2 > 0 ? 22 * flood.wet : 0) - (f ? 0 : 20 * g3(x0)), dir = Math.cos(a) >= 0 ? 1 : -1;
        ducks.set(i, x0, level(x0, z0) + Math.sin(time * 2 + i) * 0.05, z0 + (k ? Math.sin(k * 2.1) * 0.7 : 0), (dir * Math.PI) / 2, 0, 0, k ? 0.72 : 1.35);
      }
      ducks.instanceMatrix.needsUpdate = true;

      // the covered bridge: lifted off its piers as the wave gets there, away downstream, stuck fast by the farm fields
      const hit = t3 < 0 ? 0 : Math.max(0, t3 - (COVERED - 6 - FROM) / WAVE_SPEED), way = 1 - Math.exp(-hit / 9), bx = COVERED + 330 * way;
      if (!hit) { cb.position.set(COVERED, 4.4, zb); cb.rotation.set(0, 0, 0); }
      else { cb.position.set(bx, lerp(4.4, level(bx, riverZ(bx)) - 0.6, smooth(0, 1.2, hit)) + Math.sin(time * 1.1) * 0.25, lerp(zb, riverZ(bx) - 6, smooth(0, 6, hit))); cb.rotation.set(Math.sin(time * 0.7) * 0.03, 1.25 * smooth(0, 9, hit), smooth(0, 1.5, hit) * (0.16 + Math.sin(time * 0.9) * 0.05)); }
      wheel.rotation.x -= dt * (t2 < 0 ? 0.7 : t3 > 0 && fx > MILL[0] ? 4.2 : 1.8);

      for (const { c, s } of cabins) { const t = 0.5 + s * 0.47 * Math.sin(time * 0.045), p = cableAt(t, s * 3.4, CP); c.position.set(p[0], p[1], p[2]); c.rotation.x = Math.sin(time * 1.1 + s) * (0.03 + 0.12 * state.storm); c.rotation.z = Math.sin(time * 0.8 + s * 2) * (0.02 + 0.12 * state.storm); }

      // sirens and lamps
      const alarm = smooth(0, 1.2, t2), blink = Math.sin(time * 7) > 0 ? 1 : 0;
      lampMat.color.setRGB(0.33 + alarm * 5, 0.13 + alarm * 1.3, 0.05); beams.visible = alarm > 0; beamMat.uniforms.uK.value = alarm;
      if (beams.visible) { lampList.forEach((p, i) => { for (const k of [0, 1]) beams.set(i * 2 + k, p.x, p.y, p.z, time * 3.6 + i + k * Math.PI); }); beams.instanceMatrix.needsUpdate = true; }
      amber.color.setRGB(0.35 + alarm * blink * 6, 0.2 + alarm * blink * 3, 0.03);
      sparks.forEach((s, i) => { s.u.uTime.value = time; s.u.uPx.value = innerHeight * 0.9; const w = Math.sin(time * (1.3 + i * 0.4) + i * 2) * Math.sin(time * 0.7 + i); s.u.uAmt.value = i === 0 ? state.gloom * (w > 0.1 ? 1 : 0) : state.storm * (w > 0 ? 1 : 0); });
      bow.material.uniforms.uK.value = 0.26 * (1 - state.gloom) + (t2 >= 0 ? 0.2 * (1 - state.storm) * smooth(1, 5, t2) : 0) * state.gloom;

      for (let i = 0; i < 18; i++) {
        const a = time * (0.16 + (i % 5) * 0.012) + i * 0.7, r = 46 + (i % 6) * 12 + 120 * state.storm, x = -640 + Math.cos(a) * r, z = Math.sin(a) * r * 1.2;
        birds.set(i, x, 112 + (i % 7) * 4 + Math.sin(a * 2.3) * 6 + 20 * state.storm, z, -a, 0, Math.sin(time * 7 + i) * 0.25, 1);
      }
      birds.instanceMatrix.needsUpdate = true;
      sails.forEach(([u, a, i]) => {
        // the nearest one is drawn to the breach and hangs there
        const pull = i ? 0 : smooth(2, 20, tb), p = at(lerp(u, env.B + 14, pull), lerp(a, -21, pull) + Math.sin(time * 0.06 + i) * 9 * (1 - pull), 0, SP);
        boats.set(i, p[0], lakeY - 5.5 * pull + Math.sin(time * 1.1 + i) * 0.12, p[2], i * 1.1 + time * 0.02 * (1 - pull) + pull, 0.3 * pull, Math.sin(time * 0.8 + i) * 0.06 + pull * 0.35);
      });
      boats.instanceMatrix.needsUpdate = true;

      // the helicopter: a wide round over the valley; after the burst it holds over the church and winches
      const k = smooth(1, 11, tb), a = time * 0.16, hx = lerp(-260 + Math.cos(a) * 210, hover[0], k), hz = lerp(Math.sin(a) * 120, hover[2], k), hy = lerp(96, hover[1], k) + Math.sin(time * 0.8) * 1.2;
      heli.g.position.set(hx, hy, hz); heli.g.rotation.set(0.12 * (1 - k), lerp(-a, 1.2 + Math.sin(time * 0.3) * 0.2, k), -0.18 * (1 - k)); heli.blades.rotation.y += dt * 32;
      const cyc = (time * 0.09) % 1, down = 2.5 + 20 * (0.5 + 0.5 * Math.cos(cyc * 6.283)) , out = smooth(0.92, 1, k);
      rope.visible = saved.visible = out > 0;
      rope.position.set(hx + 1.9, hy - 1, hz); rope.scale.y = Math.max(0.1, down * out); saved.position.set(hx + 1.9, hy - 2.2 - down * out - 1.6, hz); saved.rotation.y = time;
    },
  };
}
