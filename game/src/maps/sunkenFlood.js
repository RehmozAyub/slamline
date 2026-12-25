// SUNKEN CITY's glass tubes, and what becomes of them. Lap 2: cracks, thin jets of water, amber
// lights. Final lap: the south tube has burst, its road drops into the abyss as the race comes up to
// it, the sea pours in over what is left, everything turns red, and a floodgate off the first bend
// swings open: the way out. On a reset it is all whole and dry again.
import * as THREE from 'three';
import { merge, instanced, colored } from '../scenery.js';
import { textTexture, radialTexture } from '../textures.js';
import { SEA, glow, glassMaterial, sweep, tubeSection, TUBE, TROUGH, A0, A1, archGeo, floodRibbon, jets, lie } from './sunkenSea.js';
import { every } from '../mapSounds.js';

const AQUA = new THREE.Color(0x7affea).multiplyScalar(1.5), AMBER = new THREE.Color(0xffa21a).multiplyScalar(2.4), RED = new THREE.Color(0xff0a06).multiplyScalar(2.7);

export function sunkenFlood({ scene, track, tunnels, late, cuts, mats, alarm, rand, density, ground, spray, grand, mesh, onRoad }) {
  const hw = track.halfWidth, P = {}, calm = glow(0x7affea, 1.5); // the north tube's own lights
  const south = tunnels[1] || null, glasses = [];
  const inGap = (s) => late && track.deltaS(late.sLip, s) > 0 && track.deltaS(s, late.sLand) > 0;
  const hull = mats.stone, slabs = [];

  // --- the tubes: glass, a trough of concrete under the road, steel rings, hoops of light, piers --------------
  const ring = new THREE.TorusGeometry(TUBE.r + 0.32, 0.34, 4, 26).translate(0, TUBE.up, 0);
  const hoop = new THREE.TorusGeometry(TUBE.r - 0.35, 0.13, 4, 30, A1 - A0).rotateZ(A0).translate(0, TUBE.up, 0);
  const wide = new THREE.TorusGeometry(TUBE.r - 0.45, 0.24, 4, 30, A1 - A0).rotateZ(A0).translate(0, TUBE.up, 0); // (the ones that turn red)
  tunnels.forEach((t, n) => {
    const glass = new THREE.Mesh(sweep(track, t.a, t.b, tubeSection()), glassMaterial({ cracks: true, seam: [5.6, 8] }));
    glass.renderOrder = 4;
    scene.add(glass);
    glasses.push(glass.material);
    const rings = [], hoops = [], piers = [], broken = n === 1 && late;
    for (const [a, b] of broken ? [[t.a, late.sLip], [late.sLand, t.b]] : [[t.a, t.b]]) mesh(sweep(track, a, b, TROUGH), hull);
    for (let s = t.a, k = 0; s <= t.b; s += 8, k++) {
      track.pointAt(s, 0, P);
      const at = { x: P.x, y: P.y, z: P.z, ry: P.heading };
      if (broken && inGap(s)) continue;
      rings.push(at);
      if (k % (n ? 2 : 3) === 1) hoops.push(at);
      if (k % 5 === 2) { const y = ground(P.x, P.z); if (y > -20 && P.y - y > 5.5) piers.push({ ...at, y: y - 3, sy: P.y - 4.2 - y + 3 }); }
    }
    scene.add(instanced(ring, mats.steel, rings), instanced(n ? wide : hoop, n ? alarm : calm, hoops, { cast: false }));
    scene.add(instanced(merge([new THREE.BoxGeometry(5, 1, 3).translate(-5.5, 0.5, 0), new THREE.BoxGeometry(5, 1, 3).translate(5.5, 0.5, 0)]), hull, piers, { receive: true }));
    for (const s of [t.a, t.b]) { // a collar at either mouth
      const g = onRoad(s);
      mesh(new THREE.TorusGeometry(TUBE.r + 1, 1.35, 8, 44).translate(0, TUBE.up, 0), mats.steel, 0, 0, 0, 0, g);
      mesh(new THREE.TorusGeometry(TUBE.r - 0.1, 0.24, 6, 44, A1 - A0).rotateZ(A0).translate(0, TUBE.up, 0), n ? alarm : calm, 0, 0, 0, 0, g, false);
    }
    if (broken) { // the stretch that falls, in four pieces with their rings
      const N = 4, len = late.gap / N;
      for (let k = 0; k < N; k++) {
        const a = late.sLip + k * len, m = track.pointAt(a + len / 2, 0), g = new THREE.Group();
        g.position.set(m.x, m.y, m.z);
        mesh(sweep(track, a, a + len, TROUGH).translate(-m.x, -m.y, -m.z), hull, 0, 0, 0, 0, g);
        const r = mesh(ring, mats.steel, 0, 0, 0, m.heading, g);
        r.position.y = 0;
        scene.add(g);
        slabs.push({ g, x: m.x, y: m.y, z: m.z, late: 0.1 + Math.abs(k - 1.4) * 0.22, rx: (rand() - 0.5) * 0.9, rz: (rand() - 0.5) * 1.1 });
      }
    }
  });

  // --- leaks: on lap 2 thin hard jets, on the final lap the sea ---------------------------------------------------
  const leaks = [], onGlass = (s, a, o, inward, down, ahead) => {
    track.pointAt(s, 0, P);
    const l = Math.cos(a) * (TUBE.r - 0.3), h = TUBE.up + Math.sin(a) * (TUBE.r - 0.3), c = -Math.cos(a) * inward, v = Math.sin(P.heading), w = Math.cos(P.heading);
    leaks.push({ x: P.x + P.rx * l, y: P.y + h, z: P.z + P.rz * l, vx: P.rx * c + v * ahead, vy: -Math.sin(a) * down, vz: P.rz * c + w * ahead, g: 12, ...o });
  };
  const zones = [], floods = [], sheets = [];
  let side = 0;
  if (south && late) {
    for (let s = south.a + 26; s < south.b - 14; s += 21) if (!inGap(s)) onGlass(s, 0.35 + rand() * 2.4, { from: 2, size: 0.42, spread: 0.06, life: 1.15, grow: 2.2 }, 13, 4, 5);
    for (const s of [late.sLip - 2, late.sLand + 3]) for (const a of [-0.05, 0.4, 2.74, 3.19]) onGlass(s, a, { from: 3, size: 1.3, spread: 0.3, life: 1.1, grow: 2.2, wide: 1.5 }, 6, 6, s < late.sLip ? 5 : -5);
    for (let s = late.sLand + 14; s < south.b - 24; s += 19) onGlass(s, side++ % 2 ? 0.3 : 2.84, { from: 3, size: 0.85, spread: 0.24, life: 0.9, grow: 2.4, wide: 1 }, 9, -3, 3);
    // what covers the road, and which tyres feel it
    const before = floodRibbon(track, south.a + 6, late.sRamp + 1, hw + 0.4), after = floodRibbon(track, late.sLand + 1, south.b + 26, hw + 0.4);
    floods.push(before, after);
    for (const sd of [-1, 1]) sheets.push(floodRibbon(track, late.sLand + 2, late.sLand + 46, hw, 0, [[sd * 12.9, 9.5], [sd * 12.2, 6.5], [sd * 11.7, 3], [sd * 11.4, -0.4]], [-0.55, 0.05]));
    scene.add(...floods, ...sheets);
    zones.push({ a: south.a + 16, b: late.sRamp - 2, grip: 0.95, drag: 0.02, spray: [0.75, 0.98, 1], on: false }, { a: late.sLand + 6, b: south.b + 10, grip: 0.86, drag: 0.09, spray: [0.75, 0.98, 1], on: false });
  }
  for (let k = 0; k < 7; k++) { // the grand dome leaks too
    const a = k * 0.9 + 0.3, r = grand.R * 0.72;
    leaks.push({ x: grand.x + Math.cos(a) * r, y: grand.y + grand.R * 0.55 * 0.67, z: grand.z + Math.sin(a) * r, vx: -Math.cos(a) * 6, vy: 0, vz: -Math.sin(a) * 6, g: 11, from: k % 2 ? 3 : 2, size: k % 2 ? 1.5 : 0.7, spread: 0.3, life: 3.3, grow: 2.4, wide: 3 });
  }
  const water = jets(leaks, Math.round(34 + 46 * density), { add: false });
  spray.push(water);
  scene.add(water);
  // red pools of light sweeping the road under the south tube
  const beat = new THREE.MeshBasicMaterial({ map: radialTexture('rgba(255,255,255,0.5)', 'rgba(255,255,255,0)'), color: 0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  if (south) {
    const list = [];
    for (let s = south.a - 40; s < south.b + 30; s += 26) if (!inGap(s) && !(late && late.near(s, 34))) { track.pointAt(s, 0, P); list.push({ x: P.x, y: P.y + 0.09, z: P.z, ...lie(track, s) }); }
    const m = instanced(new THREE.PlaneGeometry(26, 26).rotateX(-Math.PI / 2), beat, list, { cast: false });
    m.renderOrder = 3;
    scene.add(m);
  }

  // --- glass flying as the tube goes ---------------------------------------------------------------------------------
  const SH = 90, bits = Array.from({ length: SH }, () => ({ a: rand() * 3.14, d: rand(), v: 5 + rand() * 16, w: rand() * 8, s: 0.4 + rand() * 1.6 }));
  const shards = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 3), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xc8fffa).multiplyScalar(1.5), transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }), SH);
  shards.frustumCulled = false; shards.visible = false;
  scene.add(shards);

  // --- the floodgate: a round door across the way that only opens on the final lap ------------------------------------
  const exit = cuts.length ? cuts.reduce((a, b) => (b.a < a.a ? b : a)) : null;
  let gate = null;
  if (exit) {
    const path = exit.path, off = (u) => { path.pointAt(u, 0, P); return Math.abs(track.project(P.x, P.z).lateral); };
    let u0 = 0, u1 = path.length;
    while (u0 < path.length * 0.6 && off(u0) < hw + 11.5) u0 += 2;
    while (u1 > path.length * 0.4 && off(u1) < hw + 11.5) u1 -= 2;
    const r = 8.4, p = path.pointAt(u0, 0, {}), g = new THREE.Group(), yellow = 0xe8a81a, dark = 0x2a3438;
    g.position.set(p.x, p.y, p.z); g.rotation.y = p.heading;
    const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.4 });
    mesh(archGeo(r + 0.7, 1.7, 3.4), mats.steel, 0, 0, 0, 0, g);
    mesh(archGeo(r - 0.1, 0.24, 0.5), alarm, 0, 0, 0, 0, g, false);
    const door = new THREE.Group(); // (hung on its left edge)
    door.position.set(r, 0, 0);
    const face = [colored(new THREE.CylinderGeometry(r, r, 1.1, 36).rotateX(Math.PI / 2), 0x6a5a3c), colored(new THREE.TorusGeometry(r - 0.8, 0.5, 6, 36), yellow), colored(new THREE.TorusGeometry(2.4, 0.28, 6, 24).translate(0, 0, -1.1), yellow), colored(new THREE.CylinderGeometry(0.8, 1.2, 2.4, 12).rotateX(Math.PI / 2), dark)];
    for (let k = 0; k < 8; k++) face.push(colored(new THREE.BoxGeometry(0.7, r - 1.6, 1.7).translate(0, (r - 1.6) / 2 + 0.9, 0).rotateZ(k * Math.PI / 4), k % 2 ? dark : 0x86744c));
    mesh(merge(face), paint, -r, 2, 0, 0, door);
    g.add(door);
    const back = track.pointAt(exit.a - 40, 0), sign = mesh(new THREE.PlaneGeometry(11, 2.4), new THREE.MeshBasicMaterial({ map: textTexture('FLOODGATE 7', { bg: '#1c1408', fg: '#ffd23f', accent: '#ff5a1a' }) }), p.x, p.y + r + 5.4, p.z, Math.atan2(back.x - p.x, back.z - p.z), scene, false);
    sign.userData.stays = true;
    scene.add(g);
    // the old service tube behind it: bare rings, half its glass gone
    const rings = [], lights = [];
    for (let u = u0 + 12; u < u1; u += 12) { path.pointAt(u, 0, P); rings.push({ x: P.x, y: P.y, z: P.z, ry: P.heading }); }
    const service = new THREE.Mesh(sweep(path, u0, u1, Array.from({ length: 17 }, (_, k) => { const a = 3.4 - (k / 16) * 3.66; return [Math.cos(a) * r, 2 + Math.sin(a) * r]; })), glassMaterial({ cracks: true, seam: [4, 6] }));
    service.material.uniforms.uCrack.value = 0.8;
    service.material.uniforms.uBreak.value.set(u0 + (u1 - u0) * 0.42, 24);
    service.renderOrder = 4;
    scene.add(service, instanced(new THREE.TorusGeometry(r + 0.2, 0.26, 6, 28, 3.66).rotateZ(-0.26).translate(0, 2, 0), mats.steel, rings), instanced(new THREE.TorusGeometry(r - 0.2, 0.1, 5, 26, 3.66).rotateZ(-0.26).translate(0, 2, 0), alarm, rings.filter((_, i) => i % 2), { cast: false }));
    gate = { door, open: 0, at: p };
  }

  const split = every(4.1), blare = every(3.2), noise = (name, s, o) => { if (S.world?.sound && late) { const p = track.pointAt(track.wrapS(s), 0); S.world.sound(name, { x: p.x, y: p.y + TUBE.up, z: p.z, ...o }); } };
  const S = { phase: 1, wet: 0, t: -1, dropped: false, idx: -1, world: null }, near = {}, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(), tint = new THREE.Color();
  const settle = () => { for (const s of slabs) { s.g.position.set(s.x, s.y, s.z); s.g.rotation.set(0, 0, 0); s.g.visible = true; } shards.visible = false; S.t = -1; };
  return {
    zones, exit,
    onLap({ lap, final, reset, world }) {
      S.phase = final ? 3 : lap >= 2 ? 2 : 1; S.world = world;
      if (exit) world.setShortcut(exit, S.phase === 3);
      zones.forEach((z) => { z.on = S.phase === 3; });
      water.material.uniforms.uLap.value = S.phase;
      if (reset) { S.wet = S.phase === 3 ? 1 : 0; if (gate) gate.open = S.wet; S.dropped = false; settle(); }
      if (reset) return null;
      if (S.phase === 3 && gate) world.sound?.('creak', { x: gate.at.x, y: gate.at.y + 4, z: gate.at.z, vol: 1.5, far: 0.15 });
      if (S.phase === 3) return { title: 'THE GLASS IS GOING', sub: 'FLOODGATE OPEN, SOUTH TUBE GONE' };
      return lap === 2 ? { title: 'CRACKS IN THE GLASS', sub: 'PROBABLY NOTHING' } : null;
    },
    onDrop(j, on) { S.dropped = on; if (!on) settle(); },
    update(dt, time, focus) {
      const F = focus || track.pointAt(0, 0, P);
      track.project(F.x, F.z, near.idx ?? -1, near);
      S.wet += Math.max(-dt, Math.min(dt * 0.5, (S.phase === 3 ? 1 : 0) - S.wet));
      // lights: aqua, amber with a slow beat, red with a fast one
      const pulse = 0.5 + 0.5 * Math.sin(time * (S.phase === 3 ? 7.5 : 3.6)), to = S.phase === 1 ? AQUA : S.phase === 2 ? AMBER : RED;
      alarm.color.copy(to).multiplyScalar(S.phase === 1 ? 1 : 0.3 + 0.7 * pulse);
      beat.color.copy(S.phase === 1 ? tint.setScalar(0) : tint.copy(to).multiplyScalar(0.34 * pulse));
      const crack = S.phase === 1 ? 0 : S.phase === 2 ? 0.75 : 1;
      if (glasses[1]) { glasses[1].uniforms.uCrack.value = crack; glasses[1].uniforms.uAlarm.value.set(to.r, to.g, to.b).multiplyScalar(S.phase === 1 ? 0 : 0.16 * pulse); }
      if (glasses[0]) glasses[0].uniforms.uCrack.value = S.phase === 3 ? 0.6 : 0;
      if (grand.glass) grand.glass.material.uniforms.uCrack.value = crack * 0.7;
      floods.forEach((f) => { f.material.uniforms.uOn.value = S.wet; f.visible = S.wet > 0; });
      sheets.forEach((f) => { f.material.uniforms.uOn.value = S.wet * 0.9; f.visible = S.wet > 0; });
      if (glasses[1] && late) glasses[1].uniforms.uBreak.value.set(late.sLip + late.gap / 2, S.dropped ? late.gap / 2 + 9 : 0);
      if (gate) { gate.open += ((S.phase === 3 ? 1 : 0) - gate.open) * Math.min(1, dt * 2.4); gate.door.rotation.y = gate.open * 1.75; }
      // the road goes as the race comes up to it
      if (late && S.dropped && S.t < 0) { const d = track.deltaS(near.s, late.sLip); if (d > -60 && d < 330) { S.t = 0; shards.visible = true; noise('crack', late.sLip, { vol: 1.5, pitch: 0.7 }); noise('burst', late.sLip + late.gap / 2, { vol: 1.2 }); } }
      if (S.phase > 1 && split(time)) noise('crack', south.a + Math.random() * (south.b - south.a), { vol: 0.9, pitch: 0.8 + Math.random() * 0.6 }); // (the glass goes on splitting)
      if (S.phase === 3 && blare(time)) noise('alarm', south.a, { vol: 0.9 });
      if (S.t >= 0 && S.t < 9) {
        S.t += dt;
        for (const s of slabs) {
          const t = Math.max(0, S.t - s.late);
          s.g.position.set(s.x, s.y - 5.5 * t * t, s.z);
          s.g.rotation.set(s.rx * t, 0, s.rz * t);
          s.g.visible = t < 5;
        }
        for (let i = 0; i < SH; i++) {
          const b = bits[i], t = S.t, l = Math.cos(b.a) * (TUBE.r + b.v * Math.min(t, 1.2) * 0.8), h = TUBE.up + Math.sin(b.a) * (TUBE.r + b.v * Math.min(t, 1.2) * 0.5) - 3.2 * t * t;
          track.pointAt(late.sLip + b.d * late.gap, l, P);
          m4.compose(v.set(P.x, P.y + h, P.z), q.setFromEuler(e.set(b.w * t, b.w + t * 2, t * 3)), sc.setScalar(b.s));
          shards.setMatrixAt(i, m4);
        }
        shards.instanceMatrix.needsUpdate = true;
        shards.visible = S.t < 6;
      }
    },
  };
}
