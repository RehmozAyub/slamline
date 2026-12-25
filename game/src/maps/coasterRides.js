// The rides and buildings of COASTER PARK (its two roller coasters: coasterRide.js). Each function takes
// { scene, paint, lamp, bulbMat, thin, rand } and a place, builds the ride and returns { update(dt, time, wild) }:
// wild (0 - 1) is how far gone the last ride is, everything turns faster then.
import * as THREE from 'three';
import { merge, colored, instanced } from '../scenery.js';
import { textTexture } from '../textures.js';
import { Bulbs, box, cyl, ball, bar, stripes, glowMat, smooth } from './coasterKit.js';
import { ridersGeo } from './coasterRide.js';

const RED = 0xe8283c, CREAM = 0xfff0d4, GOLD = 0xffc040, TEAL = 0x14b8b0, PINK = 0xff5fa8, BLUE = 0x2a6cff, VIOLET = 0x8a4cff, WHITE = 0xf6f4ee;
const HUES = [0xff4b5c, 0xffc23a, 0x35d6ff, 0xff7ad0, 0x7dff8a, 0xb48aff];
const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), v4 = new THREE.Vector3(), s4 = new THREE.Vector3(1, 1, 1);

function group(K, x, y, z, ry = 0, s = 1) { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s); K.scene.add(g); return g; }
const put = (g, geo, mat, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = cast; g.add(m); return m; };
// n moving things that never leave the sphere of radius r round (0, y, 0)
const mover = (g, geo, mat, n, r, y = 0, cast = true) => { const m = new THREE.InstancedMesh(geo, mat, n); m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, y, 0), r); m.castShadow = cast; g.add(m); return m; };
const set = (m, i, x, y, z, rx, ry, rz) => m.setMatrixAt(i, m4.compose(v4.set(x, y, z), q4.setFromEuler(e4.set(rx, ry, rz)), s4));

// THE SUNFLOWER: a giant wheel like a flower, petals of light round a golden face, parasol gondolas
export function giantWheel(K, x, y, z, ry, R = 46) {
  const g = group(K, x, y, z, ry), H = R + 9, rim = new THREE.Group(), N = 16;
  rim.position.y = H;
  g.add(rim);
  const legs = [];
  for (const sd of [-1, 1]) for (const k of [-1, 1]) legs.push(bar([0, H, sd * 5], [k * R * 0.52, 0, sd * 13], 1.0, WHITE, 8));
  legs.push(bar([0, H, -7], [0, H, 7], 2.2, GOLD, 12), cyl(R * 0.62, R * 0.66, 2.4, 0, 0.4, 0, 0xc83a5a, 32), box(22, 5, 12, 0, 3.6, 9, CREAM), box(24, 0.8, 14, 0, 6.4, 9, RED));
  put(g, merge(legs), K.paint);
  const parts = [], b = new Bulbs(K.bulbMat);
  for (const sd of [-1, 1]) {
    parts.push(colored(new THREE.TorusGeometry(R, 0.45, 6, 72).translate(0, 0, sd * 2.4), WHITE), colored(new THREE.TorusGeometry(R * 0.55, 0.3, 5, 48).translate(0, 0, sd * 2.4), GOLD));
    b.ring(0, 0, sd * 3, R, 144, [0xffc23a, 0xffffff], { up: true, wave: 9, size: 0.6 }); b.ring(0, 0, sd * 3, R * 0.55, 72, [0xff7ad0], { up: true, wave: 6, size: 0.5 });
  }
  for (let k = 0; k < N; k++) {
    const a = (k / N) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    parts.push(bar([c * 6, s * 6, 2.4], [c * R, s * R, 2.4], 0.22, WHITE, 5), bar([c * 6, s * 6, -2.4], [c * R, s * R, -2.4], 0.22, WHITE, 5));
    for (const sd of [-1, 1]) for (let j = 0; j < 20; j++) { // a petal between two spokes
      const f = j / 19, w = Math.sin(f * Math.PI) * 0.15, r = R * (0.2 + 0.74 * f);
      for (const o of [-w, w]) b.add(Math.cos(a + o) * r, Math.sin(a + o) * r, sd * 3, HUES[k % 6], { size: 0.5, ph: f * 1.6 + k / N, rate: 0.55 });
    }
  }
  parts.push(colored(new THREE.CylinderGeometry(7, 7, 6.6, 28).rotateX(Math.PI / 2), GOLD));
  put(rim, merge(parts), K.paint);
  const face = []; // the flower smiles, both ways
  for (const sd of [-1, 1]) { for (const ex of [-2.2, 2.2]) face.push(ball(0.9, ex, 1.6, sd * 3.4, 0x40240c, 8, 1, 1.4, 0.4)); face.push(colored(new THREE.TorusGeometry(3.4, 0.45, 6, 16, Math.PI).rotateZ(Math.PI).translate(0, 0, sd * 3.4), 0x40240c)); }
  const smile = put(g, merge(face).translate(0, H, 0), K.paint, false);
  b.mesh(rim, K.thin);
  const cab = merge([cyl(1.7, 1.2, 1.5, 0, -3.3, 0, WHITE, 12), cyl(0.09, 0.09, 3.4, 0, -1.4, 0, GOLD, 5), stripes(12, 2.5, -0.9, 0.1, 0.4, [WHITE, 0xffe2a8]), ball(0.32, 0.6, -2.3, 0.2, 0xe0a880, 6), ball(0.32, -0.5, -2.3, -0.3, 0x9a6a48, 6)]);
  const cabs = mover(g, cab, K.paint, N, R + 5, H);
  for (let k = 0; k < N; k++) cabs.setColorAt(k, new THREE.Color(HUES[k % 6]));
  let turn = 0;
  return { r: R * 0.7, update(dt, time, wild) {
    turn += dt * (0.11 + 0.3 * wild);
    rim.rotation.z = turn; smile.rotation.z = 0;
    for (let k = 0; k < N; k++) { const a = turn + ((k + 0.5) / N) * Math.PI * 2; set(cabs, k, Math.cos(a) * R, H + Math.sin(a) * R, 0, Math.sin(time * 0.9 + k) * 0.06, 0, Math.sin(time * 1.1 + k * 2) * 0.08); }
    cabs.instanceMatrix.needsUpdate = true;
  } };
}

// a horse with its pole, nose along +z
function horseGeo() {
  const w = WHITE, leg = (x, z, a) => colored(new THREE.CylinderGeometry(0.09, 0.07, 0.95, 5).rotateX(a).translate(x, 0.75, z), w);
  return merge([ball(0.42, 0, 1.45, 0, w, 10, 0.8, 0.85, 1.7), colored(new THREE.CylinderGeometry(0.17, 0.3, 0.95, 7).rotateX(0.6).translate(0, 1.95, 0.75), w), ball(0.2, 0, 2.38, 1.12, w, 8, 0.8, 0.8, 1.7), box(0.08, 0.7, 0.4, 0, 2.15, 0.52, GOLD),
    colored(new THREE.CylinderGeometry(0.05, 0.13, 0.9, 5).rotateX(-0.7).translate(0, 1.4, -0.95), GOLD), box(0.72, 0.12, 0.7, 0, 1.82, 0, RED), leg(-0.2, 0.55, -0.7), leg(0.2, 0.5, -0.3), leg(-0.2, -0.55, 0.6), leg(0.2, -0.5, 0.35), cyl(0.05, 0.05, 5.2, 0, 2.6, 0, GOLD, 6),
    box(0.4, 0.55, 0.26, 0, 2.2, -0.05, 0x35c2ff), ball(0.17, 0, 2.64, -0.05, 0xe0a880, 6)]);
}
export function carousel(K, x, y, z, s = 1.5) {
  const g = group(K, x, y, z, 0, s), top = new THREE.Group(), b = new Bulbs(K.bulbMat);
  put(g, merge([cyl(10.4, 10.8, 0.8, 0, 0.4, 0, RED, 36), cyl(10.0, 10.0, 0.1, 0, 0.85, 0, 0xe8c890, 36)]), K.paint);
  g.add(top);
  const p = [cyl(2.3, 2.3, 6, 0, 3.6, 0, CREAM, 14), stripes(24, 11.2, 6.4, 1.2, 10, [RED, CREAM]), cyl(11.2, 11.2, 1.2, 0, 6.2, 0, GOLD, 36, true), cyl(0.9, 1.3, 1.6, 0, 10.6, 0, GOLD, 12), ball(0.7, 0, 12, 0, RED, 10)];
  for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2; p.push(box(0.7, 3.2, 0.1, 0, 3.8, 2.34, k % 2 ? 0x9ad8ff : PINK).rotateY(a), ball(0.55, Math.cos(a) * 11.2, 5.7, Math.sin(a) * 11.2, k % 2 ? RED : CREAM, 7)); }
  put(top, merge(p), K.paint);
  b.ring(0, 6.8, 0, 11.3, 72, [0xffd070, 0xffffff], { wave: 8, size: 0.4 }).ring(0, 5.6, 0, 11.3, 72, [0xff5a6a, 0xffc23a], { wave: 6, size: 0.32 });
  for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2; b.line([Math.cos(a) * 11, 6.7, Math.sin(a) * 11], [Math.cos(a) * 1.6, 9.9, Math.sin(a) * 1.6], 12, [0xffe0a0], { ph: k / 24, wave: 12, size: 0.3 }); }
  b.mesh(top, K.thin);
  put(top, cyl(2.0, 2.0, 0.3, 0, 6.35, 0, 0xffe0a0, 14).scale(4.4, 1, 4.4), glowMat(0xffd890, 0.9), false);
  const N = 26, h = mover(g, horseGeo(), K.paint, N, 13), TINT = [0xffffff, 0xffd8b0, 0xc8e8ff, 0xffc0d8, 0xd8ffd0];
  for (let k = 0; k < N; k++) h.setColorAt(k, new THREE.Color(TINT[k % 5]));
  let turn = 0;
  return { r: 12 * s, update(dt, time, wild) {
    turn -= dt * (0.5 + 0.9 * wild);
    top.rotation.y = turn;
    for (let k = 0; k < N; k++) { const out = k % 2, r = out ? 8.9 : 6.2, a = -turn + ((k >> 1) / (N / 2)) * Math.PI * 2 + out * 0.24; set(h, k, Math.cos(a) * r, 0.95 + 0.55 * Math.sin(time * 2.4 + k * 1.9), Math.sin(a) * r, 0, -a, 0); }
    h.instanceMatrix.needsUpdate = true;
  } };
}

// THE WHIRLWIND: chairs flying out on their chains round a tilting crown
export function swingRide(K, x, y, z, H = 25) {
  const g = group(K, x, y, z), crown = new THREE.Group(), b = new Bulbs(K.bulbMat), N = 32;
  const p = [cyl(1.5, 2.6, H, 0, H / 2, 0, VIOLET, 14), cyl(8, 8.6, 1, 0, 0.5, 0, 0x4a3a7a, 28)];
  for (let k = 0; k < 6; k++) p.push(cyl(1.7 + (5 - k) * 0.17, 1.72 + (5 - k) * 0.17, 0.6, 0, 3 + k * (H - 5) / 6, 0, k % 2 ? GOLD : PINK, 14));
  put(g, merge(p), K.paint);
  crown.position.y = H;
  g.add(crown);
  put(crown, merge([stripes(16, 10, 0.4, 0.8, 5.4, [VIOLET, GOLD]), cyl(10, 9.2, 1.4, 0, -0.2, 0, PINK, 32), cyl(9.2, 3, 1.2, 0, -1.4, 0, 0x5a2aa0, 32), ball(1.1, 0, 6, 0, GOLD, 10)]), K.paint);
  b.ring(0, 0.6, 0, 10.2, 60, [0xff7ad0, 0xffffff], { wave: 10, size: 0.5 }).ring(0, -0.9, 0, 9.6, 60, [0xb48aff], { wave: 6, size: 0.45 });
  for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; b.line([Math.cos(a) * 10, 0.6, Math.sin(a) * 10], [Math.cos(a), 5.3, Math.sin(a)], 10, [0xffd070], { ph: k / 16, wave: 10, size: 0.42 }); }
  b.mesh(crown, K.thin);
  const tb = new Bulbs(K.bulbMat);
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; tb.line([Math.cos(a) * 2.7, 1.5, Math.sin(a) * 2.7], [Math.cos(a) * 1.65, H - 2, Math.sin(a) * 1.65], 24, [0x35d6ff, 0xffffff], { wave: 12, ph: k / 8, size: 0.4 }); }
  tb.mesh(g, K.thin);
  // a chair hangs from the origin, chains and all
  const L = 11.5, chair = merge([...[-0.28, 0.28].map((o) => bar([o * 0.4, 0, 0], [o, -L, 0], 0.03, 0xd8dce8, 3)), box(0.75, 0.1, 0.6, 0, -L, 0, RED), box(0.75, 0.6, 0.08, 0, -L + 0.3, -0.3, RED), ridersGeo(true, [[0, 0]]).translate(0, -L - 1.0, 0.05), box(0.2, 0.2, 0.75, -0.14, -L - 0.05, 0.5, 0x2a3458), box(0.2, 0.2, 0.75, 0.14, -L - 0.05, 0.5, 0x2a3458)]);
  const chairs = mover(crown, chair, K.paint, N, 24);
  let turn = 0, out = 0.8;
  return { r: 24, update(dt, time, wild) {
    turn += dt * (0.95 + 0.5 * wild);
    out += (0.86 + 0.14 * Math.sin(time * 0.35) + 0.12 * wild - out) * Math.min(1, dt);
    crown.rotation.set(Math.sin(time * 0.4) * 0.14, turn, Math.cos(time * 0.4) * 0.14, 'ZXY');
    for (let k = 0; k < N; k++) { const r = k % 2 ? 9 : 7.2, a = (k / N) * Math.PI * 2; m4.makeRotationY(-a + Math.PI / 2); m4.multiply(rx4(-(out + (k % 2) * 0.05))); m4.setPosition(Math.cos(a) * r, -0.9, Math.sin(a) * r); chairs.setMatrixAt(k, m4); }
    chairs.instanceMatrix.needsUpdate = true;
  } };
}
const r4 = new THREE.Matrix4(), rx4 = (a) => r4.makeRotationX(a);

// GRAVITY'S CALLING: a drop tower; the ring of seats creeps up, waits, and falls
export function dropTower(K, x, y, z, H = 82) {
  const g = group(K, x, y, z), p = [cyl(8, 8.6, 1.4, 0, 0.7, 0, 0x274a9a, 8), cyl(4.4, 3.2, 4, 0, H + 1, 0, RED, 8), cyl(0.3, 2.6, 12, 0, H + 8, 0, WHITE, 8), ball(1, 0, H + 14.5, 0, GOLD, 8)], b = new Bulbs(K.bulbMat);
  for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + 0.785, c = Math.cos(a) * 2.6, s = Math.sin(a) * 2.6; p.push(bar([c, 0, s], [c, H, s], 0.32, BLUE, 6)); b.line([c * 1.16, 2, s * 1.16], [c * 1.16, H, s * 1.16], 90, [0x35d6ff, 0xffffff, 0x2a6cff], { wave: 15, size: 0.55 }); }
  for (let h = 2, k = 0; h < H - 4; h += 4.4, k++) for (let j = 0; j < 4; j++) { const a = (j / 4) * Math.PI * 2 + 0.785, c = a + Math.PI / 2; p.push(bar([Math.cos(a) * 2.6, h, Math.sin(a) * 2.6], [Math.cos(c) * 2.6, h + 4.4, Math.sin(c) * 2.6], 0.12, k % 2 ? GOLD : WHITE, 4)); }
  b.ring(0, H + 2.4, 0, 4.7, 30, [0xff4b5c, 0xffc23a], { wave: 6, size: 0.6 }).line([0, H + 3, 0], [0, H + 14, 0], 12, [0xff4b5c], { size: 0.6, wave: 4 });
  put(g, merge(p), K.paint); b.mesh(g, K.thin);
  const ring = new THREE.Group(), seats = [[cyl(4.6, 4.6, 1.2, 0, 0, 0, RED, 16, true)], [cyl(5.2, 4.7, 0.3, 0, 0.7, 0, GOLD, 16, true)]].flat();
  for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; seats.push(merge([box(0.9, 1.7, 0.3, 0, 0.1, 4.8, k % 2 ? GOLD : WHITE), ridersGeo(true, [[0, 5.3]]).translate(0, -1.2, 0)]).rotateY(a)); }
  put(ring, merge(seats), K.paint);
  const rb = new Bulbs(K.bulbMat).ring(0, -0.8, 0, 5.4, 36, [0xffffff, 0xffc23a], { wave: 6, size: 0.6 });
  rb.mesh(ring, K.thin);
  g.add(ring);
  let t = 6; // seconds into its round: 12 up, 2.5 waiting, the fall, a rest at the bottom
  return { r: 10, update(dt, time, wild) {
    t = (t + dt * (1 + 0.7 * wild)) % 21;
    const top = H - 4, fall = t - 14.5, low = 5;
    const hgt = t < 12 ? low + (top - low) * smooth(0, 12, t) : fall < 0 ? top : Math.max(low, top - 13 * fall * fall) + (fall > 2.4 ? 2.2 * Math.exp(-(fall - 2.4) * 2.2) * Math.abs(Math.sin((fall - 2.4) * 3.4)) : 0);
    ring.position.y = hgt; ring.rotation.y = t < 12 ? t * 0.35 : 4.2;
  } };
}

// THE BLACK PUDDING: a pirate ship swinging between two masts
export function pirateShip(K, x, y, z, ry) {
  const g = group(K, x, y, z, ry), arm = new THREE.Group(), H = 21, b = new Bulbs(K.bulbMat), p = [], WOOD = 0x8a4a22;
  for (const sd of [-1, 1]) for (const k of [-1, 1]) { p.push(bar([k * 11, 0, sd * 6.5], [0, H, sd * 6.5], 0.6, RED, 8)); b.line([k * 11, 0.5, sd * 7.2], [0, H, sd * 7.2], 26, [0xffc23a, 0xff4b5c], { wave: 8, size: 0.48 }); }
  p.push(bar([0, H, -7.4], [0, H, 7.4], 0.8, GOLD, 10), box(30, 0.8, 17, 0, 0.2, 0, 0x5a3a2a));
  put(g, merge(p), K.paint); b.mesh(g, K.thin);
  arm.position.y = H;
  g.add(arm);
  // the hull along x: a row of ribs lofted into a boat, prow and stern swept up
  const pos = [], n = 16, side = 7;
  const at = (i, j) => { const f = i / n * 2 - 1, w = 3.6 * Math.pow(Math.max(0, 1 - Math.abs(f) ** 2.6), 0.6) + 0.15, keel = -H + 4.2 + Math.abs(f) ** 2.4 * 5.6, rim = keel + 4.4 - Math.abs(f) * 0.8, a = (j / side) * Math.PI; return [f * 11.5, rim - Math.sin(a) * (rim - keel), Math.cos(a) * w]; };
  for (let i = 0; i < n; i++) for (let j = 0; j < side; j++) { const [a, c, d, e] = [at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)]; pos.push(...a, ...c, ...d, ...d, ...c, ...e); }
  const hull = new THREE.BufferGeometry();
  hull.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  hull.computeVertexNormals();
  const parts = [colored(hull, 0x5a2c12, 0xb8662c), box(17, 0.3, 5.4, 0, -H + 6.8, 0, WOOD), ball(0.9, 11.8, -H + 12.6, 0, GOLD, 8), box(3.4, 2.6, 4.6, -9.2, -H + 11, 0, WOOD), box(3.8, 0.3, 5, -9.2, -H + 12.4, 0, GOLD)];
  for (const sd of [-1, 1]) for (const k of [-1, 1]) parts.push(bar([0, 0, sd * 5], [k * 5.5, -H + 8, sd * 3.2], 0.28, GOLD, 6));
  const seats = [];
  for (const sx of [-7, -5, -3, 3, 5, 7]) for (const sz of [-1.8, -0.6, 0.6, 1.8]) seats.push([sz, sx]);
  parts.push(ridersGeo(true, seats).rotateY(Math.PI / 2).translate(0, -H + 6.4, 0), bar([0, -H + 6.8, 0], [0, -3.5, 0], 0.3, WOOD, 7), box(0.14, 5.5, 7, 0.3, -H + 14, 0, 0x1c1c24), ball(1, 0.5, -H + 14.6, 0, WHITE, 8, 0.3), box(0.2, 0.4, 3, 0.45, -H + 12.8, 0, WHITE));
  put(arm, merge(parts), K.paint);
  const ab = new Bulbs(K.bulbMat);
  for (const sd of [-1, 1]) ab.line([-11, -H + 13, sd * 1], [11, -H + 13, sd * 1], 40, [0xffd070, 0xffffff], { sag: 5.2, wave: 8, size: 0.45 });
  ab.mesh(arm, K.thin);
  return { r: 17, update(dt, time, wild) { arm.rotation.z = Math.sin(time * 1.15) * (0.95 + 0.35 * wild); } };
}

// THE OCTOPUS: a grinning giant whose eight arms swing people about
export function octopus(K, x, y, z) {
  const g = group(K, x, y, z), P1 = 0xff5a8a, P2 = 0xffb0c8, b = new Bulbs(K.bulbMat), body = new THREE.Group(), N = 8, SEG = 7;
  const p = [ball(5.2, 0, 9.5, 0, P1, 20, 1, 1.15, 1), cyl(5, 6.4, 4.6, 0, 4.2, 0, P1, 18), cyl(14.5, 15, 0.8, 0, 0.4, 0, 0x2a5aa0, 36)];
  for (const a of [0, Math.PI]) for (const sd of [-1, 1]) { const ex = Math.sin(a + sd * 0.42), ez = Math.cos(a + sd * 0.42); p.push(ball(1.5, ex * 4.7, 11.2, ez * 4.7, WHITE, 10), ball(0.75, ex * 6, 11.3, ez * 6, 0x15101c, 8)); }
  for (const a of [0, Math.PI]) p.push(colored(new THREE.TorusGeometry(1.9, 0.3, 6, 12, Math.PI).rotateZ(Math.PI).translate(0, 8.6, 5.1).rotateY(a), 0x7a1c3a));
  p.push(stripes(12, 4, 14.2, 1.4, 17.5, [BLUE, GOLD]), cyl(5.4, 5.4, 0.4, 0, 14.1, 0, BLUE, 18), ball(0.8, 0, 18, 0, GOLD, 8));
  put(body, merge(p), K.paint);
  b.ring(0, 14.4, 0, 5.6, 28, [0xffd070, 0xffffff], { size: 0.45 }).ring(0, 0.9, 0, 14.8, 60, [0x35d6ff, 0xff7ad0], { wave: 8, size: 0.45 }).mesh(body, K.thin);
  g.add(body);
  const seg = mover(g, colored(new THREE.SphereGeometry(1, 9, 7), 0xffffff), K.paint, N * SEG, 18, 6), sucker = mover(g, colored(new THREE.SphereGeometry(0.42, 6, 5), P2), K.paint, N * SEG, 18, 6, false);
  for (let i = 0; i < N * SEG; i++) seg.setColorAt(i, new THREE.Color(i % 2 ? P1 : 0xff7aa0));
  const pod = merge([cyl(1.7, 1.3, 1.3, 0, 0, 0, WHITE, 12, true), cyl(1.3, 1.3, 0.15, 0, -0.6, 0, GOLD, 12), cyl(1.85, 1.75, 0.25, 0, 0.7, 0, GOLD, 12, true), ridersGeo(true, [[-0.5, 0], [0.5, 0]]).translate(0, -1, 0)]);
  const pods = mover(g, pod, K.paint, N, 19, 6);
  for (let k = 0; k < N; k++) pods.setColorAt(k, new THREE.Color(HUES[k % 6]));
  let turn = 0;
  return { r: 15, update(dt, time, wild) {
    turn += dt * (0.7 + 0.6 * wild);
    body.rotation.y = Math.sin(time * 0.5) * 0.5;
    for (let k = 0; k < N; k++) {
      const a = turn + (k / N) * Math.PI * 2, lift = Math.sin(turn * 2.1 + k * 2.4) * 3.2, c = Math.cos(a), s = Math.sin(a);
      for (let j = 0; j < SEG; j++) {
        const f = (j + 0.6) / SEG, r = 3.5 + f * 9.6, h = 5.6 + Math.sin(f * Math.PI) * 2.6 + lift * f * f, i = k * SEG + j;
        s4.setScalar(1.5 - f * 0.75); set(seg, i, c * r, h, s * r, 0, 0, 0); s4.setScalar(1);
        set(sucker, i, c * r, h - 1.25 + f * 0.65, s * r, 0, 0, 0);
      }
      set(pods, k, c * 14, 4.4 + lift, s * 14, 0, -turn * 2.6 + k, Math.sin(turn * 2.1 + k * 2.4) * 0.16);
    }
    seg.instanceMatrix.needsUpdate = sucker.instanceMatrix.needsUpdate = pods.instanceMatrix.needsUpdate = true;
  } };
}

// bumper cars under a lit roof, open on all sides
export function bumperCars(K, x, y, z, ry, w = 34, d = 20) {
  const g = group(K, x, y, z, ry), b = new Bulbs(K.bulbMat), p = [box(w, 0.5, d, 0, 0.2, 0, 0x35304a), box(w + 3, 1.2, d + 3, 0, 7.2, 0, BLUE), box(w + 1, 0.5, d + 1, 0, 8, 0, GOLD)];
  for (const sx of [-1, 1]) for (const f of [-1, 0, 1]) p.push(box(0.7, 7, 0.7, sx * (w / 2), 3.5, f * (d / 2), f ? PINK : GOLD), box(sx > 0 ? w : 0.4, 0.7, 0.4, 0, 0.7, sx * (d / 2), WHITE));
  for (const sx of [-1, 1]) p.push(box(0.4, 0.7, d, sx * (w / 2), 0.7, 0, WHITE));
  put(g, merge(p), K.paint);
  put(g, new THREE.BoxGeometry(w - 1, 0.15, d - 1).translate(0, 6.55, 0), glowMat(0xffe6c0, 1.5), false);
  for (const [a, c] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) for (const h of [6.8, 7.7]) b.line([a[0] * (w / 2 + 1.7), h, a[1] * (d / 2 + 1.7)], [c[0] * (w / 2 + 1.7), h, c[1] * (d / 2 + 1.7)], Math.round((a[0] === c[0] ? d : w) / 0.9), h > 7 ? [0xffc23a] : [0xff7ad0, 0x35d6ff], { wave: 7, size: 0.4 });
  b.mesh(g, K.thin);
  const sign = put(g, new THREE.PlaneGeometry(16, 3), new THREE.MeshBasicMaterial({ map: textTexture('BUMP & RUN', { bg: '#1a2a6a', fg: '#ffe28a', accent: '#ff5fa8' }), side: THREE.DoubleSide }), false);
  sign.position.set(0, 9.9, d / 2 + 1);
  const car = merge([cyl(1.15, 1.25, 0.5, 0, 0.6, 0, 0x20222c, 14).scale(0.85, 1, 1.25), colored(new THREE.SphereGeometry(1.05, 12, 7, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.85, 0.65, 1.25).translate(0, 0.8, 0), WHITE), cyl(0.04, 0.04, 5.2, 0, 4, -1.0, 0xc8d0e0, 4), ridersGeo(false, [[0, -0.1]]).translate(0, 0.1, 0)]);
  const N = 11, cars = mover(g, car, K.paint, N, w);
  for (let k = 0; k < N; k++) cars.setColorAt(k, new THREE.Color(HUES[k % 6]));
  const at = (k, t, o) => { o[0] = Math.sin(t * (0.42 + k * 0.031) + k * 2.1) * (w / 2 - 2.6); o[1] = Math.sin(t * (0.57 + k * 0.043) + k * 1.3) * (d / 2 - 2.4); return o; }, A = [0, 0], B = [0, 0];
  let t = 0;
  return { r: 20, update(dt, time, wild) {
    t += dt * (1 + wild);
    for (let k = 0; k < N; k++) { at(k, t, A); at(k, t + 0.1, B); set(cars, k, A[0], 0.4, A[1], 0, Math.atan2(B[0] - A[0], B[1] - A[1]), 0); }
    cars.instanceMatrix.needsUpdate = true;
  } };
}

// a helter-skelter: a striped tower with a slide winding down it
export function helterSkelter(K, x, y, z, H = 27) {
  const g = group(K, x, y, z), p = [cyl(8.6, 9, 0.8, 0, 0.4, 0, 0x3a4a8a, 20)], b = new Bulbs(K.bulbMat), n = 8;
  for (let k = 0; k < n; k++) p.push(cyl(5.4 - (k + 1) * 0.28, 5.4 - k * 0.28, H / n, 0, (k + 0.5) * H / n, 0, k % 2 ? CREAM : RED, 18, true));
  p.push(cyl(4.6, 3.4, 1, 0, H + 0.3, 0, GOLD, 18), stripes(14, 4.8, H + 3.6, 0.2, H + 9.5, [RED, GOLD]), cyl(2.4, 2.4, 3, 0, H + 2.2, 0, 0xffe0a0, 10), bar([0, H + 9, 0], [0, H + 13, 0], 0.12, WHITE), box(2.6, 1.3, 0.1, 1.4, H + 12.2, 0, PINK));
  const turns = 3.6, N = 84, pos = [];
  const at = (k, o) => { const f = k / N, a = f * turns * Math.PI * 2, r = 5.4 - 2.2 * f + o; return [Math.cos(a) * r, 0.6 + f * (H - 1.4) + (o > 1.6 ? 0.7 : 0), Math.sin(a) * r]; };
  for (let k = 0; k < N; k++) for (const [o, i] of [[0, 1.5], [1.5, 2.3]]) { const [a, c, d, e] = [at(k, o), at(k + 1, o), at(k, i), at(k + 1, i)]; pos.push(...a, ...c, ...d, ...d, ...c, ...e); }
  const slide = new THREE.BufferGeometry();
  slide.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); slide.computeVertexNormals();
  p.push(colored(slide, 0x2ac8d8));
  put(g, merge(p), K.paint);
  for (let k = 0; k <= N; k++) { const c = at(k, 2.3); b.add(c[0], c[1] + 0.8, c[2], [0xffd070, 0xffffff][k % 2], { ph: -k / 8, size: 0.42, rate: 1.4 }); }
  b.ring(0, H + 3.8, 0, 4.9, 26, [0xff4b5c, 0xffc23a], { size: 0.45 }).mesh(g, K.thin);
  const kids = mover(g, ridersGeo(true, [[0, 0]]).translate(0, -0.7, 0), K.paint, 4, 9, H / 2);
  kids.boundingSphere.radius = H;
  return { r: 10, update(dt, time) {
    for (let k = 0; k < 4; k++) { const f = 1 - ((time * 0.16 + k / 4) % 1), c = at(f * N, 0.9); set(kids, k, c[0], c[1], c[2], 0, -f * turns * Math.PI * 2 + Math.PI, 0); }
    kids.instanceMatrix.needsUpdate = true;
  } };
}

// the big top
export function bigTop(K, x, y, z, R = 21) {
  const g = group(K, x, y, z), b = new Bulbs(K.bulbMat), p = [stripes(24, R, 0, R, 8, [RED, CREAM]), stripes(24, R + 1.4, 8, R * 0.46, 17, [RED, CREAM], 1), stripes(24, R * 0.46, 17, 1, 25, [RED, CREAM], 1), cyl(R + 1.45, R + 1.45, 1.1, 0, 7.7, 0, GOLD, 48, true)];
  for (let k = 0; k < 4; k++) { const a = (k / 4) * 6.283 + 0.6, c = Math.cos(a) * R * 0.46, s = Math.sin(a) * R * 0.46; p.push(bar([c, 16, s], [c, 25, s], 0.16, WHITE), box(3, 1.5, 0.12, c + 1.5, 24.2, s, HUES[k])); }
  p.push(bar([0, 24, 0], [0, 32, 0], 0.2, WHITE), box(4.4, 2.2, 0.12, 2.2, 30.8, 0, PINK));
  put(g, merge(p), K.paint);
  b.ring(0, 8.3, 0, R + 1.6, 120, [0xffd070, 0xffffff, 0xff4b5c], { wave: 9, size: 0.5 });
  for (let k = 0; k < 12; k++) { const a = (k / 12) * 6.283; b.line([Math.cos(a) * (R + 1.4), 8.4, Math.sin(a) * (R + 1.4)], [Math.cos(a), 25, Math.sin(a)], 26, [0xffe0a0], { sag: 0.9, ph: k / 12, wave: 13, size: 0.45 }); }
  b.mesh(g, K.thin);
  return { r: R, update() {} };
}

// THE LAUGHING CLOWN over the entrance: the road runs through his mouth, his eyes follow the race.
// (local z along the road, he looks back down it; w: half the width of the mouth)
export function clownGate(K, p, w = 14.2) {
  const root = group(K, p.x, p.y, p.z, p.heading), g = new THREE.Group(), b = new Bulbs(K.bulbMat), SKIN = 0xffe9d8;
  root.add(g);
  const face = new THREE.Shape(), mouth = new THREE.Path();
  face.moveTo(-23, -2);
  face.bezierCurveTo(-32, 8, -31, 26, -25, 36); face.bezierCurveTo(-18, 48, 18, 48, 25, 36); face.bezierCurveTo(31, 26, 32, 8, 23, -2); face.lineTo(-23, -2);
  mouth.moveTo(-w, -1.9); mouth.lineTo(-w, 5); mouth.bezierCurveTo(-w, 15.5, -7, 14, 0, 13.4); mouth.bezierCurveTo(7, 14, w, 15.5, w, 5); mouth.lineTo(w, -1.9); mouth.lineTo(-w, -1.9);
  face.holes.push(mouth);
  const parts = [colored(new THREE.ExtrudeGeometry(face, { depth: 7, bevelEnabled: true, bevelSize: 2.2, bevelThickness: 2.4, bevelSegments: 4, curveSegments: 20 }).translate(0, 0, -3.5), SKIN)];
  const lip = new THREE.CatmullRomCurve3([[-w - 1.6, -1], [-w - 1.9, 6], [-w * 0.86, 13.6], [-6.5, 15.6], [0, 15], [6.5, 15.6], [w * 0.86, 13.6], [w + 1.9, 6], [w + 1.6, -1]].map(([x, y]) => new THREE.Vector3(x, y, -6)));
  parts.push(colored(new THREE.TubeGeometry(lip, 50, 1.6, 8), RED));
  // the corners of the grin, curling up over the cheeks
  for (const sd of [-1, 1]) {
    const grin = new THREE.CatmullRomCurve3([[w + 1.4, 3], [w + 4.2, 4.4], [w + 7.6, 8.4], [w + 9.4, 14], [w + 9.2, 19]].map(([x, y], i) => new THREE.Vector3(sd * x, y, -5.8 + i * 0.35)));
    parts.push(colored(new THREE.TubeGeometry(grin, 20, 1.25, 8), RED), ball(1.7, sd * (w + 9.2), 19.4, -4.4, RED, 10));
    for (let k = 1; k <= 16; k++) { const c = grin.getPoint(k / 16); b.add(c.x, c.y, c.z - 1.6, k % 2 ? 0xffd070 : 0xffffff, { ph: k / 7, size: 0.5, rate: 1.3 }); }
  }
  for (let k = -5; k <= 5; k++) { const x = k * 2.35; parts.push(box(2.1, 2.9, 1.6, x, 13.6 - Math.abs(k) * 0.05, -4.6, WHITE)); } // teeth
  parts.push(ball(4.6, 0, 21.4, -8.4, 0xff1e2e, 20), ball(4.6, -16.6, 17.5, -5.2, 0xff9aa8, 14, 1, 1, 0.4), ball(4.6, 16.6, 17.5, -5.2, 0xff9aa8, 14, 1, 1, 0.4));
  for (const sd of [-1, 1]) {
    parts.push(ball(8, sd * 9.8, 30.8, -3.6, 0x58bcf4, 18, 1, 1.12, 0.45), ball(6.4, sd * 9.6, 30.5, -4.2, WHITE, 18, 1, 1.2, 0.55), colored(new THREE.TorusGeometry(7, 0.9, 6, 18, 1.9).rotateZ(0.62).scale(1, 1.25, 1).translate(sd * 9.6, 31.5, -7.4), 0x2a50e8)); // eyes and brows
    parts.push(colored(new THREE.ConeGeometry(2.4, 7.5, 4).rotateZ(Math.PI).translate(sd * 9.6, 20.6, -5.4), 0x2a50e8)); // the painted tears
    for (const [hx, hy, r] of [[27, 32, 7.6], [31, 24, 7], [30, 15, 6], [24, 39, 6.4], [35, 30, 5.4]]) parts.push(ball(r, sd * hx, hy, 1, hx % 2 ? 0xff7a1e : 0xff9a2e, 12)); // hair
  }
  parts.push(cyl(8.6, 9.6, 15, 0, 53.5, 1, 0x3a2ab0, 22), cyl(15.5, 15.5, 1.5, 0, 46, 1, 0x3a2ab0, 26), cyl(9.75, 9.95, 3.4, 0, 48.4, 1, GOLD, 22), ball(2.6, 8.4, 52, -5, PINK, 8), cyl(0.2, 0.2, 7, 8.4, 56, -5, 0x3aa84a, 5));
  // bow tie, split either side of the road
  for (const sd of [-1, 1]) parts.push(colored(new THREE.ConeGeometry(5.4, 11, 4).rotateZ(sd * Math.PI / 2).scale(1, 1, 0.4).translate(sd * 21.6, 1.4, -8), TEAL));
  put(g, merge(parts), K.paint);
  const board = put(g, new THREE.PlaneGeometry(38, 7.6), new THREE.MeshBasicMaterial({ map: textTexture('COASTER PARK', { bg: '#7a0f2a', fg: '#ffe9a8', accent: '#ffc040', font: 'italic 900 132px Bahnschrift, "Segoe UI", sans-serif' }) }), false);
  board.position.set(0, 41, -8.4); board.rotation.y = Math.PI;
  const back = put(g, merge([box(39.4, 9, 1, 0, 41, -7.7, GOLD)]), K.paint);
  back.castShadow = false;
  const pupils = [-1, 1].map((sd) => put(g, merge([colored(new THREE.SphereGeometry(2.7, 14, 9).scale(1, 1, 0.35), 0x2050e0), ball(1.5, 0, 0, -0.7, 0x08080c, 10, 1, 1, 0.4), ball(0.6, 0.8, 0.9, -1.3, WHITE, 6)]), K.paint, false));
  for (let k = 0; k <= 60; k++) { const c = lip.getPoint(k / 60); b.add(c.x, c.y, -8, k % 2 ? 0xffd070 : 0xffffff, { ph: k / 7, size: 0.55, rate: 1.3 }); }
  for (const [y, w2] of [[37, 19.8], [45, 19.8]]) b.line([-w2, y, -8.8], [w2, y, -8.8], 34, [0xffc23a, 0xff4b5c], { wave: 6, size: 0.55 });
  for (const x of [-19.8, 19.8]) b.line([x, 37, -8.8], [x, 45, -8.8], 8, [0xffc23a, 0xff4b5c], { wave: 6, size: 0.55 });
  b.ring(0, 47, 1, 15.6, 44, [0x35d6ff, 0xffffff], { size: 0.55 });
  for (let k = 0; k < 46; k++) { const a = Math.PI * (k / 45); b.add(Math.cos(a) * 28.2, 10 + Math.sin(a) * 35 - (k === 0 || k === 45 ? 6 : 0), -6.4, 0xff7ad0, { ph: k / 6, size: 0.45 }); }
  b.mesh(g, K.thin);
  const to = new THREE.Vector3();
  let laugh = 0;
  return { r: 34, g: root, update(dt, time, wild, focus) {
    laugh += ((focus && Math.hypot(focus.x - p.x, focus.z - p.z) < 210 ? 1 : 0.25) + wild * 0.6 - laugh) * Math.min(1, dt * 2);
    const ha = Math.abs(Math.sin(time * 5.2)) * laugh * (Math.sin(time * 0.9) > -0.4 ? 1 : 0.2);
    g.position.y = ha * 0.5; g.rotation.z = Math.sin(time * 2.6) * 0.012 * laugh; g.rotation.x = -ha * 0.012;
    if (focus) { to.set(focus.x, focus.y + 1, focus.z); root.worldToLocal(to); }
    pupils.forEach((m, i) => {
      const ex = (i ? 1 : -1) * 9.6, dx = to.x - ex, dy = to.y - 30.5, l = Math.hypot(dx, dy, to.z + 6) || 1, k = to.z > 20 ? 0.4 : 1; // (once past, he squints after you)
      m.position.set(ex + Math.max(-3, Math.min(3, (dx / l) * 9)) * k, 30.5 + Math.max(-3.6, Math.min(3, (dy / l) * 6)) * k, -7.75);
    });
  } };
}

// THE PENDULUM: a wheel of seats on a long arm, swinging higher and higher between two great legs
export function pendulum(K, x, y, z, ry, H = 34) {
  const g = group(K, x, y, z, ry), arm = new THREE.Group(), disc = new THREE.Group(), L = H - 6, b = new Bulbs(K.bulbMat), p = [cyl(15, 15.6, 1, 0, 0.5, 0, 0x2a2a5a, 32)];
  for (const sd of [-1, 1]) for (const k of [-1, 1]) { p.push(bar([0, H, sd * 5], [k * 13, 0, sd * 9.5], 0.95, 0x24d0c4, 9)); b.line([0, H, sd * 6.2], [k * 13, 1, sd * 10.8], 40, [0x35d6ff, 0xffffff], { wave: 10, size: 0.55 }); }
  p.push(bar([0, H, -6.6], [0, H, 6.6], 1.7, GOLD, 14), ball(2, 0, H, 7, PINK, 12), ball(2, 0, H, -7, PINK, 12));
  put(g, merge(p), K.paint); b.mesh(g, K.thin);
  arm.position.y = H; disc.position.y = -L;
  g.add(arm); arm.add(disc);
  put(arm, merge([bar([0, 9, 0], [0, -L, 0], 0.8, WHITE, 10), ball(3, 0, 9.5, 0, PINK, 12), box(2.4, 2.4, 2.4, 0, 0, 0, GOLD)]), K.paint);
  new Bulbs(K.bulbMat).line([0, 7, 1.1], [0, -L + 2, 1.1], 46, [0xffc23a, 0xff5fa8], { wave: 9, size: 0.55 }).line([0, 7, -1.1], [0, -L + 2, -1.1], 46, [0xffc23a, 0xff5fa8], { wave: 9, size: 0.55 }).mesh(arm, K.thin);
  const ring = [cyl(2.4, 1.2, 2, 0, 0, 0, GOLD, 14), colored(new THREE.TorusGeometry(6.4, 0.55, 7, 32).rotateX(Math.PI / 2), 0x8a4cff)];
  for (let k = 0; k < 18; k++) { const a = (k / 18) * Math.PI * 2; ring.push(merge([box(1.1, 1.8, 0.3, 0, 0.6, 7.0, HUES[k % 6]), ridersGeo(true, [[0, 7.5]]).translate(0, -0.8, 0)]).rotateY(a)); if (k % 3 === 0) ring.push(bar([0, 0, 0], [Math.cos(a) * 6.4, 0, Math.sin(a) * 6.4], 0.3, WHITE, 6)); }
  put(disc, merge(ring), K.paint);
  new Bulbs(K.bulbMat).ring(0, -0.8, 0, 6.6, 44, [0x35d6ff, 0xffffff, 0xff7ad0], { wave: 7, size: 0.6 }).mesh(disc, K.thin);
  let t = 0;
  return { r: 22, update(dt, time, wild) { t += dt; arm.rotation.z = Math.sin(t * 1.22) * (1.05 + 0.5 * Math.sin(t * 0.11) + 0.45 * wild); disc.rotation.y = t * 1.3; } };
}

// STORM IN A TEACUP: cups that spin on three plates on a plate that turns, round a steaming pot
export function teacups(K, x, y, z) {
  const g = group(K, x, y, z), N = 12, b = new Bulbs(K.bulbMat), pot = [cyl(15, 15.5, 0.9, 0, 0.45, 0, 0x8a3a7a, 36), cyl(14.4, 14.4, 0.1, 0, 0.92, 0, 0xffe0ec, 36), ball(3, 0, 4, 0, WHITE, 16, 1, 0.9, 1), cyl(1.7, 1.9, 0.5, 0, 6.6, 0, BLUE, 14), ball(0.6, 0, 7.3, 0, GOLD, 8), cyl(2, 2.6, 1.6, 0, 1.6, 0, BLUE, 14), bar([2.4, 3.6, 0], [5, 6, 0], 0.5, WHITE, 8), colored(new THREE.TorusGeometry(1.5, 0.32, 6, 14).translate(-3.3, 4.2, 0), WHITE)];
  for (let k = 0; k < 10; k++) { const a = k * 0.628; pot.push(ball(0.5, Math.cos(a) * 2.8, 4, Math.sin(a) * 2.8, PINK, 6)); }
  for (let k = 0; k < 6; k++) { const a = k * 1.047; pot.push(bar([Math.cos(a) * 15.6, 0, Math.sin(a) * 15.6], [Math.cos(a) * 15.6, 9, Math.sin(a) * 15.6], 0.16, WHITE)); for (let j = 1; j < 2; j++) b.line([Math.cos(a) * 15.6, 9, Math.sin(a) * 15.6], [Math.cos(a + 1.047) * 15.6, 9, Math.sin(a + 1.047) * 15.6], 18, HUES, { sag: 1.2, wave: 8, size: 0.45 }); }
  put(g, merge(pot), K.paint);
  b.ring(0, 0.9, 0, 15.3, 60, [0xff7ad0, 0xffffff], { wave: 8, size: 0.45 }).mesh(g, K.thin);
  const cup = merge([cyl(2, 1.2, 1.7, 0, 1.0, 0, WHITE, 14, true), cyl(2.3, 1.8, 0.2, 0, 0.12, 0, GOLD, 14), cyl(1.6, 1.6, 0.1, 0, 0.9, 0, 0x8a5a3a, 12), colored(new THREE.TorusGeometry(0.6, 0.14, 5, 10).translate(2.1, 1.1, 0), WHITE), ridersGeo(true, [[-0.7, 0.5], [0.7, 0.4], [0, -0.8]]).translate(0, -0.3, 0)]);
  const cups = mover(g, cup, K.paint, N, 16);
  for (let k = 0; k < N; k++) cups.setColorAt(k, new THREE.Color([0xffa0b8, 0x9ad8ff, 0xffe08a, 0xb8ffb0, 0xd0b0ff][k % 5]));
  let t = 0;
  return { r: 16, update(dt, time, wild) {
    t += dt * (1 + 0.8 * wild);
    for (let k = 0; k < N; k++) { const a = t * 0.45 + Math.floor(k / 4) * 2.094, c = -t * 1.3 + (k % 4) * 1.571; set(cups, k, Math.cos(a) * 8.9 + Math.cos(c) * 3.5, 0.95, Math.sin(a) * 8.9 + Math.sin(c) * 3.5, 0, t * (2.2 + (k % 3) * 0.5) * (k % 2 ? 1 : -1), 0); }
    cups.instanceMatrix.needsUpdate = true;
  } };
}

// a rainbow slide, eight lanes wide, people coming down on mats
export function rainbowSlide(K, x, y, z, ry) {
  const g = group(K, x, y, z, ry), W = 18, D = 30, H = 15, b = new Bulbs(K.bulbMat), p = [], N = 10, C = [0xff4b5c, 0xff9a2e, 0xffd23f, 0x4ad06a, 0x35c2ff, 0x4a6aff, 0xb47bff, 0xff7ad0];
  const h = (f) => H * (1 - f) + Math.sin(f * Math.PI * 5) * 0.7 * (1 - f * 0.4) * Math.min(1, f * 8) + 0.5; // f: 0 at the top
  for (let k = 0; k < 8; k++) for (let j = 0; j < 20; j++) { const f = j / 20, f1 = (j + 1) / 20, x0 = -W / 2 + (k + 0.5) * (W / 8), a = -D / 2 + f * D, c = -D / 2 + f1 * D, l = Math.hypot(c - a, h(f1) - h(f)); p.push(colored(new THREE.BoxGeometry(W / 8 - 0.12, 0.3, l + 0.05).rotateX(-Math.atan2(h(f1) - h(f), c - a)).translate(x0, (h(f) + h(f1)) / 2, (a + c) / 2), C[k])); }
  p.push(box(W + 2, 0.5, 6, 0, H + 0.4, -D / 2 - 3, GOLD)); for (const sx of [-1, 1]) for (const z0 of [-D / 2 - 5, -D / 2 - 0.5, -D / 4, 0]) { const t = h(Math.max(0, (z0 + D / 2) / D)); p.push(box(0.6, t, 0.6, sx * (W / 2), t / 2, z0, WHITE)); }
  for (let j = 0; j < 5; j++) p.push(box(W + 1.4, H, 0.3, 0, H / 2, -D / 2 - 6, j ? CREAM : 0x5a3aa0));
  for (const sx of [-1, 1]) { p.push(stripes(10, 3.4, H + 6, 0.2, H + 10, [RED, CREAM]).translate(sx * (W / 2 - 2), 0, -D / 2 - 3.4), cyl(0.2, 0.2, 6, sx * (W / 2 - 2), H + 3.4, -D / 2 - 3.4, WHITE)); b.line([sx * (W / 2 + 0.4), H + 1.6, -D / 2], [sx * (W / 2 + 0.4), 1.6, D / 2], 34, C, { wave: 9, size: 0.5 }); }
  put(g, merge(p), K.paint); b.mesh(g, K.thin);
  const kids = mover(g, merge([ridersGeo(true, [[0, 0]]).translate(0, -1, 0), box(0.8, 0.1, 1.5, 0, 0.05, 0.3, 0x6a4a2a)]), K.paint, N, 22, 8);
  return { r: 19, update(dt, time) {
    for (let k = 0; k < N; k++) { const f = (time * (0.22 + (k % 3) * 0.03) + k * 0.37) % 1, q = f * f * 0.55 + f * 0.45; set(kids, k, -W / 2 + ((k * 3) % 8 + 0.5) * (W / 8), h(q) + 0.2, -D / 2 + q * D, Math.atan2(h(q) - h(Math.min(1, q + 0.03)), 0.03 * D), 0, 0); }
    kids.instanceMatrix.needsUpdate = true;
  } };
}

// stalls: a striped awning over a lit counter; kinds differ in colour, what they sell and the sign on top
export function stalls(K, list) {
  const COL = [[RED, CREAM], [TEAL, CREAM], [VIOLET, GOLD], [PINK, WHITE], [0x2a9a4a, CREAM]], TOP = [
    () => [cyl(1.1, 0.8, 1.8, 0, 5.6, 0, RED, 10), ...[[0, 6.8, 0], [0.6, 6.6, 0.3], [-0.5, 6.7, 0.3], [0.1, 6.6, -0.6], [0.2, 7.2, 0.1]].map(([x, y, z]) => ball(0.55, x, y, z, 0xfff2c0, 6))], // popcorn
    () => [ball(1.3, 0, 6.4, 0, 0xff9ad0, 9, 1, 0.85, 1), bar([0, 4.6, 0], [0, 5.6, 0], 0.14, WHITE)], // candy floss
    () => [colored(new THREE.TorusGeometry(1.1, 0.5, 8, 16).translate(0, 6.3, 0), 0xd89048), colored(new THREE.TorusGeometry(1.1, 0.4, 8, 16).scale(1, 1, 0.7).translate(0, 6.3, 0.22), 0xff7ab8)], // doughnuts
    () => [colored(new THREE.ConeGeometry(0.8, 2.2, 10).rotateZ(Math.PI).translate(0, 5.8, 0), 0xe0a050), ball(0.85, 0, 7.1, 0, 0xfff0e0, 9), ball(0.65, 0, 8, 0, 0xff7a9a, 8)], // ices
    () => [ball(0.95, -0.7, 6.1, 0, 0xffa050, 8, 1, 0.9, 0.9), ball(0.42, -0.7, 7.1, 0.1, 0xffa050, 7), ball(0.9, 0.9, 6, 0, 0x9ad0ff, 8), ball(0.42, 0.9, 7, 0.1, 0x9ad0ff, 7)], // prizes: soft toys
  ];
  const b = new Bulbs(K.bulbMat);
  COL.forEach(([a, c], k) => {
    const mine = list.filter((_, i) => i % 5 === k);
    if (!mine.length) return;
    const p = [box(5.6, 1.15, 0.5, 0, 0.58, 1.9, a), box(5.8, 0.14, 0.9, 0, 1.2, 1.9, c), box(5.6, 3.4, 0.2, 0, 1.7, -1.9, 0xf0d8a8), box(0.2, 3.6, 3.8, -2.75, 1.8, 0, a), box(0.2, 3.6, 3.8, 2.75, 1.8, 0, a), ...TOP[k]()];
    for (let j = 0; j < 8; j++) { // the awning, sloping down to the front
      const x = -2.98 + (j + 0.5) * 0.745, g = new THREE.BoxGeometry(0.745, 0.1, 5.4).rotateX(0.22).translate(x, 4.05, 0.5);
      p.push(colored(g, j % 2 ? c : a), box(0.745, 0.5, 0.08, x, 3.22, 3.1, j % 2 ? c : a));
    }
    for (let j = 0; j < 7; j++) p.push(ball(0.3, -2.2 + j * 0.73, 1.5, 1.8, HUES[(j + k) % 6], 5), box(0.5, 0.7, 0.2, -2.1 + j * 0.7, 2.5, -1.7, HUES[(j * 2 + k) % 6]));
    K.scene.add(instanced(merge(p), K.paint, mine));
    K.scene.add(instanced(new THREE.PlaneGeometry(5.3, 1.7), glowMat(0xffc880, 1.15), mine.map((t) => ({ ...t, x: t.x - Math.sin(t.ry) * 1.75, y: t.y + 2.6, z: t.z - Math.cos(t.ry) * 1.75 })), { cast: false }));
  });
  for (const t of list) for (let j = 0; j < 9; j++) { const lx = -2.9 + j * 0.725, lz = 3.2; b.add(t.x + Math.cos(t.ry) * lx + Math.sin(t.ry) * lz, t.y + 3.5, t.z - Math.sin(t.ry) * lx + Math.cos(t.ry) * lz, j % 2 ? 0xffd070 : 0xffffff, { ph: j / 4, size: 0.3 }); }
  b.mesh(K.scene, K.thin);
}
