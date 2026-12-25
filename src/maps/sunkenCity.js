// The shapes SUNKEN CITY is built from: drowned towers, the old town's houses, the cathedral, the
// colossus, the kraken, the liner, an old galleon, corals. Pure geometry, one unit = one metre.
import * as THREE from 'three';
import { fbm, noise2 } from '../terrain.js';
import { rng, colored, merge } from '../scenery.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const box = (w, h, d, x, y, z, hex, top = null, ry = 0, rz = 0, rx = 0) => {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx);
  if (rz) g.rotateZ(rz);
  if (ry) g.rotateY(ry);
  return colored(g.translate(x, y, z), hex, top);
};
// a square bar from a to b (points [x, y, z])
export function bar(a, b, w, hex, d = w) {
  const p = V(...a), q = V(...b), len = p.distanceTo(q);
  const g = new THREE.BoxGeometry(w, len + w * 0.3, d);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), q.clone().sub(p).normalize()));
  return colored(g.translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2), hex);
}
// a round, tapering tube through points; r(f) its radius at f (0-1)
export function limb(points, r, hex, { tip = hex, segs = 40, sides = 9, closed = true } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => V(...p))), fr = curve.computeFrenetFrames(segs), pos = [], col = [], idx = [], c = new THREE.Color(), a = new THREE.Color(hex), b = new THREE.Color(tip);
  for (let i = 0; i <= segs; i++) {
    const f = i / segs, p = curve.getPointAt(f), R = r(f);
    c.copy(a).lerp(b, f);
    for (let k = 0; k <= sides; k++) {
      const t = (k / sides) * 6.2832, n = fr.normals[i], m = fr.binormals[i], cs = Math.cos(t) * R, sn = Math.sin(t) * R;
      pos.push(p.x + n.x * cs + m.x * sn, p.y + n.y * cs + m.y * sn, p.z + n.z * cs + m.z * sn); col.push(c.r, c.g, c.b);
      if (i < segs && k < sides) { const q = i * (sides + 1) + k; idx.push(q, q + 1, q + sides + 1, q + 1, q + sides + 2, q + sides + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  g.setIndex(idx); g.computeVertexNormals();
  return { geo: closed ? g.toNonIndexed() : g, curve, frames: fr };
}

// --- towers -----------------------------------------------------------------------------------------
// a prism with its uvs in metres (a window tile is 32 x 64 m); jag: how far its top is broken off
function prism(outline, h, rows = 1, jag = 0, seed = 1) {
  const pos = [], uv = [], idx = [], n = outline(0).length;
  const top = (x, z, y) => (jag && y > h - 0.01 ? y - jag * noise2(x * 0.16 + seed, z * 0.16) * 1.5 : y);
  for (let k = 0; k <= rows; k++) {
    const t = k / rows, o = outline(t);
    let u = 0;
    for (let i = 0; i <= n; i++) {
      const p = o[i % n];
      if (i) u += Math.hypot(p[0] - o[i - 1][0], p[1] - o[i - 1][1]);
      const y = top(p[0], p[1], t * h);
      pos.push(p[0], y, p[1]); uv.push(u / 32, y / 64);
      if (k < rows && i < n) { const a = k * (n + 1) + i; idx.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
    }
  }
  const o = outline(1), b = pos.length / 3;
  pos.push(0, h - jag * 0.9, 0); uv.push(0.01, 0.01);
  for (const p of o) { pos.push(p[0], top(p[0], p[1], h), p[1]); uv.push(0.01, 0.01); }
  for (let i = 0; i < n; i++) idx.push(b, b + 1 + ((i + 1) % n), b + 1 + i);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}
// a rectangle with `e` points along each side (so a broken top gets its teeth)
const rect = (w, d, e = 1) => {
  const c = [[w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2], [-w / 2, d / 2]], out = [];
  c.forEach((p, i) => { const q = c[(i + 1) % 4]; for (let k = 0; k < e; k++) out.push([p[0] + (q[0] - p[0]) * k / e, p[1] + (q[1] - p[1]) * k / e]); });
  return out;
};
const round = (r, n = 18) => Array.from({ length: n }, (_, i) => { const a = -(i / n) * 6.2832; return [Math.cos(a) * r, Math.sin(a) * r]; });
export function towers() {
  return [
    { geo: prism(() => rect(30, 26, 6), 96, 1, 17, 1), r: 21, h: 96 },
    { geo: merge([prism(() => rect(40, 34), 54), prism(() => rect(30, 25), 92), prism(() => rect(19, 16, 5), 132, 1, 12, 4)]), r: 27, h: 132 },
    { geo: prism(() => round(16), 118, 1, 13, 7), r: 17, h: 118 },
    { geo: prism((t) => rect(34 - t * 14, 34 - t * 14), 150, 6), r: 24, h: 150 },
    { geo: merge([prism(() => rect(46, 30), 40), prism(() => rect(38, 24, 6), 56, 1, 8, 9)]), r: 28, h: 56 },
  ];
}

// --- the old town --------------------------------------------------------------------------------------
// a narrow town house, its front along local z = +d/2: stucco, stone corners, a steep roof; lit: the
// middles of its windows and shop front [x, y, w, h], for their light
export function townHouse(kind) {
  const WALLS = [0xc8b094, 0xb87a64, 0x9aa88e, 0xd8c8a8], ROOFS = [0x4a5a68, 0x6a3a30, 0x3a5a58, 0x5a4a62];
  const w = [9, 11, 8, 12][kind], h = [13, 10, 16, 12][kind], d = 10, trim = 0xe6dcc6, p = [], lit = [];
  p.push(box(w, h, d, 0, h / 2, 0, WALLS[kind]));
  for (const x of [-1, 1]) p.push(box(0.7, h, 0.7, x * (w / 2 - 0.2), h / 2, d / 2, trim));
  for (let y = 4.2; y < h; y += 3.4) p.push(box(w + 0.5, 0.35, 0.6, 0, y, d / 2 + 0.05, trim));
  p.push(box(w + 1, 0.7, d + 1, 0, h, 0, trim));
  if (kind % 2) { // a gable to the street, or a steep hipped roof
    const s = new THREE.Shape([[-w / 2 - 0.3, 0], [w / 2 + 0.3, 0], [0, w * 0.62]].map(([x, y]) => new THREE.Vector2(x, y)));
    p.push(colored(new THREE.ExtrudeGeometry(s, { depth: d + 0.6, bevelEnabled: false }).translate(0, h + 0.3, -d / 2 - 0.3), ROOFS[kind]));
  } else p.push(colored(new THREE.CylinderGeometry(w * 0.26, w * 0.74, 5, 4).rotateY(Math.PI / 4).scale(1, 1, d / w).translate(0, h + 2.8, 0), ROOFS[kind]));
  p.push(box(1.1, 4, 1.1, w * 0.28, h + 4, -1.5, 0x7a5a4c));
  p.push(box(w - 1.4, 3, 0.3, 0, 1.9, d / 2 + 0.02, 0x2a1c18), box(w - 0.6, 0.25, 1.9, 0, 3.75, d / 2 + 0.9, [0xb8322a, 0x1f7a6a, 0xc88a2a, 0x2a4a8a][kind], null, 0, 0, 0.35));
  lit.push([0, 1.9, w - 2.2, 2.4]);
  const n = kind === 0 || kind === 2 ? 2 : 3;
  for (let y = 5.9; y < h - 1; y += 3.4) for (let k = 0; k < n; k++) { const x = (k - (n - 1) / 2) * (w / n) * 0.86; p.push(box(1.7, 2.3, 0.2, x, y, d / 2 + 0.03, 0x1a2024), box(2, 0.25, 0.5, x, y - 1.3, d / 2 + 0.15, trim)); lit.push([x, y, 1.3, 1.9]); }
  return { geo: merge(p), lit, w, d, h };
}

// --- the cathedral -------------------------------------------------------------------------------------
// a pointed arch's line: half width a, springing at h0, its point at h1
export const pointed = (a, h0, h1, n = 9) => {
  const half = Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [-a * (1 - t * t), h0 + (h1 - h0) * (1 - Math.pow(1 - t, 1.55))]; });
  return [...half, ...half.slice(0, -1).reverse().map(([x, y]) => [-x, y])];
};
const PALE = 0xa9b4a4, SHADE = 0x6f7f78;
// one bay's stone: two clustered piers, the arch over the nave, an outer wall pier and its flying buttress
export function bayGeo(half, { h0 = 13, h1 = 27, broken = 0 } = {}) {
  const p = [], line = pointed(half, h0, h1);
  for (const sd of [-1, 1]) {
    p.push(colored(new THREE.CylinderGeometry(1.25, 1.35, h0 + 2, 10).translate(sd * (half + 0.9), h0 / 2 - 1, 0), SHADE, PALE));
    for (const [dx, dz] of [[-1.25, 0], [0, 1.25], [0, -1.25]]) p.push(colored(new THREE.CylinderGeometry(0.42, 0.42, h0 + 2, 6).translate(sd * (half + 0.9 + dx * 1), h0 / 2 - 1, dz), PALE));
    p.push(box(4, 1, 4, sd * (half + 0.9), h0 + 0.2, 0, PALE), box(4.4, 1.6, 4.4, sd * (half + 0.9), 0, 0, SHADE));
    p.push(box(2.6, 30, 3.4, sd * (half + 13), 14, 0, SHADE, PALE), colored(new THREE.ConeGeometry(2, 7, 4).rotateY(Math.PI / 4).translate(sd * (half + 13), 32, 0), PALE));
    if (broken !== sd) p.push(bar([sd * (half + 12), 19, 0], [sd * (half + 1.5), 25, 0], 1.3, PALE), bar([sd * (half + 12), 13, 0], [sd * (half + 4), 20, 0], 0.9, SHADE));
  }
  line.forEach((q, i) => {
    if (!i) return;
    const x = (q[0] + line[i - 1][0]) / 2;
    if (broken && x * broken > half * 0.12 && x * broken < half * 0.72) return; // (that half of the arch has come down)
    p.push(bar([line[i - 1][0], line[i - 1][1], 0], [q[0], q[1], 0], 1.5, PALE, 2));
  });
  return merge(p);
}
// stained glass: panes of colour between lead lines, in a pointed window (alpha outside)
export function stainedTexture(rose = false) {
  const W = 256, H = rose ? 256 : 512, c = document.createElement('canvas'), rand = rng(rose ? 6 : 3), HUE = ['#ff4a3a', '#ffb02a', '#2a7aff', '#19d8c8', '#a040ff', '#ffe07a', '#ff5ab0'];
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#04080a'; g.fillRect(0, 0, W, H);
  if (rose) {
    for (const [r0, r1, n] of [[16, 48, 8], [50, 84, 16], [87, 122, 24]]) for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.2832, b = ((k + 0.86) / n) * 6.2832;
      g.fillStyle = HUE[(k * 3 + r0) % 7]; g.beginPath(); g.arc(128, 128, r1, a, b); g.arc(128, 128, r0, b, a, true); g.fill();
    }
    g.fillStyle = '#fff2b0'; g.beginPath(); g.arc(128, 128, 13, 0, 7); g.fill();
  } else {
    g.beginPath(); g.moveTo(14, H); g.lineTo(14, 170); g.quadraticCurveTo(30, 60, 128, 8); g.quadraticCurveTo(226, 60, 242, 170); g.lineTo(242, H); g.clip();
    for (let y = 0; y < H; y += 32) for (let x = 0; x < W; x += 32) for (const t of [0, 1]) {
      g.fillStyle = HUE[Math.floor(rand() * 7)]; g.globalAlpha = 0.6 + rand() * 0.4;
      g.beginPath(); g.moveTo(x + 2, y + 2 + t * 27); g.lineTo(x + 30, y + 2 + t * 27); g.lineTo(x + (t ? 30 : 2), y + (t ? 4 : 28)); g.fill();
    }
    g.globalAlpha = 1; g.fillStyle = '#04080a'; g.fillRect(124, 0, 8, H); g.fillRect(0, 300, W, 9); g.fillRect(0, 160, W, 7);
    for (const [y, r] of [[96, 34], [380, 44]]) { g.fillStyle = '#04080a'; g.beginPath(); g.arc(128, y, r + 5, 0, 7); g.fill(); for (let k = 0; k < 8; k++) { g.fillStyle = HUE[(k * 2) % 7]; g.beginPath(); g.moveTo(128, y); g.arc(128, y, r, k / 8 * 6.283 + 0.05, (k + 1) / 8 * 6.283 - 0.05); g.fill(); } }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
export const BELL = [8.5, 53]; // the bell's place: across (beyond the doorway's half width), up
// the west front: two square towers with a gable between them over a doorway as wide as the road
export function frontGeo(half) {
  const p = [], line = pointed(half + 1, 12, 25);
  for (const sd of [-1, 1]) {
    const x = sd * (half + 8.5), H = sd > 0 ? 46 : 37;
    p.push(box(13, H, 13, x, H / 2 - 2, 0, SHADE, PALE));
    for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) p.push(box(2.2, H + 4, 2.2, x + a * 6.3, H / 2 - 1, b * 6.3, SHADE, PALE), colored(new THREE.ConeGeometry(1.7, 7, 4).translate(x + a * 6.3, H + 4, b * 6.3), PALE));
    for (const y of [14, 27]) p.push(box(14, 0.9, 14, x, y, 0, PALE));
    if (sd > 0) { // an open belfry (the map hangs the bell at BELL), its spire on top
      for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) p.push(box(1.8, 13, 1.8, x + a * 5, H + 4, b * 5, PALE));
      p.push(box(13.5, 1.2, 13.5, x, H + 11, 0, PALE), colored(new THREE.ConeGeometry(8.6, 25, 4).rotateY(Math.PI / 4).translate(x, H + 24, 0), 0x3f6a62));
    }
    else for (let k = 0; k < 7; k++) p.push(box(2.4, 2 + (k * 37 % 5), 2.4, x - 5.5 + k * 1.8, H - 1, (k % 2 ? 1 : -1) * 5, PALE)); // (broken off)
  }
  // the wall between, its doorway stepping in
  line.forEach((q, i) => { if (i) { for (let k = 0; k < 3; k++) p.push(bar([line[i - 1][0] * (1 + k * 0.06), line[i - 1][1] + k * 1.2, (k - 1) * 2.2], [q[0] * (1 + k * 0.06), q[1] + k * 1.2, (k - 1) * 2.2], 1.4, k % 2 ? SHADE : PALE, 2.2)); } });
  const wall = new THREE.Shape([[-half - 3, 12], ...line.map(([x, y]) => [x * 1.08, y + 2.5]), [half + 3, 12], [half + 3, 33], [0, 50], [-half - 3, 33]].map(([x, y]) => new THREE.Vector2(x, y)));
  const hole = new THREE.Path(); hole.absarc(0, 35.5, 6.4, 0, 6.2832); wall.holes.push(hole);
  p.push(colored(new THREE.ExtrudeGeometry(wall, { depth: 2.4, bevelEnabled: false }).translate(0, 0, -1.2), SHADE, PALE));
  p.push(colored(new THREE.TorusGeometry(6.7, 0.7, 6, 28).translate(0, 35.5, 1.2), PALE), colored(new THREE.TorusGeometry(6.7, 0.7, 6, 28).translate(0, 35.5, -1.2), PALE));
  return merge(p);
}

// --- the colossus: a robed figure as tall as a tower, holding up a lantern, one arm lost ---------------------
export function colossusGeo() {
  const S = 0x7f9a90, L = 0xb4c4b2, p = [];
  const robe = new THREE.LatheGeometry([[17, 0], [16, 14], [12.5, 36], [10.5, 56], [12, 70], [13, 78], [9, 85], [4, 88]].map(([x, y]) => new THREE.Vector2(x, y)), 40), a = robe.attributes.position;
  for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), an = Math.atan2(z, x), k = 1 + 0.075 * Math.sin(an * 11 + y * 0.05) * (y < 74 ? 1 : 0.2); a.setXYZ(i, x * k, y, z * k * 0.78); }
  robe.computeVertexNormals();
  p.push(colored(robe, S, L));
  p.push(box(46, 9, 38, 0, -4, 0, 0x5f756e, S), box(38, 5, 31, 0, 2, 0, S, L));
  p.push(colored(new THREE.CylinderGeometry(3.4, 4, 7, 12).translate(0, 89, 0), L), colored(new THREE.SphereGeometry(6.6, 20, 16).scale(0.9, 1.2, 1).translate(0, 98, 0.6), L));
  p.push(box(1.9, 4.2, 2.4, 0, 97.6, 7.2, L, null, 0, 0, 0.15), box(8, 1.2, 2, 0, 100.4, 6.3, L)); // nose and brow
  for (let k = 0; k < 9; k++) { const an = -1.1 + (k / 8) * 2.2; p.push(bar([Math.sin(an) * 6.4, 103 + Math.cos(an) * 2, -0.5], [Math.sin(an) * 15, 103 + Math.cos(an) * 12, -1], 1.1, 0x9ab0a2)); } // crown
  p.push(limb([[11, 78, 0], [20, 84, 3], [25, 98, 6], [26, 116, 7]], (f) => 4.4 - f * 1.7, S, { tip: L, segs: 16, sides: 12 }).geo);
  p.push(limb([[-11, 78, 0], [-17, 68, 3], [-19, 60, 6]], (f) => 4.4 - f * 0.9, S, { tip: S, segs: 8, sides: 12 }).geo);
  p.push(limb([[-9, 78, 6], [0, 60, 12], [8, 40, 14], [12, 14, 15]], (f) => 2.6 + f * 1.4, L, { tip: S, segs: 16, sides: 7 }).geo); // the fold of a cloak
  p.push(colored(new THREE.CylinderGeometry(4.6, 3, 3, 8).translate(26, 118, 7), L), colored(new THREE.ConeGeometry(5.6, 5, 8).translate(26, 131, 7), 0x4f7a70));
  for (let k = 0; k < 6; k++) p.push(bar([26 + Math.cos(k * 1.047) * 4, 119, 7 + Math.sin(k * 1.047) * 4], [26 + Math.cos(k * 1.047) * 4, 129, 7 + Math.sin(k * 1.047) * 4], 0.6, 0x4f7a70));
  return merge(p);
}
export const LANTERN = [26, 124, 7];

// --- the kraken -----------------------------------------------------------------------------------------------
// one arm through points, thick at its root, suckers down its underside. In a frame where +y is up; its
// uv.x is the way along it (0-1), which the shader bends it by
export function armGeo(points, r0, { hex = 0x8a2f4e, tip = 0xff7a5a, segs = 64 } = {}) {
  const L = limb(points, (f) => r0 * (1 - f * 0.86), hex, { tip, segs, sides: 10, closed: true }), suck = [];
  const n = 26;
  for (let k = 1; k < n; k++) {
    const f = k / n, i = Math.round(f * segs), p = L.curve.getPointAt(f), R = r0 * (1 - f * 0.86), T = L.frames.tangents[i], U = V(0, 1, 0), side = V(0, 0, 0).crossVectors(T, U).normalize(), dn = V(0, 0, 0).crossVectors(T, side).normalize();
    if (dn.y > 0) dn.negate();
    for (const sd of [-1, 1]) {
      const g = new THREE.TorusGeometry(R * 0.26, R * 0.11, 5, 9);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), dn.clone().addScaledVector(side, sd * 0.55).normalize()));
      const q = p.clone().addScaledVector(dn, R * 0.86).addScaledVector(side, sd * R * 0.46);
      suck.push(colored(g.translate(q.x, q.y, q.z), 0xffc0a0));
    }
  }
  const g = merge([L.geo, ...suck]), pos = g.attributes.position, uv = new Float32Array(pos.count * 2), c = V(0, 0, 0), pts = Array.from({ length: 81 }, (_, k) => L.curve.getPointAt(k / 80));
  for (let i = 0; i < pos.count; i++) {
    c.fromBufferAttribute(pos, i);
    let b = 0, bd = 1e9;
    for (let k = 0; k <= 80; k += 1) { const d = c.distanceToSquared(pts[k]); if (d < bd) { bd = d; b = k; } }
    uv[i * 2] = b / 80;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
// its head: a great mantle leaning back, ridged brows; eyes at EYES (the map lights them)
export function krakenHead() {
  const g = new THREE.SphereGeometry(1, 40, 30), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), up = Math.max(0, y);
    const warts = (fbm(x * 5 + 9, y * 5 + z * 4, 3) - 0.45) * 0.12;
    const w = (1 - up * 0.25 + (y < 0 ? -y * 0.12 : 0)) * (1 + warts);
    p.setXYZ(i, x * 19 * w, y * (y > 0 ? 34 : 15), z * 19 * w - up * up * 13);
  }
  g.computeVertexNormals();
  const parts = [colored(g, 0xa03a4c, 0x5a2458)];
  for (const sd of [-1, 1]) {
    parts.push(limb([[sd * 4, 9, 18], [sd * 10, 12.5, 16], [sd * 17, 9, 9]], (f) => 2.6 * Math.sin(0.35 + f * 2.4), 0x7a2a48, { segs: 14, sides: 8 }).geo);
    parts.push(colored(new THREE.SphereGeometry(1, 16, 10).scale(9, 1.2, 14).rotateZ(sd * -0.9).translate(sd * 14, 26, -9), 0x7a2f60)); // a fin
  }
  return merge(parts);
}
export const EYES = [[-10.5, 5.5, 15.2], [10.5, 5.5, 15.2]];

// --- ships ----------------------------------------------------------------------------------------------------
// a hull from its lines: half width at (f along -1..1, h 0..1), bow along +z
function hullGeo(len, wid, deep, hex, top, sheer = 3, stern = 0.7) {
  const pos = [], idx = [], col = [], n = 40, m = 8, a = new THREE.Color(hex), b = new THREE.Color(top), c = new THREE.Color();
  for (const sd of [-1, 1]) for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    const f = (i / n) * 2 - 1, h = j / m, bow = f > 0.35 ? 1 - Math.pow((f - 0.35) / 0.65, 1.9) : f < -0.7 ? 1 - Math.pow((-0.7 - f) / 0.3, 2) * (1 - stern) : 1;
    const w = (wid / 2) * Math.max(0.02, bow) * Math.pow(Math.max(0.02, h), 0.34 + (1 - bow) * 0.7);
    pos.push(sd * w, h * deep + sheer * f * f * h, f * len / 2 + (f > 0.8 ? (f - 0.8) * h * len * 0.12 : 0));
    c.copy(h < 0.38 ? a : b); col.push(c.r, c.g, c.b);
    if (i < n && j < m) { const k = pos.length / 3 - 1, u = m + 1; if (sd > 0) idx.push(k, k + 1, k + u, k + 1, k + u + 1, k + u); else idx.push(k, k + u, k + 1, k + 1, k + u, k + u + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  g.setIndex(idx);
  const f = g.toNonIndexed(); f.computeVertexNormals();
  return f;
}
// a great liner, 230 m, keel at y = 0: { geo, ports: [[x, y, z]] the portholes along both sides }
export function linerGeo() {
  const p = [hullGeo(230, 30, 26, 0x9a3a2e, 0x24343e, 4)], ports = [], W = 0xd8dcd0, D = 0x9aa8a0;
  p.push(box(25, 0.8, 190, 0, 25.6, -4, 0x8a6a4a));
  for (const [w, h, l, y, z] of [[23, 5, 150, 28, -8], [20, 4.4, 122, 32.6, -8], [16, 4, 92, 36.8, -6], [18, 4.5, 16, 41, 34]]) p.push(box(w, h, l, 0, y, z, D, W), box(w + 1.4, 0.4, l + 3, 0, y + h / 2, z, W));
  for (const [z, lean] of [[24, -0.12], [-8, -0.12], [-40, -0.5]]) {
    const f = colored(new THREE.CylinderGeometry(4.4, 4.8, 19, 18).scale(1, 1, 1.25), 0xc8622a), cap = colored(new THREE.CylinderGeometry(4.6, 4.6, 4.5, 18).scale(1, 1, 1.25).translate(0, 8.6, 0), 0x161c20);
    p.push(...[f, cap].map((g) => g.rotateX(lean).translate(0, 48, z)));
  }
  for (const [z, h] of [[74, 34], [-86, 28]]) p.push(colored(new THREE.CylinderGeometry(0.35, 0.8, h, 7).rotateX(-0.08).translate(0, 26 + h / 2, z), W), bar([0, 26 + h * 0.96, z], [0, 40, z > 0 ? 40 : -56], 0.18, D));
  for (let z = -74; z < 58; z += 13) for (const sd of [-1, 1]) p.push(colored(new THREE.CapsuleGeometry(1.4, 6, 3, 8).rotateX(Math.PI / 2).translate(sd * 11.4, 36.4, z), 0xe8e2d0));
  for (const y of [15.5, 19.5]) for (let z = -92; z < 72; z += 4.6) for (const sd of [-1, 1]) ports.push([sd * (15.05 - (z > 44 ? (z - 44) * (z - 44) * 0.0042 : 0) - (y < 17 ? 1.1 : 0)), y, z]);
  for (const [y, x, z0, z1] of [[28.4, 11.6, -80, 64], [33, 10.1, -66, 50], [37, 8.1, -50, 36]]) for (let z = z0; z < z1; z += 5) for (const sd of [-1, 1]) ports.push([sd * x, y, z]);
  return { geo: merge(p), ports };
}
// an old galleon's bones: keel, ribs with some planking left, stumps of masts, the high stern
export function galleonGeo() {
  const p = [], W = 0x5a4632, L = 0x8a7450, rand = rng(12);
  p.push(bar([0, 0, -26], [0, 0, 24], 1.4, W), bar([0, 0, 24], [0, 10, 33], 1.2, W), bar([0, 9.5, 32], [0, 14, 46], 0.7, L));
  for (let z = -24; z <= 24; z += 3.2) {
    const w = 7.6 * (z > 10 ? 1 - ((z - 10) / 15) ** 2 * 0.85 : 1), h = (z < -12 ? 15 : 10.5) * (0.65 + rand() * 0.35);
    for (const sd of [-1, 1]) { const q = Array.from({ length: 7 }, (_, k) => { const f = k / 6 * h / 11; return [sd * w * Math.sin(Math.min(1.75, f * 1.9)), f * 11, z]; }); for (let k = 1; k < 7; k++) p.push(bar(q[k - 1], q[k], 0.7, W)); }
  }
  for (const sd of [-1, 1]) for (const y of [2.6, 3.8, 5, 6.4, 9]) if (rand() < 0.85) { const x = sd * 7.8 * Math.sin(Math.min(1.75, y / 11 * 1.9)), a = -25 + rand() * 9, b = 3 + rand() * 10; p.push(box(0.35, 1.15, b - a, x, y, (a + b) / 2, L)); }
  for (const [z, h, l] of [[-10, 26, 0.12], [8, 33, -0.07]]) { p.push(colored(new THREE.CylinderGeometry(0.4, 0.8, h, 8).rotateZ(l).translate(-Math.sin(l) * h / 2, h / 2, z), W), box(17, 0.6, 0.6, -Math.sin(l) * h * 0.75, h * 0.75, z, W, null, 0.1, l + 0.12), box(12, 0.5, 0.5, -Math.sin(l) * h * 0.95, h * 0.94, z, W, null, 0.1, l - 0.1)); }
  p.push(box(13, 6, 0.8, 0, 13, -25.5, L), box(12.5, 0.6, 12, 0, 10.6, -19.5, L));
  return merge(p);
}

// --- corals: [geometry, its colours] -------------------------------------------------------------------------------
export function corals() {
  const rand = rng(23), branch = [], grow = (a, dir, len, w, n) => {
    const b = a.clone().addScaledVector(dir, len);
    branch.push(colored(new THREE.CylinderGeometry(w * 0.7, w, len, 4, 1, true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir)).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), 0xffffff));
    if (n) for (let k = 0; k < (n > 1 ? 3 : 2); k++) grow(b, dir.clone().add(V(rand() - 0.5, rand() * 0.35, rand() - 0.5).multiplyScalar(1.5)).normalize(), len * 0.74, w * 0.68, n - 1);
  };
  grow(V(0, -0.1, 0), V(0, 1, 0), 0.34, 0.1, 3);
  const fan = [];
  for (let k = 0; k < 9; k++) { const a = -1.15 + (k / 8) * 2.3, L = 1 - Math.abs(a) * 0.3; fan.push(bar([0, 0, 0], [Math.sin(a) * L * 0.6, Math.cos(a) * L * 0.62, 0.02], 0.03, 0xffffff), bar([Math.sin(a) * L * 0.6, Math.cos(a) * L * 0.62, 0.02], [Math.sin(a * 1.25) * L, Math.cos(a * 1.1) * L, 0.08], 0.024, 0xffffff)); }
  for (const r of [0.5, 0.82]) for (let k = 0; k < 7; k++) { const a = -1.12 + k * 0.32, b = a + 0.32; fan.push(bar([Math.sin(a) * r, Math.cos(a) * r, 0.03], [Math.sin(b) * r, Math.cos(b) * r, 0.03], 0.016, 0xffffff)); }
  const table = [colored(new THREE.CylinderGeometry(0.08, 0.17, 0.5, 7).translate(0, 0.25, 0), 0xffffff)];
  for (const [r, y, x, z] of [[0.85, 0.52, 0, 0], [0.55, 0.78, 0.25, 0.12], [0.36, 0.98, -0.18, -0.14]]) table.push(colored(new THREE.CylinderGeometry(r, r * 0.55, 0.09, 13).translate(x, y, z), 0xffffff));
  const sponge = [[0, 0, 1], [0.27, 0.1, 0.7], [-0.24, 0.16, 0.82], [0.06, -0.28, 0.58], [-0.1, 0.33, 0.5]].map(([x, z, h]) => colored(new THREE.CylinderGeometry(0.16, 0.1, h, 8, 1, true).translate(x, h / 2, z), 0xffffff));
  const brain = new THREE.IcosahedronGeometry(1, 3), q = brain.attributes.position;
  for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), k = 1 + 0.06 * Math.sin(x * 17 + Math.sin(z * 11) * 2) + 0.05 * Math.sin(z * 15 + y * 9); q.setXYZ(i, x * k, Math.max(-0.1, y * k * 0.75), z * k); }
  brain.computeVertexNormals();
  return [
    { geo: merge(branch), hues: [0xff5a4a, 0xff8a3a, 0xff4a8a, 0xffd04a], s: [3, 8] },
    { geo: merge(fan), hues: [0xc04aff, 0xff4aa0, 0xff7a3a], s: [3, 8] },
    { geo: merge(table), hues: [0x3ad8b0, 0x4aa8ff, 0xf0a0c8], s: [3, 7.5] },
    { geo: merge(sponge), hues: [0xffb02a, 0xff6a3a, 0xb060ff], s: [2.5, 6] },
    { geo: colored(brain, 0xffffff), hues: [0x9ad84a, 0xff9ab0, 0x3ac0a0], s: [1.2, 3.4] },
  ];
}
// a fluted column, whole or broken off at h
export function columnGeo(h, whole) {
  const g = new THREE.CylinderGeometry(0.92, 1.05, h, 20), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const a = Math.round(Math.atan2(p.getZ(i), p.getX(i)) / 0.31416), k = a % 2 ? 0.9 : 1; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); if (!whole && p.getY(i) > h / 2 - 0.01) p.setY(i, p.getY(i) - 1.6 * Math.abs(Math.sin(a))); }
  g.computeVertexNormals();
  return merge([colored(g.translate(0, h / 2 + 1, 0), 0xa8b4a6, 0xd8dccb), box(2.8, 1, 2.8, 0, 0.5, 0, 0xa8b4a6), ...(whole ? [box(2.7, 0.8, 2.7, 0, h + 1.4, 0, 0xd8dccb), colored(new THREE.CylinderGeometry(1.45, 0.95, 0.8, 16).translate(0, h + 0.8, 0), 0xd8dccb)] : [])]);
}
