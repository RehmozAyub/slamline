// What moves in TOY ROOM: three toy trains going round the room, the wind-up robot striding over the
// road, tin drummers, a spinning top, a marble run, a beach ball that races along, a toy plane, balloons,
// goldfish, a mobile, a clock, an audience of peg people - and THE CAT, which only watches at first. On the
// final lap the light clicks off, everything that can glow glows, a wall of blocks tumbles out of a
// shortcut and the cat starts to hunt (its paw: a shadow on the road first, then the paw, one side stays free).
import * as THREE from 'three';
import { colored, merge, instanced } from '../scenery.js';
import { radialTexture, textTexture } from '../textures.js';
import { Train } from '../train.js';
import * as T from './toyroomProps.js';
import { every } from '../mapSounds.js';

const { COL, part, rbox, ball, rod, limb } = T;
const HUES = [COL.red, COL.yellow, COL.blue, COL.green, COL.orange, COL.purple];
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };

// a train that goes round and round a closed line (Train runs to and fro)
export class RingTrain extends Train {
  constructor(o) {
    super({ ...o, points: [...o.points, o.points[0]] });
    this.units = [{ len: 18, kind: 'loco' }, ...Array.from({ length: 4 }, (_, k) => ({ len: 13.4, kind: k % 2 ? 'coach' : 'wagon' }))];
    this.length = this.units.reduce((a, u) => a + u.len, 0) + this.gap * (this.units.length - 1);
    this.setTime(0);
  }
  wrap(t) { const L = this.lineLength; return ((t % L) + L) % L; }
  setTime(time) { this.time = time; this.dir = 1; this.wait = 0; this.v = this.speed; this.c = this.wrap((time + this.offset) * this.speed); }
  at(t, out = {}) { return super.at(this.wrap(t), out); }
  hits(x, z, margin = 0, tmp = {}) {
    const p = this.project(x, z, tmp), L = this.lineLength, d = Math.abs(((p.t - this.c + L * 1.5) % L) - L / 2);
    return p.d <= this.halfWidth + margin && d < this.length / 2 + margin;
  }
  crossing(tc, w, out = {}, horizon = 12) {
    const L = this.lineLength, front = this.wrap(tc - w - this.c - this.length / 2), over = this.length + 2 * w; // front: how far it still has to go
    out.now = L - front < over;
    out.tIn = out.now ? 0 : front / this.speed;
    out.tOut = out.now ? (over - (L - front)) / this.speed : (front + over) / this.speed;
    if (out.tIn > horizon) out.tIn = out.tOut = Infinity;
    return out;
  }
}

// the cat, lying with its head up, facing +z; stripes by position
function catGeos() {
  const A = new THREE.Color(0x9298a8), B = new THREE.Color(0x555b6c), Wh = 0xf7f2ea, c = new THREE.Color();
  const furry = (g, stripe) => {
    g = g.index ? g.toNonIndexed() : g;
    const p = g.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { c.copy(A).lerp(B, stripe(p.getX(i), p.getY(i), p.getZ(i))); col.set([c.r, c.g, c.b], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  };
  const band = (v) => smooth((Math.sin(v) - 0.25) * 3);
  const flank = (x, y, z) => band(z * 0.42 + Math.abs(x) * 0.1 + Math.sin(y * 0.2) * 0.5) * smooth((y - 14) / 16);
  const at = (g, x, y, z) => g.translate(x, y, z);
  const body = merge([
    furry(at(ball(25, 1.04, 1, 1.95, 34, 22), 0, 25, -24), flank), ...[-1, 1].flatMap((s) => [furry(at(ball(19, 0.86, 1.02, 1.3, 30, 20), s * 19, 19, -46), flank), furry(at(ball(17, 0.8, 1.12, 0.95, 26, 18), s * 14, 24, 14), flank), part(ball(9, 0.95, 0.7, 1.9, 16, 10), Wh, s * 25, 6, -26)]),
    part(ball(17, 0.95, 1.12, 0.8, 24, 16), Wh, 0, 25, 19), furry(limb([-13, 9, 16], [-13, 7, 46], 8, 0xffffff, 16), (x, y, z) => band(z * 0.55) * (z < 38 ? 1 : 0)), part(ball(9.4, 1, 0.8, 1.15, 18, 12), Wh, -13, 7.4, 54), ...[-4.6, 0, 4.6].map((k) => part(ball(3.7, 1, 0.9, 1, 10, 8), Wh, -13 + k, 5, 62)),
  ]);
  const crown = (x, y, z) => (y > 4 && z > -6 ? band(x * 0.9 + 1.57) * smooth((y - 5) / 6) : band(z * 0.5 + y * 0.12) * 0.9);
  const ear = (s) => [furry(new THREE.ConeGeometry(7.6, 15, 4, 3).rotateY(Math.PI / 4).scale(1, 1, 0.62).rotateZ(-s * 0.26).translate(s * 11, 20, -1), () => 0.55), part(new THREE.ConeGeometry(5, 11, 4).rotateY(Math.PI / 4).scale(1, 1, 0.3), COL.pink, s * 10.9, 18.4, 2.4, 0, 0, -s * 0.26)];
  const head = merge([
    furry(at(ball(18, 1.12, 0.94, 0.95, 36, 26), 0, 4, 0), crown), ...[-1, 1].flatMap((s) => [...ear(s), part(ball(7.2, 1.08, 0.86, 0.8, 18, 12), Wh, s * 5, -2.6, 14.4), furry(at(ball(9, 1, 0.9, 0.9, 16, 12), s * 13, -1, 4), (x, y) => band(y * 1.1))]),
    part(ball(5.4, 1.2, 0.8, 0.8, 14, 10), Wh, 0, -7.6, 13.6), part(ball(2.4, 1.25, 0.85, 0.8, 12, 8), 0xf07a96, 0, 1.6, 20.4), part(rod(0.35, 0.35, 4, 5), 0x4a3a44, 0, -1.6, 20.4), ...[-1, 1].map((s) => part(new THREE.TorusGeometry(2.7, 0.36, 5, 12, Math.PI), 0x4a3a44, s * 2.7, -3.4, 20, 0, 0, Math.PI)),
    ...[-1, 1].flatMap((s) => [-1, 0, 1].map((k) => limb([s * 9, -2 + k * 1.6, 18], [s * 34, -1 + k * 6.5, 14], 0.2, 0xffffff, 4))), part(new THREE.TorusGeometry(15, 2, 8, 30), COL.red, 0, -11, -4, Math.PI / 2 - 0.25), part(ball(3.6), 0xf0c030, 0, -16.5, 11),
  ]);
  const paw = merge([part(ball(9.6, 1, 0.82, 1.12, 20, 14), Wh, 0, 0, 0), ...[-5, 0, 5].flatMap((k) => [part(ball(4, 1, 0.9, 1.1, 12, 8), Wh, k, -1.6, 8), part(new THREE.ConeGeometry(0.7, 3.4, 6), 0xe8dcc8, k, -3.4, 12, 2)])]);
  const lid = furry(new THREE.SphereGeometry(6.1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), () => 0.15);
  return { body, head, paw, lid, upper: furry(new THREE.CylinderGeometry(7.4, 9.4, 1, 18, 8).translate(0, 0.5, 0), (x, y) => band(y * 22)), lower: furry(new THREE.CylinderGeometry(6.6, 7.6, 1, 18, 8).translate(0, 0.5, 0), (x, y) => band(y * 26)), joint: furry(ball(8.2, 1, 1, 1, 16, 12), () => 0.4) };
}

// a marble's gutter along a list of points [x, y, z]
function chute(pts, hex, w = 3.6) {
  const pos = [], idx = [], n = pts.length, prof = [[-w, 2.8], [-w * 0.7, 0.4], [0, -0.3], [w * 0.7, 0.4], [w, 2.8]];
  pts.forEach(([x, y, z], i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, nx = -(b[2] - a[2]) / l, nz = (b[0] - a[0]) / l;
    for (const [o, h] of prof) pos.push(x + nx * o, y + h, z + nz * o);
    if (i < n - 1) for (let k = 0; k < 4; k++) { const q = i * 5 + k; idx.push(q, q + 1, q + 5, q + 1, q + 6, q + 5); }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return colored(g, hex);
}

export function toyroomLife(env) {
  const { scene, track, rand, density, shortcut, crossings, line, mesh, lit, glows, mats, shadeRound, cat: CAT, sill, clock, curtains, beamMat, teddy, bed } = env;
  const { plastic, tin, wood, plush, flat, V } = mats, hw = track.halfWidth, P = {}, near = {};
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e3 = new THREE.Euler(), p3 = new THREE.Vector3(), s3 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), d3 = new THREE.Vector3();
  const mover = (geo, mat, n, cast = false) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.castShadow = cast; scene.add(m); return m; };
  const put = (m, i, x, y, z, s = 1, rx = 0, ry = 0, rz = 0) => m.setMatrixAt(i, m4.compose(p3.set(x, y, z), q4.setFromEuler(e3.set(rx, ry, rz)), typeof s === 'number' ? s3.setScalar(s) : s3.set(...s)));
  const glowTex = radialTexture('rgba(255,255,255,0.85)', 'rgba(255,255,255,0)', 128);
  const pool = (color, day, night, w, x, y, z, d = w, ry = 0) => { const m = mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), lit(new THREE.MeshBasicMaterial({ map: glowTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), day, night), x, y, z, ry, scene, false); m.renderOrder = 3; return m; };

  // --- the trains, and the lamps where they cross the road ------------------------------------------
  const cross = crossings[0] || null, trains = [], trainMeshes = [], [locoG, wagonG, coachG] = T.trainGeos(), PUFFS = 9;
  for (let k = 0; k < 3; k++) {
    const t = new RingTrain({ points: line, cars: 3, speed: 37, halfWidth: 3.2 });
    t.offset = (k * t.lineLength) / 3 / t.speed;
    trains.push(t);
    trainMeshes.push(t.units.map((u) => mesh({ loco: locoG, wagon: wagonG, coach: coachG }[u.kind], plastic)));
  }
  const lampMat = lit(new THREE.MeshBasicMaterial({ color: 0xfff0b8 }), 0.8, 3.4), lamps = mover(ball(1.1, 1, 1, 0.5, 10, 8), lampMat, trains.length);
  const puffs = mover(ball(1, 1, 1, 1, 9, 7), flat(0xffffff, { roughness: 1, transparent: true, opacity: 0.62, depthWrite: false }), trains.length * PUFFS);
  const trainsAt = [], signals = [];
  if (cross) {
    const cp = track.pointAt(cross.s, 0, {}), pr = trains[0].project(cp.x, cp.z), w = hw + 3;
    for (const t of trains) trainsAt.push({ train: t, s: cross.s, tc: pr.t, w });
    for (const [ds, sd] of [[-17, 1], [17, -1], [-17, -1], [17, 1]]) {
      const p = track.pointAt(cross.s + ds, sd * (hw + 4), {}), g = new THREE.Group(), a = new THREE.Group();
      mesh(merge([part(rod(1.6, 1.6, 1, 16), 0x30323a, 0, 0.5, 0), part(rod(0.5, 0.5, 11, 10), 0xf6f1e6, 0, 5.5, 0), ...[-1, 1].map((k) => part(rbox(8, 1.1, 0.5, 0.2, 1), COL.red, 0, 12, 0.3, 0, 0, k * 0.7)), part(rbox(6, 2.2, 1, 0.5, 1), 0x24262e, 0, 8, 0)]), plastic, 0, 0, 0, 0, g);
      const mats2 = [-1, 1].map((k) => { const m = new THREE.MeshBasicMaterial({ color: 0x400808 }); mesh(ball(0.85, 1, 1, 0.6, 10, 8), m, k * 1.8, 8, -0.7, 0, g, false); mesh(ball(0.85, 1, 1, 0.6, 10, 8), m, k * 1.8, 8, 0.7, 0, g, false); return m; });
      mesh(merge([0, 1, 2, 3].map((k) => part(rbox(1.7, 0.6, 0.5, 0.2, 1), k % 2 ? 0xf6f1e6 : COL.red, sd * -(1 + k * 1.7), 0, 0))), plastic, 0, 0, 0, 0, a);
      a.position.set(0, 3.4, 0); g.add(a); g.position.set(p.x, p.y - 0.8, p.z); g.rotation.y = p.heading + Math.PI; scene.add(g);
      signals.push({ mats: mats2, arm: a, sd, down: 0 });
    }
  }

  // --- the robot: it marches up and down the start straight, one foot either side of the road ---------
  const R = { s0: 196, s1: 322, side: hw + 9.2, h: 31 }, rb = T.robot(R.side, R.h), robot = new THREE.Group(), rTop = new THREE.Group();
  mesh(rb.body, tin, 0, 0, 0, 0, rTop);
  const rHead = new THREE.Group(); rHead.position.y = rb.neck; mesh(rb.head, tin, 0, 0, 0, 0, rHead); mesh(rb.eyes, lit(new THREE.MeshBasicMaterial({ color: 0xffe070 }), 1, 4), 0, 0, 0, 0, rHead, false); rTop.add(rHead);
  const rKey = mesh(rb.key, tin, 0, rb.back, -8, 0, rTop), rLegs = [-1, 1].map((s) => mesh(rb.leg, tin, s * R.side, 0, 0, 0, robot));
  robot.add(rTop); scene.add(robot);

  // --- the drummers by the pile of books, the spinning top, the beach ball ------------------------------
  const dg = T.drummer(), drummers = [[30, 333, -0.95], [66, 335, -0.7]].map(([x, z, ry]) => { const g = new THREE.Group(); mesh(dg.body, tin, 0, 0, 0, 0, g); mesh(dg.drum, tin, 0, 20, 12.6, 0, g).rotation.x = 0.14; const arms = [-1, 1].map((s) => mesh(dg.arm, tin, s * 7.8, 28, 1, -s * 0.22, g)); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g); shadeRound(x, z, 8, 0, 48); return { g, arms }; });
  const top = new THREE.Group(), topM = mesh(T.spinningTop(), V({ roughness: 0.22, metalness: 0.15 }), 0, 0, 0, 0, top); scene.add(top);
  const beach = mesh(T.beachBall(21), V({ roughness: 0.25 }), -60, 21, -272), B = { x: -60, v: 0, a: 0 };

  // --- the marble run inside the banked curve -------------------------------------------------------------
  const MR = { x: 385, z: -215 }, run = [], mr = [];
  for (let k = 0; k <= 150; k++) { const f = k / 150, a = f * Math.PI * 7.4, r = 27 - 7 * Math.sin(f * Math.PI * 2) ** 2; run.push([Math.cos(a) * r, 112 - f * 100, Math.sin(a) * r]); }
  const lastR = run[run.length - 1], ax = Math.sin(Math.PI * 7.4); for (let k = 1; k <= 10; k++) run.push([lastR[0] + Math.sin(-7.4 * Math.PI) * -k * 0 - ax * k * 3.4, 12 - k * 0.7, lastR[2] + Math.cos(Math.PI * 7.4) * k * 3.4]);
  for (let k = 0; k < 4; k++) mr.push(chute(run.slice(k * 40, Math.min(run.length, k * 40 + 41)), [COL.red, COL.yellow, COL.blue, COL.green][k]));
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; mr.push(part(rod(2.2, 2.2, 112, 12), HUES[k], Math.cos(a) * 33, 56, Math.sin(a) * 33), part(rbox(9, 3, 9, 1, 1), HUES[(k + 2) % 6], Math.cos(a) * 33, 1.5, Math.sin(a) * 33), limb([Math.cos(a) * 33, 108, Math.sin(a) * 33], [Math.cos(a + 1.047) * 33, 108, Math.sin(a + 1.047) * 33], 1.5, COL.cream, 8), limb([Math.cos(a) * 33, 56, Math.sin(a) * 33], [Math.cos(a + 1.047) * 33, 56, Math.sin(a + 1.047) * 33], 1.5, COL.cream, 8)); }
  mr.push(part(new THREE.CylinderGeometry(21, 5, 15, 24, 1, true), COL.orange, 14, 124, 0), part(rod(2, 2, 124, 10), COL.cream, 0, 62, 0));
  mesh(merge(mr), V({ roughness: 0.32, side: THREE.DoubleSide }), MR.x, 0, MR.z); shadeRound(MR.x, MR.z, 34, 0, 118);
  const MARBLES = 14, marbles = mover(ball(2.5, 1, 1, 1, 12, 8), lit(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.06, emissive: 0x4ae0ff, emissiveIntensity: 0 }), 0, 1.5), MARBLES, true);
  for (let k = 0; k < MARBLES; k++) marbles.setColorAt(k, new THREE.Color([0x5ad0ff, 0xff7ab0, 0x9af07a, 0xffd84a, 0xb48aff][k % 5]));

  // --- up in the air: the plane with its banner, balloons, the mobile, the lamp, stars that glow at night --
  const pl = T.plane(), plane = new THREE.Group(), body = new THREE.Group(); plane.add(body); scene.add(plane); mesh(pl.body, plastic, 0, 0, 0, 0, body); const prop = mesh(pl.prop, plastic, 0, 0, 11, 0, body);
  const banner = mesh(new THREE.PlaneGeometry(64, 12, 16, 1), new THREE.MeshStandardMaterial({ map: textTexture('BEDTIME? NEVER!', { w: 1024, h: 192, bg: '#f8f2e2', fg: '#d8342c', accent: '#2f6ad0', font: 'italic 900 112px Bahnschrift, "Segoe UI", sans-serif' }), side: THREE.DoubleSide, roughness: 0.9 }), 0, 0, -52, -Math.PI / 2, body); mesh(limb([0, 0, -10], [0, 0, -21], 0.15, 0xffffff, 4), plastic, 0, 0, 0, 0, body, false);
  const envelope = merge([part(ball(12, 1, 1.18, 1, 18, 12), 0xffffff, 0, 0, 0), part(new THREE.ConeGeometry(2, 3, 10), 0xffffff, 0, -15, 0)]);
  const balloons = [[-1, -4, COL.red, 62], [1, -4, COL.blue, 54], [-1, 3, COL.yellow, 74], [1, 3, COL.green, 70]].map(([sd, ds, hex, h], i) => { const p = track.pointAt(ds, sd * (hw + 7), {}), g = new THREE.Group(); mesh(rod(0.16, 0.16, h, 4).translate(0, h / 2, 0), flat(0xffffff), 0, 0, 0, 0, g, false); mesh(envelope, flat(hex, { roughness: 0.16 }), 0, h + 15, 0, 0, g); g.position.set(p.x, 0.4, p.z); scene.add(g); return { g, i }; });
  const mobile = new THREE.Group(); mobile.position.set(-214, 0, 4);
  const mo = [part(rod(0.7, 0.7, 150, 6), 0xf0f0f0, 0, 355, 0)], arms = 6;
  for (let k = 0; k < arms; k++) { const a = (k / arms) * Math.PI * 2, x = Math.cos(a) * 62, z = Math.sin(a) * 62, y = 246 - (k % 3) * 16; mo.push(limb([0, 280, 0], [x, 280, z], 1.4, COL.cream, 8), limb([x, 280, z], [x, y, z], 0.4, 0xf0f0f0, 4)); if (k % 2) { mo.push(part(ball(13, 1, 1, 1, 20, 14), HUES[k], x, y - 12, z)); if (k === 3) mo.push(part(new THREE.TorusGeometry(20, 1.8, 6, 32), COL.yellow, x, y - 12, z, 1.2)); } else { const st = new THREE.Shape(); for (let q = 0; q < 10; q++) { const b = (q / 10) * Math.PI * 2 + Math.PI / 2, r = q % 2 ? 7 : 16; st.lineTo(Math.cos(b) * r, Math.sin(b) * r); } mo.push(part(new THREE.ExtrudeGeometry(st, { depth: 3, bevelSize: 0.8, bevelThickness: 0.8, bevelSegments: 1 }), COL.yellow, x, y - 14, z, 0, -a)); } }
  mesh(merge(mo), plastic, 0, 0, 0, 0, mobile, false); scene.add(mobile);
  const lamp = lit(new THREE.MeshBasicMaterial({ color: 0xfff3d6 }), 1.25, 0.05); mesh(ball(36, 1, 0.94, 1, 28, 20), lamp, 60, 336, 40, 0, scene, false); mesh(merge([rod(1, 1, 70, 6).translate(60, 398, 40), rod(12, 12, 6, 18).translate(60, 371, 40)]), flat(0xc89a4a, { metalness: 0.6, roughness: 0.3 }), 0, 0, 0, 0, scene, false);
  {
    const st = new THREE.Shape(); for (let q = 0; q < 10; q++) { const b = (q / 10) * Math.PI * 2, r = q % 2 ? 0.45 : 1; st.lineTo(Math.cos(b) * r, Math.sin(b) * r); }
    const g = new THREE.ShapeGeometry(st), list = [];
    for (let k = 0; k < 170; k++) list.push({ x: -600 + rand() * 1240, y: 428.6, z: -500 + rand() * 1000, rx: Math.PI / 2, rz: 0, ry: 0, s: 4 + rand() * rand() * 12 });
    for (let k = 0; k < 90; k++) { const s = k % 3, u = rand(), y = 290 + rand() * 125, w = 3 + rand() * 6; list.push(s === 0 ? { x: -609, y, z: -500 + u * 1000, ry: Math.PI / 2, s: w } : s === 1 ? { x: 649, y, z: -500 + u * 1000, ry: -Math.PI / 2, s: w } : { x: u < 0.5 ? -590 + u * 480 : 210 + (u - 0.5) * 840, y, z: -509, s: w }); }
    scene.add(instanced(g, lit(new THREE.MeshBasicMaterial({ color: 0xb8ffb0, side: THREE.DoubleSide }), 0.75, 1.6), list, { cast: false }));
  }

  // --- goldfish on the window sill, night-lights by the wall ------------------------------------------------
  const bowl = new THREE.Group(); bowl.position.set(sill.x + 96, sill.y + 42, sill.z - 2);
  mesh(ball(37, 1, 1, 1, 28, 20), new THREE.MeshStandardMaterial({ color: 0x9fdcf0, transparent: true, opacity: 0.3, roughness: 0.04, depthWrite: false, side: THREE.DoubleSide }), 0, 0, 0, 0, bowl, false);
  mesh(merge([part(new THREE.SphereGeometry(35, 24, 6, 0, 6.29, 2.45, 0.7), COL.orange, 0, 0, 0), part(new THREE.TorusGeometry(20, 1.6, 8, 30), 0xd8f4ff, 0, 31, 0, Math.PI / 2), limb([-12, -30, 4], [-16, 0, 6], 1.8, COL.green, 6), limb([-8, -30, -2], [-6, 6, -4], 1.6, COL.green, 6), limb([14, -30, 0], [19, -8, 3], 1.7, COL.green, 6)]), plastic, 0, 0, 0, 0, bowl, false);
  const fishG = merge([part(ball(5, 0.55, 0.8, 1.3, 14, 10), 0xff8a1e, 0, 0, 0), part(new THREE.ConeGeometry(4.4, 7, 8).scale(0.25, 1, 1), 0xffb040, 0, 0, -8.6, Math.PI / 2), part(new THREE.ConeGeometry(2.6, 5, 6).scale(0.3, 1, 1), 0xffb040, 0, 4.4, -1), ...[-1, 1].map((s) => part(ball(0.9, 1, 1, 1, 8, 6), 0x1a1a1a, s * 2.4, 1.2, 4))]);
  const fish = [0, 1, 2].map((k) => { const m = mesh(fishG, plastic, 0, 0, 0, 0, bowl, false); m.scale.setScalar(1.25 - k * 0.2); return m; }); scene.add(bowl);
  { // a mushroom lamp by the loop's way out, a moon plugged into the south wall
    const g = new THREE.Group(); mesh(merge([part(rod(15, 10, 34, 20), 0xfff0d8, 0, 17, 0)]), lit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, emissive: 0xffc070, emissiveIntensity: 0 }), 0, 1), 0, 0, 0, 0, g); mesh(merge([part(new THREE.SphereGeometry(33, 28, 12, 0, 6.29, 0, 1.6).scale(1, 0.86, 1), 0xe8433a, 0, 32, 0), ...Array.from({ length: 9 }, (_, k) => { const a = k * 2.4, b = 0.3 + (k % 3) * 0.42; return part(ball(4.4 + (k % 3), 1, 1, 1, 10, 8), 0xfff4e0, Math.sin(b) * Math.cos(a) * 32, 32 + Math.cos(b) * 27.6, Math.sin(b) * Math.sin(a) * 32); })]), lit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, emissive: 0xff5a30, emissiveIntensity: 0 }), 0, 1.3), 0, 0, 0, 0, g);
    g.position.set(-556, 0, -372); scene.add(g); shadeRound(-556, -372, 28, 0, 58); pool(0xff9a50, 0, 0.8, 260, -546, 0.7, -362);
    const mo2 = new THREE.Shape(); mo2.absarc(0, 0, 24, 0.9, 5.4, false); mo2.absarc(11, 0, 19, 4.9, 1.38, true);
    mesh(new THREE.ExtrudeGeometry(mo2, { depth: 6, bevelSize: 1.6, bevelThickness: 1.6, bevelSegments: 3, curveSegments: 26 }), lit(new THREE.MeshStandardMaterial({ color: 0xffe48a, roughness: 0.4, emissive: 0xffc84a, emissiveIntensity: 0.1 }), 0.1, 2.2), -300, 62, 500, Math.PI, scene, false); pool(0xffd070, 0, 0.75, 330, -300, 0.7, 470);
  }

  // --- the audience by the start and under the window, hopping -------------------------------------------------
  const crowd = [];
  {
    const groups = new Map(); // (by place, so that only those in view are drawn)
    const seat = (s, lat) => { track.pointAt(s, lat, P); if (!env.place(P.x, P.z, 2.2)) return; const k = Math.floor(rand() * 3), ry = P.heading + (lat > 0 ? Math.PI / 2 : -Math.PI / 2) + (rand() - 0.5) * 0.7; const duck = rand() < 0.24, key = `${Math.floor(track.deltaS(0, s) / 95)},${lat > 0},${duck}`; if (!groups.has(key)) groups.set(key, { duck, k, list: [] }); groups.get(key).list.push({ x: P.x, y: 0.3, z: P.z, ry, s: 0.95 + rand() * 0.6, color: rand() < 0.5 ? HUES[Math.floor(rand() * 6)] : [COL.pink, COL.sky, COL.cream][Math.floor(rand() * 3)] }); };
    for (let s = -110; s < 170; s += 3.6 / Math.max(0.5, density)) for (const sd of [-1, 1]) for (const row of [6.5, 11, 15.5]) if (rand() < 0.42) seat(track.wrapS(s + rand() * 2), sd * (hw + row + rand() * 2));
    for (let s = 780; s < 900; s += 5 / Math.max(0.5, density)) seat(s, -(hw + 7 + rand() * 7));
    for (let s = 2560; s < 2660; s += 5 / Math.max(0.5, density)) seat(s, hw + 7 + rand() * 6);
    const geos = [T.pegDoll(), T.duck()];
    for (const { duck, k, list } of groups.values()) { if (duck) list.forEach((d) => delete d.color); const m = instanced(geos[+duck], plastic, list, { receive: false }); m.userData.chunkable = false; m.computeBoundingSphere(); m.boundingSphere.radius += 6; scene.add(m); crowd.push({ m, k }); }
  }

  // --- the wall of blocks across the way round the cat ------------------------------------------------------------
  const wallSc = shortcut ? shortcut.list.find((sc) => { const p = sc.path.pointAt(sc.path.length / 2, 0); return Math.hypot(p.x + 208, p.z - 340) < 90; }) || null : null;
  const wall = { u: 0, blocks: [], mesh: null, t: -1, open: false, wait: 0 };
  if (wallSc) {
    const path = wallSc.path, ramp = wallSc.ramps[0]; wall.u = clamp((ramp ? ramp.u0 : path.length * 0.5) - 38, 72, path.length - 90);
    const p = path.pointAt(wall.u, 0, {}), n = 5, lv = 7, B2 = T.BRICK, geo = T.brick(2, 2);
    for (let j = 0; j < lv; j++) for (let i = 0; i < n + (j % 2); i++) {
      const o = (i - (n + (j % 2) - 1) / 2) * 12.1; if (Math.abs(o) > 31) continue;
      const side = Math.abs(o) < 1 ? (j % 2 ? 1 : -1) : Math.sign(o); let to = null;
      for (let q = 0; q < 14 && !to; q++) { const f = q < 7 ? side : -side, c = path.pointAt(clamp(wall.u + (rand() - 0.3) * 56, 60, path.length - 60), f * (path.halfWidth + 10 + rand() * 14), {}); if (track.project(c.x, c.z, -1, near).lateral ** 2 > (hw + 12) ** 2) to = c; }
      const c = to || path.pointAt(wall.u, side * 24, {});
      wall.blocks.push({ x: p.x + p.rx * o, y: j * B2.h, z: p.z + p.rz * o, ry: p.heading, X: c.x, Z: c.z, RY: p.heading + (rand() - 0.5) * 5, spin: (rand() < 0.5 ? -1 : 1) * Math.PI * 2 * (1 + Math.floor(rand() * 2)), late: (lv - j) * 0.05 + rand() * 0.22, hop: 7 + rand() * 12, color: HUES[(i + j * 2) % 6] });
    }
    wall.mesh = mover(geo, flat(0xffffff, { roughness: 0.32 }), wall.blocks.length, true); wall.mesh.receiveShadow = true;
    wall.blocks.forEach((b, i) => wall.mesh.setColorAt(i, new THREE.Color(b.color)));
  }
  function poseWall(t) { // t: seconds since it gave way (0: standing)
    wall.blocks.forEach((b, i) => { const f = clamp((t - b.late) / 1.5), g = f * f * (2 - f) / 1; put(wall.mesh, i, b.x + (b.X - b.x) * f, b.y * (1 - g) + Math.sin(f * Math.PI) * b.hop, b.z + (b.Z - b.z) * f, 1, b.spin * smooth(f), b.ry + (b.RY - b.ry) * f, 0); });
    wall.mesh.instanceMatrix.needsUpdate = true;
  }

  // --- the cat ----------------------------------------------------------------------------------------------------------
  const G = catGeos(), cat = new THREE.Group(), fur = plush, head = new THREE.Group(); cat.position.set(CAT.x, 0, CAT.z); scene.add(cat);
  mesh(G.body, fur, 0, 0, 0, 0, cat); head.position.set(0, 52, 30); head.rotation.order = 'YXZ'; cat.add(head); mesh(G.head, fur, 0, 0, 0, 0, head);
  for (let k = 0; k < 6; k++) shadeRound(CAT.x, CAT.z - 58 + k * 15, 20 + Math.sin(k * 0.6) * 6, 0, 46); shadeRound(CAT.x, CAT.z + 32, 18, 44, 72);
  const eyeTex = [T.eyeTexture(false), T.eyeTexture(true)], eyeMat = lit(new THREE.MeshBasicMaterial({ map: eyeTex[0] }), 0.9, 2.6), eyeGeo = ball(5.7, 1, 1, 0.75, 22, 16), eu = eyeGeo.attributes.uv, ep = eyeGeo.attributes.position; for (let i = 0; i < eu.count; i++) eu.setXY(i, 0.5 + ep.getX(i) / 11.6, 0.5 + ep.getY(i) / 11.6);
  const eyes = [-1, 1].map((s) => { const g = new THREE.Group(); g.position.set(s * 8, 6.6, 12.8); g.rotation.y = s * 0.24; const e = mesh(eyeGeo, eyeMat, 0, 0, 0, 0, g, false), lid = mesh(G.lid, fur, 0, 0, 0, 0, g, false); lid.scale.set(1, 1, 0.78); head.add(g); return { e, lid }; });
  const TAIL = 30, tail = mover(ball(1, 1, 1, 1, 14, 10), fur, TAIL, true); { const g = colored(tail.geometry, 0xffffff); tail.geometry = g; for (let k = 0; k < TAIL; k++) tail.setColorAt(k, new THREE.Color(k % 5 < 2 || k > TAIL - 4 ? 0x555b6c : 0x9298a8)); }
  const upper = mesh(G.upper, fur), lower = mesh(G.lower, fur), elbow = mesh(G.joint, fur), paw = mesh(G.paw, fur);
  const SH = new THREE.Vector3(CAT.x + 14, 27, CAT.z + 20), REST = new THREE.Vector3(CAT.x + 14, 7.4, CAT.z + 54), pawAt = REST.clone(), EL = new THREE.Vector3();
  const yarn = new THREE.Group(), YARN = { x: CAT.x + 34, z: CAT.z + 63 }; mesh(merge([part(ball(8.6, 1, 1, 1, 20, 14), 0xc83a5a, 0, 0, 0), ...[0, 1, 2, 3, 4, 5].map((k) => part(new THREE.TorusGeometry(8.6, 0.55, 5, 26), k % 2 ? 0xe05a78 : 0xa82a48, 0, 0, 0, k * 0.9, k * 1.7, k * 0.6))]), plush, 0, 0, 0, 0, yarn); yarn.position.set(YARN.x, 8.6, YARN.z); scene.add(yarn);
  const bone = (m, a, b) => { d3.subVectors(b, a); const l = d3.length(); m.position.copy(a); m.quaternion.setFromUnitVectors(UP, d3.divideScalar(l || 1)); m.scale.set(1, l, 1); };
  function poseArm(flatK) { // the paw is where pawAt says; flatK: how far it lies flat, toes forward
    const l = SH.distanceTo(pawAt); EL.lerpVectors(SH, pawAt, 0.5); EL.y += 5 + l * 0.2; EL.x += 5;
    bone(upper, SH, EL); bone(lower, EL, pawAt); elbow.position.copy(EL); paw.position.copy(pawAt);
    paw.rotation.set(0.5 * (1 - flatK), Math.atan2(pawAt.x - SH.x, pawAt.z - SH.z), 0, 'YXZ');
  }
  // the swat: a shadow with a pulsing ring on the road, then the paw (an obstacle while it is down)
  const HUNT = { a: 1868, b: 1996, warn: 1.55, slam: 0.15, down: 1.5, lift: 0.55 }, HOVER = 25, strike = { on: false, t: 0, s: 0, lat: 0, x: 0, y: 0, z: 0, rest: 0, off: 20 };
  const obstacles = [], pawRock = { kind: 'rock', label: "CAT'S PAW", s: 0, lat: 0, x: 0, y: 0, z: 0, r: 4.7, active: false };
  const warnMat = new THREE.MeshBasicMaterial({ map: radialTexture('rgba(0,0,0,0.95)', 'rgba(0,0,0,0)', 128), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }), warn = mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), warnMat, 0, 0, 0, 0, scene, false);
  const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff3a1e).multiplyScalar(2.6), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }), ring = mesh(new THREE.RingGeometry(0.84, 1, 40).rotateX(-Math.PI / 2), ringMat, 0, 0, 0, 0, scene, false);
  const curtain = mesh(new THREE.CylinderGeometry(1, 1, 1, 40, 1, true).translate(0, 0.5, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uK: { value: 0 } }, vertexShader: 'varying float vH; void main() { vH = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform float uK; varying float vH; void main() { gl_FragColor = vec4(vec3(2.6, 0.5, 0.16) * uK * pow(1.0 - vH, 1.6), 1.0); }' }), 0, 0, 0, 0, scene, false); // (stands up from the ring: seen from far off)
  warn.renderOrder = 3; ring.renderOrder = 4; curtain.renderOrder = 5;
  // (never hidden, only parked very small under the floor: the first one drawn in a race would cost a stutter)
  const park = (...list) => { for (const m of list) { m.position.set(CAT.x, -5, CAT.z); m.scale.setScalar(0.001); } };
  for (const m of [warn, ring, curtain]) m.frustumCulled = false;
  park(warn, ring, curtain);
  const DUST = 12, dust = mover(ball(1, 1, 1, 1, 8, 6), flat(0xd8ccc0, { roughness: 1, transparent: true, opacity: 0.6, depthWrite: false }), DUST);
  function startStrike(s, lat) {
    track.pointAt(s, lat, P); Object.assign(strike, { on: true, t: 0, s: track.wrapS(s), lat, x: P.x, y: P.y, z: P.z });
    Object.assign(pawRock, { s: strike.s, lat, x: P.x, y: P.y, z: P.z, active: false }); obstacles.push(pawRock);
    slammed = false; noise('hiss', { ...face, vol: 1.5, far: 0.3 });
  }
  function endStrike() { strike.on = false; strike.rest = 0.5 + rand() * 0.7; strike.off = rand() * 70; pawRock.active = false; obstacles.length = 0; park(warn, ring, curtain, dust); }
  for (let k = 0; k < DUST; k++) put(dust, k, 0, 0, 0); park(dust);

  // dust in the sunlight, in a box that goes along with the camera (all on the GPU)
  const MOTES = Math.round(700 * density), mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: MOTES * 3 }, () => rand()), 3));
  const moteMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uPx: { value: 800 }, uC: { value: new THREE.Color(1, 0.86, 0.6) } },
    vertexShader: `uniform float uTime, uPx; varying float vA; void main() { vec3 B = vec3(150.0, 50.0, 150.0);
      vec3 p = position * B + vec3(sin(uTime * 0.3 + position.y * 40.0) * 2.0 + uTime * 0.8, sin(uTime * 0.4 + position.x * 50.0) * 1.6, cos(uTime * 0.27 + position.z * 44.0) * 2.0);
      p = mod(p - cameraPosition + B * 0.5, B) - B * 0.5 + cameraPosition; vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
      float d = -mv.z; vA = smoothstep(3.0, 14.0, d) * (1.0 - smoothstep(45.0, 75.0, d)) * (0.55 + 0.45 * sin(uTime * 1.3 + position.x * 90.0)) * step(0.5, p.y); gl_PointSize = clamp(uPx * 0.26 / max(d, 1.0), 1.2, 9.0); }`,
    fragmentShader: 'uniform vec3 uC; varying float vA; void main() { float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)) * vA; gl_FragColor = vec4(uC * a * 0.75, 1.0); }' });
  const motes = new THREE.Points(mg, moteMat); motes.frustumCulled = false; motes.renderOrder = 6; scene.add(motes);

  // the clock on the wall
  const hands = [[4, 22], [2.6, 32], [1, 34]].map(([w, l], k) => { const g = new THREE.Group(); mesh(rbox(w, l, 0.8, 0.3, 1).translate(0, l / 2 - 3, 4.6 + k * 0.6), flat(k === 2 ? COL.red : 0x24262e), 0, 0, 0, 0, g, false); clock.add(g); return g; });

  // --- lights out ----------------------------------------------------------------------------------------------------------
  let world = null, spots = [], night = 0, shown = -1, offAt = -1, clockT = 0, base = null, hunting = false;
  const N = { sun: new THREE.Color(0x9ab8ff), hemiS: new THREE.Color(0x5a78d8), hemiG: new THREE.Color(0x2a2a50), fog: new THREE.Color(0x0c1230), top: new THREE.Color(0x060c26), hor: new THREE.Color(0x24407e), glow: new THREE.Color(0xc8dcff), beam: new THREE.Color(0.42, 0.6, 1), cloud: new THREE.Color(0x3a4a80) };
  function setNight(k) {
    if (Math.abs(k - shown) < 0.004 || !world) return;
    shown = k;
    const U = world.sky.material.uniforms;
    if (!base) base = { sun: world.sun.color.clone(), hemiS: world.hemi.color.clone(), hemiG: world.hemi.groundColor.clone(), fog: scene.fog.color.clone(), top: U.uTop.value.clone(), hor: U.uHorizon.value.clone(), glow: U.uSunColor.value.clone(), beam: beamMat.uniforms.uC.value.clone(), cloud: U.uCloudColor.value.clone() };
    world.sun.color.copy(base.sun).lerp(N.sun, k); world.hemi.color.copy(base.hemiS).lerp(N.hemiS, k); world.hemi.groundColor.copy(base.hemiG).lerp(N.hemiG, k);
    scene.fog.color.copy(base.fog).lerp(N.fog, k); U.uTop.value.copy(base.top).lerp(N.top, k); U.uHorizon.value.copy(base.hor).lerp(N.hor, k); U.uSunColor.value.copy(base.glow).lerp(N.glow, k); U.uCloudColor.value.copy(base.cloud).lerp(N.cloud, k);
    U.uStars.value = k; U.uSunSize.value = 0.0016 + k * 0.0016; beamMat.uniforms.uC.value.copy(base.beam).lerp(N.beam, k); moteMat.uniforms.uC.value.copy(base.beam).lerp(N.beam, k).multiplyScalar(1 - 0.5 * k);
    for (const g of glows) { const v = g.day + (g.night - g.day) * k; if (g.color) { g.mat.color.copy(g.color).multiplyScalar(v); if (g.mat === env.phosphor) g.mat.opacity = k; } else g.mat.emissiveIntensity = v; }
    
    eyeMat.map = eyeTex[k > 0.5 ? 1 : 0];
    for (const s of spots) s.intensity = 170 * k;
  }

  const dings = every(2.3), noise = (name, o) => { if (world?.sound) world.sound(name, o); }, tooting = [], face = { x: CAT.x, y: 55, z: CAT.z + 40 };
  let rolling = false, seen = false, slammed = false;
  const tailP = new THREE.Vector3(); let speed = 0, lastS = 0, lastT = 0, gaze = 0, gazeP = 0;
  const life = {
    landmark: { s: [1935], range: 75 }, trains: trainsAt, obstacles,
    deed(v, time) {
      if (v.onSC) return wall.open && v.sc === wallSc && Math.abs((v.scU ?? -99) - wall.u) < 9 ? 'wall' : null;
      if (strike.on && pawRock.active && Math.abs(track.deltaS(strike.s, v.s)) < 6) return 'paw';
      if (cross && !v.air && Math.abs(track.deltaS(cross.s, v.s)) < 5 && v.speed > 15) for (const e of trainsAt) { const c = e.train.crossing(e.tc, 6, life.tmpC); if (!c.now && c.tIn < 2.2) return 'train'; }
      return null;
    },
    tmpC: {},
    onLap({ final, reset, world: w }) {
      world = w;
      if (reset) {
        spots = []; scene.traverse((o) => { if (o.isSpotLight) spots.push(o); });
        endStrike(); hunting = false; offAt = -1; night = 0; shown = -1; setNight(0); wall.t = -1; wall.open = false; pawAt.copy(REST); poseArm(1); B.x = -60; B.v = 0; for (const s of spots) s.intensity = 0;
        if (wallSc) { poseWall(0); if (!final) w.setShortcut(wallSc, false); }
      }
      if (!final) return null;
      hunting = true; wall.open = true; wall.wait = 12; offAt = 0; strike.rest = 3;
      if (reset) { night = 1; offAt = 9; setNight(1); wall.wait = 0; } else if (wallSc) w.setShortcut(wallSc, true);
      return { title: 'LIGHTS OUT', sub: 'The cat is awake. There is a gap in the wall.' };
    },
    update(dt, time, camera, focus) {
      if (offAt >= 0 && offAt < 9) { const was = offAt; offAt += dt; const t = offAt; if (focus) for (const c of [0, 0.34]) if (was <= c && t > c) noise('clap', { x: focus.x, y: focus.y + 12, z: focus.z, pitch: 0.8 }); if (was < 1.3 && t >= 1.3) noise('meow', { ...face, vol: 1.5 }); night = t < 0.08 ? t / 0.08 : t < 0.34 ? 1 : t < 0.42 ? 0.3 : 1; } // click ... click
      setNight(night);
      // under the bed it is dark, even at noon
      const B2 = camera.position, in1 = smooth((B2.x - bed.x0) / 30) * smooth((bed.x1 - B2.x) / 40) * smooth((B2.z - bed.z0 + 6) / 40) * smooth((bed.z1 - B2.z + 6) / 40) * (B2.y < bed.y ? 1 : 0);
      if (in1 > 0) { world && (world.hemi.intensity *= 1 - 0.4 * in1); scene.environmentIntensity *= 1 - 0.5 * in1; }
      if (world && night) { world.sun.intensity *= 1 - 0.66 * night; world.hemi.intensity *= 1 - 0.55 * night; scene.environmentIntensity *= 1 - 0.8 * night; }
      const F = focus || track.pointAt(0, 0, P); track.project(F.x, F.z, near.idx ?? -1, near);
      const s = near.s, ds = track.deltaS(lastS, s); if (dt > 0 && Math.abs(ds) < 40) speed += (clamp(ds / dt, 0, 120) - speed) * Math.min(1, dt * 4); lastS = s;
      if (time < lastT) speed = 0; lastT = time;
      beamMat.uniforms.uTime.value = moteMat.uniforms.uTime.value = time; moteMat.uniforms.uPx.value = innerHeight;

      // trains, their smoke, the crossing's lamps
      let soon = false;
      trains.forEach((t, k) => {
        t.setTime(time); let d = t.c + t.length / 2; const L0 = t.at(d - 0.6, P);
        put(lamps, k, L0.x, 6.2 + env.crossY(L0.x, L0.z) * 0.3, L0.z, 1, 0, Math.atan2(L0.dx, L0.dz));
        t.units.forEach((u, i) => { t.at(d - u.len / 2, P); const m = trainMeshes[k][i]; m.position.set(P.x, 0.62 + env.crossY(P.x, P.z) * 0.33 + (i ? 0 : Math.abs(Math.sin(time * 9)) * 0.12), P.z); m.rotation.set(0, Math.atan2(P.dx, P.dz), Math.sin(time * 7 + i) * 0.012); d -= u.len + t.gap; });
        const near2 = trainsAt[k] && trainsAt[k].train.crossing(trainsAt[k].tc, trainsAt[k].w, life.tmpC, 5).tIn < 4.5; if (near2) soon = true;
        if (near2 && !tooting[k]) noise('whistle', { follow: trainMeshes[k][0].position, pitch: 1.5 });
        tooting[k] = near2;
        for (let i = 0; i < PUFFS; i++) { const a = ((time * 0.62 + i / PUFFS) % 1) * 2; t.at(t.c + t.length / 2 - 3 - a * t.speed * 0.8, P); const g = (0.8 + a * 1.7) * (a > 1.5 ? (2 - a) * 2 : 1) * (near2 ? 1.5 : 1); put(puffs, k * PUFFS + i, P.x + Math.sin(i * 7 + time) * a, 13.4 + a * 5.5, P.z, g); }
      });
      lamps.instanceMatrix.needsUpdate = puffs.instanceMatrix.needsUpdate = true;
      if (soon && dings(time)) noise('crossing', { ...track.pointAt(cross.s, 0), pitch: 1.25 });
      for (const g of signals) { g.down += ((soon ? 1 : 0) - g.down) * Math.min(1, dt * 4); g.arm.rotation.z = (1 - g.down) * 1.25 * g.sd * -1; const on = soon && Math.sin(time * 9) > 0; g.mats[0].color.setRGB(on ? 5 : 0.2, 0.05, 0.03); g.mats[1].color.setRGB(soon && !on ? 5 : 0.2, 0.05, 0.03); }

      // the robot: forward and, when its spring says so, back again
      { const len = R.s1 - R.s0, v = 5.5 + 2.5 * night, u = (time * v) % (2 * len), at = track.pointAt(u < len ? R.s1 - u : R.s0 + u - len, 0, P), ph = time * v * 0.36, st = Math.sin(ph);
        robot.position.set(at.x, 0.1, at.z); robot.rotation.y = at.heading + Math.PI; rTop.rotation.z = st * 0.045; rTop.position.y = Math.abs(Math.cos(ph)) * 1; rHead.rotation.y = Math.sin(time * 0.7) * 0.5; rKey.rotation.z = time * 2.2;
        rLegs[0].position.set(-R.side, Math.max(0, Math.cos(ph)) * 4.4, st * 6); rLegs[1].position.set(R.side, Math.max(0, -Math.cos(ph)) * 4.4, -st * 6); }

      const nearTo = (at, before, after) => { const d = track.deltaS(s, at); return d < before && d > -after; };
      { const beat = time * (nearTo(2250, 420, 60) ? 15 : 7.5) * (1 + 0.2 * night); drummers.forEach((d, k) => { d.g.position.y = Math.abs(Math.sin(beat * 0.5 + k)) * 1.1; d.arms.forEach((a, i) => { a.rotation.x = -0.42 + Math.max(0, Math.sin(beat + (i + k) * Math.PI)) * -0.75; }); }); }
      { const w = 0.1 + 0.05 * Math.sin(time * 0.23); top.position.set(132 + Math.cos(time * 0.21) * 13, 0.35, 28 + Math.sin(time * 0.17) * 20); top.rotation.set(Math.cos(time * 1.9) * w, 0, Math.sin(time * 1.9) * w); topM.rotation.y = time * 7; }
      { // the ball rolls along with whoever leads past the window, and slowly back again
        const along = s > 430 && s < 940; if (along && !rolling) noise('thud', { follow: beach.position, vol: 0.8, pitch: 2 }); rolling = along; const want = along ? clamp(F.x - 24, -392, -46) : -60, v = clamp((want - B.x) * 1.4, along ? -62 : -9, along ? 62 : 9); B.v += (v - B.v) * Math.min(1, dt * 2.5); B.x += B.v * dt; beach.position.x = B.x; beach.rotation.z = -B.x / 21; }
      for (let k = 0; k < MARBLES; k++) { const f = ((time * 0.085 + k / MARBLES) % 1) ** 1.25 * (run.length - 1.01), i = Math.floor(f), a = run[i], b = run[i + 1], u = f - i; put(marbles, k, MR.x + a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u + 2.4, MR.z + a[2] + (b[2] - a[2]) * u, 1, f * 0.8); }
      marbles.instanceMatrix.needsUpdate = true;

      { const a = time * 0.17, x = 110 + Math.cos(a) * 226, z = Math.sin(a) * 246; plane.position.set(x, 212 + Math.sin(time * 0.31) * 9, z); plane.rotation.y = Math.atan2(-Math.sin(a) * 226, Math.cos(a) * 246); body.rotation.z = 0.3 + Math.sin(time * 0.9) * 0.06; body.rotation.x = Math.sin(time * 0.6) * 0.05; prop.rotation.z = time * 26; banner.rotation.x = Math.sin(time * 2.1) * 0.05; }
      for (const b of balloons) b.g.rotation.set(Math.sin(time * 0.6 + b.i * 2) * 0.09, 0, Math.cos(time * 0.47 + b.i * 1.7) * 0.1);
      mobile.rotation.y = time * 0.16; mobile.children[0].rotation.z = Math.sin(time * 0.5) * 0.015;
      curtains.forEach((c, k) => { c.scale.x = 1 + Math.sin(time * 0.6 + k * 2) * 0.035; c.rotation.x = Math.sin(time * 0.45 + k) * 0.02 - 0.015; });
      fish.forEach((f, k) => { const a = -time * (0.55 + k * 0.13) - k * 2.1, r = 14 + k * 3.4; f.position.set(Math.cos(a) * r, Math.sin(time * 0.7 + k * 2) * 6 - 2 + k * 3, Math.sin(a) * r); f.rotation.y = -a + Math.PI + Math.sin(time * 6 + k) * 0.16; });
      for (const c of crowd) c.m.position.y = Math.abs(Math.sin(time * (4.6 + c.k * 0.7) + c.k * 1.9)) * (0.5 + 1.2 * night + (nearTo(20, 260, 200) || nearTo(840, 200, 60) || nearTo(2610, 200, 60) ? 1.5 : 0));
      { const t = Math.floor(time), f = Math.min(1, (time - t) * 9); hands[2].rotation.z = -(t - 1 + f + Math.sin(f * Math.PI) * 0.35) * 0.10472; hands[1].rotation.z = -time * 0.00175 - 5.7; hands[0].rotation.z = -time * 0.00015 - 4.15; }
      { const wave = nearTo(1600, 330, 90) || night > 0.5; teddy.head.rotation.set(Math.sin(time * 0.8) * 0.04, clamp(Math.atan2(F.x + 552, F.z - 456) - 2.5 + (F.x + 552 < 0 ? 0 : 0), -0.8, 0.8), wave ? Math.sin(time * 2.4) * 0.12 : 0); teddy.arm.rotation.z = wave ? Math.sin(time * 5) * 0.34 : -0.5; }

      // the wall gives way as the race comes round
      if (wall.open && wall.mesh) {
        if (wall.t < 0) { wall.wait -= dt; const d = track.deltaS(s, wallSc.a); if (wall.wait <= 0 || (d > 0 && d < 330)) { wall.t = 0; for (const n of ['clatter', 'thud']) noise(n, { ...wallSc.path.pointAt(wall.u, 0), vol: 1.4, far: 0.2 }); } }
        else if (wall.t < 3) { wall.t += dt; poseWall(wall.t); }
      }

      // the cat's eyes, head and tail
      const hx = CAT.x, hz = CAT.z + 30, dx = F.x - hx, dz = F.z - hz, look = clamp(Math.atan2(dx, dz), -1.25, 1.25), far = Math.hypot(dx, dz);
      { const by = !!focus && far < 170; if (by && !seen && !hunting) noise('meow', { ...face, pitch: 1.1, vol: 1.4 }); seen = by; } // (it says hello, as long as the light is on)
      gaze += (look - gaze) * Math.min(1, dt * (hunting ? 7 : 3)); gazeP += (clamp(Math.atan2(50, far), 0.04, 0.5) - gazeP) * Math.min(1, dt * 3);
      head.rotation.set(gazeP - 0.06 + Math.sin(time * 0.9) * 0.012, gaze, Math.sin(time * 0.37) * 0.05 + (hunting ? Math.sin(time * 5) * 0.012 : 0)); head.position.y = (hunting ? 47 : 52) + Math.sin(time * 1.1) * 0.5;
      const blink = Math.sin(time * 0.8) > 0.985 ? 1 : 0, shut = hunting ? 0.12 : 0.42 + 0.1 * Math.sin(time * 0.3); for (const e of eyes) { e.e.rotation.y = clamp((look - gaze) * 0.8, -0.3, 0.3); e.lid.rotation.x = -0.55 + (blink ? 1.7 : shut * 1.5); }
      { let a = -2.5, x = CAT.x, y = 13, z = CAT.z - 70, w = hunting ? 3.4 : 1.25, amp = hunting ? 0.17 : 0.1; for (let k = 0; k < TAIL; k++) { const u = k / TAIL; a += 0.055 + Math.sin(time * w - u * 4.5) * amp * u; x += Math.sin(a) * 3.7; z += Math.cos(a) * 3.7; y += (u > 0.55 ? (u - 0.55) * (hunting ? 5 : 3) : -0.3); put(tail, k, x, Math.max(5, y), z, 6.4 - u * 2.2); } tail.instanceMatrix.needsUpdate = true; }

      // the hunt: at whoever comes round the bend; otherwise at the rest of the field, now and then
      if (strike.rest > 0) strike.rest -= dt;
      if (hunting && !strike.on && strike.rest <= 0) {
        const toA = track.deltaS(s, HUNT.a), lead = HUNT.warn + HUNT.slam + 0.42, lat = rand() < 0.55 ? -5.5 : 5.3;
        if (toA > -140 && toA < 460) { const at = s + Math.max(speed, 30) * lead; if (track.deltaS(HUNT.a, at) >= strike.off && track.deltaS(at, HUNT.b) >= 0) startStrike(at, lat); }
        else if (rand() < dt * 0.5) startStrike(HUNT.a + 12 + rand() * (HUNT.b - HUNT.a - 24), lat);
      }
      let flatK = 1;
      if (strike.on) {
        const { warn: A, slam: S1, down: D, lift: U } = HUNT, t = (strike.t += dt); p3.set(strike.x, strike.y, strike.z);
        if (t < A) { const f = smooth(t / (A * 0.55)); pawAt.lerpVectors(REST, d3.set(strike.x, strike.y + HOVER, strike.z - 6), f); pawAt.y += Math.sin(f * Math.PI) * 14 + (f >= 1 ? Math.sin(time * 22) * 0.8 : 0); flatK = 0; }
        else if (t < A + S1) { const f = (t - A) / S1; pawAt.set(strike.x, strike.y + HOVER + (7 - HOVER) * f * f, strike.z - 6 + 6 * f); flatK = f; }
        else if (t < A + S1 + D) pawAt.set(strike.x, strike.y + 7, strike.z);
        else if (t < A + S1 + D + U) { const f = smooth((t - A - S1 - D) / U); pawAt.lerpVectors(d3.set(strike.x, strike.y + 7, strike.z), REST, f); pawAt.y += Math.sin(f * Math.PI) * 26; flatK = 1 - Math.sin(f * Math.PI); }
        pawRock.active = t >= A + S1 * 0.7 && t < A + S1 + D + 0.08;
        if (pawRock.active && !slammed) { slammed = true; noise('thud', { x: strike.x, y: strike.y, z: strike.z, vol: 1.4 }); }
        const w = clamp(t / A), on = t < A + S1; if (!on) park(ring, curtain); if (t < A + S1 + D) { warn.position.set(strike.x, strike.y + 0.05, strike.z); warn.scale.setScalar(30 - 9 * w); } else park(warn); warnMat.opacity = 0.35 + 0.65 * w; if (on) { ring.position.set(strike.x, strike.y + 0.06, strike.z); ring.scale.setScalar(6.2 + (1 - w) * 5 + Math.sin(time * 16) * 0.5); ringMat.opacity = 0.55 + 0.45 * Math.sin(time * 16);
        curtain.position.copy(ring.position); curtain.scale.set(ring.scale.x, 3.4, ring.scale.x); curtain.material.uniforms.uK.value = 0.35 + 0.3 * Math.sin(time * 16); }
        const b = t - A - S1; if (b > 0 && b < 0.9) { dust.position.set(0, 0, 0); dust.scale.setScalar(1); for (let k = 0; k < DUST; k++) { const a = k * 0.5236, r = 7 + b * 13; put(dust, k, strike.x + Math.cos(a) * r, strike.y + 0.8 + b * 2.4, strike.z + Math.sin(a) * r, (1.3 + b * 2) * (1 - b / 0.9)); } dust.instanceMatrix.needsUpdate = true; } else park(dust);
        if (t > A + S1 + D + U) { endStrike(); pawAt.copy(REST); }
      } else { // at peace it pats its ball of wool
        const c = (time % 9) - 6.4, f = c > 0 && c < 1.9 ? Math.sin((c / 1.9) * Math.PI) : 0; pawAt.lerpVectors(REST, d3.set(YARN.x - 6, 15, YARN.z - 5), hunting ? 0 : f); pawAt.y += f * 5 * (hunting ? 0 : 1); yarn.rotation.x = Math.sin(clamp(c - 0.7, 0, 2.2) / 2.2 * Math.PI) * 0.7; yarn.position.z = YARN.z + yarn.rotation.x * 3.2;
      }
      poseArm(flatK);
    },
  };
  poseArm(1); if (wallSc) poseWall(0);
  return life;
}
