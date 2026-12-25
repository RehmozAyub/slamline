// NEON CITY: night streets, glowing towers, neon signs and arches, wet reflective asphalt. The
// road spirals up a car park and jumps off its roof, curls up a neon half-pipe round the corner
// tower, and dives into a subway tunnel with a train running alongside. An elevated line runs
// over the east side, holo billboards flicker and steam rises from the manholes. On the final lap
// the power goes: a police helicopter's searchlight, a fallen crane and the way round it are what is left.
import * as THREE from 'three';
import { LAYOUTS } from './layouts.js';
import { rng, instanced, merge } from '../scenery.js';
import { addWorldDetail } from '../detail.js';
import { windowTextures, neonSignTexture, radialTexture, markText } from '../textures.js';
import { Train } from '../train.js';
import { Mood, Puffs, ease } from './moodShift.js';
import { every } from '../mapSounds.js';

const NEON = [0xff2d95, 0x19e3ff, 0xffd23f, 0x8a3cff, 0x3dff8a, 0xff6a2d];
const SIGNS = ['NEON', 'HOTEL', 'RAMEN', 'CLUB 88', 'ARCADE', 'TURBO', 'NITRO', 'KARAOKE', 'GARAGE', 'DINER', 'OPEN 24H', 'SUSHI'];
const HOLO = ['SLAMLINE', 'NITRO', 'TURBO', 'WRECK IT', 'BOOST', 'HYPERDRIVE'];

// Box with UVs scaled so a window tile covers 32 m x 64 m regardless of building size.
function buildingGeo(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(0, h / 2, 0);
  const uv = g.attributes.uv;
  // face order: +x, -x, +y, -y, +z, -z (4 verts each)
  const dims = [[d, h], [d, h], [0, 0], [0, 0], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    const [fw, fh] = dims[f];
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      if (fw === 0) uv.setXY(i, 0.01, 0.01);
      else uv.setXY(i, uv.getX(i) * (fw / 32), uv.getY(i) * (fh / 64));
    }
  }
  return g;
}

// A holo billboard: big glowing text with scan lines, scrolled and pulsed in update()
function holoTexture(text, color) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,0)'; g.fillRect(0, 0, 512, 256);
  g.font = 'italic 900 120px Bahnschrift, "Segoe UI", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = color; g.shadowBlur = 24;
  g.fillStyle = color;
  g.fillText(text, 256, 128, 480);
  g.globalCompositeOperation = 'destination-out';
  for (let y = 0; y < 256; y += 6) g.fillRect(0, y, 512, 2); // scan lines
  const t = markText(new THREE.CanvasTexture(c));
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// A searchlight's beam: 1 m long from its lamp at the origin along +z and 1 m in radius at its end (scale it), fading out
function beamMesh(color, strength) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(color).multiplyScalar(strength) } },
    vertexShader: /* glsl */ `varying float vZ; varying vec3 vN, vV; void main() { vZ = position.z; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }`,
    fragmentShader: /* glsl */ `uniform vec3 uColor; varying float vZ; varying vec3 vN, vV;
      void main() { gl_FragColor = vec4(uColor * pow(abs(dot(normalize(vN), normalize(vV))), 1.5) * (1.0 - 0.8 * vZ), 1.0); }`,
  });
  const m = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 28, 1, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2), mat);
  m.frustumCulled = false;
  return m;
}

// a crane's lattice, w metres square and standing len metres tall
function lattice(len, w) {
  const parts = [], n = Math.round(len / w), h = len / n, r = w / 2;
  const bar = (x, y, z, l, rx = 0, rz = 0) => parts.push(new THREE.BoxGeometry(0.16, l, 0.16).rotateX(rx).rotateZ(rz).translate(x, y, z));
  for (const x of [-r, r]) for (const z of [-r, r]) parts.push(new THREE.BoxGeometry(0.26, len, 0.26).translate(x, len / 2, z));
  for (let k = 0; k < n; k++) {
    const y = (k + 0.5) * h, a = Math.atan2(w, h) * (k % 2 ? 1 : -1), l = Math.hypot(w, h);
    for (const q of [-r, r]) { bar(0, y, q, l, 0, a); bar(q, y, 0, l, a); }
  }
  return merge(parts);
}

export default {
  id: 'city',
  name: 'NEON CITY',
  tagline: 'Midnight streets. Wet asphalt. Neon everywhere.',
  layout: LAYOUTS.city,
  exposure: 0.98,
  envIntensity: 1.0,
  bloom: { strength: 0.38, radius: 0.45, threshold: 1.05 },
  fog: { color: 0x150c26, density: 0.0016 },
  sky: {
    top: 0x03040c, horizon: 0x3a1548, bottom: 0x0a0812,
    sunDir: new THREE.Vector3(-0.4, 0.45, 0.6), sunColor: 0xcfe0ff, sunSize: 0.0009, sunIntensity: 10, glow: 0.25,
    stars: 1, horizonSharp: 0.35,
  },
  sun: { color: 0x8fa8ff, intensity: 0.9 },
  hemi: { sky: 0x6a5ab0, ground: 0x3a2040, intensity: 1.3 },
  smoke: [0.55, 0.5, 0.65],
  underglow: true,
  headlights: true,
  tunnels: { subway: { width: 9, band: '#ff2d95' } },
  trackStyle: {
    road: { base: '#222228', line: '#d8d8e0', edge: '#e0c040', lanes: 3, roughness: 0.55, metalness: 0.05, wet: true, envIntensity: 0.8, minRough: 0.2, wear: 1.3, oil: 6, patches: 3, seed: 33 }, // wet, worn city streets
    kerb: null,
    barrier: { type: 'wall', color: 0x5a5c66, height: 1.05, glow: [0xff2d95, 0x19e3ff], glowIntensity: 3 },
    embankment: null,
    shoulder: 0x2a2a30,
    shortcut: { color: 0x5e5e6c },
    rail: { glow: 0xff2d95, glowIntensity: 3.2, steel: 0x3a3c46, under: 0x16161c },
    accent: '#19e3ff',
  },

  build({ scene, track, index, density, envScene, shortcut, rails = [], banks = [], tunnels = [] }) {
    const gap = (s, side) => shortcut && shortcut.isGap(s, side);
    const rand = rng(7);
    const hw = track.halfWidth;
    const helix = rails.find((r) => r.kind === 'helix') || null;
    const bank = banks[0] || null;
    const subway = tunnels.find((t) => t.style === 'subway') || null;
    // where the road is below the street (the subway's ramps and tunnel)
    const below = (s) => track.y[Math.round(track.wrapS(s) / track.step) % track.n] < -0.4;
    // the corner tower the wall-ride curls round (inside the bend)
    let corner = null;
    if (bank) {
      const m = track.pointAt(bank.s0 + bank.span / 2, 0);
      const r = 1 / Math.max(1e-3, track.maxCurvatureAhead(bank.s0 + bank.span * 0.4, bank.span * 0.2));
      corner = { x: m.x - m.rx * bank.side * Math.min(r, 70), z: m.z - m.rz * bank.side * Math.min(r, 70) };
    }
    const carPark = helix ? { x: helix.centre[0], z: helix.centre[1], r: 46 } : null;
    // keep street furniture and towers off the set pieces (and out of the air off the roof jump)
    const flying = (r, s) => r.release && track.deltaS(r.s1, s) > 0 && track.deltaS(r.s1, s) < 170;
    const busy = (s) => rails.some((r) => r.inSpan(s, 30) || flying(r, s)) || (bank && bank.inSpan(s, 20)) || below(s);
    // the building site: its crane falls across the road between the ends of the last shortcut (the way round it)
    const detour = shortcut && shortcut.list.find((q) => q.a > 2300 && q.b < 3150);
    const site = detour ? (() => {
      const s0 = 2824, base = track.pointAt(s0, -(hw + 13)), tip = track.pointAt(s0 + 36, -1.5), len = Math.hypot(tip.x - base.x, tip.z - base.z);
      const d = [(tip.x - base.x) / len, (tip.z - base.z) / len]; // the way it falls
      let j = [d[1], -d[0]]; // its jib lies square to that, on over the left side of the road
      if (j[0] * tip.rx + j[1] * tip.rz > 0) j = [-j[0], -j[1]];
      return { s0, s1: s0 + 60, base, tip, len, d, j };
    })() : null;
    const inSite = (x, z, m) => site && Math.hypot(x - site.base.x, z - site.base.z) < 17 + m;
    const clearOf = (x, z, m) => !(carPark && Math.hypot(x - carPark.x, z - carPark.z) < carPark.r + m) && !(corner && Math.hypot(x - corner.x, z - corner.z) < 38 + m);

    // the street: one big plane, with a hole where the road dips into the subway trench
    let trench = null;
    const shape = new THREE.Shape([[-3000, 3000], [3000, 3000], [3000, -3000], [-3000, -3000]].map(([x, y]) => new THREE.Vector2(x, y)));
    if (subway) {
      let s0 = subway.a, s1 = subway.b;
      while (below(s0 - 4)) s0 -= 4;
      while (below(s1 + 4)) s1 += 4;
      const edge = [], P = {};
      for (let s = s0 - 6; s <= s1 + 6; s += 4) { track.pointAt(s, -(hw + 2.6), P); edge.push(new THREE.Vector2(P.x, -P.z)); }
      for (let s = s1 + 6; s >= s0 - 6; s -= 4) { track.pointAt(s, hw + 2.6, P); edge.push(new THREE.Vector2(P.x, -P.z)); }
      shape.holes.push(new THREE.Path(edge));
      trench = [s0, s1];
    }
    const ground = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), addWorldDetail(new THREE.MeshStandardMaterial({ color: 0x121218, roughness: 0.55, metalness: 0.3 }), { fine: [0.5, 0.5], macro: [0.02, 0.4], rough: 0.3 }));
    ground.position.y = -0.08;
    ground.receiveShadow = true;
    scene.add(ground);

    // towers
    const warm = windowTextures({ lit: ['#ffcf8a', '#ffe2b8', '#ffffff'], litChance: 0.4, seedValue: 3 });
    const cool = windowTextures({ lit: ['#8fd8ff', '#c8a8ff', '#ffffff'], litChance: 0.35, wall: '#141824', seedValue: 9 });
    const mats = [warm, cool].map((t) => new THREE.MeshStandardMaterial({
      map: t.map, emissiveMap: t.emissive, emissive: 0xffffff, emissiveIntensity: 1.1, roughness: 0.35, metalness: 0.5,
    }));
    const protos = [[30, 70, 30], [40, 120, 34], [24, 46, 24], [52, 36, 44], [22, 170, 22], [36, 90, 60]];
    const buckets = protos.map(() => [[], []]);
    const tops = [];
    const signSpots = [];
    const cell = 64;
    for (let gx = -1500; gx <= 1500; gx += cell) {
      for (let gz = -1300; gz <= 1300; gz += cell) {
        if (rand() < 0.12) continue;
        const pi = Math.floor(rand() * protos.length);
        const [w, h, d] = protos[pi];
        const x = gx + (rand() - 0.5) * 14, z = gz + (rand() - 0.5) * 14;
        const n = index.nearest(x, z, 3);
        const foot = Math.hypot(w, d) / 2;
        if (n.dist < hw + 10 + foot || !clearOf(x, z, foot)) continue;
        const centre = Math.hypot(x, z);
        const hs = (0.6 + rand() * 0.8) * (centre < 700 ? 1.3 : 0.8);
        const ry = (Math.floor(rand() * 4) * Math.PI) / 2;
        const mat = rand() < 0.5 ? 0 : 1;
        if (inSite(x, z, foot)) continue;
        buckets[pi][mat].push({ x, y: -0.1, z, ry, sx: 1, sy: hs, sz: 1 });
        if (h * hs > 90) tops.push({ x, y: h * hs + 1, z, s: 1 });
        if (n.dist < hw + 70 + foot && signSpots.length < 70 * density + 10) signSpots.push({ x, z, w, d, h: h * hs, ry, n });
      }
    }
    protos.forEach(([w, h, d], pi) => {
      const geo = buildingGeo(w, h, d);
      for (let m = 0; m < 2; m++) if (buckets[pi][m].length) scene.add(instanced(geo, mats[m], buckets[pi][m], { cast: false, receive: false }));
    });

    // blinking aircraft lights on the tallest towers
    const beaconMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff2020).multiplyScalar(6) });
    if (tops.length) scene.add(instanced(new THREE.SphereGeometry(0.9, 8, 6), beaconMat, tops, { cast: false }));

    // neon signs on facades facing the track
    const signMeshes = [];
    for (const sp of signSpots) {
      const text = SIGNS[Math.floor(rand() * SIGNS.length)];
      const col = NEON[Math.floor(rand() * NEON.length)];
      const tex = neonSignTexture(text, '#' + new THREE.Color(col).getHexString());
      const mat = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(0xffffff).multiplyScalar(2.2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
      const w = 16 + rand() * 10;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.31), mat);
      // face the nearest track point
      const tx = track.x[sp.n.idx], tz = track.z[sp.n.idx];
      const ang = Math.atan2(tx - sp.x, tz - sp.z);
      const r = Math.max(sp.w, sp.d) / 2 + 0.8;
      sign.position.set(sp.x + Math.sin(ang) * r, 12 + rand() * Math.min(30, sp.h - 18), sp.z + Math.cos(ang) * r);
      sign.rotation.y = ang;
      sign.userData.flicker = rand() < 0.2;
      sign.userData.base = 2.2;
      signMeshes.push(sign);
      scene.add(sign);
    }

    // street lights + fake light pools on the wet road
    const poles = [], heads = [], pools = [];
    let side = 1;
    for (let s = 20; s < track.length; s += 38) {
      side = -side;
      if (gap(s, side) || busy(s) || (site && side < 0 && s > site.s0 - 8 && s < site.s1)) continue;
      const p = track.pointAt(s, side * (hw + 2.2));
      poles.push({ x: p.x, y: 4.5, z: p.z, s: 1 });
      const arm = track.pointAt(s, side * (hw - 0.2));
      heads.push({ x: arm.x, y: 8.8, z: arm.z, ry: p.heading });
      const pool = track.pointAt(s, side * (hw - 2.5));
      pools.push({ x: pool.x, y: 0.05, z: pool.z, ry: p.heading });
    }
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x2a2c33, roughness: 0.5, metalness: 0.7 });
    scene.add(instanced(new THREE.CylinderGeometry(0.15, 0.22, 9, 8), poleMat, poles));
    const headMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc48a).multiplyScalar(3.5) });
    scene.add(instanced(new THREE.BoxGeometry(4.8, 0.25, 0.6), headMat, heads, { cast: false }));
    const poolMat = new THREE.MeshBasicMaterial({ map: radialTexture('rgba(255,190,120,0.35)', 'rgba(255,160,90,0)'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const poolMesh = instanced(new THREE.PlaneGeometry(16, 22).rotateX(-Math.PI / 2), poolMat, pools, { cast: false });
    poolMesh.renderOrder = 1;
    scene.add(poolMesh);

    // neon arches over the road
    const arches = [], archS = [];
    for (let k = 0; k < 11; k++) {
      const s = (k + 0.5) * (track.length / 11);
      if (gap(s, 1) || gap(s, -1) || busy(s)) continue;
      archS.push(s);
      const p = track.pointAt(s, 0);
      const col = NEON[k % 2 ? 0 : 1];
      const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(5) });
      const g = new THREE.Group();
      const span = track.width + 3;
      const beam = new THREE.Mesh(new THREE.BoxGeometry(span, 0.35, 0.35), m);
      beam.position.y = 9;
      g.add(beam);
      for (const sx of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.35, 9, 0.35), m);
        post.position.set((sx * span) / 2, 4.5, 0);
        g.add(post);
      }
      g.position.set(p.x, p.y, p.z);
      g.rotation.y = p.heading;
      g.userData.mat = m;
      g.userData.col = new THREE.Color(col);
      arches.push(g);
      scene.add(g);
    }

    const concrete = addWorldDetail(new THREE.MeshStandardMaterial({ color: 0x4a4a52, roughness: 0.85, side: THREE.DoubleSide }), { fine: [0.6, 0.4], macro: [0.03, 0.3], rough: 0.1, triplanar: true });
    const steel = new THREE.MeshStandardMaterial({ color: 0x2e3038, roughness: 0.45, metalness: 0.7 });
    const powered = [headMat, poolMat]; // the lamps that go out in the power cut (the barriers' neon runs on batteries)
    const neonMat = (c, k = 3.2) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }); powered.push(m); return m; };
    const ribbonAlong = (s0, s1, lat0, lat1, h0, h1, mat, stepS = 3) => {
      // a strip along the road between (lat0, h0) and (lat1, h1), heights above the road
      const pos = [], idx = [];
      let n = 0;
      const P = {};
      for (let s = s0; s <= s1 + 1e-6; s += stepS, n++) {
        for (const [lat, h] of [[lat0, h0], [lat1, h1]]) { track.pointAt(s, lat, P); pos.push(P.x, P.y + (typeof h === 'function' ? h(P.y) : h), P.z); }
        if (s + stepS <= s1 + 1e-6) { const p = n * 2; idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat);
      m.receiveShadow = true;
      scene.add(m);
      return m;
    };
    const trains = [];

    // --- the subway: trench walls down the ramps, pillars and a train beside the road ----------
    if (subway && trench) {
      const [s0, s1] = trench;
      // trench walls from the road up to the street, with a lit parapet
      const toStreet = (y) => -y + 0.9;
      for (const sd of [-1, 1]) {
        ribbonAlong(s0 - 6, subway.a + 2, sd * (hw + 2.4), sd * (hw + 2.4), -0.2, toStreet, concrete);
        ribbonAlong(subway.b - 2, s1 + 6, sd * (hw + 2.4), sd * (hw + 2.4), -0.2, toStreet, concrete);
        ribbonAlong(s0 - 6, subway.a + 2, sd * (hw + 2.4), sd * (hw + 2.9), toStreet, toStreet, neonMat(sd < 0 ? 0xff2d95 : 0x19e3ff, 2.4));
        ribbonAlong(subway.b - 2, s1 + 6, sd * (hw + 2.4), sd * (hw + 2.9), toStreet, toStreet, neonMat(sd < 0 ? 0xff2d95 : 0x19e3ff, 2.4));
      }
      // a row of pillars between the road and the train bay, a platform edge and the rails
      const pillars = [], P = {};
      for (let s = subway.a + 6; s < subway.b - 4; s += 9) { track.pointAt(s, hw + 3, P); pillars.push({ x: P.x, y: P.y, z: P.z, ry: P.heading }); }
      scene.add(instanced(new THREE.BoxGeometry(0.9, 7, 0.9).translate(0, 3.5, 0), concrete, pillars));
      ribbonAlong(subway.a + 2, subway.b - 2, hw + 6.5, hw + 6.5, 0.4, 0.4, steel, 2);
      ribbonAlong(subway.a + 2, subway.b - 2, hw + 8.0, hw + 8.0, 0.4, 0.4, steel, 2);
      const bayPts = [];
      for (let s = subway.a + 2; s <= subway.b - 2; s += 6) { track.pointAt(s, hw + 7.2, P); bayPts.push([P.x, P.z]); }
      const sub = new Train({ points: bayPts, cars: 2, speed: 22, accel: 4, dwell: 2, carLen: 16, locoLen: 16, offset: rand() * 20 });
      const carGeo = new THREE.BoxGeometry(3.0, 3.4, 15.6).translate(0, 2.2, 0);
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0xc8ccd4, roughness: 0.35, metalness: 0.6, emissive: 0x101820 });
      const meshes = sub.units.map(() => {
        const m = new THREE.Mesh(carGeo, bodyMat);
        const win = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.8, 13), neonMat(0xfff2d0, 2.2));
        win.position.y = 2.8;
        m.add(win);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.06, 0.18, 15.6), neonMat(0xff2d95, 3));
        stripe.position.y = 1.4;
        m.add(stripe);
        scene.add(m);
        return m;
      });
      trains.push({ train: sub, meshes, y: track.pointAt((subway.a + subway.b) / 2, 0).y + 0.4 });
    }

    // --- the car park round the helix: a lit concrete frame on pillars, a core and a P sign -----
    if (helix && carPark) {
      const g = new THREE.Group();
      const R = 38, n = 18;
      // nothing of the frame may stand in the road's way in or out (along the road line)
      const E = track.pointAt(helix.s0, 0);
      const inRoad = (lx, lz) => Math.abs((carPark.x + lx - E.x) * E.rx + (carPark.z + lz - E.z) * E.rz) < hw + 3;
      const pillars = [];
      for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2, x = Math.cos(a) * R, z = Math.sin(a) * R; if (!inRoad(x, z)) pillars.push({ x, y: 0, z }); }
      g.add(instanced(new THREE.BoxGeometry(1.4, helix.height + 2.5, 1.4).translate(0, (helix.height + 2.5) / 2, 0), concrete, pillars));
      // a floor ring halfway up and neon round each level
      const ring = new THREE.Mesh(new THREE.RingGeometry(35.6, 40, 72).rotateX(-Math.PI / 2), concrete);
      ring.position.y = helix.height / 2 - 0.4;
      g.add(ring);
      for (const [h, c] of [[helix.height / 2 - 0.5, 0x19e3ff], [helix.height + 3.2, 0xff2d95]]) {
        // the ring in arcs, broken where the road runs through
        let arc = [];
        const flush = () => { if (arc.length > 2) { const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arc), arc.length * 2, 0.16, 6, false), neonMat(c, 4)); tube.position.y = h; g.add(tube); } arc = []; };
        for (let k = 0; k <= 96; k++) {
          const a = (k / 96) * Math.PI * 2, x = Math.cos(a) * 40.1, z = Math.sin(a) * 40.1;
          if (inRoad(x, z)) flush(); else arc.push(new THREE.Vector3(x, 0, z));
        }
        flush();
      }
      const core = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, helix.height + 6, 24), concrete);
      core.position.y = (helix.height + 6) / 2;
      g.add(core);
      const pTex = holoTexture('P', '#3fb8ff');
      for (let k = 0; k < 4; k++) {
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(9, 4.5), new THREE.MeshBasicMaterial({ map: pTex, color: new THREE.Color(0xffffff).multiplyScalar(2.5), transparent: true, depthWrite: false, side: THREE.DoubleSide }));
        powered.push(sign.material);
        const a = (k / 4) * Math.PI * 2;
        sign.position.set(Math.sin(a) * 11.2, helix.height + 2, Math.cos(a) * 11.2);
        sign.rotation.y = a;
        g.add(sign);
      }
      g.position.set(carPark.x, track.pointAt(helix.s0, 0).y, carPark.z);
      g.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
      scene.add(g);
      // a ROOF JUMP sign at the edge of the roof, facing the cars coming up
      const edge = helix.pose(helix.length - 1, 0);
      const jumpSign = new THREE.Mesh(new THREE.PlaneGeometry(14, 2.4), new THREE.MeshBasicMaterial({ map: holoTexture('ROOF JUMP', '#ffd23f'), color: new THREE.Color(0xffffff).multiplyScalar(2), transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      jumpSign.position.set(edge.x, edge.y + 5.5, edge.z);
      jumpSign.rotation.y = Math.atan2(edge.tx, edge.tz) + Math.PI;
      scene.add(jumpSign);
      // under the roof's edge the road ends in the car park's end wall (driving back up the road
      // the wrong way, this is what you hit: session.js railEnd)
      const W = track.pointAt(helix.s1 - 1.6, 0), ground = track.pointAt(helix.s1, 0).y, top = edge.y - 0.4 - ground;
      const end = new THREE.Group();
      end.add(new THREE.Mesh(new THREE.BoxGeometry(2 * hw + 4, top, 3.2).translate(0, top / 2, 0), concrete));
      for (const y of [1.1, top - 0.8]) {
        const strip = new THREE.Mesh(new THREE.BoxGeometry(2 * hw + 4, 0.22, 0.1), neonMat(0xff2d95, 4));
        strip.position.set(0, y, 1.66);
        end.add(strip);
      }
      end.position.set(W.x, ground - 0.05, W.z);
      end.rotation.y = W.heading;
      end.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
      scene.add(end);
    }

    // --- the corner tower the wall-ride wraps round -----------------------------------------
    const holos = [];
    if (corner) {
      const tower = new THREE.Mesh(buildingGeo(44, 190, 44), mats[1]);
      tower.position.set(corner.x, -0.1, corner.z);
      scene.add(tower);
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.6, 188, 0.6), neonMat(k % 2 ? 0x19e3ff : 0xff2d95, 4));
        strip.position.set(corner.x + Math.cos(a) * 31, 94, corner.z + Math.sin(a) * 31);
        scene.add(strip);
      }
      const tex = holoTexture('WALL RIDE', '#19e3ff');
      const m = new THREE.Mesh(new THREE.PlaneGeometry(40, 20), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(0xffffff).multiplyScalar(2.2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      const p = track.pointAt(bank.s0 - 30, 0);
      m.position.set(corner.x, 46, corner.z);
      m.rotation.y = Math.atan2(p.x - corner.x, p.z - corner.z);
      scene.add(m);
      holos.push({ mesh: m, tex, ph: 0 });
    }

    // --- an elevated line over the east side: portal frames, a deck, and a train on it ---------
    let el = null;
    {
      // the longest straight that's free of set pieces and shortcuts
      let best = null;
      for (let s = 0; s < track.length; s += 10) {
        let len = 0;
        while (len < 500 && track.maxCurvatureAhead(s + len, 10) < 0.002 && !busy(s + len) && !(shortcut && (shortcut.isGap(s + len, 1) || shortcut.isGap(s + len, -1)))) len += 10;
        if (!best || len > best.len) best = { s, len };
      }
      if (best) best = { s: best.s + 20, len: best.len - 40 }; // clear of the bends at both ends
      if (best && best.len > 160) {
        const H = 15, P = {};
        const frames = [];
        for (let s = best.s; s <= best.s + best.len; s += 32) {
          for (const sd of [-1, 1]) { track.pointAt(s, sd * (hw + 3), P); frames.push({ x: P.x, y: P.y, z: P.z, ry: P.heading }); }
        }
        scene.add(instanced(new THREE.BoxGeometry(1.2, H, 1.2).translate(0, H / 2, 0), steel, frames));
        for (let s = best.s; s <= best.s + best.len; s += 32) {
          const p = track.pointAt(s, 0);
          const beam = new THREE.Mesh(new THREE.BoxGeometry(track.width + 7, 1.2, 1.4), steel);
          beam.position.set(p.x, p.y + H - 0.6, p.z);
          beam.rotation.y = p.heading;
          beam.castShadow = true;
          scene.add(beam);
        }
        ribbonAlong(best.s - 4, best.s + best.len + 4, -4.5, 4.5, H, H, concrete, 4);
        ribbonAlong(best.s - 4, best.s + best.len + 4, -4.6, -4.4, H - 0.7, H - 0.7, neonMat(0x8a3cff, 4), 4);
        ribbonAlong(best.s - 4, best.s + best.len + 4, 4.4, 4.6, H - 0.7, H - 0.7, neonMat(0x8a3cff, 4), 4);
        const pts = [];
        for (let s = best.s; s <= best.s + best.len; s += 8) { track.pointAt(s, 0, P); pts.push([P.x, P.z]); }
        const tr = new Train({ points: pts, cars: 2, speed: 24, accel: 4, dwell: 3, carLen: 15, locoLen: 15, offset: rand() * 30 });
        const carGeo = new THREE.BoxGeometry(3.0, 3.2, 14.6).translate(0, H + 2, 0);
        const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2a2a34, roughness: 0.4, metalness: 0.6 });
        const meshes = tr.units.map((u, i) => {
          const m = new THREE.Mesh(carGeo, bodyMat);
          const win = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.7, 12.6), neonMat(i % 2 ? 0x19e3ff : 0xffd23f, 2.6));
          win.position.y = H + 2.6;
          m.add(win);
          scene.add(m);
          return m;
        });
        el = { train: tr, meshes, y: track.pointAt(best.s, 0).y };
        trains.push(el);
      }
    }

    // --- holo billboards facing the road, and steam from the manholes ---------------------------
    const P2 = {};
    for (let k = 0; k < 6; k++) {
      const s = ((k + 0.25) / 6) * track.length;
      if (busy(s)) continue;
      const sd = k % 2 ? 1 : -1;
      track.pointAt(s, sd * (hw + 26), P2);
      if (!clearOf(P2.x, P2.z, 10) || index.nearest(P2.x, P2.z, 2).dist < hw + 18) continue;
      const col = '#' + new THREE.Color(NEON[k % NEON.length]).getHexString();
      const tex = holoTexture(HOLO[k % HOLO.length], col);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(30, 15), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(0xffffff).multiplyScalar(2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      const back = track.pointAt(s - 80, 0);
      m.position.set(P2.x, 14, P2.z);
      m.rotation.y = Math.atan2(back.x - P2.x, back.z - P2.z);
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.8, 7, 0.8).translate(0, 3.5, 0), steel);
      pole.position.set(P2.x, 0, P2.z);
      scene.add(m, pole);
      holos.push({ mesh: m, tex, ph: k * 1.7 });
    }
    const steamTex = radialTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)', 64);
    const vents = [];
    for (let s = 60; s < track.length; s += 210) {
      if (busy(s)) continue;
      const p = track.pointAt(s, (rand() < 0.5 ? -1 : 1) * (hw - 3));
      for (let k = 0; k < 7; k++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamTex, color: 0x9a8ab0, transparent: true, opacity: 0.25, depthWrite: false }));
        sp.userData = { x: p.x, y: p.y, z: p.z, t: k / 7 };
        scene.add(sp);
        vents.push(sp);
      }
    }

    // env map: neon blocks around the horizon so paint and wet road reflect colour
    for (let i = 0; i < 18; i++) {
      const a = (i / 26) * Math.PI * 2;
      const col = NEON[i % NEON.length];
      const b = new THREE.Mesh(new THREE.BoxGeometry(18 + rand() * 20, 6 + rand() * 30, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(0.9) }));
      b.position.set(Math.cos(a) * 150, 5 + rand() * 40, Math.sin(a) * 150);
      b.lookAt(0, b.position.y, 0);
      envScene.add(b);
    }
    for (let i = 0; i < 40; i++) {
      const a = rand() * Math.PI * 2;
      const b = new THREE.Mesh(new THREE.BoxGeometry(30, 60 + rand() * 120, 30), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x1a1830).multiplyScalar(1) }));
      b.position.set(Math.cos(a) * 250, 0, Math.sin(a) * 250);
      envScene.add(b);
    }

    // --- the final lap: a power cut ------------------------------------------------------------
    const mood = new Mood({
      sky: { top: 0x02040c, horizon: 0x1a2644, bottom: 0x05060c, stars: 2.6, glow: 0.4 },
      fog: { color: 0x080c18, density: 0.0013 }, hemi: { sky: 0x5a78b8, ground: 0x242a3c, k: 1.05 }, sun: { color: 0xa8c0ff, k: 1.5 }, env: 0.4,
    }, 3);
    for (const s of signMeshes) powered.push(s.material);
    for (const m of powered) mood.add(m, 'color', m.color.clone().multiplyScalar(0.03));
    let power = 1, stopped = 0; // power: 1 on - 0 out; stopped: how long the trains have stood still
    // what is left of the power at t seconds into the cut: it stutters, then it is gone
    const failing = (t) => (t > 2.4 ? 0 : t > 1.9 ? 0.5 : t > 1.5 ? 0.05 : t > 1.1 ? 0.8 : t > 0.8 ? 0.1 : t > 0.35 ? 0.9 : 0.3);
    let cut = -1;

    // the helicopter: ahead of the player, high over the road, its searchlight on them
    const heli = new THREE.Group(), rotor = new THREE.Mesh(new THREE.BoxGeometry(11, 0.08, 0.4), steel), H = { s: 0, idx: -1, x: 0, y: 0, z: 0, tx: 0, tz: 0, ty: 0, q: {} };
    const police = new THREE.MeshStandardMaterial({ color: 0x1c2a4c, roughness: 0.4, metalness: 0.5 }), white = new THREE.MeshStandardMaterial({ color: 0xdfe6f0, roughness: 0.5 });
    const part = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); heli.add(m); return m; };
    part(new THREE.SphereGeometry(1, 14, 10).scale(1.5, 1.5, 2.8), police, 0, 0, 0);
    part(new THREE.BoxGeometry(3.06, 0.5, 2.6), white, 0, -0.1, -0.2);
    part(new THREE.CylinderGeometry(0.25, 0.55, 6, 8).rotateX(-Math.PI / 2), police, 0, 0.35, -5);
    part(new THREE.BoxGeometry(0.2, 2, 1.1), white, 0, 1, -7.8);
    for (const x of [-1.2, 1.2]) part(new THREE.BoxGeometry(0.16, 0.16, 4.4), steel, x, -1.9, 0.2);
    rotor.position.y = 1.9;
    heli.add(rotor);
    const blue = new THREE.MeshBasicMaterial({ color: 0x000000 }), red = new THREE.MeshBasicMaterial({ color: 0x000000 });
    part(new THREE.SphereGeometry(0.4, 8, 6), blue, -1.1, -1.5, 1);
    part(new THREE.SphereGeometry(0.4, 8, 6), red, 1.1, -1.5, 1);
    const beam = beamMesh(0xdce8ff, 0.34), spot = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: radialTexture('rgba(225,235,255,0.75)', 'rgba(200,220,255,0)'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    spot.renderOrder = 1;
    // more of them far off over the roofs, and searchlights from the ground
    const sweeps = Array.from({ length: 5 }, (_, k) => { const m = beamMesh(0x9fb8ff, 0.22); m.position.set(Math.cos(k * 1.3) * 620, 0, Math.sin(k * 1.3) * 560); m.scale.set(26, 26, 620); return m; });
    const night = [heli, beam, spot, ...sweeps];
    scene.add(...night);

    // the crane: standing over its site until then, afterwards across the left two lanes
    const blocks = [], crane = new THREE.Group(), TOP = -1;
    let fallen = -1; // seconds since it began to fall
    const amber = new THREE.MeshBasicMaterial({ color: 0x000000 });
    let dust = null, flares = null;
    if (site) {
      const yellow = new THREE.MeshStandardMaterial({ color: 0xf2b21a, emissive: 0x4a2c00, roughness: 0.6 });
      const mast = new THREE.Mesh(lattice(site.len, 2.2), yellow);
      const side = Math.sign(site.j[0] * site.d[1] - site.j[1] * site.d[0]) || 1; // the jib along +x or -x of the group
      const jib = new THREE.Mesh(lattice(32, 1.7).rotateZ(-side * Math.PI / 2), yellow);
      jib.position.y = site.len + TOP;
      const back = new THREE.Mesh(new THREE.BoxGeometry(4, 1.2, 1.4), yellow), weight = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.2, 1.8), concrete);
      back.position.set(-side * 2.6, site.len + TOP, 0); weight.position.set(-side * 3.6, site.len + TOP - 0.6, 0);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(2, 2.2, 2), white);
      cab.position.set(side * 2, site.len + TOP - 2.2, 0);
      crane.add(mast, jib, back, weight, cab);
      for (const [x, y] of [[0, site.len + 0.6], [side * 31, site.len + TOP + 1.4], [side * 12, site.len + TOP + 1.4], [0, site.len * 0.45], [0, site.len * 0.72]]) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), amber); l.position.set(x, y, y > site.len * 0.8 ? 0 : -1.5); crane.add(l); }
      crane.traverse((o) => { o.castShadow = true; });
      crane.position.set(site.base.x, 0, site.base.z);
      crane.rotation.order = 'YXZ';
      crane.rotation.y = Math.atan2(site.d[0], site.d[1]);
      scene.add(crane);
      const block = new THREE.Mesh(new THREE.BoxGeometry(7, 1.6, 7), concrete);
      block.position.set(site.base.x, 0.8, site.base.z);
      block.rotation.y = crane.rotation.y;
      scene.add(block);
      // where it lies: a row of rocks as far as the cars are concerned (hazards.js)
      const Q = {}, put = (x, z) => { track.project(x, z, -1, Q); if (Math.abs(Q.lateral) < hw + 1) blocks.push({ kind: 'rock', label: 'CRANED', s: Q.s, lat: Q.lateral, x, y: 0, z, r: 1.4, active: false }); };
      for (let u = 14; u < site.len - 1; u += 2.4) put(site.base.x + site.d[0] * u, site.base.z + site.d[1] * u);
      for (let u = -3.6; u < 14; u += 2.4) put(site.tip.x - site.d[0] + site.j[0] * u, site.tip.z - site.d[1] + site.j[1] * u);
      dust = new Puffs(scene, 90, { color: 0x6a6a78 });
      // flares on the road, leading over to the open lane
      flares = new Puffs(scene, 10, { color: 0xff5a2a, additive: true });
      for (let k = 0; k < 10; k++) { const p = track.pointAt(site.s0 - 62 + k * 7, -hw + 1 + k * 1.05); flares.put(k, p.x, p.y + 0.3, p.z, 4, 1, 1.7); }
      flares.done();
    }
    // the sign over the way round
    const detourSign = detour ? new THREE.Mesh(new THREE.PlaneGeometry(15, 7.5), new THREE.MeshBasicMaterial({ map: holoTexture('DETOUR', '#ffb020'), color: new THREE.Color(0xffffff).multiplyScalar(2.4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })) : null;
    if (detourSign) {
      const p = detour.path.pointAt(detour.fenceU + 14, 0), from = track.pointAt(detour.a - 60, 0);
      detourSign.position.set(p.x, 7.5, p.z);
      detourSign.rotation.y = Math.atan2(from.x - p.x, from.z - p.z);
      scene.add(detourSign);
    }
    const lie = (t) => { // the crane t seconds after it began to fall: over, one bounce, still
      const f = Math.min(1, t / 2.6), hop = t > 2.6 && t < 3.2 ? Math.sin(((t - 2.6) / 0.6) * Math.PI) * 0.045 : 0;
      crane.rotation.x = (Math.PI / 2) * f * f * f - hop - 0.03 * f; // (its foot stays up on the block)
    };

    const v3 = new THREE.Vector3(), rotors = every(2.5), wail = every(9);
    return {
      landmark: { s: archS, range: 14 },
      obstacles: blocks,
      onLap({ final, reset, world }) {
        mood.set(world, final, reset);
        if (reset) {
          cut = fallen = -1; power = 1; stopped = 0;
          for (const o of night) o.visible = false;
          if (site) { lie(0); amber.color.set(0x000000); dust.visible = flares.visible = false; for (const b of blocks) b.active = false; }
          for (const m of mats) m.emissiveIntensity = 1.1;
        }
        if (detour) { world.setShortcut(detour, final); detourSign.visible = final; }
        if (!final) return null;
        cut = 0;
        if (site) { fallen = 0; world.sound?.('creak', { x: site.base.x, y: 20, z: site.base.z, vol: 1.5, far: 0.15 }); }
        H.idx = -1;
        for (const o of night) o.visible = true;
        return { title: 'POWER CUT', sub: site ? 'A CRANE IS DOWN. THE DETOUR IS OPEN' : 'MIND THE DARK' };
      },
      update(dt, time, camera, focus) {
        if (cut >= 0) {
          cut += dt;
          power = failing(cut);
          mats[0].emissiveIntensity = 1.1 * power + 0.015; mats[1].emissiveIntensity = 1.1 * failing(cut - 0.5) + 0.015;
          stopped += dt;
        }
        mood.update(dt);
        if (fallen >= 0) {
          const was = fallen;
          fallen += dt;
          if (fallen < 4) lie(fallen);
          if (was < 2.6 && fallen >= 2.6) { for (const b of blocks) b.active = true; if (mood.world.rumble) mood.world.rumble(0.9); for (const n of ['thud', 'crack', 'clatter']) mood.world.sound?.(n, { x: site.tip.x, z: site.tip.z, vol: 1.4, pitch: 0.8, far: 0.2 }); }
          amber.color.setRGB(4, 1.6, 0.1).multiplyScalar(Math.sin(time * 9) > 0 ? 1.2 : 0.1);
          flares.visible = fallen > 1;
          dust.visible = fallen > 2.5 && fallen < 11;
          if (dust.visible) {
            const t = fallen - 2.5, fade = ease(8, 1, t) * ease(0, 0.3, t);
            for (let k = 0; k < 90; k++) {
              const u = (k / 90) * site.len, a = k * 2.4, r = (1 + (k % 7) * 0.5) * (1 - Math.exp(-t * 1.4)) * 3;
              dust.put(k, site.base.x + site.d[0] * u + Math.cos(a) * r, 0.8 + t * (0.4 + (k % 5) * 0.2), site.base.z + site.d[1] * u + Math.sin(a) * r, 4 + t * 2, 0.35 * fade, 0.8 + (k % 3) * 0.15);
            }
            dust.done();
          }
        }
        if (cut >= 0 && focus) {
          const Q = track.project(focus.x, focus.z, H.idx, H.q), fresh = H.idx < 0;
          H.idx = Q.idx;
          const p = track.pointAt(track.wrapS(Q.s + 46), Math.sin(time * 0.5) * 6, v3), k = fresh ? 1 : Math.min(1, dt * 2.2), k2 = fresh ? 1 : Math.min(1, dt * 9);
          H.x += (p.x - H.x) * k; H.z += (p.z - H.z) * k; H.y = 27 + Math.sin(time * 0.8) * 1.5;
          H.tx += (focus.x + Q.tx * 9 - H.tx) * k2; H.tz += (focus.z + Q.tz * 9 - H.tz) * k2; H.ty = focus.y;
          const heading = Math.atan2(Q.tx, Q.tz), under = focus.y < -1.5; // (down in the subway the light loses them)
          heli.position.set(H.x, H.y, H.z);
          heli.rotation.set(0.12, heading, Math.sin(time * 0.5) * 0.1);
          rotor.rotation.y = time * 31;
          if (rotors(time)) mood.world.sound?.('chopper', { follow: heli.position, vol: 0.7 });
          if (cut > 4 && wail(time)) mood.world.sound?.('siren', { follow: heli.position, vol: 0.7 });
          const b = Math.floor(time * 5) % 2;
          blue.color.setRGB(0.2, 0.5, b ? 9 : 0.4); red.color.setRGB(b ? 0.4 : 9, 0.1, 0.1);
          beam.visible = spot.visible = !under;
          beam.position.set(H.x, H.y - 1.6, H.z);
          v3.set(H.tx, H.ty, H.tz);
          beam.scale.set(5, 5, beam.position.distanceTo(v3));
          beam.lookAt(v3);
          spot.position.set(H.tx, H.ty + 0.07, H.tz);
          spot.scale.set(15, 1, 15);
          sweeps.forEach((m, i) => { m.rotation.set(-1.0 - 0.25 * Math.sin(time * 0.31 + i), time * 0.16 * (i % 2 ? 1 : -1) + i * 2, 0, 'YXZ'); });
        }
        const blink = Math.sin(time * 3) > 0.6 ? 6 : 0.4;
        beaconMat.color.setRGB(blink, 0.12 * blink, 0.12 * blink);
        for (const s of signMeshes) {
          if (!s.userData.flicker) continue;
          const on = Math.sin(time * 23 + s.id) > -0.7 || Math.sin(time * 1.3 + s.id) > 0;
          s.material.color.setScalar((on ? s.userData.base : 0.3) * Math.max(0.03, power));
        }
        arches.forEach((g, i) => {
          const k = (3.5 + Math.sin(time * 2 + i) * 1.5) * Math.max(0.02, power);
          g.userData.mat.color.copy(g.userData.col).multiplyScalar(k);
        });
        for (const t of trains) {
          t.train.setTime(time - stopped); // (no power, no trains)
          t.train.layout().forEach((u, i) => {
            t.meshes[i].position.set(u.x, t.y, u.z);
            t.meshes[i].rotation.y = u.heading;
          });
        }
        for (const h of holos) {
          h.tex.offset.y = (time * 0.15 + h.ph) % 1 * 0.03; // the scan lines crawl
          const glitch = Math.sin(time * 17 + h.ph * 5) > 0.97 ? 0.4 : 1;
          h.mesh.material.color.setScalar((1.8 + 0.4 * Math.sin(time * 2 + h.ph)) * glitch * power);
        }
        for (const sp of vents) {
          const u = sp.userData, t = (u.t + time * 0.18) % 1;
          sp.position.set(u.x + Math.sin(time + u.t * 7) * 0.6, u.y + 0.3 + t * 7, u.z);
          const s = 1.5 + t * 4.5;
          sp.scale.set(s, s, 1);
          sp.material.opacity = 0.28 * Math.min(1, t * 5) * (1 - t);
        }
      },
    };
  },
};
