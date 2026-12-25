// COASTER PARK's box of tricks: light bulbs by the thousand, painted things that hold their colour
// at night, a crowd that jumps when the race comes by, water, fire and fireworks. All of it moves on
// the GPU from a few shared uniforms:
//   uTime; uFocus (where the race is); uWild (0 - 1: the last ride, everything chasing in red and gold)
import * as THREE from 'three';
import { colored, merge } from '../scenery.js';

export const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const shared = () => ({ uTime: { value: 0 }, uFocus: { value: new THREE.Vector3() }, uWild: { value: 0 }, uPx: { value: 700 }, uFog: { value: 0.0008 } });
export const glowMat = (c, k = 2.4, extra = {}) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), ...extra });

// --- small geometry helpers: coloured parts, placed --------------------------------------------------
export const box = (w, h, d, x, y, z, c, top = null) => colored(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c, top);
export const cyl = (r0, r1, h, x, y, z, c, n = 10, open = false) => colored(new THREE.CylinderGeometry(r0, r1, h, n, 1, open).translate(x, y, z), c);
export const ball = (r, x, y, z, c, n = 12, sx = 1, sy = 1, sz = 1) => colored(new THREE.SphereGeometry(r, n, Math.max(5, Math.round(n * 0.7))).scale(sx, sy, sz).translate(x, y, z), c);
const UP = new THREE.Vector3(0, 1, 0);
// a round bar from a to b ([x, y, z])
export function bar(a, b, r, c, n = 6) {
  const p = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(p), l = d.length();
  return colored(new THREE.CylinderGeometry(r, r, l, n, 1, true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize())).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), c);
}
// a striped cone or drum roof: n wedges in turn in the colours given, from radius r0 at y0 to r1 at y1
export function stripes(n, r0, y0, r1, y1, colors, per = 1) {
  const parts = colors.map(() => ({ pos: [], idx: [] }));
  for (let k = 0; k < n * per; k++) {
    const { pos } = parts[Math.floor(k / per) % colors.length], a = (k / (n * per)) * Math.PI * 2, b = ((k + 1) / (n * per)) * Math.PI * 2;
    const p = (r, an, y) => [Math.cos(an) * r, y, Math.sin(an) * r];
    pos.push(...p(r0, a, y0), ...p(r1, a, y1), ...p(r0, b, y0), ...p(r0, b, y0), ...p(r1, a, y1), ...p(r1, b, y1));
  }
  return merge(parts.map(({ pos }, i) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return colored(g, colors[i]);
  }));
}

// paint that keeps some of its colour in the dark, as if lit by all the bulbs around it
export function paintMaterial(glow = 0.22, extra = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide, ...extra });
  m.customProgramCacheKey = () => `park-paint-${glow}`;
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ${glow.toFixed(3)};`); };
  return m;
}
// lamps, windows, signs: vertex colours at full brightness and more
export const lampMaterial = (k = 2) => new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(k, k, k), side: THREE.DoubleSide });

// --- bulbs ------------------------------------------------------------------------------------------
// Points of light, collected with add / line / ring and drawn in one go per mesh(). ph: a bulb's place
// in its row's chase (1 = a whole wave), rate: waves a second (0: it just burns)
export function bulbMaterial(U) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: U,
    vertexShader: /* glsl */ `
      attribute vec3 aCol, aSet; uniform float uTime, uWild, uPx, uFog; uniform vec3 uFocus; varying vec3 vC;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0), mv = viewMatrix * w;
        float ph = aSet.y, wave = 0.5 + 0.5 * sin(6.2832 * (uTime * aSet.z - ph));
        float k = aSet.z > 0.0 ? 0.35 + 1.5 * wave * wave : 1.0;
        float near = 1.0 - smoothstep(50.0, 130.0, distance(w.xyz, uFocus)); // the race is here: brighter, a second wave
        k += near * (0.35 + 0.9 * step(0.72, fract(uTime * 2.2 - ph * 2.0)));
        vec3 wild = mix(vec3(1.0, 0.10, 0.05), vec3(1.0, 0.66, 0.16), step(0.5, fract(ph * 1.5 - uTime * 1.4)));
        vec3 c = mix(aCol, wild, uWild * 0.85);
        k = mix(k, 0.5 + 1.9 * step(0.4, fract(ph * 3.0 - uTime * 2.6)), uWild * 0.8);
        float d = -mv.z;
        vC = c * k * 1.55 * exp(-pow(d * uFog, 2.0));
        gl_Position = projectionMatrix * mv;
        float px = uPx * aSet.x * 2.1 / max(1.0, d);
        gl_PointSize = clamp(px, 1.6, 40.0);
        vC *= clamp(px / 1.6, 0.25, 1.0);
      }`,
    fragmentShader: 'varying vec3 vC; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.1, d); gl_FragColor = vec4(vC * a * a * 1.6 + vC * smoothstep(0.45, 0.2, d), a); }',
  });
}
export class Bulbs {
  constructor(mat) { this.mat = mat; this.p = []; this.c = []; this.s = []; this.col = new THREE.Color(); }
  add(x, y, z, hue, { size = 0.34, ph = 0, rate = 0.8 } = {}) {
    this.col.set(hue);
    this.p.push(x, y, z); this.c.push(this.col.r, this.col.g, this.col.b); this.s.push(size, ph, rate);
    return this;
  }
  // n bulbs from a to b; hues in turn
  line(a, b, n, hues, o = {}) {
    for (let k = 0; k < n; k++) { const f = n > 1 ? k / (n - 1) : 0; this.add(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f - (o.sag || 0) * 4 * f * (1 - f), a[2] + (b[2] - a[2]) * f, hues[k % hues.length], { ...o, ph: (o.ph || 0) + k / (o.wave || 6) }); }
    return this;
  }
  // a ring of radius r round (x, y, z): flat, or standing up facing z
  ring(x, y, z, r, n, hues, o = {}) {
    for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2, c = Math.cos(a) * r, s = Math.sin(a) * r; this.add(x + c, y + (o.up ? s : 0), z + (o.up ? 0 : s), hues[k % hues.length], { ...o, ph: k / (o.wave || 6) }); }
    return this;
  }
  mesh(parent, thin = 1) {
    const g = new THREE.BufferGeometry(), keep = (arr) => (thin >= 0.99 ? arr : arr.filter((_, i) => ((Math.floor(i / 3) * 0.618034) % 1) < thin));
    g.setAttribute('position', new THREE.Float32BufferAttribute(keep(this.p), 3));
    g.setAttribute('aCol', new THREE.Float32BufferAttribute(keep(this.c), 3));
    g.setAttribute('aSet', new THREE.Float32BufferAttribute(keep(this.s), 3));
    const m = new THREE.Points(g, this.mat);
    m.renderOrder = 3;
    parent.add(m);
    return m;
  }
}

// --- the crowd ----------------------------------------------------------------------------------------
// people: [{ x, y, z, ry, wave (0 - 1: how lively) }]. They sway, and jump with their arms up when the race
// (or anything else at uFocus) comes past; on the last ride they never stop
export function crowd(people, U, rand) {
  const body = merge([
    new THREE.BoxGeometry(0.46, 0.8, 0.3).translate(0, 1.15, 0), new THREE.BoxGeometry(0.4, 0.78, 0.26).translate(0, 0.39, 0), new THREE.IcosahedronGeometry(0.21, 0).scale(1, 1.15, 1).translate(0, 1.78, 0),
    new THREE.BoxGeometry(0.12, 0.62, 0.12).translate(-0.3, 1.2, 0), new THREE.BoxGeometry(0.12, 0.62, 0.12).translate(0.3, 1.2, 0),
  ].map((g, i) => colored(g, [0xffffff, 0x30344a, 0xd8a078, 0xd8a078, 0xd8a078][i])));
  const arm = new Float32Array(body.attributes.position.count); // which vertices are arms, and on which side
  for (let i = 0; i < arm.length; i++) { const x = body.attributes.position.getX(i); arm[i] = Math.abs(x) > 0.235 ? Math.sign(x) : 0; }
  body.setAttribute('aArm', new THREE.BufferAttribute(arm, 1));
  body.setAttribute('aPh', new THREE.InstancedBufferAttribute(Float32Array.from(people, () => rand()), 1));
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTime: U.uTime, uFocus: U.uFocus, uWild: U.uWild });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aArm, aPh; uniform float uTime, uWild; uniform vec3 uFocus;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nif (color.b < 0.95) vColor.rgb = color.rgb; // (only the shirts differ)')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 at = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float joy = max(uWild * 0.8, 1.0 - smoothstep(35.0, 95.0, distance(at.xz, uFocus.xz))) * step(0.12, aPh);
        if (aArm != 0.0) { float up = joy * (0.75 + 0.25 * sin(uTime * 9.0 + aPh * 40.0)); transformed.y = mix(transformed.y, 2.96 - transformed.y + 0.05, up); transformed.x += aArm * 0.12 * up; }
        transformed.y += joy * 0.42 * abs(sin(uTime * (5.5 + aPh * 2.5) + aPh * 30.0));
        transformed.x += sin(uTime * 1.3 + aPh * 20.0) * 0.05 * transformed.y;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.16;');
  };
  const mesh = new THREE.InstancedMesh(body, mat, Math.max(1, people.length)), m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
  const SHIRTS = [0xff4b5c, 0xffc23a, 0x35c2ff, 0x7be07a, 0xf6f0e4, 0xb47bff, 0xff8a3a, 0x2a50c8];
  people.forEach((p, i) => { mesh.setMatrixAt(i, m.compose(v.set(p.x, p.y, p.z), q.setFromAxisAngle(UP, p.ry || 0), s.setScalar(0.92 + rand() * 0.24))); mesh.setColorAt(i, c.set(SHIRTS[Math.floor(rand() * SHIRTS.length)])); });
  mesh.count = people.length;
  mesh.computeBoundingSphere();
  return mesh;
}

// --- beams of light, drops of water, tongues of fire ---------------------------------------------------
export function beamMaterial(hue = 0xcfe0ff, k = 0.2) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uCol: { value: new THREE.Color(hue).multiplyScalar(k) } },
    vertexShader: 'varying float vL, vE; void main() { vL = position.y; vec4 p = vec4(position, 1.0); vec3 n = normal;\n#ifdef USE_INSTANCING\np = instanceMatrix * p; n = mat3(instanceMatrix) * n;\n#endif\nvec4 mv = modelViewMatrix * p; vE = abs(dot(normalize(normalMatrix * n), normalize(mv.xyz))); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform vec3 uCol; varying float vL, vE; void main() { gl_FragColor = vec4(uCol * vE * vE * pow(max(0.0, 1.0 - vL), 1.5), 1.0); }',
  });
}

// jets: { x, y, z, dx, dy, dz (speed at the nozzle, m/s), spread, life (s), id (0 - 3: which valve in uOn opens it) }.
// Every drop flies its arc over and over; closing the valve lets those in the air come down first
export function spray(jets, per, U, { hue = 0xd6ecff, size = 0.5, gravity = 12, glow = 0.55, cycle = 1 } = {}, rand) {
  const N = jets.length * per, pos = new Float32Array(N * 3), dir = new Float32Array(N * 4), set = new Float32Array(N * 3);
  jets.forEach((j, k) => { for (let i = 0; i < per; i++) {
    const n = k * per + i, sp = j.spread ?? 1.5, f = 0.75 + rand() * 0.35;
    pos.set([j.x, j.y, j.z], n * 3);
    dir.set([j.dx * f + (rand() - 0.5) * sp * 2, j.dy * f + (rand() - 0.5) * sp, j.dz * f + (rand() - 0.5) * sp * 2, j.life ?? 1.6], n * 4);
    set.set([rand(), j.id || 0, 0.6 + rand() * 0.9], n * 3);
  } });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aDir', new THREE.BufferAttribute(dir, 4)); g.setAttribute('aSet', new THREE.BufferAttribute(set, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: U.uTime, uPx: U.uPx, uOn: { value: new THREE.Vector4(1, 0, 0, 0) }, uCol: { value: new THREE.Color(hue).multiplyScalar(glow) } },
    vertexShader: `attribute vec4 aDir; attribute vec3 aSet; uniform float uTime, uPx; uniform vec4 uOn; varying float vA;
      void main() {
        float on = aSet.y < 0.5 ? uOn.x : aSet.y < 1.5 ? uOn.y : aSet.y < 2.5 ? uOn.z : uOn.w;
        float t = fract(uTime * ${cycle.toFixed(2)} / aDir.w + aSet.x) * aDir.w;
        vec3 p = position + aDir.xyz * t * (0.4 + 0.6 * on) - vec3(0.0, ${(gravity / 2).toFixed(2)} * t * t, 0.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vA = on * smoothstep(0.0, 0.06, t) * (1.0 - smoothstep(0.55, 1.0, t / aDir.w));
        gl_Position = vA > 0.01 ? projectionMatrix * mv : vec4(0.0, 0.0, 2.0, 1.0);
        gl_PointSize = clamp(uPx * ${size.toFixed(2)} * aSet.z * (1.0 + t * 1.6) / max(1.0, -mv.z), 1.0, 46.0);
      }`,
    fragmentShader: 'uniform vec3 uCol; varying float vA; void main() { float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)) * vA; gl_FragColor = vec4(uCol * a, a); }',
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false; pts.renderOrder = 4;
  pts.userData.on = mat.uniforms.uOn.value;
  return pts;
}

// fire licking off a list of points [x, y, z]: uBoost makes it flare up
export function flames(points, per, U, rand, size = 1.5) {
  const N = points.length * per, pos = new Float32Array(N * 3), set = new Float32Array(N * 4);
  points.forEach((p, k) => { for (let i = 0; i < per; i++) { const n = k * per + i; pos.set(p, n * 3); set.set([rand(), rand() - 0.5, rand() - 0.5, 0.6 + rand() * 0.8], n * 4); } });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSet', new THREE.BufferAttribute(set, 4));
  g.computeBoundingSphere(); g.boundingSphere.radius += 5;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uPx: U.uPx, uBoost: { value: 0 } },
    vertexShader: `attribute vec4 aSet; uniform float uTime, uPx, uBoost; varying float vT;
      void main() {
        float t = fract(uTime * (1.1 + aSet.w * 0.5) + aSet.x), h = (1.6 + 2.6 * uBoost) * aSet.w;
        vec3 p = position + vec3(aSet.y * (1.0 - t) * 1.1 + sin(uTime * 7.0 + aSet.x * 30.0) * 0.18 * t, t * h - 0.2, aSet.z * (1.0 - t) * 1.1);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); vT = t;
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(uPx * ${size.toFixed(2)} * (1.0 - t * 0.75) * (1.0 + uBoost * 0.5) / max(1.0, -mv.z), 1.5, 90.0);
      }`,
    fragmentShader: `varying float vT; void main() { float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)) * (1.0 - vT);
        vec3 c = mix(vec3(1.0, 0.62, 0.18), vec3(1.0, 0.13, 0.02), smoothstep(0.0, 0.6, vT)); gl_FragColor = vec4(c * a * 0.62, a); }`,
  });
  const pts = new THREE.Points(g, mat);
  pts.renderOrder = 4;
  return pts;
}

// --- fireworks ----------------------------------------------------------------------------------------
// shells: [x, y, z, height, kind (0 ball, 1 ring, 2 willow, 3 palm), delay]; they go off once uT (seconds) passes
// their delay and again every `every` seconds: a whole show for the price of one draw
export function fireworks(shells, per, every, U, rand) {
  const N = shells.length * per, pos = new Float32Array(N * 3), dir = new Float32Array(N * 4), col = new Float32Array(N * 3), tm = new Float32Array(N * 3), v = new THREE.Vector3(), c = new THREE.Color(), c2 = new THREE.Color();
  const HUES = [0xffc23a, 0xff3a5c, 0x35c2ff, 0xfff0c8, 0xb47bff, 0x5dffa0, 0xff7ad0];
  shells.forEach(([x, y, z, h, kind, late], b) => {
    c.set(HUES[Math.floor(rand() * HUES.length)]); c2.set(HUES[Math.floor(rand() * HUES.length)]);
    const R = 60 + rand() * 45, tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(rand() * 1.2 - 0.6, rand() * 6, rand() * 1.2 - 0.6));
    for (let i = 0; i < per; i++) {
      const n = b * per + i, a = (i / per) * Math.PI * 2;
      if (kind === 1) v.set(Math.cos(a), 0, Math.sin(a)).applyQuaternion(tilt).multiplyScalar(i % 4 ? R : R * 0.45);
      else if (kind === 3) { const k = i % 9; v.set(Math.cos(k * 0.698), 0.55 + (k % 2) * 0.35, Math.sin(k * 0.698)).normalize().multiplyScalar(R * (0.35 + 0.75 * rand())); }
      else v.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize().multiplyScalar(R * (i % 3 ? 1 : 0.6));
      const o = i % 3 ? c : c2;
      pos.set([x, y, z], n * 3); dir.set([v.x, v.y, v.z, h], n * 4); col.set([o.r, o.g, o.b], n * 3); tm.set([late, i / per, kind === 2 || kind === 3 ? 1 : 0], n * 3);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aDir', new THREE.BufferAttribute(dir, 4));
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 3)); g.setAttribute('aTime', new THREE.BufferAttribute(tm, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: -1 }, uPx: U.uPx },
    vertexShader: /* glsl */ `
      attribute vec4 aDir; attribute vec3 aCol, aTime; uniform float uT, uPx; varying vec3 vC;
      void main() {
        float s = uT - aTime.x, t = s < 0.0 ? -1.0 : mod(s, ${every.toFixed(2)}), k = 0.0;
        vec3 p = position;
        if (t > 0.0 && t < 1.0) { float q = max(0.0, t - aTime.y * 0.16); p.y += aDir.w * (1.0 - (1.0 - q) * (1.0 - q)); k = (1.0 - aTime.y) * 0.5; } // climbing
        else if (t >= 1.0) {
          float q = t - 1.0, slow = aTime.z; // (willows and palms hang on longer and droop)
          p.y += aDir.w;
          p += aDir.xyz * (1.0 - exp(-q * 2.6)) - vec3(0.0, mix(5.0, 9.0, slow) * q * q, 0.0);
          k = (1.0 - smoothstep(0.9, mix(2.4, 3.2, slow), q)) * (0.65 + 0.35 * sin(q * 40.0 + aTime.y * 90.0)) + 2.0 * exp(-q * 9.0);
        }
        vC = aCol * k * 4.2;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = k > 0.01 ? projectionMatrix * mv : vec4(0.0, 0.0, 2.0, 1.0);
        gl_PointSize = clamp(uPx * 8.0 / max(1.0, -mv.z), 2.0, 30.0);
      }`,
    fragmentShader: 'varying vec3 vC; void main() { float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)); gl_FragColor = vec4(vC * a, a); }',
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false; pts.visible = false; pts.renderOrder = 3;
  return pts;
}
