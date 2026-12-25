// The sea of SUNKEN CITY: sunlight rippling over everything (seaLit), the surface far overhead, shafts
// of light, the glass of the domes and tubes with its ribs, kelp and bubbles. All of it moves on the
// GPU off one clock (SEA.time), so it costs nothing per frame.
import * as THREE from 'three';
import { addWorldDetail } from '../detail.js';
import { rng, merge, instanced } from '../scenery.js';

export const SEA = { fog: 0x1a82a6, density: 0.0021, time: { value: 0 }, light: new THREE.Color(0.95, 1.2, 1.05) };
export const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const glow = (c, k = 2.5, extra = {}) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), ...extra });
// how much of a far thing is left in the water (for the additive shaders below)
const FOG = `float clearness(vec3 p) { float d = length(p - cameraPosition) * ${SEA.density.toFixed(5)}; return exp(-d * d); }`;

function canvasTexture(c, srgb = false) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// the net of light on the bottom of a pool: bright along the borders of a tileable cell pattern
let net = null;
function causticTexture() {
  if (net) return net;
  const S = 256, G = 7, rand = rng(41), pts = [];
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) pts.push([(x + 0.1 + rand() * 0.8) * S / G, (y + 0.1 + rand() * 0.8) * S / G]);
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d'), img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let a = 1e9, b = 1e9;
    const wx = x + Math.sin((y / S) * Math.PI * 4) * 5, wy = y + Math.sin((x / S) * Math.PI * 4) * 5, cx = Math.floor(wx / S * G), cy = Math.floor(wy / S * G);
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const gx = cx + i, gy = cy + j, p = pts[((gy % G + G) % G) * G + (gx % G + G) % G];
      const dx = p[0] + Math.floor(gx / G) * S - wx, dy = p[1] + Math.floor(gy / G) * S - wy, d = Math.sqrt(dx * dx + dy * dy);
      if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    const v = Math.pow(Math.max(0, 1 - (b - a) / 15), 2.2) * 255, k = (y * S + x) * 4;
    img.data[k] = img.data[k + 1] = img.data[k + 2] = v; img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return (net = canvasTexture(c));
}

// Sunlight through the waves, playing over a material that has world detail (detail.js); algae: how
// green its upper sides are overgrown
export function seaLit(mat, { k = 1, algae = 0 } = {}) {
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => `${key}-sea-${k}-${algae}`;
  mat.onBeforeCompile = (sh, r) => {
    before(sh, r); // (uGrain and the rest of the detail)
    sh.uniforms.uNet = { value: causticTexture() };
    sh.uniforms.uSea = SEA.time;
    sh.uniforms.uNetCol = { value: SEA.light.clone().multiplyScalar(k) };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uNet; uniform float uSea; uniform vec3 uNetCol;')
      .replace('#include <roughnessmap_fragment>', `${algae ? `float dAlg = smoothstep(0.25, 0.8, normalize(vDetailNrm).y * 0.6 + dgrain(0.043) * 0.75 - 0.1) * ${algae.toFixed(2)};
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.07, 0.24, 0.17) * (0.6 + dgrain(0.31)), dAlg);` : ''}
        #include <roughnessmap_fragment>`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        {
          vec2 q = vDetailPos.xz + vDetailPos.y * vec2(0.42, 0.3);
          float a = texture2D(uNet, q * 0.034 + uSea * vec2(0.021, 0.013)).r, b = texture2D(uNet, q * 0.047 - uSea * vec2(0.016, 0.022)).r;
          reflectedLight.directDiffuse += BRDF_Lambert(diffuseColor.rgb) * uNetCol * (min(a, b) * 6.5 + a * b * 3.0) * smoothstep(-0.25, 0.7, normalize(vDetailNrm).y) * smoothstep(-85.0, 0.0, vDetailPos.y); // (little of it gets down into the abyss)
        }`);
  };
  mat.needsUpdate = true;
  return mat;
}
// stone and the like: vertex colours, grain, light and algae
export const stone = (o = {}, algae = 0.5) => seaLit(addWorldDetail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide, ...o }), { fine: [0.45, 0.45], macro: [0.03, 0.35], rough: 0.1, triplanar: true }), { algae });

// Bend a lit material's shape as it is drawn. glsl works on \`transformed\` (local), with t the time and
// ph a number of its own for each instance.
export function sway(mat, glsl, name) {
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => `${key}-sway-${name}`;
  mat.onBeforeCompile = (sh, r) => {
    before(sh, r);
    sh.uniforms.uSeaT = SEA.time;
    for (const [n, u] of Object.entries(mat.userData.uniforms || {})) sh.uniforms[n] = u;
    const decl = Object.keys(mat.userData.uniforms || {}).map((n) => `uniform float ${n};`).join(' ');
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nuniform float uSeaT; ${decl}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          float t = uSeaT, ph = 0.0;
          #ifdef USE_INSTANCING
            ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.61;
          #endif
          ${glsl}
        }`);
  };
  return mat;
}

// the surface far above, lit through its waves round the place the sun stands
export function surface(y, sunDir) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uNet: { value: causticTexture() }, uSea: SEA.time, uSun: { value: new THREE.Vector2(sunDir.x / sunDir.y, sunDir.z / sunDir.y).multiplyScalar(y) } },
    vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      uniform sampler2D uNet; uniform float uSea; uniform vec2 uSun; varying vec3 vW;
      void main() {
        vec2 p = vW.xz;
        float a = texture2D(uNet, p * 0.0042 + uSea * vec2(0.012, 0.007)).r, b = texture2D(uNet, p * 0.0063 - uSea * vec2(0.008, 0.012)).r, c = texture2D(uNet, p * 0.016 + uSea * 0.02).r;
        float r = length(p - cameraPosition.xz - uSun), rim = length(p - cameraPosition.xz);
        float k = (a * b * 1.6 + min(a, b) * 1.3 + c * 0.14) * (exp(-r * r / 150000.0) * 1.7 + 0.28) + exp(-r * r / 26000.0) * 0.9;
        gl_FragColor = vec4(vec3(0.55, 1.0, 0.95) * k * smoothstep(1500.0, 350.0, rim) * 0.56, 1.0);
      }`,
  });
  const m = new THREE.Mesh(new THREE.CircleGeometry(1600, 48).rotateX(Math.PI / 2), mat);
  m.position.y = y;
  m.frustumCulled = false;
  return m;
}

// shafts of light leaning down from the surface: list of { x, y (their foot), z, w, h }
export function shafts(list, sunDir) {
  const geo = merge([0, 1, 2].map((k) => new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0).rotateY((k * Math.PI) / 3)));
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uSea: SEA.time, uLean: { value: new THREE.Vector2(sunDir.x / sunDir.y, sunDir.z / sunDir.y) } },
    vertexShader: /* glsl */ `
      uniform float uSea; uniform vec2 uLean; varying vec2 vUv; varying float vK, vPh; varying vec3 vW;
      void main() {
        vUv = uv;
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
        float h = position.y * length(instanceMatrix[1].xyz);
        w.xz += uLean * h;
        vPh = instanceMatrix[3].x * 0.13 + instanceMatrix[3].z * 0.07;
        vec3 n = normalize(mat3(modelMatrix * instanceMatrix) * normal), v = normalize(cameraPosition - w.xyz);
        vK = abs(dot(n, v)); vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uSea; varying vec2 vUv; varying float vK, vPh; varying vec3 vW;
      ${FOG}
      void main() {
        float x = abs(vUv.x - 0.5) * 2.0;
        float strands = 0.62 + 0.38 * sin(vUv.x * 23.0 + vPh * 9.0 + uSea * 0.5) * sin(vUv.x * 9.0 - uSea * 0.33 + vPh);
        float k = pow(max(0.0, 1.0 - x), 1.5) * strands * smoothstep(0.0, 0.16, vUv.y) * (0.35 + 0.65 * vUv.y) * vK * vK * (0.65 + 0.35 * sin(uSea * 0.4 + vPh * 5.0));
        float near = smoothstep(8.0, 45.0, length(vW - cameraPosition));
        gl_FragColor = vec4(vec3(0.5, 1.0, 0.92) * k * 0.2 * near * (0.3 + 0.7 * clearness(vW)), 1.0);
      }`,
  });
  const m = instanced(geo, mat, list.map((s) => ({ x: s.x, y: s.y, z: s.z, ry: s.x, sx: s.w, sy: s.h, sz: s.w })), { cast: false });
  m.frustumCulled = false; m.userData.chunkable = false; m.renderOrder = 3;
  return m;
}

// cracks in glass: stars of jagged lines
let stars = null;
function crackTexture() {
  if (stars) return stars;
  const S = 512, c = document.createElement('canvas'), rand = rng(77);
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  g.strokeStyle = '#fff'; g.lineCap = 'round';
  for (const [cx, cy, n, R] of [[150, 170, 13, 190], [390, 360, 11, 160], [380, 90, 8, 90], [90, 420, 8, 100]]) for (let k = 0; k < n; k++) {
    let a = (k / n) * 6.283 + rand() * 0.4, x = cx, y = cy;
    const pts = [[x, y]], len = R * (0.5 + rand() * 0.6);
    for (let d = 0; d < len; d += 16) { a += (rand() - 0.5) * 0.7; x += Math.cos(a) * 16; y += Math.sin(a) * 16; pts.push([x, y]); }
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { g.lineWidth = 2.6; g.beginPath(); pts.forEach(([px, py], i) => { g.lineWidth = 2.6; if (i) g.lineTo(px + ox, py + oy); else g.moveTo(px + ox, py + oy); }); g.stroke(); }
  }
  g.lineWidth = 1.3;
  for (const [cx, cy] of [[150, 170], [390, 360]]) for (const r of [22, 44, 70]) { g.beginPath(); for (let k = 0; k <= 12; k++) g.lineTo(cx + Math.cos(k / 12 * 6.283) * r * (0.8 + rand() * 0.4), cy + Math.sin(k / 12 * 6.283) * r * (0.8 + rand() * 0.4)); g.stroke(); }
  return (stars = canvasTexture(c));
}

// Glass seen from both sides: clear face on, bright at a glancing angle, a net of thin seams, light
// from the surface playing in it. uv in metres (u across, v along). uCrack: how cracked (0-1); uBreak:
// [middle v, half length] of the stretch that has burst (0: whole)
export function glassMaterial({ tint = 0x9af0ea, seam = [6, 6], k = 1, cracks = false } = {}) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uNet: { value: causticTexture() }, uCracks: { value: cracks ? crackTexture() : null }, uSea: SEA.time, uTint: { value: new THREE.Color(tint).multiplyScalar(k) }, uCrack: { value: 0 }, uBreak: { value: new THREE.Vector2(0, 0) }, uAlarm: { value: new THREE.Vector3() } },
    vertexShader: /* glsl */ `
      varying vec2 vM; varying vec3 vN, vW;
      void main() { vM = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uNet, uCracks; uniform float uSea, uCrack; uniform vec3 uTint, uAlarm; uniform vec2 uBreak;
      varying vec2 vM; varying vec3 vN, vW;
      ${FOG}
      void main() {
        float teeth = abs(fract(vM.x * 0.21) - 0.5) * 7.0 + abs(fract(vM.x * 0.077 + 0.3) - 0.5) * 9.0;
        if (uBreak.y > 0.0 && abs(vM.y - uBreak.x) < uBreak.y + teeth - 4.0) discard;
        float fr = pow(max(0.0, 1.0 - abs(dot(normalize(vN), normalize(cameraPosition - vW)))), 2.2);
        vec2 e = abs(fract(vM / vec2(${seam[0].toFixed(2)}, ${seam[1].toFixed(2)})) - 0.5) * vec2(${seam[0].toFixed(2)}, ${seam[1].toFixed(2)});
        vec2 fw = fwidth(vM) * 1.2 + 0.05;
        float line = max(1.0 - smoothstep(0.0, fw.x, ${(seam[0] / 2).toFixed(2)} - e.x), 1.0 - smoothstep(0.0, fw.y, ${(seam[1] / 2).toFixed(2)} - e.y)) * min(1.0, 0.12 / max(fw.x, fw.y) + 0.15);
        float ripple = min(texture2D(uNet, vM * 0.045 + uSea * 0.02).r, texture2D(uNet, vM * 0.06 - uSea * 0.017).r);
        vec3 col = uTint * (0.02 + 0.34 * fr + 0.3 * line + 0.35 * ripple * (0.25 + fr));
        ${cracks ? 'if (uCrack > 0.0) col += vec3(0.85, 1.0, 1.0) * texture2D(uCracks, vM * 0.05).r * uCrack * 0.9;' : ''}
        col += uAlarm * (0.05 + 0.4 * fr);
        gl_FragColor = vec4(col * clearness(vW), 1.0);
      }`,
  });
}

// --- tubes ----------------------------------------------------------------------------------------
export const TUBE = { r: 13.6, up: 4.6 }; // its radius and how high over the road its middle is
export const A0 = -0.42, A1 = Math.PI + 0.42; // the glass, from foot over the top to foot
// a strip of cross-sections along the road: section = list of [across, up]; uvs in metres (v = s)
export function sweep(track, a, b, section, step = 4) {
  const pos = [], uv = [], idx = [], P = {}, n = section.length, rows = Math.max(1, Math.round((b - a) / step));
  for (let r = 0; r <= rows; r++) {
    const s = a + ((b - a) * r) / rows;
    track.pointAt(track.wrapS ? track.wrapS(s) : s, 0, P);
    let u = 0;
    section.forEach(([l, h], k) => {
      if (k) u += Math.hypot(l - section[k - 1][0], h - section[k - 1][1]);
      pos.push(P.x + P.rx * l, P.y + h, P.z + P.rz * l); uv.push(u, s);
      if (r < rows && k < n - 1) { const i = r * n + k; idx.push(i, i + n, i + 1, i + 1, i + n, i + n + 1); }
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
export const tubeSection = (r = TUBE.r, n = 22) => Array.from({ length: n + 1 }, (_, k) => { const a = A1 + ((A0 - A1) * k) / n; return [Math.cos(a) * r, TUBE.up + Math.sin(a) * r]; });
export const TROUGH = [[-12.4, -0.3], [-13.4, -1.2], [-9.5, -4.6], [9.5, -4.6], [13.4, -1.2], [12.4, -0.3]];

// how a flat thing laid on the road at s has to tip to lie along its slope
export function lie(track, s) {
  const a = track.pointAt(track.wrapS(s - 4), 0), y = a.y, x = a.x, z = a.z, b = track.pointAt(track.wrapS(s + 4), 0);
  return { rx: -(b.y - y) * (b.z - z) / 64, rz: (b.y - y) * (b.x - x) / 64 };
}

// --- domes ----------------------------------------------------------------------------------------
// A dome over the road: glass, ribs, a stone ring at its foot. roads: every path that may cross it.
// Where a road does, there is a gap in the glass with an arch round it; holes: broken out of it too
// ({ x, y, z, r }). Returns { glass, arches: [{ x, y, z, ry, r }] } and adds the meshes to parent.
export function dome(parent, { x, y, z, R, tall = 0.6, roads, holes = [], ribs = 18, rings = 4, mats, tint, seam = [9, 9], cracks = false }) {
  const out = [], P = {};
  for (const { path, hw } of roads) {
    let was = null;
    for (let s = 0; s <= path.length; s += 1) {
      path.pointAt(s, 0, P);
      const inside = Math.hypot(P.x - x, P.z - z) < R;
      if (was !== null && inside !== was) out.push({ x: P.x, y: P.y, z: P.z, ry: P.heading, r: hw + 6 });
      was = inside;
    }
  }
  const cuts = [...out.map((o) => ({ x: o.x, y: o.y + 1, z: o.z, r: o.r + 1 })), ...holes];
  const shut = (px, py, pz, m = 0) => cuts.every((c) => Math.hypot(px - c.x, py - c.y, pz - c.z) > c.r + m);
  const at = (a, e, r = R) => [x + Math.cos(a) * Math.cos(e) * r, y + Math.sin(e) * r * tall, z + Math.sin(a) * Math.cos(e) * r];
  // the shell: small panes, left out where something has broken through
  const seg = Math.round(R * 0.6), row = Math.round(R * 0.16), pos = [], uv = [], nor = [], idx = [], v3 = new THREE.Vector3();
  for (let j = 0; j <= row; j++) for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2, e = (j / row) * Math.PI / 2, p = at(a, e);
    pos.push(...p); uv.push((i / seg) * Math.round((R * 6.283) / seam[0]) * seam[0], (e * R));
    v3.set(p[0] - x, (p[1] - y) / (tall * tall), p[2] - z).normalize(); nor.push(v3.x, v3.y, v3.z);
    if (i < seg && j < row) {
      const q = at(((i + 0.5) / seg) * Math.PI * 2, ((j + 0.5) / row) * Math.PI / 2);
      if (shut(...q)) { const k = j * (seg + 1) + i; idx.push(k, k + 1, k + seg + 1, k + 1, k + seg + 2, k + seg + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const glass = new THREE.Mesh(g, glassMaterial({ tint, seam, k: 0.8, cracks }));
  glass.renderOrder = 4;
  parent.add(glass);
  // ribs: up to the crown and round it, in short straight lengths
  const steel = [], lit = [], A = new THREE.Vector3(), B = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), e3 = new THREE.Euler();
  const beam = (list, p0, p1, w) => {
    if (!shut(...p0, 0.5) || !shut(...p1, 0.5)) return;
    A.set(...p0); B.set(...p1);
    const len = A.distanceTo(B);
    q.setFromUnitVectors(up, B.clone().sub(A).normalize()); e3.setFromQuaternion(q);
    list.push({ x: (A.x + B.x) / 2, y: (A.y + B.y) / 2, z: (A.z + B.z) / 2, rx: e3.x, ry: e3.y, rz: e3.z, sx: w, sy: len + 0.3, sz: w });
  };
  for (let i = 0; i < ribs; i++) for (let j = 0; j < 12; j++) {
    const a = ((i + 0.5) / ribs) * Math.PI * 2;
    beam(steel, at(a, (j / 12) * 1.5), at(a, ((j + 1) / 12) * 1.5), 1.1);
    if (i % 3 === 0) beam(lit, at(a, (j / 12) * 1.5, R - 0.9), at(a, ((j + 1) / 12) * 1.5, R - 0.9), 0.3);
  }
  for (let j = 1; j <= rings; j++) for (let i = 0; i < ribs * 2; i++) {
    const e = (j / (rings + 0.6)) * Math.PI / 2;
    beam(steel, at(((i) / ribs) * Math.PI, e), at(((i + 1) / ribs) * Math.PI, e), 0.7);
  }
  const box = new THREE.BoxGeometry(1, 1, 1);
  parent.add(instanced(box, mats.steel, steel, { cast: true }));
  parent.add(instanced(box, mats.lit, lit, { cast: false }));
  // the ring it stands on
  const foot = [], n = Math.round(R * 0.5);
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI * 2, p = at(a, 0);
    if (shut(...p, 3)) foot.push({ x: p[0], y: y - 6, z: p[2], ry: -a, sx: 3.4, sy: 8.6, sz: (R * 6.4) / n });
  }
  parent.add(instanced(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mats.stone, foot, { receive: true }));
  // an arch round each way in
  for (const o of out) {
    const arch = new THREE.Group();
    arch.position.set(o.x, o.y, o.z); arch.rotation.y = o.ry;
    arch.add(new THREE.Mesh(archGeo(o.r, 1.5, 3), mats.steel), new THREE.Mesh(archGeo(o.r - 1, 0.26, 0.5), mats.lit));
    arch.children[0].castShadow = true;
    parent.add(arch);
  }
  return { glass, arches: out, inside: (px, pz, m = 0) => Math.hypot(px - x, pz - z) < R - m, x, y, z, R };
}
// a round arch over the road, foot to foot, standing across local x
export function archGeo(r, w, d, foot = -3) {
  const parts = [], n = 18, up = 2;
  for (let k = 0; k < n; k++) {
    const a = (k + 0.5) / n * Math.PI, len = (Math.PI * r) / n + w * 0.35;
    parts.push(new THREE.BoxGeometry(w, len, d).rotateZ(a).translate(Math.cos(a) * r, up + Math.sin(a) * r, 0));
  }
  for (const sd of [-1, 1]) parts.push(new THREE.BoxGeometry(w * 1.5, up - foot, d * 1.3).translate(sd * r, (up + foot) / 2, 0));
  return merge(parts);
}

// --- kelp and bubbles --------------------------------------------------------------------------------
// a plant of a few long ribbons with blades, 1 m high (scaled), wavering more toward its top
export function kelp(list, tall = true) {
  const rand = rng(9), pos = [], col = [], idx = [], c = new THREE.Color();
  for (let k = 0; k < (tall ? 3 : 5); k++) {
    const ox = (rand() - 0.5) * 0.1, oz = (rand() - 0.5) * 0.1, a = rand() * 3.14, h = 0.7 + rand() * 0.3, n = 8;
    for (let j = 0; j <= n; j++) {
      const f = j / n, w = (tall ? 0.022 : 0.05) * (1 - f * 0.7) * (j % 2 ? 1.7 : 0.7), tw = a + f * 2.4;
      for (const sd of [-1, 1]) {
        pos.push(ox * (1 + f * 2) + Math.cos(tw) * w * sd, f * h, oz * (1 + f * 2) + Math.sin(tw) * w * sd);
        c.set(0x1c6a3a).lerp(new THREE.Color(tall ? 0xc8d24a : 0x4ad87a), f * f); col.push(c.r, c.g, c.b);
      }
      if (j < n) { const b = pos.length / 3 - 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const mat = sway(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide, emissive: 0x0c3a20, emissiveIntensity: 0.7 }), `
    float f = transformed.y; f *= f;
    transformed.x += (sin(t * 0.9 + ph + position.y * 3.0) * 0.11 + 0.06) * f; transformed.z += cos(t * 0.7 + ph * 1.3 + position.y * 2.4) * 0.09 * f;`, 'kelp');
  return instanced(g, mat, list, { cast: false });
}

// Points flying their own arcs over and over, worked out on the GPU. jets: { x, y, z, vx, vy, vz (m/s),
// g (gravity: below 0 rises), life (s), size, from (the lap it starts), spread, near }: bubbles, leaks, torrents
export function jets(list, per, { color = 0xe8ffff, k = 1, add = true } = {}) {
  const N = list.length * per, rand = rng(5), pos = new Float32Array(N * 3), vel = new Float32Array(N * 4), rnd = new Float32Array(N * 4), opt = new Float32Array(N * 3);
  list.forEach((j, q) => { for (let i = 0; i < per; i++) {
    const n = q * per + i, sp = j.spread ?? 0.15, v = Math.hypot(j.vx, j.vy, j.vz) || 1;
    pos.set([j.x + (rand() - 0.5) * (j.wide || 0), j.y, j.z + (rand() - 0.5) * (j.wide || 0)], n * 3);
    vel.set([j.vx + (rand() - 0.5) * sp * v, j.vy + (rand() - 0.5) * sp * v, j.vz + (rand() - 0.5) * sp * v, j.g ?? 0], n * 4);
    rnd.set([(i + rand()) / per, rand(), j.life ?? 1.5, j.size ?? 1], n * 4);
    opt.set([j.from ?? 1, j.grow ?? 1, j.wobble ?? 0], n * 3);
  } });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aVel', new THREE.BufferAttribute(vel, 4));
  g.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 4));
  g.setAttribute('aOpt', new THREE.BufferAttribute(opt, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uSea: SEA.time, uPx: { value: 700 }, uLap: { value: 1 }, uCol: { value: new THREE.Color(color).multiplyScalar(k) } },
    vertexShader: /* glsl */ `
      attribute vec4 aVel, aRnd; attribute vec3 aOpt; uniform float uSea, uPx, uLap; varying float vA;
      ${FOG}
      void main() {
        float f = fract(uSea / aRnd.z + aRnd.x), t = f * aRnd.z;
        vec3 p = position + aVel.xyz * t; p.y -= 0.5 * aVel.w * t * t;
        p.x += sin(uSea * 2.0 + aRnd.y * 40.0 + p.y * 0.4) * aOpt.z; p.z += cos(uSea * 1.7 + aRnd.y * 60.0 + p.y * 0.3) * aOpt.z;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = uLap >= aOpt.x ? projectionMatrix * mv : vec4(0.0, 0.0, 2.0, 1.0);
        gl_PointSize = clamp(uPx * aRnd.w * (0.5 + 0.7 * aRnd.y) * mix(1.0, aOpt.y, f) / max(1.0, -mv.z), 1.0, 90.0);
        vA = smoothstep(0.0, 0.05, f) * smoothstep(1.0, 0.75, f) * clearness(p) * smoothstep(3.0, 16.0, -mv.z);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uCol; varying float vA;
      void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.55, d) * (0.35 + 0.65 * smoothstep(0.3, 0.85, d)); gl_FragColor = ${add ? 'vec4(uCol * a * vA, 1.0)' : 'vec4(uCol, a * vA * 0.42)'}; }`,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false; pts.renderOrder = 5;
  return pts;
}

// water over the road from a to b, foam streaming along it, fading in with uOn; or a sheet of it over
// another section, running the way of `flow` (across, along; m/s or so)
export function floodRibbon(track, a, b, hw, y = 0.07, section = [[-hw, y], [hw, y]], flow = [0.05, 0.32]) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    uniforms: { uNet: { value: causticTexture() }, uSea: SEA.time, uOn: { value: 0 }, uFlow: { value: new THREE.Vector2(...flow) }, uEnds: { value: new THREE.Vector2(a, b) } },
    vertexShader: 'varying vec2 vM; varying vec3 vW; void main() { vM = uv; vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform sampler2D uNet; uniform float uSea, uOn; uniform vec2 uEnds, uFlow; varying vec2 vM; varying vec3 vW;
      ${FOG}
      void main() {
        vec2 q = vM + vec2(sin(vM.y * 0.31 + uSea) * 0.5, 0.0); // (long streaks, torn up by a second, slower layer)
        float a = texture2D(uNet, q * vec2(0.1, 0.012) - uSea * uFlow).r, b = texture2D(uNet, q * vec2(0.17, 0.021) - uSea * uFlow * 1.5 + 0.3).r, c = texture2D(uNet, q * 0.045 - uSea * uFlow * 0.6).r;
        float foam = smoothstep(0.25, 1.1, a * 0.75 + b * 0.75) * (0.55 + 0.45 * c) + smoothstep(0.55, 1.0, c) * 0.18;
        float edge = smoothstep(uEnds.x, uEnds.x + 18.0, vM.y) * smoothstep(uEnds.y, uEnds.y - 18.0, vM.y);
        vec3 v = normalize(cameraPosition - vW);
        vec3 col = mix(vec3(0.05, 0.36, 0.44), vec3(0.45, 0.95, 0.98), pow(max(0.0, 1.0 - abs(v.y)), 3.0) * 0.55) + vec3(0.75, 0.95, 0.95) * foam * 0.5;
        gl_FragColor = vec4(col, (0.4 + 0.45 * foam) * edge * uOn);
      }`,
  });
  const m = new THREE.Mesh(sweep(track, a, b, section, 3), mat);
  m.renderOrder = 2;
  return m;
}

// Small things stop being drawn a long way off, where the water has all but swallowed them. Works by
// itself for every camera; called once the scatters have been split into chunks (scenery.js)
export function hideFar(scene, ranges) {
  const list = [];
  scene.traverse((o) => { if (o.isInstancedMesh && ranges[o.name] && o.boundingSphere) list.push(o); });
  for (const m of list) {
    const c = m.boundingSphere.center, far = new THREE.LOD(), parent = m.parent;
    far.position.copy(c);
    m.position.sub(c);
    far.addLevel(m, 0); far.addLevel(new THREE.Object3D(), ranges[m.name] + m.boundingSphere.radius);
    parent.add(far); far.updateMatrixWorld(true);
  }
}
