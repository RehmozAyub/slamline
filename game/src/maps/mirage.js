// MIRAGE BAY: a desert megacity at blue hour, gold-lit towers between the sea and the dunes. The
// boulevard runs at the great tower and jumps the lagoon at its foot through a fountain show,
// the corniche loops the loop inside a giant observation wheel, the old town is raced through a
// covered bazaar, and the way home is over the dunes, up a wall-ride on the side of one and
// through a golden frame the size of a skyscraper.
import * as THREE from 'three';
import { LAYOUTS, LAYOUT_SCALE, MIRAGE } from './layouts.js';
import { fbm, buildTerrain, makeHeightFn } from '../terrain.js';
import { rng, colored, merge, instanced, scatter } from '../scenery.js';
import { addWorldDetail } from '../detail.js';
import { waterMaterial } from '../water.js';
import { windowTextures, radialTexture, textTexture } from '../textures.js';
import { TUNNEL_STYLES } from '../tunnel.js';
import { Train } from '../train.js';
import { palmGeometry } from './coast.js';
import { mirageLife } from './mirageLife.js';

const COAST = MIRAGE.sea * LAYOUT_SCALE, DESERT = MIRAGE.desert * LAYOUT_SCALE;
const SEA_Y = -2.4, POOL_Y = -1.5, STREET_Y = -0.25;
const TOWER = { x: -655, z: -345, h: 430 }; // the great tower, dead ahead down the boulevard
const BAY = { x0: 60, x1: 575, z: -462 }; // where the sea comes in to the corniche's promenade
const SAIL = { x: 455, z: -690 }; // the sail hotel on its island
const BASIN = { x0: 130, x1: 370, z0: -392, z1: -312 }; // the yacht basin inside the corniche
const GOLD = 0xffb84a;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const glowMat = (c, k = 3, extra = {}) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), ...extra });

// --- towers: every facade's UVs are in metres (a window tile covers 32 x 64 m) ---------------
// a prism from horizontal slices: outline(t) gives the footprint (list of [x, z]) at height t (0-1)
function sliceTower(h, slices, outline) {
  const pos = [], uv = [], idx = [];
  const n = outline(0).length;
  for (let k = 0; k <= slices; k++) {
    const t = k / slices, o = outline(t);
    let along = 0;
    for (let i = 0; i <= n; i++) {
      const p = o[i % n];
      if (i) along += Math.hypot(p[0] - o[i - 1][0], p[1] - o[i - 1][1]);
      pos.push(p[0], t * h, p[1]);
      uv.push(along / 32, (t * h) / 64);
    }
  }
  const row = n + 1;
  for (let k = 0; k < slices; k++) for (let i = 0; i < n; i++) {
    const a = k * row + i;
    idx.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
  }
  const base = pos.length / 3, top = outline(1);
  let cx = 0, cz = 0;
  for (const p of top) { cx += p[0] / n; cz += p[1] / n; }
  pos.push(cx, h, cz); uv.push(0.01, 0.01);
  for (const p of top) { pos.push(p[0], h, p[1]); uv.push(0.01, 0.01); }
  for (let i = 0; i < n; i++) idx.push(base, base + 1 + ((i + 1) % n), base + 1 + i);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}
// footprints wind so that the faces above point outward
const rect = (w, d, a = 0, cut = 0) => {
  const X = w / 2, Z = d / 2, c = cut;
  const pts = c ? [[X, Z - c], [X, -Z + c], [X - c, -Z], [-X + c, -Z], [-X, -Z + c], [-X, Z - c], [-X + c, Z], [X - c, Z]] : [[X, Z], [X, -Z], [-X, -Z], [-X, Z]];
  const cs = Math.cos(a), sn = Math.sin(a);
  return pts.map(([x, z]) => [x * cs - z * sn, x * sn + z * cs]);
};
const oval = (rx, rz, n = 20) => Array.from({ length: n }, (_, i) => { const a = -(i / n) * Math.PI * 2; return [Math.cos(a) * rx, Math.sin(a) * rz]; });

function towerProtos() {
  const shard = sliceTower(150, 10, (t) => rect(34 - t * 12, 34 - t * 12, 0, 5));
  { // a slanted roof: one side climbs on to a point
    const p = shard.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 134) p.setY(i, 134 + (p.getX(i) + 11) * 1.5);
    shard.computeVertexNormals();
  }
  return [
    { geo: sliceTower(72, 1, () => rect(36, 30, 0, 3)), h: 72, r: 24, top: null },
    { geo: merge([sliceTower(60, 1, () => rect(44, 34)), sliceTower(96, 1, () => rect(34, 26)), sliceTower(118, 1, () => rect(22, 18))]), h: 118, r: 28, top: 118 },
    { geo: sliceTower(160, 40, (t) => rect(32 - t * 4, 32 - t * 4, t * Math.PI * 0.55, 4)), h: 160, r: 23, top: 160 }, // the twist
    { geo: shard, h: 150, r: 25, top: 166 },
    { geo: sliceTower(130, 12, (t) => oval(21 * (1 - 0.45 * t * t), 15 * (1 - 0.3 * t * t))), h: 130, r: 22, top: 130 },
    { geo: sliceTower(44, 1, () => rect(52, 40, 0, 4)), h: 44, r: 33, top: null },
  ];
}

// the great tower: three wings round a core, each wing stepping back at its own heights so the
// terraces spiral up to the spire
function greatTower(h) {
  const parts = [], rings = [];
  const wings = [[0.17, 0.42, 0.66], [0.25, 0.5, 0.74], [0.33, 0.58, 0.82]];
  const body = h * 0.86;
  wings.forEach((steps, w) => {
    const a = (w / 3) * Math.PI * 2 + 0.52;
    let y0 = 0;
    [1, 0.74, 0.5].forEach((k, j) => {
      const y1 = body * steps[j], len = 44 * k, r = 10.5 * (0.65 + 0.35 * k);
      const lobe = Array.from({ length: 9 }, (_, i) => { const b = Math.PI / 2 - (i / 8) * Math.PI; return [len - r + Math.cos(b) * r, Math.sin(b) * r]; });
      const g = sliceTower(y1 - y0, 1, () => [...lobe, [0, -r], [0, r]]).translate(0, y0, 0).rotateY(-a);
      parts.push(g);
      rings.push({ a, len, r, y: y1 });
      y0 = y1;
    });
  });
  parts.push(sliceTower(body, 1, () => oval(13, 13, 12)), sliceTower(body * 1.06, 1, () => oval(8.5, 8.5, 12)));
  return { body: merge(parts), rings, core: body * 1.06 };
}

// --- smaller things ------------------------------------------------------------------------
function yachtGeo() {
  // bow along +z, waterline at y = 0, 30 m long
  const deck = (len, wid, y, h, off, hex, bow = 0.35) => {
    const s = new THREE.Shape();
    s.moveTo(-wid / 2, -len / 2); s.lineTo(wid / 2, -len / 2); s.lineTo(wid / 2, len / 2 - len * bow);
    s.quadraticCurveTo(wid / 2, len / 2 - len * bow * 0.3, 0, len / 2);
    s.quadraticCurveTo(-wid / 2, len / 2 - len * bow * 0.3, -wid / 2, len / 2 - len * bow);
    const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 5 });
    return colored(g.rotateX(-Math.PI / 2).scale(1, 1, -1).translate(0, y, off), hex);
  };
  const hull = [deck(30, 7, -0.6, 3, 0, 0xf6f4ee), deck(20, 6, 2.4, 2.1, -3, 0xffffff), deck(13, 5, 4.5, 1.9, -4, 0xf6f4ee), deck(6, 3.6, 6.4, 0.3, -4.5, 0xffffff),
    colored(new THREE.CylinderGeometry(0.1, 0.14, 4, 6).translate(0, 8.6, -5), 0xd8d8d8)];
  const glass = [deck(16.5, 6.1, 3.0, 0.8, -3, 0xffffff), deck(11, 5.1, 5.0, 0.8, -4, 0xffffff)];
  const fix = (parts) => { const g = merge(parts); g.computeVertexNormals(); return g; };
  return [fix(hull), fix(glass)];
}

// an old-town house: thick sand walls, a parapet; some carry a wind tower
function oldHouse(w, h, d, windTower) {
  const sand = 0xd2ab78, dark = 0xb08a5c, wood = 0x5a3a22;
  const p = [colored(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), dark, sand)];
  for (const [bw, bd, x, z] of [[w + 0.5, 0.5, 0, d / 2], [w + 0.5, 0.5, 0, -d / 2], [0.5, d, w / 2, 0], [0.5, d, -w / 2, 0]]) p.push(colored(new THREE.BoxGeometry(bw, 1.1, bd).translate(x, h + 0.4, z), sand));
  for (let x = -w / 2 + 1; x < w / 2; x += 1.4) for (const sd of [-1, 1]) p.push(colored(new THREE.CylinderGeometry(0.1, 0.1, 1, 5).rotateX(Math.PI / 2).translate(x, h - 0.8, sd * (d / 2 + 0.4)), wood));
  if (windTower) {
    const t = 3.4, y = h + 6;
    p.push(colored(new THREE.BoxGeometry(t, 6, t).translate(w / 4, h + 3, 0), sand));
    for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) p.push(colored(new THREE.BoxGeometry(0.5, 3.4, 0.5).translate(w / 4 + sx * (t / 2 - 0.25), y + 1.7, sz * (t / 2 - 0.25)), sand));
    p.push(colored(new THREE.BoxGeometry(t - 0.8, 3.4, 0.2).translate(w / 4, y + 1.7, 0), 0x3a2a1c), colored(new THREE.BoxGeometry(0.2, 3.4, t - 0.8).translate(w / 4, y + 1.7, 0), 0x3a2a1c));
    p.push(colored(new THREE.BoxGeometry(t + 0.6, 0.6, t + 0.6).translate(w / 4, y + 3.6, 0), sand));
  }
  return merge(p);
}

function camelGeo() {
  const c = 0xa87c4c, d = 0x8a6238;
  const leg = (x, z) => colored(new THREE.CylinderGeometry(0.11, 0.09, 1.5, 6).translate(x, 0.75, z), d);
  return merge([
    colored(new THREE.SphereGeometry(0.62, 10, 8).scale(0.85, 0.9, 1.6).translate(0, 1.75, 0), c),
    colored(new THREE.SphereGeometry(0.4, 8, 6).scale(0.8, 1.2, 1).translate(0, 2.35, -0.05), c),
    colored(new THREE.CylinderGeometry(0.15, 0.24, 1.5, 7).rotateX(0.75).translate(0, 2.2, 1.3), c),
    colored(new THREE.SphereGeometry(0.22, 8, 6).scale(0.8, 0.8, 1.6).translate(0, 2.8, 1.95), c),
    colored(new THREE.BoxGeometry(1.15, 0.12, 0.9).translate(0, 2.2, 0), 0xb0302a),
    leg(-0.32, 0.65), leg(0.32, 0.65), leg(-0.32, -0.65), leg(0.32, -0.65),
  ]);
}

// the fountain show, all on the GPU: every drop flies its jet's arc over and over; the jets'
// heights sway to a slow choreography. jets: { x, y, z, h, dx, dz, ph }: height h (m), landing
// dx, dz away (0: straight up and back), ph: its place in the wave
function fountains(jets, per, rand) {
  const N = jets.length * per, pos = new Float32Array(N * 3), arc = new Float32Array(N * 4), rnd = new Float32Array(N * 3);
  jets.forEach((j, k) => {
    for (let i = 0; i < per; i++) {
      const n = k * per + i;
      pos.set([j.x, j.y, j.z], n * 3);
      arc.set([j.dx || 0, j.h, j.dz || 0, j.ph], n * 4);
      rnd.set([(i + rand() * 0.8) / per, rand() - 0.5, rand() - 0.5], n * 3);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aArc', new THREE.BufferAttribute(arc, 4));
  g.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uPx: { value: 900 }, uBoost: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec4 aArc; attribute vec3 aRnd;
      uniform float uTime, uPx, uBoost; // boost: the whole show at full height as the race comes by
      varying float vA; varying float vH;
      void main() {
        bool leap = abs(aArc.x) + abs(aArc.z) > 0.5;
        // straight jets rise and sink in waves with a big burst now and then; the leaping ones hold
        float w = 0.5 + 0.5 * sin(uTime * 1.3 + aArc.w * 6.2832);
        float burst = smoothstep(0.75, 1.0, sin(uTime * 0.45 + aArc.w * 1.5));
        float k = leap ? 0.94 + 0.06 * w : mix(0.3 + 0.45 * w + 0.45 * burst, 0.85 + 0.4 * w, uBoost);
        float t = fract(uTime * 0.55 + aRnd.x);
        float y = 4.0 * aArc.y * k * t * (1.0 - t);
        float spread = (leap ? 0.5 : 1.1) * t;
        vec3 p = position + vec3(aArc.x * t + aRnd.y * spread, y, aArc.z * t + aRnd.z * spread);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(uPx * (0.7 + 1.0 * t) / max(1.0, -mv.z), 1.5, 40.0);
        vA = (1.0 - t * 0.65) * smoothstep(0.0, 0.03, t) * (1.0 - smoothstep(0.94, 1.0, t));
        vH = clamp(y / 24.0, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vA; varying float vH;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.05, d) * vA * 0.62;
        gl_FragColor = vec4(mix(vec3(1.0, 0.72, 0.38), vec3(0.75, 0.88, 1.0), vH) * a * 1.5, a);
      }`,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 3;
  return pts;
}

// the golden frame's skin: panels of overlapping rings
function frameTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#c8902c'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#ffdf8a'; g.lineWidth = 5;
  for (let y = 0; y <= 4; y++) for (let x = 0; x <= 4; x++) { g.beginPath(); g.arc(x * 64, y * 64, 44, 0, 6.29); g.stroke(); }
  g.strokeStyle = '#7a5210'; g.lineWidth = 6; g.strokeRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// the city's floor: a tile of 2 x 2 blocks (124 x 120 m) of pale paving and lawns between streets
// with their lamps lit (the slab's UVs are in metres)
function blockTextures(rand) {
  const S = 1024, mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; };
  const a = mk(), b = mk(), g = a.getContext('2d'), e = b.getContext('2d');
  g.fillStyle = '#a8957e'; g.fillRect(0, 0, S, S);
  e.fillStyle = '#000'; e.fillRect(0, 0, S, S);
  g.strokeStyle = 'rgba(90,74,58,0.22)'; g.lineWidth = 1.5;
  for (let k = 0; k < S; k += 32) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, S); g.moveTo(0, k); g.lineTo(S, k); g.stroke(); }
  for (const x of [0, 512]) for (const y of [0, 512]) {
    for (let k = 0; k < 4; k++) { // lawns in the blocks' corners
      const cx = x + (k % 2 ? 400 : 112), cy = y + (k > 1 ? 400 : 112), w = 56 + rand() * 70, h = 56 + rand() * 70;
      g.fillStyle = '#5c7a44';
      g.beginPath(); g.roundRect(cx - w / 2, cy - h / 2, w, h, 20); g.fill();
      g.strokeStyle = '#d8c4a4'; g.lineWidth = 5; g.stroke();
    }
  }
  g.fillStyle = '#4a4650';
  for (const k of [0, 512]) for (const o of [0, S]) { g.fillRect(k + o - 34, 0, 68, S); g.fillRect(0, k + o - 34, S, 68); }
  g.fillStyle = '#e8d8b8';
  for (const k of [0, 512, S]) for (let d = 0; d < S; d += 42) { g.fillRect(k - 2, d, 4, 20); g.fillRect(d, k - 2, 20, 4); }
  for (const k of [0, 512, S]) for (let d = 64; d < S; d += 128) for (const sd of [-40, 40]) for (const [px, py] of [[k + sd, d], [d, k + sd]]) {
    const r = e.createRadialGradient(px, py, 0, px, py, 44);
    r.addColorStop(0, 'rgba(255,196,120,0.75)'); r.addColorStop(1, 'rgba(255,170,90,0)');
    e.fillStyle = r; e.fillRect(px - 44, py - 44, 88, 88);
  }
  const tex = (c) => { const x = new THREE.CanvasTexture(c); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.repeat.set(1 / 124, 1 / 120); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 8; return x; };
  return { map: tex(a), emissive: tex(b) };
}

// flowing strokes (no real script) for the ring museum's windows
function strokesTexture(rand) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 256);
  g.strokeStyle = '#ffe2ac'; g.lineCap = 'round';
  for (let k = 0; k < 46; k++) {
    g.lineWidth = 4 + rand() * 8;
    const x = rand() * 1024, y = 30 + rand() * 196, w = 50 + rand() * 90;
    for (const o of [-1024, 0, 1024]) { g.beginPath(); g.moveTo(x + o, y); g.bezierCurveTo(x + o + w * 0.3, y - 60, x + o + w * 0.6, y + 60, x + o + w, y - 10); g.stroke(); }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export default {
  id: 'mirage',
  name: 'MIRAGE BAY',
  tagline: 'Golden towers between the sea and the dunes',
  weatherLabel: 'BLUE HOUR',
  layout: LAYOUTS.mirage,
  exposure: 1.02,
  envIntensity: 1.0,
  bloom: { strength: 0.3, radius: 0.45, threshold: 1.05 },
  fog: { color: 0x8a7488, density: 0.0006 },
  sky: {
    top: 0x0e2c6e, horizon: 0xf2a274, bottom: 0x4a4458,
    sunDir: new THREE.Vector3(-0.92, 0.1, 0.2), sunColor: 0xffa860, sunSize: 0.0016, sunIntensity: 4, glow: 0.5,
    stars: 0.6, clouds: 0.22, cloudColor: 0xe88a92, horizonSharp: 0.3, rays: 0.12,
  },
  sun: { color: 0xffa468, intensity: 2.4 },
  hemi: { sky: 0x86a6ff, ground: 0x8a6648, intensity: 1.4 },
  smoke: [0.82, 0.7, 0.6],
  underglow: true,
  headlights: true,
  tunnels: { bazaar: {} },
  trackStyle: {
    road: { base: '#34343a', line: '#f4ead2', edge: '#ffcf6a', lanes: 3, roughness: 0.74, cracks: 0.3, patches: 1, wear: 0.8, seed: 171 }, // new, smooth city asphalt
    kerb: null,
    barrier: { type: 'wall', color: 0xb8a488, height: 1.0, glow: [GOLD, GOLD], glowIntensity: 2.2 },
    embankment: 0xc08a54,
    shoulder: 0xa08a6c,
    shortcut: { color: 0xb08050, guide: 0xffd23f },
    rail: { glow: GOLD, glowIntensity: 2.8, steel: 0xe6e2da, under: 0x2a2c34, towers: false }, // (it hangs from the wheel's axle)
    accent: '#ffb84a',
  },

  build({ scene, track, index, density, envScene, sunDir, shortcut, jumps = [], rails = [], banks = [], tunnels = [] }) {
    const rand = rng(2071);
    const hw = track.halfWidth;
    const jump = jumps[0] || null, loop = rails.find((r) => r.kind === 'loop') || null, bank = banks[0] || null;
    const bazaar = tunnels.find((t) => t.style === 'bazaar') || null;
    const gap = (s, side) => shortcut && shortcut.isGap(s, side);
    const within = (a, b, s, m = 0) => track.deltaS(a - m, s) >= 0 && track.deltaS(s, b + m) >= 0;
    const busy = (s) => (jump && jump.near(s, 12)) || (loop && loop.inSpan(s, 30)) || (bank && bank.inSpan(s, 15)) || (bazaar && within(bazaar.a, bazaar.b, s, 8));
    const mesh = (geo, mat, x = 0, y = 0, z = 0, ry = 0, parent = scene, cast = true) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.y = ry;
      m.castShadow = cast; m.receiveShadow = cast;
      parent.add(m);
      return m;
    };

    // --- the lagoon: a pool at the tower's foot, a channel under the jump, a pool beyond -------
    // (frame of the gap: a along the road, u to the right; the channel's banks are the gap's edges)
    let lagoon = null;
    if (jump) {
      const m = track.pointAt(track.wrapS(jump.sLip + jump.gap / 2), 0);
      const at = (a, u) => [m.x + m.tx * a + m.rx * u, m.z + m.tz * a + m.rz * u];
      const h = jump.gap / 2, c = hw + 7;
      const local = [[-h, -c], [-h - 34, -c - 14], [-h - 52, -c - 52], [-h - 30, -c - 96], [h + 24, -c - 104], [h + 66, -c - 70], [h + 60, -c - 26], [h, -c],
        [h, c], [h + 34, c + 14], [h + 40, c + 50], [0, c + 74], [-h - 44, c + 58], [-h - 36, c + 16], [-h, c]];
      lagoon = { m, at, h, c, poly: local.map(([a, u]) => at(a, u)) };
    }
    const pools = [...(lagoon ? [lagoon.poly] : []), [[BASIN.x0, BASIN.z0], [BASIN.x1, BASIN.z0], [BASIN.x1, BASIN.z1], [BASIN.x0, BASIN.z1]]];
    const inPoly = (poly, x, z) => {
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, zi] = poly[i], [xj, zj] = poly[j];
        if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
      }
      return inside;
    };
    const bay = [[BAY.x0 - 26, COAST], [BAY.x0, BAY.z], [BAY.x1 - 30, BAY.z], [BAY.x1, COAST]];
    const wet = (x, z, r = 0) => z < COAST + r || (z < BAY.z + r && x > BAY.x0 - 26 - r && x < BAY.x1 + r) || pools.some((p) => inPoly(p, x, z) || (r && [[r, 0], [-r, 0], [0, r], [0, -r]].some(([dx, dz]) => inPoly(p, x + dx, z + dz))));

    // the city's ground: one slab up to the sea wall, with holes for the pools
    const shape = new THREE.Shape([[-2600, -DESERT - 34], [2600, -DESERT - 34], [2600, -COAST], ...[...bay].reverse().map(([x, z]) => [x, -z]), [-2600, -COAST]].map(([x, y]) => new THREE.Vector2(x, y)));
    for (const p of pools) shape.holes.push(new THREE.Path(p.map(([x, z]) => new THREE.Vector2(x, -z))));
    const blocks = blockTextures(rand);
    const paving = addWorldDetail(new THREE.MeshStandardMaterial({ map: blocks.map, emissiveMap: blocks.emissive, emissive: 0xffffff, emissiveIntensity: 1.1, roughness: 0.8 }), { fine: [0.5, 0.3], macro: [0.015, 0.4], rough: 0.15 });
    mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), paving, 0, STREET_Y, 0).castShadow = false;
    // quay walls round the water, a pale kerb and a line of light along their tops
    const stone = new THREE.MeshStandardMaterial({ color: 0xc8b496, roughness: 0.85, side: THREE.DoubleSide });
    const quay = (line, closed, lit = true) => {
      const n = line.length, kerbs = [], lights = [], pos = [], idx = [];
      for (let i = 0; i < (closed ? n : n - 1); i++) {
        const [x0, z0] = line[i], [x1, z1] = line[(i + 1) % n], len = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(x1 - x0, z1 - z0);
        const b = pos.length / 3;
        pos.push(x0, STREET_Y, z0, x1, STREET_Y, z1, x0, -6, z0, x1, -6, z1);
        idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
        // (no kerb across the road, where the channel's bank is the jump's edge)
        const mid = index.nearest((x0 + x1) / 2, (z0 + z1) / 2, 2).dist;
        if (lagoon && jump && Math.hypot((x0 + x1) / 2 - lagoon.m.x, (z0 + z1) / 2 - lagoon.m.z) < lagoon.h + 3 && mid < 60) continue;
        const t = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, ry, sz: len + 0.8 };
        kerbs.push({ ...t, y: 0 });
        if (lit) lights.push({ ...t, y: 0.32 });
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      scene.add(new THREE.Mesh(g, stone));
      scene.add(instanced(new THREE.BoxGeometry(1.4, 0.6, 1), stone, kerbs, { receive: true }));
      if (lit) scene.add(instanced(new THREE.BoxGeometry(0.25, 0.08, 1), quayGlow, lights, { cast: false }));
    };
    const quayGlow = glowMat(GOLD, 2.4);
    for (const p of pools) quay(p, true);
    const wall = (x0, x1, n = Math.round((x1 - x0) / 80)) => Array.from({ length: n + 1 }, (_, i) => [x0 + (x1 - x0) * i / n, COAST]);
    quay([...wall(-2600, bay[0][0]), ...bay.slice(1, 3), ...wall(bay[3][0], 2600)], false);

    // water: the sea and the pools
    const seaMat = waterMaterial({ sunDir, deep: 0x0c3a52, shallow: 0x1f7f8c, skyTop: 0x2a3a72, skyHorizon: 0xe08a68, sunColor: 0xffb070, spec: 8 });
    mesh(new THREE.PlaneGeometry(9000, 4000).rotateX(-Math.PI / 2), seaMat, 0, SEA_Y, BAY.z - 1999, 0, scene, false);
    const poolMat = waterMaterial({ sunDir, deep: 0x0a4a5c, shallow: 0x26a0a0, skyTop: 0x2a3a72, skyHorizon: 0xe09a70, sunColor: 0xffb070, spec: 6, ripple: 0.5 });
    for (const p of pools) mesh(new THREE.ShapeGeometry(new THREE.Shape(p.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2), poolMat, 0, POOL_Y, 0, 0, scene, false);

    // --- the dunes ----------------------------------------------------------------------------
    const bankMid = bank ? track.pointAt(track.wrapS(bank.s0 + bank.span / 2), bank.side * (hw + 78)) : null;
    const dune = (x, z) => {
      // long crests across the wind, a gentle windward side and a steep slip face
      const warp = fbm(x * 0.004, z * 0.004, 3) * 6;
      const f = ((x * 0.0062 + z * 0.0036 + warp) % 1 + 1) % 1;
      const crest = f < 0.72 ? smooth(0, 0.72, f) : 1 - smooth(0.72, 1, f);
      const big = fbm(x * 0.0022 + 9, z * 0.0022, 3);
      let h = crest * (5 + big * 20) + big * 16 - 4 + Math.max(0, z - 900) * 0.05;
      if (bankMid) h = Math.max(h, 30 * Math.exp(-(((x - bankMid.x) ** 2 + (z - bankMid.z) ** 2) / 95 ** 2)));
      return h;
    };
    const edge = (x, z) => smooth(DESERT - 6, DESERT + 105, z + (fbm(x * 0.012, 3.7, 2) - 0.5) * 40);
    const sandH = makeHeightFn(index, (x, z) => { const k = edge(x, z); return -0.7 + k * (dune(x, z) + 0.9); }, { hw, near: -1.2, blendStart: 12, blendEnd: 78 });
    const sandA = new THREE.Color(0xd29a62), sandB = new THREE.Color(0xe8b880), sandC = new THREE.Color(0xa86e44);
    scene.add(buildTerrain({
      size: [4400, 1700], res: [340, 130], center: [0, DESERT - 20 + 850], heightAt: sandH,
      colorAt: (c, x, y, z, ny) => {
        c.copy(sandA).lerp(sandB, fbm(x * 0.008, z * 0.008, 3));
        c.lerp(sandC, Math.min(1, (1 - ny) * 3.2));
      },
      material: addWorldDetail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96 }), { fine: [0.5, 0.25], macro: [0.02, 0.22], rough: 0.05, triplanar: true }),
    }));

    // --- towers -------------------------------------------------------------------------------
    const facades = [
      windowTextures({ lit: ['#ffc870', '#ffdca0', '#fff0d0'], litChance: 0.55, wall: '#3a3a48', seedValue: 5 }),
      windowTextures({ lit: ['#ffd890', '#ffffff', '#ffc060'], litChance: 0.38, wall: '#6a5c50', frame: '#4a4038', seedValue: 17 }),
      windowTextures({ lit: ['#a8e0ff', '#ffffff', '#ffd890'], litChance: 0.3, wall: '#1c3450', frame: '#10243a', seedValue: 29 }),
    ].map((t) => new THREE.MeshStandardMaterial({ map: t.map, emissiveMap: t.emissive, emissive: 0xffffff, emissiveIntensity: 0.95, roughness: 0.28, metalness: 0.45 }));
    const protos = towerProtos();
    const buckets = protos.map(() => facades.map(() => []));
    const crowns = [], beacons = [], placed = [];
    const oldTown = (x, z) => x > 430 && z > -70;
    const frameS = 4062, frameP = track.pointAt(frameS, 0);
    const reserved = [[TOWER.x, TOWER.z, 85], [-190, -320, 62], [frameP.x, frameP.z, 60]];
    if (loop) { const p = track.pointAt(track.wrapS(loop.s0 + loop.span / 2), 0); reserved.push([p.x, p.z, 90]); }
    const metroX = -716;
    const addTower = (k, x, z, sy, ry) => {
      const pr = protos[k], r = pr.r;
      if (z > DESERT - r - 8 || wet(x, z, r + 8) || oldTown(x, z)) return false;
      if (index.nearest(x, z, 3).dist < hw + 9 + r) return false;
      if (Math.abs(x - metroX) < r + 9 && z > -420) return false;
      if (reserved.some(([a, b, m]) => Math.hypot(a - x, b - z) < m + r)) return false;
      if (placed.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + r + 3)) return false;
      placed.push({ x, z, r });
      buckets[k][Math.floor(rand() * 3)].push({ x, y: STREET_Y, z, ry, sx: 1, sy, sz: 1 });
      if (pr.top) {
        beacons.push({ x, y: pr.top * sy + 1.5, z, s: 1 });
        if (k === 2 || k === 4 || k === 1) crowns.push({ x, y: pr.top * sy - 0.6, z, ry, s: { 1: 0.92, 2: 1.12, 4: 0.95 }[k] });
      }
      return true;
    };
    // the boulevard's canyon: a wall of towers either side of the start straight
    for (const side of [-1, 1]) for (let d = -250; d < 170; d += 24) {
      const k = [2, 3, 1, 4, 0][Math.floor(rand() * 5)], pr = protos[k];
      const s = track.wrapS(d), p = track.pointAt(s, side * (hw + (side < 0 ? 62 : 26) + pr.r + rand() * 8));
      addTower(k, p.x, p.z, 0.85 + rand() * 0.55, p.heading);
    }
    // the rest of the city: tall round downtown and the marina, thinning out inland and beyond
    // (one to a block: the streets painted on the ground run along x = 62k and z = 60k)
    for (let gx = -1519; gx <= 1519; gx += 62) for (let gz = -510; gz <= DESERT; gz += 60) {
      const x = gx + (rand() - 0.5) * 7, z = gz + (rand() - 0.5) * 7;
      const tall = Math.max(Math.exp(-(((x + 470) / 330) ** 2 + ((z + 20) / 260) ** 2)), 0.95 * Math.exp(-(((x - 230) / 230) ** 2 + ((z + 230) / 170) ** 2)));
      const far = Math.abs(x) > 760 ? 0.72 : 0.86;
      if (rand() > (tall > 0.35 ? 0.95 : far)) continue;
      const k = tall > 0.3 + rand() * 0.3 ? 1 + Math.floor(rand() * 4) : rand() < 0.5 ? 5 : 0;
      addTower(k, x, z, tall > 0.3 ? 0.75 + rand() * 0.6 : 0.4 + rand() * 0.6, (Math.floor(rand() * 4) * Math.PI) / 2);
    }
    protos.forEach((pr, k) => facades.forEach((m, f) => { if (buckets[k][f].length) scene.add(instanced(pr.geo, m, buckets[k][f], { cast: false })); }));
    scene.add(instanced(new THREE.TorusGeometry(13, 0.5, 6, 28).rotateX(Math.PI / 2), glowMat(GOLD, 2.6), crowns, { cast: false }));
    const beaconMat = glowMat(0xff2020, 5);
    scene.add(instanced(new THREE.SphereGeometry(0.9, 8, 6), beaconMat, beacons, { cast: false }));

    // the great tower: terraces edged in light, fins of light that ripple up it, a spire
    const ledMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uH: { value: TOWER.h } },
      vertexShader: 'varying float vY; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vY = w.y; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `
        uniform float uTime, uH; varying float vY;
        void main() {
          float h = vY / uH;
          float wave = 0.35 + 0.9 * pow(0.5 + 0.5 * sin(h * 16.0 - uTime * 2.2), 4.0);
          vec3 c = mix(vec3(1.0, 0.62, 0.2), vec3(0.75, 0.85, 1.0), smoothstep(-0.3, 0.9, sin(h * 5.0 - uTime * 0.5)));
          gl_FragColor = vec4(c * wave * 2.4, 1.0);
        }`,
    });
    {
      const T = greatTower(TOWER.h), g = new THREE.Group();
      mesh(T.body, facades[0], 0, 0, 0, 0, g, false);
      const fins = [], edges = [];
      T.rings.forEach((r, i) => {
        const y0 = i % 3 ? T.rings[i - 1].y : 0, dx = Math.cos(r.a), dz = Math.sin(r.a);
        fins.push(new THREE.BoxGeometry(0.9, r.y - y0, 0.9).translate(dx * (r.len + 0.4), (r.y + y0) / 2, dz * (r.len + 0.4)));
        edges.push(new THREE.TorusGeometry(r.r, 0.45, 5, 16, Math.PI).rotateZ(-Math.PI / 2).rotateX(Math.PI / 2).translate(r.len - r.r, r.y, 0).rotateY(-r.a));
      });
      mesh(merge(fins), ledMat, 0, 0, 0, 0, g, false);
      mesh(merge(edges), glowMat(GOLD, 3), 0, 0, 0, 0, g, false);
      const spire = new THREE.MeshStandardMaterial({ color: 0xd8dce4, roughness: 0.25, metalness: 0.8 });
      mesh(new THREE.CylinderGeometry(3.2, 6.5, TOWER.h * 0.07, 12), spire, 0, T.core + TOWER.h * 0.035, 0, 0, g, false);
      mesh(new THREE.CylinderGeometry(0.4, 2.2, TOWER.h * 0.13, 8), spire, 0, T.core + TOWER.h * 0.13, 0, 0, g, false);
      mesh(new THREE.SphereGeometry(1.6, 10, 8), beaconMat, 0, T.core + TOWER.h * 0.2, 0, 0, g, false);
      // a stepped plaza round its foot
      for (const [r, y] of [[62, 0.3], [54, 0.7]]) mesh(new THREE.CylinderGeometry(r, r + 0.8, 0.5, 48), stone, 0, y - 0.2, 0, 0, g);
      g.position.set(TOWER.x, STREET_Y, TOWER.z);
      scene.add(g);
    }

    // --- the fountains: arcs of water leaping over the jump, a dancing fan in each pool ---------
    let show = null;
    if (lagoon) {
      const { m, at, h, c } = lagoon, jets = [];
      const J = (a, u, o) => { const [x, z] = at(a, u); jets.push({ x, y: POOL_Y, z, ...o }); };
      const W = hw + 5;
      for (let k = 0; k < 7; k++) { // over the road, from alternate banks
        const a = -h + 5 + (k * (2 * h - 10)) / 6, sd = k % 2 ? 1 : -1;
        J(a, sd * W, { h: 21, dx: -m.rx * sd * 2 * W, dz: -m.rz * sd * 2 * W, ph: k / 7 });
      }
      for (const sd of [-1, 1]) for (let k = 0; k < 9; k++) J(-h + 3 + (k * (2 * h - 6)) / 8, sd * (c + 4), { h: 16, ph: k / 9 });
      for (let k = 0; k < 26; k++) { const a = (k / 26) * Math.PI * 2; J(8 + Math.cos(a) * 38, -c - 56 + Math.sin(a) * 28, { h: 30, ph: (k / 26) * 2 }); }
      for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; J(8 + Math.cos(a) * 14, -c - 56 + Math.sin(a) * 11, { h: 48, ph: 0.5 }); }
      for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2; J(-4 + Math.cos(a) * 24, c + 38 + Math.sin(a) * 18, { h: 24, ph: k / 14 }); }
      show = fountains(jets, Math.round(34 + 44 * density), rand);
      scene.add(show);
      const lamps = jets.map((j) => ({ x: j.x, y: POOL_Y + 0.06, z: j.z, s: 1 }));
      const pool = instanced(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: radialTexture('rgba(255,200,120,0.55)', 'rgba(255,170,90,0)', 64), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), lamps, { cast: false });
      pool.renderOrder = 2;
      scene.add(pool);
    }

    // --- the big wheel round the loop: two turning rims on an axle, cabins outside them ---------
    const wheel = [], cabins = [];
    if (loop) {
      const T = track.pointAt(loop.s0, 0), e = track.pointAt(loop.s1, 0);
      const R = loop.height * 0.62 + 24, cy = R + 5;
      const mx = (T.x + e.x) / 2, mz = (T.z + e.z) / 2;
      // across the road from its middle line: the loop drifts loop.offset sideways as it goes round
      const half = hw + Math.abs(loop.offset) / 2 + 7;
      const white = new THREE.MeshStandardMaterial({ color: 0xe8e6e0, roughness: 0.4, metalness: 0.4 });
      const rimGlow = glowMat(0x6ad8ff, 2.4), rimGold = glowMat(GOLD, 2.6);
      const g = new THREE.Group();
      g.position.set(mx, T.y, mz);
      g.rotation.y = T.heading; // local z along the road, x across it
      const cyl = (a, b, r, mat, parent) => {
        const d = new THREE.Vector3().subVectors(b, a), m = mesh(new THREE.CylinderGeometry(r, r, d.length(), 10), mat, 0, 0, 0, 0, parent);
        m.position.copy(a).addScaledVector(d, 0.5);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      };
      const V = (x, y, z) => new THREE.Vector3(x, y, z);
      cyl(V(-half - 9, cy, 0), V(half + 9, cy, 0), 2.1, white, g);
      for (const sd of [-1, 1]) {
        for (const z of [-1, 1]) cyl(V(sd * (half + 8), cy, 0), V(sd * (half + 15), -1, z * R * 0.5), 1.5, white, g);
        // the axle carries the loop: struts down to its top
        cyl(V(sd * (hw - 3), cy, 0), V(sd * (hw - 3), loop.height + 1.2, 0), 0.45, white, g);
        const rim = new THREE.Group();
        rim.position.set(sd * half, cy, 0);
        rim.add(new THREE.Mesh(new THREE.TorusGeometry(R, 0.8, 8, 90).rotateY(Math.PI / 2), white));
        rim.add(new THREE.Mesh(new THREE.TorusGeometry(R + 1.1, 0.28, 6, 90).rotateY(Math.PI / 2), rimGold));
        rim.add(new THREE.Mesh(new THREE.TorusGeometry(R * 0.62, 0.22, 6, 70).rotateY(Math.PI / 2), rimGlow));
        const spokes = [], cabs = 18;
        for (let k = 0; k < 24; k++) spokes.push({ x: 0, y: 0, z: 0, rx: (k / 24) * Math.PI * 2 });
        rim.add(instanced(new THREE.CylinderGeometry(0.12, 0.12, R, 5).translate(0, R / 2, 0), white, spokes, { cast: false }));
        rim.children[3].userData.chunkable = false; // it turns
        rim.children[3].frustumCulled = false;
        g.add(rim);
        wheel.push(rim);
        const cab = new THREE.InstancedMesh(new THREE.CapsuleGeometry(1.7, 2.6, 4, 10).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x9ac4d8, roughness: 0.15, metalness: 0.5, emissive: 0xffc880, emissiveIntensity: 0.9 }), cabs);
        cab.frustumCulled = false;
        g.add(cab);
        cabins.push({ mesh: cab, x: sd * (half + 3.4), cy, R, n: cabs });
      }
      scene.add(g);
    }

    // --- the sail hotel on its island, the ring museum --------------------------------------
    {
      const g = new THREE.Group();
      mesh(new THREE.CylinderGeometry(62, 70, 6, 40), new THREE.MeshStandardMaterial({ color: 0xd8b48a, roughness: 0.95 }), 0, -1.4, 0, 0, g);
      const H = 190, w = 46;
      // two hulls swelling out from a mast, white fabric between them
      const belly = (t) => w * Math.sin(Math.min(1, t * 0.86 + 0.14) * Math.PI) ** 0.75 * (1 - 0.25 * t) + 3;
      const pos = [], uv = [], idx = [], rows = 24, cols = 10;
      for (let r = 0; r <= rows; r++) for (let c2 = 0; c2 <= cols; c2++) {
        const t = r / rows, f = c2 / cols * 2 - 1, b = belly(t);
        pos.push(f * 26 * (1 - 0.55 * t), 4 + t * H, 6 + b * (1 - f * f * 0.85));
        uv.push(c2 / cols * 1.2, (t * H) / 64);
        if (r < rows && c2 < cols) { const a = r * (cols + 1) + c2; idx.push(a, a + 1, a + cols + 1, a + 1, a + cols + 2, a + cols + 1); }
      }
      const sg = new THREE.BufferGeometry();
      sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      sg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      sg.setIndex(idx); sg.computeVertexNormals();
      mesh(sg, new THREE.MeshStandardMaterial({ color: 0xf2f0ea, emissive: 0xffa860, emissiveIntensity: 0.28, roughness: 0.7, side: THREE.DoubleSide }), 0, 0, 0, 0, g, false);
      mesh(sliceTower(H * 0.97, 12, (t) => rect(48 * (1 - 0.55 * t), 16 * (1 - 0.4 * t))), facades[2], 0, 2, -1, 0, g, false);
      const mast = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0.3 });
      mesh(new THREE.CylinderGeometry(0.7, 2, H + 44, 10), mast, 0, (H + 44) / 2, -11, 0, g, false);
      for (const sd of [-1, 1]) {
        const ribs = new THREE.CatmullRomCurve3(Array.from({ length: 12 }, (_, i) => { const t = i / 11; return new THREE.Vector3(sd * 26 * (1 - 0.55 * t), 4 + t * H, 6 + belly(t) * 0.15); }));
        mesh(new THREE.TubeGeometry(ribs, 30, 0.7, 6), glowMat(GOLD, 2.2), 0, 0, 0, 0, g, false);
      }
      mesh(new THREE.CylinderGeometry(9, 6, 1.4, 24), mast, 0, H * 0.86, 30, 0, g, false); // the helipad
      mesh(new THREE.TorusGeometry(9, 0.25, 6, 32).rotateX(Math.PI / 2), glowMat(0x6affb0, 2.4), 0, H * 0.86 + 0.9, 30, 0, g, false);
      g.position.set(SAIL.x, SEA_Y, SAIL.z);
      g.rotation.y = Math.atan2(-250 - SAIL.x, -430 - SAIL.z) + 1.25; // side on to the corniche, its sail swelling to seaward
      scene.add(g);
    }
    {
      const g = new THREE.Group();
      const skin = new THREE.MeshStandardMaterial({ color: 0xc8ccd4, roughness: 0.22, metalness: 0.85, emissiveMap: strokesTexture(rand), emissive: 0xffffff, emissiveIntensity: 1.5 });
      skin.emissiveMap.repeat.set(3, 1);
      mesh(new THREE.TorusGeometry(26, 9.5, 20, 64).scale(1.18, 0.92, 1.15), skin, 0, 34, 0, 0, g);
      mesh(new THREE.SphereGeometry(40, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.2, 0.9), new THREE.MeshStandardMaterial({ color: 0x4a6a3a, roughness: 1 }), 0, 0, 0, 0, g);
      g.position.set(-190, STREET_Y, -320);
      g.rotation.y = -0.9;
      scene.add(g);
    }

    // --- the golden frame over the road, the skyline inside it ----------------------------------
    {
      const tex = frameTexture(), g = new THREE.Group();
      const H = 118, legX = hw + 20, lw = 13, dp = 9;
      const gold = (w, h) => { const t = tex.clone(); t.repeat.set(w / 8, h / 8); t.needsUpdate = true; return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffa030, emissiveIntensity: 0.5, roughness: 0.3, metalness: 0.75 }); };
      const legMat = gold(lw, H), topMat = gold(legX * 2 + lw, 13), line = glowMat(0xffc860, 2.8);
      for (const sd of [-1, 1]) {
        mesh(new THREE.BoxGeometry(lw, H + 4, dp), legMat, sd * legX, H / 2 - 2, 0, 0, g);
        for (const z of [-1, 1]) mesh(new THREE.BoxGeometry(0.4, H - 13, 0.4), line, sd * (legX - lw / 2 - 0.1), (H - 13) / 2, z * dp / 2, 0, g, false);
      }
      mesh(new THREE.BoxGeometry(legX * 2 + lw, 13, dp), topMat, 0, H - 6.5, 0, 0, g);
      for (const z of [-1, 1]) mesh(new THREE.BoxGeometry(legX * 2 - lw, 0.4, 0.4), line, 0, H - 13.1, z * dp / 2, 0, g, false);
      g.position.set(frameP.x, frameP.y, frameP.z);
      g.rotation.y = frameP.heading;
      scene.add(g);
    }

    // --- the metro along the boulevard: a viaduct, a gold shell of a station, a train --------------
    let metro = null;
    {
      const line = [];
      for (let k = 14; k > 0; k--) line.push([metroX - 420 + 420 * Math.cos((k / 14) * 1.35), DESERT - 45 + 420 * Math.sin((k / 14) * 1.35) * 0.35]);
      for (let z = DESERT - 45; z > -330; z -= 30) line.push([metroX, z]);
      for (let k = 0; k <= 14; k++) line.push([metroX - 300 + 300 * Math.cos((k / 14) * 1.4), -330 - 300 * Math.sin((k / 14) * 1.4) * 0.55]);
      const Y = 10.5, pos = [], idx = [], rail = [], piers = [];
      line.forEach(([x, z], i) => {
        const [ax, az] = line[Math.max(0, i - 1)], [bx, bz] = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / l, nz = (bx - ax) / l;
        for (const [w, y] of [[-3.6, Y + 0.9], [-3.6, Y - 1], [3.6, Y - 1], [3.6, Y + 0.9], [3.2, Y], [-3.2, Y]]) pos.push(x + nx * w, y, z + nz * w);
        rail.push([x, z]);
        if (i % 2 === 0) piers.push({ x, y: STREET_Y, z });
        if (i) for (let k = 0; k < 6; k++) { const a = (i - 1) * 6 + k, b = (i - 1) * 6 + ((k + 1) % 6); idx.push(a, a + 6, b, b, a + 6, b + 6); }
      });
      const vg = new THREE.BufferGeometry();
      vg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      vg.setIndex(idx); vg.computeVertexNormals();
      const conc = new THREE.MeshStandardMaterial({ color: 0xc4b8a8, roughness: 0.8, side: THREE.DoubleSide });
      mesh(vg, conc);
      scene.add(instanced(new THREE.CylinderGeometry(1.9, 1.2, Y - 1, 12).translate(0, (Y - 1) / 2, 0), conc, piers));
      const shell = new THREE.MeshStandardMaterial({ color: 0xc8963a, roughness: 0.3, metalness: 0.75, side: THREE.DoubleSide, emissive: 0x6a3a08, emissiveIntensity: 0.5 });
      mesh(new THREE.SphereGeometry(1, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(9, 10, 34), shell, metroX, Y - 1, 40);
      mesh(new THREE.BoxGeometry(17, Y - 2, 40), facades[1], metroX, (Y - 2) / 2, 40);
      const tr = new Train({ points: rail, cars: 3, speed: 34, accel: 4, dwell: 2, carLen: 15, locoLen: 15, offset: 8 });
      const carGeo = new THREE.BoxGeometry(3, 3.1, 14.6), body = new THREE.MeshStandardMaterial({ color: 0xe4eaf0, roughness: 0.3, metalness: 0.5 }), win = glowMat(0xbfe6ff, 1.8);
      metro = { train: tr, y: Y + 1.7, cars: tr.units.map(() => { const m = mesh(carGeo, body, 0, 0, 0, 0, scene, false); mesh(new THREE.BoxGeometry(3.06, 0.9, 13), win, 0, 0.45, 0, 0, m, false); return m; }) };
    }

    // --- the old town: sand houses and wind towers, the bazaar's roofline and lanterns --------------
    {
      const kinds = [[10, 6, 9, false], [12, 7.5, 10, true], [8, 5, 8, false], [13, 6.5, 9, true]].map(([w, h, d, t]) => ({ w, d, geo: oldHouse(w, h, d, t), list: [] }));
      const homes = [], windows = [];
      const put = (x, z, ry, lead) => {
        const k = kinds[Math.floor(rand() * 4)], r = Math.hypot(k.w, k.d) / 2;
        if (z > DESERT - 4 || index.nearest(x, z, 3).dist < hw + 4 + (lead ? k.d / 2 : r) || homes.some((q) => Math.hypot(q[0] - x, q[1] - z) < 12.5)) return;
        if (bazaar) { const n = index.nearest(x, z, 2); if (n.dist < hw + 8 + r && within(bazaar.a, bazaar.b, track.project(x, z).s, 3)) return; }
        homes.push([x, z]);
        k.list.push({ x, y: STREET_Y, z, ry, sy: 0.85 + rand() * 0.45 });
        for (const f of [-0.28, 0.05, 0.3]) if (rand() < 0.7) for (const sd of [-1, 1]) {
          const lx = f * k.w, lz = sd * (k.d / 2 + 0.06);
          windows.push({ x: x + Math.cos(ry) * lx + Math.sin(ry) * lz, y: 2.6, z: z - Math.sin(ry) * lx + Math.cos(ry) * lz, ry });
        }
      };
      for (const side of [-1, 1]) for (let s = 1990; s < 2460; s += 13) { const p = track.pointAt(s, side * (hw + 9.5)); if (oldTown(p.x, p.z) && !gap(s, side)) put(p.x, p.z, p.heading + Math.PI / 2, true); }
      for (let x = 440; x < 980; x += 17) for (let z = -62; z < DESERT; z += 16) if (rand() < 0.8) put(x + rand() * 5, z + rand() * 5, Math.floor(rand() * 4) * Math.PI / 2 + (rand() - 0.5) * 0.3, false);
      const adobe = addWorldDetail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), { fine: [0.8, 0.3], macro: [0.05, 0.25], rough: 0, triplanar: true });
      for (const k of kinds) if (k.list.length) scene.add(instanced(k.geo, adobe, k.list, { receive: true }));
      scene.add(instanced(new THREE.BoxGeometry(0.9, 1.5, 0.1), glowMat(0xffb050, 1.7), windows, { cast: false }));

      if (bazaar) {
        const st = TUNNEL_STYLES.bazaar, W = hw + st.width + 3, sand = new THREE.MeshStandardMaterial({ color: 0xcaa272, roughness: 0.95 });
        const merlons = [], lanterns = [], cords = [], P = {};
        for (let s = bazaar.a + 1; s < bazaar.b; s += 2.6) for (const sd of [-1, 1]) { track.pointAt(s, sd * (W - 0.4), P); merlons.push({ x: P.x, y: st.top + 0.5, z: P.z, ry: P.heading }); }
        scene.add(instanced(new THREE.BoxGeometry(0.8, 1.3, 1.3), sand, merlons));
        for (let s = bazaar.a + 12; s < bazaar.b - 8; s += 24) mesh(new THREE.SphereGeometry(5.5, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), sand, track.pointAt(s, 0).x, st.top - 0.3, track.pointAt(s, 0).z);
        // coloured lanterns hanging from the vault
        const hues = [0xffb040, 0xff5a3a, 0x3ad8c0, 0xffd870, 0xc060ff];
        for (let s = bazaar.a + 3; s < bazaar.b - 2; s += 4.5) for (const lat of [-7.5, -3.8, 0, 3.8, 7.5]) {
          if (rand() < 0.22) continue;
          track.pointAt(s + rand() * 2, lat, P);
          const y = P.y + st.height - 1.6 - Math.abs(lat) * 0.16 - rand() * 0.9;
          lanterns.push({ x: P.x, y, z: P.z, sy: 1.5, color: hues[Math.floor(rand() * 5)] });
          cords.push({ x: P.x, y: y + 1.3, z: P.z });
        }
        scene.add(instanced(new THREE.OctahedronGeometry(0.42, 1), glowMat(0xffffff, 2.2), lanterns, { cast: false }));
        scene.add(instanced(new THREE.BoxGeometry(0.04, 2, 0.04), new THREE.MeshBasicMaterial({ color: 0x2a1c10 }), cords, { cast: false }));
        // a pointed gateway at each mouth with its name over it
        for (const [s, dir] of [[bazaar.a, -1], [bazaar.b, 1]]) {
          const p = track.pointAt(s + dir * 0.8, 0), g = new THREE.Group();
          for (const sd of [-1, 1]) {
            mesh(new THREE.BoxGeometry(4.5, st.top + 5, 3), sand, sd * (W + 1.5), (st.top + 5) / 2 - 0.5, 0, 0, g);
            mesh(new THREE.SphereGeometry(2.3, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.4, 1), new THREE.MeshStandardMaterial({ color: 0xc8963a, roughness: 0.3, metalness: 0.8 }), sd * (W + 1.5), st.top + 4.5, 0, 0, g);
          }
          const sign = mesh(new THREE.PlaneGeometry(15, 2.4), new THREE.MeshBasicMaterial({ map: textTexture('GOLD BAZAAR', { bg: '#3a1c10', fg: '#ffd070', accent: '#ffb84a' }) }), 0, st.height + 2, dir * 0.3, dir > 0 ? 0 : Math.PI, g, false);
          sign.renderOrder = 1;
          g.position.set(p.x, p.y, p.z);
          g.rotation.y = p.heading;
          scene.add(g);
        }
      }
    }

    // --- yachts in the basin and along the sea wall -------------------------------------------
    const boats = [];
    for (let x = BASIN.x0 + 16; x < BASIN.x1 - 10; x += 17) for (const [z, ry] of [[BASIN.z0 + 21, 0], [BASIN.z1 - 21, Math.PI]]) if (rand() < 0.85) boats.push({ x, y: POOL_Y, z, ry, s: 0.75 + rand() * 0.45 });
    for (let x = -230; x < 760; x += 46) if (rand() < 0.75 && Math.abs(x + 47) > 40 && (x < BAY.x0 - 60 || x > BAY.x1 + 30)) boats.push({ x, y: SEA_Y, z: COAST - 12 - rand() * 4, ry: Math.PI / 2 * (rand() < 0.5 ? 1 : -1), s: 1.2 + rand() * 0.6 });
    for (let k = 0; k < 12; k++) boats.push({ x: k % 2 ? 580 + rand() * 600 : -780 - rand() * 500, y: SEA_Y, z: COAST - 90 - rand() * 420, ry: rand() * 6.28, s: 1 + rand() * 0.8 });
    for (let i = boats.length - 1; i >= 0; i--) if (Math.hypot(boats[i].x - SAIL.x, boats[i].z - SAIL.z) < 95) boats.splice(i, 1);
    const [hullGeo, glassGeo] = yachtGeo();
    scene.add(instanced(hullGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.1, side: THREE.DoubleSide }), boats, { receive: true }));
    scene.add(instanced(glassGeo, glowMat(0xffd09a, 1.5, { side: THREE.DoubleSide }), boats, { cast: false }));

    // --- palms, street lamps and their pools of light -----------------------------------------
    const palms = [], poles = [], heads = [], pools2 = [], P = {};
    for (let s = 8, k = 0; s < track.length; s += 15, k++) for (const side of [-1, 1]) {
      if (busy(s) || gap(s, side)) continue;
      track.pointAt(s, side * (hw + 5.2), P);
      const desert = P.z > DESERT + 15, lamp = k % 3 === 0;
      if (wet(P.x, P.z, 1.5) || index.nearest(P.x, P.z, 2).dist < hw + 4.6 || Math.hypot(P.x - frameP.x, P.z - frameP.z) < 34) continue;
      if (lamp && (k / 3) % 2 === (side < 0 ? 0 : 1)) {
        track.pointAt(s, side * (hw + 2.6), P);
        poles.push({ x: P.x, y: P.y - 0.3, z: P.z });
        track.pointAt(s, side * (hw + 0.2), P);
        heads.push({ x: P.x, y: P.y + 9.4, z: P.z, ry: P.heading });
        track.pointAt(s, side * (hw - 3), P);
        pools2.push({ x: P.x, y: P.y + 0.05, z: P.z, ry: P.heading });
      } else if (!lamp && !(oldTown(P.x, P.z) && P.z < DESERT) && (!desert || rand() < 0.12)) palms.push({ x: P.x, y: (desert ? sandH(P.x, P.z) : -0.15) - 0.15, z: P.z, ry: rand() * 6.28, s: 0.85 + rand() * 0.35 });
    }
    palms.push(...scatter(Math.round(150 * density), rand, [-900, 900, COAST + 8, DESERT], (x, z) => {
      if (wet(x, z, 3) || index.nearest(x, z, 2).dist < hw + 12 || placed.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + 2) || Math.hypot(x - TOWER.x, z - TOWER.z) < 50) return null;
      return { x, y: -0.35, z, ry: rand() * 6.28, s: 0.7 + rand() * 0.5 };
    }));
    scene.add(instanced(palmGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }), palms));
    scene.add(instanced(new THREE.CylinderGeometry(0.12, 0.2, 9.8, 8).translate(0, 4.9, 0), new THREE.MeshStandardMaterial({ color: 0xb08a4a, roughness: 0.4, metalness: 0.7 }), poles));
    scene.add(instanced(new THREE.BoxGeometry(5, 0.22, 0.5), glowMat(0xffd09a, 3), heads, { cast: false }));
    const light = instanced(new THREE.PlaneGeometry(16, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: radialTexture('rgba(255,200,130,0.24)', 'rgba(255,170,90,0)'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), pools2, { cast: false });
    light.renderOrder = 1;
    scene.add(light);

    // --- hot-air balloons over the dunes --------------------------------------------------------
    const balloons = [];
    const envelope = new THREE.LatheGeometry([[0.6, -13], [2.2, -11], [6.5, -5], [8.6, 1], [7.4, 6.2], [4, 9], [0, 10]].map(([x, y]) => new THREE.Vector2(x, y)), 20);
    const HUES = [[0xe8432a, 0xffc24a], [0x2a8ab8, 0xf6ead2], [0xffa02a, 0x8a2a5a], [0xf6ead2, 0xc8322a], [0x1f9a86, 0xffd46a], [0x7a3ab0, 0xffb04a]];
    [[-1000, 420, 95], [-1120, 640, 130], [-560, 760, 70], [-160, 860, 120], [280, 760, 85], [640, 640, 110]].forEach(([x, z, y], k) => {
      const g = new THREE.Group(), geo = envelope.toNonIndexed(), p = geo.attributes.position, col = new Float32Array(p.count * 3), [a, b] = HUES[k].map((h) => new THREE.Color(h));
      for (let i = 0; i < p.count; i += 3) {
        const an = Math.atan2(p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2), p.getX(i) + p.getX(i + 1) + p.getX(i + 2)), c = Math.floor(((an / Math.PI + 1) / 2) * 10) % 2 ? a : b;
        for (let j = 0; j < 3; j++) col.set([c.r, c.g, c.b], (i + j) * 3);
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide, emissive: 0xff9a40, emissiveIntensity: 0.25 });
      mesh(geo, mat, 0, 0, 0, 0, g, false);
      mesh(new THREE.BoxGeometry(1.8, 1.4, 1.8), new THREE.MeshStandardMaterial({ color: 0x6a4424, roughness: 0.9 }), 0, -16.5, 0, 0, g, false);
      g.position.set(x, y, z);
      scene.add(g);
      balloons.push({ g, mat, x, y, z, ph: k * 1.9 });
    });

    // --- everything that moves: traffic, the helicopter, boats, the caravan, whirlwinds, fireworks ---
    const life = mirageLife({
      scene, track, index, rand, density, coast: COAST, desert: DESERT, seaY: SEA_Y, streetY: STREET_Y, sandH, loop, frameS, tower: TOWER,
      camelGeo: camelGeo(), yacht: [hullGeo, glassGeo], show: show ? { boost: show.material.uniforms.uBoost, s: jump.sLip } : null,
      free: (x, z) => !oldTown(x, z) && !wet(x, z, 5) && index.nearest(x, z, 1).dist > hw + 9 && !placed.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + 1)
        && !reserved.some(([a, b, r]) => Math.hypot(a - x, b - z) < r - 15) && !(Math.abs(x - metroX) < 4),
    });

    // reflections: lit towers all round, warm sand below
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2, h = 40 + rand() * 110;
      const b = mesh(new THREE.BoxGeometry(14 + rand() * 12, h, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(i % 3 ? 0x5a4634 : 0xffb860).multiplyScalar(i % 3 ? 1 : 0.9) }), Math.cos(a) * 230, h / 2 - 20, Math.sin(a) * 230, 0, envScene, false);
      b.lookAt(0, b.position.y, 0);
    }
    mesh(new THREE.CircleGeometry(300, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x4a3426 }), 0, -12, 0, 0, envScene, false);

    const m4 = new THREE.Matrix4();
    return {
      landmark: { s: [frameS], range: 45 }, // through the golden frame
      obstacles: life.obstacles,
      zones: life.storm.zones,
      onLap: ({ final, reset, world }) => life.storm.onLap(final, reset, world),
      update(dt, time, camera, focus) {
        life.update(dt, time, focus);
        seaMat.uniforms.uTime.value = time;
        poolMat.uniforms.uTime.value = time;
        ledMat.uniforms.uTime.value = time;
        if (show) { show.material.uniforms.uTime.value = time; show.material.uniforms.uPx.value = innerHeight * 0.9; }
        const blink = Math.sin(time * 3) > 0.6 ? 5 : 0.4;
        beaconMat.color.setRGB(blink, 0.12 * blink, 0.12 * blink);
        const turn = time * 0.06;
        for (const r of wheel) r.rotation.x = turn;
        for (const c of cabins) {
          for (let k = 0; k < c.n; k++) {
            const a = turn + (k / c.n) * Math.PI * 2;
            c.mesh.setMatrixAt(k, m4.makeTranslation(c.x, c.cy + Math.cos(a) * c.R, Math.sin(a) * c.R)); // always upright
          }
          c.mesh.instanceMatrix.needsUpdate = true;
        }
        metro.train.setTime(time);
        metro.train.layout().forEach((u, i) => { metro.cars[i].position.set(u.x, metro.y, u.z); metro.cars[i].rotation.y = u.heading; });
        const gone = life.storm.mood.k; // (nobody goes ballooning in a sandstorm)
        for (const b of balloons) {
          b.g.position.set(b.x + Math.sin(time * 0.05 + b.ph) * 14, b.y + Math.sin(time * 0.16 + b.ph) * 6 + gone * 260, b.z - gone * 200);
          b.g.visible = gone < 1;
          b.mat.emissiveIntensity = 0.22 + (Math.sin(time * 0.7 + b.ph * 3) > 0.7 ? 0.55 : 0); // the burner
        }
      },
    };
  },
};
