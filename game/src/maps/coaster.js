// COASTER PARK: an amusement park at dusk that turns to night as the race goes on. The road comes in
// through a laughing clown's mouth and laps the park together with SCREAMLINE, a roller coaster as
// long as the track: its trains climb beside the start straight, dive across the road, go round their
// loop next to the road's own and skim the lagoon under the rings of fire. On the last lap the park
// loses its mind: every train runs at once, the log flume bursts and the coaster's station opens.
import * as THREE from 'three';
import { LAYOUTS, LAYOUT_SCALE } from './layouts.js';
import { rng, colored, merge, instanced, scatter } from '../scenery.js';
import { mountainRing } from '../terrain.js';
import { waterMaterial } from '../water.js';
import { TUNNEL_STYLES } from '../tunnel.js';
import { screamline, nuggetRun, flumeRun } from './coasterPath.js';
import { CoasterRide, buildFlume } from './coasterRide.js';
import { shared, paintMaterial, lampMaterial, bulbMaterial, Bulbs, beamMaterial, crowd, spray, flames, fireworks, glowMat, smooth, stripes, box, cyl, ball, bar } from './coasterKit.js';
import { pendulum, teacups, rainbowSlide, giantWheel, carousel, swingRide, dropTower, pirateShip, octopus, bumperCars, helterSkelter, bigTop, clownGate, stalls } from './coasterRides.js';
import { G, WATER, inLagoon, parkPaths, paintGround, buildGround, buildLagoon, spookTexture, hauntedHouse, coasterStation, goldGulch, grandstands, rideSigns, candyLane, giantDuck } from './coasterLands.js';

// the haunted house: the road runs through its hall (tunnel.js builds the walls, this map the house on top)
const SPOOK_TOP = 14;
TUNNEL_STYLES.spook = { profile: 'box', width: 3.4, height: 10.5, hull: 'slab', top: SPOOK_TOP, inner: spookTexture, glow: 0xffffff, glowI: 1.6, gutter: 'lava', lamps: null, slab: 0x3a3052, shade: 0.75 };

const CLOWN = 216; // where the clown stands over the road
const SHOW = 7.4; // seconds until the finale's shells go up again
const TRAINS = { usual: 8, last: 16 };
// where the road meets the coaster: [road s, the coaster's tag or metres along]: trains are timed to be there with the race
const MEETS = [[489, 'over'], [812, 'loop'], [1153, 1742], [2118, 2388], [2272, 2549], [2872, 'splash']];
const FLOOD = [2566, 2722], SPLASH = [2752, 2806]; // the burst flume's water, the wet patch under its splash
const DUSK = { top: 0x0e1c74, horizon: 0xffa06a, bottom: 0x3a2c4a, fog: 0x7a5c96, hemi: 0xb0a8ff, sun: 0xffa878, stars: 0.35 };
const NIGHT = { top: 0x050824, horizon: 0x4a2a7a, bottom: 0x14102a, fog: 0x33245a, hemi: 0x6a6cff, sun: 0xb48cff, stars: 1 };

export default {
  id: 'coaster',
  name: 'COASTER PARK',
  tagline: 'One lap with the biggest coaster in the world',
  weatherLabel: 'FAIRGROUND',
  layout: LAYOUTS.coaster,
  exposure: 1.02,
  envIntensity: 0.95,
  bloom: { strength: 0.32, radius: 0.45, threshold: 1.05 },
  fog: { color: DUSK.fog, density: 0.0005 },
  sky: {
    top: DUSK.top, horizon: DUSK.horizon, bottom: DUSK.bottom,
    sunDir: new THREE.Vector3(-0.8, 0.13, -0.42), sunColor: 0xff8a5a, sunSize: 0.0014, sunIntensity: 3, glow: 0.55,
    stars: DUSK.stars, clouds: 0.3, cloudColor: 0xc8509a, horizonSharp: 0.3, rays: 0.1,
  },
  sun: { color: DUSK.sun, intensity: 2.0 },
  hemi: { sky: DUSK.hemi, ground: 0x8a5a68, intensity: 1.45 },
  smoke: [0.82, 0.72, 0.8],
  underglow: true,
  headlights: true,
  trackStyle: {
    road: { base: '#423f49', line: '#fff0d0', edge: '#ffd24a', lanes: 3, roughness: 0.72, cracks: 0, patches: 1, wear: 0.8, seed: 233 },
    kerb: ['#e0203a', '#fff2dc'],
    barrier: { type: 'wall', color: 0xf2e6d8, height: 1.0, glow: [0xffb03a, 0xff5fa8], glowIntensity: 2.0 },
    embankment: 0x8a4a34,
    shoulder: 0x8a7268,
    shortcut: { color: 0x9a5a4a, guide: 0xffd23f, sign: 'STAFF ONLY ›' },
    rail: { glow: 0xffc23a, glowIntensity: 2.6, steel: 0xe8263e, under: 0x2a2434 },
    accent: '#ff3f6a',
  },

  build({ scene, track, index, density, envScene, sunDir, shortcut, jumps = [], rails = [], tunnels = [] }) {
    const before = new Set(scene.children), rand = rng(4711), hw = track.halfWidth, P = {}, U = shared(), thin = 0.45 + 0.55 * Math.min(1, density);
    const jump = jumps[0], loop = rails.find((r) => r.kind === 'loop'), twist = rails.find((r) => r.kind === 'corkscrew'), spook = tunnels[0];
    const K = { scene, paint: paintMaterial(0.24), lamp: lampMaterial(1.9), lamp2: lampMaterial(1.35), bulbMat: bulbMaterial(U), thin, rand, density };
    U.uFog.value = 0.0005;
    const free = (x, z, r) => index.nearest(x, z, 2).dist > hw + r;
    const gap = (s, side) => shortcut && shortcut.isGap(s, side);
    const within = (a, b, s, m = 0) => track.deltaS(a - m, s) >= 0 && track.deltaS(s, b + m) >= 0;
    const halt = shortcut.list.find((q) => q.a > 3200) || null; // the way through the station
    const way = halt || { path: { length: 255, pointAt: (u, lat, o) => track.pointAt(3340 + u, 34 + lat, o) } };

    // --- lines first: everything else keeps clear of them -------------------------------------------------
    const main = screamline(track, way), mine = nuggetRun(), run = flumeRun();
    const nearLine = (path, x, z, r) => { for (let i = 0; i < path.n; i += 3) if ((path.x[i] - x) ** 2 + (path.z[i] - z) ** 2 < r * r) return true; return false; };
    const lines = [main, mine, run].map((path) => ({ nearAny: (x, z, r) => nearLine(path, x, z, r) }));
    const offLines = (x, z, r) => !lines.some((l) => l.nearAny(x, z, r));

    // --- where the rides stand: [x, z, radius of the plaza, its colour] ---
    const SPOTS = { wheel: [-285, -50, 30, '#c83a5a'], carousel: [-578, 418, 18, '#e8283c'], swing: [-410, -272, 13, '#7a4cd0'], drop: [-30, -316, 11, '#2a5ac0'], ship: [76, -328, 15, '#a03a2a'], octopus: [668, 74, 17, '#2a6ac0'],
      bump: [-302, -348, 14, '#3a5ac8'], skelter: [-410, 66, 12, '#3a4a8a'], top: [572, -224, 24, '#c8323c'], skelter2: [318, -28, 12, '#3a4a8a'], carousel2: [70, 268, 17, '#e8283c'], swing2: [-120, 120, 13, '#7a4cd0'],
      pendulum: [706, -204, 18, '#1f8a8a'], cups: [702, 296, 17, '#c85a9a'], slide: [498, -312, 19, '#4a6ac8'], daisy: [446, -138, 13, '#c83a5a'] };
    const lamps = [], plazas = Object.values(SPOTS).map(([x, z, r, hue]) => ({ x, z, r, hue, path: Math.abs(x) < 480 && z < 330 && z > -360 && !(z < -240 && x < -100) })), paths = parkPaths(plazas);
    const open = (x, z, r) => free(x, z, r) && !inLagoon(x, z) && !plazas.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + r) && offLines(x, z, r + 2);

    // --- lamp posts along the road, their light on the ground ---
    const busy = (s) => jump.near(s, 22) || loop.inSpan(s, 34) || twist.inSpan(s, 24) || within(spook.a, spook.b, s, 26) || Math.abs(track.deltaS(s, CLOWN)) < 26;
    const poles = [], HUE = [0xffc070, 0xff9ac0, 0x9ad8ff];
    for (let s = 12, k = 0; s < track.length; s += 23, k++) for (const side of [-1, 1]) {
      if (busy(s) || gap(s, side) || (s > 3010 && s < 3650)) continue;
      track.pointAt(s, side * (hw + 3.4), P);
      if (inLagoon(P.x, P.z) || !free(P.x, P.z, 3) || !offLines(P.x, P.z, 3)) continue;
      poles.push({ x: P.x, y: P.y - 0.3, z: P.z, ry: P.heading, k });
      lamps.push({ x: P.x - P.rx * side * 2, z: P.z - P.rz * side * 2, hue: HUE[k % 3], r: 15 });
    }

    // --- along the park's paths: lamps, little tents ---
    const tents = [];
    for (const [x0, z0, xm, zm, x1, z1, w] of paths) {
      const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 13);
      for (let k = 1; k < n; k++) {
        const f = k / n, g = 1 - f, x = g * g * x0 + 2 * g * f * xm + f * f * x1, z = g * g * z0 + 2 * g * f * zm + f * f * z1, dx = g * (xm - x0) + f * (x1 - xm), dz = g * (zm - z0) + f * (z1 - zm), l = Math.hypot(dx, dz) || 1, sd = k % 2 ? 1 : -1;
        const px = x - (dz / l) * sd * (w / 2 + 1.4), pz = z + (dx / l) * sd * (w / 2 + 1.4), tx = x + (dz / l) * sd * (w / 2 + 6.5), tz = z - (dx / l) * sd * (w / 2 + 6.5);
        if (open(px, pz, 2)) { poles.push({ x: px, y: G - 0.1, z: pz, ry: Math.atan2(dx, dz), k }); lamps.push({ x: px, z: pz, hue: HUE[k % 3], r: 14 }); }
        if (open(tx, tz, 7) && !tents.some((t) => Math.hypot(t.x - tx, t.z - tz) < 13)) { tents.push({ x: tx, y: G, z: tz, ry: k, s: 0.9 + rand() * 0.35 }); lamps.push({ x: tx, z: tz, hue: HUE[(k + 1) % 3], r: 16, k: 0.4 }); }
      }
    }

    // --- the ground, the water -------------------------------------------------------------------------------
    const ground = buildGround({ scene, index, hw, material: paintGround(track, plazas, paths, lamps, rand) });
    const sea = { sunDir, deep: 0x0a2a5c, shallow: 0x1fa0b0, skyTop: 0x2a2470, skyHorizon: 0xff7f9a, sunColor: 0xffa080, spec: 6, ripple: 0.6 };
    const water = waterMaterial(sea), stream = waterMaterial({ ...sea, deep: 0x1a6a9a, shallow: 0x5fd8e8, ripple: 1.2 });
    buildLagoon({ scene, water, K });
    const supportsOk = (x, z, r) => free(x, z, r) && !(Math.hypot(x - SPOTS.octopus[0], z - SPOTS.octopus[1]) < 16);

    // --- SCREAMLINE and NUGGET RUN -----------------------------------------------------------------------------
    const cb = new Bulbs(K.bulbMat);
    const star = new CoasterRide({ scene, path: main, paint: K.paint, bulbs: cb, free: supportsOk, ground, trains: TRAINS.usual, most: TRAINS.last,
      look: { rail: 0xff2f4a, spine: 0xd81e3c, tie: 0xffd9a0, leg: 0xf4f0ff, every: 17, car: [0x18c8c0, 0xffd040], cars: 6, bulbs: [0xffc23a, 0xff5fa8, 0x35d6ff], gap: 4 } });
    const nugget = new CoasterRide({ scene, path: mine, paint: K.paint, bulbs: cb, free: supportsOk, ground, trains: 3,
      look: { rail: 0x8a8e98, spine: 0xa8703c, tie: 0x7a4c28, leg: 0xb07a48, wood: true, every: 7, car: [0x9a5a2c, 0xffb040], cars: 5, bulbs: [0xffa040], gap: 7 } });
    star.setTrains(TRAINS.usual, true); nugget.setTrains(3, true);
    cb.mesh(scene, thin).frustumCulled = false;

    // --- the rides ----------------------------------------------------------------------------------------------
    const at = (k) => { const [x, z] = SPOTS[k]; return [K, x, ground(x, z), z]; };
    const rides = [giantWheel(...at('wheel'), -Math.PI / 4), carousel(...at('carousel')), swingRide(...at('swing')), dropTower(...at('drop')), pirateShip(...at('ship'), 0), octopus(...at('octopus')),
      bumperCars(...at('bump'), Math.PI), helterSkelter(...at('skelter')), bigTop(...at('top')), helterSkelter(...at('skelter2'), 34), carousel(...at('carousel2'), 1.35), swingRide(...at('swing2'), 30),
      pendulum(...at('pendulum'), 0.5), teacups(...at('cups')), rainbowSlide(...at('slide'), 0.9), giantWheel(...at('daisy'), 0.5, 17)];
    const clown = clownGate(K, track.pointAt(CLOWN, 0));
    const house = hauntedHouse({ scene, track, tunnel: spook, K, top: SPOOK_TOP + 0.05, free, U });
    const station = coasterStation({ scene, sc: way, K, ground });
    const gulch = goldGulch({ scene, track, K, ground, free: (x, z, r) => free(x, z, r) && !inLagoon(x, z), rides: lines });
    rides.push(giantDuck(K, 340, 536));
    rideSigns({ scene, track, K, free, list: [[372, -1, 'SCREAMLINE', '#7a0f2a', 0xffe9a8], [905, -1, 'THE BLACK PUDDING', '#2a1a4a', 0xffc23a], [1556, -1, 'CANDY LANE', '#b02a78', 0xffffff], [1990, -1, 'OCTOPANIC', '#1a3a8a', 0xff9ac0], [2392, -1, 'SPLASH BAY', '#0a5a8a', 0xffffff], [3690, -1, 'WAY OUT (NOT YET)', '#1a6a3a', 0xffffff]] });
    const flume = buildFlume({ scene, path: run, paint: K.paint, water: stream, free, ground });

    // --- stalls, stands and the people ------------------------------------------------------------------------------
    const stands = [];
    const row = (s0, s1, side, lat = hw + 8.4, step = 8.2) => { for (let s = s0; s < s1; s += step) { track.pointAt(s, side * lat, P); if (busy(s) || gap(s, side) || !open(P.x, P.z, 6)) continue; const q = track.pointAt(s, 0, {}); stands.push({ x: P.x, y: ground(P.x, P.z), z: P.z, ry: Math.atan2(q.x - P.x, q.z - P.z) }); } };
    row(14, 190, 1); row(140, 192, -1); row(246, 340, -1); row(246, 330, 1); row(640, 700, 1); row(940, 1110, 1); row(1440, 1545, -1); row(1440, 1530, 1); row(1690, 1850, -1); row(2030, 2240, 1); row(2440, 2600, -1); row(2970, 3010, 1); row(3680, 3860, -1); row(3700, 3850, 1);
    stalls(K, stands);
    const people = grandstands({ scene, track, K, places: [[78, -1, 92, 0xe8283c], [-34, -1, 60, 0x2a6cff], [2990, 1, 34, 0x14b8b0], [1010, -1, 0.1, 0xff5fa8], [1760, -1, 56, 0xffa030], [2160, 1, 44, 0x8a4cff], [3925, 1, 60, 0xff5fa8]].filter((p) => p[2] > 1 && !gap(track.wrapS(p[0]), p[1])) });
    people.push(...station.people);
    for (const t of stands) for (let k = 0; k < 3; k++) if (rand() < 0.75) { const a = (rand() - 0.5) * 4.4, d = 3.8 + rand() * 1.4; const x = t.x + Math.cos(t.ry) * a + Math.sin(t.ry) * d, z = t.z - Math.sin(t.ry) * a + Math.cos(t.ry) * d; if (free(x, z, 2.2)) people.push({ x, y: t.y, z, ry: t.ry + (rand() < 0.6 ? 0 : Math.PI) + (rand() - 0.5) }); }
    for (const p of plazas) for (let k = 0; k < 16; k++) { const a = rand() * 6.283, r = p.r + 2 + rand() * 5, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; if (free(x, z, 3)) people.push({ x, y: ground(x, z), z, ry: rand() * 6.283 }); }
    for (let s = 0; s < track.length; s += 3.4) for (const side of [-1, 1]) { // along the barriers
      if (rand() > 0.3 * density || busy(s) || gap(s, side) || (s > 1150 && s < 1450) || (s > 3030 && s < 3300)) continue;
      track.pointAt(s, side * (hw + 2.4 + rand() * 1.2), P);
      if (free(P.x, P.z, 1.9) && !inLagoon(P.x, P.z)) people.push({ x: P.x, y: P.y - 0.25, z: P.z, ry: Math.atan2(-P.rx * side, -P.rz * side) + (rand() - 0.5) * 0.6 });
    }
    const cells = new Map(); // (drawn a patch at a time, so those out of sight cost nothing)
    for (const p of people) { const k = Math.floor(p.x / 200) + ',' + Math.floor(p.z / 200); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(p); }
    for (const list of cells.values()) scene.add(crowd(list, U, rand));

    // giant sweets along CANDY LANE and on the way down to the bay
    const sweets = [];
    for (const [s0, s1, side] of [[1580, 1690, -1], [1850, 1980, -1], [1930, 2020, 1], [2240, 2380, -1], [2250, 2290, 1], [2410, 2440, -1]]) for (let s = s0, k = 0; s < s1; s += 11, k++) {
      track.pointAt(s, side * (hw + 6.5 + (k % 2) * 4), P);
      if (!gap(s, side) && open(P.x, P.z, 3.4)) sweets.push({ x: P.x, y: P.y - 0.3, z: P.z, ry: P.heading, k: rand() * 40 | 0, s: 0.95 + rand() * 0.5 });
    }
    candyLane({ K, spots: sweets });

    // --- lamp posts, strings of bulbs over the road, trees, balloons ----------------------------------------------
    scene.add(instanced(merge([cyl(0.13, 0.24, 7.4, 0, 3.7, 0, 0x2a2a48, 8), box(2.6, 0.14, 0.14, 0, 7.1, 0, 0x2a2a48), cyl(0.5, 0.6, 0.7, 0, 0.35, 0, 0x2a2a48, 8), ball(0.2, 0, 7.6, 0, 0xffc040, 6)]), K.paint, poles));
    for (let h = 0; h < 3; h++) scene.add(instanced(merge([-1.2, 1.2].map((x) => colored(new THREE.SphereGeometry(0.46, 10, 8).translate(x, 6.75, 0), 0xffffff))), glowMat(HUE[h], 2.2), poles.filter((p) => p.k % 3 === h), { cast: false }));
    const fb = new Bulbs(K.bulbMat), HUES = [0xff4b5c, 0xffc23a, 0x35d6ff, 0xff7ad0, 0x7dff8a], masts = [];
    for (let s = 26, k = 0; s < track.length; s += 23, k++) {
      if (busy(s) || !(s < 340 || (s > 936 && s < 1110) || (s > 1430 && s < 1540) || (s > 2020 && s < 2250) || (s > 3690 && s < 3970)) || gap(s, 1) || gap(s, -1)) continue;
      const a = track.pointAt(s, -hw - 3, {}), c = track.pointAt(s, hw + 3, {});
      if (!offLines(a.x, a.z, 8) || !offLines(c.x, c.z, 8)) continue;
      masts.push({ x: a.x, y: a.y, z: a.z }, { x: c.x, y: c.y, z: c.z });
      fb.line([a.x, a.y + 10.4, a.z], [c.x, c.y + 10.4, c.z], 24, HUES, { sag: 1.7, ph: k * 0.3, wave: 8, size: 0.44 });
    }
    scene.add(instanced(cyl(0.14, 0.2, 10.8, 0, 5.2, 0, 0xf0e8f8, 7), K.paint, masts));
    // little striped tents along the paths
    [[0xe8283c, 0xfff0d4], [0x2a6cff, 0xffffff], [0x8a4cff, 0xffc23a]].forEach(([a, c], k) => {
      const mine = tents.filter((_, i) => i % 3 === k);
      scene.add(instanced(merge([stripes(12, 4, 0, 4, 3, [a, c]), stripes(12, 4.8, 3, 0.2, 7.4, [a, c]), cyl(0.06, 0.06, 2, 0, 8, 0, 0xffffff, 4), box(1.3, 0.7, 0.06, 0.65, 8.6, 0, a), box(2, 2.4, 0.1, 0, 1.2, 4, 0xffe0a0)]), K.paint, mine));
      for (const t of mine) for (let j = 0; j < 20; j++) { const an = j * 0.3142; fb.add(t.x + Math.cos(an) * 4.9 * t.s, G + 3.1 * t.s, t.z + Math.sin(an) * 4.9 * t.s, j % 2 ? 0xffd070 : 0xffffff, { ph: j / 6, size: 0.36 }); }
    });
    // trees: a belt round the park, more of them inside
    const treeOk = (x, z) => (open(x, z, 7) && free(x, z, 10) && z < 330 + (x > 190 ? 400 : 0) && !tents.some((t) => Math.hypot(t.x - x, t.z - z) < 8) && !sweets.some((t) => Math.hypot(t.x - x, t.z - z) < 6) && !stands.some((t) => Math.hypot(t.x - x, t.z - z) < 7) && !people.some((p) => Math.abs(p.x - x) < 3 && Math.abs(p.z - z) < 3) && !(x < -645 && Math.abs(z) < 270) ? { x, y: G - 0.2, z, ry: rand() * 6.28, s: 0.8 + rand() * 0.7 } : null);
    const treeSpots = scatter(Math.round(240 * density), rand, [-560, 560, -300, 300], treeOk);
    for (let s = 0; s < track.length; s += 7.5 / Math.max(0.3, density)) { track.pointAt(s, -(38 + rand() * 48), P); const t = treeOk(P.x, P.z); if (t) treeSpots.push({ ...t, s: t.s * 1.15 }); }
    scene.add(instanced(merge([cyl(0.3, 0.45, 3, 0, 1.5, 0, 0x5a3a2a, 5, true), ball(2.5, 0, 4.9, 0, 0x2f6a44, 7), ball(1.9, 0.5, 7.2, 0.2, 0x3a7a4a, 6), ball(1.2, -0.1, 9, 0, 0x4a8a50, 6)]), K.paint, treeSpots));
    treeSpots.forEach((t, i) => { if (i % 2) return; for (let k = 0; k < 14; k++) { const a = k * 1.25, f = k / 14, r = (2.7 - f * 1.9) * t.s; fb.add(t.x + Math.cos(a) * r, G + (3.4 + f * 5.8) * t.s, t.z + Math.sin(a) * r, i % 4 ? 0xffd890 : HUES[i % 5], { ph: rand(), rate: 0.3 + rand() * 0.4, size: 0.36 }); } });
    fb.mesh(scene, thin);

    // --- rings of fire over the lagoon ------------------------------------------------------------------------------
    const hoops = [], fire = [];
    for (const f of [0.2, 0.5, 0.8]) {
      const p = track.pointAt(jump.sLip + jump.gap * f, 0, {}), y = p.y + 5.4 + (f === 0.5 ? 1.2 : 0), R = 14.4;
      hoops.push(new THREE.TorusGeometry(R, 0.42, 7, 44).rotateY(p.heading).translate(p.x, y, p.z));
      for (const sd of [-1, 1]) hoops.push(new THREE.CylinderGeometry(0.35, 0.5, 9, 7).translate(p.x + p.rx * sd * R, -0.4, p.z + p.rz * sd * R));
      for (let k = 0; k < 46; k++) { const a = (k / 46) * Math.PI * 2; fire.push([p.x + p.rx * Math.cos(a) * R, y + Math.sin(a) * R, p.z + p.rz * Math.cos(a) * R]); }
    }
    scene.add(new THREE.Mesh(merge(hoops), new THREE.MeshStandardMaterial({ color: 0x4a2a20, emissive: 0xff5a10, emissiveIntensity: 1.1, roughness: 0.6 })));
    const blaze = flames(fire, Math.round(9 + 9 * density), U, rand, 2.1);
    scene.add(blaze);

    // --- water in the air: the flume's splash over the road, the coaster's fans, the burst pipe ---------------------
    const jets = [];
    for (let k = 0; k < 16; k++) jets.push({ x: 410 - k * 3.4, y: WATER, z: 496, dx: -7 + (rand() - 0.5) * 5, dy: 15 + rand() * 4, dz: k % 3 ? -13 - rand() * 9 : 5, spread: 2.4, life: 2.5, id: 0 });
    for (let k = 0; k < 12; k++) for (const sd of [-1, 1]) jets.push({ x: 290 - k * 2.6, y: WATER, z: 414, dx: -12, dy: 9, dz: sd * 9, spread: 2, life: 1.5, id: 1 });
    for (const [x, y, z] of [[528, 32, 500], [520, 30.4, 500], [512, 28.4, 499]]) for (let k = 0; k < 5; k++) jets.push({ x, y, z, dx: (rand() - 0.5) * 9, dy: 3 + rand() * 5, dz: -13 - rand() * 7, spread: 2.6, life: 2.9, id: 2 });
    const wash = spray(jets, Math.round(26 + 34 * density), U, { size: 1.25, gravity: 13, glow: 0.3 }, rand);
    scene.add(wash);
    const sheet = (a, b, w, y) => { const pos = [], uv = [], idx = [], n = Math.round((b - a) / 4); for (let i = 0; i <= n; i++) { const s = a + ((b - a) * i) / n; for (let j = 0; j <= 4; j++) { track.pointAt(s, -w + (j / 4) * 2 * w, P); pos.push(P.x, P.y + y, P.z); uv.push(j / 4, s / (2 * w)); if (i < n && j < 4) { const q = i * 5 + j; idx.push(q, q + 1, q + 5, q + 1, q + 6, q + 5); } } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; };
    const puddleMat = (hue, k) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uOn: { value: 0 }, uCol: { value: new THREE.Color(hue) } },
      vertexShader: 'varying vec2 vUv; varying vec3 vW; void main() { vUv = uv; vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }',
      fragmentShader: `uniform float uTime, uOn; uniform vec3 uCol; varying vec2 vUv; varying vec3 vW;
        float n(vec2 p) { return sin(p.x * 1.3 + uTime * 2.1) * sin(p.y * 1.1 - uTime * 1.7) + 0.6 * sin(p.x * 2.9 - p.y * 2.3 + uTime * 3.3) + 0.4 * sin(p.y * 5.1 + p.x * 3.7 - uTime * 4.0); }
        void main() { float h = n(vW.xz * ${k}), foam = smoothstep(0.9, 2.2, h + 0.8 * n(vW.zx * ${k} * 4.3 + h)) * 0.8; vec3 v = normalize(cameraPosition - vW); float f = pow(1.0 - max(0.0, v.y), 3.0);
          float edge = smoothstep(0.0, 0.14, vUv.x + h * 0.03) * smoothstep(1.0, 0.86, vUv.x + h * 0.03);
          gl_FragColor = vec4(uCol * (0.55 + 0.25 * h) + vec3(0.9, 0.55, 0.62) * f * 0.55 + foam * 0.55, uOn * edge * (0.62 + 0.3 * f + 0.2 * foam)); }` });
    const wetMat = puddleMat(0x2a6a8a, '0.5'), floodMat = puddleMat(0x1f7fa6, '0.42');
    const wetSheet = new THREE.Mesh(sheet(...SPLASH, hw + 0.4, 0.05), wetMat), floodSheet = new THREE.Mesh(sheet(...FLOOD, hw + 0.4, 0.09), floodMat);
    wetSheet.renderOrder = floodSheet.renderOrder = 2;
    scene.add(wetSheet, floodSheet);
    const wet = { a: SPLASH[0], b: SPLASH[1], grip: 0.8, drag: 0.03, spray: [0.75, 0.88, 1], on: false }, flood = { a: FLOOD[0], b: FLOOD[1], grip: 0.74, drag: 0.1, spray: [0.7, 0.88, 1], on: false };

    // --- searchlights, fireworks, balloons that got away, hot-air balloons ----------------------------------------------
    const beams = [[-350, -150], [-60, -250], [330, 40], [-300, 210], [470, 60]].map(([x, z], k) => { const m = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 20, 1, true).rotateX(Math.PI).translate(0, 0.5, 0), beamMaterial([0xbfd0ff, 0xffb0d8, 0xffe0a0, 0xa8f0ff, 0xd0b0ff][k], 0.16)); m.position.set(x, ground(x, z), z); m.scale.set(26, 420, 26); m.frustumCulled = false; m.renderOrder = 2; scene.add(m); return m; });
    const spots = [[-300, -230], [-120, -180], [60, -200], [240, 90], [0, 60], [-200, 170], [360, 180], [-620, -330], [-640, 260], [150, -520], [400, -430], [760, 40], [700, 420]];
    const big = []; // the finale's bigger shells, for the sound of them: [x, y, z, when]
    const shell = (k, i, spread) => { const [x, z] = spots[k % spots.length]; return [x + (rand() - 0.5) * 80, 5, z + (rand() - 0.5) * 80, 130 + rand() * 110, i % 4, i * spread + rand() * 0.3]; };
    const small = fireworks(Array.from({ length: 9 }, (_, i) => shell(i * 3 + 1, i, 0.9)), Math.round(60 + 90 * density), 14, U, rand), finale = Array.from({ length: 34 }, (_, i) => shell(i * 5, i, 0.21)), grand = fireworks(finale, Math.round(60 + 90 * density), SHOW, U, rand);
    for (const [x, y, z, h, , late] of finale) if (h > 165) big.push([x, y + h, z, late + 1]);
    scene.add(small, grand);
    const loose = new THREE.InstancedMesh(merge([ball(0.62, 0, 0, 0, 0xffffff, 9, 1, 1.2, 1), cyl(0.02, 0.02, 2, 0, -1.7, 0, 0xffffff, 3)]), K.paint, 60), floats = Array.from({ length: 60 }, (_, i) => { const t = stands[Math.floor(rand() * stands.length)]; loose.setColorAt(i, new THREE.Color(HUES[i % 5])); return { x: t.x + (rand() - 0.5) * 8, z: t.z + (rand() - 0.5) * 8, ph: rand() * 60, v: 2.2 + rand() * 1.8 }; });
    loose.frustumCulled = false;
    scene.add(loose);
    const airships = [];
    { // hot-air balloons, two of them low over the start
      const lathe = new THREE.LatheGeometry([[0.6, -13], [2.2, -11], [6.5, -5], [8.6, 1], [7.4, 6.2], [4, 9], [0, 10]].map(([x, y]) => new THREE.Vector2(x, y)), 20).toNonIndexed(), pos = lathe.attributes.position;
      [[-660, 60, 58, 0xff4b5c, 0xfff0d4, 1.5], [-700, -230, 95, 0x35c2ff, 0xffd040, 1.4], [-150, -560, 90, 0x9a5cff, 0xffc23a, 1.6], [420, -420, 70, 0xffa030, 0xe8283c, 1.5], [780, 230, 80, 0x14b8b0, 0xfff0d4, 1.6], [120, 640, 105, 0xff5fa8, 0xfff0d4, 1.5]].forEach(([x, z, y, a, b, s], k) => {
        const g = new THREE.Group(), geo = lathe.clone(), col = new Float32Array(pos.count * 3), ca = new THREE.Color(a), cb2 = new THREE.Color(b);
        for (let i = 0; i < pos.count; i += 3) { const an = Math.atan2(pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2), pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)), c = Math.floor(((an / Math.PI + 1) / 2) * 10) % 2 ? ca : cb2; for (let j = 0; j < 3; j++) col.set([c.r, c.g, c.b], (i + j) * 3); }
        geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
        const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide, emissive: 0xff9a50, emissiveIntensity: 0.25 });
        g.add(new THREE.Mesh(geo, mat), new THREE.Mesh(merge([box(1.8, 1.4, 1.8, 0, -16.5, 0, 0x6a4424), ...[-1, 1].flatMap((i) => [-1, 1].map((j) => bar([i * 0.8, -15.8, j * 0.8], [i * 1.4, -11.6, j * 1.4], 0.05, 0xd8c8a0, 4)))]), K.paint));
        g.scale.setScalar(s); scene.add(g);
        airships.push({ g, mat, x, y, z, ph: k * 1.9 });
      });
    }

    // --- beyond the park: dark hills with a town's lights at their feet ------------------------------------------------
    const hills = mountainRing({ inner: 1500, outer: 3000, segs: 120, rings: 7, peak: 340, snowLine: 9999, rock: 0x3a2c5a, grass: 0x2a2448, snow: 0x5a4a7a, seed: 5, baseY: -14 });
    scene.add(hills);
    const tb = new Bulbs(K.bulbMat);
    for (let k = 0; k < 900; k++) { const a = rand() * 6.283, r = 960 + rand() * rand() * 800, x = 20 + Math.cos(a) * r * 1.12, z = Math.sin(a) * r; tb.add(x, 3 + rand() * rand() * 26, z, [0xffc890, 0xffe8c0, 0xffa860, 0xa8d0ff][k % 4], { rate: 0, size: 1.3 }); }
    tb.mesh(scene).frustumCulled = false;
    const cars = [], CARS = [0xc83040, 0x3050c0, 0xe0e0e8, 0x28282f, 0xd8a030, 0x3a8a6a];
    for (let z = -246; z < 246; z += 3.1) for (const x of [-754, -731, -706, -683]) if (rand() < 0.62) cars.push({ x, y: G, z, ry: Math.PI / 2, color: CARS[Math.floor(rand() * 6)] });
    scene.add(instanced(merge([box(1.8, 0.75, 4.2, 0, 0.72, 0, 0xffffff), box(1.6, 0.6, 2.2, 0, 1.35, -0.2, 0x8890a0)]), K.paint, cars, { cast: false }));

    // reflections on the cars: bulbs all round
    for (let i = 0; i < 34; i++) { const a = (i / 34) * Math.PI * 2, h = 14 + rand() * 60, m = new THREE.Mesh(new THREE.BoxGeometry(5 + rand() * 9, h, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color([0xff5a70, 0xffc060, 0x50c8ff, 0xff80d0, 0x4a3060][i % 5]).multiplyScalar(i % 5 === 4 ? 1 : 0.85) })); m.position.set(Math.cos(a) * 220, h / 2 - 8, Math.sin(a) * 220); m.lookAt(0, m.position.y, 0); envScene.add(m); }
    { const m = new THREE.Mesh(new THREE.CircleGeometry(300, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x3a2c38 })); m.position.y = -12; envScene.add(m); }

    // --- what changes: the clock of the coasters, night falling, the last ride --------------------------------------------
    const meets = MEETS.map(([s, u]) => ({ s, t: main.timeAt(main.u[u] ?? u) }));
    const next = meets.map(() => ({ t: 0, eta: 0 })), due = [];
    const S = { clock: 0, slow: 0, wild: 0, dark: 0, final: false, lap: 1, floodT: -1, showT: -1, was: 0, since: 9, dash: 0, bang: 0, laugh: -99, water: 0, blaze: 0, fresh: true };
    const near = {}, m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), cA = new THREE.Color(), cB = new THREE.Color();
    const blend = (to, a, b, k) => to.copy(cA.set(a)).lerp(cB.set(b), k);
    let world = null, lastS = 0, speed = 60;
    const nightfall = (k) => {
      if (!world) return;
      const u = world.sky.material.uniforms;
      blend(u.uTop.value, DUSK.top, NIGHT.top, k); blend(u.uHorizon.value, DUSK.horizon, NIGHT.horizon, k); blend(u.uBottom.value, DUSK.bottom, NIGHT.bottom, k);
      u.uStars.value = DUSK.stars + (NIGHT.stars - DUSK.stars) * k; u.uClouds.value = 0.3 * (1 - 0.55 * k); u.uSunIntensity.value = 3 * (1 - k); u.uGlow.value = 0.55 * (1 - 0.75 * k);
      blend(scene.fog.color, DUSK.fog, NIGHT.fog, k); if (scene.background && scene.background.isColor) scene.background.copy(scene.fog.color);
      blend(world.hemi.color, DUSK.hemi, NIGHT.hemi, k); blend(world.sun.color, DUSK.sun, NIGHT.sun, k);
    };

    const own = new Set();
    for (const o of scene.children) if (!before.has(o)) o.traverse((m) => { if (m.material && (!m.material.isShaderMaterial || m.material === K.bulbMat)) own.add(m.material); });
    let parts = null; // everything standing about, with how far off it can still be made out
    const c3 = new THREE.Vector3();
    const listParts = () => {
      parts = [];
      scene.traverse((o) => {
        if (!own.has(o.material) || o.frustumCulled === false || !o.geometry || !o.geometry.attributes.position) return;
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        const r = o.geometry.boundingSphere.radius, all = (o.isInstancedMesh && o.boundingSphere) || o.geometry.boundingSphere;
        if (o.isPoints ? r > 90 : r > 14) return;
        parts.push({ o, c: all.center.clone(), r: all.radius, far: o.isPoints ? 800 : Math.max(240, 118 * r) });
      });
    };

    // what there is to hear (world.sound fades with the distance)
    const at3 = { x: 0, y: 0, z: 0, vol: 1 }, say = (name, x, y, z, vol, far = 280) => { if (Math.hypot(x - U.uFocus.value.x, z - U.uFocus.value.z) > far) return; at3.x = x; at3.y = y; at3.z = z; at3.vol = vol; world.sound(name, at3); };
    const noises = (dt, time, F, s, t, dash) => {
      const a = star.passing(F, 62, time), b = a ? null : nugget.passing(F, 48, time);
      if (a) say('coaster', a.x, a.y, a.z, 1); else if (b) say('coaster', b.x, b.y, b.z, 0.6);
      if (t < S.since) say('splash', 412, 1, 498, 1); // a boat comes off the chute
      if (dash && !S.dash) say('splash', 288, 1, 414, 0.9);
      if (Math.abs(time - S.laugh) > 15 && within(spook.a - 6, spook.b - 60, s)) { S.laugh = time; track.pointAt(s + 45, 0, P); say('cackle', P.x, P.y + 6, P.z, 1); }
      S.bang -= dt;
      if (S.final && S.bang <= 0) for (const [x, y, z, late] of big) { const q = S.showT - late; if (q >= 0 && q % SHOW < dt) { say('firework', x, y, z, 1, 700); S.bang = 0.5; break; } }
    };

    return {
      // small things far away are left out of the picture
      prepareView(focus, camera) {
        if (!parts) listParts();
        for (const p of parts) { c3.copy(p.c).applyMatrix4(p.o.matrixWorld); p.o.visible = c3.distanceTo(camera.position) - p.r < p.far; }
      },
      landmark: { s: [CLOWN], range: 45 }, // in the clown's mouth
      zones: [wet, flood],
      // what a car can be seen doing here: under a train, sideways under a train, through the station
      deed(v, time) {
        if (halt && v.onSC && v.sc === halt) return 'station';
        if (v.ride || v.air || !(star.near(v.x, v.y + 13, v.z, 25) || nugget.near(v.x, v.y + 13, v.z, 22))) return null;
        return v.drifting && v.speed > 15 && Math.floor(time * 20) % 2 ? 'slide' : 'train'; // (by turns: a slide counts as both)
      },
      onLap({ lap, laps, final, reset, world: w }) {
        world = w;
        if (reset) {
          Object.assign(S, { clock: meets[0].t - 11, slow: 0, wild: 0, dark: 0, final: false, floodT: -1, showT: -1, water: 0, fresh: true });
          star.setTrains(TRAINS.usual, true);
          star.steer(0, S.clock, 1, meets.slice(0, 4).map((m, k) => ({ t: m.t, eta: [11, 16, 25, 41][k] })), true); // (from the start line)
          flood.on = wet.on = false;
          small.visible = grand.visible = false;
          nightfall(0);
        }
        S.lap = lap; S.want = laps > 1 ? (lap - 1) / (laps - 1) : 0.4;
        if (halt) { world.setShortcut(halt, final && !reset); station.lamps.color.set(final && !reset ? 0x30ff50 : 0xff2020).multiplyScalar(3); }
        if (final && !reset) {
          S.final = true; S.floodT = 0; S.showT = 0;
          star.setTrains(TRAINS.last);
          return { title: 'LAST RIDE', sub: halt ? 'STATION OPEN - FLUME BURST' : 'THE FLUME HAS BURST' };
        }
        return null;
      },
      update(dt, time, camera, focus) {
        const F = focus || track.pointAt(0, 0, P);
        U.uTime.value = time; U.uPx.value = innerHeight * 0.9; U.uFocus.value.set(F.x, F.y, F.z);
        track.project(F.x, F.z, near.idx ?? -1, near);
        const s = near.s;
        if (dt > 0) { const v = Math.max(0, Math.min(110, track.deltaS(lastS, s) / dt)); speed += (v - speed) * Math.min(1, dt * 1.5); }
        lastS = s;
        S.wild += ((S.final ? 1 : 0) - S.wild) * Math.min(1, dt * 0.8);
        if (Math.abs((S.want || 0) - S.dark) > 0.002 && dt > 0) { S.dark += Math.max(-1, Math.min(1, (S.want || 0) - S.dark)) * Math.min(1, dt * 0.22); nightfall(S.dark); }
        U.uWild.value = S.wild;

        // the coaster: single trains are held back or hurried a little, so that one is there where the race
        // meets the line (a car takes some 2.5 s longer round the loop than the road below it)
        const rate = 1 + 0.45 * S.wild, late = s < 792 ? 2.5 : s < 910 ? (910 - s) / 47 : 0;
        due.length = 0;
        if (dt > 0) {
          for (let k = 0; k < meets.length; k++) {
            const m = meets[k], d = track.deltaS(s, m.s);
            if (d < 0 || d > 1500) continue;
            const v = speed + (62 - speed) * Math.min(1, d / 500), n = next[k];
            n.t = m.t; n.eta = d / Math.max(30, v) + (m.s > 910 && s < 910 ? late : 0);
            due.push(n);
          }
          due.sort((p, q) => p.eta - q.eta);
          star.steer(dt, S.clock, rate, due);
        }
        S.clock += dt * rate; S.slow += dt * (1 + S.wild * 0.5);
        star.update(S.clock, camera.position); nugget.update(S.slow, camera.position); flume.update(S.slow);
        for (const r of rides) r.update(dt, time, S.wild, F);
        clown.update(dt, time, S.wild, F);
        house.update(dt, time, s); gulch.update(dt, time);
        water.uniforms.uTime.value = time; stream.uniforms.uTime.value = time * 3;

        // splashes: a boat down the chute wets the road, the coaster throws two fans off the lagoon
        const on = wash.userData.on, t = flume.since(S.slow), dash = star.on(main.u.splash - 4, main.u.splash + 32) ? 1 : 0;
        on.x = smooth(0, 0.12, t) * smooth(1.5, 0.7, t); on.y += (dash - on.y) * Math.min(1, dt * 9);
        S.water += ((t > 0.7 && t < 3.6 ? 1 : 0) - S.water) * Math.min(1, dt * (t < 3.6 ? 5 : 0.8));
        wetMat.uniforms.uOn.value = S.water * 0.85; wetSheet.visible = S.water > 0.02;
        wet.on = S.water > 0.35;
        if (dt > 0 && world && world.sound) noises(dt, time, F, s, t, dash);
        S.since = t; S.dash = dash;
        // the burst flume: a jet of water first, then the road goes under
        if (S.floodT >= 0) S.floodT += dt;
        const f = smooth(2.5, 7, S.floodT);
        on.z = smooth(0, 1, S.floodT) * (0.8 + 0.2 * Math.sin(time * 3));
        floodMat.uniforms.uOn.value = f; floodSheet.visible = f > 0.01; flood.on = f > 0.5; flood.drag = 0.1 * f;

        // the rings flare up as someone comes to jump them
        const d = track.deltaS(s, jump.sLip);
        S.blaze += ((d < 190 && d > -80 ? 1 : 0.12 + 0.5 * S.wild) - S.blaze) * Math.min(1, dt * 3);
        blaze.material.uniforms.uBoost.value = S.blaze;

        // fireworks: a few now and then through the clown and on the way home; the finale never stops
        if (S.showT >= 0) S.showT += dt;
        const home = s > 3640 || (s > 120 && s < 900 && time > 20);
        if (!S.final && home && !small.visible) { small.visible = true; S.was = time; }
        if (small.visible) { small.material.uniforms.uT.value = time - S.was; if (time - S.was > 13 || S.final) small.visible = false; }
        grand.visible = S.final; grand.material.uniforms.uT.value = S.showT;

        beams.forEach((m, k) => { e4.set(0.32 + 0.24 * Math.sin(time * (0.31 + k * 0.05) + k), time * (0.23 + 0.04 * k) * (k % 2 ? 1 : -1) * (1 + S.wild) + k * 2, 0, 'YXZ'); m.quaternion.setFromEuler(e4); });
        for (let i = 0; i < floats.length; i++) { const b = floats[i], h = ((time + b.ph) * b.v) % 150; m4.makeTranslation(b.x + Math.sin(time * 0.4 + b.ph) * h * 0.08 + h * 0.16, 3.4 + h, b.z + Math.cos(time * 0.3 + b.ph) * h * 0.06); loose.setMatrixAt(i, m4); }
        loose.instanceMatrix.needsUpdate = true;
        for (const b of airships) { b.g.position.set(b.x + Math.sin(time * 0.05 + b.ph) * 12, b.y + Math.sin(time * 0.16 + b.ph) * 5, b.z); b.mat.emissiveIntensity = 0.24 + (Math.sin(time * 0.7 + b.ph * 3) > 0.7 ? 0.6 : 0); }
      },
    };
  },
};
