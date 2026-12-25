// DAM BREAK: a green mountain valley under a giant concrete dam, a small town at its foot. It changes
// all through the race: on lap 1 the sun shines and the river is a stream in a deep bed (a shortcut
// runs through it); on lap 2 the sluices open, sirens turn, the river fills its banks and washes over
// the lowest road; as the final lap starts the dam bursts. A wave runs down the valley, the bridge at
// the dam's foot is torn away and the road over the crest has a hole in it: both are jumps now.
// The water itself is in damWater.js, the town and the valley's things in damTown.js, what moves in
// damLife.js; heights of road and water in dam.data.js.
import * as THREE from 'three';
import { LAYOUTS } from './layouts.js';
import { DAM, LEVEL, riverZ, curve } from './dam.data.js';
import { fbm, noise2, buildTerrain, terrainLocal, terrainSampler, mountainRing } from '../terrain.js';
import { rng } from '../scenery.js';
import { markText } from '../textures.js';
import { addWorldDetail } from '../detail.js';
import { waterMaterial } from '../water.js';
import { TUNNEL_STYLES } from '../tunnel.js';
import { damHills } from './damHills.js';
import { smooth, level, surgeX, waveX, WAVE_SPEED, FROM, valleyWater, surf, newWaves, runWaves, fallsMaterial, ribbon, jet, spray, breakable } from './damWater.js';
import { damTown, laneDist } from './damTown.js';
import { damLife } from './damLife.js';

// through the powerhouse: a tall tiled hall with room for a row of turbines on either side
TUNNEL_STYLES.turbines = { profile: 'box', width: 17, height: 15, hull: 'slab', top: 25, inner: 'tiles', band: '#1c8f84', glow: 0xffffff, glowI: 0.5, gutter: null, lamps: 'strip', slab: 0xcfc6b2, shade: 0.5 };

// through a shoulder of rock just below the crest
TUNNEL_STYLES.spur = { profile: 'arch', width: 3, height: 10.5, jitter: 0.8, hull: 'mountain', hullH: 26, inner: 'concrete', gutter: null, lamps: 'warm', rock: [0x6a665e, 0x8f8a7c], shade: 0.7 };

const TOP = DAM.crestY, LAKE_Y = 87.5, DRAINED = 74; // the lake's level, and after the breach
const SILL = 30; // how far down the breach goes
const mix = (a, b, t) => a + (b - a) * t;

// --- the ground -----------------------------------------------------------------------------------
// The roads as points on a grid: how far off the nearest road's edge is, and the road's height there
// (a blend of every stretch near by, so the ground runs smoothly between two that lie at different heights)
function roadField(paths) {
  const C = 40, R = 100, cells = new Map(), key = (i, j) => i * 4096 + j;
  for (const { p, keep } of paths) for (let i = 0; i < p.n; i += 2) {
    if (keep && !keep(i)) continue;
    const k = key(Math.floor(p.x[i] / C) + 2048, Math.floor(p.z[i] / C) + 2048);
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(p.x[i], p.y[i], p.z[i], p.halfWidth);
  }
  const out = { e: Infinity, y: 0 };
  return (x, z) => {
    let e = Infinity, sw = 0, sy = 0;
    const ci = Math.floor(x / C) + 2048, cj = Math.floor(z / C) + 2048;
    for (let i = ci - 3; i <= ci + 3; i++) for (let j = cj - 3; j <= cj + 3; j++) {
      const c = cells.get(key(i, j));
      if (!c) continue;
      for (let k = 0; k < c.length; k += 4) {
        const d = Math.hypot(c[k] - x, c[k + 2] - z), q = d - c[k + 3];
        if (d > R) continue;
        if (q < e) e = q;
        const w = (1 - d / R) / (Math.max(1, q) ** 4);
        sw += w; sy += w * c[k + 1];
      }
    }
    out.e = e; out.y = sw ? sy / sw : 0;
    return out;
  };
}

const FLOOR = curve([[-640, 5.2], [-480, 4.4], [-300, 3.3], [-60, 2.6], [20, 1.9], [200, 1.4], [600, 0.6], [1500, -1]]);
const SLOPE = curve([[-430, 0.5], [-200, 0.34], [0, 0.2], [200, 0.12], [500, 0.22], [900, 0.4]]);
const FOOT = curve([[-1200, 330], [-760, 128], [-560, 128], [-420, 168], [230, 170], [420, 240], [1500, 420]]); // where the slopes begin (m from the middle)
const MOAT = curve([[-135, -598], [-84, -605], [0, -607]]); // x at z
// the river's old arm, dry on lap 1: the shortcut runs through it
const ARM = [[-244, -20], [-214, 96], [-170, 150], [-120, 164], [-66, 156], [-34, 112], [-26, 40]];
const armDist = (x, z) => {
  let d = Infinity;
  if (x < -290 || x > 30 || z < -40 || z > 220) return d;
  for (let i = 1; i < ARM.length; i++) {
    const [ax, az] = ARM[i - 1], dx = ARM[i][0] - ax, dz = ARM[i][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return d;
};
function natural(x, z) {
  // (the lower town lies a storey below the main street)
  const d = Math.abs(z), floor = FLOOR(x) - 2.6 * smooth(-90, -70, z) * (1 - smooth(-30, 20, z)) * smooth(-470, -430, x) * (1 - smooth(-90, -40, x)), gorge = smooth(-420, -560, x);
  const dd = Math.max(0, d - FOOT(x) - (noise2(x * 0.012, z > 0 ? 3.1 : 9.7) - 0.5) * 30 * (1 - gorge));
  let h = floor + (fbm(x * 0.02, z * 0.02, 3) - 0.5) * 1.2;
  h += mix(dd * SLOPE(x), Math.min(dd, 122) * 0.8 + Math.max(0, dd - 122) * 0.5, gorge);
  // the mountains either side: spurs and gullies running down to the valley
  const up = smooth(250, 640, d);
  h += up * (Math.pow(1 - Math.abs(fbm(x * 0.0026 + 4, z * 0.0026 - 7, 4) * 2 - 1), 2) * 260 + 30) + Math.max(0, d - 420) * 0.32;
  return h + (fbm(x * 0.011, z * 0.011, 4) - 0.5) * 22 * smooth(6, 70, dd);
}

export default {
  id: 'dam',
  name: 'DAM BREAK',
  tagline: 'Every lap the water rises',
  weatherLabel: 'RISING',
  layout: LAYOUTS.dam,
  exposure: 0.98,
  envIntensity: 1.0,
  bloom: { strength: 0.2, radius: 0.45, threshold: 1.15 },
  fog: { color: 0xc6d8e4, density: 0.00042 },
  sky: {
    top: 0x2468c4, horizon: 0xd4e6f2, bottom: 0x8a9aa0,
    sunDir: new THREE.Vector3(0.42, 0.55, 0.38), sunColor: 0xfff0d0, sunSize: 0.0012, sunIntensity: 14, glow: 0.7,
    clouds: 0.55, cloudColor: 0xffffff, horizonSharp: 0.55,
  },
  sun: { color: 0xfff0d6, intensity: 3.3 },
  hemi: { sky: 0xb8d4ff, ground: 0x55683a, intensity: 1.0 },
  smoke: [0.88, 0.9, 0.92],
  weather: { type: 'rain', count: 800, wind: [7, 3], color: 0xc4d4e0 },
  tunnels: { gallery: { slab: 0xb0aca2, roof: 0x6f8f4a } },
  trackStyle: {
    road: { base: '#3e4044', line: '#f4f1e6', edge: '#f4f1e6', lanes: 2, roughness: 0.84, cracks: 0.9, patches: 2, seed: 53 },
    kerb: null,
    barrier: { type: 'wall', color: 0xc9c5b8, height: 0.95, glow: [0xffa020, 0xffa020], glowIntensity: 1.5 },
    embankment: 0x64823c,
    shoulder: 0x8d8570,
    shortcut: { color: 0x9a8c74, guide: 0xffd23f },
    rail: { glow: 0xffa020, glowIntensity: 2.6, steel: 0x7e8a90, under: 0x3a4248, foot: 12 },
    accent: '#ff8a1e',
  },

  build({ scene, track, index, density, envScene, sunDir, shortcut, rails = [], jumps = [], banks = [], tunnels = [] }) {
    const rand = rng(4171), hw = track.halfWidth;
    const [bridge, crest] = jumps; // the river bridge at the dam's foot, the road over the crest
    const sMid = track.wrapS(crest.sLip + crest.gap / 2), sDam = track.project(DAM.midX, 0).s, B = track.deltaS(sDam, sMid); // the breach's middle; the dam's; from one to the other
    const bed = shortcut.nearestTo(-134, 165), high = shortcut.nearestTo(142, 300), farm = shortcut.nearestTo(146, -298);

    // --- terrain ----------------------------------------------------------------------------------
    // (none of the road over the dam or the river bridge: the ground lies far below those)
    const field = roadField([
      { p: track, keep: (i) => !(track.x[i] < -588 && Math.abs(track.z[i]) < 254) && !(track.x[i] < -560 && Math.abs(track.z[i]) < DAM.gap / 2) },
      ...shortcut.list.map((sc) => ({ p: sc.path })),
    ]);
    const heightAt = (x, z) => {
      const q = field(x, z), e = q.e, y = q.y;
      let h = natural(x, z);
      // (a wide shoulder on the slopes; down in the valley the bank drops off just behind the barrier)
      if (e < 80) { const k = smooth(7, 14, Math.abs(y - h)); h = mix(h, y - 1.35, 1 - smooth(mix(5, 12, k), mix(22, 56, k), e)); }
      // the river's bed: a stone basin under the dam, then gravel between green banks
      const dz = Math.abs(z - riverZ(x)), basin = smooth(-505, -530, x), w = mix(x > 380 ? 40 : 17, 24, basin);
      const cut = 1 - smooth(w - 4 * (1 - basin), w + mix(15, 3, basin), dz);
      if (cut > 0 && x > -664) h = Math.min(h, mix(h, -6.4 - 1.2 * (1 - (dz / (w + 15)) ** 2), cut));
      // the ditch along the dam's toe, from under the breach to the river
      if (x < -575 && x > -640 && z > -135 && z < 0) { const m = 1 - smooth(8, 17, Math.abs(x - MOAT(z))); h = Math.min(h, mix(h, 0.4, m * smooth(3, 9, e))); }
      const arm = armDist(x, z);
      if (arm < 44) h = Math.min(h, mix(h, -1.6 + noise2(x * 0.09, z * 0.09) * 1.1, (1 - smooth(20, 44, arm)) * smooth(-2, 9, e)));
      return h;
    };
    const C = (h) => new THREE.Color(h), grass = C(0x5d9436), meadow = C(0x9ab84a), dry = C(0xb7a75a), rock = C(0x8b867c), dark = C(0x5d5a54), gravel = C(0xb9ae98), silt = C(0x7c7258), snow = C(0xf2f5fa), wood = C(0x3f6b2c);
    const colorAt = (c, x, y, z, ny) => {
      const n = fbm(x * 0.009, z * 0.009, 3);
      c.copy(grass).lerp(meadow, smooth(0.35, 0.65, n));
      // the valley floor's fields: strips of hay, clover and corn
      const strip = Math.floor((x * 0.94 + z * 0.34) / 34) * 7.13 + Math.floor((z * 0.94 - x * 0.34) / 70) * 3.7, f = strip - Math.floor(strip), flat = smooth(0.985, 0.998, ny) * (y < 9 && Math.abs(z) < 200 ? 1 : 0);
      if (flat > 0) { if (f < 0.25) c.lerp(dry, 0.62 * flat); else if (f < 0.5) c.lerp(wood, 0.4 * flat); }
      c.lerp(wood, 0.5 * smooth(0.5, 0.7, fbm(x * 0.006 + 50, z * 0.006, 3)) * smooth(20, 60, y));
      const lane = laneDist(x, z);
      if (lane < 6) c.lerp(gravel, 0.85 * smooth(5.5, 2.5, lane));
      if (ny < 0.86) c.lerp(n > 0.5 ? rock : dark, Math.min(1, (0.86 - ny) * 5));
      if (y < 1.6) c.lerp(y < -3.2 ? silt : gravel, smooth(1.6, 0.2, y));
      const line = 250 + (fbm(x * 0.01, z * 0.01, 2) - 0.5) * 80;
      if (y > line) c.lerp(snow, Math.min(1, (y - line) / 30) * (ny > 0.6 ? 1 : 0.45));
    };
    const lean = density < 0.6, cell = lean ? 16 : 12.5, terrain = buildTerrain({ size: [3000, 2400], res: [Math.round(3000 / cell), 2400 / cell], center: [-300, 0], heightAt, colorAt });
    // the valley floor and the river's banks in finer detail, the coarse ground sunk below it
    const patch = buildTerrain({ size: [900, 470], res: lean ? [168, 88] : [214, 112], center: [-198, 50], heightAt, colorAt, material: terrain.material });
    const coarse = terrainSampler(terrain), fine = terrainSampler(patch);
    const ground = (x, z) => fine(x, z) ?? coarse(x, z) ?? natural(x, z);
    {
      const p = terrain.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) if (terrainLocal(patch, p.getX(i), p.getZ(i)).inset > cell) p.setY(i, p.getY(i) - 14);
    }
    scene.add(terrain, patch);
    const ring = mountainRing({ inner: 1500, outer: 3900, peak: 760, snowLine: 330, rock: 0x7d7b80, grass: 0x4a6a3a, seed: 31, baseY: 30 });
    ring.position.x = -300;
    scene.add(ring);

    // --- the dam ------------------------------------------------------------------------------------
    // (u along the crest from the dam's middle, a metres to the valley's side, y up)
    const at = (u, a, y, o = []) => { const p = track.pointAt(track.wrapS(sDam + u), a, P); o[0] = p.x; o[1] = y; o[2] = p.z; return o; }, P = {};
    const face = (y) => { const h = TOP - y; return DAM.half + h * 0.1 + h * h * 0.0052; };
    const uvOf = (u, y) => [u / 60, y / 48];
    const concrete = () => addWorldDetail(new THREE.MeshStandardMaterial({ map: concreteTexture(rand), roughness: 0.9, side: THREE.DoubleSide }), { fine: [0.35, 0.3], macro: [0.018, 0.3], rough: 0.1, triplanar: true });
    const cMat = concrete(), pMat = cMat.clone();
    addWorldDetail(pMat, { fine: [0.35, 0.3], macro: [0.018, 0.3], rough: 0.1, triplanar: true });
    const mesh = (geo, mat, parent = scene, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m; };
    // the part that bursts: 8 courses of blocks between ragged edges, wider under the road than at the
    // top; everything beside and below stays
    const COURSES = 8, COLS = 12, yOf = (r) => mix(TOP - 0.4, SILL, r / COURSES), jit = Array.from({ length: (COURSES + 1) * (COLS + 1) }, () => [rand() - 0.5, rand() - 0.5]);
    const half = (r) => (r ? mix(41, 27, Math.pow(r / COURSES, 1.4)) : DAM.gap / 2);
    const knot = (r, c) => { // a corner of the blocks: [u, y]
      const [ju, jy] = jit[r * (COLS + 1) + c], w = half(r), f = (c / COLS) * 2 - 1, inner = c > 0 && c < COLS;
      return [B + f * w + (r === 0 ? 0 : ju * (inner ? 3.4 : 4.2)), yOf(r) + (r === 0 || r === COURSES || !inner ? 0 : jy * 3)];
    };
    const body = { pos: [], uv: [], idx: [] };
    const quad = (a, b, c, d) => { const n = body.pos.length / 3; for (const [p, t] of [a, b, c, d]) { body.pos.push(...p); body.uv.push(...t); } body.idx.push(n, n + 1, n + 2, n, n + 2, n + 3); };
    const vtx = (u, a, y, alt = null) => [at(u, a, y), alt || uvOf(u, y)];
    const END = 292, rows = [...Array.from({ length: COURSES + 1 }, (_, r) => yOf(r)), 20, 10, 0, -10], cuts = 24;
    for (let r = 0; r < rows.length - 1; r++) {
      const [y0, y1] = [rows[r], rows[r + 1]], notch = r < COURSES;
      for (const sd of [-1, 1]) {
        const e0 = notch ? knot(r, sd < 0 ? 0 : COLS)[0] : 0, e1 = notch ? knot(r + 1, sd < 0 ? 0 : COLS)[0] : 0;
        for (let k = 0; k < cuts; k++) {
          const u = (e, f) => mix(e, sd * END, f / cuts);
          quad(vtx(u(e0, k), face(y0), y0), vtx(u(e0, k + 1), face(y0), y0), vtx(u(e1, k + 1), face(y1), y1), vtx(u(e1, k), face(y1), y1));
          if (y0 > 60) quad(vtx(u(e0, k), -DAM.half, y0), vtx(u(e0, k + 1), -DAM.half, y0), vtx(u(e1, k + 1), -DAM.half, y1), vtx(u(e1, k), -DAM.half, y1));
          if (r === 0) quad(vtx(u(e0, k), -DAM.half, y0, [u(e0, k) / 60, 0]), vtx(u(e0, k + 1), -DAM.half, y0, [u(e0, k + 1) / 60, 0]), vtx(u(e0, k + 1), DAM.half, y0, [u(e0, k + 1) / 60, 0.5]), vtx(u(e0, k), DAM.half, y0, [u(e0, k) / 60, 0.5]));
        }
        // the broken edge, inside the wall until it goes
        if (notch) quad(vtx(e0, -DAM.half, y0, [0, y0 / 48]), vtx(e0, face(y0), y0, [0.6, y0 / 48]), vtx(e1, face(y1), y1, [0.6, y1 / 48]), vtx(e1, -DAM.half, y1, [0, y1 / 48]));
      }
    }
    for (let k = 0; k < COLS; k++) { const [a] = knot(COURSES, k), [b] = knot(COURSES, k + 1); quad(vtx(a, -DAM.half, SILL), vtx(b, -DAM.half, SILL), vtx(b, face(SILL), SILL), vtx(a, face(SILL), SILL)); }
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.Float32BufferAttribute(body.pos, 3));
    bg.setAttribute('uv', new THREE.Float32BufferAttribute(body.uv, 2));
    bg.setIndex(body.idx);
    bg.computeVertexNormals();
    mesh(bg, cMat);
    // the blocks: outer and inner half of the wall each
    const blocks = [], mid = track.pointAt(sMid, 0, {}), out = [mid.rx, mid.rz], mid0 = track.pointAt(sDam, 0, {}), out0 = [mid0.rx, mid0.rz];
    for (let r = 0; r < COURSES; r++) for (let c = 0; c < COLS; c++) for (const outer of [1, 0]) {
      const q = [knot(r, c), knot(r, c + 1), knot(r + 1, c + 1), knot(r + 1, c)];
      const depth = ([, y], o) => (o === 2 ? face(y) : o === 1 ? mix(-DAM.half, face(y), 0.5) : -DAM.half);
      const corner = (o) => q.map((k) => { const p = at(k[0], depth(k, o), k[1]), t = uvOf(k[0] + (o === 2 ? 0 : o * 9), k[1]); return [...p, ...t]; });
      const push = (outer ? 24 : 16) * (0.6 + rand() * 0.6), side = ((c + 0.5) / COLS - 0.5) * 16, rim = Math.min(c, COLS - 1 - c); // (blocks in from the edge)
      // the middle goes first, then the rest falls in after it, the edges bit by bit for most of a minute; the crest goes with the road
      blocks.push({ c: [...corner(outer ? 2 : 1), ...corner(outer ? 1 : 0)], late: r === 0 ? 0 : (rim > 1 ? 0.05 + Math.abs(c - 5.5) * 0.06 + rand() * 0.15 : rim ? 1.6 + rand() * 9 : 7 + rand() * 38) + (outer ? 0 : 0.12), v: [out[0] * push + side * mid.tx, 2 + rand() * 9 - r * 0.6, out[1] * push + side * mid.tz], w: [(rand() - 0.5) * 3, (rand() - 0.5) * 2, (rand() - 0.5) * 3] });
    }
    const plug = breakable(blocks, pMat, 'dam');
    scene.add(plug.mesh);

    // two slabs of the wall's face beside the hole come away and lean out over it
    const leaning = [-1, 1].map((sd) => {
      const u0 = B + sd * 43, u1 = B + sd * 59, Y = [89, 78, 66, 54, 44], g = new THREE.Group(), foot = at((u0 + u1) / 2, face(44) - 0.6, 44), q = [];
      const c = (u, y, d) => { const p = at(u, face(y) - d, y); return [p[0] - foot[0], p[1] - foot[1], p[2] - foot[2], ...uvOf(u, y)]; };
      for (let k = 0; k < 4; k++) { const w = (y) => (rand() - 0.5) * 3 + (y > 60 ? 0 : sd * 2), a = w(Y[k]), b = w(Y[k + 1]); q.push({ c: [c(u0 + a, Y[k], 0.6), c(u1 + a, Y[k], 0.6), c(u1 + b, Y[k + 1], 0.6), c(u0 + b, Y[k + 1], 0.6), c(u0 + a, Y[k], 7), c(u1 + a, Y[k], 7), c(u1 + b, Y[k + 1], 7), c(u0 + b, Y[k + 1], 7)], v: [0, 0, 0], w: [0, 0, 0] }); }
      g.add(breakable(q, cMat.clone(), 'lean').mesh); g.position.set(...foot); scene.add(g);
      const m = track.pointAt(track.wrapS(sMid + sd * 51), 0, {});
      return { g, axis: new THREE.Vector3(m.tx, 0, m.tz), a: sd < 0 ? 0.2 : 0.27, sd };
    });

    // the town's name in letters 15 m high beside where it will go
    for (const [word, u0] of [['STILL', -104], ['WATER', -20]]) {
      const rowsL = [84, 79, 74, 69].map((y) => Array.from({ length: 13 }, (_, i) => at(u0 + (i / 12) * 76, face(y) + 0.25, y))), g = ribbon(rowsL), e = g.attributes.aEdge, t = g.attributes.uv;
      for (let i = 0; i < e.count; i++) t.setXY(i, e.getX(i), 1 - e.getY(i));
      const m = mesh(g, new THREE.MeshStandardMaterial({ map: markText(letters(word)), transparent: true, roughness: 0.9, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }), scene, false);
      m.renderOrder = 1;
    }
    const cracks = crackMesh(rand, (u, y) => at(B + u, face(y) + 0.14, y));
    scene.add(cracks.mesh);

    // --- the lake -------------------------------------------------------------------------------------
    const lakeMat = waterMaterial({ sunDir, deep: 0x0f3f52, shallow: 0x2f7f86, skyTop: 0x2468c4, skyHorizon: 0xd4e6f2, sunColor: 0xfff0d0, spec: 7, ripple: 1.4 });
    lakeMat.uniforms.uDip = { value: 0 };
    lakeMat.vertexShader = lakeMat.vertexShader.replace('void main() {', 'attribute float aNear; uniform float uDip;\nvoid main() {').replace('vec4 wp = modelMatrix * vec4(position, 1.0);', 'vec4 wp = modelMatrix * vec4(position, 1.0); wp.y -= aNear * uDip;');
    const lakePos = [], lakeNear = [], lakeIdx = [], LA = [-13.4, -20, -28, -38, -52, -75, -120, -200, -340, -560, -900], LU = 46;
    LA.forEach((a, i) => { for (let j = 0; j <= LU; j++) {
      const f = (j / LU) * 2 - 1, u = B + Math.sign(f) * (Math.abs(f) * 60 + Math.pow(Math.abs(f), 2.2) * (f < 0 ? 390 : 130));
      const [x, , z] = at(u, a, 0);
      lakePos.push(x, 0, z); lakeNear.push(Math.exp(-(((u - B) / 36) ** 2) - ((a + 13.4) / 30) ** 2));
      if (i && j) { const k = (i - 1) * (LU + 1) + j - 1, m = k + LU + 1; lakeIdx.push(k, m, k + 1, k + 1, m, m + 1); }
    } });
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lakePos, 3));
    lg.setAttribute('aNear', new THREE.Float32BufferAttribute(lakeNear, 1));
    lg.setIndex(lakeIdx);
    lakeMat.side = THREE.DoubleSide;
    const lake = new THREE.Mesh(lg, lakeMat);
    lake.frustumCulled = false;
    scene.add(lake);

    // --- the river, the falls -------------------------------------------------------------------------
    const probe = {};
    const water = valleyWater({ sunDir, bed: (x, z) => {
      const h = ground(x, z), n = index.nearest(x, z, 1);
      return n.dist < hw + 2 && track.project(x, z, -1, probe) && Math.abs(probe.lateral) < hw + 2 ? Math.max(h, probe.y) : h;
    } });
    const fronts = [surf(), surf(), surf()], waves = newWaves();
    scene.add(water.mesh, ...fronts.map((f) => f.mesh));
    const falls = { jets: fallsMaterial({ thick: 1, speed: 26 }), first: fallsMaterial({ thick: 0.6, speed: 20 }), brooks: fallsMaterial({ thick: 0.42, speed: 9 }), storm: fallsMaterial({ thick: 0.85, mud: 0.12, speed: 20 }), leaks: fallsMaterial({ thick: 0.5, speed: 24 }), breach: fallsMaterial({ thick: 1, mud: 0.24, speed: 34 }), rapids: fallsMaterial({ thick: 1, mud: 0.5, speed: 20 }) };
    const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 2; scene.add(m); return m; };
    const nozzle = (u, y, v, floor, r0, r1, mat, up = 0) => { const p = at(u, face(y) - 0.5, y), q = track.pointAt(track.wrapS(sDam + u), 0, {}); return add(jet(p, [q.rx * v, up, q.rz * v], floor, r0, r1), mat); };
    const SLUICES = [-32, -16, 0, 16, 32];
    for (const u of SLUICES) nozzle(u, 30, 19, 0, 2.6, 5.6, u ? falls.jets : falls.first, 2);
    const leaks = [[-9, 71, 15], [3, 60, 18], [12, 66, 13], [-4, 50, 20], [16, 53, 15], [-15, 56, 14]].map(([u, y, v]) => nozzle(B + u * 1.4, y, v, 4, 0.25, 1.5, falls.leaks));
    // the breach: over the broken sill, down the face in one great sheet, along the ditch and away under the bridge's gap
    const torrent = (lift, wide) => {
      const line = [[-34, 73], [-20, 69], [-6, 63], [6, 57]];
      for (let y = 51; y > 6; y -= 5) line.push([face(y) + 3 + 5 * smooth(20, 45, y) * smooth(56, 45, y), y]);
      line.push([face(5) + 5, 5.6], [face(5) + 12, 4.6]);
      const n = line.length, rows = line.map(([a, y], i) => { const w = mix(27, 36, i / (n - 1)) * wide; return Array.from({ length: 15 }, (_, j) => { const f = (j / 7 - 1), hump = (1 - f * f) * lift; return at(B + f * w, a + hump * 0.7, y + hump * 0.5); }); });
      return add(ribbon(rows), falls.breach);
    };
    // (rapids) z and the water's height from the foot of the fall to the river
    const rapid = (lift) => ribbon(Array.from({ length: 26 }, (_, i) => { const z = -122 + i * 5.4, y = mix(7, 5.2, smooth(0, 25, i)) + Math.sin(i * 1.9) * 0.35 * lift; return Array.from({ length: 9 }, (_, j) => { const f = j / 4 - 1; return [MOAT(z) - f * 12.5 + (z > -20 ? (z + 20) * 1.2 : 0), y - 0.5 * f * f + lift * (1 - f * f), z]; }); }));
    const pour = [torrent(0, 1), torrent(5, 0.84), torrent(10, 0.56), add(rapid(0.6), falls.rapids), add(rapid(1.4), falls.rapids)];
    const base = at(B, 66, 0), foot = at(0, 74, 0), lip = at(B, 24, 0);
    const clouds = {
      first: spray([{ x: foot[0], y: -3, z: foot[2], r: 9, up: 8, n: Math.round(50 * density) + 20, size: 3 }], rand),
      sluice: spray(SLUICES.map((u) => { const p = at(u, 88, 0); return { x: p[0], y: 3, z: p[2], r: 9, up: 13, out: [out0[0] * 9, out0[1] * 9], n: Math.round(70 * density) + 20, size: 4 }; }), rand),
      breach: spray([{ x: base[0], y: 5, z: base[2], r: 26, up: 17, out: [out[0] * 5, out[1] * 5], n: Math.round(420 * density) + 80, size: 5 }, { x: base[0] + 8, y: 7, z: base[2] + 6, r: 24, up: 15, out: [15, 3], n: Math.round(170 * density) + 40, size: 4 }, { x: -606, y: 5, z: -55, r: 28, long: 0.4, up: 8, n: Math.round(90 * density) + 30, size: 3 }], rand, 0xece6da),
      ...Object.fromEntries([0, 1, 2].map((i) => ['wave' + i, spray([{ x: 0, y: 1, z: 0, r: 80, long: 0.14, up: 21, out: [15, 0], n: Math.round(330 * density) + 60, size: 6 }], rand, 0xf0eadd)])),
      blast: spray([{ x: lip[0], y: 62, z: lip[2], r: 32, up: 20, out: [out[0] * 26, out[1] * 26], n: Math.round(260 * density) + 60, size: 10 }], rand, 0xcfc8ba),
    };
    for (const c of Object.values(clouds)) scene.add(c.pts);

    // --- everything else ------------------------------------------------------------------------------
    const flood = { t2: -1, t3: -1, wet: 0 };
    const env = { B, sDam, waves, scene, track, index, rand, density, ground, field, at, face, fall: (rows, kind) => add(ribbon(rows), falls[kind]), sMid, mesh, concrete: cMat, bridge, crest, rails, banks, tunnels, shortcut, bed, high, farm, flood, level: (x, z) => level(flood, x, z), sunDir, envScene, breakable, SILL };
    const town = damTown(env);
    const life = damLife({ ...env, town }), hills = damHills({ ...env, town });

    // --- the race ---------------------------------------------------------------------------------------
    const sun = scene.children.find((o) => o.isDirectionalLight), hemi = scene.children.find((o) => o.isHemisphereLight), sky = scene.children.find((o) => o.material && o.material.uniforms && o.material.uniforms.uSunIntensity);
    const mood = moods();
    const state = { gloom: 0, storm: 0, tBreak: -1, tBridge: -1, world: null, warn: 0, laps: 3, heard: {} };
    const wet = { a: 0, b: 0, grip: 0.85, drag: 0, spray: [0.86, 0.9, 0.9], on: false };
    const south = { ...wet }, north = { ...wet }, drowned = { sc: bed, grip: 0.7, drag: 0.35, spray: [0.8, 0.82, 0.78], on: false }, mist = { a: 505, b: bridge.sLand + 12, grip: 0.9, drag: 0.03, spray: [0.95, 0.97, 1], on: false };
    const zones = [south, north, mist, drowned];
    // the low stretches, a point every few metres, to see which of it is under water right now
    const low = [[1330, 1720, south], [150, 520, north]].map(([a, b, zone]) => ({ zone, pts: Array.from({ length: Math.floor((b - a) / 6) }, (_, i) => { const p = track.pointAt(a + i * 6, 0, {}); return { s: a + i * 6, x: p.x, y: p.y, z: p.z }; }) }));
    const wash = () => {
      for (const { zone, pts } of low) {
        let a = null, b = 0, deep = 0;
        for (const p of pts) { const d = level(flood, p.x, p.z) - p.y; if (d > 0.04) { if (a === null) a = p.s; b = p.s; deep = Math.max(deep, d); } }
        zone.on = a !== null;
        if (zone.on) { zone.a = a; zone.b = b; zone.drag = Math.min(0.17, deep * 0.3); zone.grip = 1 - Math.min(0.25, deep * 0.45); }
      }
    };
    const reset = () => {
      Object.assign(flood, { t2: -1, t3: -1, wet: 0 });
      Object.assign(state, { gloom: 0, storm: 0, tBreak: -1, tBridge: -1, heard: {} });
      for (const z of zones) z.on = false;
      // (a flash of lightning only fades while there is lightning: none may be left over for lap 1)
      if (state.world && state.world.weather) Object.assign(state.world.weather, { flash: 0, flicker: 0 });
    };
    const amount = { first: 0.55, sluice: 0, breach: 0, wave0: 0, wave1: 0, wave2: 0, blast: 0 }, now = { flood, tb: -1, state, light: 1, lakeY: LAKE_Y, waves }, view = { scene, sky, sun, hemi, water: water.u, lake: lakeMat.uniforms };
    const run = (m, time, front, light) => { const u = m.uniforms; u.uTime.value = time; u.uFront.value = front; u.uLight.value = light; };
    // what is heard: the siren nearest to the player, the wall cracking before it goes and as more of it comes down,
    // the roar, the wave taking the two bridges. Each beat once, by its place in the story
    const say = (name, p, vol) => { if (state.world && state.world.sound) state.world.sound(name, { x: p.x ?? p[0], y: p.y ?? p[1], z: p.z ?? p[2], vol }); };
    const beat = (key, clock, every, until) => { const n = clock < 0 || clock > until ? -1 : Math.floor(clock / every); if (n === state.heard[key]) return false; state.heard[key] = n; return n >= 0; };
    const sounds = (tb, me) => {
      if (beat('siren', state.tBreak >= 0 ? state.tBreak : flood.t2, 6, state.tBreak >= 0 ? 17 : 23) && me) say('siren', env.sirens.reduce((a, b) => (Math.hypot(b.x - me.x, b.z - me.z) < Math.hypot(a.x - me.x, a.z - me.z) ? b : a)), 0.8);
      if (beat('leak', flood.t2 - 1.4, 9, 26) && tb < 0) say('crack', lip, 0.6);
      if (beat('going', state.tBreak, 0.9, 2.2)) say('crack', lip, 1);
      if (beat('burst', tb, 1e3, 1e3)) say('burst', lip, 1);
      if (beat('falling', tb - 3, 5.5, 42)) say('crack', lip, 0.8);
      if (beat('bridge', state.tBridge, 1e3, 1e3)) say('splash', at(0, 88, 6), 1);
      if (beat('covered', flood.t3 - (-156 - FROM) / WAVE_SPEED, 1e3, 1e3)) say('splash', [-150, 5, riverZ(-150)], 1);
    };
    let tick = 0;
    return {
      landmark: { s: [sMid], range: 60 }, // on the crest
      zones,
      deed: (v, time) => life.deed(v, time),
      onLap({ lap, laps, final, reset: fresh, world }) {
        state.world = world; state.laps = laps;
        if (fresh) { reset(); life.reset(); world.setShortcut(high, false); }
        if (lap >= 2 || final) {
          if (flood.t2 < 0) flood.t2 = 0;
          state.wetTo = final ? 1 : laps > 3 ? 0.7 + (0.3 * (lap - 2)) / Math.max(1, laps - 3) : 1;
          drowned.on = true;
          world.setShortcut(bed, false); world.setShortcut(high, true);
        }
        if (final) {
          // (the crest and the bridge fall when the story gets there, not at once)
          state.tBreak = 0; state.tBridge = -1;
          for (const j of jumps) j.due = false;
          return { title: 'THE DAM IS GOING', sub: 'RUN' };
        }
        return lap === 2 && !fresh ? { title: 'SLUICES OPEN', sub: 'THE RIVER IS RISING' } : null;
      },
      onDrop(jump, on) { if (on && jump === bridge) state.tBridge = 0; },
      update(dt, time, camera, focus) {
        if (flood.t2 >= 0) { flood.t2 += dt; flood.wet += Math.max(0, Math.min(dt * 0.09, state.wetTo - flood.wet)); }
        if (state.tBreak >= 0) {
          const was = state.tBreak;
          // (it holds as long as somebody is still on that stretch of the crest)
          if (was < 2.2 && was + dt >= 2.2) crest.due = !crest.on;
          state.tBreak = crest.on ? was + dt : Math.min(2.2, was + dt);
          if (state.tBreak > 2.2 && flood.t3 < 0) flood.t3 = 0;
          if (flood.t3 >= 0) flood.t3 += dt;
          // the wave takes the bridge as it gets there
          if (!bridge.on && !bridge.due && waveX(flood.t3) > DAM.footX - 20) bridge.due = true;
          if (state.tBridge >= 0) state.tBridge += dt;
        }
        const tb = state.tBreak < 0 ? -1 : state.tBreak - 2.2;
        plug.uT.value = Math.max(0, tb);
        cracks.grow.value = tb > 0 ? 0 : 0.16 + 0.44 * smooth(0, 30, flood.t2) + 0.4 * smooth(0, 2.2, state.tBreak);
        const burst = smooth(0, 1.4, tb), drain = tb < 0 ? 0 : 1 - Math.exp(-tb / 22);
        const lakeY = mix(LAKE_Y, DRAINED, drain);
        lake.position.y = lakeY; lakeMat.uniforms.uDip.value = burst * Math.max(0, lakeY - 69); lakeMat.uniforms.uTime.value = time;
        const W = water.u, light = 1 - 0.32 * state.gloom - 0.16 * state.storm;
        W.uTime.value = time; W.uF2.value = surgeX(flood.t2); W.uF3.value = waveX(flood.t3); W.uWet.value = flood.wet;
        runWaves(waves, flood.t3);
        run(falls.first, time, 999, light); run(falls.brooks, time, 999, light); run(falls.storm, time, flood.t2 >= 0 ? flood.t2 * 45 : -99, light);
        run(falls.jets, time, flood.t2 * 34, light); run(falls.leaks, time, flood.t2 > 1.4 ? flood.t2 * 14 - 20 : -99, light); run(falls.breach, time, tb > 0 ? tb * 46 : -99, light);
        run(falls.rapids, time, tb > 1.6 ? (tb - 1.6) * 30 : -99, light);
        for (const m of pour) m.visible = tb > 0;
        for (const l of leaning) l.g.quaternion.setFromAxisAngle(l.axis, tb > 0 ? -l.a * smooth(0, 1, 1 - Math.exp(-Math.max(0, tb - 0.5) / 2.2)) + 0.012 * Math.sin(time * 1.3 + l.sd) * smooth(2, 4, tb) : 0);
        for (const m of leaks) m.visible = flood.t2 > 1.4 && tb < 0.1;
        amount.sluice = smooth(1, 4, flood.t2); amount.breach = 0.62 * smooth(1, 3.5, tb);
        waves.forEach((w, i) => { amount['wave' + i] = Math.min(1, w.up); clouds['wave' + i].u.uAt.value.set(w.x - 8, w.y + 7 * w.up, w.z); });
        amount.blast = tb > 0 ? smooth(0, 0.25, tb) * smooth(3.2, 1.4, tb) : 0;
        for (const k in clouds) { const u = clouds[k].u; u.uTime.value = time; u.uAmt.value = amount[k]; u.uPx.value = innerHeight * 0.9; u.uColor.value.setScalar(light); }
        fronts.forEach((f, i) => { const w = waves[i], F = f.u; f.mesh.visible = w.up > 0.01; F.uTime.value = time; F.uX.value = w.x; F.uY.value = w.y; F.uZ.value = w.z; F.uUp.value = w.up; F.uLight.value = light * 0.85; });
        mist.on = flood.t2 > 2;
        sounds(tb, focus);

        // sun, cloud, storm
        state.gloom += ((flood.t2 >= 0 ? 1 : 0) - state.gloom) * Math.min(1, dt * 0.35);
        state.storm += ((state.tBreak >= 0 ? 1 : 0) - state.storm) * Math.min(1, dt * 0.45);
        mood(state.gloom, state.storm, view);
        // (one box of rain per player; it rains, with lightning, once the dam is going)
        for (const r of scene.children) if (r.isLineSegments && r.renderOrder === 4) { r.visible = state.storm > 0.05; r.material.opacity = 0.26 * state.storm; }
        if (state.world && state.world.weather) state.world.weather.cfg.lightning = state.storm > 0.7;

        if ((tick += dt) > 0.2) { tick = 0; wash(); }
        now.tb = tb; now.light = light; now.lakeY = lakeY;
        life.update(dt, time, camera, focus, now);
        hills.update(dt, time, focus, now);
        town.update(dt, time, now);
      },
    };
  },
};

// the light of the three laps: bright sun, thick cloud, storm. Mixed into sky, fog and lamps every frame
function moods() {
  const A = [
    { top: 0x2468c4, hor: 0xd4e6f2, cloud: 0xffffff, fog: 0xc6d8e4, dens: 0.00042, clouds: 0.55, sun: 1, hemi: 1, env: 1, disc: 14, glow: 0.7 },
    { top: 0x5f7f9c, hor: 0xc3ced4, cloud: 0xc8d0d6, fog: 0xb4c2c8, dens: 0.0006, clouds: 0.95, sun: 0.5, hemi: 0.95, env: 0.85, disc: 1.5, glow: 0.35 },
    { top: 0x36444f, hor: 0xa4a89f, cloud: 0x6d757a, fog: 0x929a98, dens: 0.00085, clouds: 1, sun: 0.26, hemi: 0.85, env: 0.66, disc: 0, glow: 0.12 },
  ].map((m) => { for (const k of ['top', 'hor', 'cloud', 'fog']) m[k] = new THREE.Color(m[k]); return m; });
  const num = (k, g, s) => mix(mix(A[0][k], A[1][k], g), A[2][k], s), col = (out, k, g, s) => out.copy(A[0][k]).lerp(A[1][k], g).lerp(A[2][k], s);
  let base = null;
  return (g, s, { scene, sky, sun, hemi, water, lake }) => {
    if (!base) base = { sun: sun.color.clone(), hemi: hemi.color.clone(), disc: 0 };
    if (sky) {
      const u = sky.material.uniforms;
      col(u.uTop.value, 'top', g, s); col(u.uHorizon.value, 'hor', g, s); col(u.uCloudColor.value, 'cloud', g, s);
      u.uClouds.value = num('clouds', g, s); u.uSunIntensity.value = num('disc', g, s); u.uGlow.value = num('glow', g, s);
      water.uSkyTop.value.copy(u.uTop.value); water.uSkyHorizon.value.copy(u.uHorizon.value);
      lake.uSkyTop.value.copy(u.uTop.value); lake.uSkyHorizon.value.copy(u.uHorizon.value);
    }
    lake.uSpec.value = 7 * (1 - g); water.uSunColor.value.copy(base.sun).multiplyScalar(1 - 0.9 * g);
    if (scene.fog) { col(scene.fog.color, 'fog', g, s); scene.fog.density = num('dens', g, s); }
    if (scene.background && scene.background.isColor) scene.background.copy(scene.fog.color);
    // (world.js sets these every frame just before the map's update)
    sun.intensity *= num('sun', g, s); hemi.intensity *= num('hemi', g, s); scene.environmentIntensity *= num('env', g, s);
  };
}

// faded painted letters for the dam's face
function letters(word) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = 1024; c.height = 208;
  g.font = '900 230px Bahnschrift, "Segoe UI", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(28,84,92,0.86)';
  g.fillText(word, 512, 114, 1010);
  g.globalCompositeOperation = 'destination-out'; // worn off here and there
  for (let k = 0; k < 90; k++) { g.fillStyle = `rgba(0,0,0,${0.1 + 0.25 * ((k * 7) % 5) / 5})`; g.fillRect((k * 379) % 1024, (k * 97) % 60, 2 + (k % 7), 60 + ((k * 53) % 150)); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// cracks across the part that will burst: jagged lines that run out from the middle as uGrow goes to 1
function crackMesh(rand, on) {
  const pos = [], when = [], grow = { value: 0 };
  const line = (u, y, a, len, w, t0) => {
    let t = t0;
    for (let k = 0; k < len; k++) {
      a += (rand() - 0.5) * 1.1;
      const L = 2.2 + rand() * 2, u1 = u + Math.cos(a) * L, y1 = y + Math.sin(a) * L * 0.9, n = [-Math.sin(a), Math.cos(a)], w0 = w * (1 - k / len) + 0.05, w1 = w * (1 - (k + 1) / len) + 0.05, t1 = t + 1 / 26;
      if (Math.abs(u1) > 38 || y1 > 90 || y1 < 34) return;
      const A = on(u + n[0] * w0, y + n[1] * w0), B = on(u - n[0] * w0, y - n[1] * w0), C = on(u1 + n[0] * w1, y1 + n[1] * w1), D = on(u1 - n[0] * w1, y1 - n[1] * w1);
      pos.push(...A, ...B, ...C, ...B, ...D, ...C); when.push(t, t, t1, t, t1, t1);
      if (rand() < 0.34) line(u1, y1, a + (rand() < 0.5 ? -1 : 1) * (0.6 + rand() * 0.6), Math.floor((len - k) * 0.7), w * 0.65, t1);
      u = u1; y = y1; t = t1;
    }
  };
  for (let k = 0; k < 9; k++) line(1, 64, (k / 9) * 6.283 + 0.3, 19, 0.55, 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aWhen', new THREE.Float32BufferAttribute(when, 1));
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: true, uniforms: { uGrow: grow }, polygonOffset: true, polygonOffsetFactor: -3,
    vertexShader: 'attribute float aWhen; varying float vW; void main() { vW = aWhen; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uGrow; varying float vW; void main() { if (vW > uGrow) discard; gl_FragColor = vec4(0.05, 0.05, 0.045, 0.9); }',
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.renderOrder = 1;
  return { mesh, grow };
}

// a dam's face, one tile = 60 x 48 m: lifts of concrete, joints between the blocks, streaks of lime and moss
function concreteTexture(rand) {
  const W = 1024, H = 1024, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#b9b5a9'; g.fillRect(0, 0, W, H);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 4; x++) { const l = 172 + rand() * 24; g.fillStyle = `rgb(${l},${l - 3},${l - 14})`; g.fillRect(x * 256, y * 64, 256, 64); }
  for (let k = 0; k < 170; k++) { // streaks running down from the lift lines
    const x = rand() * W, y = Math.floor(rand() * 16) * 64, h = 60 + rand() * 330, w = 3 + rand() * 16, s = rand(), grd = g.createLinearGradient(0, y, 0, y + h);
    const col = s < 0.45 ? '70,72,60' : s < 0.75 ? '226,224,214' : '92,104,64';
    grd.addColorStop(0, `rgba(${col},${0.16 + rand() * 0.2})`); grd.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = grd; g.fillRect(x, y, w, h);
    if (y + h > H) { g.save(); g.translate(0, -H); g.fillRect(x, y, w, h); g.restore(); }
  }
  g.fillStyle = 'rgba(62,60,52,0.5)';
  for (let y = 0; y < H; y += 64) g.fillRect(0, y, W, 2.5);
  for (let x = 0; x < W; x += 256) g.fillRect(x, 0, 4, H);
  g.fillStyle = 'rgba(240,238,228,0.35)';
  for (let y = 0; y < H; y += 64) g.fillRect(0, y + 3, W, 1.5);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
