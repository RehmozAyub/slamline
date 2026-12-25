// THE BACKLOT: a film studio in late golden sun, five films being shot at once and the race running
// through all of them: the moon (built inside a sound stage, with a corkscrew through it), a western
// street and its steam train, a stunt jump over a row of buses, a jungle with an animatronic
// T-rex, a pirate ship in a storm made by a wave machine, and a miniature city with a man in a
// rubber suit stamping on it. Seen from the front they are worlds, from behind plywood and sandbags.
import * as THREE from 'three';
import { LAYOUTS } from './layouts.js';
import { lotY } from './studio.data.js';
import { fbm, buildTerrain, mountainRing } from '../terrain.js';
import { rng, colored, merge, instanced } from '../scenery.js';
import { addWorldDetail } from '../detail.js';
import { windowTextures, radialTexture, markText } from '../textures.js';
import { TUNNEL_STYLES, buildTunnels } from '../tunnel.js';
import { palmGeometry } from './coast.js';
import * as SET from './studioSets.js';
import * as PROP from './studioProps.js';
import { studioLife } from './studioLife.js';

const { smooth, glowMat, box, cyl, ball, bar, loft, PLY, TIMBER, STEEL, CREAM } = SET;
const TERRACOTTA = 0xc2542e, GOLD = 0xffc65a, NAME = 'TUMBLEDOWN';
// the moon's stage: the map builds its walls itself (the shell only tells the game it is dark in there)
TUNNEL_STYLES.moonstage = { profile: 'box', width: 24.5, height: 33.5, hull: 'none', inner: 'panels', glowI: 0, gutter: null, lamps: null, shade: 0.92 };
// stage 12, which the way through the fallen wall runs through (a shortcut's narrower road)
TUNNEL_STYLES.stage12 = { profile: 'box', width: 7, height: 11, hull: 'slab', top: 14.5, inner: 'panels', glow: 0xffffff, glowI: 0.2, gutter: null, lamps: 'strip', slab: 0xe8d6b4 };

// --- paint ---------------------------------------------------------------------------------------
// the lot's tarmac from above: service roads, parking bays, crossings, tyre marks. It is laid over the
// ground's own colours, so white means nothing painted.
const LOT = { x0: -960, z0: -620, w: 1960, h: 1160 };
function lotPaint(roads, rand) {
  const W = 3072, k = W / LOT.w, [c, g] = SET.canvas(W, Math.round(LOT.h * k));
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.scale(k, k); g.translate(-LOT.x0, -LOT.z0);
  for (let n = 0; n < 260; n++) { g.fillStyle = `rgba(90,70,50,${0.02 + rand() * 0.06})`; g.fillRect(LOT.x0 + rand() * LOT.w, LOT.z0 + rand() * LOT.h, 10 + rand() * 50, 6 + rand() * 40); }
  const line = (r, w, col, dash = []) => { g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash); g.beginPath(); r.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.stroke(); };
  g.lineJoin = 'round';
  for (const r of roads) line(r, 15, '#fff8ea');
  for (const r of roads) line(r, 13, '#7c746c');
  for (const r of roads) line(r, 0.6, '#f8e4a0', [5, 5]);
  g.setLineDash([]);
  return { map: SET.tex(c, false), g, line, flush() { this.map.needsUpdate = true; } };
}

// the inside of the moon's stage: black cloth, stars, a galaxy and a creased join here and there
function starCloth() {
  const [c, g] = SET.canvas(1024), rand = rng(77);
  g.fillStyle = '#020309'; g.fillRect(0, 0, 1024, 1024);
  for (let k = 0; k < 120; k++) { const t = k / 120, x = t * 1024, y = 420 + Math.sin(t * 5) * 90, r = 40 + rand() * 70, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${rand() < 0.5 ? '90,70,190' : '40,110,190'},0.16)`); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
  for (let k = 0; k < 900; k++) { const s = rand() ** 6 * 5 + 1; g.fillStyle = ['#fff', '#cfe2ff', '#ffe6c0'][k % 3]; g.globalAlpha = 0.4 + rand() * 0.6; g.beginPath(); g.arc(rand() * 1024, rand() * 1024, s, 0, 7); g.fill(); }
  g.globalAlpha = 1;
  return SET.tex(c);
}

function hillSign() {
  const [c, g] = SET.canvas(2048, 256);
  g.fillStyle = '#fffaf0'; g.font = '900 235px Bahnschrift, "Arial Black", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  [...NAME].forEach((ch, i) => { g.save(); g.translate(102 + i * 204.8, 136); if (i === 6) { g.translate(8, 12); g.rotate(0.3); } g.fillText(ch, 0, 0, 185); g.restore(); }); // (one letter has had enough)
  const t = SET.tex(c, false); t.wrapS = THREE.RepeatWrapping;
  return markText(t);
}

export default {
  id: 'studio',
  name: 'THE BACKLOT',
  tagline: 'Five films, one lap, no second takes',
  weatherLabel: 'GOLDEN HOUR',
  layout: LAYOUTS.studio,
  exposure: 1.08,
  envIntensity: 0.95,
  bloom: { strength: 0.24, radius: 0.4, threshold: 1.1 },
  fog: { color: 0xf0cc96, density: 0.00042 },
  sky: {
    top: 0x0a7ee0, horizon: 0xffda94, bottom: 0xb09070,
    sunDir: new THREE.Vector3(-0.78, 0.44, 0.5), sunColor: 0xffd08a, sunSize: 0.0012, sunIntensity: 7, glow: 0.45,
    stars: 0.001, clouds: 0.3, cloudColor: 0xfffaf0, horizonSharp: 0.5, rays: 0.05,
  },
  sun: { color: 0xffd494, intensity: 4.2 },
  hemi: { sky: 0xb4d0f4, ground: 0xc89058, intensity: 1.15 },
  smoke: [0.86, 0.76, 0.62],
  trackStyle: {
    road: { base: '#4a4644', line: '#fff4d8', edge: '#ffd24a', lanes: 3, roughness: 0.86, cracks: 0.6, patches: 4, wear: 0.9, seed: 212 },
    kerb: ['#c2542e', '#fff0d4'],
    barrier: { type: 'wall', color: 0xe6cfa4, height: 1.0 },
    embankment: 0xb09468,
    shoulder: 0xa89070,
    shortcut: { color: 0xa9835a, guide: 0xffd23f },
    rail: { glow: 0x8ad8ff, glowIntensity: 2.6, steel: 0x8a92a0, under: 0x20242e, foot: 0.6 },
    accent: '#ffb02e',
  },

  build({ scene, track, index, density, envScene, sunDir, shortcut, rails = [], jumps = [], banks = [], tunnels = [], crossings = [] }) {
    const rand = rng(1927), hw = track.halfWidth, L = track.length;
    const cork = rails[0] || null, jump = jumps[0] || null, bank = banks[0] || null, moon = tunnels[0] || null, cross = crossings[0] || null;
    const scs = shortcut ? shortcut.list : [];
    const scene12 = scs.find((q) => q.a > 1100 && q.a < 1500) || null; // the way through stage 12
    if (scene12) scene12.fence = false; // (a painted wall stands in the way instead)
    const gap = (s, side, m = 0) => shortcut && [-m, 0, m].some((d) => shortcut.isGap(track.wrapS(s + d), side));
    const at = (s, lat, o = {}) => track.pointAt(track.wrapS(s), lat, o);
    const face = (p, side) => Math.atan2(-side * p.rx, -side * p.rz); // looking at the road from that side of it

    // --- the ground: a flat lot, a hill of jungle, golden hills all round ---------------------------
    const off = (x, z) => Math.hypot(Math.max(0, x - 850, -900 - x), Math.max(0, z - 470, -530 - z));
    const groundY = (x, z) => {
      const d = off(x, z), wild = smooth(0.4, 4, lotY(x, z));
      const nat = -0.25 + lotY(x, z) + wild * (fbm(x * 0.02, z * 0.02, 3) - 0.35) * 9 + smooth(10, 400, d) * (26 + fbm(x * 0.006 + 5, z * 0.006, 4) * 120);
      const n = index.nearest(x, z, 3);
      if (!isFinite(n.dist)) return nat;
      const k = smooth(hw + 14, hw + 62, n.dist);
      return (n.y - 0.25 - Math.min(0.75, n.y * 0.6)) * (1 - k) + nat * k;
    };
    const roads = [
      [[-330, 118], [430, 118]], [[-330, 118], [-330, -60], [420, -60]], [[430, 118], [430, 285], [330, 285]], [[-20, 118], [-20, 285], [-380, 285]], [[-20, 118], [-20, -60]], [[185, 118], [185, -300], [-20, -300], [-20, -60]],
      [[-420, 372], [40, 372]], [[320, 372], [560, 372], [560, 60]], [[-640, 372], [-420, 372]], [[-640, 372], [-640, 250]], [[720, -60], [780, -200], [780, -420], [640, -480], [300, -480]], [[560, -60], [720, -60]],
    ];
    const paint = lotPaint(roads, rand);
    const bays = (x, z, n, ry) => { const { g } = paint; g.save(); g.translate(x, z); g.rotate(ry); g.strokeStyle = '#fff6e0'; g.lineWidth = 0.35; for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * 3, 0); g.lineTo(i * 3, 6); g.stroke(); } g.restore(); };
    for (const b of [[-300, 104, 30, 0], [-150, 104, 36, 0], [40, 104, 40, 0], [-300, -47, 60, 0], [40, -47, 40, 0], [-390, 380, 34, 0], [340, 380, 28, 0], [420, 130, 40, Math.PI / 2]]) bays(...b);
    const tarmac = new THREE.Color(0xd8b888), dirt = new THREE.Color(0xc8935a), moss = new THREE.Color(0x5c9038), arena = new THREE.Color(0xc07c48), straw = new THREE.Color(0xd4b064), scrub = new THREE.Color(0x7f8c48), wet = new THREE.Color(0x6e7a7a);
    const inBox = (x, z, x0, x1, z0, z1, m = 14) => smooth(-m, m, Math.min(x - x0, x1 - x, z - z0, z1 - z));
    const ground = buildTerrain({
      size: [2560, 1800], res: [190, 134], center: [-20, -25],
      // (the moon has a floor of its own, with a pit under the corkscrew)
      heightAt: (x, z) => { if (moon) { const n = index.nearest(x, z, 3), q = n.dist < 26 ? track.project(x, z) : null; if (q && q.s > moon.a + 14 && q.s < moon.b - 14) return -6; } return groundY(x, z); },
      colorAt: (c, x, y, z, ny) => {
        const n = fbm(x * 0.02, z * 0.02, 3);
        c.copy(tarmac).multiplyScalar(0.9 + n * 0.22);
        c.lerp(dirt, inBox(x, z, 380, 560, -120, 262) * 0.95);
        c.lerp(arena, inBox(x, z, 60, 420, -520, -352));
        c.lerp(wet, inBox(x, z, -930, -680, -520, -150) * 0.8);
        c.lerp(moss, Math.max(smooth(0.05, 0.8, lotY(x, z)), inBox(x, z, -520, 60, -620, -430)) * (0.75 + n * 0.4));
        const out = smooth(4, 60, off(x, z));
        if (out > 0) c.lerp(new THREE.Color().copy(straw).lerp(scrub, smooth(0.4, 0.66, fbm(x * 0.012 + 3, z * 0.012, 4)) * 0.8 + (1 - ny) * 0.8), out);
      },
      material: addWorldDetail(new THREE.MeshStandardMaterial({ vertexColors: true, map: paint.map, roughness: 0.93 }), { fine: [0.5, 0.22], macro: [0.014, 0.22], rough: 0.05 }),
    });
    { const p = ground.geometry.attributes.position, uv = ground.geometry.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - LOT.x0) / LOT.w, 1 - (p.getZ(i) - LOT.z0) / LOT.h); }
    scene.add(ground, mountainRing({ inner: 1150, outer: 3400, segs: 120, rings: 8, peak: 330, snowLine: 9999, rock: 0xa88c58, grass: 0xc8a45c, seed: 4, baseY: 0 }));

    // --- what things are made of, and what lights up when the sun goes down --------------------------------
    const M = {
      paint: addWorldDetail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }), { fine: [0.9, 0.16], macro: [0.03, 0.16], rough: 0.05, triplanar: true }),
      ply: new THREE.MeshStandardMaterial({ vertexColors: true, map: SET.plywood(), roughness: 0.9 }),
      wall: new THREE.MeshStandardMaterial({ vertexColors: true, map: SET.stageWall(), roughness: 0.85 }),
      west: new THREE.MeshStandardMaterial({ map: SET.westernFronts(), roughness: 0.9 }),
      leaf: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }),
      ship: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }),
      lamp: new THREE.MeshBasicMaterial({ vertexColors: true }), // the lamp towers
      bulb: new THREE.MeshBasicMaterial({ vertexColors: true }), // marquee bulbs, lit all day
      black: new THREE.MeshBasicMaterial({ color: 0x050507 }),
    };
    const night = { mats: [[M.lamp, 0.9, 5], [M.bulb, 1.7, 3.4]], pools: null, emissive: [] };
    const yard = new SET.Yard(scene, 240), signs = new SET.Signs();
    const people = [], cowboys = [], CLOTHES = [0xc2542e, 0x2f6a7a, 0xf0e2c4, 0xe0a83a, 0x7a3a5a, 0x4a7a4a, 0x26343c, 0xd8d0c0];
    const crowd = (list, x, y, z, ry, wave = 1) => list.push({ x, y, z, ry, s: 0.94 + rand() * 0.12, wave, color: CLOTHES[Math.floor(rand() * 8)] });
    const lampPools = [];
    const lampTower = (x, z, ry, h = 11) => {
      const y = groundY(x, z);
      yard.add(M.paint, SET.lampTower(h), x, y, z, ry); yard.add(M.lamp, SET.lampHead(h), x, y, z, ry);
    };
    // a flat: a painted front on plywood, propped up from behind
    const backs = {};
    const flat = (front, w, h, x, y, z, ry, returns = 2.6) => {
      const key = `${Math.round(w)}x${Math.round(h)}`;
      yard.add(front.mat, front.geo, x, y, z, ry);
      yard.add(M.ply, SET.plySheet(w, h, -0.12), x, y, z, ry);
      yard.add(M.paint, backs[key] ||= SET.flatBack(Math.round(w), Math.round(h)), x, y, z, ry, [w / Math.round(w), h / Math.round(h), 1]);
      if (returns) for (const s of [-1, 1]) yard.add(M.ply, colored(new THREE.PlaneGeometry(returns, h).rotateY(s * Math.PI / 2).translate(s * w / 2, h / 2, -returns / 2), 0xc8a080), x, y, z, ry);
    };

    // --- the numbered stages, the streets between them, trailers -------------------------------------
    const solid = []; // [x, z, r]: where something big stands
    const clear = (x, z, r) => index.nearest(x, z, 4).dist > hw + r;
    const stage = (no, x, z, w, h, d, ry, hex = 0xf6e6c8, title = null) => {
      const t = SET.stageGeo(w, h, d, hex);
      yard.add(M.wall, t.walls, x, -0.3, z, ry); yard.add(M.paint, t.trim, x, -0.3, z, ry);
      solid.push([x, z, Math.hypot(w, d) / 2]);
      const c = Math.cos(ry), s = Math.sin(ry), put = (lx, y, lz, a, fn) => fn(x + lx * c + lz * s, y, z - lx * s + lz * c, ry + a);
      for (const q of [1, -1]) {
        put(q * -w * 0.32, h * 0.66, q * (d / 2 + 0.3), q > 0 ? 0 : Math.PI, (X, Y, Z, A) => signs.add(String(no), h * 0.36, h * 0.36, X, Y, Z, A, { bg: '#c2542e', fg: '#fff4dc', px: 110 }));
        put(q * (w / 2 + 0.2), h * 0.62, 0, (q * Math.PI) / 2, (X, Y, Z, A) => signs.add(title && q > 0 ? title : `STAGE ${no}`, d * 0.62, d * 0.1, X, Y, Z, A, { bg: '#f6e6c8', fg: '#b04a28', px: 460 }));
      }
    };
    stage(3, -262, 205, 58, 19, 84, 0); stage(4, -178, 205, 58, 19, 84, 0, 0xf0d8b8);
    stage(5, 60, 205, 60, 21, 86, 0, 0xf6e6c8, 'NO TALKING. NO PARKING.'); stage(6, 128, 205, 52, 17, 86, 0, 0xe8d0b0); stage(8, 262, 205, 64, 22, 86, 0); stage(9, 340, 205, 56, 18, 84, 0, 0xf0d8b8);
    stage(10, -190, 30, 100, 20, 70, 0, 0xf0d8b8); stage(11, 90, 30, 110, 22, 60, 0); stage(14, 300, 45, 100, 18, 50, 0, 0xe8d0b0);
    stage(15, 85, -170, 120, 23, 80, 0, 0xf6e6c8, 'QUIET PLEASE'); stage(16, 290, -170, 110, 20, 84, 0); stage(17, -140, -120, 100, 17, 60, 0, 0xe8d0b0);
    stage(18, -260, 425, 90, 21, 64, 0, 0xf6e6c8, 'THE GOOD STAGE'); stage(19, -130, 428, 84, 18, 60, 0, 0xf0d8b8); stage(20, 420, 428, 90, 20, 60, 0); stage(21, 620, 200, 60, 20, 110, 0, 0xf0d8b8);
    stage(22, 800, -300, 60, 22, 100, 0); stage(23, 560, -500, 120, 21, 56, 0, 0xf6e6c8, 'FOLEY AND FOOTSTEPS'); stage(24, -560, 440, 90, 20, 60, 0);
    // the water tower
    const tower = { x: -86, z: 225 };
    yard.add(M.paint, SET.waterTower(), tower.x, -0.3, tower.z, 0.2);
    solid.push([tower.x, tower.z, 13]);
    // the name round the tank: a strip bent on to it, twice round
    const tankSign = (() => {
      const [c, g] = SET.canvas(2048, 256);
      g.fillStyle = '#f0e2c4'; g.fillRect(0, 0, 2048, 256);
      g.fillStyle = '#b04a28'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 118px Bahnschrift, sans-serif';
      for (const x of [512, 1536]) { g.fillText(NAME, x, 96, 860); g.font = '700 62px Bahnschrift, sans-serif'; g.fillText('P I C T U R E S', x, 196); g.font = '900 118px Bahnschrift, sans-serif'; }
      const t = SET.tex(c); return markText(t);
    })();
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(8.06, 8.06, 8.4, 40, 1, true), new THREE.MeshStandardMaterial({ map: tankSign, roughness: 0.6 }));
    tank.position.set(tower.x, 32.2, tower.z); tank.rotation.y = 0.4;
    scene.add(tank);
    // the trailers, the canteen tent
    const trailers = [0, 1, 2].map(SET.trailerGeo);
    const camp = (x, z, n, ry, step = 13) => { for (let i = 0; i < n; i++) { const X = x + Math.cos(ry) * i * step * -1, Z = z + Math.sin(ry) * i * step; if (clear(X, Z, 8)) { yard.add(M.paint, trailers[Math.floor(rand() * 3)], X, groundY(X, Z), Z, ry); solid.push([X, Z, 6]); } } };
    camp(-590, 330, 9, Math.PI / 2 * 0 + Math.PI, 11); camp(-600, 368, 6, Math.PI, 11); camp(760, -110, 8, Math.PI / 2, 12); camp(842, -80, 6, Math.PI / 2, 12); camp(-90, 60, 5, Math.PI / 2, 12); camp(400, 70, 3, 0, 9);

    // --- the start straight: palms, lamps, the gate, a wall of film posters ---------------------------------
    {
      const palms = [], g = palmGeometry();
      for (let s = L - 250; s < L + 236; s += 16) for (const side of [-1, 1]) { const p = at(s, side * (hw + 6)); palms.push({ x: p.x, y: -0.4, z: p.z, ry: rand() * 6.28, s: 1.05 + rand() * 0.4 }); }
      for (let s = 470; s < 640; s += 15) for (const side of [-1, 1]) { const p = at(s, side * (hw + 6)); palms.push({ x: p.x, y: -0.4, z: p.z, ry: rand() * 6.28, s: 1 + rand() * 0.4 }); }
      for (const r of [roads[0], roads[6], roads[1].slice(1)]) for (let x = r[0][0]; x < r[1][0]; x += 34) if (clear(x, r[0][1] - 10, 4)) palms.push({ x, y: -0.4, z: r[0][1] - 9.5, ry: rand() * 6.28, s: 0.9 + rand() * 0.4 });
      scene.add(instanced(g, M.leaf, palms));
      // the studio gate
      const p = at(96, 0), T = hw + 6.5;
      for (const sd of [-1, 1]) {
        const q = at(96, sd * T);
        yard.add(M.wall, SET.stageGeo(7, 15, 7, CREAM).walls, q.x, -0.3, q.z, p.heading);
        yard.add(M.paint, merge([box(8, 1.2, 8, 0, 0.6, 0, TERRACOTTA), box(8, 0.8, 8, 0, 15, 0, TERRACOTTA), box(5.6, 3, 5.6, 0, 16.9, 0, CREAM), colored(new THREE.ConeGeometry(5, 3.4, 4).rotateY(Math.PI / 4).translate(0, 20, 0), TERRACOTTA), cyl(0.12, 0.12, 5, 0, 23.5, 0, STEEL, 6)]), q.x, -0.3, q.z, p.heading);
      }
      const arch = [];
      for (let k = 0; k < 16; k++) { const a = (k / 16) * 2 - 1, b = ((k + 1) / 16) * 2 - 1, y = (t) => 12 + 3.6 * (1 - t * t); arch.push(bar([a * T, y(a), 0], [b * T, y(b), 0], 0.9, TERRACOTTA), bar([a * T, y(a) - 2.6 + 1.3 * a * a, 0], [b * T, y(b) - 2.6 + 1.3 * b * b, 0], 0.5, TERRACOTTA), bar([a * T, y(a), 0], [a * T, y(a) - 2.6, 0], 0.25, TERRACOTTA)); }
      yard.add(M.paint, merge(arch), p.x, -0.3, p.z, p.heading);
      for (const f of [0, Math.PI]) signs.add(`${NAME} PICTURES`, 21, 2.9, p.x - Math.cos(f) * 0.6, 18.2, p.z, p.heading + Math.PI + f, { bg: '#b04a28', fg: '#ffe9bc', rim: '#ffcf6a' });
      const bulbs = []; for (let k = 0; k <= 30; k++) for (const y of [16.55, 19.85]) for (const z of [-0.75, 0.75]) bulbs.push(ball(0.16, -10.5 + k * 0.7, y, z, 0xffd890, 1, 1, 1, 5));
      yard.add(M.bulb, merge(bulbs), p.x, 0, p.z, p.heading);
      yard.add(M.paint, box(21.4, 3.3, 0.9, 0, 18.2, 0, 0x6a2a18), p.x, 0, p.z, p.heading);
      // posters of the studio's great flops
      const POSTERS = [['THE MOON IS\nMADE OF PLYWOOD', '#10183a', '#a8d8ff'], ['HIGH TIME AT\nHOLLOW CREEK', '#7a3418', '#ffd890'], ['DINNER WITH\nDINOSAURS', '#1c4a24', '#ffe060'], ['THE DAMP\nBUCCANEER', '#143c48', '#ffe6b0'], ['RUBBER\nTERROR', '#4a1a6a', '#d8f050'], ['THE LAST\nSEQUEL 4', '#5a1420', '#ffe0d0'], ['FAST AND\nPUNCTUAL', '#c85a1a', '#fff4d0'], ['MY COUSIN\nTHE FOG', '#3a4450', '#dce8f0']];
      let k = 0;
      for (const [s, side] of [[L - 205, 1], [L - 165, 1], [L - 125, 1], [L - 85, 1], [L - 40, 1], [20, 1], [L - 225, -1], [L - 150, -1], [500, 1], [545, 1], [595, 1], [530, -1]]) {
        const q = at(s, side * (hw + 13.5)), ry = face(q, side), [t, bg, fg] = POSTERS[k++ % 8];
        signs.add(t, 15, 8, q.x, 7, q.z, ry, { bg, fg, px: 560, rim: fg });
        yard.add(M.paint, merge([box(15.6, 8.6, 0.4, 0, 7, -0.25, 0x3a2a20), box(0.5, 4, 0.5, -5, 1.5, -0.4, STEEL), box(0.5, 4, 0.5, 5, 1.5, -0.4, STEEL)]), q.x, -0.3, q.z, ry);
      }
    }

    // --- the moon, in the biggest stage on the lot ---------------------------------------------------------
    const moonLife = [];
    if (moon) {
      const W = hw + 24, H = 33, a = moon.a, b = moon.b, mid = at((a + b) / 2, 0), D = b - a, h = mid.heading;
      const cloth = starCloth(); cloth.repeat.set(1, 1);
      const inside = new THREE.Mesh(new THREE.BoxGeometry(W * 2, H, D - 0.6), new THREE.MeshBasicMaterial({ map: cloth, side: THREE.BackSide, color: 0xffffff }));
      { const uv = inside.geometry.attributes.uv, n = [[D, H], [D, H], [W * 2, D], [W * 2, D], [W * 2, H], [W * 2, H]]; for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) uv.setXY(f * 4 + i, uv.getX(f * 4 + i) * n[f][0] / 46, uv.getY(f * 4 + i) * n[f][1] / 46); inside.geometry.setIndex([...inside.geometry.index.array].filter((_, i) => i < 18)); } // (no end walls, they have doors; no floor)
      inside.position.set(mid.x, H / 2 - 0.5, mid.z); inside.rotation.y = h;
      scene.add(inside);
      const shell = SET.stageGeo(W * 2 + 3, H + 2, D, 0xf6e6c8), door = 16, dh = 19;
      { // the walls without the two ends, then the ends round their doorways
        const keep = (g, f) => { const p = g.attributes.position, out = {}; for (const k of ['position', 'normal', 'color', 'uv']) out[k] = []; for (let i = 0; i < p.count; i += 3) if (f((p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3)) for (const k of Object.keys(out)) { const t = g.attributes[k]; for (let j = 0; j < 3; j++) for (let c = 0; c < t.itemSize; c++) out[k].push(t.array[(i + j) * t.itemSize + c]); } const n = new THREE.BufferGeometry(); for (const k of Object.keys(out)) n.setAttribute(k, new THREE.Float32BufferAttribute(out[k], g.attributes[k].itemSize)); return n; };
        yard.add(M.wall, keep(shell.walls, (x) => Math.abs(x) > W), mid.x, -0.3, mid.z, h);
        yard.add(M.paint, keep(shell.trim, (x, y, z) => y > H - 2 || Math.abs(x) > W + 1), mid.x, -0.3, mid.z, h);
        for (const e of [-1, 1]) {
          const parts = [], wall = (w, hh, x, y) => { const g = new THREE.PlaneGeometry(w, hh), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * w / 8, uv.getY(i) * hh / 8); parts.push(colored(g.translate(x, y, 0), 0xf6e6c8)); };
          for (const s of [-1, 1]) wall(W + 1.5 - door, H + 2, s * (door + W + 1.5) / 2, (H + 2) / 2);
          wall(door * 2, H + 2 - dh, 0, (H + 2 + dh) / 2);
          const p = at(e < 0 ? a : b, 0), ry = h + (e < 0 ? Math.PI : 0);
          yard.add(M.wall, merge(parts), p.x, -0.3, p.z, ry);
          yard.add(M.black, merge(parts), p.x - Math.sin(ry) * 0.5, -0.3, p.z - Math.cos(ry) * 0.5, ry + Math.PI);
          yard.add(M.paint, merge([box(1.4, dh, 1.6, -door, dh / 2, 0, TERRACOTTA), box(1.4, dh, 1.6, door, dh / 2, 0, TERRACOTTA), box(door * 2 + 1.4, 1.4, 1.6, 0, dh, 0, TERRACOTTA), ...[-1, 1].flatMap((s) => [box(12, dh - 1, 0.5, s * (door + 6.8), dh / 2, 0.7, 0x2f5a5e), ...[0, 1, 2, 3].map((k) => box(0.25, dh - 1, 0.2, s * (door + 2.4 + k * 3), dh / 2, 1, 0x24484c))])]), p.x, -0.3, p.z, ry);
          const cx = Math.cos(ry), sx = Math.sin(ry), Q = (lx, y, lz) => [p.x + lx * cx + lz * sx, y, p.z - lx * sx + lz * cx, ry];
          signs.add('THE MOON IS MADE OF PLYWOOD', 30, 3, ...Q(0, dh + 3.6, 0.3), { bg: '#10183a', fg: '#a8d8ff', rim: '#a8d8ff' });
          signs.add('7', 9, 9, ...Q(-25, H - 7, 0.3), { bg: '#c2542e', fg: '#fff4dc', px: 250 });
          signs.add('NO GRAVITY PAST THIS POINT', 14, 1.4, ...Q(24, dh + 3.4, 0.3), { bg: '#f0c030', fg: '#20140a' });
        }
      }
      // the moon's surface: dust, craters, a base under domes, the crew that is meant to be out of shot
      const fl = new THREE.PlaneGeometry(W * 2, D, 34, 90).rotateX(-Math.PI / 2), fp = fl.attributes.position, craters = Array.from({ length: 34 }, () => [(rand() < 0.5 ? -1 : 1) * (hw + 6 + rand() * 18), (rand() - 0.5) * D, 2 + rand() * 4.5]);
      for (let i = 0; i < fp.count; i++) {
        const x = fp.getX(i), z = fp.getZ(i), side = smooth(hw + 2, hw + 8, Math.abs(x));
        let y = -0.12 + side * (fbm(x * 0.12 + 40, z * 0.12, 3) - 0.3) * 2.6;
        for (const [cx, cz, r] of craters) { const d = Math.hypot(x - cx, z - cz) / r; if (d < 1.5) y += (d < 1 ? -0.9 * (1 - d * d) + 0.7 * d ** 4 : 0.7 * (1.5 - d) * 2) * r * 0.24 * side; }
        const s = (a + b) / 2 + z, pit = cork ? smooth(cork.s0 - 1, cork.s0 + 6, s) * (1 - smooth(cork.s1 - 6, cork.s1 + 1, s)) * (1 - smooth(hw + 5, hw + 10, Math.abs(x))) : 0;
        fp.setY(i, (y - (side < 0.02 ? 0.12 : 0)) * (1 - pit) - 4.6 * pit);
      }
      fl.computeVertexNormals();
      const dust = new THREE.Mesh(fl, addWorldDetail(new THREE.MeshStandardMaterial({ color: 0xaab0bc, emissive: 0x4a5670, emissiveIntensity: 0.75, roughness: 1 }), { fine: [0.7, 0.6], macro: [0.05, 0.5], rough: 0 }));
      dust.position.set(mid.x, 0, mid.z); dust.rotation.y = h; dust.receiveShadow = true;
      scene.add(dust);
      const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: 0x5a6a88, emissiveIntensity: 0.35 });
      const dome = (r) => merge([colored(new THREE.SphereGeometry(r, 18, 8, 0, 6.283, 0, 1.57), 0xe8ecf4), cyl(r * 1.04, r * 1.04, 0.8, 0, 0.3, 0, 0xd0703a, 18), box(2, 2.6, 1.6, 0, 1.3, r, 0xc0c6d0)]);
      for (const [ds, lat, r] of [[-62, -24, 6], [-48, -29, 4], [30, 26, 7], [48, 29, 4.5]]) {
        const p = at((a + b) / 2 + ds, lat);
        yard.add(skin, dome(r), p.x, -0.2, p.z, face(p, Math.sign(lat)));
        yard.add(M.bulb, merge([box(0.8, 0.7, 0.2, 0, r * 0.5 + 1.6, r * 0.82, 0x80e0ff), box(1.3, 0.3, 0.2, 0, 3, r + 0.85, 0xffb040)]), p.x, -0.2, p.z, face(p, Math.sign(lat)));
      }
      const rocket = merge([loft([[0, 0, 0, 1.7, 1.7], [0, 4, 0, 2.2, 2.2], [0, 9, 0, 2, 2], [0, 13, 0, 1.2, 1.2], [0, 15.5, 0, 0.1, 0.1]], (t) => (t > 0.72 ? 0xd8402a : Math.floor(t * 9) % 4 === 1 ? 0xd8402a : 0xf0f0f4), 16), ...[0, 2.1, 4.2].map((q) => colored(new THREE.BoxGeometry(0.3, 5, 2.6).translate(0, 1, 2.6).rotateY(q), 0xd8402a))]);
      const rp = at(b - 34, -25); yard.add(skin, rocket, rp.x, 1.6, rp.z, 0);
      const crewP = [[a + 20, 19], [a + 23, 20.5], [a + 18, 22], [b - 26, 20], [b - 22, 22]];
      for (const [s, lat] of crewP) { const p = at(s, lat); crowd(people, p.x, -0.1, p.z, face(p, 1), 0.3); }
      const lamps = []; for (let s = a + 12; s < b - 6; s += 14) for (const lat of [-26, -13, 13, 26]) lamps.push([s, lat]);
      for (const [s, lat] of lamps) { const p = at(s, lat); yard.add(M.black, box(0.9, 0.9, 0.9, 0, 0, 0, 0), p.x, H - 2.2, p.z, 0); yard.add(M.bulb, colored(new THREE.CircleGeometry(0.42, 10).rotateX(Math.PI / 2), 0x9cc4ff), p.x, H - 2.7, p.z, 0); }
      moonLife.push({ a, b, mid, H });
    }

    // --- the western street: painted fronts, porches, and nothing behind them -------------------------------
    {
      const SIGNS = [['SALOON', '#7a2a18'], ['SHERIFF', '#3a2a1c'], ['BANK. PLEASE ROB', '#2e4a4a'], ['HOTEL. NO ROOMS, NO WALLS', '#6a2e1c'], ['UNDERTAKER', '#1c1814'], ['BARBER AND DENTIST', '#8a3a24'], ['GENERAL STORE', '#4e2a18'], ['TELEGRAPH', '#5a4a20'], ['LIVERY', '#3a4a2a'], ['ASSAY OFFICE', '#5a2a3a'], ['JAIL. DOOR DOES NOT LOCK', '#2a2a30'], ['LAWYER. OUTLAW. BOTH', '#4a3414']];
      const fronts = {};
      let n = 0;
      for (const side of [-1, 1]) for (let s = 652; s < 902;) {
        const cell = (n * 3 + (side > 0 ? 4 : 0)) % 8, w = 11 + Math.floor(rand() * 4) * 1.5, h = 8 + Math.floor(rand() * 3) * 1.5, p = at(s + w / 2, side * (hw + 8.2)), ry = face(p, side);
        const geo = fronts[`${w},${h},${cell}`] ||= (() => { const g = SET.cellUV(new THREE.PlaneGeometry(w, h), cell, 4, 2).translate(0, h / 2, 0); return colored(g, 0xffffff); })();
        flat({ mat: M.west, geo }, w, h, p.x, -0.25, p.z, ry, 1.6);
        const cap = n % 3; // three kinds of top
        yard.add(M.paint, merge([box(w + 0.5, 0.5, 0.7, 0, h, 0.1, 0x4a2a18), ...(cap === 0 ? [box(w * 0.6, 1.7, 0.3, 0, h + 0.9, 0, 0xc89a5c), box(w * 0.64, 0.3, 0.6, 0, h + 1.8, 0.1, 0x4a2a18)] : cap === 1 ? [box(w * 0.36, 1.3, 0.3, 0, h + 0.7, 0, 0xc89a5c), box(w * 0.4, 0.3, 0.6, 0, h + 1.4, 0.1, 0x4a2a18)] : []),
          box(w, 0.35, 4, 0, 0.2, 2, 0x9a6c40), box(w + 0.2, 0.25, 4.3, 0, h * 0.45, 2.1, 0x7a4a2c), ...[-1, -0.33, 0.33, 1].map((k) => box(0.22, h * 0.45, 0.22, k * (w / 2 - 0.3), h * 0.225, 4, 0xe0c090)),
          box(w - 1, 0.12, 0.12, 0, 1.2, 4, 0xe0c090)]), p.x, -0.25, p.z, ry);
        const [t, bg] = SIGNS[n % 12], c = Math.cos(ry), sn = Math.sin(ry);
        signs.add(t, w * 0.66, w * 0.1, p.x + sn * 0.2, h * 0.565 - 0.1, p.z + c * 0.2, ry, { bg, fg: '#ffe0a0', px: 700, font: '900 96px Georgia, "Times New Roman", serif' });
        if (n % 2 === 0) crowd(cowboys, p.x + sn * 3 + c * (rand() * 6 - 3), 0.15, p.z + c * 3 - sn * (rand() * 6 - 3), ry);
        if (n % 3 === 1) crowd(cowboys, p.x + sn * 2.6 + c * 3, h * 0.45 + 0.05, p.z + c * 2.6 - sn * 3, ry);
        if (n % 4 === 2) yard.add(M.paint, merge([cyl(0.5, 0.45, 1.1, 0, 0.75, 0, 0x7a4a26), cyl(0.5, 0.45, 1.1, 1.1, 0.75, 0.3, 0x7a4a26), cyl(0.5, 0.45, 1.1, 0.5, 1.8, 0.1, 0x8a5a30), cyl(0.53, 0.53, 0.1, 0.5, 2.1, 0.1, 0x3a3a3c)]), p.x + sn * 2.6 - c * 3, -0.2, p.z + c * 2.6 + sn * 3, ry);
        s += w + 1.1; n++;
      }
      // cactus on wheels, a wind pump, the desert at the end of the street
      const cactus = merge([cyl(0.5, 0.55, 5, 0, 2.7, 0, 0x4a8040, 9), ball(0.5, 0, 5.2, 0, 0x4a8040), bar([0, 2.4, 0], [1.6, 2.6, 0], 0.62, 0x4a8040), cyl(0.33, 0.33, 2.2, 1.6, 3.6, 0, 0x4a8040, 8), bar([0, 3.2, 0], [-1.3, 3.3, 0], 0.55, 0x4a8040), cyl(0.3, 0.3, 1.5, -1.3, 4, 0, 0x4a8040, 8), box(1.8, 0.2, 1.8, 0, 0.35, 0, TIMBER), ...[[-0.7, -0.7], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7]].map(([x, z]) => box(0.12, 0.3, 0.3, x, 0.15, z, 0x202024))]);
      for (const [s, lat] of [[636, 17], [628, -16], [908, 17], [912, -18], [972, 18], [980, -17], [992, 21], [1008, -19]]) { const p = at(s, lat); yard.add(M.paint, cactus, p.x, -0.25, p.z, rand() * 6, 0.9 + rand() * 0.5); }
      const bd = new THREE.MeshStandardMaterial({ map: SET.backdropSky('desert'), roughness: 0.95 });
      yard.add(bd, colored(new THREE.PlaneGeometry(120, 30).translate(0, 15, 0), 0xffffff), 448, -0.3, -196, 0);
      yard.add(M.ply, SET.plySheet(120, 30, -0.3), 448, -0.3, -196, 0); yard.add(M.paint, SET.scaffold(120, 30, 4), 448, -0.3, -196, 0);
      solid.push([448, -196, 62]);
      signs.add('HOLLOW CREEK\nPOPULATION: UNION', 9, 4, at(622, 17).x, 4.2, at(622, 17).z, Math.PI * 0.9, { bg: '#c89a5c', fg: '#4a2414', px: 600, font: '900 96px Georgia, serif' });
      yard.add(M.paint, merge([box(0.35, 5, 0.35, -3.5, 2.5, -0.3, TIMBER), box(0.35, 5, 0.35, 3.5, 2.5, -0.3, TIMBER)]), at(622, 17).x, -0.3, at(622, 17).z, Math.PI * 0.9);
    }

    // --- the prop yard: what is left of older films -----------------------------------------------------------
    {
      const saucer = merge([colored(new THREE.SphereGeometry(7, 26, 10).scale(1, 0.24, 1).translate(0, 3.6, 0), 0xb8c0c8), colored(new THREE.SphereGeometry(3, 16, 8, 0, 6.3, 0, 1.6).translate(0, 4.6, 0), 0x6ad8c8), colored(new THREE.TorusGeometry(6.4, 0.3, 6, 26).rotateX(Math.PI / 2).translate(0, 3.6, 0), 0xd8402a), ...[0, 2.1, 4.2].map((a) => bar([Math.cos(a) * 3, 3, Math.sin(a) * 3], [Math.cos(a) * 5, 0, Math.sin(a) * 5], 0.4, STEEL))]);
      const donut = merge([colored(new THREE.TorusGeometry(4, 1.9, 12, 30), 0xd89848), colored(new THREE.TorusGeometry(4, 1.96, 12, 30).scale(1, 1, 0.8).translate(0, 0, 0.5), 0xf078a8), ...Array.from({ length: 34 }, () => { const a = rand() * 6.28, r = 2.7 + rand() * 2.6; return box(0.9, 0.22, 0.22, 0, 0, 0, [0xffffff, 0xffe040, 0x50c8f0, 0x8a4ae0][Math.floor(rand() * 4)], 0).rotateZ(rand() * 3).translate(Math.cos(a) * r, Math.sin(a) * r, 2.05 - Math.abs(r - 4) * 0.45); })]);
      const teacup = merge([colored(new THREE.LatheGeometry([[0.1, 0], [2.4, 0], [2.6, 0.6], [4.4, 3], [5, 6], [4.7, 6], [4, 3], [0.1, 1]].map(([x, y]) => new THREE.Vector2(x, y)), 26), 0xf4f0e8), colored(new THREE.TorusGeometry(1.7, 0.4, 8, 18).translate(5.6, 3.8, 0), 0xf4f0e8), colored(new THREE.CylinderGeometry(4.5, 4.5, 0.2, 24).translate(0, 5, 0), 0x7a4a24), colored(new THREE.TorusGeometry(4.95, 0.2, 6, 30).rotateX(Math.PI / 2).translate(0, 5.3, 0), 0x3a6ab8)]);
      const head = merge([loft([[0, 0, 0, 3.6, 3.2], [0, 4, 0, 3.4, 3.4], [0, 9, 0.3, 3.2, 3.3], [0, 12, 0, 2.6, 2.8], [0, 13, 0, 1.6, 1.8]], () => 0xd8c8a0, 14), box(6.4, 1.2, 1.4, 0, 9.4, 3, 0xc8b88c), box(1.7, 4, 2, 0, 7, 3.8, 0xe0d0a8), box(3.4, 0.7, 0.8, 0, 4, 3.5, 0xa89868), ...[-1, 1].map((s) => box(1, 4.6, 1.6, s * 3.6, 7.4, 0, 0xc8b88c)), ...[-1.8, 1.8].map((x) => box(1.4, 0.7, 0.3, x, 8.2, 3.3, 0x2a2418))]);
      const chicken = merge([ball(4, 0, 6.6, 0, 0xfff8ec, 0.85, 0.9, 1.15, 16), loft([[0, 7.6, 2.6, 1.9, 1.9], [0, 10.4, 3.6, 1.4, 1.4], [0, 12.6, 3.8, 1.5, 1.4], [0, 13.6, 3.8, 0.7, 0.7]], () => 0xfff8ec, 12), colored(new THREE.ConeGeometry(0.7, 1.7, 8).rotateX(Math.PI / 2).translate(0, 12.4, 5.9), 0xffa020), box(0.4, 1.9, 2.2, 0, 14.4, 3.7, 0xe03020), ball(0.24, 1.3, 13, 4.4, 0x101010), ball(0.24, -1.3, 13, 4.4, 0x101010), ...[-1, 1].flatMap((s) => [ball(2.6, s * 3, 6.8, -0.4, 0xf4e6cc, 0.35, 0.7, 1.1), cyl(0.25, 0.25, 3.4, s * 1.4, 1.7, 0, 0xffa020, 7), box(1.6, 0.2, 2, s * 1.4, 0.2, 0.5, 0xffa020)]), ...[-0.5, 0, 0.5].map((x) => box(0.4, 3.6, 1.6, x * 2, 9.4, -4.6, 0xf4e6cc, x))]);
      const items = [[saucer, 545, -205, 1.2, 1], [head, 572, -232, 0.5, 1], [chicken, 606, -205, 0.4, 1], [teacup, 518, -238, 0.3, 1], [donut, 628, -238, 0.2, 1, 6], [chicken, 700, -108, -1.9, 0.62], [saucer, 712, -470, -2.4, 0.9], [head, 745, -238, -1.6, 0.8], [chicken, 452, -318, 1.9, 1.1], [teacup, 420, -338, 0.4, 0.9], [donut, 372, -345, 1.1, 1.1, 6]];
      for (const [g, x, z, ry, s, up = 0] of items) { yard.add(M.paint, g, x, -0.3 + up * s, z, ry, s); solid.push([x, z, 7 * s]); if (up) yard.add(M.paint, box(5, 1, 3, 0, 0.3, 0, TIMBER), x, -0.3, z, ry, s); }
      const q = at(1120, -(hw + 9)); signs.add('PROP YARD\nBRING IT BACK', 10, 4, q.x, 5, q.z, face(q, -1), { bg: '#e8c890', fg: '#5a2414', px: 600 });
      yard.add(M.paint, merge([box(0.35, 6, 0.35, -4, 3, -0.3, TIMBER), box(0.35, 6, 0.35, 4, 3, -0.3, TIMBER)]), q.x, -0.3, q.z, face(q, -1));
      // flats waiting for their film, leaning in rows with their backs to the road
      for (let k = 0; k < 9; k++) { const p = at(1062 + k * 17, hw + 11 + (k % 2) * 3), ry = face(p, 1) + Math.PI + (rand() - 0.5) * 0.5; if (clear(p.x, p.z, 6)) flat({ mat: M.west, geo: colored(SET.cellUV(new THREE.PlaneGeometry(10, 8), k % 8, 4, 2).translate(0, 4, 0), 0xffffff) }, 10, 8, p.x, -0.3, p.z, ry, 0); }
    }

    // --- stage 12: the painted wall across the fork, the way through behind it ------------------------------------
    let wall12 = null;
    if (scene12) {
      const q = scene12.path, u0 = 88, u1 = 206;
      scene.add(buildTunnels(q, [{ a: u0, b: u1, style: 'stage12', spec: {} }]));
      for (const [u, d] of [[u0, -1], [u1, 1]]) {
        const p = q.pointAt(u + d * 0.4, 0), ry = p.heading + (d < 0 ? Math.PI : 0), c = Math.cos(ry), s = Math.sin(ry);
        signs.add('STAGE 12: ALL THE EXPLOSIONS', 20, 1.7, p.x + s * 0.5, 12.8, p.z + c * 0.5, ry, { bg: '#c2542e', fg: '#fff4dc' });
        solid.push([p.x, p.z, 16]);
      }
      const p = q.pointAt(72, 0), g = new THREE.Group(), w = 22, h = 14.5, front = new THREE.MeshStandardMaterial({ map: SET.paintedRoad(), roughness: 0.9 });
      const face1 = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateY(Math.PI).translate(0, h / 2, 0), front), back = new THREE.Mesh(SET.plySheet(w, h).rotateY(Math.PI).translate(0, 0, -0.1), M.ply), frame = new THREE.Mesh(SET.flatBack(w, h).rotateY(Math.PI), M.paint);
      for (const m of [face1, back, frame]) { m.castShadow = m.receiveShadow = true; g.add(m); }
      g.position.set(p.x, p.y - 0.05, p.z); g.rotation.order = 'YXZ'; g.rotation.y = p.heading;
      scene.add(g);
      wall12 = { g, frame, u: 72 };
    }

    // --- the stunt show: a row of buses to jump, a ring of fire, a grandstand ---------------------------------------
    let ring = null;
    if (jump) {
      const bus = (hex) => merge([box(2.5, 2.4, 11.5, 0, 1.75, 0, hex), box(2.3, 0.3, 11, 0, 3.05, 0, 0xf4efe4), box(2.54, 0.8, 9.6, 0, 2.2, -0.3, 0x24303a), box(2.54, 0.16, 11.5, 0, 1.4, 0, 0x201c18), box(2.2, 1.1, 0.2, 0, 2.1, 5.72, 0x24303a), ...[-1.1, 1.1].flatMap((x) => [-3.6, 3.6].map((z) => colored(new THREE.CylinderGeometry(0.5, 0.5, 0.4, 12).rotateZ(Math.PI / 2).translate(x, 0.5, z), 0x161618)))]);
      const HUES = [0xe8b020, 0xc83a24, 0x2f7a8a, 0xf0e2c4, 0xe8b020, 0x6a3a7a, 0x4a8a4a];
      const buses = HUES.map(bus);
      for (let d = 3, k = 0; d < jump.gap - 2; d += 3.05, k++) for (const lat of [-6.4, 6.4]) { const p = at(jump.sLip + d, lat); yard.add(M.paint, buses[(k + (lat > 0 ? 3 : 0)) % 7], p.x, -0.3, p.z, p.heading + Math.PI / 2 + (rand() - 0.5) * 0.05); }
      // the grandstand
      for (const [s0, side, n] of [[jump.sLip + 2, 1, 3], [jump.sLip + 14, -1, 2]]) for (let b = 0; b < n; b++) {
        const p = at(s0 + b * 19, side * (hw + 9)), ry = face(p, side), c = Math.cos(ry), s = Math.sin(ry), parts = [];
        for (let r = 0; r < 9; r++) parts.push(box(18, 0.5, 1.3, 0, 1.6 + r * 0.9, -r * 1.25, r % 2 ? 0xe8d6b0 : 0xd8c49a));
        for (const x of [-8.6, 0, 8.6]) parts.push(bar([x, 0, 0.4], [x, 9, -10.6], 0.35, STEEL), box(0.35, 9, 0.35, x, 4.4, -10.8, STEEL), box(0.3, 6, 0.3, x, 12, -10.8, STEEL));
        parts.push(box(18.6, 0.3, 8, 0, 14.8, -7.4, b % 2 ? TERRACOTTA : 0x2f6a7a), box(18.6, 1.1, 0.2, 0, 14.3, -3.4, 0xffcf6a), box(18, 1.4, 0.2, 0, 0.8, 0.8, b % 2 ? 0x2f6a7a : TERRACOTTA));
        yard.add(M.paint, merge(parts), p.x, -0.3, p.z, ry);
        for (let r = 0; r < 9; r++) for (let x = -8.4; x < 8.6; x += 0.85) if (rand() < 0.52 * Math.max(0.5, density)) crowd(people, p.x + x * c + -r * 1.25 * s, 1.55 + r * 0.9, p.z - x * s + -r * 1.25 * c, ry);
        solid.push([p.x, p.z, 14]);
      }
      const m = at(jump.sLip + 30, 0); // the burning ring: a hoop on two masts
      ring = { x: m.x, y: 6.4, z: m.z, h: m.heading, r: 13.6 };
      yard.add(M.paint, merge([colored(new THREE.TorusGeometry(ring.r + 0.5, 0.45, 8, 48), 0x2a2622), ...[-1, 1].flatMap((s) => [box(1, 24, 1, s * (ring.r + 2.6), 6, 0, 0xc83a24), box(3, 0.6, 3, s * (ring.r + 2.6), -5.9, 0, STEEL), bar([s * (ring.r + 0.8), 0, 0], [s * (ring.r + 2.6), 0, 0], 0.5, STEEL)])]), ring.x, ring.y, ring.z, ring.h);
      const p = at(jump.sRamp - 62, -(hw + 12)); signs.add('STUNT SHOW TODAY\nBUSES: 28. INSURANCE: NONE', 17, 6.4, p.x, 7.5, p.z, face(p, -1), { bg: '#f0c030', fg: '#6a1a10', px: 800, rim: '#6a1a10' });
      yard.add(M.paint, merge([box(0.5, 9, 0.5, -7, 4.5, -0.4, STEEL), box(0.5, 9, 0.5, 7, 4.5, -0.4, STEEL), box(17.4, 6.8, 0.3, 0, 7.8, -0.2, 0x3a2a20)]), p.x, -0.3, p.z, face(p, -1));
    }

    // --- the jungle: thick, green, and lit from behind by lamps on stands ---------------------------------------------
    const rexAt = { s: 2452, lat: hw + 11.5 };
    const jungle = { a: 2075, b: 2850 };
    {
      const trees = [[], [], []], mid = [[], [], []], far = [[], [], []], ferns = [[], []], keep = (x, z, r) => index.nearest(x, z, 4).dist > hw + r;
      const rp = at(rexAt.s, rexAt.lat), nearRex = (x, z) => { const s = track.project(x, z).s, d = track.deltaS(rexAt.s, s), lat = track.project(x, z).lateral; return d > -26 && d < 215 && lat > hw && lat < hw + 34; }; // (his clearing, and the way he walks)
      const open = (x, z, r) => keep(x, z, r) && !nearRex(x, z) && !solid.some(([a, b, q]) => Math.hypot(a - x, b - z) < q + 5);
      for (let s = jungle.a; s < jungle.b; s += 6.5) for (const side of [-1, 1]) for (const lat of [hw + 8, hw + 17, hw + 29]) {
        const p = at(s + rand() * 5, side * (lat + rand() * 6)), y = groundY(p.x, p.z);
        if (gap(s, side, 6) || !open(p.x, p.z, 5.5)) continue;
        if (rand() < (lat < hw + 10 ? 0.42 : 0.5) * (0.45 + 0.55 * density)) (lat < hw + 10 ? trees : lat < hw + 20 ? mid : far)[Math.floor(rand() * 3)].push({ x: p.x, y: y - 0.4, z: p.z, ry: rand() * 6.28, s: 0.72 + rand() * 0.55 });
        for (let k = 0; k < 2; k++) { const a = rand() * 6.28, r = rand() * 5, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; if (keep(x, z, 3.2) && rand() < density) ferns[k % 2].push({ x, y: groundY(x, z) - 0.15, z, ry: a, s: 0.7 + rand() * 0.9 }); }
      }
      for (let k = 0; k < 190 * density; k++) { const x = -540 + rand() * 600, z = -620 + rand() * 470; if (lotY(x, z) < 0.25 && z > -425) continue; if (open(x, z, 12)) far[k % 3].push({ x, y: groundY(x, z) - 0.4, z, ry: rand() * 6, s: 0.8 + rand() * 0.6 }); }
      trees.forEach((l, k) => { const g = SET.jungleTree(k, 0); scene.add(instanced(SET.jungleTree(k), M.leaf, l), instanced(g, M.leaf, mid[k]), instanced(g, M.leaf, far[k], { cast: false })); });
      // along the way through the trees
      const way = scs.find((q) => q.a > 2000 && q.a < 2300);
      if (way) for (let u = 40; u < way.path.length - 40; u += 5) for (const sd of [-1, 1]) for (const lat of [9, 13, 19]) {
        const p = way.path.pointAt(u + rand() * 4, sd * (lat + rand() * 3)), y = groundY(p.x, p.z);
        if (!open(p.x, p.z, 5) || Math.abs(way.path.project(p.x, p.z).lateral) < 8.5) continue;
        if (lat > 9 && rand() < 0.3 * density) trees[Math.floor(rand() * 3)].push({ x: p.x, y: y - 0.4, z: p.z, ry: rand() * 6.28, s: 0.7 + rand() * 0.5 });
        else if (rand() < 0.75 * density) ferns[u % 2].push({ x: p.x, y: y - 0.15, z: p.z, ry: rand() * 6, s: 0.8 + rand() * 0.9 });
      }
      ferns.forEach((l, k) => scene.add(instanced(SET.fern(k), M.leaf, l, { cast: false, receive: true })));
      // the way in: a timber gate; the volcano, finished on one side only
      const g0 = at(2068, 0), logs = [];
      for (const s of [-1, 1]) for (const x of [0, 2.2]) logs.push(cyl(0.7, 0.9, 13, s * (hw + 3.4 + x), 6, 0, 0x8a5a34, 9), colored(new THREE.ConeGeometry(0.75, 1.8, 9).translate(s * (hw + 3.4 + x), 13.2, 0), 0xe8d0a0));
      logs.push(colored(new THREE.CylinderGeometry(0.6, 0.6, hw * 2 + 14, 9).rotateZ(Math.PI / 2).translate(0, 12, 0), 0x8a5a34), colored(new THREE.CylinderGeometry(0.45, 0.45, hw * 2 + 10, 9).rotateZ(Math.PI / 2).translate(0, 8.6, 0), 0x8a5a34));
      for (let x = -8; x <= 8; x += 2.3) logs.push(colored(new THREE.ConeGeometry(0.32, 1.3, 6).rotateX(Math.PI).translate(x, 7.6, 0), 0xf4ead0));
      yard.add(M.paint, merge(logs), g0.x, g0.y - 0.3, g0.z, g0.heading);
      for (const f of [0, Math.PI]) signs.add('DINNER WITH DINOSAURS', 17, 2.3, g0.x + Math.sin(g0.heading + f) * 0.7, g0.y + 10.2, g0.z + Math.cos(g0.heading + f) * 0.7, g0.heading + f, { bg: '#2a4a20', fg: '#ffe060', px: 1000, font: '900 100px Georgia, serif' });
      const vol = new THREE.CylinderGeometry(13, 74, 78, 26, 9, true, -Math.PI / 2, Math.PI), vp = vol.attributes.position, rockC = [];
      for (let i = 0; i < vp.count; i++) { const a = Math.atan2(vp.getX(i), vp.getZ(i)), y = vp.getY(i) + 39, k = 1 + (y < 76 ? (fbm(a * 5 + 9, y * 0.06, 3) - 0.45) * 0.36 : 0); vp.setXYZ(i, vp.getX(i) * k, y, vp.getZ(i) * k); }
      vol.computeVertexNormals();
      const vc = colored(vol, 0x5a4a3a, 0x8a5a44), VC = vc.attributes.color, vq = vc.attributes.position;
      for (let i = 0; i < VC.count; i++) { const a = Math.atan2(vq.getX(i), vq.getZ(i)), y = vq.getY(i); if (y < 26 + Math.sin(a * 7) * 7) VC.setXYZ(i, 0.12, 0.26, 0.07); if (y > 24 && Math.abs(Math.sin(a * 2.5 + 0.7)) > 0.965) VC.setXYZ(i, 1, 0.25, 0.04); }
      const V = { x: -205, z: -545 };
      yard.add(M.ship, vc, V.x, groundY(V.x, V.z) - 2, V.z, 0);
      yard.add(M.paint, SET.scaffold(104, 40, 6), V.x, groundY(V.x, V.z) - 2, V.z, 0); yard.add(M.paint, SET.scaffold(46, 74, 5), V.x, groundY(V.x, V.z) - 2, V.z - 0.5, 0);
      yard.add(M.bulb, colored(new THREE.CircleGeometry(12.5, 20).rotateX(-Math.PI / 2), 0xff6a20), V.x, groundY(V.x, V.z) + 70, V.z + 5, 0);
      jungle.volcano = { x: V.x, y: groundY(V.x, V.z) + 77, z: V.z + 5 };
      // his platform: a turntable, pumps and pipes
      yard.add(M.paint, merge([cyl(5.4, 5.8, 1, 0, 0.3, 0, 0x565c64, 24), cyl(5.5, 5.5, 0.15, 0, 0.85, 0, 0xd8b030, 24), ...[[-6.5, -3], [6.5, -4]].flatMap(([x, z]) => [box(2.4, 2, 3.4, x, 1, z, 0xd8b030), cyl(0.2, 0.2, 2.6, x, 3, z, STEEL, 6), bar([x, 1.6, z], [x * 0.3, 0.8, 0], 0.3, 0x202226)])]), rp.x, groundY(rp.x, rp.z) + 0.2, rp.z, face(rp, 1));
      for (const [s, lat] of [[2440, 30], [2475, 34], [2300, -26], [2380, -24], [2560, -28], [2640, -26], [2700, 27], [2200, -28]]) { const p = at(s, lat); if (keep(p.x, p.z, 6)) lampTower(p.x, p.z, face(p, Math.sign(lat)), 14); }
      for (const [s, lat] of [[2416, 16], [2420, 18], [2488, 17], [2360, -17], [2363, -18.5], [2520, -17], [2610, -18]]) { const p = at(s, lat); crowd(people, p.x, groundY(p.x, p.z), p.z, face(p, Math.sign(lat))); }
    }

    // --- the storm: a tank with its own weather, and a painted sky with scaffolding for a back ------------------------------
    let sea = null;
    if (bank) {
      const a = 2872, b = 3222, l0 = hw + 4.5, l1 = hw + 104, mat = new THREE.MeshStandardMaterial({ map: SET.backdropSky('storm'), roughness: 0.95, emissive: 0xffffff, emissiveIntensity: 0.12 });
      mat.emissiveMap = mat.map;
      sea = { a, b, l0, l1, y: 1.7, cloth: mat };
      const line = (lat, f) => { const out = []; for (let s = a; s <= b + 0.1; s += 10) out.push(f(at(s, lat))); return out; };
      // the walls of the tank
      const conc = 0x8a9490, rim = [];
      for (const lat of [l0 - 0.7, l1 + 0.4]) for (let s = a; s < b; s += 10) { const p = at(s, lat), q = at(s + 10, lat); rim.push([p, q]); }
      for (const s of [a, b]) for (let l = l0; l < l1 - 1; l += (l1 - l0) / 8) rim.push([at(s, l), at(s, l + (l1 - l0) / 8)]);
      for (const [p, q] of rim) { const d = Math.hypot(q.x - p.x, q.z - p.z); yard.add(M.paint, box(1, 3.4, d + 0.8, 0, 1.2, 0, conc), (p.x + q.x) / 2, 0, (p.z + q.z) / 2, Math.atan2(q.x - p.x, q.z - p.z)); }
      // the sky behind it, bent round the far side
      const H = 46, pts = line(l1 + 5, (p) => p), pos = [], uv = [], idx = [];
      let run = 0; const lens = pts.map((p, i) => (run += i ? Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z) : 0));
      pts.forEach((p, i) => { pos.push(p.x, -0.3, p.z, p.x, H, p.z); uv.push(lens[i] / run, 0, lens[i] / run, 1); if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); } });
      const sky = new THREE.BufferGeometry(); sky.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sky.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); sky.setIndex(idx); sky.computeVertexNormals();
      const cloth = new THREE.Mesh(sky, mat); cloth.castShadow = true; scene.add(cloth);
      const plyBack = sky.clone(); { const i2 = [...idx]; for (let i = 0; i < i2.length; i += 3) [i2[i + 1], i2[i + 2]] = [i2[i + 2], i2[i + 1]]; plyBack.setIndex(i2); const u2 = plyBack.attributes.uv; for (let i = 0; i < u2.count; i++) u2.setXY(i, u2.getX(i) * run / 4.8, u2.getY(i) * H / 4.8); plyBack.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(1), 3)); plyBack.computeVertexNormals(); }
      const bk = new THREE.Mesh(plyBack, M.ply); bk.position.set(0, 0, 0); scene.add(bk);
      const sc20 = SET.scaffold(21, H - 1, 4);
      for (let i = 1; i < pts.length - 1; i += 2) { const p = pts[i]; yard.add(M.paint, sc20, p.x, -0.3, p.z, face(p, 1), [Math.hypot(pts[i + 1].x - pts[i - 1].x, pts[i + 1].z - pts[i - 1].z) / 21, 1, 1]); }
      // rain bars on cranes, and the title
      const t = at(2852, hw + 12); signs.add('THE DAMP BUCCANEER', 16, 3, t.x, 6, t.z, face(t, 1) - 0.5, { bg: '#143c48', fg: '#ffe6b0', rim: '#ffe6b0', font: '900 100px Georgia, serif' });
      yard.add(M.paint, merge([box(0.4, 7, 0.4, -6.5, 3.5, -0.3, TIMBER), box(0.4, 7, 0.4, 6.5, 3.5, -0.3, TIMBER), box(16.4, 3.4, 0.2, 0, 6.3, -0.15, TIMBER)]), t.x, -0.3, t.z, face(t, 1) - 0.5);
      for (const [s, lat] of [[3205, -16], [3232, 17], [3244, 20], [3250, -17], [2900, -17], [2930, -18]]) { const p = at(s, lat); if (lat < 0) lampTower(p.x, p.z, face(p, Math.sign(lat)) , 13); crowd(people, p.x + 2, -0.2, p.z + 2, face(p, Math.sign(lat))); }
      solid.push([at(3040, 60).x, at(3040, 60).z, 110]);
    }

    // --- the miniature city, half of it already flat ----------------------------------------------------------------------
    const city = { x: -527, z: 80, a: 3400, b: 3870 };
    {
      const day = ['#d8b8a0', '#a8bcc4', '#e0d0a8', '#c08a78'].map((w, i) => { const t = windowTextures({ cols: 6, rows: 8, wall: w, frame: '#5a5048', lit: ['#ffe0a0', '#ffd080', '#fff4d0'], litChance: 0.5, seedValue: 7 + i * 9 }); return new THREE.MeshStandardMaterial({ map: t.map, emissiveMap: t.emissive, emissive: 0xffffff, emissiveIntensity: 0.12, roughness: 0.75 }); });
      night.emissive.push(...day.map((m) => [m, 0.12, 1.3]));
      const tower2 = (w, h, d, st) => { const g = [], add = (W, H, D, y) => { const b = new THREE.BoxGeometry(W, H, D), uv = b.attributes.uv; for (let i = 0; i < 24; i++) { const f = i >> 2; uv.setXY(i, f === 2 || f === 3 ? 0.02 : uv.getX(i) * Math.round((f < 2 ? D : W) / 1) / 6, f === 2 || f === 3 ? 0.02 : uv.getY(i) * Math.round(H / 1.1) / 8); } g.push(b.translate(0, y + H / 2, 0)); }; add(w, h * (st ? 0.62 : 1), d, 0); if (st) add(w * 0.7, h * 0.38, d * 0.7, h * 0.62); return merge(g); };
      const protos = [tower2(5, 9, 5, 0), tower2(4, 13, 4, 1), tower2(7, 6, 5, 0), tower2(4.4, 17, 4.4, 1), tower2(8, 4, 6, 0)], roofs = [], cars = [], crushed = [];
      const path = scs.find((q) => q.a > 3200), P = {};
      const trail = (x, z) => Math.hypot(x - city.x, z - city.z) < 27;
      for (let gx = -1; gx < 40; gx++) for (let gz = -15; gz < 32; gz++) {
        const x = -770 + gx * 11.5, z = 34 + gz * 11.5;
        if (x > -375 || z > 330 || (x > -430 && z < 40) || (z < 20 && (x > -455 || lotY(x, z) > 0.02))) continue;
        const g = paint.g, d = index.nearest(x, z, 4).dist, wide = Math.floor(gx / 3) !== Math.floor((gx - 1) / 3) || Math.floor(gz / 3) !== Math.floor((gz - 1) / 3); // (every third row is a street)
        if (z < 285 || x > -460) { g.fillStyle = wide ? '#94928e' : '#d8d0c4'; g.fillRect(x - 5.8, z - 5.8, 11.6, 11.6); }
        if (d < hw + 6.4 || solid.some(([a, b, r]) => Math.hypot(a - x, b - z) < r + 5)) continue;
        if (z > 290 && x < -460) continue;
        if (wide) { if (rand() < 0.5) cars.push({ x, y: -0.12, z, ry: Math.floor(rand() * 4) * 1.571, color: CLOTHES[Math.floor(rand() * 8)] }); continue; }
        if (trail(x, z) || rand() < 0.07) { crushed.push({ x, y: -0.3, z, ry: rand() * 6, s: 0.8 + rand() * 0.5 }); continue; }
        const near = smooth(95, 30, Math.hypot(x - city.x, z - city.z)), view = z < city.z + 50 && x > -705 && x < city.x + 80, k = !view && rand() < 0.3 + near * 0.45 ? 1 + 2 * Math.floor(rand() * 2) : [0, 2, 4][Math.floor(rand() * 3)], sy = (0.75 + rand() * 0.6) * (d < hw + 12 ? 0.75 : 1);
        yard.add(day[Math.floor(rand() * 4)], protos[k], x + rand() - 0.5, -0.3, z + rand() - 0.5, Math.floor(rand() * 4) * 1.571, [1, sy, 1]);
        if (rand() < 0.5) roofs.push({ x, y: -0.3 + [9, 13, 6, 17, 4][k] * sy, z, s: 0.7 + rand() * 0.6 });
      }
      scene.add(instanced(merge([cyl(0.7, 0.7, 1.2, 0, 1, 0, 0x8a5a3a, 8), colored(new THREE.ConeGeometry(0.8, 0.6, 8).translate(0, 1.9, 0), 0x5a3a2a), box(1.6, 0.8, 1.2, 1.2, 0.4, 0.6, 0x9aa0a4)]), M.paint, roofs));
      scene.add(instanced(merge([box(0.5, 0.25, 1.1, 0, 0.22, 0, 0xffffff), box(0.44, 0.2, 0.55, 0, 0.42, -0.05, 0xd8e4ea)]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }), cars));
      scene.add(instanced(merge([...Array.from({ length: 9 }, () => box(1 + rand() * 3, 0.4 + rand() * 1.6, 0.4 + rand() * 2, (rand() - 0.5) * 7, 0.5 + rand() * 0.6, (rand() - 0.5) * 7, [0xb8a898, 0x9a8a80, 0xd0c0a0][Math.floor(rand() * 3)], rand() * 3)), box(6, 0.3, 5, 0, 0.2, 0, 0x7a706a)]), M.paint, crushed));
      paint.flush();
      const t = at(3352, -(hw + 9)), ry = face(t, -1) + 0.5; signs.add('RUBBER TERROR\nCITY SCALE 1:12. TERROR SCALE 1:1', 15, 5, t.x, 6, t.z, ry, { bg: '#4a1a6a', fg: '#d8f050', px: 900, rim: '#d8f050' });
      yard.add(M.paint, merge([box(0.4, 8, 0.4, -6, 4, -0.3, STEEL), box(0.4, 8, 0.4, 6, 4, -0.3, STEEL), box(15.4, 5.4, 0.2, 0, 6.3, -0.15, 0x2a1040)]), t.x, -0.3, t.z, ry);
      for (const [s, lat] of [[3440, -17], [3560, -17], [3660, -18], [3790, -17], [3900, -17]]) { const p = at(s, lat); if (clear(p.x, p.z, 5)) { lampTower(p.x, p.z, face(p, Math.sign(lat)), 14); crowd(people, p.x + 3, -0.2, p.z, face(p, Math.sign(lat))); crowd(people, p.x - 2, -0.2, p.z + 1, face(p, Math.sign(lat))); } }
    }

    // --- films nobody finished, and what stands about between them ---------------------------------------------------------
    {
      const put = (mat, geo, s, lat, w, h, title, o) => {
        const p = at(s, lat), ry = face(p, Math.sign(lat)), y = groundY(p.x, p.z) - 0.1, c = Math.cos(ry), n = Math.sin(ry);
        yard.add(mat, geo, p.x, y, p.z, ry); solid.push([p.x, p.z, w / 2 + 2]);
        if (h) { yard.add(M.ply, SET.plySheet(w, h, -0.55), p.x, y, p.z, ry); yard.add(M.paint, SET.flatBack(w, h), p.x - n * 0.5, y, p.z - c * 0.5, ry); }
        const q = [p.x + c * (w / 2 + 5) + n * 5, y, p.z - n * (w / 2 + 5) + c * 5]; // the film's own board beside it
        signs.add(title, 8, 3.2, q[0], y + 4, q[2], ry, { px: 520, ...o });
        yard.add(M.paint, merge([box(0.3, 5, 0.3, -3, 2.4, -0.25, TIMBER), box(0.3, 5, 0.3, 3, 2.4, -0.25, TIMBER)]), ...q, ry);
        for (let k = 0; k < 3; k++) crowd(people, p.x + n * (9 + k) + c * (k * 3 - 8), y, p.z + c * (9 + k) - n * (k * 3 - 8), ry);
        return [p.x, y, p.z, ry];
      };
      put(M.ship, PROP.castle(rand), 1452, hw + 24, 46, 12, 'SIR LOIN AND THE\nHALF CASTLE', { bg: '#2f5a8a', fg: '#ffe6a0' });
      put(M.paint, PROP.temple(), 1650, hw + 24, 34, 0, 'TOGAS: THE MUSICAL', { bg: '#f4ead4', fg: '#b04a28' });
      const h = put(M.paint, PROP.crookedHouse(), 1160, -(hw + 26), 26, 9, 'THE HOUSE THAT\nMOANED', { bg: '#2c2438', fg: '#a8f070' });
      yard.add(M.bulb, PROP.crookedLights(), ...h);
      put(M.paint, PROP.northPole(rand), 2985, -(hw + 26), 44, 0, 'POLE POSITION.\nSNOW BY THE BUCKET', { bg: '#d8ecf8', fg: '#1c4a7a' });
      const bits = PROP.clutter();
      let k = 0;
      for (const [a, b, sides] of [[470, 620, [-1, 1]], [930, 1800, [-1, 1]], [2850, 3240, [-1]], [3240, 3420, [1]], [3890, L - 6, [1, -1]]]) for (const side of sides) for (let s = a + (side > 0 ? 9 : 0); s < b; s += 19 + rand() * 13) {
        const p = at(s, side * (hw + 9 + rand() * 5)), i = Math.floor(rand() * bits.length);
        if (gap(s, side, 14) || !clear(p.x, p.z, 7) || (cross && Math.abs(track.deltaS(s, cross.s)) < 24) || (jump && jump.near(s, 20)) || solid.some(([x, z, r]) => Math.hypot(x - p.x, z - p.z) < r + 3)) continue;
        yard.add(M.paint, bits[(i + k++) % bits.length], p.x, groundY(p.x, p.z), p.z, i < 3 ? p.heading + (rand() < 0.5 ? Math.PI : 0) : face(p, side) + rand() - 0.5);
        solid.push([p.x, p.z, 3.4]);
      }
    }

    // --- all along the lap: lamp towers by the road, crew, the fans before the line ----------------------------------------
    for (let s = L - 230; s < L - 14; s += 1.9) for (const side of [-1, 1]) if (rand() < 0.5 * density) { const p = at(s, side * (hw + 3.6 + rand() * 1.4)); if (clear(p.x, p.z, 2.4)) crowd(people, p.x, -0.25, p.z, face(p, side)); }
    for (let s = 60; s < L; s += 58) for (const side of [-1, 1]) {
      const p = at(s + (side > 0 ? 24 : 0), side * (hw + 5));
      if ((moon && s > moon.a - 30 && s < moon.b + 10) || (side > 0 && s > 3400 && s < 3630) || (s > 600 && s < 930) || (jump && jump.near(s, 45)) || (s > jungle.a && s < jungle.b) || (bank && side > 0 && s > 2850 && s < 3240) || gap(s + (side > 0 ? 24 : 0), side, 8) || !clear(p.x, p.z, 4)) continue;
      if (solid.some(([a, b, r]) => Math.hypot(a - p.x, b - p.z) < r * 0.7)) continue;
      lampTower(p.x, p.z, face(p, side), 10);
      lampPools.push({ x: at(s + (side > 0 ? 24 : 0), side * 4).x, y: p.y + 0.05, z: at(s + (side > 0 ? 24 : 0), side * 4).z, ry: p.heading });
      if (rand() < 0.5) crowd(people, p.x + 1.6, groundY(p.x, p.z), p.z + 1, face(p, side));
    }
    night.pools = instanced(new THREE.PlaneGeometry(24, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: radialTexture('rgba(255,226,170,0.5)', 'rgba(255,200,120,0)'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }), lampPools, { cast: false });
    night.pools.renderOrder = 1; scene.add(night.pools);
    // the name on the hill, seen down the western street
    const hs = new THREE.Mesh(new THREE.PlaneGeometry(430, 54), new THREE.MeshBasicMaterial({ map: hillSign(), alphaTest: 0.5, color: 0xfff2dc, side: THREE.FrontSide }));
    hs.position.set(500, groundY(500, -800) + 46, -800);
    scene.add(hs);
    const legs = []; for (let k = 0; k < 11; k++) legs.push(box(1.2, 60, 1.2, -200 + k * 40, -8, -3, 0x8a7a60)); yard.add(M.paint, merge(legs), 500, hs.position.y, -800, 0);

    yard.build();
    for (const m of signs.build(0.14)) { scene.add(m); night.emissive.push([m.material, 0.14, 0.75]); }

    const life = studioLife({ scene, track, index, rand, density, M, night, at, face, groundY, people, cowboys, moon: moonLife[0] || null, cross, jump, ring, bank, sea, jungle, rexAt, city, wall12, scene12, gate: 96, sunDir });

    // reflections: warm stages and dark hills all round
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2, h = 16 + (i % 4) * 8, m = new THREE.Mesh(new THREE.BoxGeometry(26, h, 8), new THREE.MeshBasicMaterial({ color: [0xe8c890, 0xa86a44, 0xf0dcb0, 0x7a8a60][i % 4] }));
      m.position.set(Math.cos(a) * 190, h / 2 - 8, Math.sin(a) * 190); m.lookAt(0, m.position.y, 0); envScene.add(m);
    }
    const floor = new THREE.Mesh(new THREE.CircleGeometry(300, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x9a7a58 })); floor.position.y = -8; envScene.add(floor);

    return { landmark: { s: [3560], range: 130 }, ...life };
  },
};
