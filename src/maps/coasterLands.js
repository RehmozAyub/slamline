// The lands of COASTER PARK between the rides: the painted ground with its paths and pools of light, the
// lagoon, the haunted house round its tunnel, the coaster's station over the way that opens on the final lap,
// GOLD GULCH's rocks and shop fronts, grandstands, lamps and trees.
import * as THREE from 'three';
import { fbm, buildTerrain, makeHeightFn } from '../terrain.js';
import { merge, colored, instanced, scatter } from '../scenery.js';
import { addWorldDetail } from '../detail.js';
import { textTexture } from '../textures.js';
import { hillAt, HILL } from './coaster.data.js';
import { LAYOUT_SCALE } from './shape.js';
import { STATION } from './coasterPath.js';
import { Bulbs, box, cyl, ball, bar, stripes, glowMat, smooth } from './coasterKit.js';

export const G = 0.05; // the flat ground (the road lies at 0.3)
export const WATER = -0.9;
const GOLD = 0xffc040;
const B = { x0: -780, z0: -640, w: 1640, d: 1360 }; // the painted part of the ground (world)
const GULCH = [-486, 189, 282, 900]; // x0 x1 z0 z1: where the ground is hilly
// the lagoon: under the jump, round the coaster's splashdown (north) and the log flume's (south)
export const LAGOON = [[300, 476], [300, 448], [338, 434], [356, 404], [332, 372], [264, 362], [210, 378], [197, 414], [216, 438], [246, 448], [246, 476], [232, 502], [240, 562], [282, 590], [362, 594], [424, 582], [440, 542], [434, 490], [404, 478], [340, 478]];
export const inLagoon = (x, z) => {
  let inside = false;
  for (let i = 0, j = LAGOON.length - 1; i < LAGOON.length; j = i++) { const [xi, zi] = LAGOON[i], [xj, zj] = LAGOON[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside; }
  return inside;
};

// the paths of the park: from each ride to the nearest of four crossings, and from crossing to crossing.
// Bent lines [x0, z0, xm, zm, x1, z1, width]
const HUBS = [[-250, 130], [40, -120], [330, 60], [-20, 190]];
export function parkPaths(rides) {
  const link = (x0, z0, x1, z1, w) => [x0, z0, (x0 + x1) / 2 + (z1 - z0) * 0.16, (z0 + z1) / 2 - (x1 - x0) * 0.16, x1, z1, w], out = HUBS.map((h, k) => link(...h, ...HUBS[(k + 1) % 4], 12));
  for (const r of rides) if (r.path) { const h = [...HUBS].sort((p, q) => Math.hypot(p[0] - r.x, p[1] - r.z) - Math.hypot(q[0] - r.x, q[1] - r.z))[0]; out.push(link(h[0], h[1], r.x, r.z, 8)); }
  return out;
}

// --- the ground, painted: one picture for the whole park and one for the light lying on it ---------------------
// rides: [{ x, z, r, hue }]; paths: parkPaths; lamps: [{ x, z, hue, r }]
export function paintGround(track, rides, paths, lamps, rand) {
  const W = 2048, H = Math.round((W * B.d) / B.w), mk = (k) => { const c = document.createElement('canvas'); c.width = W / k; c.height = H / k; const g = c.getContext('2d'); g.scale(W / k / B.w, H / k / B.d); g.translate(-B.x0, -B.z0); g.lineCap = g.lineJoin = 'round'; return [c, g]; };
  const [a, g] = mk(1), [e, l] = mk(2);
  g.fillStyle = '#4c7a48'; g.fillRect(B.x0, B.z0, B.w, B.d);
  for (let k = 0; k < 900; k++) { g.fillStyle = rand() < 0.5 ? 'rgba(116,160,84,0.16)' : 'rgba(40,74,52,0.2)'; g.beginPath(); g.ellipse(B.x0 + 40 + rand() * (B.w - 80), B.z0 + 40 + rand() * (B.d - 80), 10 + rand() * 34, 8 + rand() * 24, rand() * 3, 0, 6.29); g.fill(); }
  l.fillStyle = '#000'; l.fillRect(B.x0, B.z0, B.w, B.d);
  const P = {}, along = (c, s0, s1, lat = 0) => { c.beginPath(); for (let s = s0; s <= s1; s += 6) { track.pointAt(s, lat, P); if (s === s0) c.moveTo(P.x, P.z); else c.lineTo(P.x, P.z); } };
  const stroke = (c, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.stroke(); };
  // the car park outside the gate
  g.fillStyle = '#3a3a42'; g.fillRect(-770, -260, 118, 520);
  g.fillStyle = '#c8c0a8'; for (let z = -250; z < 250; z += 3) for (const x of [-760, -736, -712, -688]) if (Math.round(z + 250) % 6 === 0) g.fillRect(x, z, 11, 0.4);
  // paths from ride to ride, round plazas under each
  const paver = '#a5897c', edge = '#d8c0a4';
  const link = (x0, z0, mx, mz, x1, z1, w) => { for (const [col, ww] of [[edge, w + 1.6], [paver, w]]) { g.beginPath(); g.moveTo(x0, z0); g.quadraticCurveTo(mx, mz, x1, z1); stroke(g, col, ww); } l.beginPath(); l.moveTo(x0, z0); l.quadraticCurveTo(mx, mz, x1, z1); stroke(l, 'rgba(255,190,120,0.16)', w + 4); };
  for (const p of paths) link(...p);
  // the paved band along the road, land by land
  const band = (s0, s1, col, w, line) => { along(g, s0, s1); stroke(g, line, w + 2.4); along(g, s0, s1); stroke(g, col, w); };
  band(0, 1190, paver, 62, edge); band(1430, 2300, '#9a8a92', 58, edge); band(2300, 2990, '#6f8f96', 58, '#cfe0d8'); band(3650, track.length, paver, 62, edge);
  g.globalAlpha = 0.85; along(g, 1170, 1450); stroke(g, '#2a2636', 140); along(g, 1190, 1430); stroke(g, '#1f1c2c', 90); g.globalAlpha = 1; // dead ground by the haunted house
  for (const [w, al] of [[270, 0.35], [230, 0.5], [190, 1]]) { g.globalAlpha = al; along(g, 3040, 3640); stroke(g, '#8c4c30', w); } // the red dirt of the gulch
  g.globalAlpha = 1;
  g.fillStyle = '#8c4c30'; g.beginPath(); g.ellipse(-190, 560, 300, 120, 0, 0, 6.29); g.fill();
  for (let k = 0; k < 420; k++) { const x = -470 + rand() * 620, z = 330 + rand() * 330; g.fillStyle = rand() < 0.5 ? 'rgba(168,96,58,0.3)' : 'rgba(96,48,34,0.28)'; g.beginPath(); g.ellipse(x, z, 4 + rand() * 16, 3 + rand() * 9, rand() * 3, 0, 6.29); g.fill(); }
  // paving stones: rows across the band
  g.globalAlpha = 0.22;
  for (let s = 0; s < track.length; s += 4) { if ((s > 1190 && s < 1430) || (s > 2990 && s < 3650)) continue; track.pointAt(s, -28, P); const x = P.x, z = P.z; track.pointAt(s, 28, P); g.beginPath(); g.moveTo(x, z); g.lineTo(P.x, P.z); stroke(g, s % 8 ? '#5a4a50' : '#e8d4b8', s % 8 ? 0.7 : 1.4); }
  g.globalAlpha = 1;
  for (const r of rides) {
    for (const [q, col] of [[r.r + 7, edge], [r.r + 6, paver], [r.r + 3.4, r.hue], [r.r + 2, '#7a6a70']]) { g.fillStyle = col; g.beginPath(); g.arc(r.x, r.z, q, 0, 6.29); g.fill(); }
    lamps.push({ x: r.x, z: r.z, r: r.r + 26, hue: r.hue, k: 0.55 });
  }
  l.globalCompositeOperation = 'lighter';
  for (const p of lamps) {
    const c = new THREE.Color(p.hue ?? 0xffc080), k = p.k ?? 0.62, r = p.r ?? 13, o = l.createRadialGradient(p.x, p.z, 0, p.x, p.z, r), rgb = `${Math.round(c.r * 255)},${Math.round(c.g * 235)},${Math.round(c.b * 225)}`;
    o.addColorStop(0, `rgba(${rgb},${k})`); o.addColorStop(0.45, `rgba(${rgb},${k * 0.4})`); o.addColorStop(1, `rgba(${rgb},0)`);
    l.fillStyle = o; l.fillRect(p.x - r, p.z - r, r * 2, r * 2);
  }
  const tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  return addWorldDetail(new THREE.MeshStandardMaterial({ map: tex(a), emissiveMap: tex(e), emissive: 0xffffff, emissiveIntensity: 0.62, roughness: 0.82 }), { fine: [0.55, 0.42], macro: [0.02, 0.3], rough: 0.2 });
}
const groundUv = (geo) => { const p = geo.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[i * 2] = (p.getX(i) - B.x0) / B.w; uv[i * 2 + 1] = 1 - (p.getZ(i) - B.z0) / B.d; } geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return geo; };

export function buildGround({ scene, index, hw, material }) {
  const nat = (x, z) => { const k = hillAt(x / LAYOUT_SCALE, z / LAYOUT_SCALE) * smooth(GULCH[3] - 20, GULCH[3] - 190, z); return G + k * (HILL.h + (fbm(x * 0.012, z * 0.012, 3) - 0.35) * 9); };
  const height = makeHeightFn(index, nat, { hw, near: -0.25, blendStart: 5, blendEnd: 46 });
  const [x0, x1, z0, z1] = GULCH, shape = new THREE.Shape([[-3000, 3000], [3000, 3000], [3000, -3000], [-3000, -3000]].map(([x, y]) => new THREE.Vector2(x, y)));
  shape.holes.push(new THREE.Path(LAGOON.map(([x, z]) => new THREE.Vector2(x, -z))), new THREE.Path([[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => new THREE.Vector2(x, -z))));
  const flat = new THREE.Mesh(groundUv(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, G, 0)), material);
  flat.receiveShadow = true;
  scene.add(flat);
  const hill = buildTerrain({ size: [x1 - x0, z1 - z0], res: [130, 118], center: [(x0 + x1) / 2, (z0 + z1) / 2], heightAt: height, colorAt: (c) => c.setRGB(1, 1, 1), material });
  groundUv(hill.geometry);
  scene.add(hill);
  return (x, z) => (x > x0 && x < x1 && z > z0 && z < z1 ? height(x, z) : inLagoon(x, z) ? -5 : G);
}

// quay walls, a pale kerb and a line of light round the lagoon; its water
export function buildLagoon({ scene, water, K }) {
  const stone = new THREE.MeshStandardMaterial({ color: 0xb8c4c8, roughness: 0.8, side: THREE.DoubleSide }), n = LAGOON.length, pos = [], kerbs = [], b = new Bulbs(K.bulbMat);
  for (let i = 0; i < n; i++) {
    const [x0, z0] = LAGOON[i], [x1, z1] = LAGOON[(i + 1) % n], road = x0 === x1 && Math.abs(z0 - z1) < 40, y = road ? 0.2 : G;
    pos.push(x0, y, z0, x1, y, z1, x0, -6, z0, x1, y, z1, x1, -6, z1, x0, -6, z0);
    if (road) continue; // (the jump's own edges)
    const len = Math.hypot(x1 - x0, z1 - z0);
    kerbs.push({ x: (x0 + x1) / 2, y: 0.2, z: (z0 + z1) / 2, ry: Math.atan2(x1 - x0, z1 - z0), sz: len + 0.7 });
    b.line([x0, 0.75, z0], [x1, 0.75, z1], Math.round(len / 2.2), [0x35d6ff, 0xffffff], { wave: 9, size: 0.42 });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  scene.add(new THREE.Mesh(g, stone), instanced(new THREE.BoxGeometry(1.3, 0.7, 1), stone, kerbs, { receive: true }));
  b.mesh(scene, K.thin);
  const w = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(LAGOON.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2), water);
  w.position.y = WATER;
  scene.add(w);
}

// --- the haunted house: its walls stand round the tunnel's slab ----------------------------------------------
export function spookTexture() { // u: up the wall (8 m), v: along the road (8 m)
  const S = 512, mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return [c, c.getContext('2d')]; }, [a, g] = mk(), [e, l] = mk();
  for (let y = 0; y < S; y += 32) { g.fillStyle = (y / 32) % 2 ? '#6a489c' : '#4a3478'; g.fillRect(0, y, S, 32); }
  g.fillStyle = '#4a2c1c'; g.fillRect(0, 0, 150, S); g.fillStyle = '#6a4428'; g.fillRect(146, 0, 12, S);
  for (let y = 0; y < S; y += 64) { g.strokeStyle = '#2c1810'; g.lineWidth = 5; g.strokeRect(86, y + 8, 52, 48); }
  l.fillStyle = '#000'; l.fillRect(0, 0, S, S);
  for (const [y, k] of [[128, 0], [384, 1]]) { // portraits, lying on their side; their eyes glow
    g.fillStyle = '#b08a30'; g.fillRect(210, y - 62, 170, 124); g.fillStyle = '#14101c'; g.fillRect(224, y - 48, 142, 96);
    g.fillStyle = k ? '#8a9a7a' : '#b0a08a'; g.beginPath(); g.ellipse(310, y, 38, 28, 0, 0, 6.29); g.fill(); g.fillStyle = '#241a30'; g.fillRect(224, y - 40, 50, 80);
    for (const c of [g, l]) { c.fillStyle = '#9dff5a'; for (const d of [-11, 11]) { c.beginPath(); c.ellipse(316, y + d, 8, 5, 0, 0, 6.29); c.fill(); } }
  }
  for (const [x, y] of [[440, 60], [470, 250], [430, 330], [480, 470], [180, 250], [186, 10]]) for (const c of [g, l]) { c.fillStyle = '#c8ff3a'; for (const d of [-9, 9]) { c.beginPath(); c.arc(x, y + d, 5.5, 0, 6.29); c.fill(); } } // eyes in the dark
  g.strokeStyle = 'rgba(210,214,230,0.5)'; g.lineWidth = 1.5;
  for (const [x, y] of [[500, 0], [500, 256]]) for (let k = 0; k < 8; k++) { const an = Math.PI / 2 + (k / 7) * Math.PI; g.beginPath(); g.moveTo(x, y + 128); g.lineTo(x + Math.cos(an) * 90, y + 128 + Math.sin(an) * 90); g.stroke(); g.beginPath(); g.arc(x, y + 128, 14 + k * 10, Math.PI / 2, Math.PI * 1.5); g.stroke(); }
  const tex = (c) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { map: tex(a), emissive: tex(e) };
}
export function hauntedHouse({ scene, track, tunnel, K, top, free, U }) {
  const hw = track.halfWidth, W = hw + 6, P = {}, WALL = 0x3a3052, ROOF = 0x241c3a, TRIM = 0x6a5a92, parts = [], lit = [], b = new Bulbs(K.bulbMat);
  const at = (s, lat, y, geo) => { track.pointAt(s, lat, P); return geo.rotateY(P.heading).translate(P.x, y, P.z); };
  const window = (s, lat, y, w, h, face, hue) => lit.push(at(s, lat, y, merge([box(w, h, 0.2, 0, 0, 0, hue), colored(new THREE.CircleGeometry(w / 2, 10, 0, Math.PI).translate(0, h / 2, 0.1), hue), colored(new THREE.CircleGeometry(w / 2, 10, 0, Math.PI).rotateY(Math.PI).translate(0, h / 2, -0.1), hue)]).rotateY(face)));
  const { a, b: z1 } = tunnel, mid = (a + z1) / 2;
  // roofs along the hull, steep and crooked, a dormer in each
  for (let s = a + 12, k = 0; s < z1 - 6; s += 19, k++) {
    const h = 12 + (k % 3) * 5;
    parts.push(at(s, 0, top, colored(new THREE.CylinderGeometry(0.62, 1, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0).scale(W * 1.44, h, 14.5), ROOF, 0x3c2f5c)), at(s, 0, top + h, box(W * 1.32, 0.8, 9.4, 0, 0.2, 0, TRIM)));
    for (const sd of [-1, 1]) { parts.push(at(s, sd * (W - 1), top, merge([box(5, 6.5, 5.5, 0, 2.6, 0, WALL), colored(new THREE.ConeGeometry(4.6, 5.5, 4).rotateY(Math.PI / 4).translate(0, 8.4, 0), ROOF)]))); window(s, sd * (W + 1.6), top + 2.4, 2.2, 2.6, Math.PI / 2, k % 2 ? 0x8dff4a : 0xffa03a); window(s, sd * (W + 0.1), top - 7, 2, 3.4, Math.PI / 2, k % 2 ? 0xb06aff : 0x8dff4a); }
  }
  // fronts: two towers, a gable with a skull over the way in, teeth hanging from the lintel
  for (const [s, dir] of [[a, -1], [z1, 1]]) {
    const f = [], face = dir < 0 ? Math.PI : 0;
    for (const sd of [-1, 1]) {
      const x = sd * (W + 3.5), h = sd * dir > 0 ? 34 : 27;
      f.push(cyl(5.2, 6, h, x, h / 2 - 1, 0, WALL, 10), cyl(6.4, 5.4, 1.6, x, h - 1, 0, TRIM, 10), colored(new THREE.ConeGeometry(6.8, 15, 10).translate(x, h + 7, 0), ROOF), bar([x, h + 14, 0], [x, h + 18, 0], 0.14, TRIM), box(2.2, 1, 0.12, x + 1.1, h + 17.2, 0, 0x8dff4a));
      for (const [y, hue] of [[8, 0x8dff4a], [16, 0xffa03a], [h - 6, 0x8dff4a]]) lit.push(at(s, x, y, merge([box(1.9, 3, 0.2, 0, 0, dir * 6.0, hue), box(0.2, 3, 1.9, 6.0, 0, 0, hue), box(0.2, 3, 1.9, -6.0, 0, 0, hue)])));
    }
    const gable = new THREE.Shape([[-W, top - 0.4], [-W * 0.5, top + 12], [0, top + 21], [W * 0.5, top + 12], [W, top - 0.4]].map(([x, y]) => new THREE.Vector2(x, y)));
    f.push(colored(new THREE.ExtrudeGeometry(gable, { depth: 3, bevelEnabled: false }).translate(0, 0, -1.5), WALL, 0x54467c), box(W * 2 + 1, 1.6, 4.6, 0, top + 0.2, 0, TRIM));
    for (let k = -5; k <= 5; k++) f.push(colored(new THREE.ConeGeometry(1.0, 2.8 - Math.abs(k) * 0.1, 5).rotateZ(Math.PI).translate(k * 2.2, top - 3.4, dir * 1.2), 0xe8e4d0)); // teeth
    // the skull
    f.push(ball(4, 0, top + 9.6, dir * 1.6, 0xf0ecd8, 16, 1, 0.95, 0.6), box(4.2, 2.6, 2.4, 0, top + 5.6, dir * 2.1, 0xf0ecd8)); for (let k = -1; k <= 1; k++) f.push(box(0.25, 1.6, 0.3, k * 1.2, top + 5.1, dir * 3.4, 0x1a1424));
    lit.push(at(s, 0, 0, merge([-1, 1].map((sd) => ball(1.15, sd * 1.55, top + 9.9, dir * 3.6, 0x7dff3a, 9, 1, 1.15, 0.5)))));
    parts.push(at(s, 0, 0, merge(f)));
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(21, 3.3), new THREE.MeshBasicMaterial({ map: textTexture(dir < 0 ? 'THE SCREAMERY' : 'THANKS FOR DYING BY', { bg: '#1a1028', fg: '#9dff5a', accent: '#8a4cff', font: `italic 900 ${dir < 0 ? 140 : 88}px Bahnschrift, "Segoe UI", sans-serif` }) }));
    track.pointAt(s + dir * 2.6, 0, P);
    sign.position.set(P.x, top + 2.2, P.z); sign.rotation.y = P.heading + face;
    scene.add(sign);
    for (const sd of [-1, 1]) for (let k = 0; k < 26; k++) { const f2 = k / 25, x = W * (1 - f2), y = f2 < 0.5 ? top + f2 * 24 : top + 12 + (f2 - 0.5) * 18; track.pointAt(s + dir * 1.9, sd * x, P); b.add(P.x, y + 0.4, P.z, k % 2 ? 0x9dff5a : 0xb06aff, { ph: k / 8, size: 0.5 }); }
  }
  b.mesh(scene, K.thin);
  const m = new THREE.Mesh(merge(parts), K.paint);
  m.castShadow = m.receiveShadow = true;
  scene.add(m, new THREE.Mesh(merge(lit), K.lamp));
  // the graveyard: stones, dead trees, ground mist lit green
  const rand = K.rand, stones = [], trees = [], mist = [];
  for (let k = 0; k < 170; k++) {
    track.pointAt(a - 40 + rand() * (z1 - a + 80), (rand() < 0.5 ? -1 : 1) * (W + 8 + rand() * 34), P);
    if (!free(P.x, P.z, 9) || inHull(track, tunnel, P.x, P.z, W + 4)) continue;
    const t = { x: P.x, y: G, z: P.z, ry: rand() * 6.28, rz: (rand() - 0.5) * 0.3, s: 0.9 + rand() * 0.7 };
    if (k % 5 === 0) trees.push({ ...t, rz: 0, s: 1 + rand() * 0.8 }); else if (k % 5 === 1) mist.push({ ...t, y: 1.6, rz: 0, ry: 0, s: 1 }); else stones.push(t);
  }
  scene.add(instanced(merge([box(1.1, 1.5, 0.3, 0, 0.6, 0, 0x8a88a0), colored(new THREE.CylinderGeometry(0.55, 0.55, 0.3, 10).rotateX(Math.PI / 2).translate(0, 1.35, 0), 0x8a88a0)]), K.paint, stones));
  const wood = 0x2c2230, limbs = [bar([0, 0, 0], [0.3, 5, 0.2], 0.4, wood, 6)];
  for (const [y, x, z, h] of [[3.2, 2.4, 0.6, 2.4], [4, -2.2, 1, 2.2], [4.9, 1.4, -1.8, 2.6], [4.8, -0.9, -1.2, 3], [2.6, -1.6, -1.4, 1.6]]) { limbs.push(bar([0.2, y, 0.1], [x, y + h, z], 0.17, wood, 5)); limbs.push(bar([x * 0.6, y + h * 0.55, z * 0.6], [x * 0.9 + z * 0.8, y + h * 1.4, z - x * 0.4], 0.09, wood, 4)); }
  scene.add(instanced(merge(limbs), K.paint, trees));
  // what lives inside: skeletons that jump out of the walls as the race comes, ghosts under the ceiling
  const bone = 0xf4f0dc, sk = [ball(0.42, 0, 2.7, 0, bone, 9, 1, 1.1, 1), box(0.42, 0.2, 0.3, 0, 2.32, 0.12, bone), bar([0, 1, 0], [0, 2.3, 0], 0.08, bone, 5), box(0.7, 0.2, 0.3, 0, 1.0, 0, bone)];
  for (let k = 0; k < 4; k++) sk.push(box(0.95 - k * 0.12, 0.09, 0.42, 0, 2.05 - k * 0.24, 0, bone));
  for (const sd of [-1, 1]) sk.push(bar([sd * 0.45, 2.1, 0], [sd * 1.05, 2.5, 0.3], 0.07, bone, 4), bar([sd * 1.05, 2.5, 0.3], [sd * 0.95, 3.2, 0.5], 0.07, bone, 4), bar([sd * 0.25, 1, 0], [sd * 0.3, 0, 0], 0.08, bone, 4), ball(0.12, sd * 0.16, 2.75, 0.36, 0x101010, 5));
  // lanterns under the ceiling, green and violet by turns, and what else hangs there: spiders on threads
  const hang = [], webs = [], beams = [], S8 = [ball(0.75, 0, 0, -0.5, 0x2a1c3c, 10, 1, 0.8, 1.2), ball(0.42, 0, 0, 0.55, 0x3a2850, 8), cyl(0.03, 0.03, 9, 0, 4.9, 0, 0xd8d8f0, 3)];
  for (const sd of [-1, 1]) { S8.push(ball(0.13, sd * 0.17, 0.12, 0.92, 0x9dff5a, 5)); for (let k = 0; k < 4; k++) { const z = 0.7 - k * 0.42; S8.push(bar([sd * 0.4, 0, z * 0.4], [sd * 1.3, 0.8, z * 1.5], 0.06, 0x2a1c3c, 4), bar([sd * 1.3, 0.8, z * 1.5], [sd * 1.9, -0.7, z * 2.2], 0.05, 0x2a1c3c, 4)); } }
  for (let s = a + 8, k = 0; s < z1 - 4; s += 9, k++) { track.pointAt(s, k % 2 ? 5.5 : -5.5, P); hang.push({ x: P.x, y: P.y + 8.6, z: P.z, ry: P.heading, color: k % 2 ? 0x8dff4a : 0xb070ff }); if (k % 3 === 1) webs.push({ x: P.x - P.rx * (k % 2 ? 5.5 : -5.5), y: P.y + 6.4, z: P.z - P.rz * (k % 2 ? 5.5 : -5.5), ry: P.heading + Math.PI }); }
  scene.add(instanced(merge([cyl(0.5, 0.36, 1.1, 0, 0, 0, 0xffffff, 8), ball(0.3, 0, -0.75, 0, 0xffffff, 6)]), K.lamp, hang, { cast: false }), instanced(merge([cyl(0.62, 0.62, 0.16, 0, 0.6, 0, 0x1a1428, 8), cyl(0.05, 0.05, 1.6, 0, 1.3, 0, 0x1a1428, 4)]), K.paint, hang, { cast: false }));
  for (let s = a + 3.5; s < z1 - 2; s += 9) { track.pointAt(s, 0, P); beams.push({ x: P.x, y: P.y + 9.9, z: P.z, ry: P.heading }); }
  scene.add(instanced(merge([box(hw * 2 + 6, 0.6, 0.9, 0, 0, 0, 0x7a4ac0), ...[-1, 1].map((sd) => bar([sd * (hw + 3), -3.4, 0], [sd * (hw - 1.4), 0, 0], 0.32, 0x7a4ac0, 5))]), K.paint, beams, { cast: false }));
  // cobwebs in the corners of the beams, chains hanging off them, tall windows with a storm behind them
  const nets = [], chains = [], panes = [];
  beams.forEach((t, k) => { const [c, n] = [Math.cos(t.ry), Math.sin(t.ry)], put = (list, x, y, z, more) => list.push({ x: t.x + c * x + n * z, y: t.y + y, z: t.z - n * x + c * z, ry: t.ry, ...more });
    for (const sd of [-1, 1]) if ((k + sd) % 3) put(nets, sd * (hw + 3.2), 0.4, 0.5, { sx: sd * 1.0, sy: 1, sz: 1 });
    for (const x of k % 2 ? [-8.6, 1.8] : [8.6, -1.8]) put(chains, x, -0.3, 0, { sy: 0.75 + (k % 4) * 0.2, sx: 1, sz: 1 });
    if (k % 2) for (const sd of [-1, 1]) put(panes, sd * (hw + 3.15), -4.6, 4.5, { ry: t.ry - sd * Math.PI / 2 }); });
  const net = new THREE.MeshBasicMaterial({ map: webTexture(), color: 0xd8d2ff, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
  scene.add(instanced(new THREE.PlaneGeometry(5.4, 5.4).translate(-2.7, -2.7, 0), net, nets, { cast: false }));
  const links = []; for (let k = 0; k < 8; k++) links.push(box(k % 2 ? 0.06 : 0.24, 0.42, k % 2 ? 0.24 : 0.06, 0, -0.2 - k * 0.34, 0, 0x9a92b8));
  links.push(box(0.5, 0.36, 0.5, 0, -2.95, 0, 0x5a5478), box(0.1, 0.5, 0.36, 0, -3.3, 0, 0x9a92b8));
  scene.add(instanced(merge(links), K.paint, chains, { cast: false }));
  const storm = new THREE.MeshBasicMaterial({ map: paneTexture() }), CALM = new THREE.Color(0.55, 0.5, 0.95), FLASH = new THREE.Color(2.1, 2.2, 2.9);
  scene.add(instanced(new THREE.PlaneGeometry(3.4, 6), storm, panes, { cast: false }));
  // (and the light they throw across the floor)
  const shaft = new THREE.MeshBasicMaterial({ map: softTexture(true), color: 0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const shafts = instanced(new THREE.PlaneGeometry(13, 9).rotateX(-Math.PI / 2), shaft, panes.map((t) => ({ x: t.x + Math.sin(t.ry) * 6.5, y: t.y - 5.0, z: t.z + Math.cos(t.ry) * 6.5, ry: t.ry - Math.PI / 2 })), { cast: false });
  shafts.renderOrder = 2;
  scene.add(shafts);
  // bats under the roof, off ahead of whoever comes in
  const flock = new THREE.InstancedMesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.4, 0, 0, -0.4, 1.3, 0, -0.35, 0, 0, -0.4, 0, 0, 0.4, -1.3, 0, -0.35, -0.14, 0, 0.3, 0.14, 0, 0.3, 0, 0.3, 0.45], 3)), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uTime: U.uTime }, vertexShader: 'uniform float uTime; varying float vK; void main() { vec3 p = position; vK = abs(p.x); p.y += abs(p.x) * sin(uTime * 17.0 + float(gl_InstanceID) * 2.1) * 0.9; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0); }', fragmentShader: 'varying float vK; void main() { gl_FragColor = vec4(mix(vec3(0.02, 0.01, 0.04), vec3(0.20, 0.09, 0.30), min(1.0, vK)), 1.0); }' }), 18);
  flock.frustumCulled = false;
  scene.add(flock);
  let fly = 0;
  const glare = new THREE.Mesh(merge(hang.flatMap((h) => { const c = new THREE.PlaneGeometry(15, 15).rotateX(-Math.PI / 2); return [colored(c.clone().translate(h.x, h.y - 8.2, h.z), h.color), colored(c.translate(h.x, h.y + 0.9, h.z), h.color)]; })), new THREE.MeshBasicMaterial({ vertexColors: true, map: softTexture(true), transparent: true, opacity: 0.34, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  glare.renderOrder = 2;
  const spiders = new THREE.InstancedMesh(merge(S8), K.paint, webs.length);
  spiders.frustumCulled = false;
  scene.add(glare, spiders);
  const spots = [];
  for (let s = a + 14, k = 0; s < z1 - 8; s += 13, k++) spots.push({ s, sd: k % 2 ? 1 : -1, up: 0 });
  const skel = new THREE.InstancedMesh(merge(sk), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: 0x8dff6a, emissiveIntensity: 0.55 }), spots.length);
  const ghostGeo = merge([colored(new THREE.SphereGeometry(0.8, 12, 7, 0, Math.PI * 2, 0, Math.PI / 2), 0xffffff), cyl(0.8, 1.1, 1.6, 0, -0.8, 0, 0xffffff, 12, true), ball(0.14, -0.28, 0.2, 0.74, 0x101018, 5), ball(0.14, 0.28, 0.2, 0.74, 0x101018, 5), ball(0.16, 0, -0.2, 0.86, 0x101018, 5, 1, 1.6)]);
  const ghosts = new THREE.InstancedMesh(ghostGeo, new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(0.5, 1.0, 0.75), transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide }), 14);
  // bats round the towers
  const bat = new THREE.BufferGeometry(); bat.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.5, 0, 0, -0.5, 1.7, 0, -0.2, 0, 0, -0.5, 0, 0, 0.5, -1.7, 0, -0.2], 3));
  const bats = new THREE.InstancedMesh(bat, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uTime: U.uTime }, vertexShader: 'uniform float uTime; void main() { vec3 p = position; float i = float(gl_InstanceID); p.y += abs(p.x) * sin(uTime * 14.0 + i * 1.7) * 0.75; float a = uTime * (0.7 + fract(i * 0.37) * 0.5) + i * 2.4, r = 14.0 + fract(i * 0.61) * 22.0; vec3 q = vec3(p.x * cos(a) + p.z * sin(a), p.y, -p.x * sin(a) + p.z * cos(a)); q += vec3(cos(a) * r, sin(uTime * 0.9 + i) * 4.0 + fract(i * 0.29) * 16.0, -sin(a) * r); gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.0); }', fragmentShader: 'void main() { gl_FragColor = vec4(0.012, 0.008, 0.02, 1.0); }' }), 26);
  track.pointAt(a + 6, 0, P); bats.position.set(P.x, top + 22, P.z); bats.frustumCulled = false;
  for (const o of [skel, ghosts]) { o.frustumCulled = false; }
  scene.add(skel, ghosts, bats);
  const mistMesh = instanced(new THREE.PlaneGeometry(26, 7), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.16, 0.42, 0.14), transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, map: softTexture() }), mist, { cast: false });
  scene.add(mistMesh);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0);
  return { mid, update(dt, time, s) {
    spots.forEach((k, i) => {
      const d = track.deltaS(s, k.s), on = d > -8 && d < 46;
      k.up += ((on ? 1 : 0) - k.up) * Math.min(1, dt * (on ? 9 : 2.5));
      track.pointAt(k.s, k.sd * (hw + 1.9 - k.up * 0.5), P);
      skel.setMatrixAt(i, m4.compose(v.set(P.x, P.y - 3.6 + k.up * (4.5 + 0.35 * Math.abs(Math.sin(time * 9 + i))), P.z), q.setFromAxisAngle(Y, P.heading + (k.sd > 0 ? -1 : 1) * (Math.PI / 2) + Math.sin(time * 11 + i) * 0.25), one.setScalar(1.5)));
    });
    webs.forEach((h, i) => spiders.setMatrixAt(i, m4.compose(v.set(h.x, h.y + Math.sin(time * 1.4 + i * 1.9) * 0.9, h.z), q.setFromAxisAngle(Y, h.ry + Math.sin(time * 0.7 + i) * 0.7), one.setScalar(1))));
    spiders.instanceMatrix.needsUpdate = true;
    // lightning: a flicker and a flash every five seconds or so
    const w = (time + 0.9 * Math.sin(time * 0.37)) % 5.2, flash = Math.max(0.45 * Math.exp(-w * 9), w > 0.3 ? Math.exp(-(w - 0.3) * 4.5) : 0);
    storm.color.copy(CALM).lerp(FLASH, flash); shaft.color.setRGB(0.42 * flash, 0.44 * flash, 0.7 * flash);
    // the bats keep some way ahead of the race and swarm back once it has gone
    const into = track.deltaS(a, s), want = into > -60 && into < z1 - a ? Math.max(0, into) + 26 : 20;
    fly += (want - fly) * Math.min(1, dt * 2.2);
    for (let i = 0; i < 18; i++) {
      const g = Math.min(z1 - a - 4, Math.max(5, fly + (i % 6) * 5.5 + Math.sin(time * 1.3 + i * 2.7) * 5));
      track.pointAt(a + g, Math.sin(time * (0.9 + (i % 5) * 0.13) + i * 1.9) * 8.6, P);
      flock.setMatrixAt(i, m4.compose(v.set(P.x, P.y + 6.4 + (i % 4) * 0.7 + Math.sin(time * 2.2 + i) * 0.7, P.z), q.setFromAxisAngle(Y, P.heading + Math.cos(time * (0.9 + (i % 5) * 0.13) + i * 1.9) * 0.8), one.setScalar(1)));
    }
    flock.instanceMatrix.needsUpdate = true;
    one.setScalar(1);
    for (let i = 0; i < 14; i++) {
      const f = (time * 0.05 * (1 + (i % 3) * 0.4) + i / 14) % 1, high = i % 2; // (half of them glide under the beams, the others by the walls, out of the driver's view)
      track.pointAt(a + 6 + f * (z1 - a - 12), high ? Math.sin(time * 0.8 + i * 2.2) * 7.5 : (i % 4 ? 1 : -1) * (8.6 + Math.sin(time * 0.8 + i) * 1.4), P);
      ghosts.setMatrixAt(i, m4.compose(v.set(P.x, P.y + (high ? 7.2 : 4.4) + Math.sin(time * 1.6 + i) * 0.8, P.z), q.setFromAxisAngle(Y, P.heading + Math.PI + Math.sin(time + i) * 0.6), one.setScalar(1.15)));
    }
    one.setScalar(1);
    skel.instanceMatrix.needsUpdate = ghosts.instanceMatrix.needsUpdate = true;
  } };
}
// a cobweb in a corner (top right of the picture), and a tall pointed window with clouds behind it
function webTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'); g.strokeStyle = '#fff'; g.lineWidth = 2;
  const R = [0.92, 0.74, 0.84, 0.7, 0.86, 0.76, 0.95], at = (k, f) => { const a = Math.PI / 2 + (k / 6) * (Math.PI / 2); return [256 + Math.cos(a) * 250 * R[k] * f, Math.sin(a) * 250 * R[k] * f]; };
  for (let k = 0; k < 7; k++) { g.beginPath(); g.moveTo(256, 0); g.lineTo(...at(k, 1)); g.stroke(); }
  for (let f = 0.16; f < 1; f += 0.14) { g.beginPath(); g.moveTo(...at(0, f)); for (let k = 1; k < 7; k++) { const [x0, y0] = at(k - 1, f), [x1, y1] = at(k, f); g.quadraticCurveTo((x0 + x1) / 2 * 0.94 + 256 * 0.06, (y0 + y1) / 2 * 0.94, x1, y1); } g.stroke(); }
  return new THREE.CanvasTexture(c);
}
function paneTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 226;
  const g = c.getContext('2d'); g.fillStyle = '#120c1e'; g.fillRect(0, 0, 128, 226);
  g.beginPath(); g.moveTo(12, 216); g.lineTo(12, 78); g.quadraticCurveTo(16, 30, 64, 8); g.quadraticCurveTo(112, 30, 116, 78); g.lineTo(116, 216); g.closePath(); g.clip();
  const s = g.createLinearGradient(0, 0, 0, 226); s.addColorStop(0, '#6a5cd0'); s.addColorStop(1, '#c8b8ff'); g.fillStyle = s; g.fillRect(0, 0, 128, 226);
  g.fillStyle = 'rgba(40,26,86,0.55)'; for (const [x, y, r] of [[30, 60, 26], [70, 48, 24], [100, 74, 26], [20, 130, 22], [58, 146, 30], [104, 138, 24]]) { g.beginPath(); g.ellipse(x, y, r, r * 0.45, 0, 0, 6.29); g.fill(); }
  g.strokeStyle = '#120c1e'; g.lineWidth = 6; for (const x of [64]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 226); g.stroke(); } for (const y of [80, 124, 168]) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const inHull = (track, t, x, z, w) => { const p = track.project(x, z); return Math.abs(p.lateral) < w && track.deltaS(t.a - 10, p.s) > 0 && track.deltaS(p.s, t.b + 10) > 0; };
function softTexture(round = false) {
  const c = document.createElement('canvas'); c.width = 128; c.height = round ? 128 : 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(64, 32, 2, 64, 32, 62);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  if (round) g.translate(0, 32); else g.setTransform(1, 0, 0, 0.5, 0, 16); g.fillStyle = r; g.fillRect(0, -32, 128, 128);
  return new THREE.CanvasTexture(c);
}

// --- the coaster's station: its track and platforms up on one side of the way through, a deck for the
// queue on the other, one striped roof over the lot. Returns where its crowd stands and its gate lights --------
export function coasterStation({ scene, sc, K, ground }) {
  const path = sc.path, L = path.length, P = {}, p = [], b = new Bulbs(K.bulbMat), people = [], RED = 0xd8203a, CREAM = 0xfff0d4;
  const u0 = L * 0.2, u1 = L * 0.72, Y = STATION.y, MID = 4, R = 18, H = 6.5, base = Y + 5.6, step = 6;
  const at = (u, lat, y, geo) => { path.pointAt(u, lat, P); return geo.rotateY(P.heading).translate(P.x, y, P.z); }; // (local x is to the left)
  const decks = [[10.4, 5.6], [18.9, 4], [-9.8, 4.8]];
  for (let u = u0 + step / 2, k = 0; u < u1; u += step, k++) {
    for (const [lat, w] of decks) p.push(at(u, lat, Y, box(w, 0.5, step + 0.4, 0, -0.1, 0, k % 2 ? 0xc89a70 : 0xb88a62)));
    p.push(at(u, 7.6, Y, box(0.2, 1.1, step + 0.2, 0, 0.7, 0, GOLD)), at(u, -7.4, Y, box(0.2, 1.1, step + 0.2, 0, 0.7, 0, GOLD)), at(u, 7.5, Y, box(0.3, 1.4, step + 0.2, 0, -0.9, 0, k % 2 ? RED : CREAM)), at(u, -7.3, Y, box(0.3, 1.4, step + 0.2, 0, -0.9, 0, k % 2 ? RED : CREAM)));
    const roof = [];
    for (let j = 0; j < 9; j++) { const a0 = Math.PI * (1 - j / 9), a1 = Math.PI * (1 - (j + 1) / 9), x0 = Math.cos(a0) * R, y0 = Math.sin(a0) * H, x1 = Math.cos(a1) * R, y1 = Math.sin(a1) * H; roof.push(colored(new THREE.BoxGeometry(Math.hypot(x1 - x0, y1 - y0) + 0.2, 0.35, step + 0.05).rotateZ(Math.atan2(y1 - y0, x1 - x0)).translate((x0 + x1) / 2, (y0 + y1) / 2, 0), (j + k) % 2 ? RED : CREAM)); }
    p.push(at(u, MID, base, merge(roof)));
    if (k % 2 === 0) for (const lat of [MID - R + 0.6, -7.4, 7.7, MID + R - 0.6]) { path.pointAt(u, lat, P); const g = ground(P.x, P.z) - 1, top = Math.abs(lat) < 9 ? Y : base + 0.3; p.push(at(u, lat, 0, box(0.6, top - g, 0.6, 0, (top + g) / 2, 0, CREAM))); }
    for (const lat of [-7.2, 7.4]) { path.pointAt(u, lat, P); b.line([P.x, Y - 1.8, P.z], [P.x + P.tx * step, Y - 1.8, P.z + P.tz * step], 6, [0xffd070, 0xff4b5c], { wave: 6, ph: k, size: 0.36 }); }
    path.pointAt(u, MID, P);
    for (let j = 1; j < 9; j++) { const a = Math.PI * (j / 9); b.add(P.x + P.rx * Math.cos(a) * (R - 0.6), base + Math.sin(a) * (H - 0.5), P.z + P.rz * Math.cos(a) * (R - 0.6), 0xffe0a0, { ph: k / 5 + j / 9, size: 0.5 }); }
    for (const [lat, n] of [[9, 3], [11.6, 2], [18.6, 2], [-9.4, 3]]) for (let j = 0; j < n; j++) { path.pointAt(u + (K.rand() - 0.5) * step, lat + (K.rand() - 0.5) * 1.4, P); people.push({ x: P.x, y: Y + 0.15, z: P.z, ry: P.heading + (lat > 0 ? -1 : 1) * -Math.PI / 2 + (K.rand() - 0.5) }); }
  }
  // a front at each end, with the name over the way through
  for (const [u, dir] of [[u0, -1], [u1, 1]]) {
    const arch = new THREE.Shape();
    arch.moveTo(-R - 1, base - 1.4); for (let j = 0; j <= 12; j++) { const a = Math.PI * (1 - j / 12); arch.lineTo(Math.cos(a) * (R + 1.2), base + Math.sin(a) * (H + 2.6)); } arch.lineTo(R + 1, base - 1.4); arch.lineTo(-R - 1, base - 1.4);
    p.push(at(u + dir * 0.6, MID, 0, colored(new THREE.ExtrudeGeometry(arch, { depth: 0.8, bevelEnabled: false }).translate(0, 0, -0.4), RED)));
    path.pointAt(u + dir * 1.4, MID, P);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(25, 5), new THREE.MeshBasicMaterial({ map: textTexture('SCREAMLINE', { bg: '#7a0f2a', fg: '#ffe9a8', accent: '#ffc040' }) }));
    sign.position.set(P.x, base + 3, P.z); sign.rotation.y = P.heading + (dir < 0 ? Math.PI : 0);
    scene.add(sign);
    for (let j = 0; j <= 40; j++) { const a = Math.PI * (j / 40); b.add(P.x + P.rx * Math.cos(a) * (R + 0.8), base + Math.sin(a) * (H + 2.2), P.z + P.rz * Math.cos(a) * (R + 0.8), j % 2 ? 0xffc23a : 0xffffff, { ph: j / 6, size: 0.55 }); }
  }
  b.mesh(scene, K.thin);
  const m = new THREE.Mesh(merge(p), K.paint);
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
  // signal lamps over the way in: red while it is shut
  const lamps = glowMat(0xff2020, 3), heads = [];
  for (const u of [u0 - 1.6, u1 + 1.6]) for (const lat of [-4.4, 4.4]) { path.pointAt(u, lat, P); heads.push({ x: P.x, y: base - 2.6, z: P.z }); }
  scene.add(instanced(new THREE.SphereGeometry(0.75, 10, 8), lamps, heads, { cast: false }));
  return { people, lamps, u0, u1 };
}

// --- GOLD GULCH ------------------------------------------------------------------------------------------------
export function goldGulch({ scene, track, K, ground, free, rides }) {
  const rand = K.rand, P = {}, rocks = [], b = new Bulbs(K.bulbMat), WOOD = 0x8a5630, DARK = 0x5a3620;
  const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, emissive: 0x7a2c10, emissiveIntensity: 0.22 });
  // mesas: stacked, banded slabs of red rock
  const mesa = () => { const q = []; let r = 1; for (let k = 0; k < 6; k++) { const h = 0.17, g = new THREE.CylinderGeometry(r * (0.93 - 0.02 * k), r, h, 9, 1), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const an = Math.atan2(a.getZ(i), a.getX(i)), w = 1 + 0.16 * Math.sin(an * 2 + k * 0.4) + 0.1 * Math.sin(an * 5 + 1); a.setX(i, a.getX(i) * w); a.setZ(i, a.getZ(i) * w); } q.push(colored(g.translate(0, k * h + h / 2, 0), [0xb0522c, 0xd8804a, 0x9a4426, 0xe0935a, 0xa84c2a, 0xc87042][k])); r *= k % 2 ? 0.97 : 0.86; } return merge(q); };
  const near = (x, z, r) => rides.some((o) => o.nearAny(x, z, r)), put = (x, z, s, h, m = 6) => { if (!free(x, z, s * 1.2 + m) || near(x, z, s * 1.2 + 4)) return; rocks.push({ x, y: ground(x, z) - 1.5, z, ry: rand() * 6.28, sx: s, sy: h, sz: s * (0.8 + rand() * 0.4) }); };
  for (const [x, z, s, h] of [[-470, 660, 46, 74], [-400, 720, 60, 96], [-300, 740, 64, 82], [-200, 730, 54, 104], [-96, 715, 58, 78], [10, 690, 46, 66], [96, 640, 36, 48], [-520, 560, 36, 52], [-290, 552, 15, 30], [-170, 556, 12, 22], [-394, 574, 13, 26], [-60, 470, 11, 21], [-140, 440, 10, 20], [110, 520, 16, 26], [30, 560, 20, 34], [-440, 470, 14, 30], [-20, 340, 12, 22]]) put(x, z, s, h, 3);
  for (let k = 0; k < 130; k++) { const x = -470 + rand() * 640, z = 330 + rand() * 330, s = 0.7 + rand() * rand() * 5; put(x, z, s, s * (0.9 + rand() * 1.1), 3.4); }
  scene.add(instanced(mesa(), rockMat, rocks, { receive: true }));
  // cacti
  const cac = 0x3f8a4a, cactus = merge([cyl(0.42, 0.5, 4.4, 0, 2.2, 0, cac, 8), ball(0.42, 0, 4.4, 0, cac, 7), bar([0, 1.8, 0], [1.3, 2, 0], 0.28, cac), bar([1.3, 1.9, 0], [1.3, 3.4, 0], 0.28, cac), bar([0, 2.5, 0], [-1.2, 2.7, 0], 0.26, cac), bar([-1.2, 2.6, 0], [-1.2, 3.9, 0], 0.26, cac)]);
  scene.add(instanced(cactus, K.paint, scatter(Math.round(60 * K.density), rand, [-470, 150, 330, 640], (x, z) => (free(x, z, 8) && !near(x, z, 4) && !rocks.some((r) => Math.hypot(r.x - x, r.z - z) < r.sx * 1.1) ? { x, y: ground(x, z) - 0.2, z, ry: rand() * 6.28, s: 0.8 + rand() * 0.9 } : null))));
  // the old town's shop fronts along the road, porch lamps lit
  const fronts = [[0xb8552e, 'SALOON'], [0x3f7f88, 'ASSAY OFFICE'], [0xc89a3a, 'GENERAL STORE'], [0x7a3a4a, 'UNDERTAKER'], [0x4a7a4a, 'BANK (EMPTY)']], houses = [];
  for (const [s0, s1, side] of [[3030, 3110, -1], [3310, 3420, -1], [3425, 3560, -1], [3600, 3660, -1]]) for (let s = s0; s < s1; s += 15.5) {
    track.pointAt(s, side * (track.halfWidth + 11.5), P);
    if (!free(P.x, P.z, 9.4) || near(P.x, P.z, 8)) continue;
    houses.push({ x: P.x, z: P.z, y: ground(P.x, P.z), ry: Math.atan2(track.pointAt(s, 0, {}).x - P.x, track.pointAt(s, 0, {}).z - P.z), k: houses.length % 5 });
  }
  fronts.forEach(([c, name], k) => {
    const mine = houses.filter((h) => h.k === k);
    if (!mine.length) return;
    const h = 8.6 + (k % 3) * 1.4, q = [box(13.5, 7.5, 9, 0, 2.7, -1.2, DARK), box(14, h + 2, 0.5, 0, h / 2 - 1, 3.4, c), box(14.6, 0.6, 1, 0, h, 3.5, 0xf0dcb0), box(14.4, 0.3, 3.6, 0, 3.7, 5, WOOD), box(14, 0.5, 3.4, 0, -0.4, 5, WOOD)];
    for (const x of [-6.6, -2.4, 2.4, 6.6]) q.push(box(0.3, 4.6, 0.3, x, 1.6, 6.5, 0xe8d0a0));
    for (let j = 0; j < 14; j++) q.push(box(0.08, h, 0.1, -6.6 + j, h / 2 - 0.4, 3.68, DARK));
    scene.add(instanced(merge(q), K.paint, mine));
    scene.add(instanced(merge([box(1.9, 2.1, 0.12, -4.4, 1.6, 3.8, 0xffc060), box(1.9, 2.1, 0.12, 4.4, 1.6, 3.8, 0xffc060), box(2.1, 2.9, 0.12, 0, 1.2, 3.8, 0xff9a40)]), K.lamp2, mine, { cast: false }));
    const sign = new THREE.MeshBasicMaterial({ map: textTexture(name, { bg: '#3a1c10', fg: '#ffd88a', accent: '#c87a30', font: '900 118px Georgia, serif' }) });
    scene.add(instanced(new THREE.PlaneGeometry(10.6, 2.4).translate(0, 6.2, 3.85), sign, mine, { cast: false }));
    for (const t of mine) for (let j = 0; j < 12; j++) { const lx = -6.9 + j * 1.25, lz = 6.8; b.add(t.x + Math.cos(t.ry) * lx + Math.sin(t.ry) * lz, t.y + 3.6, t.z - Math.sin(t.ry) * lx + Math.cos(t.ry) * lz, 0xffb050, { ph: j / 5, rate: 0.4, size: 0.4 }); }
  });
  // the winding tower at the way into the corkscrew, its wheel turning
  const tower = new THREE.Group(), T = track.pointAt(3096, 0, P), t = [], hw = track.halfWidth;
  tower.position.set(T.x, T.y, T.z); tower.rotation.y = T.heading;
  for (const sd of [-1, 1]) for (const z of [-3, 3]) { t.push(bar([sd * (hw + 7), -2, z * 1.5], [sd * (hw + 2.6), 21, z], 0.55, WOOD, 6)); b.line([T.x + T.rx * -sd * (hw + 6), T.y + 4, T.z + T.rz * -sd * (hw + 6)], [T.x + T.rx * -sd * (hw + 2.4), T.y + 20, T.z + T.rz * -sd * (hw + 2.4)], 16, [0xffb050], { rate: 0.5, size: 0.45 }); }
  for (const y of [14, 20.6]) for (const z of [-3, 3]) t.push(box(hw * 2 + 9, 0.8, 0.8, 0, y, z, WOOD));
  for (let k = -3; k <= 3; k++) t.push(bar([k * 3.6 - 1.8, 14, 3], [k * 3.6 + 1.8, 20.6, 3], 0.25, DARK, 5));
  t.push(box(hw * 2 + 8, 0.4, 7, 0, 21, 0, DARK), stripes(4, 7, 27, 0.4, 31, [0x9a4a2a, 0x7a3a22]), box(0.6, 6, 0.6, -4, 24, -4, WOOD), box(0.6, 6, 0.6, 4, 24, -4, WOOD), box(0.6, 6, 0.6, -4, 24, 4, WOOD), box(0.6, 6, 0.6, 4, 24, 4, WOOD));
  const tm = new THREE.Mesh(merge(t), K.paint); tm.castShadow = true; tower.add(tm);
  const wheelParts = [colored(new THREE.TorusGeometry(2.6, 0.25, 6, 24), 0x2a2428)];
  for (let k = 0; k < 6; k++) wheelParts.push(box(0.18, 5, 0.18, 0, 0, 0, 0x4a3a38).rotateZ((k / 6) * Math.PI));
  const wheel = new THREE.Mesh(merge(wheelParts), K.paint); wheel.position.set(0, 24.2, 0); tower.add(wheel);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(17, 4.2), new THREE.MeshBasicMaterial({ map: textTexture('GOLD GULCH', { bg: '#3a1c10', fg: '#ffd88a', accent: '#ffb050', font: '900 140px Georgia, serif' }) }));
  sign.position.set(0, 17.4, -3.6); sign.rotation.y = Math.PI; tower.add(sign);
  scene.add(tower);
  // lanterns strung over the road
  for (let s = 3318; s < 3640; s += 24) { track.pointAt(s, -hw - 4, P); const a = [P.x, P.y + 9.5, P.z]; track.pointAt(s, hw + 4, P); b.line(a, [P.x, P.y + 9.5, P.z], 15, [0xffb050, 0xff7a30], { sag: 1.6, rate: 0.35, size: 0.62 }); }
  b.mesh(scene, K.thin);
  return { update(dt, time) { wheel.rotation.z = time * 1.2; } };
}

// --- grandstands: steps up from the road, a striped roof, a crowd (returned as people) -----------------------------
export function grandstands({ scene, track, K, places }) {
  const parts = [], people = [], P = {}, b = new Bulbs(K.bulbMat), ROWS = 7, rand = K.rand;
  for (const [s, side, len, hue] of places) {
    track.pointAt(s, side * (track.halfWidth + 5.5), P);
    const ry = Math.atan2(P.rx * side, P.rz * side), g = [], y = P.y - 0.25, put = (x, z) => [P.x + Math.cos(ry) * x + Math.sin(ry) * z, P.z - Math.sin(ry) * x + Math.cos(ry) * z]; // (local +z: away from the road)
    for (let r = 0; r < ROWS; r++) { g.push(box(len, 0.7 * (r + 1) + 1, 1.5, 0, (0.7 * (r + 1) + 1) / 2 - 1, r * 1.5, r % 2 ? 0x8a8ea8 : 0x747892)); for (let x = -len / 2 + 0.7; x < len / 2; x += 0.95) if (rand() < 0.62 * K.density + 0.12) { const [px, pz] = put(x, r * 1.5 + 0.1); people.push({ x: px, y: y + 0.7 * (r + 1), z: pz, ry: ry + Math.PI }); } }
    const D = ROWS * 1.5;
    for (let j = 0; j < len / 4; j++) g.push(colored(new THREE.BoxGeometry(4, 0.3, D + 3).rotateX(-0.12).translate(-len / 2 + 2 + j * 4, 10.6, D / 2 - 1), j % 2 ? 0xfff0d4 : hue));
    for (const x of [-len / 2 + 0.4, 0, len / 2 - 0.4]) g.push(box(0.5, 11, 0.5, x, 5.2, D - 0.4, 0xf4f2ea));
    g.push(box(len, 1.3, 0.3, 0, 0.6, -0.9, hue));
    parts.push(merge(g).rotateY(ry).translate(P.x, y, P.z));
    const [ax, az] = put(-len / 2, -2.6), [cx, cz] = put(len / 2, -2.6);
    b.line([ax, y + 9.9, az], [cx, y + 9.9, cz], Math.round(len / 1.1), [0xffd070, 0xffffff, hue], { wave: 8, size: 0.45 });
  }
  const m = new THREE.Mesh(merge(parts), K.paint);
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
  b.mesh(scene, K.thin);
  return people;
}

// --- along the road: the rides' big signs, and giant sweets instead of trees --------------------------------------
// list: [s, side, name, background, letters]; a board on two poles, turned to those who come up the road
export function rideSigns({ scene, track, K, list, free }) {
  const b = new Bulbs(K.bulbMat), parts = [], P = {}, W = 17, H = 5;
  for (const [s, side, name, bg, fg] of list) {
    track.pointAt(s, side * (track.halfWidth + 12.5), P);
    if (!free(P.x, P.z, 9)) continue;
    const y = P.y + 9.5, ry = P.heading + Math.PI + side * 0.3, c = Math.cos(ry), n = Math.sin(ry), at = (x, h, z) => [P.x + c * x + n * z, y + h, P.z - n * x + c * z]; // (local +z: toward the traffic)
    parts.push(merge([box(W + 1.2, H + 1.2, 0.6, 0, 0, -0.4, fg), box(0.7, 13, 0.7, -W / 2 + 1.5, -6.2, -0.8, 0xf4f0ff), box(0.7, 13, 0.7, W / 2 - 1.5, -6.2, -0.8, 0xf4f0ff), colored(new THREE.ConeGeometry(2.1, 3.6, 3).rotateZ(Math.PI / 2 * -side).translate(-side * (W / 2 + 2.6), 0, -0.2), fg), ball(0.9, -W / 2, H / 2 + 1.3, -0.4, GOLD, 8), ball(0.9, W / 2, H / 2 + 1.3, -0.4, GOLD, 8)]).rotateY(ry).translate(P.x, y, P.z));
    const ink = '#' + fg.toString(16).padStart(6, '0'), board = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: textTexture(name, { bg, fg: ink, accent: ink, font: `italic 900 ${name.length > 10 ? 104 : 140}px Bahnschrift, "Segoe UI", sans-serif` }) }));
    board.position.set(P.x, y, P.z); board.rotation.y = ry;
    scene.add(board);
    for (const h of [-1, 1]) b.line(at(-W / 2 - 0.3, h * (H / 2 + 0.3), 0.3), at(W / 2 + 0.3, h * (H / 2 + 0.3), 0.3), 16, [0xffd070, 0xffffff], { wave: 5, size: 0.36 });
    for (const x of [-1, 1]) b.line(at(x * (W / 2 + 0.3), -H / 2, 0.3), at(x * (W / 2 + 0.3), H / 2, 0.3), 5, [0xffd070, 0xffffff], { wave: 5, size: 0.36 });
  }
  const m = new THREE.Mesh(merge(parts), K.paint);
  m.castShadow = true;
  scene.add(m);
  b.mesh(scene, K.thin);
}
// spots: [{ x, y, z, ry, k }]: lollipops and candy canes as tall as houses
export function candyLane({ K, spots }) {
  const pop = (a, c) => { const q = [cyl(0.24, 0.24, 7.5, 0, 3.7, 0, 0xfff6ec, 7)], n = 40, pos = [[], []]; // a disc with a spiral on it
    for (let i = 0; i < n; i++) for (let j = 0; j < 6; j++) { const r0 = (j / 6) * 2.7, r1 = ((j + 1) / 6) * 2.7, a0 = (i / n) * 6.2832 + j * 0.55, a1 = ((i + 1) / n) * 6.2832 + j * 0.55, t = pos[Math.floor(i / 5) % 2]; for (const z of [0.36, -0.36]) { const p = (r, an) => [Math.cos(an) * r, 9.6 + Math.sin(an) * r, z * (1 - (r / 2.7) ** 4 * 0.4)]; t.push(...p(r0, a0), ...p(r1, a0 + 0.55), ...p(r1, a1 + 0.55), ...p(r0, a0), ...p(r1, a1 + 0.55), ...p(r0, a1)); } }
    pos.forEach((t, i) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(t, 3)); g.computeVertexNormals(); q.push(colored(g, i ? a : c)); });
    q.push(colored(new THREE.TorusGeometry(2.66, 0.3, 6, 26).translate(0, 9.6, 0), a)); return merge(q); };
  const cane = () => { const q = []; for (let i = 0; i < 18; i++) { const p = (f) => (f < 11 ? [0, f * 0.75, 0] : [1.7 - Math.cos((f - 11) / 7 * 3.4) * 1.7, 8.25 + Math.sin((f - 11) / 7 * 3.4) * 1.7, 0]); q.push(bar(p(i), p(i + 1.04), 0.46, i % 2 ? 0xff2f4a : 0xfff6ec, 8)); } return merge(q); };
  [pop(0xff4f9a, 0xfff2fa), pop(0x2ac0e8, 0xfff6d8), pop(0xffa020, 0xfff4e0), cane()].forEach((g, k) => K.scene.add(instanced(g, K.paint, spots.filter((t) => t.k % 4 === k))));
}
// a rubber duck the size of a house, afloat on the lagoon, watching the race
export function giantDuck(K, x, z, s = 3.4) {
  const g = new THREE.Group(), Y = 0xffd21f;
  const m = new THREE.Mesh(merge([ball(2, 0, 0.9, 0, Y, 18, 1, 0.72, 1.35), colored(new THREE.ConeGeometry(1, 1.7, 10).rotateX(-0.9).translate(0, 1.9, -2.3), Y), ball(1.25, 0, 3.0, 1.3, Y, 16), colored(new THREE.SphereGeometry(0.62, 12, 8).scale(1.1, 0.36, 1.1).translate(0, 2.8, 2.55), 0xff7a1a), ball(0.26, -0.55, 3.4, 2.3, 0x111118, 8), ball(0.26, 0.55, 3.4, 2.3, 0x111118, 8), ball(0.1, -0.5, 3.5, 2.52, 0xffffff, 6), ball(0.1, 0.6, 3.5, 2.52, 0xffffff, 6), ball(1, -1.75, 1.1, -0.2, 0xffc010, 10, 0.4, 0.7, 1.2), ball(1, 1.75, 1.1, -0.2, 0xffc010, 10, 0.4, 0.7, 1.2), cyl(0.6, 0.6, 1.0, 0, 4.6, 1.2, 0x2a3ac0, 14), cyl(1.05, 1.05, 0.12, 0, 4.12, 1.2, 0x2a3ac0, 16)]), K.paint);
  m.castShadow = true;
  g.scale.setScalar(s); g.position.set(x, WATER - 0.5, z); g.add(m); K.scene.add(g);
  let turn = 0;
  return { r: 6 * s, update(dt, time, wild, focus) {
    const want = focus ? Math.atan2(focus.x - x, focus.z - z) : 0, d = Math.atan2(Math.sin(want - turn), Math.cos(want - turn));
    turn += d * Math.min(1, dt * 0.8);
    g.rotation.set(Math.sin(time * 0.9) * 0.05, turn, Math.sin(time * 1.2) * 0.07); g.position.y = WATER - 0.9 + Math.sin(time * 1.1) * 0.35;
  } };
}
