// Beside the climb and the descent of DAM BREAK: a grandstand on the hairpin, a chairlift over the
// road, the sawmill, a waterfall over the avalanche gallery, a rack railway down the northern slope.
import * as THREE from 'three';
import { colored, merge, instanced } from '../scenery.js';
import { smooth } from './damWater.js';
import { box, tube } from './damTown.js';

const O = new THREE.Object3D(), Q = [0, 0, 0];

export function damHills(env) {
  const { scene, track, ground, rand, density, town, bright } = env, { vc, steel } = town, hw = track.halfWidth;
  const V = (s, l, o = {}) => track.pointAt(track.wrapS(s), l, o);
  const mesh = (g, m = vc) => { const q = new THREE.Mesh(g, m); q.castShadow = q.receiveShadow = true; scene.add(q); return q; };
  const crowd = (g, n, m = vc) => { const q = new THREE.InstancedMesh(g, m, n); q.frustumCulled = false; scene.add(q); return q; };
  const put = (m, i, x, y, z, ry = 0, rx = 0, rz = 0, sx = 1, sy = sx, sz = sx) => { O.position.set(x, y, z); O.rotation.set(rx, ry, rz); O.scale.set(sx, sy, sz); O.updateMatrix(); m.setMatrixAt(i, O.matrix); };
  const c3 = new THREE.Color(), HUES = [0xe85a4a, 0x5aa0e8, 0xf4c84a, 0x6ac07a, 0xc88ae0, 0xf4f0e8, 0xf09a5a];

  // --- the grandstands on the hairpin: rows of people, umbrellas once it rains ---------------------------
  const seats = [], stand = [];
  for (const [s0, s1] of [[1716, 1764], [1786, 1834]]) for (let s = s0; s <= s1; s += 8) for (let r = 0; r < 5; r++) {
    const l = -(hw + 4.6 + r * 1.7), q = V(s, l), y = q.y + 0.4 + r * 1.05;
    stand.push(box(1.7, 7, 8.6, r % 2 ? 0xb8b2a4 : 0xa8a294).rotateY(q.heading).translate(q.x, y - 3.5, q.z));
    if (r === 4) stand.push(box(0.3, 1.2, 8.6, 0x2f7fc4).rotateY(q.heading).translate(V(s, l - 0.9).x, y + 0.6, V(s, l - 0.9).z));
    if (r === 0) stand.push(box(0.2, 1.3, 8.6, 0xd8323a).rotateY(q.heading).translate(V(s, l + 1).x, y - 0.1, V(s, l + 1).z));
    for (let k = 0; k < 6; k++) if (rand() < 0.45 + 0.4 * density) { const p = V(s - 3.5 + k * 1.4, l); seats.push({ x: p.x, y, z: p.z, ry: p.heading + Math.PI / 2, ph: rand() * 6.3, wave: k + s }); }
  }
  mesh(merge(stand));
  const fans = crowd(merge([box(0.5, 0.8, 0.34, 0xffffff, 0, 1, 0), box(0.44, 0.6, 0.3, 0x3a4252, 0, 0.3, 0), colored(new THREE.IcosahedronGeometry(0.22, 0).translate(0, 1.62, 0), 0xe8b896), ...[-1, 1].map((q) => box(0.12, 0.7, 0.12, 0xe8c0a0, q * 0.32, 1.75, 0))]), seats.length);
  const shades = crowd(merge([colored(new THREE.ConeGeometry(0.85, 0.42, 8, 1, true).translate(0, 2.7, 0), 0xffffff), box(0.05, 1.3, 0.05, 0x30343a, 0, 2.1, 0)]), Math.ceil(seats.length / 3), Object.assign(vc.clone(), { side: THREE.DoubleSide }));
  seats.forEach((_, i) => { fans.setColorAt(i, c3.set(HUES[(i * 5) % 7])); if (i % 3 === 0) shades.setColorAt(i / 3, c3.set(HUES[(i / 3 * 3) % 7])); });

  // --- the chairlift: low over the road, chairs up one side and down the other --------------------------------
  const X = V(1985, 0), Y = V(1985, -1), dir = [Y.x - X.x, Y.z - X.z], L0 = -86, L1 = 190; // (metres to the outside of the road)
  const poles = [L0, -34, 24, 72, 130, L1].map((l) => { const x = X.x + dir[0] * l, z = X.z + dir[1] * l; return { l, x, z, y: Math.max(ground(x, z) + 11, l > -40 && l < 40 ? X.y + 13 : -99) }; });
  const rope = (l, o, side) => { // a point on the cable l metres out, on the side going up (1) or down (-1)
    let k = 0; while (k < poles.length - 2 && l > poles[k + 1].l) k++;
    const a = poles[k], b = poles[k + 1], t = (l - a.l) / (b.l - a.l);
    o[0] = X.x + dir[0] * l - dir[1] * 2.6 * side; o[1] = a.y + (b.y - a.y) * t - 2.2 * 4 * t * (1 - t); o[2] = X.z + dir[1] * l + dir[0] * 2.6 * side; return o;
  };
  {
    const p = [], seg = [], ry = Math.atan2(dir[0], dir[1]);
    for (const q of poles) { const g = ground(q.x, q.z); p.push(tube(0.55, 0.36, q.y - g + 3, 0x4f8a78, q.x, (q.y + g) / 2 - 1.2, q.z, 8), box(6.4, 0.4, 0.5, 0x3a4a48, 0, 0, 0).rotateY(ry).translate(q.x, q.y + 0.3, q.z)); }
    for (const q of [poles[0], poles[5]]) p.push(box(8, 4, 9, 0x8a5a38, 0, 0, 0).rotateY(ry).translate(q.x, q.y - 9, q.z), box(9.4, 0.5, 10.4, 0x7a3a2a, 0, 0, 0).rotateY(ry).translate(q.x, q.y - 6.8, q.z), tube(2.9, 2.9, 0.4, 0xd06a28, q.x, q.y - 0.1, q.z, 16));
    mesh(merge(p));
    for (const sd of [-1, 1]) { let last = null; for (let i = 0; i <= 60; i++) { const q = rope(L0 + ((L1 - L0) * i) / 60, [], sd); if (last) seg.push(...last, ...q); last = q; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3));
    scene.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x20262a })));
  }
  const CH = 26, chairs = crowd(merge([box(0.1, 3, 0.1, 0x3a4248, 0, -1.5, 0), box(1.9, 0.14, 0.7, 0xd8323a, 0, -3.1, 0.2), box(1.9, 0.9, 0.12, 0xd8323a, 0, -2.6, -0.15), ...[-0.45, 0.45].flatMap((x) => [box(0.46, 0.8, 0.34, x < 0 ? 0xf4c84a : 0x5aa0e8, x, -2.6, 0.15), colored(new THREE.IcosahedronGeometry(0.21, 0).translate(x, -2, 0.18), 0xe8b896), box(0.18, 0.7, 0.18, 0x3a4252, x, -3.4, 0.6)])]), CH);

  // --- the sawmill: a log goes through the blade, a wheel of steam; stacks of trunks ------------------------------
  const mill = V(2032, hw + 19), mg = new THREE.Group(), blade = new THREE.Group(), log = new THREE.Group();
  {
    const y = town.low(mill.x, mill.z, 9) + 0.2, p = [box(12, 0.8, 26, 0x8a8274, 0, -0.2, 0), ...[-12, -4, 4, 12].flatMap((z) => [-5.4, 5.4].map((x) => box(0.5, 6, 0.5, 0x5a3c22, x, 3, z))), ...[-1, 1].map((s) => colored(new THREE.BoxGeometry(7.6, 0.35, 28).rotateZ(-s * 0.42).translate(s * 3.3, 7.4, 0), s > 0 ? 0x7a3a2a : 0x6e3426)), box(1.6, 1.6, 12, 0x6a7a80, 2.4, 0.9, 0), box(4, 5, 6, 0x9a6a3c, 3.2, 2.6, -9.6), tube(0.7, 0.55, 9, 0x5c666c, 4, 8.5, -10, 8)];
    for (let i = 0; i < 15; i++) { const r = i < 6 ? 0 : i < 11 ? 1 : 2, k = r === 0 ? i : r === 1 ? i - 5.5 : i - 10; p.push(colored(new THREE.CylinderGeometry(0.62, 0.62, 11, 8).rotateX(Math.PI / 2).translate(-9.6 - k * 1.26, 0.6 + r * 1.08, 2 + (i % 3) * 0.5), i % 2 ? 0x8a6238 : 0x7a5530)); }
    for (let i = 0; i < 4; i++) p.push(box(3.4, 0.24, 7, 0xe0b878, 9.6, 0.5 + i * 0.42, 5));
    const m = new THREE.Mesh(merge([...p, box(28, 6, 28, 0x64823c, -2, -3.4, 0)]), vc); m.castShadow = m.receiveShadow = true;
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 0.09, 18).rotateZ(Math.PI / 2), steel); blade.add(disc);
    for (let k = 0; k < 6; k++) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.96, 0.24), vc); t.rotation.x = (k / 6) * Math.PI; blade.add(t); }
    blade.position.set(0, 1.7, 0);
    log.add(new THREE.Mesh(merge([colored(new THREE.CylinderGeometry(0.7, 0.7, 8, 9).rotateX(Math.PI / 2), 0x8a6238), box(1.5, 0.3, 8.4, 0x4a5258, 0, -0.8, 0)]), vc)); log.position.set(0, 1.8, 0);
    mg.add(m, blade, log); mg.position.set(mill.x, y, mill.z); mg.rotation.y = mill.heading; scene.add(mg);
  }

  // --- a waterfall over the gallery's roof: down the cliff, across it, a curtain in front of the open side -------------
  if (env.tunnels[1]) {
    const S = 2182, W = 6.5, up = [], N = 5, roofY = V(S, 0).y + 9.6, side = -1;
    for (let k = 26; k >= 1; k--) { const l = side * (hw + 4 + k * 5); up.push(Array.from({ length: N }, (_, i) => { const w = (i / (N - 1) * 2 - 1) * W * (0.55 + 0.45 * (1 - k / 26)) + Math.sin(k * 0.7) * 2 * (k / 26), p = V(S + w, l); return [p.x, Math.max(roofY + 0.3, ground(p.x, p.z) + 0.6 + (i % 4 ? 0.4 : 0)), p.z]; })); }
    for (const l of [-(hw + 3), -4, 5, hw + 3.4]) up.push(Array.from({ length: N }, (_, i) => { const p = V(S + (i / (N - 1) * 2 - 1) * W, l); return [p.x, roofY + 0.35, p.z]; }));
    for (let k = 1; k <= 7; k++) up.push(Array.from({ length: N }, (_, i) => { const p = V(S + (i / (N - 1) * 2 - 1) * (W + k * 0.2), hw + 3.4 + Math.sqrt(k) * 1.1); return [p.x, roofY - k * k * 0.36, p.z]; }));
    env.fall(up, 'first');
  }

  // --- the rack railway beside the descent: a red train up and down ---------------------------------------------------------
  const RA = 3640, RB = 3942, RL = -(hw + 9.5), train = new THREE.InstancedMesh(merge([box(2.5, 2.3, 8.4, 0xc8242c, 0, 2, 0), box(2.56, 0.9, 8, 0x22303a, 0, 2.35, 0), box(2.7, 0.3, 8.8, 0xf0ece0, 0, 3.3, 0), box(2.56, 0.3, 8.44, 0xf4c430, 0, 1.2, 0), box(1.7, 0.7, 6.4, 0x2a2e32, 0, 0.5, 0)]), vc, 3);
  const bedY = (s) => { const q = V(s, RL); return Math.max(q.y + 0.7, ground(q.x, q.z) + 0.2); };
  {
    const p = [], n = Math.round((RB - RA) / 3);
    for (let i = 0; i <= n; i++) { const s = RA + i * 3, q = V(s, RL), y = bedY(s), dy = Math.atan2(bedY(s + 2) - bedY(s - 2), 4); p.push(...[-0.75, 0, 0.75].map((x) => box(x ? 0.14 : 0.24, 0.2, 3.1, x ? 0x9aa2a6 : 0x4a4038, x, 0.28, 0).rotateX(-dy).rotateY(q.heading).translate(q.x, y, q.z)), box(2.5, 0.2, 0.5, 0x5a4430, 0, 0.1, 0).rotateX(-dy).rotateY(q.heading).translate(q.x, y, q.z), box(3.6, 5, 3.2, 0x8e8879, 0, -2.55, 0).rotateY(q.heading).translate(q.x, y, q.z)); }
    const a = V(RB + 2, RL - 5.5), y = bedY(RB);
    p.push(box(7, 5, 11, 0xf0e4c8, 0, 2.5, 0).rotateY(a.heading).translate(a.x, y, a.z), box(8.6, 0.6, 13, 0x7a3a2a, 0, 5.3, 0).rotateY(a.heading).translate(a.x, y, a.z), box(8, 6, 12, 0x8e8879, 0, -3, 0).rotateY(a.heading).translate(a.x, y, a.z));
    const m = mesh(merge(p)); m.castShadow = false;
    train.castShadow = true; train.frustumCulled = false; scene.add(train);
  }

  // --- paragliders over the descent; when the storm comes they are down in the meadow ---------------------------------
  const wing = new THREE.PlaneGeometry(9, 2.6, 10, 1).rotateX(-Math.PI / 2), wp = wing.attributes.position;
  for (let i = 0; i < wp.count; i++) wp.setY(i, 6.4 - (wp.getX(i) / 4.5) ** 2 * 2.1);
  wing.computeVertexNormals();
  const gl = crowd(merge([colored(wing, 0xffffff), ...[-1, 1].flatMap((s) => [-1, 1].map((t) => { const g = new THREE.BoxGeometry(0.04, 6.2, 0.04); return colored(g.rotateZ(s * 0.5).translate(s * 1.6, 3, t * 0.3), 0x3a4248); })), box(0.6, 0.9, 0.7, 0x2f7fc4, 0, 0, 0), colored(new THREE.IcosahedronGeometry(0.25, 0).translate(0, 0.7, 0), 0xe8b896)]), 7, Object.assign(vc.clone(), { side: THREE.DoubleSide }));
  const mid = V(3760, 34); for (let i = 0; i < 7; i++) gl.setColorAt(i, c3.set(HUES[i]));

  const P = {};
  return {
    update(dt, time, focus, { flood, tb, state }) {
      const wet = smooth(0, 6, flood.t2), near = focus && Math.abs(focus.x - seats[0].x) < 190 && Math.abs(focus.z - seats[0].z) < 190;
      fans.visible = near;
      if (near || !fans.userData.set) { // (a wave goes round the stand; on the final lap they point at the dam and stay on their feet)
        fans.userData.set = true;
        seats.forEach((p, i) => { const w = Math.max(0, Math.sin(time * 2.4 - p.wave * 0.22)) ** 6, j = Math.abs(Math.sin(time * 7 + p.ph)) * (0.12 + 0.3 * w + (tb > 0 ? 0.14 : 0)); put(fans, i, p.x, p.y + j, p.z, p.ry + (tb > 0 ? 0.9 : 0), 0, 0, 1); if (i % 3 === 0) put(shades, i / 3, p.x, p.y + j - 0.1, p.z, 0, 0.1, 0.1, Math.max(0.001, wet)); });
        fans.instanceMatrix.needsUpdate = shades.instanceMatrix.needsUpdate = true;
      }
      shades.visible = near && wet > 0;
      chairs.visible = !focus || Math.hypot(focus.x - X.x, focus.z - X.z) < 480;
      // (once the storm is there the lift stands still, its chairs swinging)
      const span = L1 - L0, go = time * 3.2;
      for (let i = 0; i < CH; i++) { const u = (go + (i / CH) * span * 2) % (span * 2), up = u < span, q = rope(up ? L0 + u : L1 - (u - span), Q, up ? 1 : -1); put(chairs, i, q[0], q[1], q[2], Math.atan2(dir[0], dir[1]) + (up ? 0 : Math.PI), 0.05 * Math.sin(time * 1.4 + i), (0.04 + 0.2 * state.storm) * Math.sin(time * 1.1 + i * 2)); }
      chairs.instanceMatrix.needsUpdate = true;
      blade.rotation.x = time * 14; log.position.z = 6.5 * Math.sin(time * 0.5);
      for (let i = 0; i < 7; i++) { const a = time * (0.2 + i * 0.012) + i * 0.9, r = 46 + i * 9, down = smooth(0.1, 0.9, state.storm), x = mid.x + Math.cos(a) * r * 1.7, z = mid.z + Math.sin(a) * r * 0.7, y = mid.y + 20 + (i % 4) * 8 + Math.sin(a * 2.1) * 4; put(gl, i, x, y * (1 - down) + (down ? ground(x, z) - 3 : 0) * down, z, -a, 0, -0.3 * (1 - down), 1.5 * (1 - 0.98 * down)); }
      gl.instanceMatrix.needsUpdate = true;
      const run = 0.5 - 0.5 * Math.cos(time * 0.11), s0 = RA + 16 + run * (RB - RA - 34);
      for (let k = 0; k < 3; k++) { const s = s0 + (k - 1) * 9.2, q = V(s, RL, P), hy = q.heading, x = q.x, z = q.z; O.rotation.order = 'YXZ'; put(train, k, x, bedY(s) + 0.3, z, hy, -Math.atan2(bedY(s + 3) - bedY(s - 3), 6)); }
      train.instanceMatrix.needsUpdate = true;
    },
  };
}
