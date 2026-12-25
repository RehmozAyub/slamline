// SCORCHED CANYON: desert highway through red mesas, cacti, power lines and blowing dust. The
// bridge over the river gorge is out (jump it), a bend runs through a slot canyon where the road
// curls up the rock (wall-ride), and an ore train shuttles over a level crossing to the mine.
// Sandstone arches span the road, dust devils wander the flats and vultures circle the gorge. On the
// final lap the old mine under the long straight caves in, takes the road with it and a dust storm rolls over.
import * as THREE from 'three';
import { LAYOUTS } from './layouts.js';
import { fbm, noise2, makeHeightFn, buildTerrain, terrainLocal, mountainRing } from '../terrain.js';
import { rng, colored, merge, instanced, scatter } from '../scenery.js';
import { waterMaterial } from '../water.js';
import { addWorldDetail } from '../detail.js';
import { radialTexture } from '../textures.js';
import { Train } from '../train.js';
import { RoadHazards } from '../hazards.js';
import { Mood, Puffs, ease } from './moodShift.js';
import { every } from '../mapSounds.js';

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const BANDS = [0xb4532e, 0xc86a3a, 0x9a4428, 0xd88a52, 0xa84a2c, 0xe0a070].map((h) => new THREE.Color(h));

function natural(x, z) {
  const dunes = Math.sin(x * 0.011 + Math.sin(z * 0.004) * 2) * 3 + fbm(x * 0.004, z * 0.004, 4) * 28;
  const r = Math.hypot(x, z);
  const edge = Math.pow(Math.max(0, (r - 900) / 600), 1.4) * 160;
  return dunes - 8 + edge;
}

// Sandstone: its layers are worked out for every pixel from the height in the world (colours kept at
// the corners of big triangles smear into soft blobs), bent and uneven, each with finer lines in it
// and standing out or worn back a little, so the light catches the ledges. thick: a layer, in metres.
function sandstone(thick, side = THREE.FrontSide) {
  const mat = addWorldDetail(new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true, side }), { fine: [0.32, 0.5], macro: [0.012, 0.25], triplanar: true });
  const detail = mat.onBeforeCompile;
  mat.customProgramCacheKey = () => `sandstone-${thick}`;
  mat.onBeforeCompile = (sh) => {
    detail(sh);
    sh.uniforms.uBands = { value: BANDS };
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `uniform vec3 uBands[${BANDS.length}];
        float rockHash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
        vec3 rockLayer(float i) { return uBands[int(floor(rockHash(i) * ${(BANDS.length - 0.01).toFixed(2)}))] * (0.86 + 0.26 * rockHash(i + 31.0)); }
        float rockRelief;
        void main() {`)
      .replace('#include <map_fragment>', `{
          vec2 along = vec2(vDetailPos.x + vDetailPos.z, vDetailPos.x - vDetailPos.z);
          float bend = texture2D(uGrain, along * 0.0016).r * 2.2 + texture2D(uGrain, along * 0.011 + 0.3).r * 0.5;
          float h = vDetailPos.y / ${thick.toFixed(2)} + bend + 200.0;
          h += 0.32 * sin(h * 2.1); // thick layers and thin ones
          float w = clamp(fwidth(h), 0.0001, 1.0), i = floor(h), f = h - i;
          float edge = smoothstep(1.0 - min(1.0, w * 1.5 + 0.02), 1.0, f);
          vec3 layer = mix(rockLayer(i), rockLayer(i + 1.0), edge);
          float near = 1.0 - smoothstep(0.1, 0.35, w); // far off, only the colours
          float line = texture2D(uGrain, vec2((along.x + along.y * 0.6) * 0.006, h * 0.45)).r - 0.5; // fine lines along the layer
          float seam = (1.0 - smoothstep(0.0, 0.09 + w, min(f, 1.0 - f))) * near;
          diffuseColor.rgb = layer * (1.0 + line * 0.5) * (1.0 - seam * 0.3);
          float flatTop = smoothstep(0.72, 0.92, abs(normalize(vDetailNrm).y));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.56, 0.29, 0.12), flatTop * 0.8);
          // (no hard steps in here: its slope is taken between neighbouring pixels)
          rockRelief = (mix(rockHash(i + 3.0), rockHash(i + 4.0), smoothstep(0.8, 1.0, f)) * 0.5 + line * 0.8 - seam * 0.3) * near * (1.0 - flatTop);
        }
        #include <map_fragment>`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          float bump = rockRelief * 0.35 + dgrain(uFine.x) * 0.25;
          vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px);
          float det = dot(px, r1);
          vec3 g = sign(det) * (dFdx(bump) * r1 + dFdy(bump) * r2);
          vec3 bent = abs(det) * normal - g;
          if (dot(bent, bent) > 1e-12) normal = normalize(mix(normal, normalize(bent), 0.7));
        }`);
  };
  return mat;
}

// Banded sandstone butte: jittered cylinder with flat top, the layers come from sandstone().
function mesaGeometry(seed) {
  const g = new THREE.CylinderGeometry(1, 1.22, 1, 11, 8);
  g.translate(0, 0.5, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const a = Math.atan2(z, x);
    const k = 1 + (noise2(Math.cos(a) * 2 + seed, y * 3 + Math.sin(a) * 2) - 0.5) * 0.35;
    if (Math.hypot(x, z) > 0.05) { p.setX(i, x * k); p.setZ(i, z * k); }
  }
  g.computeVertexNormals();
  return g.toNonIndexed();
}

function cactusGeometry() {
  const green = 0x3d6b3a, tip = 0x5f8f4a;
  const parts = [colored(new THREE.CylinderGeometry(0.32, 0.38, 6, 8).translate(0, 3, 0), green, tip)];
  for (const [sx, h, y] of [[1, 2.2, 2.6], [-1, 1.6, 3.4]]) {
    parts.push(colored(new THREE.CylinderGeometry(0.22, 0.22, 1.1, 7).rotateZ(Math.PI / 2).translate(sx * 0.8, y, 0), green));
    parts.push(colored(new THREE.CylinderGeometry(0.22, 0.24, h, 7).translate(sx * 1.3, y + h / 2, 0), green, tip));
  }
  return merge(parts);
}

// A ridge of rock along the road: rows along the road; across each row a cliff face rising from
// the road, a flat top, and a slope back down to the desert behind - pushed about into rough
// rock. side: which side of the road.
function canyonWall(track, s0, s1, side, { off, height, seed }) {
  const pos = [], idx = [];
  const H = 7, K = H + 3;
  let rows = 0;
  for (let s = s0; s <= s1; s += 3, rows++) {
    const p = track.pointAt(s, 0);
    const fade = smooth(s0, s0 + 45, s) * smooth(s1, s1 - 45, s);
    const top = height * (0.6 + 0.4 * noise2(s * 0.02 + seed, seed)) * fade + 2;
    for (let k = 0; k <= K; k++) {
      // the face (k <= H), then the far edge of the top and the foot of the back slope
      let lat, h;
      if (k <= H) {
        const f = k / H;
        h = -2 + top * f;
        lat = off + (noise2(s * 0.08 + seed, k * 0.7) - 0.5) * 3 + f * f * 4; // leans out a little near the top
      } else if (k === H + 1) { h = top + 1 + noise2(s * 0.05, seed) * 3; lat = off + 16; }
      else if (k === H + 2) { h = top * 0.6; lat = off + 26 + top * 0.3; }
      else { h = -6; lat = off + 30 + top * 0.8; }
      pos.push(p.x + p.rx * side * lat, p.y + h, p.z + p.rz * side * lat);
    }
  }
  for (let r = 0; r < rows - 1; r++) for (let k = 0; k < K; k++) {
    const a = r * (K + 1) + k, b = a + 1, cc = a + K + 1, d = cc + 1;
    idx.push(a, cc, b, b, cc, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Half ring of banded sandstone over the road
function archGeometry(r, tube, seed) {
  const g = new THREE.TorusGeometry(r, tube, 10, 28, Math.PI);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + (noise2(x * 0.15 + seed, y * 0.15) - 0.5) * 0.25;
    p.setXYZ(i, x * k, y * k, z * (1 + (noise2(y * 0.2, seed) - 0.5) * 0.6));
  }
  g.computeVertexNormals();
  return g.toNonIndexed();
}

// The hole the mine leaves in the road (jump j): u across the road (+ right), a along it from the gap's middle. As
// long as the gap where the road crosses it, rounded off either side; the tower stands (and falls in) on its left
function pitOf(track, j) {
  const m = track.pointAt(track.wrapS(j.sLip + j.gap / 2), 0), hw = track.halfWidth, half = j.gap / 2;
  const c = { x: m.x, y: m.y, z: m.z, heading: m.heading, half, floor: m.y - 25, left: -52, right: 38 };
  c.local = (x, z) => ({ u: (x - c.x) * m.rx + (z - c.z) * m.rz, a: (x - c.x) * m.tx + (z - c.z) * m.tz });
  c.world = (u, a) => [c.x + m.rx * u + m.tx * a, c.z + m.rz * u + m.tz * a];
  c.width = (u, a) => {
    const over = Math.max(0, Math.abs(u) - hw - 3), reach = (u < 0 ? -c.left : c.right) - hw - 3;
    if (over >= reach) return 0;
    return half * Math.sqrt(1 - (over / reach) ** 2) + (noise2(u * 0.16, a > 0 ? 4.4 : 8.8) - 0.5) * 6 * Math.min(1, over / 5);
  };
  c.carve = (x, z, h) => {
    const { u, a } = c.local(x, z), w = c.width(u, a);
    if (w <= 0) return h;
    const floor = c.floor + noise2(x * 0.12, z * 0.12) * 4 + Math.max(0, Math.abs(u) - 26) * 0.35;
    return Math.min(h, floor + (h - floor) * smooth(w - 3, w, Math.abs(a)));
  };
  c.inside = (x, z, m2 = 0) => { const { u, a } = c.local(x, z); return u > c.left - m2 && u < c.right + m2 && Math.abs(a) < half + m2; };
  return c;
}

// the mine's winding tower: splayed legs, braces, a deck and a shed round its foot (its wheel turns: see build())
function towerGeometry() {
  const parts = [], wood = 0x6a4a30, rust = 0x7a4a34;
  const beam = (a, b, w, col) => {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), l = d.length();
    const g = new THREE.BoxGeometry(w, l, w).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(l)));
    parts.push(colored(g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2), col));
  };
  const at = (y, sx, sz) => { const r = 5.4 - y * 0.15; return [sx * r, y, sz * r]; };
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    beam(at(-3, sx, sz), at(24, sx, sz), 0.6, wood);
    const [nx, nz] = sx === sz ? [-sx, sz] : [sx, -sz]; // the next leg round
    for (const y of [2, 9, 16]) { beam(at(y, sx, sz), at(y + 7, nx, nz), 0.3, wood); beam(at(y + 7, sx, sz), at(y + 7, nx, nz), 0.4, wood); }
  }
  beam([0, 23, 2], [14, 0, 2], 0.5, wood); beam([0, 23, -2], [14, 0, -2], 0.5, wood); // the back stays
  parts.push(colored(new THREE.BoxGeometry(5, 0.4, 5).translate(0, 24.2, 0), wood), colored(new THREE.ConeGeometry(4.6, 2.6, 4).rotateY(Math.PI / 4).translate(0, 31.4, 0), rust));
  for (const x of [-2, 2]) for (const z of [-2, 2]) parts.push(colored(new THREE.BoxGeometry(0.3, 6, 0.3).translate(x, 27.2, z), wood));
  parts.push(colored(new THREE.BoxGeometry(8, 4.4, 7).translate(0, 1.4, 0), 0x8a5a3c), colored(new THREE.BoxGeometry(9, 0.4, 8).rotateZ(0.1).translate(0, 4, 0), rust));
  return merge(parts);
}

function locoGeometry(len) {
  const parts = [
    colored(new THREE.BoxGeometry(3.0, 1.2, len).translate(0, 1.0, 0), 0x2a2a2e), // frame
    colored(new THREE.BoxGeometry(2.8, 2.6, len * 0.62).translate(0, 2.9, -len * 0.14), 0xf2b21a), // hood
    colored(new THREE.BoxGeometry(3.0, 3.4, len * 0.24).translate(0, 3.3, len * 0.33), 0xd8381e), // cab
    colored(new THREE.BoxGeometry(3.1, 0.35, len * 0.25).translate(0, 5.1, len * 0.33), 0x1a1a1e), // cab roof
    colored(new THREE.BoxGeometry(2.9, 0.5, len * 0.62).translate(0, 4.35, -len * 0.14), 0x3a3a40), // vents
  ];
  for (const z of [-len * 0.32, len * 0.32]) parts.push(colored(new THREE.BoxGeometry(2.6, 1.0, 3.2).translate(0, 0.5, z), 0x1a1a1e)); // bogies
  return merge(parts);
}

function hopperGeometry(len) {
  const parts = [
    colored(new THREE.BoxGeometry(2.9, 0.8, len).translate(0, 1.0, 0), 0x2a2a2e),
    colored(new THREE.CylinderGeometry(1.85, 1.2, 2.6, 4, 1).rotateY(Math.PI / 4).scale(1.1, 1, len / 3.6).translate(0, 2.7, 0), 0x8a3a22, 0xa04a2a),
    colored(new THREE.BoxGeometry(2.7, 0.6, len - 1.6).translate(0, 4.0, 0), 0x6a4a3a), // ore heaped on top
  ];
  for (const z of [-len * 0.35, len * 0.35]) parts.push(colored(new THREE.BoxGeometry(2.6, 1.0, 2.6).translate(0, 0.5, z), 0x1a1a1e));
  return merge(parts);
}

export default {
  id: 'canyon',
  name: 'SCORCHED CANYON',
  tagline: 'Desert highway through the red mesas',
  weatherLabel: 'DUST STORM',
  layout: LAYOUTS.canyon,
  exposure: 0.98,
  envIntensity: 1.0,
  bloom: { strength: 0.2, radius: 0.45, threshold: 1.15 },
  fog: { color: 0xd4a878, density: 0.00085 },
  sky: {
    top: 0x3a74c0, horizon: 0xecc294, bottom: 0xc8a070,
    sunDir: new THREE.Vector3(-0.35, 0.72, 0.42), sunColor: 0xfff0d0, sunSize: 0.0014, sunIntensity: 8, glow: 0.45,
    clouds: 0.18, cloudColor: 0xfff4e4, horizonSharp: 0.55,
  },
  sun: { color: 0xfff0d6, intensity: 3.8 },
  hemi: { sky: 0xa8c8f0, ground: 0xb07848, intensity: 1.0 },
  smoke: [0.86, 0.7, 0.5],
  weather: { type: 'dust', count: 1400, wind: [9, 3], color: 0xd8b080, spray: [0.85, 0.68, 0.46] },
  trackStyle: {
    road: { base: '#56504a', line: '#f2c21a', edge: '#e8e2d4', lanes: 2, roughness: 0.92, dust: true, cracks: 2.4, patches: 3, wear: 0.6, aggregate: 1.25, oil: 1, seed: 66 }, // baked and cracked
    kerb: null,
    barrier: { type: 'guardrail', color: 0x9a8f84, postColor: 0x6a5a48 },
    embankment: 0xc89060,
    shoulder: 0xb88a5a,
    shortcut: { color: 0xb08a5c },
    accent: '#ff8a00',
  },

  build({ scene, track, index, density, envScene, shortcut, sunDir, jumps = [], banks = [], crossings = [] }) {
    const rand = rng(313);
    const hw = track.halfWidth;
    const baseHeight = makeHeightFn(index, natural, { hw, near: -1.2, blendStart: 12, blendEnd: 90 });

    // the river gorge under the broken bridge: across the road at the jump, running out of the
    // crater to the north and ending in a box canyon in the infield
    const jump = jumps[0] || null;
    let gorge = null;
    if (jump) {
      const mid = track.pointAt(track.wrapS(jump.sLip + jump.gap / 2), 0);
      const roadY = track.pointAt(jump.sLip, 0).y;
      gorge = { x: mid.x, z: mid.z, dx: mid.rx, dz: mid.rz, tx: mid.tx, tz: mid.tz, floor: roadY - 34, water: roadY - 31, half: 24, top: 44, south: 300, north: 1800 };
    }
    // the ore line: in from the desert, over the crossing and into the mine in the infield
    const cross = crossings[0] || null;
    let line = null;
    if (cross) {
      const X = track.pointAt(cross.s, 0);
      line = { x: X.x, z: X.z, dx: X.rx, dz: X.rz, y: X.y, back: 900, ahead: 270 };
      line.points = [[X.x - X.rx * line.back, X.z - X.rz * line.back], [X.x, X.z], [X.x + X.rx * line.ahead, X.z + X.rz * line.ahead]];
    }
    const lineAt = (x, z) => { const t = (x - line.x) * line.dx + (z - line.z) * line.dz; return { t, d: Math.abs((x - line.x) * -line.dz + (z - line.z) * line.dx) }; };
    // rail bed: the dunes smoothed out under the line, level with the road at the crossing
    const bedY = (t) => {
      const px = line.x + line.dx * t, pz = line.z + line.dz * t;
      const k = smooth(60, 160, Math.abs(t));
      return line.y - 0.4 + (natural(px, pz) * 0.35 + 2 - (line.y - 0.4)) * k;
    };
    const carve = (x, z, h) => {
      if (gorge) {
        const t = (x - gorge.x) * gorge.dx + (z - gorge.z) * gorge.dz;
        const across = Math.abs((x - gorge.x) * gorge.tx + (z - gorge.z) * gorge.tz);
        const taper = smooth(gorge.south, gorge.south - 140, t) * smooth(-gorge.north - 1, -gorge.north + 200, t);
        if (taper > 0 && across < gorge.top) {
          const wall = smooth(gorge.half * taper, gorge.top * Math.max(0.3, taper), across + noise2(t * 0.03, 5) * 4);
          h = Math.min(h, gorge.floor + (h - gorge.floor) * wall + (1 - taper) * 30);
        }
      }
      if (line) {
        const { t, d } = lineAt(x, z);
        if (t > -line.back - 20 && t < line.ahead + 20 && d < 16) h += (bedY(t) - 0.6 - h) * smooth(16, 5, d);
      }
      return h;
    };
    const heightAt = (x, z) => carve(x, z, baseHeight(x, z));
    const cave = jumps.find((j) => j.fromLap) || null, pit = cave ? pitOf(track, cave) : null; // where the road falls in
    const byPit = (x, z) => pit && pit.inside(x, z, 6);
    const inGorge = (x, z) => gorge && Math.abs((x - gorge.x) * gorge.tx + (z - gorge.z) * gorge.tz) < gorge.top + 6 && (x - gorge.x) * gorge.dx + (z - gorge.z) * gorge.dz < gorge.south;
    const nearLine = (x, z, m) => line && (() => { const { t, d } = lineAt(x, z); return d < m && t > -line.back - 10 && t < line.ahead + 30; })();
    // keep scenery off the set pieces
    const busy = (s) => jumps.some((j) => j.near(s, 90)) || banks.some((b) => b.inSpan(s, 50)) || crossings.some((c) => Math.abs(track.deltaS(s, c.s)) < 40);

    const sand = new THREE.Color(0xdcaa6c), sand2 = new THREE.Color(0xc4834a), rock = new THREE.Color(0xa0522d), wet = new THREE.Color(0x6a4a30);
    const colorAt = (c, x, y, z, ny) => {
      c.copy(sand).lerp(sand2, fbm(x * 0.006, z * 0.006, 3));
      if (ny < 0.8) c.copy(BANDS[Math.floor(y * 0.45 + 40) % BANDS.length]).lerp(rock, 0.3);
      if (gorge && y < gorge.water + 4) c.lerp(wet, 0.7);
    };
    const terrain = buildTerrain({ size: 3000, res: 240, center: [0, 0], heightAt, colorAt });
    scene.add(terrain);
    // round the mine the ground is a patch of its own, made twice: whole, and with the hole in it
    let whole = null, holed = null;
    if (pit) {
      const [px, pz] = pit.world((pit.left + pit.right) / 2, 0), at = { size: [150, 112], res: [75, 56], center: [px, pz], angle: pit.heading, material: terrain.material };
      const soot = new THREE.Color(0x3a261c);
      whole = buildTerrain({ ...at, heightAt, colorAt });
      holed = buildTerrain({ ...at, heightAt: (x, z) => pit.carve(x, z, heightAt(x, z)), colorAt: (c, x, y, z, ny) => { colorAt(c, x, y, z, ny); c.lerp(soot, 0.75 * smooth(pit.y - 6, pit.y - 22, y)); } });
      holed.visible = false;
      scene.add(whole, holed);
      const p = terrain.geometry.attributes.position, cell = 3000 / 240;
      for (let i = 0; i < p.count; i++) if (terrainLocal(whole, p.getX(i), p.getZ(i)).inset > cell * 0.9) p.setY(i, pit.floor - 12);
      terrain.geometry.computeVertexNormals();
    }
    scene.add(mountainRing({ inner: 1500, outer: 3800, peak: 420, snowLine: 9999, rock: 0xa4583a, grass: 0xc8844e, seed: 8, baseY: -10 }));

    // mesas and spires, well away from the road
    const mesaGeos = [mesaGeometry(1), mesaGeometry(4), mesaGeometry(9)];
    const mesaMat = sandstone(7);
    const buckets = [[], [], []];
    scatter(Math.round(60 * density) + 12, rand, [-1500, 1500, -1500, 1500], (x, z) => {
      const d = index.nearest(x, z, 4).dist;
      const spire = rand() < 0.3;
      const w = spire ? 8 + rand() * 10 : 40 + rand() * 90;
      if (d < hw + 30 + w * 1.3 || inGorge(x, z) || nearLine(x, z, w + 20)) return null;
      const t = { x, y: heightAt(x, z) - 4, z, ry: rand() * 6.28, sx: w, sz: w * (0.7 + rand() * 0.6), sy: spire ? 50 + rand() * 60 : 35 + rand() * 110 };
      const list = buckets[Math.floor(rand() * 3)];
      if (!pit || Math.hypot(x - pit.x, z - pit.z) > 75 + w * 1.4) list.push(t); // (none in the mine's way)
      return t;
    });
    buckets.forEach((b, i) => { if (b.length) scene.add(instanced(mesaGeos[i], mesaMat, b, { receive: true })); });

    // cacti and dry scrub
    const cacti = scatter(Math.round(320 * density), rand, [-1100, 1100, -1100, 1100], (x, z) => {
      const d = index.nearest(x, z, 3).dist;
      if (d < hw + 6 || d > hw + 180 || inGorge(x, z) || nearLine(x, z, 8)) return null;
      const s = 0.7 + rand() * 0.7;
      return { x, y: heightAt(x, z) - 0.2, z, ry: rand() * 6.28, s };
    });
    scene.add(instanced(cactusGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), cacti.filter((c) => !byPit(c.x, c.z))));
    const scrub = scatter(Math.round(500 * density), rand, [-1100, 1100, -1100, 1100], (x, z) => {
      if (index.nearest(x, z, 2).dist < hw + 5 || nearLine(x, z, 5)) return null;
      const s = 0.6 + rand() * 1.4;
      return { x, y: heightAt(x, z), z, ry: rand() * 6.28, sx: s * 1.4, sy: s * 0.6, sz: s * 1.4 };
    });
    scene.add(instanced(colored(new THREE.IcosahedronGeometry(1, 0), 0x7a6a3a, 0x9a8a50), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }), scrub.filter((c) => !byPit(c.x, c.z)), { cast: false }));

    // wooden power poles with sagging wires along one side
    const poles = [], wire = [];
    let prev = null;
    for (let s = 0; s < track.length; s += 55) {
      const p = track.pointAt(s, hw + 9);
      // none in the shortcut's fork, on its road, or at a set piece
      if ((shortcut && (shortcut.isGap(s, 1) || shortcut.near(p.x, p.z, 4))) || busy(s)) { prev = null; continue; }
      const top = { x: p.x, y: p.y + 9, z: p.z };
      poles.push({ x: p.x, y: p.y + 4.5, z: p.z, ry: p.heading });
      if (prev) {
        for (const off of [-1.1, 1.1]) {
          const ox = Math.cos(p.heading) * off, oz = -Math.sin(p.heading) * off;
          for (let k = 0; k < 6; k++) {
            const t0 = k / 6, t1 = (k + 1) / 6;
            const sag = (t) => -Math.sin(t * Math.PI) * 1.2;
            wire.push(prev.x + (top.x - prev.x) * t0 + ox, prev.y + (top.y - prev.y) * t0 + sag(t0) + 0.3, prev.z + (top.z - prev.z) * t0 + oz);
            wire.push(prev.x + (top.x - prev.x) * t1 + ox, prev.y + (top.y - prev.y) * t1 + sag(t1) + 0.3, prev.z + (top.z - prev.z) * t1 + oz);
          }
        }
      }
      prev = top;
    }
    const poleGeo = merge([colored(new THREE.CylinderGeometry(0.16, 0.2, 9, 6), 0x5a4230), colored(new THREE.BoxGeometry(2.8, 0.18, 0.18).translate(0, 4.1, 0), 0x5a4230)]);
    scene.add(instanced(poleGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), poles));
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
    scene.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x2a2420 })));

    // water tower landmark
    const tp = track.pointAt(track.length * 0.35, -(hw + 40));
    const tower = new THREE.Group();
    const metal = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, metalness: 0.7, roughness: 0.45 });
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 7, 20), metal);
    tank.position.y = 22;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(6.3, 2.4, 20), metal);
    cap.position.y = 26.7;
    tower.add(tank, cap);
    for (const [lx, lz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 19, 6), metal);
      leg.position.set(lx, 9.5, lz);
      tower.add(leg);
    }
    tower.traverse((o) => { o.castShadow = true; });
    tower.position.set(tp.x, heightAt(tp.x, tp.z) - 0.5, tp.z);
    scene.add(tower);

    const animated = [];
    const concrete = new THREE.MeshStandardMaterial({ color: 0xb8aa98, roughness: 0.9 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x4a4a50, roughness: 0.5, metalness: 0.7 });

    // --- the broken bridge over the gorge ---------------------------------------------------
    if (jump && gorge) {
      const river = new THREE.Mesh(new THREE.PlaneGeometry(gorge.half * 2.2, gorge.north + gorge.south).rotateX(-Math.PI / 2),
        waterMaterial({ sunDir, deep: 0x1d4a52, shallow: 0x3f8478, skyTop: 0x3a74c0, skyHorizon: 0xecc294, sunColor: 0xfff0d0, spec: 8, ripple: 1.6 }));
      river.position.set(gorge.x + gorge.dx * (gorge.south - gorge.north) / 2, gorge.water, gorge.z + gorge.dz * (gorge.south - gorge.north) / 2);
      river.rotation.y = Math.atan2(gorge.dx, gorge.dz);
      scene.add(river);
      animated.push(river.material);
      // deck slabs under the road either side of the gap, on piers down into the gorge
      const deckRows = (s0, s1) => {
        const pos = [], idx = [];
        let n = 0;
        for (let s = s0; s <= s1 + 1e-6; s += 2, n++) {
          const p = track.pointAt(s, 0), up = jump.lift(s) > 0 ? jump.lift(s) : 0;
          for (const [lat, h] of [[-(hw + 1.3), -0.25], [-(hw + 1.3), -2.2], [hw + 1.3, -2.2], [hw + 1.3, -0.25]]) pos.push(p.x + p.rx * lat, p.y + up + h, p.z + p.rz * lat);
          if (s + 2 <= s1 + 1e-6) for (let k = 0; k < 3; k++) { const a = n * 4 + k, b = a + 1, c = a + 4, d = c + 1; idx.push(a, c, b, b, c, d); }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setIndex(idx);
        g.computeVertexNormals();
        const m = new THREE.Mesh(g, concrete);
        m.material.side = THREE.DoubleSide;
        m.castShadow = true; m.receiveShadow = true;
        scene.add(m);
      };
      const bridge = jump.spec.bridge ?? 55;
      deckRows(jump.sRamp - bridge, jump.sLip);
      deckRows(jump.sLand, jump.sLand + bridge);
      const piers = [];
      for (const [s0, s1] of [[jump.sRamp - bridge, jump.sLip - 6], [jump.sLand + 6, jump.sLand + bridge]]) {
        for (let s = s0 + 4; s <= s1; s += 18) {
          for (const lat of [-hw * 0.55, hw * 0.55]) {
            const p = track.pointAt(s, lat), top = p.y - 2.2 + Math.max(0, jump.lift(s));
            const bottom = heightAt(p.x, p.z) - 2;
            if (top - bottom > 1) piers.push({ x: p.x, y: bottom, z: p.z, ry: p.heading, sx: 2.2, sy: top - bottom, sz: 2.2 });
          }
        }
      }
      scene.add(instanced(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), concrete, piers, { receive: true }));
      // rebar sticking out of the broken ends, and chunks of deck down in the river
      const rebar = [];
      for (const [s, h, dir] of [[jump.sLip, jump.h, 1], [jump.sLand, 0, -1]]) {
        const p = track.pointAt(s, 0);
        for (let k = 0; k < 18; k++) {
          const lat = (rand() - 0.5) * 2 * (hw + 0.8), len = 1.5 + rand() * 3.5;
          const q = track.pointAt(s + dir * len * 0.5, lat);
          rebar.push({ x: q.x, y: p.y + h - 0.4 - rand() * 1.4, z: q.z, ry: p.heading, rx: Math.PI / 2 + (rand() - 0.5) * 0.9 * dir, rz: (rand() - 0.5) * 0.6, sy: len });
        }
      }
      scene.add(instanced(new THREE.CylinderGeometry(0.05, 0.05, 1, 4), steelMat, rebar, { cast: false }));
      const rubble = [];
      for (let k = 0; k < 9; k++) {
        const t = (rand() - 0.5) * 50, a = (rand() - 0.5) * 30;
        const x = gorge.x + gorge.tx * a + gorge.dx * t, z = gorge.z + gorge.tz * a + gorge.dz * t;
        rubble.push({ x, y: gorge.water + 0.5, z, rx: rand() * 0.6, ry: rand() * 6, rz: rand() * 0.6, sx: 4 + rand() * 6, sy: 1.2 + rand(), sz: 3 + rand() * 5 });
      }
      scene.add(instanced(new THREE.BoxGeometry(1, 1, 1), concrete, rubble));
    }

    // --- the slot canyon round the wall-ride ---------------------------------------------------
    const rockMat = sandstone(2.6, THREE.DoubleSide);
    for (const b of banks) {
      const s0 = b.s0 - 40, s1 = b.s0 + b.span + 40;
      for (const side of [-1, 1]) {
        const w = new THREE.Mesh(canyonWall(track, s0, s1, side, { off: hw + (side === b.side ? 4 : 5), height: 46, seed: side + 7 }), rockMat);
        w.castShadow = true; w.receiveShadow = true;
        scene.add(w);
      }
    }

    // --- the ore line: rails, the crossing, the train and the mine -----------------------------
    let trainEntry = null;
    const trainMeshes = [];
    const gateArms = [], lamps = [];
    let lampOn = null, lampOff = null;
    if (line) {
      const train = new Train({ points: line.points, cars: 6, speed: 34, accel: 5, dwell: 4, offset: rand() * 60 });
      const tc = line.back, w = hw + 3;
      trainEntry = { train, s: cross.s, tc, w };
      // gravel bed, sleepers and rails
      const sleepers = [], railPts = [[], []];
      const len = line.back + line.ahead;
      for (let t = -line.back; t <= line.ahead; t += 1.3) {
        const x = line.x + line.dx * t, z = line.z + line.dz * t, y = bedY(t);
        if (Math.abs(t) > w) sleepers.push({ x, y: y + 0.08, z, ry: Math.atan2(line.dx, line.dz) + Math.PI / 2 });
      }
      for (let t = -line.back; t <= line.ahead; t += 4) {
        for (const [k, sd] of [[0, -1], [1, 1]]) {
          const x = line.x + line.dx * t - line.dz * sd * 0.75, z = line.z + line.dz * t + line.dx * sd * 0.75;
          railPts[k].push(new THREE.Vector3(x, bedY(t) + 0.3 + (Math.abs(t) < hw + 6 ? 0.15 : 0), z)); // flush with the road across it
        }
      }
      scene.add(instanced(new THREE.BoxGeometry(2.6, 0.18, 0.28), new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 0.9 }), sleepers, { cast: false, receive: true }));
      for (const pts of railPts) {
        const curve = new THREE.CatmullRomCurve3(pts);
        scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, Math.round(len / 4), 0.08, 4, false), steelMat));
      }
      const bedPos = [], bedIdx = [];
      let n = 0;
      for (let t = -line.back; t <= line.ahead; t += 6, n++) {
        for (const sd of [-1, 1]) bedPos.push(line.x + line.dx * t - line.dz * sd * 2.4, bedY(t) + 0.02, line.z + line.dz * t + line.dx * sd * 2.4);
        if (t + 6 <= line.ahead) { const p = n * 2; bedIdx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); }
      }
      const bg = new THREE.BufferGeometry();
      bg.setAttribute('position', new THREE.Float32BufferAttribute(bedPos, 3));
      bg.setIndex(bedIdx);
      bg.computeVertexNormals();
      const bed = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ color: 0x7a6a5a, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 }));
      bed.receiveShadow = true;
      scene.add(bed);
      // the train
      const locoGeo = locoGeometry(train.units[0].len), wagonGeo = hopperGeometry(train.units[1].len);
      const trainMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.3 });
      for (const u of train.units) {
        const m = new THREE.Mesh(u.kind === 'loco' ? locoGeo : wagonGeo, trainMat);
        m.castShadow = true;
        if (u.kind === 'loco') {
          const head = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 0.2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff2c0).multiplyScalar(4) }));
          head.position.set(0, 4.2, u.len / 2 + 0.05);
          m.add(head);
        }
        scene.add(m);
        trainMeshes.push(m);
      }
      // crossing: lights on posts both sides, gate arms, crossbucks
      lampOn = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff2010).multiplyScalar(5) });
      lampOff = new THREE.MeshBasicMaterial({ color: 0x401010 });
      const X = track.pointAt(cross.s, 0);
      for (const sd of [-1, 1]) {
        for (const along of [-1, 1]) {
          const p = track.pointAt(cross.s + along * (w + 3), sd * (hw + 2.5));
          const post = new THREE.Group();
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 4.6, 6), new THREE.MeshStandardMaterial({ color: 0xe8e8e8, roughness: 0.5 }));
          pole.position.y = 2.3;
          post.add(pole);
          // crossbuck and lights face the cars coming up to the crossing
          const head = new THREE.Group();
          const buck = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.35, 0.06), new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.6 }));
          for (const r of [0.6, -0.6]) { const bk = buck.clone(); bk.position.y = 4.3; bk.rotation.z = r; head.add(bk); }
          for (const lx of [-0.45, 0.45]) {
            const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.28, 12), lampOff);
            lamp.position.set(lx, 3.4, 0.16);
            head.add(lamp);
            lamps.push({ mesh: lamp, phase: lx > 0 ? 1 : 0 });
          }
          post.add(head);
          // the arm pivots at the post and swings down across the road's half
          const arm = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, hw + 1).translate(0, 0, (hw + 1) / 2), new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.5 }));
          arm.position.set(0, 1.4, 0);
          post.add(arm);
          gateArms.push(arm);
          post.position.set(p.x, p.y, p.z);
          post.rotation.y = X.heading + (sd * Math.PI) / 2; // the arm points out over the road
          head.rotation.y = X.heading + Math.PI - post.rotation.y;
          scene.add(post);
        }
      }
      // the mine: a loading shed over the end of the line, an ore heap and a buffer stop
      const end = { x: line.x + line.dx * line.ahead, z: line.z + line.dz * line.ahead };
      const shed = new THREE.Group();
      const roof = new THREE.Mesh(new THREE.BoxGeometry(14, 1, 40), new THREE.MeshStandardMaterial({ color: 0x8a5a3a, roughness: 0.8, metalness: 0.3 }));
      roof.position.y = 9;
      shed.add(roof);
      for (const [px, pz] of [[-6, -18], [6, -18], [-6, 18], [6, 18], [-6, 0], [6, 0]]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.6, 9, 0.6), steelMat);
        leg.position.set(px, 4.5, pz);
        shed.add(leg);
      }
      const heap = new THREE.Mesh(new THREE.ConeGeometry(14, 10, 10), new THREE.MeshStandardMaterial({ color: 0x5a3a2a, roughness: 1, flatShading: true }));
      heap.position.set(18, 5, 0);
      shed.add(heap);
      shed.traverse((o) => { o.castShadow = true; });
      shed.position.set(end.x - line.dx * 20, bedY(line.ahead), end.z - line.dz * 20);
      shed.rotation.y = Math.atan2(line.dx, line.dz);
      scene.add(shed);
    }

    // --- sandstone arches over the road ---------------------------------------------------------
    const archGeo = [archGeometry(hw + 9, 4.2, 3), archGeometry(hw + 11, 5, 11)];
    const archMat = sandstone(1.6);
    let placed = 0;
    for (const f of [0.31, 0.5, 0.78, 0.9]) {
      if (placed >= 2) break;
      const s = track.length * f;
      if (busy(s) || (shortcut && (shortcut.isGap(s, 1) || shortcut.isGap(s, -1))) || track.maxCurvatureAhead(s - 20, 40) > 0.004) continue;
      const p = track.pointAt(s, 0);
      const a = new THREE.Mesh(archGeo[placed], archMat);
      a.position.set(p.x, p.y - 2, p.z);
      a.rotation.y = p.heading; // the arch's plane runs across the road
      a.castShadow = true; a.receiveShadow = true;
      scene.add(a);
      placed++;
    }

    // --- dust devils, tumbleweeds and vultures --------------------------------------------------
    const dustTex = radialTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)', 64);
    const devils = [];
    for (let k = 0; k < 3; k++) {
      const n = 70, pos = new Float32Array(n * 3);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const pts = new THREE.Points(g, new THREE.PointsMaterial({ map: dustTex, color: 0xd8b080, size: 5, transparent: true, opacity: 0.35, depthWrite: false }));
      pts.frustumCulled = false;
      scene.add(pts);
      devils.push({ pts, pos, n, a: rand() * 6.28, r: 250 + rand() * 350, ph: rand() * 6.28 });
    }
    const weedGeo = new THREE.IcosahedronGeometry(1, 1);
    const wp = weedGeo.attributes.position;
    for (let i = 0; i < wp.count; i++) { const k = 0.7 + rand() * 0.5; wp.setXYZ(i, wp.getX(i) * k, wp.getY(i) * k, wp.getZ(i) * k); }
    weedGeo.computeVertexNormals();
    const weeds = new THREE.InstancedMesh(weedGeo, new THREE.MeshStandardMaterial({ color: 0x9a7a4a, roughness: 1, wireframe: true }), 26);
    weeds.frustumCulled = false;
    const weedState = Array.from({ length: 26 }, () => ({ x: (rand() - 0.5) * 1600, z: (rand() - 0.5) * 1600, s: 0.6 + rand() * 0.6, spin: 0, ph: rand() * 6 }));
    scene.add(weeds);
    const birdGeo = new THREE.BufferGeometry();
    birdGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.6, -2.2, 0.5, -0.3, 0, 0.1, -0.6, 0, 0, 0.6, 2.2, 0.5, -0.3, 0, 0.1, -0.6], 3));
    birdGeo.computeVertexNormals();
    const birds = new THREE.InstancedMesh(birdGeo, new THREE.MeshBasicMaterial({ color: 0x1a1210, side: THREE.DoubleSide }), 6);
    birds.frustumCulled = false;
    scene.add(birds);
    const centre = gorge ? { x: gorge.x - gorge.dx * 120, z: gorge.z - gorge.dz * 120 } : { x: 0, z: 0 };

    // --- the old mine beside the long straight: its winding tower turns until the final lap -------
    const pitShow = new THREE.Group(); // (everything that is only there once it has fallen in)
    const headframe = new THREE.Group(), wheel = new THREE.Group();
    const mood = new Mood({
      sky: { top: 0x7a5238, horizon: 0xc87f4c, bottom: 0x9a5c38, sunColor: 0xffc080, cloudColor: 0x8a5836, clouds: 0.85, glow: 0.5, sunIntensity: 2 },
      fog: { color: 0xba7848, density: 0.0021 }, sun: { color: 0xffb478, k: 0.6 }, hemi: { sky: 0xe0aa7c, ground: 0x7a4428, k: 1.05 }, env: 0.65,
    }, 7);
    let blast = -1, sunk = -1; // seconds since the charge went off, and since the road fell in
    let smoke = null, fire = null, towerAt = null;
    const siren = new THREE.MeshBasicMaterial({ color: 0x601008 });
    if (pit) {
      const r2 = rng(616);
      const [tx, tz] = pit.world(-34, 3);
      towerAt = { x: tx, y: heightAt(tx, tz), z: tz };
      const tower2 = new THREE.Mesh(towerGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
      tower2.castShadow = true;
      wheel.add(new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.22, 6, 24), steelMat));
      for (let k = 0; k < 3; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.16, 0.16), steelMat); sp.rotation.z = (k * Math.PI) / 3; wheel.add(sp); }
      wheel.position.y = 27.4;
      headframe.add(tower2, wheel);
      for (const x of [-2.6, 2.6]) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), siren); l.position.set(x, 25, 2.6); headframe.add(l); }
      headframe.rotation.order = 'YXZ';
      headframe.rotation.y = pit.heading - Math.PI / 2; // (its front, +z, toward the road)
      scene.add(headframe);
      // down in the hole: slabs of the road, timbers, and the galleries' mouths in the far wall, lamps still lit
      const slabs = [], timbers = [], frames = [], lampsIn = [], dark = [];
      for (let k = 0; k < 15; k++) { const [x, z] = pit.world((r2() - 0.5) * 34, (r2() - 0.5) * 40); slabs.push({ x, y: pit.floor + 3 + r2() * 3, z, rx: (r2() - 0.5) * 1.1, ry: r2() * 6, rz: (r2() - 0.5) * 1.1, sx: 4 + r2() * 5, sy: 0.7, sz: 4 + r2() * 5 }); }
      for (let k = 0; k < 34; k++) { const [x, z] = pit.world((r2() - 0.6) * 62, (r2() - 0.5) * 38); timbers.push({ x, y: pit.floor + 3.5 + r2() * 4, z, rx: r2() * 3, ry: r2() * 6, rz: r2() * 3, sx: 0.5, sy: 5 + r2() * 5, sz: 0.5 }); }
      for (const [u, y] of [[-5.5, -9], [5, -15], [-15, -16]]) {
        const [x, z] = pit.world(u, pit.width(u, 1) - 1.6), Y = pit.y + y;
        dark.push({ x, y: Y, z, ry: pit.heading, sx: 4.4, sy: 4.4, sz: 1.6 });
        for (const sd of [-1, 1]) { const [fx, fz] = pit.world(u + sd * 2.4, pit.width(u, 1) - 2.6); frames.push({ x: fx, y: Y, z: fz, ry: pit.heading, sx: 0.6, sy: 5, sz: 0.6 }); }
        const [bx, bz] = pit.world(u, pit.width(u, 1) - 2.6);
        frames.push({ x: bx, y: Y + 2.5, z: bz, ry: pit.heading, sx: 6, sy: 0.7, sz: 0.7 });
        lampsIn.push({ x: bx, y: Y + 1.7, z: bz, s: 0.45 });
      }
      const box = new THREE.BoxGeometry(1, 1, 1), timber = new THREE.MeshStandardMaterial({ color: 0x5a3e28, roughness: 0.95 });
      pitShow.add(instanced(box, new THREE.MeshStandardMaterial({ color: 0x4a4540, roughness: 0.95 }), slabs, { receive: true }), instanced(box, timber, timbers), instanced(box, timber, frames, { cast: false }));
      pitShow.add(instanced(box, new THREE.MeshBasicMaterial({ color: 0x120a06 }), dark, { cast: false }), instanced(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb050).multiplyScalar(6) }), lampsIn, { cast: false }));
      pitShow.visible = false;
      scene.add(pitShow);
      smoke = new Puffs(scene, 210, { color: 0x5a4030 });
      fire = new Puffs(scene, 60, { color: 0xff7a22, additive: true });
    }
    // the tower: standing, and t seconds after the ground went from under it
    const topple = (t) => {
      const f = Math.min(1, t / 3.2), g = f * f;
      headframe.position.set(towerAt.x, towerAt.y - 19 * g, towerAt.z);
      headframe.rotation.x = 0.95 * g + (f > 0 && f < 1 ? Math.sin(t * 22) * 0.015 : 0);
    };
    if (pit) topple(0);
    const seeds = Array.from({ length: 210 }, () => [Math.random(), Math.random(), Math.random()]);
    // smoke: 0-119 a column out of the hole's far left, leaning with the wind; the rest is thrown up as the road goes
    const smokes = (time) => {
      for (let i = 0; i < 120; i++) {
        const [a, b, c] = seeds[i], t = (time * 0.045 + a) % 1, h = t * 190, born = ease(0, 5, blast - t * 16);
        const [x, z] = pit.world(-34 + (b - 0.5) * 9 * (1 + t * 3), (c - 0.5) * 9 * (1 + t * 3));
        smoke.put(i, x + h * 0.42, pit.y - (sunk >= 0 ? 12 : 0) + h, z + h * 0.14, 10 + t * 46, 0.55 * born * ease(0, 0.06, t) * ease(1, 0.55, t), 0.35 + t * 0.6 + c * 0.15);
      }
      for (let i = 120; i < 210; i++) {
        const [a, b, c] = seeds[i];
        if (sunk < 0 || sunk > 9) { smoke.hide(i); continue; }
        const [x, z] = pit.world(pit.left + a * (pit.right - pit.left), (b - 0.5) * 2 * (pit.half + sunk * 2)), up = (8 + 18 * c) * (1 - Math.exp(-sunk * 0.8));
        smoke.put(i, x + sunk * 3, pit.y - 2 + up, z + sunk, 7 + sunk * 4, 0.6 * ease(0, 0.3, sunk) * ease(8, 1.5, sunk), 1.3 + c * 0.6);
      }
      smoke.done();
      for (let i = 0; i < 60; i++) {
        const [a, b, c] = seeds[i];
        if (i < 36) { // fire at the bottom of it, once there is one
          const t = (time * (0.5 + b * 0.5) + a) % 1, [x, z] = pit.world(-30 + (b - 0.5) * 30, (c - 0.5) * 24);
          fire.put(i, x, pit.floor + 3 + t * 9, z, 9 * (1 - t * 0.6), sunk > 1 ? (1 - t) * 0.9 : 0, 2.2);
        } else { // the charges going off round the tower's foot, one after the other
          const t = blast - (i % 4) * 0.5, [x, z] = pit.world(-34 + ((i % 4) - 1.5) * 9 + (a - 0.5) * 9 * t, (b - 0.5) * 16 * (0.4 + t));
          if (t < 0 || t > 1.6) fire.hide(i); else fire.put(i, x, pit.y + 1 + c * 16 * t, z, 6 + t * 13, ease(1.6, 0.2, t), 3);
        }
      }
      fire.done();
    };

    const envGround = new THREE.Mesh(new THREE.CircleGeometry(300, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xb07848 }));
    envGround.position.y = -6;
    envScene.add(envGround);

    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v3 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    const fc = {}, pj = {};
    // rockfall in the slot canyon: as a player comes up to it, boulders come off the wall above
    // the wall-ride and land on the road ahead of them (now and then, not every lap)
    const hazards = new RoadHazards(scene, track), slot = banks[0] || null, rq = {};
    const fall = { last: -99, at: slot ? track.wrapS(slot.s0 - 18) : 0 };
    const wail = every(4.2), dings = every(2.3), noise = (name, o) => { if (mood.world?.sound) mood.world.sound(name, o); };
    let coming = false; // a train, at the crossing
    hazards.onLand = (h) => noise('thud', h);
    return {
      landmark: { s: [track.length * 0.35], range: 70 }, // the water tower
      trains: trainEntry ? [trainEntry] : [],
      obstacles: hazards.list,
      onLap({ final, reset, world }) {
        mood.set(world, final, reset);
        if (reset) {
          hazards.clear(); fall.last = -99; blast = sunk = -1;
          if (pit) { topple(0); smoke.visible = fire.visible = false; siren.color.set(0x601008); }
        }
        if (!final) return null;
        blast = 0;
        if (world.rumble) world.rumble(1);
        return { title: 'THE MINE HAS CAVED IN', sub: 'IT TOOK THE ROAD WITH IT' };
      },
      onDrop(j, on) {
        if (j !== cave || !pit) return;
        whole.visible = !on; holed.visible = pitShow.visible = on;
        sunk = on ? 0 : -1;
        if (on && mood.world && mood.world.rumble) mood.world.rumble(1);
        if (on) { noise('crack', { x: pit.x, y: pit.y, z: pit.z, vol: 1.4, pitch: 0.6, far: 0.2 }); noise('burst', { x: pit.x, y: pit.y, z: pit.z, pitch: 0.6, far: 0.2 }); }
      },
      update(dt, time, camera, focus) {
        mood.update(dt);
        if (pit) {
          if (blast < 0) wheel.rotation.z = time * 0.9;
          else {
            const was = blast, down = sunk;
            blast += dt;
            smoke.visible = fire.visible = true;
            if (sunk >= 0) { sunk += dt; if (sunk < 4) topple(sunk); }
            for (let k = 0; k < 4; k++) if (was <= k * 0.5 && blast > k * 0.5) { const [x, z] = pit.world(-34 + (k - 1.5) * 9, 0); noise('explosion', { x, y: pit.y, z, vol: 1.2, pitch: 0.8 + k * 0.1, far: 0.3 }); }
            if (down < 3.2 && sunk >= 3.2) for (const n of ['thud', 'clatter']) noise(n, { ...towerAt, vol: 1.4, pitch: 0.7, far: 0.2 });
            if (blast > 2 && wail(time)) noise('siren', { ...towerAt, vol: 0.9 });
            siren.color.setRGB(Math.sin(time * 10) > 0 ? 9 : 0.4, 0.15, 0.05);
            smokes(time);
          }
        }
        for (const mat of animated) mat.uniforms.uTime.value = time;
        hazards.update(dt);
        if (time < fall.last) fall.last = -99; // a new race
        if (slot && focus && time - fall.last > 45) {
          track.project(focus.x, focus.z, rq.idx ?? -1, rq);
          const ahead = track.deltaS(rq.s, fall.at);
          if (ahead > 150 && ahead < 320) {
            fall.last = time;
            // two of three lanes blocked, staggered: there is always a way through
            const lanes = [-6.5, 0, 6.5], free = Math.floor(rand() * 3);
            lanes.filter((_, k) => k !== free).forEach((lane, k) => {
              const sv = fall.at + k * 11 + (rand() - 0.5) * 4, lat = lane + (rand() - 0.5) * 1.2;
              const top = track.pointAt(track.wrapS(sv), slot.side * (hw + 6));
              hazards.spawn('rock', sv, lat, { x: top.x, y: top.y + 38, z: top.z });
              noise('crack', { x: top.x, y: top.y + 38, z: top.z, pitch: 0.6, vol: 1.5 });
            });
          }
        }
        if (trainEntry) {
          const tr = trainEntry.train;
          tr.setTime(time);
          tr.layout().forEach((u, i) => {
            const t = tr.project(u.x, u.z, pj).t - line.back;
            trainMeshes[i].position.set(u.x, bedY(t) + 0.3, u.z);
            trainMeshes[i].rotation.y = u.heading + (u.back ? Math.PI : 0);
          });
          // lights flash and the gates come down while a train is near the crossing
          tr.crossing(trainEntry.tc, trainEntry.w, fc, 8);
          const warn = fc.now || fc.tIn < 6;
          if (warn && !coming) noise('whistle', { follow: trainMeshes[0].position });
          if (warn && dings(time)) noise('crossing', track.pointAt(trainEntry.s, 0));
          coming = warn;
          const blink = Math.floor(time * 2.5) % 2;
          for (const l of lamps) l.mesh.material = warn && blink === l.phase ? lampOn : lampOff;
          for (const arm of gateArms) arm.rotation.x += ((warn ? 0 : -Math.PI / 2.2) - arm.rotation.x) * Math.min(1, dt * 3);
        }
        devils.forEach((d) => {
          d.a += dt * 0.03;
          const cx = Math.cos(d.a) * d.r, cz = Math.sin(d.a * 0.7 + d.ph) * d.r;
          const base = heightAt(cx, cz);
          for (let i = 0; i < d.n; i++) {
            const f = i / d.n, ang = time * 3.5 + i * 0.9, rr = 2 + f * 9;
            d.pos[i * 3] = cx + Math.cos(ang) * rr;
            d.pos[i * 3 + 1] = base + f * 38;
            d.pos[i * 3 + 2] = cz + Math.sin(ang) * rr;
          }
          d.pts.geometry.attributes.position.needsUpdate = true;
        });
        weedState.forEach((w, i) => {
          w.x += dt * 9; w.z += dt * 3;
          if (w.x > 800) w.x -= 1600;
          if (w.z > 800) w.z -= 1600;
          w.spin += dt * 9 / w.s;
          const y = heightAt(w.x, w.z) + w.s + Math.abs(Math.sin(time * 2 + w.ph)) * 0.6;
          e.set(w.spin, 0, -w.spin * 0.3);
          m4.compose(v3.set(w.x, y, w.z), q.setFromEuler(e), one.clone().setScalar(w.s));
          weeds.setMatrixAt(i, m4);
        });
        weeds.instanceMatrix.needsUpdate = true;
        for (let i = 0; i < 6; i++) {
          const a = time * 0.12 + i * 1.05, r = 60 + (i % 3) * 25;
          const flap = Math.sin(time * 4 + i) * 0.3;
          e.set(flap * 0.3, -a, 0.35);
          m4.compose(v3.set(centre.x + Math.cos(a) * r, 120 + (i % 2) * 18, centre.z + Math.sin(a) * r), q.setFromEuler(e), one.clone().setScalar(1.6));
          birds.setMatrixAt(i, m4);
        }
        birds.instanceMatrix.needsUpdate = true;
      },
    };
  },
};
