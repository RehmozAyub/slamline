// CANAL QUARTER: an old canal town at golden hour. Tall narrow gabled houses lean over the
// street, the road humps over bridges where it crosses a canal, bikes everywhere, a windmill.
// One drawbridge has been left raised (jump it), the road ducks through a brick passage under
// the old weigh house and runs down the glass-roofed market hall between the stalls. Barges
// work the canals, flower boxes hang under the windows and lamps glow along the quays.
// For the final lap the keepers lower that bridge and raise the next one, and the town's festival
// starts: dusk falls, the barges light up, paper lanterns rise off the canals, fireworks.
import * as THREE from 'three';
import { LAYOUTS, CANALS, LAYOUT_SCALE } from './layouts.js';
import { rng, colored, merge, instanced } from '../scenery.js';
import { addWorldDetail } from '../detail.js';
import { waterMaterial } from '../water.js';
import { windowTextures, radialTexture } from '../textures.js';
import { TUNNEL_STYLES } from '../tunnel.js';
import { Mood } from '../finale.js';
import { every } from '../mapSounds.js';
import { fireworks } from './mirageLife.js';

const BRICK = [0x5a2e22, 0x7a3424, 0x3a2a24, 0x2c3a30, 0xd8ccb0, 0x46505a, 0x8a5a2a, 0x6a2a2a, 0xe8e0cc, 0x24282e];
const WATER_Y = -0.06;

// canal lines in world coordinates
const CZ = CANALS.z.map((v) => v * LAYOUT_SCALE), CX = CANALS.x.map((v) => v * LAYOUT_SCALE);
const CHW = CANALS.halfWidth * LAYOUT_SCALE;
function canalDist(x, z) {
  let d = Infinity;
  for (const c of CZ) d = Math.min(d, Math.abs(z - c));
  for (const c of CX) d = Math.min(d, Math.abs(x - c));
  return d;
}

// A narrow canal house: brick body with tall windows (UVs scaled so a window tile is 2.4 x 3.2 m)
// and a gable on top facing the street. Local x = frontage, z = depth, y = up.
function houseGeo(w, h, d, gable) {
  const body = new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);
  const uv = body.attributes.uv;
  const dims = [[d, h], [d, h], [0, 0], [0, 0], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    const [fw, fh] = dims[f];
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      if (fw === 0) uv.setXY(i, 0.01, 0.01);
      else uv.setXY(i, uv.getX(i) * (fw / 2.4), uv.getY(i) * (fh / 3.2));
    }
  }
  const gh = w * (gable === 'step' ? 0.7 : 0.9);
  let shape;
  if (gable === 'step') { // stepped gable
    const s = w / 6;
    shape = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [w / 2, gh * 0.3], [w / 2 - s, gh * 0.3], [w / 2 - s, gh * 0.6], [w / 2 - 2 * s, gh * 0.6], [w / 2 - 2 * s, gh], [-w / 2 + 2 * s, gh], [-w / 2 + 2 * s, gh * 0.6], [-w / 2 + s, gh * 0.6], [-w / 2 + s, gh * 0.3], [-w / 2, gh * 0.3]].map(([x, y]) => new THREE.Vector2(x, y)));
  } else if (gable === 'bell') { // bell gable: curved shoulders
    shape = new THREE.Shape();
    shape.moveTo(-w / 2, 0); shape.lineTo(w / 2, 0);
    shape.quadraticCurveTo(w / 2, gh * 0.55, w / 4, gh * 0.7);
    shape.lineTo(w / 8, gh); shape.lineTo(-w / 8, gh); shape.lineTo(-w / 4, gh * 0.7);
    shape.quadraticCurveTo(-w / 2, gh * 0.55, -w / 2, 0);
  } else { // plain spout gable
    shape = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, gh)]);
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false, curveSegments: 4 });
  g.translate(0, h, -d / 2);
  const guv = g.attributes.uv;
  for (let i = 0; i < guv.count; i++) guv.setXY(i, 0.01, 0.01); // plain wall colour (no windows)
  const parts = [body, g].map((p) => { const n = p.index ? p.toNonIndexed() : p; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k); return n; });
  return merge(parts.map((p) => { p.computeVertexNormals(); return p; }));
}

function treeGeo() {
  const parts = [colored(new THREE.CylinderGeometry(0.3, 0.45, 6, 6).translate(0, 3, 0), 0x3a2e24)];
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2;
    const r = k === 0 ? 0 : 1.8;
    parts.push(colored(new THREE.IcosahedronGeometry(2.4, 1).scale(1, 0.85, 1).translate(Math.cos(a) * r * (k ? 1 : 0), 7 + (k % 2), Math.sin(a) * r * (k ? 1 : 0)), 0x3c6a2c, 0x7a9a3a));
  }
  return merge(parts);
}

function bikeGeo() {
  const parts = [];
  for (const z of [-0.55, 0.55]) parts.push(colored(new THREE.TorusGeometry(0.34, 0.03, 4, 14).rotateY(Math.PI / 2).translate(0, 0.36, z), 0x111111));
  parts.push(colored(new THREE.BoxGeometry(0.04, 0.04, 1.1).translate(0, 0.62, 0), 0x2a2a2e));
  parts.push(colored(new THREE.BoxGeometry(0.04, 0.4, 0.04).translate(0, 0.62, 0.45), 0x2a2a2e));
  parts.push(colored(new THREE.BoxGeometry(0.5, 0.03, 0.03).translate(0, 0.84, 0.45), 0x2a2a2e));
  parts.push(colored(new THREE.BoxGeometry(0.18, 0.05, 0.25).translate(0, 0.84, -0.3), 0x1a1a1a));
  return merge(parts);
}

// a working barge: long, low (it fits under the bridges), a wheelhouse at the stern
function bargeGeo(color) {
  return merge([
    colored(new THREE.BoxGeometry(4.4, 1.1, 22).translate(0, 0.35, 0), color),
    colored(new THREE.BoxGeometry(4.0, 0.5, 14).translate(0, 1.05, 2), 0x3a3a34),
    colored(new THREE.BoxGeometry(3.2, 1.4, 3.4).translate(0, 1.6, -8.6), 0xe8e0d0),
    colored(new THREE.BoxGeometry(3.4, 0.2, 3.6).translate(0, 2.4, -8.6), 0x2a2a2a),
  ]);
}

// a market stall: counter, goods and a striped awning
function stallGeo(awning, rand) {
  const parts = [
    colored(new THREE.BoxGeometry(4, 1, 1.8).translate(0, 0.5, 0), 0x6a4a30),
    colored(new THREE.BoxGeometry(0.1, 2.6, 0.1).translate(-1.9, 1.3, -0.8), 0x3a2a20),
    colored(new THREE.BoxGeometry(0.1, 2.6, 0.1).translate(1.9, 1.3, -0.8), 0x3a2a20),
  ];
  for (let k = 0; k < 4; k++) parts.push(colored(new THREE.BoxGeometry(0.8, 0.35, 0.6).translate(-1.4 + k * 0.95, 1.18, 0.2), [0xd83a2a, 0xf0c020, 0x5aa83a, 0xe87a20][Math.floor(rand() * 4)]));
  for (let k = 0; k < 6; k++) {
    const stripe = new THREE.PlaneGeometry(4.2 / 6, 2.4).rotateX(-Math.PI / 2 + 0.45).translate(-2.1 + (k + 0.5) * (4.2 / 6), 2.7, -0.2);
    parts.push(colored(stripe, k % 2 ? awning : 0xf4f0e8));
  }
  return merge(parts);
}

function boatGeo() {
  const parts = [
    colored(new THREE.BoxGeometry(4.2, 1.2, 16).translate(0, 0.4, 0), 0x2a3a4a),
    colored(new THREE.BoxGeometry(3.6, 2.2, 10).translate(0, 2.1, -1), 0xd8c8a0),
    colored(new THREE.BoxGeometry(3.9, 0.2, 10.4).translate(0, 3.3, -1), 0x3a2a24),
  ];
  return merge(parts);
}

function windmill() {
  const g = new THREE.Group();
  const tower = new THREE.Mesh(colored(new THREE.CylinderGeometry(4, 7, 22, 8).translate(0, 11, 0), 0x3a4a3a, 0x5a6a4a), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }));
  const cap = new THREE.Mesh(colored(new THREE.ConeGeometry(5, 6, 8).translate(0, 25, 0), 0x2a2a2a), tower.material);
  g.add(tower, cap);
  const hub = new THREE.Group();
  hub.position.set(0, 21, 5.5);
  const sailMat = new THREE.MeshStandardMaterial({ color: 0xe8e0d0, roughness: 0.8, side: THREE.DoubleSide });
  for (let k = 0; k < 4; k++) {
    const arm = new THREE.Group();
    arm.rotation.z = (k * Math.PI) / 2;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.5, 15, 0.4).translate(0, 7.5, 0), tower.material);
    const sail = new THREE.Mesh(new THREE.PlaneGeometry(3, 11).translate(1.8, 8.5, 0.25), sailMat);
    arm.add(beam, sail);
    hub.add(arm);
  }
  g.add(hub);
  g.userData.hub = hub;
  return g;
}

export default {
  id: 'canal',
  name: 'CANAL QUARTER',
  tagline: 'Gabled houses, humpback bridges, bikes everywhere',
  weatherLabel: 'GOLDEN HOUR',
  layout: LAYOUTS.canal,
  exposure: 1.0,
  envIntensity: 1.0,
  bloom: { strength: 0.22, radius: 0.45, threshold: 1.1 },
  fog: { color: 0xc8b8a8, density: 0.0016 },
  sky: {
    top: 0x4a6a9a, horizon: 0xf2c08a, bottom: 0x6a5a50,
    sunDir: new THREE.Vector3(-0.6, 0.16, 0.55), sunColor: 0xffc890, sunSize: 0.0016, sunIntensity: 3.5, glow: 0.45,
    clouds: 0.45, cloudColor: 0xffe0c8, horizonSharp: 0.4,
  },
  sun: { color: 0xffd0a0, intensity: 2.6 },
  hemi: { sky: 0xb8c8e8, ground: 0x6a4a3a, intensity: 1.1 },
  smoke: [0.75, 0.72, 0.7],
  trackStyle: {
    road: { base: '#3e3e44', line: '#f0f0f0', edge: '#f0f0f0', lanes: 2, roughness: 0.82, cracks: 1.0, patches: 3, seed: 88 }, // old town asphalt
    kerb: ['#c0402a', '#e8e4dc'],
    barrier: { type: 'guardrail', color: 0x22262a },
    embankment: null,
    shoulder: 0x8a3a2a, // red bike lanes
    shortcut: { color: 0x7a6656, guide: 0xffd23f },
    accent: '#ff8a3d',
  },

  build({ scene, track, index, density, envScene, sunDir, jumps = [], tunnels = [] }) {
    const rand = rng(1234);
    const hw = track.halfWidth, step = track.step;
    const jump = jumps[0] || null, tmpJ = {};
    // on a drawbridge? (the index leaves out a jump's gap, but this road is there on some laps)
    const onBridge = (x, z, r) => { track.project(x, z, -1, tmpJ); return Math.abs(tmpJ.lateral) < r && jumps.some((j) => j.near(tmpJ.s, 4)); };
    const passage = tunnels.find((t) => t.style === 'brick') || null, hall = tunnels.find((t) => t.style === 'arcade') || null;
    const within = (t, sv, m) => t && track.deltaS(t.a - m, sv) >= 0 && track.deltaS(sv, t.b + m) >= 0;

    // cobbled ground
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2), addWorldDetail(new THREE.MeshStandardMaterial({ color: 0x6a6258, roughness: 0.95 }), { fine: [0.7, 0.35], macro: [0.02, 0.35], rough: 0.05 }));
    ground.position.y = -0.1;
    ground.receiveShadow = true;
    scene.add(ground);

    // canals: water strips with stone quays
    const water = waterMaterial({ sunDir, deep: 0x1c2a2c, shallow: 0x3a5048, skyTop: 0x4a6a9a, skyHorizon: 0xf2c08a, sunColor: 0xffc890, spec: 8, ripple: 0.6 });
    const quayMat = new THREE.MeshStandardMaterial({ color: 0x8a8070, roughness: 0.9 });
    const span = 3200;
    const addCanal = (alongX, c) => {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(alongX ? span : CHW * 2, alongX ? CHW * 2 : span).rotateX(-Math.PI / 2), water);
      w.position.set(alongX ? 0 : c, WATER_Y, alongX ? c : 0);
      w.renderOrder = -1;
      scene.add(w);
      for (const sd of [-1, 1]) {
        const q = new THREE.Mesh(new THREE.BoxGeometry(alongX ? span : 1.2, 0.5, alongX ? 1.2 : span), quayMat);
        q.position.set(alongX ? 0 : c + sd * (CHW + 0.6), 0.1, alongX ? c + sd * (CHW + 0.6) : 0);
        q.receiveShadow = true;
        scene.add(q);
      }
    };
    for (const c of CZ) addCanal(true, c);
    for (const c of CX) addCanal(false, c);

    // bridges: brick decks under the road where it crosses a canal (signature landmark)
    const bridgeMat = new THREE.MeshStandardMaterial({ color: 0x7a3a2a, roughness: 0.9, side: THREE.DoubleSide });
    const crossings = [];
    let prev = canalDist(track.x[0], track.z[0]);
    for (let i = 1; i <= track.n; i++) {
      const j = i % track.n;
      const d = canalDist(track.x[j], track.z[j]);
      const dn = canalDist(track.x[(j + 1) % track.n], track.z[(j + 1) % track.n]);
      if (d < CHW && d <= prev && d <= dn) crossings.push(j);
      prev = d;
    }
    // Each bridge is two brick side walls that follow the road's arch (tops just under the road
    // edge, bottoms in the water) plus the arch's underside, so nothing pokes up through the
    // road at either end of the hump.
    for (const j of crossings) {
      const draw = jumps.find((q) => q.near(j * step, 8)); // (there only while that bridge is down)
      const half = Math.ceil((CHW + 9) / track.step);
      const v = [], idx = [];
      const W = hw + 1.6;
      for (let k = -half; k <= half; k++) {
        const i = (j + k + track.n) % track.n;
        const x = track.x[i], y = track.y[i], z = track.z[i], rx = track.rx[i], rz = track.rz[i];
        const top = y - 0.12, bot = WATER_Y - 0.5;
        for (const sd of [-1, 1]) v.push(x + rx * sd * W, top, z + rz * sd * W, x + rx * sd * W, bot, z + rz * sd * W);
      }
      for (let k = 0; k < 2 * half; k++) {
        const a = k * 4, b = (k + 1) * 4;
        idx.push(a, b, a + 1, a + 1, b, b + 1); // left wall
        idx.push(a + 2, a + 3, b + 2, b + 2, a + 3, b + 3); // right wall
        idx.push(a, a + 2, b, b, a + 2, b + 2); // underside of the arch (just below the road)
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      const deck = new THREE.Mesh(g, bridgeMat);
      deck.receiveShadow = true;
      if (draw) { deck.visible = !draw.on; draw.deck = deck; }
      scene.add(deck);
    }

    // canal houses lining the streets
    const winTex = windowTextures({ cols: 1, rows: 1, wall: '#ffffff', lit: ['#ffd9a0', '#fff0c8'], litChance: 0.35, frame: '#f4f1e8', seedValue: 21 });
    // (by day the windows are dark; which ones are lit at the festival: a picture of 6 x 6 of them)
    const lit = windowTextures({ cols: 6, rows: 6, wall: '#000000', lit: ['#ffd9a0', '#ffc070', '#fff0c8'], litChance: 0.6, frame: '#000000', seedValue: 9 });
    lit.map.dispose();
    lit.emissive.wrapS = lit.emissive.wrapT = THREE.RepeatWrapping;
    lit.emissive.repeat.set(1 / 6, 1 / 6);
    const houseMat = new THREE.MeshStandardMaterial({ map: winTex.map, emissiveMap: lit.emissive, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.85 });
    const protos = [];
    for (const gable of ['step', 'bell', 'spout']) for (const [w, h] of [[6, 12], [7, 15], [5.5, 17]]) protos.push({ gable, w, h, d: 12, list: [] });
    const homes = [], flowers = [];
    const FLOWERS = [0xe0303a, 0xf060a0, 0xf0c020, 0xf4f0f0, 0xb040c0];
    for (const side of [-1, 1]) {
      let s = 0;
      while (s < track.length) {
        const pr = protos[Math.floor(rand() * protos.length)];
        const setback = hw + 4.5 + pr.d / 2;
        const p = track.pointAt(track.wrapS(s + pr.w / 2), side * setback);
        s += pr.w + 0.15;
        if (canalDist(p.x, p.z) < CHW + pr.d / 2 + 3) continue; // the quay
        if (index.nearest(p.x, p.z, 3).dist < setback - 0.5) continue; // another road (a bend, a shortcut) runs here
        if (homes.some((o) => (o.x - p.x) ** 2 + (o.z - p.z) ** 2 < 25)) continue;
        const sv = track.wrapS(s - pr.w / 2);
        if (within(passage, sv, 4) || within(hall, sv, 2)) continue;
        homes.push(p);
        const sy = 0.85 + rand() * 0.35;
        pr.list.push({ x: p.x, y: -0.1, z: p.z, ry: p.heading + Math.PI / 2, sy, color: BRICK[Math.floor(rand() * BRICK.length)] });
        if (rand() < 0.7) for (const fl of [1, 2]) {
          const out = pr.d / 2 + 0.3;
          flowers.push({ x: p.x - p.rx * side * out, y: 3.2 * fl * sy - 0.2, z: p.z - p.rz * side * out, ry: p.heading + Math.PI / 2, sx: pr.w * 0.7, color: FLOWERS[Math.floor(rand() * FLOWERS.length)] });
        }
      }
    }
    // a second row behind, so the town doesn't end after one house
    for (const side of [-1, 1]) {
      for (let s = 0; s < track.length; s += 9 + rand() * 6) {
        const pr = protos[Math.floor(rand() * protos.length)];
        const p = track.pointAt(s, side * (hw + 4.5 + 12 + 6 + pr.d / 2 + rand() * 6));
        if (canalDist(p.x, p.z) < CHW + pr.d / 2 + 3) continue;
        if (index.nearest(p.x, p.z, 3).dist < hw + 4.5 + pr.d / 2 + 12) continue;
        pr.list.push({ x: p.x, y: -0.1, z: p.z, ry: p.heading + Math.PI / 2 + (rand() - 0.5) * 0.2, sy: 0.9 + rand() * 0.5, color: BRICK[Math.floor(rand() * BRICK.length)] });
      }
    }
    for (const pr of protos) if (pr.list.length) scene.add(instanced(houseGeo(pr.w, pr.h, pr.d, pr.gable), houseMat, pr.list, { cast: true, receive: true }));
    // flower boxes: a green box of leaves topped with blooms
    const flowerGeo = merge([colored(new THREE.BoxGeometry(1, 0.35, 0.45), 0x3a5a2a), colored(new THREE.BoxGeometry(0.96, 0.22, 0.4).translate(0, 0.26, 0), 0xffffff)]);
    if (flowers.length) scene.add(instanced(flowerGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), flowers, { cast: false }));

    const Tb = TUNNEL_STYLES.brick, Ta = TUNNEL_STYLES.arcade;
    // --- the weigh house over the passage: gabled wings either side, the vault through it ---
    if (passage) {
      // a row of tall gabled fronts either side, as tall as the vault's roof
      const W = hw + Tb.width + 3, gables = ['step', 'bell', 'step'];
      const fronts = gables.map((g) => ({ geo: houseGeo(10.5, Tb.top - 0.4, 11, g), list: [] }));
      for (let sv = passage.a - 2; sv < passage.b + 2; sv += 10.6) for (const sd of [-1, 1]) {
        const p = track.pointAt(track.wrapS(sv + 5.3), sd * (W + 5.5));
        fronts[Math.floor(rand() * 3)].list.push({ x: p.x, y: -0.1, z: p.z, ry: p.heading + Math.PI / 2, color: [0x7a3424, 0x5a2e22, 0x6a2a2a][Math.floor(rand() * 3)] });
      }
      for (const fr of fronts) if (fr.list.length) scene.add(instanced(fr.geo, houseMat, fr.list, { cast: true, receive: true }));
      // stone dressing round both mouths and a clock over the entrance
      const stone = new THREE.MeshStandardMaterial({ color: 0xd8ccb0, roughness: 0.85 });
      for (const sv of [passage.a, passage.b]) {
        const p = track.pointAt(track.wrapS(sv), 0);
        for (const sd of [-1, 1]) {
          const q = track.pointAt(track.wrapS(sv), sd * (hw + Tb.width + 0.6));
          const jamb = new THREE.Mesh(new THREE.BoxGeometry(1.4, Tb.height + 1, 1.2).translate(0, (Tb.height + 1) / 2, 0), stone);
          jamb.position.set(q.x, q.y - 0.5, q.z);
          jamb.rotation.y = p.heading;
          scene.add(jamb);
        }
        const lintel = new THREE.Mesh(new THREE.BoxGeometry(2 * (hw + Tb.width) + 3, 1.6, 1.2), stone);
        lintel.position.set(p.x, p.y + Tb.height + 1.3, p.z);
        lintel.rotation.y = p.heading;
        scene.add(lintel);
      }
      const ent = track.pointAt(track.wrapS(passage.a - 2.5), 0);
      const clock = new THREE.Group();
      clock.add(new THREE.Mesh(new THREE.CircleGeometry(1.8, 24), new THREE.MeshBasicMaterial({ color: 0xe8dcc0 })));
      const rim = new THREE.Mesh(new THREE.RingGeometry(1.8, 2.2, 24), new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.5, metalness: 0.6 }));
      const hands = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 1.4).translate(0, 0.6, 0.02), new THREE.MeshBasicMaterial({ color: 0x1a1a1a }));
      const hand2 = hands.clone();
      hand2.rotation.z = 2.2;
      clock.add(rim, hands, hand2);
      clock.position.set(ent.x, ent.y + 13.5, ent.z);
      clock.rotation.y = ent.heading + Math.PI;
      scene.add(clock);
    }

    // --- the market hall: stalls outside the columns, strings of lights under the roof -----
    if (hall) {
      const W = hw + Ta.width;
      const awnings = [0xd83a2a, 0x2a6ad8, 0x2a9a4a, 0xe8a020];
      const lists = awnings.map(() => []);
      for (let sv = hall.a + 4; sv < hall.b - 3; sv += 6.5) for (const sd of [-1, 1]) {
        const p = track.pointAt(track.wrapS(sv), sd * (W + 3));
        lists[Math.floor(rand() * 4)].push({ x: p.x, y: p.y - 0.4, z: p.z, ry: p.heading + (sd > 0 ? Math.PI / 2 : -Math.PI / 2) }); // facing the road
      }
      awnings.forEach((a, k) => { if (lists[k].length) scene.add(instanced(stallGeo(a, rand), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }), lists[k])); });
      const bulbs = [];
      for (let sv = hall.a + 3; sv < hall.b - 2; sv += Ta.pillars) {
        for (let k = 0; k <= 16; k++) {
          const f = k / 16, lat = -W + 2 * W * f;
          const p = track.pointAt(track.wrapS(sv), lat);
          bulbs.push({ x: p.x, y: p.y + Ta.height - 3.6 - Math.sin(f * Math.PI) * 1.6 + 1.2, z: p.z });
        }
      }
      scene.add(instanced(new THREE.SphereGeometry(0.16, 6, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd890).multiplyScalar(3) }), bulbs, { cast: false }));
    }

    // --- the drawbridges: raised, the leaf is the ramp. Balance beams and chains over it tilt
    // with it; one of them starts out raised, the other is raised for the final lap -----------
    const bridges = [];
    const white = new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.7 }), iron = new THREE.MeshStandardMaterial({ color: 0x3a3a3a, metalness: 0.4, roughness: 0.6 });
    for (const jump of jumps) {
      const up = new THREE.Group(), down = new THREE.Group(); // the leaf's railings, raised and lowered
      up.visible = jump.on; down.visible = !jump.on;
      scene.add(up, down);
      const parts = new Map(); // what it is part of -> its beams (one mesh each)
      const beam = (a, b, size, to = scene) => {
        const o = new THREE.Object3D();
        o.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
        o.lookAt(b.x, b.y, b.z);
        o.updateMatrix();
        if (!parts.has(to)) parts.set(to, []);
        parts.get(to).push(new THREE.BoxGeometry(size, size, Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)).applyMatrix4(o.matrix));
      };
      const at = (sv, lat, h = 0, raised = false) => { const p = track.pointAt(track.wrapS(sv), lat); return { x: p.x, y: p.y + (raised ? Math.max(0, jump.lift(sv)) : 0) + h, z: p.z }; };
      // railings along the raised leaf, and along the whole span when it is down
      for (const sd of [-1, 1]) for (const [to, end, raised] of [[up, jump.sLip, true], [down, jump.sLand, false]]) {
        const lat = sd * (hw + 0.9), posts = [];
        for (let sv = jump.sRamp; sv < end; sv += 2) posts.push(at(sv, lat, 0.6, raised));
        to.add(instanced(new THREE.BoxGeometry(0.12, 1.2, 0.12), white, posts));
        for (let sv = jump.sRamp; sv < end - 1; sv += 6) beam(at(sv, lat, 1.2, raised), at(Math.min(end, sv + 6), lat, 1.2, raised), 0.16, to);
      }
      // the portal at the hinge, the balance beams tilted up with the leaf, chains to its tip
      const hinge = jump.sRamp + 3, tilt = Math.atan((jump.h / jump.ramp) * 0.9), reach = jump.sLip - 1 - hinge, H = track.pointAt(track.wrapS(hinge), 0);
      const rig = new THREE.Group();
      rig.position.set(H.x, H.y + 11, H.z);
      rig.rotation.set(0, H.heading, 0, 'YXZ');
      scene.add(rig);
      for (const sd of [-1, 1]) {
        const lat = sd * (hw + 2.2), foot = at(hinge, lat);
        beam(foot, { ...foot, y: foot.y + 11 }, 0.9);
        beam({ x: -lat, y: 0, z: -14 }, { x: -lat, y: 0, z: reach }, 0.7, rig);
        beam({ x: -lat, y: 0, z: reach }, { x: -sd * (hw + 0.6), y: -11, z: reach + 0.5 }, 0.08, rig);
        const cw = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.4, 2.4), iron);
        cw.position.set(-lat, -1.6, -14);
        rig.add(cw);
      }
      beam(at(hinge, -(hw + 2.2), 11), at(hinge, hw + 2.2, 11), 0.8);
      for (const [to, geos] of parts) { const m = new THREE.Mesh(merge(geos), white); m.castShadow = true; to.add(m); }
      // warning lamps on the portal: flashing red while it is up
      const lamps = [];
      for (const sd of [-1, 1]) {
        const p = at(hinge - 0.6, sd * (hw + 2.2), 8);
        const lamp = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTexture('rgba(255,60,40,1)', 'rgba(255,0,0,0)', 32), color: 0xff4030, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
        lamp.position.set(p.x, p.y, p.z);
        lamp.scale.setScalar(2.6);
        scene.add(lamp);
        lamps.push(lamp);
      }
      bridges.push({ j: jump, up, down, rig, tilt, lamps, k: jump.on ? 1 : 0 });
      // the bridge keeper's hut on the quay
      const hp = at(jump.sRamp + 6, -(hw + 6.5));
      const hut = new THREE.Mesh(houseGeo(3.4, 3.2, 3.4, 'spout'), houseMat);
      hut.position.set(hp.x, -0.1, hp.z);
      hut.rotation.y = track.pointAt(track.wrapS(jump.sRamp + 6), 0).heading;
      scene.add(hut);
    }

    // --- lamps along the quays ---------------------------------------------------------------
    const lamps = [], heads = [], glows = [];
    const lampAt = (x, z) => {
      if (index.nearest(x, z, 2).dist < hw + 6 || onBridge(x, z, hw + 6)) return;
      lamps.push({ x, y: -0.1, z }); heads.push({ x, y: 4.3, z }); glows.push({ x, y: 4.3, z });
    };
    for (const c of CZ) for (let x = -1400; x < 1400; x += 34) for (const sd of [-1, 1]) lampAt(x, c + sd * (CHW + 1.6));
    for (const c of CX) for (let z = -1400; z < 1400; z += 34) for (const sd of [-1, 1]) lampAt(c + sd * (CHW + 1.6), z);
    scene.add(instanced(new THREE.CylinderGeometry(0.08, 0.12, 4.2, 6).translate(0, 2.1, 0), new THREE.MeshStandardMaterial({ color: 0x1a1c1e, roughness: 0.5, metalness: 0.6 }), lamps, { cast: false }));
    scene.add(instanced(new THREE.BoxGeometry(0.5, 0.6, 0.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc880).multiplyScalar(2.4) }), heads, { cast: false }));
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.Float32BufferAttribute(glows.flatMap((g) => [g.x, g.y, g.z]), 3));
    scene.add(new THREE.Points(gg, new THREE.PointsMaterial({ map: radialTexture('rgba(255,200,120,0.7)', 'rgba(255,160,80,0)', 32), size: 3.2, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));

    // --- barges working the canals, to and fro between the bridges ------------------------
    const barges = [], festive = [], bulbMat = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(3, 3, 3) });
    const runs = [];
    for (const [alongX, list] of [[true, CZ], [false, CX]]) for (const c of list) {
      // where roads cross this canal (bridges): the barge works the stretches between them
      const cuts = [-1300, 1300];
      for (let i = 0; i < track.n; i += 2) {
        const x = track.x[i], z = track.z[i];
        if (alongX ? Math.abs(z - c) < CHW + 2 : Math.abs(x - c) < CHW + 2) cuts.push(alongX ? x : z);
      }
      cuts.sort((a, b) => a - b);
      for (let k = 0; k < cuts.length - 1; k++) if (cuts[k + 1] - cuts[k] > 180) runs.push({ alongX, c, a: cuts[k] + 40, b: cuts[k + 1] - 40 });
    }
    runs.sort(() => rand() - 0.5);
    const bargeCols = [0x2a3a5a, 0x5a2a24, 0x2a4a34, 0x3a3a3e];
    runs.slice(0, 6).forEach((r, k) => {
      const m = new THREE.Mesh(bargeGeo(bargeCols[k % 4]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
      m.castShadow = true;
      scene.add(m);
      // strings of lights from stem to stern, for the festival
      const bulbs = [], hues = [0xffc860, 0xff6a5a, 0x6ad8ff, 0x9aff8a];
      for (let i = 0; i <= 14; i++) for (const sd of [-1, 1]) bulbs.push(colored(new THREE.SphereGeometry(0.2, 5, 4).translate(sd * 1.9 * Math.min(1, (14 - i) / 4), 2.2 + Math.abs(i - 7) * 0.22, -9 + i * 1.4), hues[i % 4]));
      const lights = new THREE.Mesh(merge(bulbs), bulbMat);
      m.add(lights);
      festive.push(lights);
      barges.push({ m, ...r, ph: rand() * 10, lane: (rand() < 0.5 ? -1 : 1) * (CHW * 0.4) });
    });

    // trees along the quays, bikes parked by the road, houseboats
    const vc = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true });
    const trees = [], bikes = [], boats = [];
    for (const c of CZ) for (let x = -1500; x < 1500; x += 16 + rand() * 10) for (const sd of [-1, 1]) {
      const z = c + sd * (CHW + 3);
      if (index.nearest(x, z, 2).dist > hw + 6 && !onBridge(x, z, hw + 6)) trees.push({ x, y: -0.1, z, ry: rand() * 6.28, s: 0.8 + rand() * 0.4 });
    }
    for (const c of CX) for (let z = -1500; z < 1500; z += 16 + rand() * 10) for (const sd of [-1, 1]) {
      const x = c + sd * (CHW + 3);
      if (index.nearest(x, z, 2).dist > hw + 6 && !onBridge(x, z, hw + 6)) trees.push({ x, y: -0.1, z, ry: rand() * 6.28, s: 0.8 + rand() * 0.4 });
    }
    for (let s = 0; s < track.length; s += 7 + rand() * 9) {
      const side = rand() < 0.5 ? -1 : 1;
      const p = track.pointAt(s, side * (hw + 3.2));
      if (index.nearest(p.x, p.z, 2).dist < hw + 2.5 || canalDist(p.x, p.z) < CHW + 2) continue;
      for (let k = 0; k < 1 + Math.floor(rand() * 4); k++) bikes.push({ x: p.x + Math.sin(p.heading) * k * 0.7, y: -0.1, z: p.z + Math.cos(p.heading) * k * 0.7, ry: p.heading + Math.PI / 2 + (rand() - 0.5) * 0.3 });
    }
    for (const c of CZ) for (let x = -1400; x < 1400; x += 60 + rand() * 90) {
      if (index.nearest(x, c, 2).dist < hw + 30 || onBridge(x, c, hw + 40)) continue;
      boats.push({ x, y: WATER_Y - 0.4, z: c + (rand() < 0.5 ? -1 : 1) * (CHW - 3), ry: Math.PI / 2 });
    }
    scene.add(instanced(treeGeo(), vc, trees));
    scene.add(instanced(bikeGeo(), vc, bikes, { cast: false }));
    if (boats.length) scene.add(instanced(boatGeo(), vc, boats));

    // windmills on the edge of town
    const mills = [];
    for (const [x, z] of [[-900, -650], [950, 620], [-1050, 520]]) {
      if (index.nearest(x, z, 4).dist < 80) continue;
      const m = windmill();
      m.position.set(x, -0.1, z);
      m.rotation.y = Math.atan2(-x, -z);
      scene.add(m);
      mills.push(m);
    }

    // --- the festival of the final lap: paper lanterns rising off the canals, fireworks ------
    const launch = [];
    for (let i = 0; i < track.n; i += 6) for (const c of CZ) { const d = Math.abs(track.z[i] - c); if (d > 16 && d < 170) launch.push([track.x[i], c]); }
    for (let i = 0; i < track.n; i += 6) for (const c of CX) { const d = Math.abs(track.x[i] - c); if (d > 16 && d < 170) launch.push([c, track.z[i]]); }
    const nL = launch.length ? Math.round(300 * Math.max(0.5, density)) : 0;
    const lanterns = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.75, 0.5, 1.7, 7), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff9a3a).multiplyScalar(2.6) }), Math.max(1, nL));
    lanterns.frustumCulled = false; lanterns.visible = false;
    const lan = Array.from({ length: nL }, () => { const [x, z] = launch[Math.floor(rand() * launch.length)]; return { x: x + (rand() - 0.5) * 16, z: z + (rand() - 0.5) * 16, wait: rand() * rand() * 26, v: 1.6 + rand() * 1.8, ph: rand() * 6 }; });
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < nL; i++) lanterns.setMatrixAt(i, m4.makeScale(0, 0, 0));
    scene.add(lanterns);
    const works = fireworks(Array.from({ length: 18 }, (_, k) => { const a = rand() * 6.28, r = 60 + rand() * 230; return [Math.cos(a) * r * 1.3, 0, 40 + Math.sin(a) * r, 95 + rand() * 80 + (k % 3) * 20]; }), rand);
    scene.add(works.pts);
    const wu = water.uniforms, F = { on: false, t: 0 }, dings = every(3.4), toot = every(1), noise = (name, o) => { if (mood.world?.sound) mood.world.sound(name, o); };
    let hooted = -99;
    const mood = new Mood({
      top: 0x0a1238, horizon: 0x5a5690, bottom: 0x1c2036, cloudColor: 0x4a4478, clouds: 0.5, stars: 1.1, sunIntensity: 0.5, glow: 0.3, fog: 0x34385a, density: 0.002,
      sun: 0xff9a60, hemiSky: 0x6a7ee0, hemiGround: 0x4a3440, sunK: 0.25, hemiK: 0.8, envK: 0.55,
    }, { secs: 9, more: [[wu.uSkyTop.value, 0x141e4a], [wu.uSkyHorizon.value, 0x54528a], [wu.uDeep.value, 0x0c1420], [wu.uShallow.value, 0x243040]] });

    // reflections: warm brick and sky
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const b = new THREE.Mesh(new THREE.BoxGeometry(30, 30 + rand() * 30, 10), new THREE.MeshBasicMaterial({ color: BRICK[i % BRICK.length] }));
      b.position.set(Math.cos(a) * 200, 10, Math.sin(a) * 200);
      b.lookAt(0, 10, 0);
      envScene.add(b);
    }

    return {
      landmark: { s: [...crossings.map((j) => j * track.step), ...(jump ? [jump.sLip] : [])], range: 30 },
      onLap({ final, reset, world }) {
        mood.bind(world);
        F.on = final && !reset; F.t = 0;
        mood.set(F.on, reset);
        if (reset) for (const b of bridges) b.k = b.j.on ? 1 : 0;
        return F.on ? { title: 'WRONG BRIDGE', sub: 'ONE CAME DOWN. THE NEXT WENT UP.' } : null;
      },
      onDrop(j, on) {
        const b = bridges.find((q) => q.j === j);
        if (b) { b.up.visible = on; b.down.visible = !on; }
        if (j.deck) j.deck.visible = !on;
        const p = track.pointAt(j.sLip, 0);
        noise('creak', { ...p, vol: 1.4, far: 0.15 }); noise('thud', { ...p, vol: on ? 0.8 : 1.3, far: 0.15 });
      },
      update(dt, time, camera, focus) {
        water.uniforms.uTime.value = time;
        mood.update(dt);
        houseMat.emissiveIntensity = mood.k * 1.5;
        for (const l of festive) l.visible = mood.k > 0.3;
        lanterns.visible = works.pts.visible = F.on;
        if (F.on) {
          F.t += dt;
          const a = lanterns.instanceMatrix.array;
          for (let i = 0; i < nL; i++) {
            const l = lan[i], t = F.t - l.wait, y = t > 0 ? (t * l.v) % 110 : 0, s = Math.min(1, y / 3, (110 - y) / 12), o = i * 16;
            a[o] = a[o + 5] = a[o + 10] = Math.max(0, s);
            a[o + 12] = l.x + Math.sin(time * 0.3 + l.ph) * 2 + y * 0.1; a[o + 13] = y; a[o + 14] = l.z + Math.cos(time * 0.26 + l.ph) * 2;
          }
          lanterns.instanceMatrix.needsUpdate = true;
          const was = works.mat.uniforms.uT.value, now = works.mat.uniforms.uT.value = F.t < 2 ? 0 : (F.t - 2) % works.length;
          for (const b of works.bursts) if (was < b.t && now >= b.t) noise('firework', b);
          works.mat.uniforms.uPx.value = innerHeight * 0.9;
        }
        for (const m of mills) m.userData.hub.rotation.z = time * 0.6;
        if (dings(time)) for (const b of bridges) if (b.j.on) noise('crossing', { ...track.pointAt(b.j.sLip, 0), vol: 0.8 }); // (a raised bridge)
        if (time < hooted) hooted = -99; // a new race
        if (focus && toot(time) && time - hooted > 20) { // a barge says hello
          const b = barges.find((q) => Math.hypot(q.m.position.x - focus.x, q.m.position.z - focus.z) < 110);
          if (b) { hooted = time; noise('horn', { follow: b.m.position, vol: 0.5, pitch: 1.7 }); }
        }
        for (const b of bridges) {
          b.k = Math.max(0, Math.min(1, b.k + (b.j.on ? dt : -dt) / 3));
          b.rig.rotation.x = -b.tilt * b.k * b.k * (3 - 2 * b.k);
          for (const l of b.lamps) l.visible = b.j.on && Math.floor(time * 2) % 2 === 0;
        }
        for (const b of barges) {
          // a slow shuttle: 3.5 m/s along the stretch and back, turning at the ends
          const L = b.b - b.a, period = (2 * L) / 3.5, t = ((time + b.ph * period) % period + period) % period;
          const fwd = t < period / 2, u = fwd ? (t / (period / 2)) * L : L - ((t - period / 2) / (period / 2)) * L;
          const pos = b.a + u, lane = fwd ? b.lane : -b.lane;
          if (b.alongX) b.m.position.set(pos, WATER_Y - 0.25, b.c + lane); else b.m.position.set(b.c + lane, WATER_Y - 0.25, pos);
          b.m.rotation.y = b.alongX ? (fwd ? Math.PI / 2 : -Math.PI / 2) : (fwd ? 0 : Math.PI);
        }
      },
    };
  },
};
