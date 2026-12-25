// What lives in SUNKEN CITY: a whale and her calf that cross over the north tube when the race comes,
// shoals that hang over the road and burst apart, manta rays and turtles, fields of pulsing
// jellyfish, crabs that run for it, an eel in the abyss that snaps at whoever flies over, submarines
// with searchlights, divers at work on the ruins, the colossus's lantern sweeping round, the bell
// swinging as the race comes up the nave, and the kraken watching all of it.
import * as THREE from 'three';
import { colored, merge, instanced, scatter } from '../scenery.js';
import { SEA, TUBE, smooth, glow, stone, sway } from './sunkenSea.js';
import { limb, box, bar, LANTERN } from './sunkenCity.js';

const FLAP = 'ph = float(gl_InstanceID) * 1.73;'; // (these move about: a phase of their own, not their place's)

// --- shapes, heads along +z -----------------------------------------------------------------------------
function whaleGeo() { // 36 m, back dark, belly pale with its grooves
  const g = new THREE.SphereGeometry(1, 48, 28), p = g.attributes.position, col = new Float32Array(p.count * 3), a = new THREE.Color(0x17304a), b = new THREE.Color(0x9ab4b8), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = (1 - z) / 2; // f 0 at the nose, 1 at the tail
    const w = f < 0.35 ? 1 : 1 - smooth(0.35, 1, f) * 0.86, groove = y < -0.1 && f < 0.55 ? 1 - 0.035 * Math.abs(Math.sin(Math.atan2(x, -y) * 13)) : 1;
    p.setXYZ(i, x * 4.6 * w * groove, y * (y < 0 ? 4.4 : 3.7) * w * groove + (f > 0.6 ? (f - 0.6) * 4 : 0), z * 17);
    c.copy(a).lerp(b, smooth(-0.05, -0.32, y + (f > 0.6 ? 0.2 : 0))); col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  const fin = (pts, th, hex) => { const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))); return colored(new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: false }).rotateX(Math.PI / 2), hex); };
  const parts = [g];
  for (const sd of [-1, 1]) {
    parts.push(fin([[0, 0], [sd * 3, -0.6], [sd * 9, -5], [sd * 10, -7], [sd * 7, -6], [sd * 2, -3.6], [0, -3.4]], 0.45, 0x142a40).rotateZ(sd * -0.35).translate(sd * 3.4, -1.6, 8));
    parts.push(fin([[0, 0], [sd * 2.4, 0], [sd * 6.6, -3.6], [sd * 7.2, -5.4], [sd * 4, -4.2], [0, -3]], 0.4, 0x142a40).translate(0, 1.8, -14.6));
    parts.push(colored(new THREE.SphereGeometry(0.34, 10, 8).translate(sd * 4.25, -0.5, 10.4), 0x0a1014));
  }
  parts.push(fin([[0, 0], [1.6, -2.2], [0, -2.6]], 0.3, 0x142a40).rotateZ(Math.PI / 2).translate(0.15, 3.1, -6));
  return merge(parts);
}
function mantaGeo() { // 7 m across
  const pos = [], idx = [], col = [], n = 12, m = 6, c = new THREE.Color();
  for (const under of [0, 1]) for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    const u = (i / n) * 2 - 1, f = j / m, a = Math.abs(u), front = 1.8 * (1 - Math.pow(a, 1.6)) - a * 0.7, rear = -1.5 * (1 - a) - a * 1.0;
    const th = 0.42 * (1 - a) * Math.sin(Math.min(1, f + 0.08) * 3.0) * (under ? -0.7 : 1);
    pos.push(u * 3.5, th, front + (rear - front) * f); c.set(under ? 0xe6f2ee : 0x24404e); if (!under && a > 0.18 && a < 0.4 && f < 0.4) c.set(0x9ab8b8); col.push(c.r, c.g, c.b);
    if (i < n && j < m) { const k = pos.length / 3 - 1, w = m + 1; if (under) idx.push(k, k + 1, k + w, k + 1, k + w + 1, k + w); else idx.push(k, k + w, k + 1, k + 1, k + w, k + w + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  g.setIndex(idx); g.computeVertexNormals();
  return merge([g, bar([0, 0, -1.4], [0, 0.1, -5.4], 0.09, 0x24404e), ...[-1, 1].map((s) => bar([s * 0.5, 0, 1.6], [s * 0.4, -0.15, 2.7], 0.2, 0x24404e))]);
}
function turtleGeo() {
  const p = [colored(new THREE.SphereGeometry(1, 14, 8, 0, 6.2832, 0, 1.6).scale(1.05, 0.62, 1.35), 0x4a6a3a, 0x8a7a42), colored(new THREE.SphereGeometry(1, 12, 5, 0, 6.2832, 1.5, 1.6).scale(1, 0.25, 1.28), 0xd8cc94), colored(new THREE.SphereGeometry(0.36, 10, 8).scale(0.9, 0.85, 1.2).translate(0, 0.12, 1.72), 0x7a9a5a)];
  for (const s of [-1, 1]) p.push(box(1.9, 0.1, 0.62, s * 1.75, 0, 0.75, 0x6a8a4c, null, s * 0.5), box(0.95, 0.1, 0.5, s * 1.05, 0, -1.15, 0x6a8a4c, null, s * -0.6));
  return merge(p);
}
function jellyGeo() { // 1 m across, bell up, its colour from the instance
  const bell = new THREE.SphereGeometry(0.5, 12, 6, 0, 6.2832, 0, 1.75).scale(1, 0.85, 1), p = [colored(bell, 0xffffff, 0x9a9a9a)];
  for (let k = 0; k < 7; k++) { const a = k * 0.898, r = k % 2 ? 0.34 : 0.17, L = k % 2 ? 1.7 : 1.1, w = k % 2 ? 0.025 : 0.07; const g = new THREE.PlaneGeometry(w * 2, L, 1, 4).translate(0, -L / 2 + 0.05, 0).rotateY(a * 1.7).translate(Math.cos(a) * r, 0, Math.sin(a) * r); p.push(colored(g, 0x303030, 0xe0e0e0)); }
  return merge(p);
}
function crabGeo() {
  const R = 0xe8502a, D = 0xb83418, p = [colored(new THREE.SphereGeometry(0.62, 12, 8).scale(1.3, 0.55, 0.9).translate(0, 0.5, 0), D, R)];
  for (const s of [-1, 1]) {
    for (const z of [-0.35, 0, 0.35]) p.push(bar([s * 0.6, 0.5, z], [s * 1.15, 0.75, z * 1.6], 0.11, D), bar([s * 1.15, 0.75, z * 1.6], [s * 1.45, 0, z * 2], 0.09, D));
    p.push(bar([s * 0.6, 0.5, 0.4], [s * 1.0, 0.7, 0.95], 0.14, R), colored(new THREE.SphereGeometry(0.3, 8, 6).scale(0.8, 0.6, 1.3).translate(s * 0.92, 0.8, 1.3), R), colored(new THREE.SphereGeometry(0.1, 6, 5).translate(s * 0.24, 0.95, 0.42), 0x101010), bar([s * 0.22, 0.65, 0.4], [s * 0.24, 0.92, 0.42], 0.05, D));
  }
  return merge(p);
}
function subGeo(hex) { // 9 m
  const p = [colored(new THREE.CapsuleGeometry(1.7, 4.6, 6, 18).rotateX(Math.PI / 2), hex), colored(new THREE.CylinderGeometry(0.85, 1, 1.5, 14).translate(0, 2.1, 0.3), hex), colored(new THREE.CylinderGeometry(0.08, 0.08, 1.4, 6).translate(0, 3.4, 0), 0x2a3438)];
  for (const z of [-1.6, 1.4]) p.push(colored(new THREE.TorusGeometry(1.74, 0.13, 6, 22).translate(0, 0, z), 0x2a3438));
  for (const s of [-1, 1]) p.push(box(1.6, 0.14, 1.1, s * 1.8, 0, -3, 0x2a3438), colored(new THREE.CapsuleGeometry(0.34, 3.4, 4, 8).rotateX(Math.PI / 2).translate(s * 1.2, -1.75, 0), 0x2a3438));
  p.push(box(0.14, 2.6, 1.1, 0, 0, -3.4, 0x2a3438), colored(new THREE.TorusGeometry(0.95, 0.12, 6, 18).translate(0, 0, -4.4), 0x2a3438));
  return merge(p);
}
function diverGeo() {
  const S = 0x1c2a34, Y = 0xffc21a, p = [colored(new THREE.CapsuleGeometry(0.24, 0.7, 4, 9).rotateX(Math.PI / 2), S), colored(new THREE.SphereGeometry(0.2, 9, 7).translate(0, 0.08, 0.78), 0xd8a888), box(0.34, 0.16, 0.12, 0, 0.1, 0.96, 0x7affea), colored(new THREE.CapsuleGeometry(0.15, 0.55, 4, 8).rotateX(Math.PI / 2).translate(0, 0.36, 0), Y)];
  for (const s of [-1, 1]) p.push(bar([s * 0.14, 0, -0.5], [s * 0.18, -0.02, -1.4], 0.15, S), box(0.24, 0.05, 0.62, s * 0.2, -0.02, -1.75, Y), bar([s * 0.26, 0, 0.4], [s * 0.36, -0.28, 0.95], 0.11, S));
  return merge(p).scale(1.5, 1.5, 1.5);
}
const beamMat = (k, c) => new THREE.ShaderMaterial({ // a cone of light from the origin along +z, 1 m long
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uCol: { value: new THREE.Color(c).multiplyScalar(k) } },
  vertexShader: 'varying float vL, vE; void main() { vL = position.z; vec4 mv = modelViewMatrix * vec4(position, 1.0); vE = abs(dot(normalize(normalMatrix * normal), normalize(mv.xyz))); gl_Position = projectionMatrix * mv; }',
  fragmentShader: 'uniform vec3 uCol; varying float vL, vE; void main() { gl_FragColor = vec4(uCol * vE * vE * pow(max(0.0, 1.0 - vL), 1.5), 1.0); }',
});
const beamGeo = () => new THREE.ConeGeometry(1, 1, 28, 1, true).rotateX(-Math.PI / 2).translate(0, 0, 0.5);

// --- shoals: every fish on the GPU. spin: they circle their middle (rad/s), or 0: swim on together ---------
const HUES = [[0xffd23a, 0xfff2b0], [0xff7a2a, 0xffffff], [0x5ad8ff, 0xe8ffff], [0xc8d8e0, 0xffffff], [0xff5a9a, 0xffd0e0]];
function shoal(n, { r, h, size, hue, spin }, rand) {
  const base = merge([colored(new THREE.SphereGeometry(0.5, 5, 4).scale(0.28, 0.56, 1).translate(0, 0, 0.1), HUES[hue][0], HUES[hue][1]), colored(new THREE.ConeGeometry(0.3, 0.42, 3).rotateX(Math.PI / 2).scale(0.22, 1.2, 1).translate(0, 0, -0.52), HUES[hue][0])]);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', base.attributes.position); g.setAttribute('normal', base.attributes.normal); g.setAttribute('color', base.attributes.color);
  const o = new Float32Array(n * 4), k = new Float32Array(n);
  for (let i = 0; i < n; i++) { const q = Math.sqrt(rand()); o.set([spin ? 0.35 * r + q * r * 0.65 : (rand() - 0.5) * r * 2, (rand() - 0.5) * h, rand() * 6.283, spin ? 1 : (rand() - 0.5) * r * 3.4], i * 4); k[i] = size * (0.7 + rand() * 0.6); }
  g.setAttribute('aO', new THREE.InstancedBufferAttribute(o, 4)); g.setAttribute('aK', new THREE.InstancedBufferAttribute(k, 1));
  g.instanceCount = n;
  const mat = new THREE.ShaderMaterial({
    vertexColors: true, side: THREE.DoubleSide, uniforms: { uSea: SEA.time, uSpin: { value: spin }, uScare: { value: 0 }, uFog: { value: new THREE.Color(SEA.fog) } },
    vertexShader: /* glsl */ `
      attribute vec4 aO; attribute float aK; uniform float uSea, uSpin, uScare; varying vec3 vC; varying float vD;
      void main() {
        vec3 p = position * aK, q; vec2 dir = vec2(0.0, 1.0);
        p.x += sin(position.z * 4.0 - uSea * (11.0 + uScare * 14.0) + aO.z * 7.0) * 0.13 * aK * (0.6 - position.z);
        if (abs(uSpin) > 0.0) {
          float a = aO.z + uSea * uSpin, r = aO.x * (1.0 + uScare * 2.1);
          q = vec3(cos(a) * r, aO.y + sin(uSea * 0.8 + aO.z * 3.0) * 0.6 + uScare * (3.0 + 5.0 * fract(aO.z * 3.7)), sin(a) * r);
          dir = normalize(mix(vec2(-sin(a), cos(a)) * sign(uSpin), vec2(cos(a), sin(a)), uScare * 0.7));
        } else q = vec3(aO.x * (1.0 + uScare), aO.y + sin(uSea + aO.z * 3.0) * 0.5, aO.w);
        p = vec3(p.x * dir.y + p.z * dir.x, p.y, p.z * dir.y - p.x * dir.x) + q;
        vec3 n = vec3(normal.x * dir.y + normal.z * dir.x, normal.y, normal.z * dir.y - normal.x * dir.x);
        vec4 w = modelMatrix * vec4(p, 1.0);
        vC = color * (0.55 + 0.6 * max(0.0, n.y) + 0.25 * abs(n.x)) * 1.25;
        vec4 mv = viewMatrix * w; vD = length(mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform vec3 uFog; varying vec3 vC; varying float vD; void main() { float d = vD * ${SEA.density.toFixed(5)}; gl_FragColor = vec4(mix(uFog, vC, exp(-d * d)), 1.0); }`,
  });
  const m = new THREE.Mesh(g, mat);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), r * 4 + h);
  return m;
}

export function sunkenLife({ scene, track, index, rand, density, ground, abyss, abyssX, tunnels, kraken, bell, nave, giant, lab, free, underGlass, mesh }) {
  const tube = tunnels[0], hw = track.halfWidth, P = {}, near = {}, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), v = new THREE.Vector3(), one = new THREE.Vector3();
  const mover = (geo, mat, n, cast = false) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.castShadow = cast; scene.add(m); return m; };
  const pose = (m, i, x, y, z, pitch, yaw, roll, s) => { m4.compose(v.set(x, y, z), q.setFromEuler(e.set(pitch, yaw, roll)), one.setScalar(s)); m.setMatrixAt(i, m4); };

  // --- the whale -------------------------------------------------------------------------------------------
  const whale = { d: 90, on: false, x: 0, z: 0 };
  if (tube) {
    const at = track.pointAt(tube.a + (tube.b - tube.a) * 0.5, 0), R = 105;
    // round a ring that passes over the tube, square to it at that point
    Object.assign(whale, { s: tube.a + (tube.b - tube.a) * 0.5, R, cx: at.x + at.tx * -R, cz: at.z + at.tz * -R, a0: Math.atan2(at.tz, at.tx), y: at.y + TUBE.up + TUBE.r + 7.5, len: 2 * Math.PI * R });
    const geo = whaleGeo(), skin = () => sway(stone({ roughness: 0.6 }, 0), 'float z = 0.55 - transformed.z / 17.0; z = max(z, 0.0); transformed.y += sin(t * 1.5 - z * 2.2) * z * z * 1.7;', 'whale');
    const mat = skin();
    whale.g = [mesh(geo, mat, 0, 0, 0), mesh(geo, mat, 0, 0, 0)];
    whale.g[1].scale.setScalar(0.42);
    for (const g of whale.g) { g.frustumCulled = false; g.rotation.order = 'YXZ'; }
  }

  // --- shoals over the road and round the towers --------------------------------------------------------------
  const shoals = [], many = (n) => Math.round(n * (0.4 + 0.6 * density));
  for (const [s, lat, y, r, hue, n] of [[250, 13, 9, 9, 0, 150], [610, -4, 9, 8, 2, 170], [1745, 3, 9.5, 9, 1, 170], [1930, -5, 9, 8, 4, 150], [2100, 6, 10, 10, 0, 190], [2935, 0, 11, 9, 3, 190], [3640, -3, 9, 9, 2, 170], [3800, 6, 9, 8, 1, 150]]) {
    const m = shoal(many(n), { r, h: 5, size: 1.05, hue, spin: rand() < 0.5 ? 0.7 : -0.7 }, rand), p = track.pointAt(s, lat);
    m.position.set(p.x, p.y + y, p.z); scene.add(m);
    shoals.push({ m, s, x: p.x, z: p.z, scare: 0 });
  }
  const streams = [];
  for (const [cx, cz, R, y, sp, hue] of [[-280, -340, 95, 50, 9, 3], [60, 330, 100, 46, -8, 0], [330, -70, 150, 60, 7, 2], [-370, 10, 150, 48, -7, 3], [40, 20, 110, 20, 8, 4], [-38, -330, 30, -12, 6, 1]]) {
    const m = shoal(many(130), { r: 5, h: 6, size: 1.5, hue, spin: 0 }, rand);
    scene.add(m); streams.push({ m, cx, cz, R, y, sp, ph: rand() * 6.28 });
  }

  // --- rays and turtles, gliding on their own rounds ------------------------------------------------------------
  const gliders = [
    { n: 14, geo: mantaGeo(), mat: sway(stone({ roughness: 0.5 }, 0), `${FLAP} float w = abs(transformed.x); transformed.y += sin(t * 1.7 + ph - w * 0.45) * w * w * 0.115;`, 'ray'), s: [1.5, 1.3], v: 6.5, y: [15, 26] },
    { n: 11, geo: turtleGeo(), mat: sway(stone({ roughness: 0.6 }, 0), `${FLAP} float w = max(0.0, abs(transformed.x) - 0.9); transformed.y += sin(t * 2.2 + ph) * w * 0.75;`, 'turtle'), s: [1.3, 0.9], v: 3, y: [9, 8] },
  ].map((o) => {
    const spots = scatter(o.n, rand, [-680, 680, -460, 480], (x, z) => (index.nearest(x, z, 4).dist < 130 && !underGlass(x, z, -60) && !(kraken && Math.hypot(kraken.g.position.x - x, kraken.g.position.z - z) < 160) ? { x, z } : null));
    const list = spots.map((p) => ({ ...p, R: 45 + rand() * 50, dir: rand() < 0.5 ? 1 : -1, ph: rand() * 6.28, s: o.s[0] + rand() * o.s[1] })).filter((p) => {
      let y = -99; // high enough all the way round; a round that leads through a dome is none
      for (let a = 0; a < 6.28; a += 0.3) {
        const x = p.x + Math.cos(a) * p.R, z = p.z + Math.sin(a) * p.R, n = index.nearest(x, z, 2);
        if (underGlass(x, z, -8)) return false;
        y = Math.max(y, ground(x, z) + 5, n.dist < 30 ? n.y + (tunnels.some((t) => { const s = track.project(x, z).s; return s > t.a - 20 && s < t.b + 20; }) ? 26 : o.y[0]) : -99);
      }
      p.y = y + rand() * o.y[1];
      return true;
    });
    return { ...o, m: mover(o.geo, o.mat, Math.max(1, list.length), true), list };
  });

  // --- jellyfish ---------------------------------------------------------------------------------------------------
  const PINK = [0xff5ac0, 0xb06aff, 0x4af0ff, 0xff8a5a, 0x7affc0], jelly = [];
  const drift = (x, z, lift) => { const n = index.nearest(x, z, 3), g = Math.max(-30, ground(x, z)), s = 2.2 + rand() * rand() * 7; if (underGlass(x, z, -8) || (n.dist < hw + 6 + s && lift < 20)) return; const tq = track.project(x, z); if (Math.abs(tq.lateral) < 26 && (tq.s > 820 && tq.s < 1170 || tq.s > 3160 && tq.s < 3560 || tq.s > 1490 && tq.s < 1710)) return; jelly.push({ x, y: Math.max(g, isFinite(n.dist) ? n.y : g) + lift + s, z, ry: rand() * 6, s, color: new THREE.Color(PINK[Math.floor(rand() * 5)]).multiplyScalar(1.35) }); };
  for (let k = 0; k < 95 * density; k++) { const p = track.pointAt(1690 + rand() * 480, (rand() - 0.5) * 190); drift(p.x, p.z, 5 + rand() * 30); }
  for (let k = 0; k < 40 * density; k++) { const p = track.pointAt(330 + rand() * 430, (rand() - 0.5) * 170); drift(p.x, p.z, 7 + rand() * 26); }
  for (let k = 0; k < 34 * density; k++) { const z = -520 + rand() * 1000; drift(abyssX(z) + (rand() - 0.5) * 80, z, rand() * 34); }
  for (let k = 0; k < 40 * density; k++) { const p = track.pointAt(3560 + rand() * 340, (rand() - 0.5) * 170); drift(p.x, p.z, 8 + rand() * 24); }
  const jellies = instanced(jellyGeo(), sway(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false }), `
    float beat = sin(t * 2.1 + ph), low = max(0.0, 0.1 - transformed.y);
    transformed.xz *= 1.0 + beat * 0.16 * (1.0 - smoothstep(-0.2, 0.5, transformed.y));
    transformed.x += sin(t * 1.4 + ph + transformed.y * 3.0) * 0.16 * low; transformed.z += cos(t * 1.1 + ph + transformed.y * 2.6) * 0.16 * low;
    transformed.y += sin(t * 0.35 + ph) * 0.7 - beat * 0.09;`, 'jelly'), jelly, { cast: false });
  jellies.renderOrder = 3;
  scene.add(jellies);

  // --- crabs on the verges ---------------------------------------------------------------------------------------------
  const crabs = [];
  for (let k = 0; k < 200 && crabs.length < 34; k++) {
    const s = 220 + rand() * (track.length - 420), side = rand() < 0.5 ? -1 : 1;
    track.pointAt(s, side * (hw + 6), P);
    if (free(P.x, P.z, 5)) crabs.push({ s, side, lat: hw + 3 + rand() * 3, home: 0, ph: rand() * 6, x: P.x, z: P.z, k: 1.1 + rand() * 0.8 });
  }
  for (const c of crabs) c.home = c.lat;
  const crab = mover(crabGeo(), sway(stone({ roughness: 0.5 }, 0), `${FLAP} float w = max(0.0, abs(transformed.x) - 0.7); transformed.z += sin(t * 14.0 + ph + transformed.z * 9.0) * w * 0.25; transformed.y += max(0.0, sin(t * 14.0 + ph + transformed.z * 9.0 + 1.5)) * w * 0.2;`, 'crab'), Math.max(1, crabs.length), true);

  // --- the eel in the wall of the abyss ----------------------------------------------------------------------------------
  let eel = null;
  if (abyss) {
    const g = new THREE.Group(), body = limb([[0, 0, -46], [2, 3, -30], [-2, 5, -14], [0, 2, 0]], (f) => 1.4 + 2.3 * f, 0x3a6a3a, { tip: 0x7aa84a, segs: 40, sides: 12 }).geo, B = [body];
    for (let k = 0; k < 9; k++) B.push(colored(new THREE.ConeGeometry(1.2, 3.2, 4).scale(0.2, 1, 1.4).translate((k % 2 - 0.5) * 0.6, 7.4 - Math.abs(k - 3) * 0.55, -12 - k * 3.4), 0xd8c84a));
    const skin = sway(stone({ roughness: 0.4 }, 0), 'float w = smoothstep(2.0, -30.0, transformed.z); transformed.x += sin(t * 2.2 + transformed.z * 0.16) * 2.2 * w;', 'eel');
    mesh(merge(B), skin, 0, 0, 0, 0, g);
    const jaw = (up) => { const j = new THREE.Group(), T = []; T.push(colored(new THREE.SphereGeometry(1, 18, 10, 0, 6.2832, up ? 0 : 1.57, 1.57).scale(3.8, up ? 3.4 : 2, 7.4).translate(0, 0, 3.8), 0x7aa84a, up ? 0x4a7a3a : 0xd8d08a)); for (let k = 0; k < 9; k++) { const a = -1.25 + k * 0.3125; T.push(colored(new THREE.ConeGeometry(0.34, 1.7, 5).rotateX(up ? Math.PI : 0).translate(Math.sin(a) * 3.2, up ? -0.6 : 0.6, 3.8 + Math.cos(a) * 6.6), 0xf6f2dc)); } if (up) for (const s of [-1, 1]) T.push(colored(new THREE.SphereGeometry(0.7, 10, 8).translate(s * 2.5, 2.3, 5.2), 0x181008)); mesh(merge(T), stone({ roughness: 0.4 }, 0), 0, 0, 0, 0, j); g.add(j); return j; };
    const top = jaw(true), low = jaw(false);
    for (const s of [-1, 1]) mesh(new THREE.SphereGeometry(0.5, 10, 8), glow(0xffe24a, 4), s * 2.75, 2.5, 5.6, 0, top, false);
    const mid = track.pointAt(track.wrapS(abyss.sLip + abyss.gap * 0.62), -58), to = track.pointAt(track.wrapS(abyss.sLip + abyss.gap * 0.5), 6);
    g.position.set(mid.x, mid.y - 24, mid.z); g.rotation.order = 'YXZ'; g.rotation.y = Math.atan2(to.x - mid.x, to.z - mid.z);
    scene.add(g);
    eel = { g, top, low, x: mid.x, y: mid.y - 24, z: mid.z, dx: to.x - mid.x, dz: to.z - mid.z, out: 0 };
  }

  // --- submarines with their lights, divers with theirs, the lantern of the colossus ------------------------------------------
  const paint = stone({ roughness: 0.35 }, 0), ring = beamGeo(), subs = [[0xffc21a, -45, -250, 62, 13, 0.11, 1.3], [0xf0f4f0, 60, 392, 70, 27, -0.1, 1.5], [0xff6a2a, 470, -60, 78, 40, 0.085, 1.3], [0xffc21a, -520, -330, 60, 34, -0.1, 1.2]].map(([hex, x, z, R, y, w, s], k) => {
    const g = new THREE.Group();
    mesh(subGeo(hex), paint, 0, 0, 0, 0, g);
    mesh(new THREE.SphereGeometry(1.25, 14, 10).translate(0, 0.1, 2.9), glow(0xbffff4, 1.6), 0, 0, 0, 0, g, false);
    const prop = mesh(merge([0, 1, 2].map((i) => new THREE.BoxGeometry(0.22, 1.7, 0.08).rotateZ(i * 1.047))), new THREE.MeshStandardMaterial({ color: 0x8a6a2a, metalness: 0.7, roughness: 0.4 }), 0, 0, -4.4, 0, g, false);
    const beam = new THREE.Group(); beam.position.set(0, -1.2, 3.4); beam.rotation.order = 'YXZ';
    const cone = mesh(ring, beamMat(0.42, 0xd8fff0), 0, 0, 0, 0, beam, false); cone.scale.set(10, 10, 62); cone.renderOrder = 4;
    g.add(beam); g.scale.setScalar(s); g.rotation.order = 'YXZ'; scene.add(g);
    return { g, prop, beam, x, z, R, y, w, ph: k * 1.9 };
  });
  const divers = [];
  const post = (s, lat, y, n, spread) => { for (let k = 0; k < n; k++) { track.pointAt(track.wrapS(s + (rand() - 0.5) * spread), lat + (rand() - 0.5) * 9, P); divers.push({ x: P.x, y: P.y + y + (rand() - 0.5) * 7, z: P.z, ry: rand() * 6.28, rx: (rand() - 0.5) * 0.5 }); } };
  post(nave.a - 12, 30, 24, 4, 30); post(nave.a + 60, -36, 18, 3, 60); post(4010, -34, 26, 4, 90); post(1690, 24, 9, 2, 20); post(3700, 40, 14, 3, 30); post(700, 26, 10, 2, 40); post(980, 24, 5, 3, 90);
  scene.add(instanced(diverGeo(), sway(stone({ roughness: 0.6 }, 0), 'float w = max(0.0, -transformed.z - 0.7); transformed.y += sin(t * 4.0 + ph + sign(transformed.x) * 1.57) * w * 0.4; transformed.y += sin(t * 0.7 + ph) * 0.8; transformed.x += sin(t * 0.4 + ph) * 1.1;', 'diver'), divers, { cast: false }));
  const lamp = new THREE.Group(); lamp.position.set(...LANTERN); lamp.rotation.order = 'YXZ';
  for (const s of [0, 1]) { const c = mesh(ring, beamMat(0.5, 0xffdc9a), 0, 0, 0, s * Math.PI, lamp, false); c.scale.set(32, 32, 290); c.renderOrder = 4; }
  giant.add(lamp);

  let world = null, stroke = 0;
  const belfry = bell ? bell.g.getWorldPosition(new THREE.Vector3()) : null;
  return {
    onLap({ reset, world: w }) { world = w; if (reset) { whale.d = 90; whale.on = false; } },
    // under the whale: in the tube while she is overhead
    whale, deed(c) { return whale.g && !c.air && Math.hypot(c.x - whale.x, c.z - whale.z) < 17 && Math.abs(track.deltaS(c.s, whale.s)) < 30 ? 'whale' : null; },
    update(dt, time, focus) {
      const F = focus || track.pointAt(0, 0, P);
      track.project(F.x, F.z, near.idx ?? -1, near);
      const s = near.s;

      if (whale.g) {
        // waits off to one side; as the race turns in she sets out, and whoever keeps the pace up meets her
        const ahead = track.deltaS(s, whale.s);
        if (focus && !whale.on && ahead > 0 && ahead < 430 && whale.d < 130) { whale.on = true; whale.v = (whale.d - 4) / 5.6; world?.sound?.('whale', { follow: whale.g[0].position, vol: 1.3 }); }
        const sp = whale.on ? whale.v : 1 + 15 * smooth(74, 120, whale.d);
        if (whale.on && whale.d > -4 && whale.d - sp * dt <= -4) world?.sound?.('whale', { follow: whale.g[1].position, pitch: 1.7, vol: 0.8 }); // (the calf answers)
        whale.d -= sp * dt;
        if (whale.on && whale.d < -24) whale.on = false;
        if (whale.d < -30) whale.d += whale.len;
        whale.g.forEach((g, i) => {
          const a = whale.a0 - (whale.d + i * 26) / whale.R, r = whale.R + i * 7, x = whale.cx + Math.cos(a) * r, z = whale.cz + Math.sin(a) * r;
          if (!i) { whale.x = x; whale.z = z; }
          g.position.set(x, whale.y + Math.sin(time * 0.5 + i * 2) * 1.2 + i * 3, z);
          g.rotation.set(Math.sin(time * 0.5 + i * 2 + 1.2) * -0.05, Math.atan2(-Math.sin(a), Math.cos(a)), 0.12);
        });
      }
      for (const f of shoals) { // they burst apart before the cars, and close up again behind
        const d = track.deltaS(s, f.s), want = focus && d < 62 && d > -26 ? 1 : 0;
        f.scare += (want - f.scare) * Math.min(1, dt * (want ? 5 : 0.8));
        f.m.material.uniforms.uScare.value = f.scare;
      }
      for (const f of streams) {
        const a = f.ph + (time * f.sp) / f.R, d = Math.sign(f.sp);
        f.m.position.set(f.cx + Math.cos(a) * f.R, f.y + Math.sin(time * 0.3 + f.ph) * 4, f.cz + Math.sin(a) * f.R);
        f.m.rotation.y = Math.atan2(-Math.sin(a) * d, Math.cos(a) * d);
      }
      for (const G of gliders) {
        G.list.forEach((o, i) => { const a = o.ph + (o.dir * time * G.v) / o.R; pose(G.m, i, o.x + Math.cos(a) * o.R, o.y + Math.sin(time * 0.4 + o.ph) * 2.2, o.z + Math.sin(a) * o.R, Math.cos(time * 0.4 + o.ph) * -0.1, Math.atan2(-Math.sin(a) * o.dir, Math.cos(a) * o.dir), o.dir * 0.22, o.s); });
        G.m.instanceMatrix.needsUpdate = true;
      }
      crabs.forEach((c, i) => {
        const d = Math.abs(track.deltaS(s, c.s)), run = focus && d < 55;
        c.lat += ((run ? c.home + 9 : c.home + Math.sin(time * 0.5 + c.ph) * 1.6) - c.lat) * Math.min(1, dt * (run ? 2.6 : 0.8));
        track.pointAt(c.s, c.side * c.lat, P);
        pose(crab, i, P.x, ground_(c, P), P.z, 0, P.heading, 0, c.k);
      });
      crab.instanceMatrix.needsUpdate = true;
      if (eel) {
        const d = track.deltaS(s, abyss.sLip), want = focus && d < 105 && d > -75 ? 1 : 0;
        eel.out += (want - eel.out) * Math.min(1, dt * (want ? 1.9 : 0.7));
        const k = 0.1 + eel.out * 0.56 + Math.sin(time * 0.9) * 0.03, open = eel.out * (0.32 + 0.3 * Math.sin(time * 5));
        eel.g.position.set(eel.x + eel.dx * k, eel.y + eel.out * 9, eel.z + eel.dz * k);
        eel.g.rotation.x = -0.12 - eel.out * 0.22;
        eel.top.rotation.x = -0.12 - Math.max(0, open); eel.low.rotation.x = 0.08 + Math.max(0, open) * 0.8;
      }
      for (const u of subs) {
        const a = u.ph + time * u.w, d = Math.sign(u.w);
        u.g.position.set(u.x + Math.cos(a) * u.R, u.y + Math.sin(time * 0.35 + u.ph) * 3, u.z + Math.sin(a) * u.R);
        u.g.rotation.set(0, Math.atan2(-Math.sin(a) * d, Math.cos(a) * d), d * 0.08);
        u.prop.rotation.z = time * 9;
        u.beam.rotation.set(0.3 + Math.sin(time * 0.6 + u.ph) * 0.16, Math.sin(time * 0.45 + u.ph) * 0.8, 0);
      }
      lamp.rotation.set(0.06, time * 0.32, 0);
      if (bell) {
        const d = track.deltaS(s, bell.s), near_ = focus && d < 190 && d > -150 ? 1 : 0.12;
        bell.swing += (near_ - bell.swing) * Math.min(1, dt * 0.9);
        bell.g.rotation.x = Math.sin(time * 2.6) * 0.85 * bell.swing;
        const n = Math.floor((time * 2.6) / 6.283 - 0.25); // (a stroke each time it is right over to one side)
        if (n !== stroke && bell.swing > 0.3) world?.sound?.('bell', { x: belfry.x, y: belfry.y, z: belfry.z, pitch: 0.62 });
        stroke = n;
      }
      if (kraken) { // follows the race with its eyes; they narrow and flare as it goes by
        const G = kraken.g, dx = F.x - G.position.x, dz = F.z - G.position.z, h = G.rotation.y, far = Math.hypot(dx, dz), c = Math.cos(h), n = Math.sin(h);
        const lx = dx * c - dz * n - kraken.head.position.x, lz = dx * n + dz * c, want = far < 420 ? Math.max(0.15, Math.min(2.9, Math.atan2(lx, lz))) : 2.2;
        kraken.look += ((want || 0) - kraken.look) * Math.min(1, dt * 1.8);
        kraken.head.rotation.set(Math.sin(time * 0.7) * 0.035, kraken.look, Math.sin(time * 0.5) * 0.04);
        kraken.head.scale.setScalar(1 + Math.sin(time * 1.1) * 0.018);
        const close = smooth(230, 90, far), blink = Math.sin(time * 0.9) > 0.985 ? 0.08 : 1;
        kraken.iris.color.setRGB(3.2 + close * 2.2, 2.0 - close * 1.1, 0.12);
        for (const k of kraken.eyes) { k.e.scale.set(1, blink * (1 + close * 0.12), 1); k.slit.scale.y = 1.5 - close * 0.9; }
      }
    },
  };
  // a crab stands on the sand it runs over (looked up once: they only go a few metres)
  function ground_(c, p) { return (c.y ??= ground(p.x, p.z)) + 0.05; }
}
