// The water of DAM BREAK, and what it does to things. The valley has one surface whose height is
// worked out the same way here (level(): floating things, flooded road) and on the graphics card:
// three heights along the valley (dam.data.js, LEVEL), with a front running down it when the
// sluices open (lap 2) and a flood wave when the dam bursts (final lap). Also: falling water (the
// sluices, the leaks, the breach), spray, and pieces of concrete and bridge that break away.
import * as THREE from 'three';
import { LEVEL, riverZ } from './dam.data.js';

export const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// where both fronts are t2 / t3 seconds after they set off (m along the valley)
export const FROM = -640;
// (the wave comes down the valley fast, piles up over the wide meadow where the road runs beside it,
// then goes on: whoever is quick overtakes it there)
const SURGE = 36, WAVE = 41, SLOW = [20, 200], T1 = (SLOW[0] - FROM) / WAVE, T2 = T1 + (SLOW[1] - SLOW[0]) / 12.5;
export const surgeX = (t2) => (t2 < 0 ? -1e4 : FROM + SURGE * t2);
export const waveX = (t3) => (t3 < 0 ? -1e4 : t3 < T1 ? FROM + WAVE * t3 : t3 < T2 ? SLOW[0] + 12.5 * (t3 - T1) : SLOW[1] + 30 * (t3 - T2));
export const WAVE_SPEED = WAVE;
const WIDE = 90, STEEP = 26, CREST = 8.5; // the surge's length, the wave's face, its height mid-river
const bump = (u) => (u < 0 ? 0 : (u / 22) * Math.exp(1 - u / 22));

// flood: { t2, t3, wet } seconds since each front set off (-1: not yet), how much of lap 2's rise has come (0-1)
export function level(flood, x, z) {
  const f2 = surgeX(flood.t2), f3 = waveX(flood.t3);
  const g3 = smooth(0, STEEP, f3 - x), g2 = Math.max(g3, flood.wet * smooth(-WIDE, WIDE, f2 - x));
  const a = LEVEL[0](x), b = a + (LEVEL[1](x) - a) * g2;
  let y = b + (LEVEL[2](x) - b) * g3;
  if (f3 > x && f3 - x < 200) y += bump(f3 - x) * crestAt(x, z);
  return y;
}
// how high the wave stands: tall down the middle of the valley, a ripple by the time it is at the road
const crestAt = (x, z) => (CREST - (CREST - 0.25) * smooth(42, 98, Math.abs(z - riverZ(x)))) * (1 - 0.6 * smooth(250, 900, x));

const NOISE = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }`;

// bed(x, z): the height of the ground (or the road) there; sampled into a texture for the shader
export function valleyWater({ bed, sunDir }) {
  const xs = [], zs = [];
  for (let x = -652; x < 330; x += 8) xs.push(x);
  for (let x = 330; x <= 1700; x += 45) xs.push(x);
  for (let z = -500; z < -180; z += 40) zs.push(z);
  for (let z = -180; z < 300; z += 10) zs.push(z);
  for (let z = 300; z <= 500; z += 40) zs.push(z);
  const n = xs.length, m = zs.length, pos = new Float32Array(n * m * 3), lv = new Float32Array(n * m * 4), idx = [];
  xs.forEach((x, i) => zs.forEach((z, j) => {
    const k = i * m + j;
    pos.set([x, 0, z], k * 3);
    lv.set([LEVEL[0](x), LEVEL[1](x), LEVEL[2](x), riverZ(x)], k * 4);
    if (i < n - 1 && j < m - 1) idx.push(k, k + 1, k + m, k + 1, k + m + 1, k + m);
  }));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aLevel', new THREE.BufferAttribute(lv, 4));
  g.setIndex(idx);
  const box = [-660, -190, 1000, 500], cell = 3.2, w = Math.round(box[2] / cell) + 1, h = Math.round(box[3] / cell) + 1, data = new Uint16Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) data[j * w + i] = THREE.DataUtils.toHalfFloat(bed(box[0] + (i / (w - 1)) * box[2], box[1] + (j / (h - 1)) * box[3]));
  const map = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.HalfFloatType);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const mat = new THREE.ShaderMaterial({
    fog: true, transparent: true, depthWrite: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTime: { value: 0 }, uF2: { value: -1e4 }, uF3: { value: -1e4 }, uWet: { value: 0 }, uChurn: { value: 0 },
      uSunDir: { value: sunDir.clone().normalize() }, uSunColor: { value: new THREE.Color(0xfff0d0) },
      uSkyTop: { value: new THREE.Color(0x2a6ac0) }, uSkyHorizon: { value: new THREE.Color(0xcfe2f0) },
      uBox: { value: new THREE.Vector4(box[0], box[1], 1 / box[2], 1 / box[3]) },
    }]),
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      attribute vec4 aLevel;
      uniform float uF2, uF3, uWet, uTime;
      varying vec3 vWorld; varying vec4 vFlow; // x: lap 2's water is here, y: the flood's, z: metres behind the wave, w: metres from the river's middle
      void main() {
        vec3 p = position;
        float u = uF3 - p.x, dz = abs(p.z - aLevel.w);
        float g3 = smoothstep(0.0, ${STEEP.toFixed(1)}, u), g2 = max(g3, uWet * smoothstep(${(-WIDE).toFixed(1)}, ${WIDE.toFixed(1)}, uF2 - p.x));
        float crest = (${CREST.toFixed(2)} - ${(CREST - 0.25).toFixed(2)} * smoothstep(42.0, 98.0, dz)) * (1.0 - 0.6 * smoothstep(250.0, 900.0, p.x));
        p.y = mix(mix(aLevel.x, aLevel.y, g2), aLevel.z, g3) + (u > 0.0 ? u / 22.0 * exp(1.0 - u / 22.0) * crest : 0.0);
        // a rough river: standing waves down the middle, none by the road
        float mid = 1.0 - smoothstep(30.0, 75.0, dz);
        p.y += mid * (0.12 * g2 + 0.42 * g3) * (sin(p.x * 0.31 - uTime * 2.2) * sin(p.z * 0.23 + uTime * 0.9) + 0.5 * sin(p.x * 0.13 + p.z * 0.3 - uTime * 3.1));
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorld = wp.xyz; vFlow = vec4(g2, g3, u, dz);
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      uniform float uTime;
      uniform vec3 uSunDir, uSunColor, uSkyTop, uSkyHorizon;
      uniform vec4 uBox;
      uniform sampler2D uBed;
      varying vec3 vWorld; varying vec4 vFlow;
      ${NOISE}
      void main() {
        vec2 suv = (vWorld.xz - uBox.xy) * uBox.zw;
        float inside = step(0.0, suv.x) * step(suv.x, 1.0) * step(0.0, suv.y) * step(suv.y, 1.0);
        float depth = mix(3.0, vWorld.y - texture2D(uBed, suv).r, inside);
        if (depth < -0.6) discard;
        float g2 = vFlow.x, g3 = vFlow.y, mid = 1.0 - smoothstep(26.0, 95.0, vFlow.w);
        // the current: fast down the middle, slack at the edges and in the streets
        float speed = mix(2.5, mix(9.0, 19.0, g3), g2) * (0.25 + 0.75 * mid);
        vec2 q = vWorld.xz - vec2(speed * uTime, 0.0);
        vec2 r1 = vec2(vnoise(q * 0.35), vnoise(q * 0.35 + 19.3)) - 0.5, r2 = vec2(vnoise(q * 1.1 + 7.0), vnoise(q * 1.1 + 31.0)) - 0.5;
        float rough = mix(0.16, 0.6, max(g2 * 0.45, g3) * (0.4 + 0.6 * mid));
        vec3 n = normalize(vec3((r1.x + 0.6 * r2.x) * rough, 1.0, (r1.y + 0.6 * r2.y) * rough));
        vec3 v = normalize(cameraPosition - vWorld), r = reflect(-v, n);
        float fres = 0.04 + 0.96 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
        vec3 sky = mix(uSkyHorizon, uSkyTop, pow(clamp(r.y, 0.0, 1.0), 0.5));
        float light = dot(uSkyHorizon, vec3(0.33));
        // clear green over the gravel, then grey-green, then brown with the valley's soil
        vec3 clear = mix(vec3(0.16, 0.34, 0.27), vec3(0.02, 0.13, 0.13), smoothstep(0.1, 2.5, depth));
        vec3 full = mix(vec3(0.17, 0.26, 0.21), vec3(0.06, 0.15, 0.14), smoothstep(0.1, 3.0, depth));
        vec3 mud = mix(vec3(0.27, 0.215, 0.145), vec3(0.15, 0.12, 0.08), vnoise(q * 0.045));
        vec3 col = mix(mix(clear, full, g2), mud, g3) * (0.35 + 0.8 * light);
        col = mix(col, sky, fres * mix(1.0, 0.9, g3));
        col += uSunColor * pow(max(dot(r, uSunDir), 0.0), 220.0) * 5.0 * (1.0 - g3);
        // foam: streaks drawn out by the current, a boiling face on the wave, lace along the water's edge
        float streak = vnoise(vec2(q.x * 0.11, vWorld.z * 0.24 + vnoise(q * 0.05) * 3.0)) * 0.62 + vnoise(vec2(q.x * 0.4, vWorld.z * 0.75)) * 0.38;
        float churn = g2 * 0.45 * (0.35 + 0.65 * mid) + g3 * (0.2 + 0.4 * mid);
        float foam = smoothstep(0.93 - 0.36 * churn, 1.02 - 0.18 * churn, streak) * (0.35 + 0.65 * g2);
        float u = vFlow.z, face = u > 0.0 ? exp(-u / 34.0) * smoothstep(0.0, 6.0, u) : 0.0;
        foam = max(foam, face * smoothstep(0.2, 0.55, vnoise(vWorld.xz * 0.5 + vec2(-uTime * 6.0, uTime)) + face * 0.45));
        float lace = vnoise(vWorld.xz * vec2(1.1, 2.6) - vec2(uTime * 3.0, 0.0)) * 0.6 + vnoise(vWorld.xz * 5.0 - vec2(uTime * 4.0, uTime)) * 0.4;
        float shallow = inside * smoothstep(1.2, 0.3, depth);
        foam = mix(foam, foam * 0.35, shallow);
        foam = max(foam, inside * smoothstep(0.32, 0.0, depth) * smoothstep(0.48, 0.72, lace) * mix(0.4, 0.75, g2));
        col = mix(col, mix(vec3(0.93, 0.97, 0.98), vec3(0.88, 0.84, 0.77), g3 * 0.75) * (0.3 + 0.75 * light), clamp(foam, 0.0, 1.0) * 0.92);
        // (shallow water lets the road and the gravel through)
        gl_FragColor = vec4(col, mix(1.0, mix(0.4, 1.0, smoothstep(0.05, mix(2.4, 1.9, g3), depth)), inside * (1.0 - foam * 0.6)) * mix(1.0, smoothstep(0.0, 0.12, depth), inside));
        #include <fog_fragment>
      }`,
  });
  mat.uniforms.uBed = { value: map };
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return { mesh, u: mat.uniforms };
}

// falling water on a ribbon: uv.x across, uv.y along it (both in metres), aEnd = its length. uFront: how
// far down it has got, uThick: how solid it is, uMud: brown with soil
export function fallsMaterial({ thick = 1, mud = 0, speed = 22 } = {}) {
  return new THREE.ShaderMaterial({
    fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uFront: { value: 0 }, uThick: { value: thick }, uMud: { value: mud }, uSpeed: { value: speed }, uLight: { value: 1 } }]),
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      attribute vec2 aEdge; // 0-1 across, 0-1 along
      varying vec2 vUv, vEdge;
      void main() {
        vUv = uv; vEdge = aEdge;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      uniform float uTime, uFront, uThick, uMud, uSpeed, uLight;
      varying vec2 vUv, vEdge;
      ${NOISE}
      void main() {
        float y = vUv.y - uTime * uSpeed;
        float a = vnoise(vec2(vUv.x * 0.42, y * 0.045)) * 0.5 + vnoise(vec2(vUv.x * 1.1 + 3.0, y * 0.11)) * 0.3 + vnoise(vec2(vUv.x * 2.7, y * 0.24)) * 0.2;
        float edge = smoothstep(0.0, 0.16, vEdge.x) * smoothstep(1.0, 0.84, vEdge.x);
        float ragged = vnoise(vec2(vUv.x * 0.5, uTime * 3.0)) * 9.0;
        float here = smoothstep(uFront + ragged - 8.0, uFront + ragged - 16.0, vUv.y);
        float body = smoothstep(0.2, 0.62, a + uThick * 0.42 - 0.2 + 0.12 * vEdge.y);
        vec3 deep = mix(vec3(0.42, 0.58, 0.6), vec3(0.3, 0.22, 0.14), uMud), white = mix(vec3(0.97, 0.99, 1.0), vec3(0.88, 0.82, 0.72), uMud);
        vec3 col = mix(deep, white, smoothstep(0.38, 0.66, a + 0.16 * vEdge.y)) * uLight;
        gl_FragColor = vec4(col, clamp(body * edge * here, 0.0, 1.0) * mix(0.8, 0.97, uThick));
        #include <fog_fragment>
      }`,
  });
}

// a ribbon through a list of cross-sections: rows of points [[x, y, z], ...], all the same length
export function ribbon(rows) {
  const pos = [], uv = [], edge = [], idx = [], m = rows[0].length;
  const run = new Array(m).fill(0), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  rows.forEach((row, i) => {
    let across = 0;
    row.forEach((p, j) => {
      if (j) across += dist(p, row[j - 1]);
      if (i) run[j] += dist(p, rows[i - 1][j]);
      pos.push(...p); uv.push(across, run[j]); edge.push(j / (m - 1), i / (rows.length - 1));
      if (i && j) { const a = (i - 1) * m + j - 1; idx.push(a, a + 1, a + m, a + 1, a + m + 1, a + m); }
    });
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.userData.length = Math.max(...run);
  return g;
}

// a jet out of the wall: from p (x, y, z) at v (m/s), falling until y = floor; r0-r1 its half width
export function jet([x, y, z], [vx, vy, vz], floor, r0, r1, steps = 14) {
  const T = (vy + Math.sqrt(vy * vy + 2 * 9.8 * Math.max(0.1, y - floor))) / 9.8, l = Math.hypot(vx, vz) || 1, rx = -vz / l, rz = vx / l;
  const at = (t, w, h) => { const r = r0 + (r1 - r0) * Math.sqrt(t / T); return [x + vx * t + rx * r * w, y + vy * t - 4.9 * t * t + r * h, z + vz * t + rz * r * w]; };
  const tube = [[-1, 0], [-0.7, 0.62], [0, 0.85], [0.7, 0.62], [1, 0]];
  return ribbon(Array.from({ length: steps + 1 }, (_, i) => tube.map(([w, h]) => at((T * i) / steps, w, h))));
}

// clouds of spray, all of it worked out on the graphics card: jets = [{ x, y, z, r (spread), up, out: [x, z], n, size }]
export function spray(jets, rand, color = 0xffffff) {
  const N = jets.reduce((a, j) => a + j.n, 0), pos = new Float32Array(N * 3), vel = new Float32Array(N * 4), kind = new Float32Array(N * 2);
  let k = 0;
  for (const j of jets) for (let i = 0; i < j.n; i++, k++) {
    const a = rand() * 6.283, r = Math.sqrt(rand()) * j.r;
    pos.set([j.x + Math.cos(a) * r * (j.long ?? 1), j.y, j.z + Math.sin(a) * r], k * 3);
    vel.set([(j.out ? j.out[0] : 0) * (0.5 + rand()) + (rand() - 0.5) * j.up * 0.5, j.up * (0.35 + rand() * 0.75), (j.out ? j.out[1] : 0) * (0.5 + rand()) + (rand() - 0.5) * j.up * 0.5, rand()], k * 4);
    kind.set([j.size * (0.6 + rand() * 0.8), 0.5 + rand() * 0.6], k * 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aVel', new THREE.BufferAttribute(vel, 4));
  g.setAttribute('aKind', new THREE.BufferAttribute(kind, 2));
  const mat = new THREE.ShaderMaterial({
    fog: true, transparent: true, depthWrite: false,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uAmt: { value: 0 }, uPx: { value: 700 }, uColor: { value: new THREE.Color(color) }, uAt: { value: new THREE.Vector3() } }]),
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      attribute vec4 aVel; attribute vec2 aKind;
      uniform float uTime, uAmt, uPx; uniform vec3 uAt;
      varying float vA;
      void main() {
        float life = 0.9 + aKind.y * 1.6, t = fract(uTime / life + aVel.w), s = t * life;
        vec3 p = position + uAt + vec3(aVel.x * s, aVel.y * s - 5.5 * s * s, aVel.z * s);
        vec4 mvPosition = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = clamp(uPx * aKind.x * (0.5 + 1.6 * t) / max(1.0, -mvPosition.z), 1.0, 170.0);
        vA = uAmt * smoothstep(0.0, 0.12, t) * (1.0 - t) * smoothstep(8.0, 60.0, -mvPosition.z);
        if (uAmt < 0.01) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      uniform vec3 uColor; varying float vA;
      void main() {
        float a = smoothstep(0.5, 0.08, length(gl_PointCoord - 0.5)) * vA * 0.5;
        gl_FragColor = vec4(uColor, a);
        #include <fog_fragment>
      }`,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 4;
  return { pts, u: mat.uniforms };
}

// Pieces that fit together until uT > 0, then fly: pieces = [{ c: 8 corners, v: [x, y, z], w: [x, y, z]
// (spin), late }], corners 0-3 one end, 4-7 the other, each [x, y, z, u, v]. mat: a standard material
export function breakable(pieces, mat, key) {
  const pos = [], uv = [], cen = [], vel = [], spin = [], idx = [];
  const FACES = [[0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]];
  for (const p of pieces) {
    const c = [0, 1, 2].map((k) => p.c.reduce((a, q) => a + q[k], 0) / 8);
    // (the faces turned outward, whichever way round the corners were given)
    const e = (i, j) => [0, 1, 2].map((k) => p.c[j][k] - p.c[i][k]), A = e(0, 1), B = e(0, 3), C = e(0, 4);
    const flip = (A[1] * B[2] - A[2] * B[1]) * C[0] + (A[2] * B[0] - A[0] * B[2]) * C[1] + (A[0] * B[1] - A[1] * B[0]) * C[2] > 0;
    for (const f of FACES) {
      const b = pos.length / 3;
      for (const i of flip ? [...f].reverse() : f) { pos.push(...p.c[i].slice(0, 3)); uv.push(p.c[i][3] ?? 0, p.c[i][4] ?? 0); cen.push(...c); vel.push(...p.v, p.late || 0); spin.push(...p.w); }
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aCen', new THREE.Float32BufferAttribute(cen, 3));
  g.setAttribute('aVel', new THREE.Float32BufferAttribute(vel, 4));
  g.setAttribute('aSpin', new THREE.Float32BufferAttribute(spin, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const uT = { value: 0 }, before = mat.onBeforeCompile, was = mat.customProgramCacheKey ? mat.customProgramCacheKey() : '';
  mat.onBeforeCompile = (sh, r) => {
    before.call(mat, sh, r);
    sh.uniforms.uT = uT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 aCen, aSpin; attribute vec4 aVel; uniform float uT;
      vec3 brk(vec3 p, float t) { float a = length(aSpin) * t; if (a < 1e-4) return p; vec3 k = normalize(aSpin); return p * cos(a) + cross(k, p) * sin(a) + k * dot(k, p) * (1.0 - cos(a)); }`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nfloat bT = max(0.0, uT - aVel.w); objectNormal = brk(objectNormal, bT);')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed = aCen + brk(transformed - aCen, bT) * (1.0 - smoothstep(4.5, 6.0, bT)) + aVel.xyz * bT - vec3(0.0, 6.5 * bT * bT, 0.0);`);
  };
  mat.customProgramCacheKey = () => `${was}-break-${key}`;
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  return { mesh, uT };
}

// The front of the flood: a wall of brown water, breaking as it goes, across the middle of the valley.
// uX: where it is, uY: the water's height there, uZ: the river's middle there, uUp: 0-1 its height
const FRONT = { wide: 104, high: 12.5 };
export const frontAt = (dz) => FRONT.high * (1 - smooth(34, FRONT.wide - 8, Math.abs(dz)));
// The first wave comes with the burst, more follow as the wall crumbles: wherever somebody is in the
// race, one is just running down the middle of the valley. Three at most are under way at a time
const EVERY = 15.5, MANY = 6;
export const newWaves = () => [0, 1, 2].map(() => ({ t: -1, x: -1e4, y: 0, z: 0, up: 0 }));
export function runWaves(list, t3) {
  list.forEach((w, i) => {
    let k = Math.floor(t3 / EVERY); k -= (((k - i) % 3) + 3) % 3; k = Math.min(k, i + 3 * Math.floor((MANY - 1 - i) / 3));
    w.t = t3 < 0 || k < 0 ? -1 : t3 - k * EVERY;
    if (w.t < 0) { w.x = -1e4; w.up = 0; return; }
    const x = w.x = waveX(w.t);
    // (over the meadow it stands tallest and swings towards the road on the south bank)
    w.z = riverZ(x) + 28 * smooth(-60, 60, x) * smooth(330, 210, x); w.y = LEVEL[k ? 2 : 1](x) - 0.6;
    w.up = smooth(0.3, 2.2, w.t) * (1 + 0.65 * smooth(-80, 50, x) * smooth(420, 220, x)) * smooth(660, 420, x) * (k ? 0.9 : 1);
  });
}
export function surf() {
  // its cross-section, from its foot over the curling crest down the long back: [ahead, height 0-1]
  const P = [[9, -0.12], [5.5, 0.02], [2.8, 0.2], [1.8, 0.45], [3.2, 0.7], [5.8, 0.86], [4.6, 1], [0, 1.03], [-7, 0.92], [-16, 0.68], [-30, 0.4], [-48, 0.14], [-60, -0.1]];
  const N = 44, pos = [], along = [], idx = [];
  for (let i = 0; i <= N; i++) P.forEach(([a, h], j) => {
    const z = (i / N * 2 - 1) * FRONT.wide;
    pos.push(a, h, z); along.push(j / (P.length - 1), frontAt(z));
    if (i && j) { const m = P.length, k = (i - 1) * m + j - 1; idx.push(k, k + 1, k + m, k + 1, k + m + 1, k + m); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aAlong', new THREE.Float32BufferAttribute(along, 2));
  g.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    fog: true, transparent: true, side: THREE.DoubleSide,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uX: { value: 0 }, uY: { value: 0 }, uZ: { value: 0 }, uUp: { value: 0 }, uLight: { value: 1 } }]),
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      attribute vec2 aAlong;
      uniform float uTime, uX, uY, uZ, uUp;
      varying vec3 vP; varying vec2 vA;
      ${NOISE}
      void main() {
        // (no straight wall: parts of it run ahead, the crest heaves and drops)
        float n = vnoise(vec2(position.z * 0.055, uTime * 0.5)), m = vnoise(vec2(position.z * 0.16 + 9.0, uTime * 1.3));
        float h = aAlong.y * uUp * (0.72 + 0.5 * n + 0.18 * m), lump = (vnoise(vec2(position.z * 0.3 + aAlong.x * 7.0, uTime * 2.4 + aAlong.x * 9.0)) - 0.5) * min(1.0, h * 0.3);
        vP = vec3(uX + (position.x * (0.35 + 0.65 * aAlong.y / ${FRONT.high.toFixed(1)}) + lump * 3.0) + (n - 0.5) * 16.0 - position.z * position.z * 0.0016, uY + position.y * h + lump * 1.6, uZ + position.z);
        vA = vec2(aAlong.x, smoothstep(0.0, 1.6, h));
        vec4 mvPosition = viewMatrix * vec4(vP, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      uniform float uTime, uX, uLight;
      varying vec3 vP; varying vec2 vA;
      ${NOISE}
      void main() {
        vec2 q = vec2(vP.z * 0.42, vA.x * 26.0 + uTime * 2.6);
        float a = vnoise(q) * 0.55 + vnoise(q * 2.7 + 4.0) * 0.3 + vnoise(q * 6.1) * 0.15;
        // the hollow face is dark brown water, the lip and the foot boil white, foam streams down the back
        float lip = smoothstep(0.26, 0.44, vA.x) * smoothstep(0.8, 0.5, vA.x), toe = smoothstep(0.2, 0.0, vA.x), back = smoothstep(0.5, 0.62, vA.x);
        float run = vnoise(vec2(vP.z * 1.1 + vnoise(q * 0.5) * 2.6, vA.x * 9.0 + uTime * 1.8));
        float white = max(smoothstep(0.62, 0.38, 1.0 - a - 0.34 * max(lip, toe) + 0.06), back * smoothstep(0.4, 0.85, run * 0.7 + a * 0.4) * 0.85);
        // (choppy: small waves on the big one catch the light)
        float chop = vnoise(q * 1.7 + 11.0) - vnoise(q * 1.7 + vec2(11.0, 11.5)), up = abs(normalize(cross(dFdx(vP), dFdy(vP))).y);
        vec3 col = mix(mix(vec3(0.15, 0.14, 0.11), vec3(0.37, 0.35, 0.29), a) * (0.8 + 0.4 * up) + max(0.0, chop) * vec3(0.3, 0.32, 0.31), vec3(0.95, 0.94, 0.91) * (0.82 + 0.18 * a), white) * uLight;
        gl_FragColor = vec4(col, vA.y * smoothstep(1.0, 0.8, vA.x));
        #include <fog_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 2;
  return { mesh, u: mat.uniforms };
}
