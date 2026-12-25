// What moves in MIRAGE BAY: traffic on the city's streets, a news helicopter over the race with
// its searchlight on the road, speedboats racing the pack along the corniche, yachts, the caravan,
// whirlwinds over the dunes - one of which crosses the road ahead of the leaders and leaves
// drifts of sand - and fireworks over the great tower when the race comes in through the frame.
import * as THREE from 'three';
import { colored, merge } from '../scenery.js';
import { radialTexture } from '../textures.js';
import { RoadHazards } from '../hazards.js';
import { Mood, roadRibbon } from '../finale.js';
import { every } from '../mapSounds.js';

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bright = (c, k, extra = {}) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), ...extra });

// stretches of street along the grid lines (x = 62k, z = 60k) that `free(x, z)` lets a car use
function streets(free, [x0, x1, z0, z1]) {
  const out = [], step = 8;
  const scan = (alongX, c, a, b) => {
    let from = null;
    for (let u = a; u <= b + step; u += step) {
      const ok = u <= b && (alongX ? free(u, c) : free(c, u));
      if (ok && from === null) from = u;
      if (!ok && from !== null) { if (u - step - from >= 110) out.push({ alongX, c, a: from, len: u - step - from }); from = null; }
    }
  };
  for (let x = Math.ceil(x0 / 62) * 62; x <= x1; x += 62) scan(false, x, z0, z1);
  for (let z = Math.ceil(z0 / 60) * 60; z <= z1; z += 60) scan(true, z, x0, x1);
  return out;
}

function helicopter() {
  const g = new THREE.Group(), vc = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.4 });
  const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); g.add(m); return m; };
  add(merge([
    colored(new THREE.SphereGeometry(1.5, 14, 10).scale(1, 1.05, 1.7), 0xe8eaf0),
    colored(new THREE.CylinderGeometry(0.22, 0.5, 5.4, 8).rotateX(Math.PI / 2).translate(0, 0.4, -4.4), 0xc8202c),
    colored(new THREE.BoxGeometry(0.16, 1.9, 1).translate(0, 1.1, -6.9), 0xc8202c),
    colored(new THREE.CylinderGeometry(0.14, 0.14, 1, 6).translate(0, 1.9, 0), 0x303238),
    ...[-1, 1].map((s) => colored(new THREE.CylinderGeometry(0.08, 0.08, 4, 6).rotateX(Math.PI / 2).translate(s * 1.2, -1.9, 0.2), 0x303238)),
    ...[-1, 1].flatMap((s) => [-0.8, 1].map((z) => colored(new THREE.CylinderGeometry(0.06, 0.06, 0.9, 5).translate(s * 1.05, -1.5, z), 0x303238))),
  ]), vc);
  add(new THREE.SphereGeometry(1.42, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(0.9).scale(1, 1, 1.72).translate(0, 0.12, 0.16), new THREE.MeshStandardMaterial({ color: 0x101a28, roughness: 0.08, metalness: 0.8 }));
  const blades = add(merge([new THREE.BoxGeometry(11, 0.06, 0.34), new THREE.BoxGeometry(0.34, 0.06, 11)]), new THREE.MeshBasicMaterial({ color: 0x20222a }));
  blades.position.y = 2.4;
  const disc = add(new THREE.CircleGeometry(5.5, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x9aa4b8, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }));
  disc.position.y = 2.42;
  const strobe = add(new THREE.SphereGeometry(0.24, 6, 5), bright(0xff2020, 6));
  strobe.position.set(0, -1.6, -1);
  return { g, blades, strobe };
}

// a searchlight's beam: a cone from the origin down -y, 1 m long and 1 m wide at the foot (scaled)
function beamMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying float vL, vE; void main() { vL = -position.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vE = abs(dot(normalize(normalMatrix * normal), normalize(mv.xyz))); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying float vL, vE; void main() { gl_FragColor = vec4(vec3(0.8, 0.9, 1.0) * 0.2 * vE * vE * pow(max(0.0, 1.0 - vL * 0.85), 1.6), 1.0); }',
  });
}

// --- the sandstorm of the final lap -----------------------------------------------------------
// A wall of dust rolls in from the desert, over the dunes and through the city; behind it the air is
// full of sand, the great tower's searchlights sweep through it and the dune road is half buried:
// sand blowing over the tarmac (less grip) and drifts to steer round.
const DUNES = [3110, 3600]; // metres along the road
const DRIFTS = [[3150, 1], [3166, 0], [3385, -1], [3401, 0], [3525, 1], [3541, -1]]; // [where, lane]: one lane is always clear
const NOISE = `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y); }
  float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1 + 3.7) * 0.28 + noise(p * 4.3 + 9.1) * 0.17; }`;

function sandstorm({ scene, track, hazards, tower, density, rand }) {
  const hw = track.halfWidth, W = { on: false, t: 0, k: 0 }, FROM = 1650, TO = -900, SPEED = 175;
  // the wall: three curtains one behind the other, ragged at the top, boiling upwards
  const wallMats = [], wall = new THREE.Group();
  for (let k = 0; k < 3; k++) {
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, uFade: { value: 0 }, uSeed: { value: k * 17.3 }, uDark: { value: new THREE.Color(0x5a3418) }, uLit: { value: new THREE.Color(0xd89a5a) } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uTime, uFade, uSeed; uniform vec3 uDark, uLit; varying vec2 vUv; ${NOISE}
        void main() {
          vec2 p = vec2(vUv.x * 26.0 + uSeed, vUv.y * 3.0 - uTime * 0.22);
          float n = fbm(p + fbm(p * 0.7 + uTime * 0.05) * 1.6), top = 0.55 + 0.4 * fbm(vec2(vUv.x * 13.0 + uSeed, uTime * 0.06));
          float a = smoothstep(top, top - 0.22 - n * 0.2, vUv.y) * smoothstep(0.0, 0.04, vUv.x) * smoothstep(1.0, 0.96, vUv.x);
          gl_FragColor = vec4(mix(uDark, uLit, n * n * 1.5 * (0.35 + vUv.y)), a * uFade * 0.96);
        }`,
    });
    const c = new THREE.Mesh(new THREE.PlaneGeometry(5200, 430 - k * 60).translate(0, 190 - k * 30, k * -45), m);
    c.renderOrder = 6; c.frustumCulled = false;
    wall.add(c); wallMats.push(m);
  }
  wall.visible = false;
  scene.add(wall);
  // the air full of sand: streaks in a box round whoever is looking
  const n = Math.round(700 + 900 * density), pos = new Float32Array(n * 6), end = new Float32Array(n * 2), BOX = 64;
  for (let i = 0; i < n; i++) { const p = [rand() * BOX, rand() * 22, rand() * BOX]; pos.set([...p, ...p], i * 6); end.set([0, 1], i * 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
  const airMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uFade: { value: 0 } },
    vertexShader: `attribute float aEnd; uniform float uTime, uFade; varying float vA;
      void main() {
        vec3 wind = vec3(-9.0, 0.6, -30.0), p = position + wind * uTime * (0.7 + 0.6 * fract(position.x * 7.3));
        vec3 o = cameraPosition - vec3(${BOX / 2}.0, 7.0, ${BOX / 2}.0);
        p = o + mod(p - o, vec3(${BOX}.0, 22.0, ${BOX}.0));
        float d = distance(p, cameraPosition);
        vA = uFade * smoothstep(3.0, 9.0, d) * smoothstep(${BOX / 2}.0, ${BOX / 4}.0, d) * (1.0 - aEnd * 0.8);
        gl_Position = projectionMatrix * viewMatrix * vec4(p - wind * aEnd * 0.045, 1.0);
      }`,
    fragmentShader: 'varying float vA; void main() { gl_FragColor = vec4(0.95, 0.74, 0.48, vA * 0.6); }',
  });
  const air = new THREE.LineSegments(g, airMat);
  air.frustumCulled = false; air.visible = false; air.renderOrder = 7;
  scene.add(air);
  // sand on the dune road: a thin sheet of it, streaming across
  const sheetMat = new THREE.ShaderMaterial({
    fog: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uFade: { value: 0 }, uLen: { value: DUNES[1] - DUNES[0] } }]),
    vertexShader: '#include <fog_pars_vertex>\nvarying vec2 vUv; void main() { vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}',
    fragmentShader: `#include <fog_pars_fragment>
      uniform float uTime, uFade, uLen; varying vec2 vUv; ${NOISE}
      void main() {
        float lat = vUv.x * 21.0, s = vUv.y, edge = pow(abs(vUv.x - 0.5) * 2.0, 3.0);
        float lie = smoothstep(0.42, 0.75, fbm(vec2(lat * 0.16, s * 0.05)) + edge * 0.5);
        float run = smoothstep(0.52, 0.8, fbm(vec2(lat * 0.22 + uTime * 3.4, s * 0.5 + lat * 0.12 + uTime * 0.6)));
        float a = max(lie * 0.92, run * 0.6) * smoothstep(0.0, 25.0, s) * smoothstep(uLen, uLen - 25.0, s);
        gl_FragColor = vec4(mix(vec3(0.42, 0.18, 0.06), vec3(0.62, 0.32, 0.12), run * 0.7 + 0.3 * noise(vec2(lat, s) * 2.0)), a * uFade);
        #include <fog_fragment>
      }`,
  });
  const sheet = new THREE.Mesh(roadRibbon(track, DUNES[0], DUNES[1], [-hw - 0.4, hw + 0.4], 0.07, 1, 4), sheetMat);
  sheet.visible = false; sheet.renderOrder = 2;
  scene.add(sheet);
  // the great tower's searchlights
  const beams = [], beamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uFade: { value: 0 } },
    vertexShader: 'varying float vL, vE; void main() { vL = uv.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vE = abs(dot(normalize(normalMatrix * normal), normalize(mv.xyz))); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float uFade; varying float vL, vE; void main() { gl_FragColor = vec4(vec3(1.0, 0.86, 0.6) * uFade * 0.75 * vE * vE * vL * vL, 1.0); }',
  });
  for (let k = 0; k < 3; k++) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(3, 58, 1500, 20, 1, true).translate(0, -750, 0).rotateX(-Math.PI / 2 + 0.13), beamMat);
    b.position.set(tower.x, tower.h * 0.84, tower.z);
    b.rotation.y = (k / 3) * Math.PI * 2;
    b.visible = false; b.frustumCulled = false; b.renderOrder = 8;
    scene.add(b); beams.push(b);
  }
  const zone = { a: DUNES[0] + 15, b: DUNES[1] - 15, grip: 0.72, drag: 0.05, spray: [0.86, 0.66, 0.4], on: false }, drifts = [];
  const mood = new Mood({
    top: 0x4a3420, horizon: 0xa8703c, bottom: 0x6a4626, cloudColor: 0x8a5c34, clouds: 0.9, stars: 0, sunIntensity: 0.6, glow: 0.2, rays: 0, fog: 0x9a6636, density: 0.0033,
    sun: 0xffa050, hemiSky: 0xd8a064, hemiGround: 0x8a5a30, sunK: 0.35, hemiK: 0.95, envK: 0.7,
  }, { secs: 5 });
  const blow = every(6.5);
  return {
    mood, zones: [zone],
    onLap(final, reset, world) {
      mood.bind(world);
      W.on = final && !reset; W.t = 0;
      zone.on = W.on;
      for (const h of drifts.splice(0)) { const i = hazards.list.indexOf(h); if (i >= 0) hazards.list.splice(i, 1); scene.remove(h.mesh); }
      if (reset) { W.k = 0; mood.set(false, true); wall.visible = air.visible = sheet.visible = false; for (const b of beams) b.visible = false; }
      if (W.on) for (const [s, lane] of DRIFTS) { const h = hazards.spawn('snow', s, lane * 6.4); h.life = 1e9; drifts.push(h); }
      return W.on ? { title: 'SANDSTORM', sub: 'FOLLOW THE LIGHTS. THERE ARE A FEW.' } : null;
    },
    update(dt, time, focus) {
      if (W.on) W.t += dt;
      const z = FROM - W.t * SPEED;
      // it goes dark as the wall comes over whoever we are following
      if (W.on && !mood.on && z < (focus ? focus.z : 0) + 260) { mood.set(true); if (focus) mood.world.sound?.('gust', { x: focus.x, y: focus.y + 15, z: focus.z + 60, vol: 1.4 }); }
      if (mood.on && mood.k > 0.9 && focus && blow(time)) mood.world.sound?.('gust', { x: focus.x + (Math.random() - 0.5) * 160, y: focus.y + 15, z: focus.z + (Math.random() - 0.5) * 160, vol: 0.8, pitch: 0.8 + Math.random() * 0.5 });
      mood.update(dt);
      W.k = mood.k;
      wall.visible = W.on && z > TO;
      if (wall.visible) {
        wall.position.set(0, 0, z);
        wallMats.forEach((m) => { m.uniforms.uTime.value = time; m.uniforms.uFade.value = Math.min(1, W.t / 1.5, Math.max(0, (z - TO) / 500)) * (1 - 0.6 * W.k); });
      }
      air.visible = W.k > 0.02;
      airMat.uniforms.uTime.value = time; airMat.uniforms.uFade.value = W.k;
      sheet.visible = W.on;
      sheetMat.uniforms.uTime.value = time; sheetMat.uniforms.uFade.value = Math.min(1, W.t / 4);
      beamMat.uniforms.uFade.value = W.k;
      beams.forEach((b, k) => { b.visible = W.k > 0.02; b.rotation.y = (k / 3) * Math.PI * 2 + time * 0.35; });
    },
  };
}

// shells going up one after another from `at` (list of [x, y, z, height]), worked out on the GPU
export function fireworks(at, rand) {
  const per = 150, N = at.length * per, pos = new Float32Array(N * 3), dir = new Float32Array(N * 4), col = new Float32Array(N * 3), tm = new Float32Array(N * 2);
  const HUES = [0xffc24a, 0xff5a6a, 0x5ad8ff, 0xffe8b0, 0xb07aff, 0x6affb0], c = new THREE.Color(), v = new THREE.Vector3(), bursts = []; // where and when each opens, for the bang
  at.forEach(([x, y, z, h], b) => {
    c.set(HUES[b % HUES.length]);
    const R = 65 + rand() * 50, late = b * 0.5 + rand() * 0.4;
    bursts.push({ x, y: y + h, z, t: late + 1 });
    for (let i = 0; i < per; i++) {
      const n = b * per + i;
      v.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize().multiplyScalar(R * (i % 3 ? 1 : 0.6));
      pos.set([x, y, z], n * 3); dir.set([v.x, v.y, v.z, h], n * 4); col.set([c.r, c.g, c.b], n * 3); tm.set([late, i / per], n * 2);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aDir', new THREE.BufferAttribute(dir, 4));
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aTime', new THREE.BufferAttribute(tm, 2));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uPx: { value: 700 } },
    vertexShader: /* glsl */ `
      attribute vec4 aDir; attribute vec3 aCol; attribute vec2 aTime;
      uniform float uT, uPx; varying vec3 vC;
      void main() {
        float t = uT - aTime.x, rise = 1.0, k = 0.0;
        vec3 p = position;
        if (t > 0.0 && t < rise) { // the shell climbing, a short tail behind it
          float q = max(0.0, t - aTime.y * 0.16) / rise;
          p.y += aDir.w * (1.0 - (1.0 - q) * (1.0 - q));
          k = (1.0 - aTime.y) * 0.5;
        } else if (t >= rise) {
          float q = t - rise;
          p.y += aDir.w;
          p += aDir.xyz * (1.0 - exp(-q * 2.6)) - vec3(0.0, 5.0 * q * q, 0.0);
          k = (1.0 - smoothstep(0.9, 2.4, q)) * (0.65 + 0.35 * sin(q * 40.0 + aTime.y * 90.0));
          k += 2.0 * exp(-q * 9.0);
        }
        vC = aCol * k * 5.0;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = k > 0.0 ? projectionMatrix * mv : vec4(0.0, 0.0, 2.0, 1.0);
        gl_PointSize = clamp(uPx * 8.0 / max(1.0, -mv.z), 2.0, 34.0);
      }`,
    fragmentShader: 'varying vec3 vC; void main() { float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)); gl_FragColor = vec4(vC * a, a); }',
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false; pts.visible = false; pts.renderOrder = 3;
  return { pts, mat, bursts, length: at.length * 0.5 + 4 };
}

function whirlwind(n, map, rand) {
  const ph = Float32Array.from({ length: n * 3 }, rand); // each grain's own angle, height and distance out
  const g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ map, color: 0x9a6038, size: 6.5, transparent: true, opacity: 0.42, depthWrite: false });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  return {
    pts, mat,
    set(x, y, z, time, h = 46, w = 13) {
      for (let i = 0; i < n; i++) {
        const f = (ph[i * 3 + 1] + time * 0.13) % 1, a = ph[i * 3] * 6.283 + time * (3 + ph[i * 3 + 2] * 2.5), r = 1.2 + f * f * w + ph[i * 3 + 2] * (1.5 + f * 5) + (f < 0.07 ? ph[i * 3] * 7 : 0); // (a skirt of dust at its foot)
        pos[i * 3] = x + Math.cos(a) * r + Math.sin(time * 0.9 + f * 3) * f * 6;
        pos[i * 3 + 1] = y + f * h;
        pos[i * 3 + 2] = z + Math.sin(a) * r + Math.cos(time * 0.7 + f * 3) * f * 6;
      }
      g.attributes.position.needsUpdate = true;
    },
  };
}

// env: { scene, track, index, rand, density, coast, desert, seaY, streetY, free (x, z) a street car
// may be there, sandH, loop, frameS, tower, camelGeo, yacht: [hull, glass] geometries, show }
export function mirageLife({ scene, track, index, rand, density, coast, desert, seaY, streetY, free, sandH, loop, frameS, tower, camelGeo, yacht, show }) {
  const hw = track.halfWidth, P = {}, Q = {}, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v3 = new THREE.Vector3(), sc = new THREE.Vector3();
  const mover = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; scene.add(m); return m; };
  const place = (list, i, x, y, z, ry, s) => { m4.compose(v3.set(x, y, z), q.setFromAxisAngle(up, ry), sc.setScalar(s)); for (const m of list) m.setMatrixAt(i, m4); };

  // --- traffic: both ways along every free stretch of street, nearest the race first -----------
  const roads = streets(free, [-1060, 900, coast + 30, desert - 30]);
  for (const r of roads) { const m = r.a + r.len / 2, d = index.nearest(r.alongX ? m : r.c, r.alongX ? r.c : m, 5).dist; r.d = isFinite(d) ? d : 999; }
  roads.sort((a, b) => a.d - b.d);
  const cars = [], max = Math.round(60 + 90 * density);
  for (const r of roads) for (const dir of [-1, 1]) for (let u = rand() * 30; u < r.len - 20 && cars.length < max; u += 34 + rand() * 50) cars.push({ r, dir, u, v: 13 }); // (one speed: nobody drives through anyone)
  const PAINT = [0xf2f2f2, 0x1a1c22, 0xb8bcc4, 0x8a1a22, 0x24406a, 0xd8a840];
  const body = mover(merge([new THREE.BoxGeometry(1.9, 0.75, 4.4).translate(0, 0.72, 0), new THREE.BoxGeometry(1.65, 0.6, 2.3).translate(0, 1.35, -0.2)]), new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.5 }), Math.max(1, cars.length));
  const lamps = mover(merge([
    ...[-0.65, 0.65].map((x) => colored(new THREE.BoxGeometry(0.42, 0.22, 0.1).translate(x, 0.8, 2.22), 0xfff0d0)),
    ...[-0.65, 0.65].map((x) => colored(new THREE.BoxGeometry(0.48, 0.2, 0.1).translate(x, 0.85, -2.22), 0xff1810)),
  ]), new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(4, 4, 4) }), Math.max(1, cars.length));
  const beams = mover(new THREE.PlaneGeometry(4.6, 13).rotateX(-Math.PI / 2).translate(0, 0.12, 8), new THREE.MeshBasicMaterial({ map: radialTexture('rgba(255,236,200,0.5)', 'rgba(255,220,170,0)', 64), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), Math.max(1, cars.length));
  cars.forEach((c, i) => body.setColorAt(i, new THREE.Color(PAINT[Math.floor(rand() * PAINT.length)])));
  body.count = lamps.count = beams.count = cars.length;

  // --- the helicopter -----------------------------------------------------------------------
  const heli = helicopter(), H = { on: false, x: 0, y: 60, z: 0, ry: 0, tilt: 0 };
  heli.g.rotation.order = 'YXZ';
  scene.add(heli.g);
  const beam = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 24, 1, true).translate(0, -0.5, 0), beamMaterial());
  beam.frustumCulled = false;
  const spot = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: radialTexture('rgba(225,238,255,0.4)', 'rgba(200,220,255,0)', 128), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  spot.renderOrder = 2;
  scene.add(beam, spot);

  // --- boats: yachts out on slow rounds, two speedboats that race the pack along the corniche ---
  const hullMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, side: THREE.DoubleSide }), glassMat = bright(0xffd09a, 1.5, { side: THREE.DoubleSide });
  const wakeGeo = new THREE.BufferGeometry();
  wakeGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -1, 0, -1, 1, 0, -1], 3));
  wakeGeo.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1, 0, 0, 0, 0, 0, 0], 3));
  wakeGeo.setIndex([0, 1, 2]);
  const wakeMat = new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xffe8dc, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const boat = (geos, mats, wake) => {
    const g = new THREE.Group();
    geos.forEach((geo, i) => g.add(new THREE.Mesh(geo, mats[i])));
    const w = new THREE.Mesh(wakeGeo, wakeMat);
    w.scale.set(...wake); w.position.y = 0.16;
    g.add(w);
    scene.add(g);
    return g;
  };
  const cruisers = [0, 1, 2, 3].map((k) => ({ g: boat(yacht, [hullMat, glassMat], [9, 1, 60]), r: 315 - k * 55, cx: [-420, -250, 0, 170][k], ph: k * 1.7, dir: k % 2 ? 1 : -1, s: 1.3 + k * 0.15 }));
  const speedGeo = (hex) => merge([
    colored(new THREE.ConeGeometry(1.3, 5, 4).rotateY(Math.PI / 4).rotateX(Math.PI / 2).scale(1, 0.45, 1).translate(0, 0.7, 4), hex),
    colored(new THREE.BoxGeometry(1.84, 0.85, 5).translate(0, 0.65, -1), hex),
    colored(new THREE.BoxGeometry(1.5, 0.5, 1.4).translate(0, 1.3, 0.2), 0x182434),
    colored(new THREE.BoxGeometry(2, 0.12, 0.7).translate(0, 1.9, -3), 0xf2f2f2),
  ]);
  const racers = [[0xff3a2a, -14], [0x18b8c8, -28]].map(([hex, off]) => ({ g: boat([speedGeo(hex)], [hullMat], [5, 1, 42]), off, x: -9999, v: 0, on: false }));

  // --- the caravan, walking ------------------------------------------------------------------
  const camels = mover(camelGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), 9);
  camels.castShadow = true;

  // --- whirlwinds: two roaming, one that crosses the road; the sand it leaves ------------------
  const puff = radialTexture('rgba(255,255,255,0.8)', 'rgba(255,255,255,0)', 32), grains = Math.round(260 + 340 * density);
  const roam = [[360, 640, 120], [-420, 720, 150]].map(([x, z, r]) => ({ x, z, r, w: whirlwind(grains, puff, rand) }));
  const cross = { w: whirlwind(grains, puff, rand), s: 3260, t: -1, last: -99, side: 1, dropped: false };
  cross.w.pts.visible = false;
  for (const d of [...roam, cross]) scene.add(d.w.pts);
  const hazards = new RoadHazards(scene, track, { drift: 0xf0b870, glow: 0x6a4020 });
  const storm = sandstorm({ scene, track, hazards, tower, density, rand });

  // --- fireworks ------------------------------------------------------------------------------
  const shells = Array.from({ length: 16 }, (_, k) => [tower.x - 15 + (k % 2 ? 1 : -1) * (50 + rand() * 190), 30, tower.z + 60 - rand() * 200, 190 + rand() * 110]);
  const works = fireworks(shells, rand), W = { t: -1 };
  scene.add(works.pts);

  let last = 0;
  const near = {}, noise = (name, o) => { if (storm.mood.world?.sound) storm.mood.world.sound(name, o); };
  return {
    obstacles: hazards.list,
    storm,
    update(dt, time, focus) {
      storm.update(dt, time, focus);
      if (time < last) { cross.last = -99; cross.t = -1; cross.w.pts.visible = false; W.t = -1; H.on = false; for (const r of racers) r.on = false; } // a new race
      last = time;
      cars.forEach((c, i) => {
        const { r } = c, u = (c.u + c.v * time) % r.len, a = c.dir > 0 ? r.a + u : r.a + r.len - u;
        const s = smooth(0, 9, Math.min(u, r.len - u)), lane = 1.9;
        if (r.alongX) place([body, lamps, beams], i, a, streetY, r.c + c.dir * lane, c.dir * Math.PI / 2, s);
        else place([body, lamps, beams], i, r.c - c.dir * lane, streetY, a, c.dir > 0 ? 0 : Math.PI, s);
      });
      body.instanceMatrix.needsUpdate = lamps.instanceMatrix.needsUpdate = beams.instanceMatrix.needsUpdate = true;

      const F = focus || track.pointAt(0, 0, Q);
      track.project(F.x, F.z, near.idx ?? -1, near);
      const s = near.s;
      if (show) { const d = track.deltaS(s, show.s); show.boost.value += ((d > -70 && d < 330 ? 1 : 0) - show.boost.value) * Math.min(1, dt * 1.6); }

      // the helicopter: ahead of the race and off to one side, up and over the wheel
      const wheelD = loop ? Math.abs(track.deltaS(s + 60, loop.s0 + loop.span / 2)) : 999;
      track.pointAt(s + 95, Math.sin(time * 0.23) * 9, P);
      const ty = P.y + 40 + Math.sin(time * 0.5) * 4 + 105 * smooth(330, 150, wheelD);
      if (!H.on) { H.on = true; H.x = P.x; H.y = ty + 60; H.z = P.z; }
      const k = 1 - Math.exp(-dt * 1.7), ox = H.x, oz = H.z;
      H.x += (P.x - H.x) * k; H.y += (ty - H.y) * k; H.z += (P.z - H.z) * k;
      const vx = (H.x - ox) / Math.max(dt, 1e-3), vz = (H.z - oz) / Math.max(dt, 1e-3), v = Math.hypot(vx, vz);
      const want = v > 4 ? Math.atan2(vx, vz) : H.ry;
      H.ry += Math.atan2(Math.sin(want - H.ry), Math.cos(want - H.ry)) * Math.min(1, dt * 2.5);
      H.tilt += (Math.min(0.32, v * 0.005) - H.tilt) * Math.min(1, dt * 2);
      heli.g.position.set(H.x, H.y, H.z);
      heli.g.rotation.set(H.tilt, H.ry, Math.sin(time * 0.8) * 0.05);
      heli.blades.rotation.y = time * 34;
      heli.strobe.visible = Math.sin(time * 6) > 0.4;
      // its light sweeps the road just ahead of the cars
      track.pointAt(s + 48 + Math.sin(time * 0.7) * 14, Math.sin(time * 1.1) * 5, P);
      v3.set(P.x - H.x, P.y - H.y + 1.7, P.z - H.z);
      const len = v3.length();
      beam.position.set(H.x, H.y - 1.7, H.z);
      beam.quaternion.setFromUnitVectors(sc.set(0, -1, 0), v3.normalize());
      beam.scale.set(8, len, 8);
      spot.position.set(P.x, P.y + 0.07, P.z);
      spot.scale.setScalar(10);
      beam.visible = spot.visible = wheelD > 150;

      for (const c of cruisers) {
        const a = c.dir * time * (7 / c.r) + c.ph;
        c.g.position.set(c.cx + Math.cos(a) * c.r, seaY + Math.sin(time + c.ph) * 0.12, coast - 290 + Math.sin(a) * c.r * 0.7);
        c.g.rotation.y = Math.atan2(-Math.sin(a) * c.dir, Math.cos(a) * 0.7 * c.dir);
        c.g.scale.setScalar(c.s);
      }
      // the speedboats pull out as the race turns on to the corniche, trade places, then peel off to sea
      racers.forEach((r, i) => {
        if (!r.on && s > 820 && s < 1500 && F.x < 100) { r.on = true; r.x = Math.max(-420, F.x - 40 - i * 25); r.v = 45; if (!i) noise('horn', { follow: cruisers[0].g.position, vol: 0.8, pitch: 1.5 }); } // (a yacht hoots at them)
        r.g.visible = r.on; r.g.scale.setScalar(1.7);
        if (!r.on) return;
        const target = F.x + 38 + Math.sin(time * 0.6 + i * 2.4) * 26, out = Math.max(0, r.x - 330);
        const speed = out > 0 ? 62 : Math.max(20, Math.min(110, 58 + (target - r.x) * 1.2));
        r.v += (speed - r.v) * Math.min(1, dt * 2);
        r.x += r.v * dt;
        if (r.x > 1500) { r.on = false; return; }
        // (along the sea wall, then in close to the promenade where the bay opens)
        const z = coast + r.off + 40 * smooth(70, 170, r.x) * smooth(540, 400, r.x) - out * out * 0.0011, hop = Math.abs(Math.sin(time * 5 + i * 2));
        r.g.position.set(r.x, seaY + 0.1 + hop * 0.5, z);
        r.g.rotation.set(-0.06 - hop * 0.05, Math.atan2(1, -out * 0.0022), 0, 'YXZ');
      });

      for (let i = 0; i < 9; i++) {
        track.pointAt(3590 - ((time * 1.3 + 40) % 420) - i * 9, hw + 34 + Math.sin(i * 0.8) * 2.5, P);
        const step = time * 3.4 + i * 1.3;
        m4.compose(v3.set(P.x, sandH(P.x, P.z) - 0.1 + Math.abs(Math.sin(step)) * 0.12, P.z), q.setFromEuler(new THREE.Euler(Math.sin(step) * 0.035, P.heading + Math.PI, Math.cos(step) * 0.03)), sc.setScalar(1.2 + (i % 3) * 0.09));
        camels.setMatrixAt(i, m4);
      }
      camels.instanceMatrix.needsUpdate = true;

      hazards.update(dt);
      for (const d of roam) {
        const x = d.x + Math.cos(time * 0.07 + d.r) * d.r, z = d.z + Math.sin(time * 0.05 + d.r) * d.r * 0.5;
        d.w.set(x, sandH(x, z) - 1, z, time + d.r, 58, 17);
      }
      // the crossing whirlwind: starts as the race comes over the dunes, now and then
      const ahead = track.deltaS(s, cross.s);
      if (focus && cross.t < 0 && time - cross.last > 50 && ahead > 260 && ahead < 420) Object.assign(cross, { t: 0, last: time, side: rand() < 0.5 ? -1 : 1, dropped: false });
      if (cross.t >= 0) {
        cross.t += dt;
        const lat = cross.side * (44 - cross.t * 17);
        track.pointAt(cross.s + cross.t * 6, lat, P);
        const on = smooth(0, 0.8, cross.t) * smooth(7, 5, cross.t);
        cross.w.pts.visible = on > 0;
        cross.w.mat.opacity = 0.62 * on;
        cross.w.set(P.x, P.y - 0.5, P.z, time, 34, 8); cross.w.x = P.x; cross.w.y = P.y; cross.w.z = P.z;
        if (cross.t <= dt) noise('gust', { follow: cross.w, vol: 0.9, pitch: 1.4 });
        if (!cross.dropped && lat * cross.side < 3) {
          // drifts in two of the three lanes, staggered: there is always a way through
          cross.dropped = true;
          const open = Math.floor(rand() * 3);
          [-6.5, 0, 6.5].filter((_, j) => j !== open).forEach((lane, j) => hazards.spawn('snow', cross.s + 14 + j * 16, lane + (rand() - 0.5)));
        }
        if (cross.t > 7) { cross.t = -1; cross.w.pts.visible = false; }
      }

      // fireworks as the race comes up to the golden frame
      const toFrame = track.deltaS(s, frameS);
      if (focus && time > 20 && W.t < 0 && toFrame > 0 && toFrame < 130) W.t = 0;
      if (W.t >= 0) { const was = W.t; W.t += dt; for (const b of works.bursts) if (was < b.t && W.t >= b.t) noise('firework', b); if (W.t > works.length) W.t = -1; }
      works.pts.visible = W.t >= 0;
      works.mat.uniforms.uT.value = W.t;
      works.mat.uniforms.uPx.value = innerHeight * 0.9;
    },
  };
}
