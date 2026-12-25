// SUNKEN CITY: a drowned city on the sea bed, raced through glass tubes and under air domes in
// blue-green light. Out of the grand dome past the kelp, over the abyss between two continents'
// worth of cliff, round a kraken that has made its home on the corkscrew, through a flooded old town
// and the ruin of a cathedral, home along the hull of a wrecked liner. The glass cracks as the race
// goes on; on the final lap a tube bursts, its road falls into the abyss and a floodgate gives way.
import * as THREE from 'three';
import { LAYOUTS } from './layouts.js';
import { fbm, buildTerrain, terrainLocal, TrackIndex, CompositeIndex } from '../terrain.js';
import { rng, colored, merge, instanced, scatter } from '../scenery.js';
import { addWorldDetail } from '../detail.js';
import { windowTextures, radialTexture, textTexture } from '../textures.js';
import { TUNNEL_STYLES } from '../tunnel.js';
import { SEA, smooth, glow, seaLit, stone, sway, surface, shafts, dome, kelp, jets, floodRibbon, hideFar, lie } from './sunkenSea.js';
import { towers, townHouse, bayGeo, frontGeo, stainedTexture, BELL, colossusGeo, LANTERN, armGeo, krakenHead, EYES, linerGeo, galleonGeo, corals, columnGeo, box } from './sunkenCity.js';
import { sunkenFlood } from './sunkenFlood.js';
import { sunkenLife } from './sunkenLife.js';

TUNNEL_STYLES.seaglass = { own: true, shade: 0.1 }; // the glass tubes (sunkenFlood.js builds them)

const TOP = 235; // how far up the surface is
const FLOOR = -92; // the bottom of the abyss
const COLOSSUS = { x: 165, z: -95, s: 1.12 };
// the abyss runs north-south between the two places where the road crosses it
const abyssX = (z) => { const u = (z + 324) / 660; return -37 + 83 * u + 70 * Math.sin(Math.PI * Math.max(-0.7, Math.min(1.7, u))); };
const abyssW = (z) => { const u = (z + 324) / 660; return 44 + 36 * (u > 0 && u < 1 ? Math.sin(Math.PI * u) ** 2 : Math.min(1, Math.abs(u < 0 ? u : u - 1)) * 0.5); };

export default {
  id: 'sunken',
  name: 'SUNKEN CITY',
  tagline: 'Glass tubes across a drowned city',
  weatherLabel: 'DEEP',
  layout: LAYOUTS.sunken,
  exposure: 1.0,
  envIntensity: 0.9,
  bloom: { strength: 0.27, radius: 0.5, threshold: 1.0 },
  fog: { color: SEA.fog, density: SEA.density },
  sky: {
    top: 0x54d6d6, horizon: SEA.fog, bottom: 0x0a3448,
    sunDir: new THREE.Vector3(0.3, 1, 0.22), sunColor: 0xc8fff2, sunSize: 0.0002, sunIntensity: 2, glow: 0.5,
    clouds: 0, horizonSharp: 0.8,
  },
  sun: { color: 0xe4fff0, intensity: 2.1 },
  hemi: { sky: 0x8adfee, ground: 0x4a6a68, intensity: 1.2 },
  smoke: [0.75, 0.95, 0.95],
  underglow: true,
  headlights: true,
  weather: { type: 'embers', count: 240, color: 0x6ad8d0, wind: [0.6, 0.3] }, // specks of life drifting up
  trackStyle: {
    road: { base: '#33454c', line: '#eafff8', edge: '#5affe0', lanes: 3, roughness: 0.6, cracks: 0.5, patches: 1, wear: 0.9, seed: 205 },
    kerb: null,
    barrier: { type: 'wall', color: 0x5c7c7e, height: 0.95, glow: [0x36ffd8, 0x36ffd8], glowIntensity: 2.3 },
    embankment: 0x8f8a68,
    shoulder: 0x7c8468,
    shortcut: { color: 0x8c8258, guide: 0xffb13a },
    rail: { glow: 0xff7a5a, glowIntensity: 2.4, steel: 0x4a6468, under: 0x24363c, foot: 6 },
    accent: '#ff8a5a',
  },

  build({ scene, track, index, density, envScene, sunDir, shortcut, jumps = [], rails = [], banks = [], tunnels = [] }) {
    const rand = rng(3107), hw = track.halfWidth, P = {};
    const cuts = shortcut ? shortcut.list : [], gap = (s, side) => shortcut && shortcut.isGap(s, side);
    const abyss = jumps.find((j) => !j.fromLap) || null, late = jumps.find((j) => j.fromLap) || null, screw = rails[0] || null, bank = banks[0] || null;
    const within = (a, b, s, m = 0) => track.deltaS(a - m, s) >= 0 && track.deltaS(s, b + m) >= 0;
    const inTube = (s, m = 0) => tunnels.some((t) => within(t.a, t.b, s, m));
    const busy = (s) => inTube(s, 8) || (abyss && abyss.near(s, 14)) || (screw && within(screw.sA, screw.sB, s, 24)) || (bank && bank.inSpan(s, 12));
    const mesh = (geo, mat, x = 0, y = 0, z = 0, ry = 0, parent = scene, cast = true) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z); m.rotation.y = ry;
      m.castShadow = cast; m.receiveShadow = cast;
      parent.add(m);
      return m;
    };
    // a group on the road at s, \`lat\` to the right of its middle (local z along the road, x to the left)
    const onRoad = (s, lat = 0, dy = 0) => { track.pointAt(track.wrapS(s), lat, P); const g = new THREE.Group(); g.position.set(P.x, P.y + dy, P.z); g.rotation.y = P.heading; scene.add(g); return g; };
    // the light through the waves falls on the road too
    const roads = new Set();
    scene.traverse((o) => { if (o.isMesh && o.material.isMeshStandardMaterial && o.material.onBeforeCompile.toString().includes('uGrain')) roads.add(o.material); });
    for (const m of roads) seaLit(m, { k: 0.8 });

    const mats = {
      steel: new THREE.MeshStandardMaterial({ color: 0x3f6468, roughness: 0.45, metalness: 0.6 }),
      lit: glow(0x7affea, 1.5),
      stone: seaLit(addWorldDetail(new THREE.MeshStandardMaterial({ color: 0x93a898, roughness: 0.9 }), { fine: [0.45, 0.45], macro: [0.03, 0.35], rough: 0.1, triplanar: true }), { algae: 0.5 }),
      old: stone(), clean: stone({}, 0.25),
      warm: glow(0xffc070, 2.6),
    };

    // --- the sea bed -----------------------------------------------------------------------------
    const spot = (s, lat = 0) => { const p = track.pointAt(track.wrapS(s), lat); return { x: p.x, z: p.z, y: p.y }; };
    const GRAND = { ...spot(20), R: 185 }, OLD = { x: 612, z: -18, R: 143, y: 3 }, LAB = { ...spot(1408), R: 92 };
    const flats = [ // level ground: { x, z, r, y, fall }
      { ...GRAND, r: 192, y: GRAND.y - 1.3, fall: 60 }, { ...OLD, r: 160, y: 1.7, fall: 60 }, { ...LAB, r: 100, y: LAB.y - 1.3, fall: 70 },
      { ...spot(1160), r: 40, y: 16.4, fall: 46 }, { ...spot(1600, 40), r: 74, y: 16, fall: 70 }, { ...COLOSSUS, r: 34, y: 6, fall: 60 }, { ...spot(4025, -46), r: 60, y: 2, fall: 40 },
    ];
    // (under a tube and across the abyss the ground is its own, not the road's)
    const lifted = (s) => (tunnels[0] && within(tunnels[0].a + 24, tunnels[0].b - 40, s)) || (tunnels[1] && within(tunnels[1].a + 16, tunnels[1].b - 12, s)) || (abyss && abyss.inGap(s));
    const landIndex = new CompositeIndex([new TrackIndex(track, 40, (i) => !lifted(i * track.step)), ...cuts.map((sc) => new TrackIndex(sc.path, 30))]);
    const turn = screw ? spot((screw.sA + screw.sB) / 2) : null;
    const ground = (x, z) => {
      const far = Math.hypot(x * 0.82, z);
      let h = (fbm(x * 0.006, z * 0.006, 4) - 0.42) * 26 + Math.sin(x * 0.03 + fbm(x * 0.01, z * 0.01, 2) * 9) * 0.9 - 1;
      h += smooth(720, 1250, far) * (50 + 170 * fbm(x * 0.0035 + 7, z * 0.0035, 4)); // cliffs all round
      for (const f of flats) { const d = Math.hypot(x - f.x, z - f.z); if (d < f.r + f.fall) h += (f.y - h) * (1 - smooth(f.r, f.r + f.fall, d)); }
      const n = landIndex.nearest(x, z, 3);
      if (isFinite(n.dist)) h = n.y - 1.3 + (h - n.y + 1.3) * smooth(hw + 12, hw + 74, n.dist);
      if (screw && Math.hypot(x - turn.x, z - turn.z) < 130) { // a hollow for the low edge of the corkscrew to turn through
        const q = track.project(x, z), into = Math.min(track.deltaS(screw.sA, q.s), track.deltaS(q.s, screw.sB));
        h -= 4 * smooth(-14, 14, into) * smooth(32, 17, Math.abs(q.lateral));
      }
      const d = Math.abs(x - abyssX(z)), W = abyssW(z), rough = (fbm(x * 0.045, z * 0.045, 3) - 0.45) * 16;
      if (d < W + 12) h += (FLOOR + rough - h) * smooth(W + rough * 0.4, W * 0.42, d);
      return h;
    };
    const sandA = new THREE.Color(0x8f7648), sandB = new THREE.Color(0xc09c62), weed = new THREE.Color(0x3a6a44), rock = new THREE.Color(0x4c6468), deep = new THREE.Color(0x24405a);
    const colorAt = (c, x, y, z, ny) => {
      c.copy(sandA).lerp(sandB, fbm(x * 0.012, z * 0.012, 3));
      c.lerp(weed, smooth(0.52, 0.68, fbm(x * 0.017 + 40, z * 0.017, 3)) * 0.75);
      c.lerp(rock, Math.min(1, Math.max(0, 1 - ny - 0.08) * 4));
      if (y < -8) c.lerp(deep, smooth(-8, -70, y) * 0.8);
    };
    const bed = seaLit(addWorldDetail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), { fine: [0.35, 0.4], macro: [0.014, 0.3], rough: 0.05, triplanar: true }));
    const patch = buildTerrain({ size: [350, 1500], res: [62, 214], center: [22, 6], heightAt: ground, colorAt, material: bed });
    const inPatch = (x, z) => terrainLocal(patch, x, z).inset > 13;
    scene.add(patch, buildTerrain({ size: [3000, 2700], res: [176, 160], heightAt: (x, z) => ground(x, z) - (inPatch(x, z) ? 14 : 0), colorAt, material: bed }));

    // --- light: the surface, shafts, the glow in the abyss ------------------------------------------
    scene.add(surface(TOP, sunDir));
    const beams = scatter(Math.round(30 * density) + 14, rand, [-820, 820, -640, 640], (x, z) => (index.nearest(x, z, 4).dist > hw + 22 ? { x, y: ground(x, z) - 4, z, w: 16 + rand() * 34, h: 236 } : null));
    scene.add(shafts(beams, sunDir));
    {
      const pos = [], uv = [], idx = [], n = 60;
      for (let k = 0; k <= n; k++) {
        const z = -700 + (k / n) * 1420, x = abyssX(z), w = abyssW(z) * 0.62;
        pos.push(x - w, FLOOR + 9, z, x + w, FLOOR + 9, z); uv.push(-1, z, 1, z);
        if (k < n) { const i = k * 2; idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uSea: SEA.time },
        vertexShader: 'varying vec2 vM; void main() { vM = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform float uSea; varying vec2 vM;
          void main() {
            float a = sin(vM.y * 0.05 + uSea * 0.5 + sin(vM.x * 5.0 + vM.y * 0.03) * 2.0), b = sin(vM.y * 0.021 - uSea * 0.3 + vM.x * 3.0);
            float k = pow(max(0.0, 1.0 - abs(vM.x)), 1.4) * (0.55 + 0.25 * a + 0.2 * b);
            gl_FragColor = vec4(mix(vec3(0.05, 0.9, 0.85), vec3(0.45, 0.15, 1.0), 0.5 + 0.5 * b) * k * 0.95, 1.0);
          }`,
      });
      mesh(g, mat, 0, 0, 0, 0, scene, false).renderOrder = 2;
    }

    // --- the domes ------------------------------------------------------------------------------------
    const ways = [{ path: track, hw }, ...cuts.map((sc) => ({ path: sc.path, hw: sc.path.halfWidth }))];
    const alarm = glow(0x7affea, 1.5); // the lights that turn red (sunkenFlood.js)
    const grand = dome(scene, { ...GRAND, y: GRAND.y - 1.5, roads: ways, mats: { ...mats, lit: alarm }, tall: 0.55, ribs: 18, cracks: true });
    const town = dome(scene, { ...OLD, y: 1.5, roads: ways, mats: { ...mats, lit: glow(0xffb060, 1.5) }, tall: 0.52, ribs: 24, rings: 6, tint: 0xb8f0d0, seam: [5, 5], holes: [{ x: 560, y: 68, z: 20, r: 24 }, { x: 668, y: 60, z: -70, r: 19 }] });
    const lab = dome(scene, { ...LAB, y: LAB.y - 1.5, roads: ways, mats: { ...mats, steel: new THREE.MeshStandardMaterial({ color: 0xd8e6e4, roughness: 0.4, metalness: 0.2 }) }, tall: 0.6, ribs: 12, rings: 3, seam: [7, 7] });
    const domes = [grand, town, lab], underGlass = (x, z, m = 0) => domes.some((d) => d.inside(x, z, m));

    // --- the drowned towers -------------------------------------------------------------------------
    const facades = [['#2c4a4c', '#ffd890', 0.2], ['#48605a', '#7affea', 0.15], ['#23404e', '#ffc070', 0.26]].map(([wall, lit, litChance], k) => {
      const t = windowTextures({ wall, lit: [lit, '#d8fff4'], litChance, frame: '#1c3236', seedValue: 11 + k * 6 });
      return seaLit(addWorldDetail(new THREE.MeshStandardMaterial({ map: t.map, emissiveMap: t.emissive, emissive: 0xffffff, emissiveIntensity: 1.0, roughness: 0.6 }), { fine: [0.5, 0.35], macro: [0.03, 0.5], rough: 0.1, triplanar: true }), { algae: 0.7 });
    });
    const kinds = towers(), stock = kinds.map(() => facades.map(() => [])), placed = [];
    const linerAt = spot(4025, -(hw + 40)), krakenAt = spot(1598, 62);
    const reserved = [[COLOSSUS.x, COLOSSUS.z, 62], [krakenAt.x, krakenAt.z, 74], [linerAt.x, linerAt.z, 128], [spot(2745).x, spot(2745).z, 72], [spot(3700, 48).x, spot(3700, 48).z, 40]];
    const addTower = (x, z, k, sy, lean) => {
      const r = kinds[k].r * (lean > 0.5 ? 1.2 : 1), h = kinds[k].h * sy, reach = r + Math.sin(lean) * h;
      const near = index.nearest(x, z, 5).dist;
      if (near < hw + 12 + reach * (lean > 0.1 ? 1 : 1.1) || underGlass(x, z, -reach - 6) || Math.abs(x - abyssX(z)) < abyssW(z) + r + 6) return;
      if (tunnels.some((t) => { for (let s = t.a; s < t.b; s += 30) { track.pointAt(s, 0, P); if (Math.hypot(P.x - x, P.z - z) < reach + 30) return true; } return false; })) return;
      if (reserved.some(([a, b, m]) => Math.hypot(a - x, b - z) < m + reach) || placed.some((q) => Math.hypot(q.x - x, q.z - z) < (q.r + r) * 0.95 + 4)) return;
      placed.push({ x, z, r });
      const a = rand() * 6.28;
      stock[k][Math.floor(rand() * 3)].push({ x, y: ground(x, z) - 3 - lean * 8, z, rx: Math.cos(a) * lean, ry: rand() * 6.28, rz: Math.sin(a) * lean, sx: 1, sy, sz: 1 });
    };
    const lean = () => { const q = rand(); return q < 0.62 ? rand() * 0.08 : q < 0.9 ? 0.12 + rand() * 0.24 : 0.75 + rand() * 0.5; };
    for (const [cx, cz, R, n, tall] of [[330, -60, 200, 90, 1.05], [-370, 10, 230, 110, 0.95], [-120, 130, 150, 40, 0.7]]) for (let k = 0; k < n; k++) {
      const a = rand() * 6.28, r = Math.sqrt(rand()) * R;
      addTower(cx + Math.cos(a) * r, cz + Math.sin(a) * r, Math.floor(rand() * 5), tall * (1.15 - 0.5 * r / R) * (0.8 + rand() * 0.45), lean());
    }
    for (let k = 0; k < 420; k++) { // and on all sides, fading into the blue
      const x = (rand() * 2 - 1) * 1080, z = (rand() * 2 - 1) * 900;
      if (Math.hypot(x * 0.82, z) < 1000) addTower(x, z, Math.floor(rand() * 5), 0.5 + rand() * 0.75, lean());
    }
    kinds.forEach((k, i) => facades.forEach((m, f) => { if (stock[i][f].length) scene.add(instanced(k.geo, m, stock[i][f], { cast: false })); }));

    // --- the colossus, its lantern sweeping the dark -----------------------------------------------------
    const giant = new THREE.Group();
    giant.position.set(COLOSSUS.x, ground(COLOSSUS.x, COLOSSUS.z) + 2, COLOSSUS.z);
    giant.scale.setScalar(COLOSSUS.s); giant.rotation.y = Math.atan2(-200, -230);
    mesh(colossusGeo(), mats.old, 0, 0, 0, 0, giant);
    mesh(new THREE.SphereGeometry(3.4, 14, 10), glow(0xffd890, 4), ...LANTERN, 0, giant, false);
    scene.add(giant);

    // --- under the grand dome: a colonnade, houses round the square, lamps ---------------------------------
    const cols = [[], []], lintels = [], houses = [0, 1, 2, 3].map((k) => ({ ...townHouse(k), list: [] })), lamps = [], windows = [];
    const lampAt = (s, side, lat = hw + 3) => { track.pointAt(track.wrapS(s), side * lat, P); lamps.push({ x: P.x, y: P.y - 0.2, z: P.z, ry: P.heading, side }); };
    const house = (x, z, y, ry, sy = 1) => {
      const k = houses[Math.floor(rand() * 4)];
      if (index.nearest(x, z, 3).dist < hw + 3.5 + k.d / 2) return;
      k.list.push({ x, y, z, ry, sy });
      for (const [lx, ly, w, h] of k.lit) if (rand() < 0.62) { const lz = k.d / 2 + 0.16; windows.push({ x: x + Math.cos(ry) * lx + Math.sin(ry) * lz, y: y + ly * sy, z: z - Math.sin(ry) * lx + Math.cos(ry) * lz, ry, sx: w, sy: h * sy, sz: 1, color: rand() < 0.75 ? 0xffb860 : 0xffe0a8 }); }
    };
    for (let s = -150; s <= 188; s += 13) for (const side of [-1, 1]) {
      track.pointAt(track.wrapS(s), side * (hw + 8), P);
      const whole = rand() < 0.72;
      cols[whole ? 0 : 1].push({ x: P.x, y: P.y - 1.6, z: P.z, ry: P.heading, sy: whole ? 1 : 0.55 + rand() * 0.5 });
      if (whole && rand() < 0.8 && s < 180) { track.pointAt(track.wrapS(s + 6.5), side * (hw + 8), P); lintels.push({ x: P.x, y: P.y + 13.1, z: P.z, ry: P.heading }); }
      if (Math.round((s + 150) / 13) % 2) lampAt(s + 6.5, side, hw + 4.6);
    }
    for (const side of [-1, 1]) for (let row = 0; row < 3; row++) for (let s = -140 + row * 26; s <= 180 - row * 26; s += 13.5) {
      track.pointAt(track.wrapS(s), side * (hw + 32 + row * 30), P);
      if (grand.inside(P.x, P.z, 26)) house(P.x, P.z, GRAND.y - 1.5, P.heading + (side > 0 ? 0 : Math.PI) + Math.PI / 2, 0.9 + rand() * 0.35);
    }
    for (const k of [0, 1]) scene.add(Object.assign(instanced(columnGeo(k ? 9 : 12, !k), mats.clean, cols[k], { receive: true }), { name: 'big' }));
    scene.add(instanced(box(2.2, 1.7, 14, 0, 0, 0, 0xb4bfae), mats.clean, lintels));

    // --- the old town under its greenhouse dome, water coming in through the broken panes ------------------
    for (let s = 2196; s < 2590; s += 11.6) for (const side of [-1, 1]) {
      if (gap(s, side) || gap(s + 7, side) || gap(s - 7, side)) continue;
      track.pointAt(s, side * (hw + 9.5), P);
      if (town.inside(P.x, P.z, 12)) house(P.x, P.z, P.y - 0.5, P.heading + (side > 0 ? 0 : Math.PI) + Math.PI / 2, 0.85 + rand() * 0.4);
      if (Math.round((s - 2196) / 11.6) % 3 === (side > 0 ? 0 : 1)) lampAt(s + 5.8, side, hw + 2.6);
    }
    for (let k = 0; k < 260; k++) { // the streets behind
      const a = rand() * 6.28, r = Math.sqrt(rand()) * (OLD.R - 16), x = OLD.x + Math.cos(a) * r, z = OLD.z + Math.sin(a) * r;
      if (index.nearest(x, z, 3).dist > hw + 22 && !houses.some((h) => h.list.some((q) => Math.hypot(q.x - x, q.z - z) < 14))) house(x, z, 1.2, Math.round(rand() * 4) * 1.5708 + 0.3, 0.8 + rand() * 0.5);
    }
    for (const h of houses) if (h.list.length) scene.add(Object.assign(instanced(h.geo, mats.clean, h.list, { receive: true }), { name: 'big' }));
    scene.add(Object.assign(instanced(new THREE.PlaneGeometry(1, 1), glow(0xffffff, 1.7), windows, { cast: false }), { name: 'street' }));
    const falls = town.arches.length ? [[560, 20], [668, -70]] : [];
    const street = { a: 2392, b: 2476 }; // the low bend stands under water
    const puddle = floodRibbon(track, street.a, street.b, hw + 0.3, 0.05);
    puddle.material.uniforms.uOn.value = 0.85;
    scene.add(puddle);

    // --- the station on the far side of the abyss: tanks, modules, a submarine in its cradle --------------------
    {
      const W = 0xa8bcbc, O = 0xff7a2a, G = 0x5a7076, tank = (L, r, hex) => colored(new THREE.CapsuleGeometry(r, L, 6, 18).rotateX(Math.PI / 2).translate(0, r + 1.2, 0), hex);
      const module = merge([tank(17, 4.2, W), ...[-6, 0, 6].map((z) => colored(new THREE.TorusGeometry(4.35, 0.3, 6, 24).translate(0, 5.4, z), O)), ...[-7, 7].map((z) => box(9, 1.6, 1.4, 0, 0.8, z, G)), box(1.6, 5, 1.6, 0, 11.5, 3, G), colored(new THREE.CylinderGeometry(2.6, 0.4, 1.4, 14).translate(0, 14.4, 3), W)]);
      const list = [], ports = [];
      for (const [s, side, lat] of [[1345, 1, 24], [1372, 1, 25], [1458, 1, 23], [1352, -1, 25], [1444, -1, 24], [1470, -1, 38], [1400, 1, 48], [1376, -1, 52]]) {
        track.pointAt(s, side * lat, P);
        const ry = P.heading + (rand() - 0.5) * 0.3;
        list.push({ x: P.x, y: LAB.y - 1.4, z: P.z, ry });
        for (const z of [-7.5, -3, 3, 7.5]) for (const sd of [-1, 1]) ports.push({ x: P.x + Math.cos(ry) * sd * 4.1 + Math.sin(ry) * z, y: LAB.y + 5, z: P.z - Math.sin(ry) * sd * 4.1 + Math.cos(ry) * z, ry: ry + sd * Math.PI / 2 });
      }
      const paint = seaLit(addWorldDetail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.15 }), { fine: [0.5, 0.12], macro: [0.05, 0.2], rough: 0.2 }));
      scene.add(instanced(module, paint, list, { receive: true }), instanced(new THREE.CircleGeometry(0.85, 14), glow(0xbffff4, 2.4, { side: THREE.DoubleSide }), ports, { cast: false }));
      const mast = onRoad(1408, -34, -1.4); // a mast of dishes and lights, up under the crown
      mesh(merge([box(1.2, 46, 1.2, 0, 23, 0, G), ...[12, 22, 32].map((y, k) => colored(new THREE.CylinderGeometry(7 - k * 1.6, 7 - k * 1.6, 0.5, 20).translate(0, y, 0), k % 2 ? O : W)), ...[0, 1, 2, 3].map((k) => box(0.5, 40, 0.5, Math.cos(k * 1.57) * 2.6, 20, Math.sin(k * 1.57) * 2.6, G))]), paint, 0, 0, 0, 0, mast);
      for (const y of [12.6, 22.6, 32.6]) mesh(new THREE.TorusGeometry(y < 20 ? 6.9 : y < 30 ? 5.3 : 3.7, 0.18, 6, 30).rotateX(Math.PI / 2), mats.lit, 0, y, 0, 0, mast, false);
      for (const s of [1330, 1356, 1382, 1434, 1460, 1486]) for (const side of [-1, 1]) lampAt(s, side);
    }

    // --- the kraken on the corkscrew: its arms over the road, its eyes on whoever comes ------------------------------
    let kraken = null;
    if (screw) {
      const mid = track.wrapS((screw.s0 + screw.s1) / 2), g = onRoad(mid, 0, -2.6), skin = stone({ roughness: 0.55 }, 0.15);
      const armMat = (k) => sway(stone({ roughness: 0.5 }, 0.12), `
        float f = uv.x, bend = f * f; // (rooted in the sand at both ends, it heaves in the middle)
        float mid = sin(f * 3.1416);
        transformed.y += sin(t * 0.8 + ${k.toFixed(1)} + f * 5.0) * 2.4 * mid;
        transformed.z += sin(t * 0.6 + ${(k * 1.7).toFixed(1)} + f * 4.0) * 4.0 * mid;
        transformed.xyz += objectNormal * sin(t * 1.6 - f * 22.0) * 0.12;`, `arm${k}`);
      const HX = -60; // (local x is to the left: the beast sits on the right)
      [[-62, 44, 5.4, 44], [-34, 40, 6.2, 36], [0, 44, 6.6, 34], [32, 40, 6.0, 38], [58, 43, 5.2, 46]].forEach(([z, h, r, out], k) => {
        const curl = k % 2 ? 1 : -1;
        const arm = mesh(armGeo([[HX + 8, 3, z * 0.25], [HX + 19, 18, z * 0.55], [-24, h - 3, z * 0.9], [0, h + 3, z], [22, h - 4, z * 1.02], [out, 14, z * 1.05], [out + 7, -2, z * 1.07], [out + 13, -1, z + curl * 9], [out + 7, 1, z + curl * 15]], r, { hex: k % 2 ? 0x8f3350 : 0xa23c48 }), armMat(k), 0, 0, 0, 0, g);
        arm.frustumCulled = false;
      });
      for (const [x, z, a] of [[-42, -26, 0.4], [-46, 24, -0.5], [-80, -30, 2.4], [-84, 24, -2.6]]) { // short arms curled on the ground
        const c = Math.cos(a), s2 = Math.sin(a);
        mesh(armGeo([[HX, 2, 0], [(HX + x) / 2, 7, z / 2], [x, 2, z], [x + c * 10, 1, z + s2 * 10], [x + c * 14 - s2 * 6, 2.5, z + s2 * 14 + c * 6], [x + c * 8 - s2 * 9, 3, z + s2 * 8 + c * 9]], 4.4, { hex: 0x8f3350, segs: 36 }), armMat(7 + x * 0.1), 0, 0, 0, 0, g);
      }
      const head = new THREE.Group();
      head.position.set(HX, 10, 0); head.rotation.y = Math.atan2(1, -0.75);
      mesh(krakenHead(), skin, 0, 0, 0, 0, head);
      const iris = glow(0xffc030, 3.4), eyes = [];
      for (const [x, y, z] of EYES) {
        const e = new THREE.Group();
        e.position.set(x, y, z); e.rotation.y = Math.sign(x) * 0.62;
        mesh(new THREE.SphereGeometry(4.1, 20, 14).scale(1, 1, 0.55), iris, 0, 0, 0, 0, e, false);
        const slit = mesh(new THREE.BoxGeometry(4.6, 1.1, 1), new THREE.MeshBasicMaterial({ color: 0x100408 }), 0, 0, 2.0, 0, e, false);
        head.add(e); eyes.push({ e, slit });
      }
      g.add(head);
      kraken = { g, head, iris, eyes, s: mid, look: 0 };
    }

    // --- the cathedral: the road runs up its nave ------------------------------------------------------------------
    const NAVE = { a: 2690, bays: 8, step: 14.5 }, half = hw + 4;
    let bell = null;
    {
      const front = onRoad(NAVE.a, 0, -1);
      mesh(frontGeo(half), mats.old, 0, 0, 0, 0, front);
      const glass = [stainedTexture(), stainedTexture(true)], pane = new THREE.MeshBasicMaterial({ map: glass[0], color: new THREE.Color(1.9, 1.9, 1.9), side: THREE.DoubleSide });
      const rose = new THREE.MeshBasicMaterial({ map: glass[1], color: new THREE.Color(2, 2, 2) }), lancet = new THREE.PlaneGeometry(4.6, 11.5);
      for (const side of [0, Math.PI]) { // the rose window, and tall ones in the towers; lit from within, both ways
        mesh(new THREE.CircleGeometry(6.4, 32).translate(0, 35.5, 1.35), rose, 0, 0, 0, side, front, false);
        for (const sd of [-1, 1]) for (const y of [7, 20.6]) mesh(lancet, pane, sd * (half + 8.5), y, side ? -6.62 : 6.62, side, front, false);
      }
      const b = new THREE.Group();
      b.position.set(half + BELL[0], BELL[1] + 3, 0);
      const bronze = new THREE.MeshStandardMaterial({ color: 0xb8863a, roughness: 0.35, metalness: 0.7, emissive: 0x4a2a08, emissiveIntensity: 0.6, side: THREE.DoubleSide });
      mesh(new THREE.LatheGeometry([[0.2, 0], [1.4, -0.3], [1.9, -1.6], [2.2, -3.6], [3.3, -5.2], [3.4, -5.6]].map(([x, y]) => new THREE.Vector2(x, y)), 24), bronze, 0, 0, 0, 0, b);
      mesh(new THREE.SphereGeometry(0.7, 10, 8), bronze, 0, -5.4, 0, 0, b, false);
      front.add(b);
      bell = { g: b, s: NAVE.a, swing: 0 };
      const bays = [[], [], []], panes = [], light = [], walls = [], geos = [0, 1, -1].map((broken) => bayGeo(half, { broken }));
      for (let k = 1; k <= NAVE.bays; k++) {
        const s = NAVE.a + k * NAVE.step;
        track.pointAt(s, 0, P);
        bays[[0, 0, 1, 0, 2, 1, 0, 0, 2][k]].push({ x: P.x, y: P.y - 0.4, z: P.z, ry: P.heading });
        for (const side of [-1, 1]) {
          track.pointAt(s - NAVE.step / 2, side * (half + 13), P);
          walls.push({ x: P.x, y: P.y - 1, z: P.z, ry: P.heading });
          if ((k * 5 + side) % 7 !== 0) panes.push({ x: P.x, y: P.y + 14, z: P.z, ry: P.heading + Math.PI / 2 });
          track.pointAt(s - NAVE.step / 2, side * 5, P);
          light.push({ x: P.x, y: P.y + 0.06, z: P.z, ry: P.heading + (side > 0 ? 0 : Math.PI) });
        }
        if (k % 2) for (const side of [-1, 1]) lampAt(s + 3, side, hw + 1.6);
      }
      geos.forEach((geo, k) => { if (bays[k].length) scene.add(instanced(geo, mats.old, bays[k], { receive: true })); });
      scene.add(instanced(merge([box(1.2, 5.5, 13, 0, 2, 0, 0x7f8f86), box(1.2, 3, 13, 0, 26, 0, 0xa9b4a4), box(1.6, 0.8, 13.4, 0, 4.9, 0, 0xc0cab8)]), mats.old, walls, { receive: true }));
      scene.add(instanced(new THREE.PlaneGeometry(9.5, 19), pane, panes, { cast: false }));
      const spill = instanced(new THREE.PlaneGeometry(8, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glass[0], color: 0x9a9a9a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), light, { cast: false });
      spill.renderOrder = 2;
      scene.add(spill);
    }

    // --- wrecks: the liner the road curls up against, a galleon ----------------------------------------------------------
    {
      const L = linerGeo(), g = onRoad(4025, -(hw + 38), 0);
      g.position.y = 0.5; g.rotation.z = -0.13; g.rotation.y += Math.PI;
      mesh(L.geo, mats.clean, 0, 0, 0, 0, g);
      const ports = instanced(new THREE.BoxGeometry(0.5, 1, 1), glow(0xffcf80, 1.9), L.ports.filter(() => rand() < 0.7).map(([x, y, z]) => ({ x, y, z })), { cast: false });
      ports.userData.chunkable = false;
      g.add(ports);
      const n = mesh(new THREE.PlaneGeometry(30, 4.4), new THREE.MeshBasicMaterial({ map: textTexture('S.S. UNSINKABLE', { bg: '#24343e', fg: '#e8f0e4', stripes: false, font: '900 112px Georgia, serif' }) }), 0, 22, 0, 0, g, false);
      n.position.set(-15.2, 23.3, 26); n.rotation.y = -Math.PI / 2;
      const n2 = n.clone(); n2.position.x = 15.2; n2.rotation.y = Math.PI / 2; g.add(n2);
      const w = spot(3700, 46), wreck = mesh(galleonGeo(), mats.old, w.x, ground(w.x, w.z) - 1.5, w.z, 2.2);
      wreck.rotation.z = 0.22; wreck.scale.setScalar(1.35);
    }

    // --- lamps: warm ones in the old streets, sea lanterns along the open road ---------------------------------------------
    const buoys = [], pools = [], heads = [];
    for (let s = 215, k = 0; s < track.length - 170; s += 34, k++) {
      const side = k % 2 ? 1 : -1;
      track.pointAt(s, side * (hw + 3), P);
      if (busy(s) || gap(s, side) || underGlass(P.x, P.z, -4) || within(NAVE.a - 14, NAVE.a + 130, s) || index.nearest(P.x, P.z, 2).dist < hw + 2.4) continue;
      buoys.push({ x: P.x, y: P.y - 0.4, z: P.z, ry: P.heading + (side > 0 ? 0 : Math.PI) });
      track.pointAt(s, side * (hw - 3), P);
      pools.push({ x: P.x, y: P.y + 0.06, z: P.z, ...lie(track, s), color: 0x4affe0 });
    }
    for (const l of lamps) {
      heads.push({ x: l.x, y: l.y + 6.4, z: l.z });
      pools.push({ x: l.x - Math.cos(l.ry) * -l.side * 4, y: l.y + 0.26, z: l.z + Math.sin(l.ry) * -l.side * 4, color: 0xffa850 });
    }
    scene.add(Object.assign(instanced(merge([colored(new THREE.CylinderGeometry(0.1, 0.2, 5.6, 8).translate(0, 2.8, 0), 0x24383a), colored(new THREE.CylinderGeometry(0.5, 0.62, 0.8, 8).translate(0, 0.4, 0), 0x24383a), colored(new THREE.ConeGeometry(0.62, 0.5, 8).translate(0, 7.1, 0), 0x24383a), colored(new THREE.CylinderGeometry(0.4, 0.2, 0.3, 8).translate(0, 5.7, 0), 0x24383a)]), mats.clean, lamps), { name: 'street' }));
    scene.add(Object.assign(instanced(new THREE.SphereGeometry(0.46, 10, 8), mats.warm, heads, { cast: false }), { name: 'street' }));
    scene.add(Object.assign(instanced(merge([colored(new THREE.CylinderGeometry(0.16, 0.26, 6.4, 7).translate(0, 3.2, 0), 0x4a6a6c), box(2.4, 0.2, 0.2, 1.1, 6.4, 0, 0x4a6a6c)]), mats.clean, buoys), { name: 'street' }));
    scene.add(Object.assign(instanced(new THREE.SphereGeometry(0.62, 12, 9).translate(2.2, 5.7, 0), glow(0x6affe6, 2.6), buoys, { cast: false }), { name: 'street' }));
    const light = instanced(new THREE.PlaneGeometry(17, 17).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: radialTexture('rgba(255,255,255,0.36)', 'rgba(255,255,255,0)'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), pools, { cast: false });
    light.renderOrder = 1; light.name = 'street';
    scene.add(light);

    // --- what grows here: kelp below the tube and round the first bend, corals and rocks everywhere -------------------------------
    const free = (x, z, m) => index.nearest(x, z, 2).dist > hw + m && !underGlass(x, z, -5) && Math.abs(x - abyssX(z)) > abyssW(z) + 4 && !placed.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + 2);
    const underTube = (x, z) => { const q = track.project(x, z); return inTube(q.s, 5) && Math.abs(q.lateral) < 18; };
    const nave = (x, z) => { const q = track.project(x, z); return within(NAVE.a - 16, NAVE.a + 124, q.s) && Math.abs(q.lateral) < 34; };
    const forest = [...scatter(Math.round(520 * density), rand, [-690, -120, -560, -250], (x, z) => (fbm(x * 0.02, z * 0.02, 2) > 0.4 && free(x, z, 7) && !underTube(x, z) ? { x, y: ground(x, z) - 0.6, z, ry: rand() * 6, s: 15 + rand() * 17 } : null)),
      ...scatter(Math.round(330 * density), rand, [-900, 900, -700, 700], (x, z) => (fbm(x * 0.013 + 5, z * 0.013, 2) > 0.52 && free(x, z, 8) && !underTube(x, z) && !nave(x, z) ? { x, y: ground(x, z) - 0.6, z, ry: rand() * 6, s: 10 + rand() * 16 } : null))];
    forest.length && scene.add(Object.assign(kelp(forest), { name: 'kelp' }));
    const grass = [];
    for (let s = 200; s < track.length - 170; s += 3.4 / Math.max(0.3, density)) for (const side of [-1, 1]) {
      if (rand() < 0.45 || inTube(s, 4)) continue;
      track.pointAt(s, side * (hw + 3.5 + rand() * 16), P);
      if (free(P.x, P.z, 3) && !nave(P.x, P.z)) grass.push({ x: P.x, y: ground(P.x, P.z) - 0.15, z: P.z, ry: rand() * 6, s: 1.4 + rand() * 2.2 });
    }
    scene.add(Object.assign(kelp(grass, false), { name: 'small' }));
    const reef = corals(), beds = reef.map(() => []);
    const plant = (x, z, k = 1) => {
      const c = Math.floor(rand() * reef.length), R = reef[c], s = (R.s[0] + rand() * (R.s[1] - R.s[0])) * k;
      if (free(x, z, 3 + s * 0.8) && !nave(x, z) && !underTube(x, z)) beds[c].push({ x, y: ground(x, z) - 0.25, z, ry: rand() * 6.28, rx: (rand() - 0.5) * 0.3, rz: (rand() - 0.5) * 0.3, s, color: R.hues[Math.floor(rand() * R.hues.length)] });
    };
    for (let s = 205; s < track.length - 160; s += 7 / Math.max(0.3, density)) for (const side of [-1, 1]) {
      const lush = s > 1690 && s < 2190 ? 3 : 1; // the reef on the way down to the old town
      if (inTube(s, 0)) continue;
      for (let k = 0; k < lush; k++) if (rand() < 0.5 * lush) { track.pointAt(s + rand() * 6, side * (hw + 5 + rand() * rand() * 50), P); plant(P.x, P.z, lush > 1 ? 1.35 : 1); }
    }
    for (let k = 0; k < 260 * density; k++) plant((rand() * 2 - 1) * 800, (rand() * 2 - 1) * 600, 1.6);
    const living = stone({ roughness: 0.75 }, 0), before = living.onBeforeCompile; // (corals shine a little of their own)
    living.onBeforeCompile = (sh, r) => { before(sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.34; // (uGrain)'); };
    living.customProgramCacheKey = () => 'sunken-coral';
    reef.forEach((r, k) => { if (beds[k].length) scene.add(Object.assign(instanced(r.geo, living, beds[k], { cast: false }), { name: 'small' })); });
    const boulders = scatter(Math.round(330 * density), rand, [-900, 900, -720, 720], (x, z) => { const s = 1.5 + rand() * rand() * 9; return free(x, z, 5 + s * 1.3) && !nave(x, z) && !underTube(x, z) ? { x, y: ground(x, z) + s * 0.1, z, rx: rand() * 6, ry: rand() * 6, rz: rand() * 6, sx: s * 1.3, sy: s * 0.8, sz: s } : null; });
    scene.add(Object.assign(instanced(colored(new THREE.IcosahedronGeometry(1, 1), 0x5d7472, 0x86968a), stone({ flatShading: true }), boulders, { cast: false }), { name: 'small' }));

    // --- bubbles from vents along the road and out of the abyss, water falling in through the old dome -----------------------------------
    const bubbles = [];
    for (let s = 230; s < track.length - 100; s += 95) for (const side of [-1, 1]) {
      track.pointAt(s + rand() * 40, side * (hw + 6 + rand() * 26), P);
      if (free(P.x, P.z, 4)) bubbles.push({ x: P.x, y: ground(P.x, P.z), z: P.z, vx: 0.3, vy: 5.5, vz: 0.2, g: -0.6, life: 7, size: 0.34, wide: 2.2, wobble: 0.5, grow: 2 });
    }
    for (const z of [-430, -352, -318, -290, -200, -90, 40, 160, 270, 322, 356, 440]) bubbles.push({ x: abyssX(z) + (rand() - 0.5) * 20, y: FLOOR + 6, z, vx: 0.4, vy: 11, vz: 0.3, g: -0.5, life: 12, size: 0.62, wide: 8, wobble: 1.4, grow: 2.4 });
    const spray = [jets(bubbles, Math.round(20 + 14 * density), { color: 0x9afff2, k: 0.9 })];
    if (falls.length) spray.push(jets(falls.map(([x, z]) => ({ x, y: 66, z, vx: 0, vy: -2, vz: 0, g: 9, life: 3.6, size: 1.5, wide: 9, spread: 0.6, grow: 2.2 })), Math.round(170 * density) + 60, { add: false }));
    scene.add(...spray);

    // --- the glass tubes and what the flood does to them; everything that swims, crawls and patrols -----------------------------------------
    const flood = sunkenFlood({ scene, track, tunnels, late, cuts, mats, alarm, rand, density, ground, spray, grand, mesh, onRoad });
    const life = sunkenLife({ scene, track, index, rand, density, ground, top: TOP, abyss, abyssX, tunnels, kraken, bell, nave: NAVE, giant, lab: LAB, free, underGlass, mesh });

    // reflections: bright water above, dark towers round about, pale sand below
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * 6.283, h = 40 + rand() * 90, b = mesh(new THREE.BoxGeometry(16, h, 8), new THREE.MeshBasicMaterial({ color: i % 3 ? 0x12505c : 0xffc890 }), Math.cos(a) * 230, h / 2 - 20, Math.sin(a) * 230, 0, envScene, false);
      b.lookAt(0, b.position.y, 0);
      if (i % 3 === 0) b.scale.set(0.15, 0.3, 1);
    }
    mesh(new THREE.CircleGeometry(300, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x3a6a62 }), 0, -12, 0, 0, envScene, false);

    let split = false; // (the scatters are split up after this)
    return {
      life, landmark: { s: [NAVE.a + 55], range: 75 }, // up the nave
      zones: [{ a: street.a, b: street.b, grip: 0.88, drag: 0.02, spray: [0.7, 0.95, 0.95] }, ...flood.zones],
      onLap: (e) => { life.onLap(e); return flood.onLap(e); },
      onDrop: flood.onDrop,
      deed: (v, time) => (flood.exit && v.onSC && v.sc === flood.exit ? 'breakout' : life.deed(v, time)),
      update(dt, time, camera, focus) {
        SEA.time.value = time;
        if (!split) { split = true; hideFar(scene, { small: 280, kelp: 390, street: 430, big: 560 }); }
        for (const p of spray) p.material.uniforms.uPx.value = innerHeight * 0.9;
        flood.update(dt, time, focus);
        life.update(dt, time, focus);
      },
    };
  },
};
