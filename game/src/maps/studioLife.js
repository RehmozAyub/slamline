// What moves on THE BACKLOT: cranes, a camera truck, a camera on a cable and a helicopter filming the race;
// the T-rex that snaps at the road, the man in the rubber suit flattening his city, the storm in its tank,
// the lander on the moon, the steam train, the crowds, golf carts and tumbleweeds. And the last lap, the
// big scene: the sun goes down, the lamps come on, charges go off along the road, a wall falls and opens
// the way through stage 12, and the T-rex gets off its platform.
import * as THREE from 'three';
import { colored, merge, instanced } from '../scenery.js';
import { radialTexture, markText } from '../textures.js';
import { Train } from '../train.js';
import * as SET from './studioSets.js';
import { every } from '../mapSounds.js';

const { smooth, glowMat, box, cyl, ball, bar, STEEL, TIMBER } = SET;
const V3 = THREE.Vector3;

// --- fire, sparks, dust, confetti and spray: one cloud of points, each flying on its own on the GPU -------------
const FIRE = 0, SPARK = 1, PUFF = 2, CONFETTI = 3;
class Effects {
  constructor(scene, n) {
    this.n = n; this.i = 0; this.dirty = false;
    const g = this.g = new THREE.BufferGeometry();
    for (const [k, s] of [['position', 3], ['aVel', 3], ['aCol', 3], ['aDat', 4]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * s), s).setUsage(THREE.DynamicDrawUsage));
    g.attributes.aDat.array.fill(-99);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uT: { value: 0 }, uPx: { value: 900 }, uLight: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute vec3 aVel, aCol; attribute vec4 aDat; // start, life, size, kind
        uniform float uT, uPx; varying vec3 vC; varying float vA, vK, vR;
        void main() {
          float t = uT - aDat.x, k = t / max(aDat.y, 0.01);
          vK = aDat.w; vA = k; vC = aCol; vR = fract(aDat.x * 7.13 + aVel.x * 3.7) * 6.28;
          float drag = vK < 0.5 ? 2.6 : vK < 1.5 ? 0.9 : vK < 2.5 ? 1.5 : 1.8, fall = vK < 0.5 ? -2.5 : vK < 1.5 ? 11.0 : vK < 2.5 ? -0.6 : 2.6;
          vec3 p = position + aVel * (1.0 - exp(-drag * t)) / drag;
          p.y -= fall * t * t * 0.5 * (vK > 2.5 ? 0.55 : 1.0);
          if (vK > 2.5) p.xz += vec2(sin(t * 3.0 + vR), cos(t * 2.3 + vR)) * 0.8;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float grow = vK < 0.5 ? 0.5 + 1.1 * sqrt(max(k, 0.0)) : vK > 1.5 && vK < 2.5 ? 0.5 + 1.8 * k : 1.0;
          gl_Position = t >= 0.0 && k < 1.0 ? projectionMatrix * mv : vec4(0.0, 0.0, 2.0, 1.0);
          gl_PointSize = clamp(uPx * aDat.z * grow / max(1.0, -mv.z), 1.0, 420.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uT, uLight; varying vec3 vC; varying float vA, vK, vR;
        void main() {
          vec2 q = gl_PointCoord - 0.5; float d = length(q);
          if (vK > 2.5) { // confetti: little turning squares
            float c = cos(vR + uT * 5.0), s = sin(vR + uT * 5.0); q = mat2(c, -s, s, c) * q; q.y /= abs(sin(uT * 7.0 + vR)) * 0.8 + 0.2;
            if (max(abs(q.x), abs(q.y)) > 0.33) discard;
            gl_FragColor = vec4(vC * (0.75 + 0.5 * abs(sin(uT * 7.0 + vR))) * mix(0.6, 1.0, uLight), 1.0); return;
          }
          float a = smoothstep(0.5, 0.08, d + 0.07 * sin(atan(q.y, q.x) * 5.0 + vR));
          if (vK < 0.5) { // a fireball: white hot, orange, then smoke
            vec3 hot = mix(vec3(3.4, 2.6, 1.3), vec3(2.6, 0.75, 0.1), smoothstep(0.0, 0.35, vA)), smoke = vec3(0.13, 0.11, 0.1);
            float m = smoothstep(0.3, 0.62, vA), f = a * (1.0 - smoothstep(0.55, 1.0, vA));
            gl_FragColor = vec4(mix(hot * (1.0 - vA), smoke, m) * f * 0.85, f * mix(0.25, 0.7, m));
          } else if (vK < 1.5) gl_FragColor = vec4(vC * 4.0 * a * (1.0 - vA), 0.0);
          else { float f = a * (1.0 - vA) * smoothstep(0.0, 0.08, vA) * 0.55; gl_FragColor = vec4(vC * mix(0.45, 1.0, uLight) * f, f); }
        }`,
    });
    this.pts = new THREE.Points(g, this.mat);
    this.pts.frustumCulled = false; this.pts.renderOrder = 4;
    scene.add(this.pts);
  }

  one(kind, x, y, z, vx, vy, vz, life, size, col, late = 0) {
    const i = this.i; this.i = (i + 1) % this.n;
    const { position: p, aVel: v, aCol: c, aDat: d } = this.g.attributes;
    p.array[i * 3] = x; p.array[i * 3 + 1] = y; p.array[i * 3 + 2] = z;
    v.array[i * 3] = vx; v.array[i * 3 + 1] = vy; v.array[i * 3 + 2] = vz;
    c.array[i * 3] = ((col >> 16) & 255) / 255; c.array[i * 3 + 1] = ((col >> 8) & 255) / 255; c.array[i * 3 + 2] = (col & 255) / 255;
    d.array[i * 4] = this.mat.uniforms.uT.value + late; d.array[i * 4 + 1] = life; d.array[i * 4 + 2] = size; d.array[i * 4 + 3] = kind;
    this.dirty = true;
  }

  // n of them out of one spot, in all directions above the ground
  burst(kind, x, y, z, n, speed, up, life, size, col, late = 0) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.283, r = speed * (0.35 + Math.random() * 0.65);
      this.one(kind, x + Math.cos(a) * 0.5, y, z + Math.sin(a) * 0.5, Math.cos(a) * r, up * (0.3 + Math.random()), Math.sin(a) * r, life * (0.6 + Math.random() * 0.5), size * (0.6 + Math.random() * 0.8), Array.isArray(col) ? col[k % col.length] : col, late * Math.random());
    }
  }

  boom(x, y, z, s = 1) {
    this.one(FIRE, x, y + 2 * s, z, 0, 0, 0, 0.32, 17 * s, 0xffffff);
    this.burst(FIRE, x, y + 0.5, z, 22, 13 * s, 24 * s, 1.35, 4.6 * s, 0xffffff);
    this.burst(SPARK, x, y + 0.5, z, 18, 20 * s, 30 * s, 1.3, 0.7, [0xffc040, 0xff8020]);
    this.burst(PUFF, x, y, z, 9, 15 * s, 3, 2.6, 5 * s, 0xc8a070);
  }

  update(time) {
    this.mat.uniforms.uT.value = time; this.mat.uniforms.uPx.value = innerHeight * 0.75;
    if (this.dirty) { this.dirty = false; for (const a of Object.values(this.g.attributes)) a.needsUpdate = true; }
  }

  clear() { this.g.attributes.aDat.array.fill(-99); this.dirty = true; }
}

// flames that burn for good: at = [[x, y, z, height, width], ...]
function flames(at, per) {
  const n = at.length * per, pos = new Float32Array(n * 3), dat = new Float32Array(n * 4);
  at.forEach(([x, y, z, h, w], j) => { for (let i = 0; i < per; i++) { const k = j * per + i, a = i * 2.4; pos.set([x + Math.cos(a) * w * 0.35, y, z + Math.sin(a) * w * 0.35], k * 3); dat.set([h * (0.6 + (i * 0.37 % 1) * 0.6), w, (i / per + j * 0.17) % 1, i], k * 4); } });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aDat', new THREE.BufferAttribute(dat, 4));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uPx: { value: 900 } },
    vertexShader: 'attribute vec4 aDat; uniform float uT, uPx; varying float vT; void main() { float t = fract(uT * 1.7 + aDat.z); vT = t; vec3 p = position; p.y += t * aDat.x; p.xz += vec2(sin(uT * 7.0 + aDat.w), cos(uT * 6.1 + aDat.w * 1.7)) * 0.18 * aDat.y * t; vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(uPx * aDat.y * (1.1 - t * 0.8) / max(1.0, -mv.z), 1.0, 160.0); }',
    fragmentShader: 'varying float vT; void main() { float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)) * (1.0 - vT) * smoothstep(0.0, 0.1, vT); gl_FragColor = vec4(mix(vec3(2.4, 1.3, 0.35), vec3(1.7, 0.28, 0.03), vT) * a, 1.0); }',
  });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 3;
  return p;
}

// the crowds: they hop and wave where they stand, worked out on the GPU
function crowdMesh(geo, list, uT) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  mat.customProgramCacheKey = () => 'backlot-crowd';
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = uT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;')
      .replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\nif (uv.y < 0.5) vColor.rgb = color.rgb;\n#endif')
      .replace('#include <begin_vertex>', `vec3 transformed = position;
        float ph = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 2.3, go = smoothstep(-0.3, 0.5, sin(uT * 0.9 + ph));
        if (abs(uv.x) > 0.5) { float a = (2.6 + 0.4 * sin(uT * 9.0 + ph * 3.0)) * go * (uv.x > 0.0 || sin(ph * 5.0) > 0.2 ? 1.0 : 0.1) * sign(uv.x); vec2 q = transformed.xy - vec2(uv.x * 0.25, 1.44); transformed.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * q + vec2(uv.x * 0.25, 1.44); }
        transformed.y += abs(sin(uT * 6.0 + ph)) * 0.16 * go;`);
  };
  geo.computeBoundingSphere();
  return instanced(geo, mat, list, { cast: false, receive: true });
}

const SWELL = /* glsl */ `
  // v: metres from the road's side of the tank; one big wave after another runs in on it
  float swell(vec2 p, float v, float along, float t) {
    float c = fract(t / 7.5), at = mix(112.0, -6.0, smoothstep(0.0, 0.82, c)), h = mix(1.6, 6.2, 1.0 - clamp(at / 105.0, 0.0, 1.0)) * (1.0 - smoothstep(0.84, 1.0, c)), d = v - at + sin(along * 0.05) * 4.0;
    float big = h * (d < 0.0 ? exp(-d * d / 26.0) : exp(-d * d / 210.0));
    return big + 0.45 * sin(p.x * 0.21 + t * 1.7) * cos(p.y * 0.17 - t * 1.3) + 0.28 * sin(p.x * 0.5 - p.y * 0.4 + t * 2.6);
  }`;
function seaMaterial(sunDir) {
  return new THREE.ShaderMaterial({
    fog: true, side: THREE.DoubleSide,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uT: { value: 0 }, uSun: { value: sunDir.clone().normalize() }, uDay: { value: 1 }, uFlash: { value: 0 } }]),
    vertexShader: `#include <fog_pars_vertex>
      attribute vec2 aOut; attribute vec2 aV; uniform float uT; varying vec3 vN, vW; varying float vH, vV; ${SWELL}
      void main() {
        vec3 p = position; float h = swell(p.xz, aV.x, aV.y, uT), h1 = swell(p.xz + aOut, aV.x + 1.0, aV.y, uT), h2 = swell(p.xz + vec2(-aOut.y, aOut.x), aV.x, aV.y + 1.0, uT);
        p.y += h; vH = h; vV = aV.x; vW = p; vN = normalize(vec3(0.0, 1.0, 0.0) - vec3(aOut.x, 0.0, aOut.y) * (h1 - h) - vec3(-aOut.y, 0.0, aOut.x) * (h2 - h));
        vec4 mvPosition = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <fog_pars_fragment>
      uniform vec3 uSun; uniform float uT, uDay, uFlash; varying vec3 vN, vW; varying float vH, vV;
      float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
      float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        float r1 = ns(vW.xz * 0.9 + uT * 0.8), r2 = ns(vW.xz * 2.3 - uT * 1.1);
        vec3 n = normalize(vN + vec3(r1 - 0.5, 0.0, r2 - 0.5) * 0.5), v = normalize(cameraPosition - vW);
        float fr = pow(1.0 - max(dot(n, v), 0.0), 4.0);
        vec3 c = mix(vec3(0.02, 0.12, 0.16), vec3(0.06, 0.42, 0.42), clamp(vH * 0.22 + 0.15, 0.0, 1.0));
        c = mix(c, vec3(0.5, 0.62, 0.62), fr * 0.7) + vec3(1.0, 0.8, 0.5) * pow(max(dot(reflect(-v, n), uSun), 0.0), 60.0) * 1.6 * uDay;
        float foam = smoothstep(2.6, 5.4, vH + (r1 + r2) * 1.4 - 1.0) + smoothstep(5.0, 0.0, vV) * 0.6 * r1 + smoothstep(0.72, 0.9, r1 * 0.6 + r2 * 0.5) * 0.35;
        c = mix(c, vec3(0.93, 0.97, 0.95), clamp(foam, 0.0, 1.0));
        gl_FragColor = vec4(c * mix(0.4, 1.0, uDay) + uFlash * vec3(0.3, 0.36, 0.42), 1.0);
        #include <fog_fragment>
      }`,
  });
}
// the same big wave, for the ship and the spray
const waveAt = (time, v) => { const c = (time / 7.5) % 1, at = 112 - 118 * smooth(0, 0.82, c), h = (1.6 + 4.6 * (1 - Math.max(0, Math.min(1, at / 105)))) * (1 - smooth(0.84, 1, c)), d = v - at; return h * (d < 0 ? Math.exp(-d * d / 26) : Math.exp(-d * d / 210)); };

const beamMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uK: { value: 0.1 } },
  vertexShader: 'varying float vL, vE; void main() { vL = position.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vE = abs(dot(normalize(normalMatrix * normal), normalize(mv.xyz))); gl_Position = projectionMatrix * mv; }',
  fragmentShader: 'uniform float uK; varying float vL, vE; void main() { gl_FragColor = vec4(vec3(1.0, 0.92, 0.75) * uK * vE * vE * pow(max(0.0, 1.0 - vL), 1.4), 1.0); }',
});

export function studioLife({ scene, track, index, rand, density, M, night, at, face, groundY, people, cowboys, moon, cross, jump, ring, bank, sea, jungle, rexAt, city, wall12, scene12, gate, sunDir }) {
  const hw = track.halfWidth, L = track.length, P = {}, Q = {}, near = {}, uT = { value: 0 };
  const fx = new Effects(scene, Math.round(900 + 1100 * density));
  const e3 = new THREE.Euler(0, 0, 0, 'YXZ'), q4 = new THREE.Quaternion(), m4 = new THREE.Matrix4(), v3 = new V3(), one = new V3(1, 1, 1), sc3 = new V3();
  const mesh = (geo, mat, parent = scene, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = cast; parent.add(m); return m; };
  const group = (parent = scene, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.order = 'YXZ'; parent.add(g); return g; };
  const turnTo = (cur, want, k) => cur + Math.atan2(Math.sin(want - cur), Math.cos(want - cur)) * k;
  const loops = []; // materials that only need the time

  // --- people ---------------------------------------------------------------------------------------------
  scene.add(crowdMesh(SET.person(), people, uT), crowdMesh(SET.person(0x5a3a20), cowboys, uT));

  // --- the start: a clapperboard as big as a bus, the director in the high chair ----------------------------
  const clap = { t: 9, take: 0 };
  {
    const p = at(44, -(hw + 11)), g = group(scene, p.x, -0.3, p.z), [c, ctx] = SET.canvas(1024, 640);
    g.rotation.y = face(p, -1) + 0.55;
    const t = markText(SET.tex(c, false)); t.wrapS = THREE.RepeatWrapping;
    clap.draw = (take, final) => {
      if (clap.take === take + (final ? 10 : 0)) return;
      clap.take = take + (final ? 10 : 0);
      ctx.fillStyle = '#16181c'; ctx.fillRect(0, 0, 1024, 640);
      ctx.fillStyle = '#f4f0e6'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillRect(40, 190, 944, 6); ctx.fillRect(40, 400, 944, 6); ctx.fillRect(500, 406, 6, 210);
      ctx.font = '900 118px Bahnschrift, sans-serif'; ctx.fillText('THE BACKLOT', 60, 106, 900);
      ctx.font = '700 60px Bahnschrift, sans-serif'; ctx.fillText('DIRECTOR', 60, 240); ctx.fillText('SCENE', 60, 450); ctx.fillText('TAKE', 540, 450);
      ctx.font = 'italic 700 84px Georgia, serif'; ctx.fillText('SOMEBODY SHOUTING', 60, 335, 900); ctx.font = '900 130px Bahnschrift, sans-serif'; ctx.fillText(final ? 'BIG ONE' : 'CARS', 60, 550, 410); ctx.fillText(final ? 'LAST' : String(take), 540, 550, 420);
      t.needsUpdate = true;
    };
    clap.draw(1, false);
    const board = mesh(new THREE.PlaneGeometry(11.6, 7.2), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }), g); board.position.set(0, 5.4, 0.32);
    const stripes = (n) => merge(Array.from({ length: 8 }, (_, k) => colored(new THREE.BoxGeometry(1.55, 1.3, 0.62).applyMatrix4(new THREE.Matrix4().makeShear(0, 0, -0.5, 0, 0, 0)).translate(0.6 + k * 1.5, n * 0.75, 0), k % 2 ? 0xf4f0e6 : 0x16181c)));
    mesh(merge([box(12, 7.6, 0.5, 0, 5.4, 0, 0x26282e), stripes(1).translate(-5.9, 8.75, 0), ...[-4.6, 4.6].flatMap((x) => [box(0.5, 2, 0.5, x, 0.9, 0, TIMBER), bar([x, 5, -0.3], [x, 0, -3.4], 0.35, TIMBER)])]), M.paint, g);
    clap.arm = group(g, -5.9, 10.3, 0); mesh(stripes(1), M.paint, clap.arm);
    // the director, megaphone and all
    const d = at(26, -(hw + 5.6)), dg = group(scene, d.x, -0.3, d.z); dg.rotation.y = face(d, -1) + 0.3;
    mesh(merge([...[-0.6, 0.6].flatMap((x) => [bar([x, 0, -0.6], [x, 2.6, 0.5], 0.1, 0xe0b070), bar([x, 0, 0.6], [x, 2.6, -0.5], 0.1, 0xe0b070), bar([x, 2.4, -0.5], [x, 3.9, -0.55], 0.1, 0xe0b070)]), box(1.3, 0.1, 1.1, 0, 2.5, 0, 0xc2542e), box(1.3, 0.6, 0.06, 0, 3.6, -0.55, 0xc2542e), box(0.36, 0.2, 0.8, 0, 2.7, 0.2, 0x2a3040), box(0.4, 0.6, 0.18, 0, 2.2, 0.62, 0x2a3040), box(0.52, 0.8, 0.34, 0, 3.15, -0.15, 0x3a2a3a), ball(0.21, 0, 3.8, -0.1, 0xd8a078), cyl(0.24, 0.27, 0.12, 0, 3.98, -0.1, 0x2a2226, 12), box(0.5, 0.12, 0.3, 0, 3.5, 0, 0xd84030)]), M.paint, dg);
    clap.mega = group(dg, 0.1, 3.7, 0.1);
    mesh(merge([colored(new THREE.CylinderGeometry(0.42, 0.1, 1, 14, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.7), 0xf4efe4), colored(new THREE.TorusGeometry(0.42, 0.05, 6, 16).translate(0, 0, 1.2), 0xc2542e)]), M.ship, clap.mega);
  }

  // --- cranes with a camera on the end, turning after the race --------------------------------------------------
  const craneBase = merge([box(2.2, 0.5, 3.2, 0, 0.6, 0, 0x33363e), ...[-1, 1].flatMap((x) => [-1.1, 1.1].map((z) => colored(new THREE.CylinderGeometry(0.4, 0.4, 0.3, 10).rotateZ(Math.PI / 2).translate(x, 0.4, z), 0x141416))), cyl(0.3, 0.45, 4, 0, 2.6, 0, 0xc2542e, 8)]);
  const craneArm = merge([bar([0, 0, -3.4], [0, 0, 9], 0.34, 0xf0e2c4), bar([0, 1.1, 0], [0, 0.2, 8.6], 0.1, STEEL), bar([0, 1.1, 0], [0, 0.2, -3.2], 0.1, STEEL), bar([0, 0, 0], [0, 1.1, 0], 0.16, STEEL), box(1.3, 1, 1.1, 0, -0.2, -3.6, 0x33363e), box(1, 0.12, 1.2, 0, -0.5, 8.7, STEEL), SET.filmCamera(1.25).translate(0, 0.35, 9.2), box(0.4, 0.8, 0.35, 0.2, 0.1, 8.1, 0x3a5a6a), ball(0.2, 0.2, 0.72, 8.1, 0xd8a078)]);
  const cranes = [[L - 100, 1], [172, -1], [196, 1], [560, 1], [620, -1], [1090, -1], [1310, 1], [1470, 1], [1760, -1], [1968, 1], [2520, -1], [3262, -1], [3420, -1], [3610, -1], [3860, -1], [4010, 1]].map(([s, side], i) => {
    const p = at(s, side * (hw + 10)), g = group(scene, p.x, groundY(p.x, p.z), p.z), arm = group(g, 0, 4.7, 0), home = face(p, side);
    if (index.nearest(p.x, p.z, 3).dist < hw + 4) return g.removeFromParent();
    mesh(craneBase, M.paint, g).rotation.y = home; mesh(craneArm, M.paint, arm);
    arm.rotation.y = home;
    return { p, arm, home, i, g };
  }).filter((c) => c && c.g);

  // --- a camera on a cable down the western street, a camera truck on the back straight ----------------------------
  const cable = { s: 660, a: 650, b: 898, g: group() };
  mesh(merge([SET.filmCamera(1.3), box(0.7, 0.35, 0.7, 0, 1.25, 0, STEEL), box(1.6, 0.12, 0.12, 0, 1.6, 0, STEEL)]), M.paint, cable.g);
  { const a = at(cable.a - 14, 0), b = at(cable.b + 14, 0), parts = []; for (const s of [-0.7, 0.7]) parts.push(bar([a.x + a.rx * s, 14.2, a.z + a.rz * s], [b.x + b.rx * s, 14.2, b.z + b.rz * s], 0.07, 0x18181a)); for (const p of [a, b]) { for (const s of [-1, 1]) parts.push(bar([p.x + p.rx * s * (hw + 4), 0, p.z + p.rz * s * (hw + 4)], [p.x + p.rx * s * (hw + 2.6), 14.6, p.z + p.rz * s * (hw + 2.6)], 0.4, TIMBER)); parts.push(bar([p.x - p.rx * (hw + 4), 14.4, p.z - p.rz * (hw + 4)], [p.x + p.rx * (hw + 4), 14.4, p.z + p.rz * (hw + 4)], 0.4, TIMBER)); } mesh(merge(parts), M.paint); }
  const truck = { s: 1530, a: 1520, b: 1808, v: 0, g: group() };
  mesh(SET.pickup(0x2f3a44), M.paint, truck.g);
  truck.arm = group(truck.g, 0, 1.7, -1.6); mesh(merge([bar([0, 0, 0], [0, 2.6, 0], 0.24, STEEL), bar([0, 2.6, -1.4], [0, 3.8, 4.2], 0.2, 0xf0e2c4), box(0.7, 0.5, 0.6, 0, 2.4, -1.5, 0x202226), SET.filmCamera(1).translate(0, 3.7, 4.6), box(0.5, 0.8, 0.4, 0.6, 0.5, 0, 0xc2542e), ball(0.2, 0.6, 1.1, 0, 0xd8a078)]), M.paint, truck.arm);

  // --- the helicopter with a camera on its nose ---------------------------------------------------------------------
  const H = { g: group(), x: 0, y: 60, z: 0, ry: 0, on: false };
  mesh(merge([ball(1.5, 0, 0, 0, 0xf0e2c4, 1, 1.05, 1.75, 14), colored(new THREE.CylinderGeometry(0.2, 0.5, 5.4, 8).rotateX(Math.PI / 2).translate(0, 0.4, -4.4), 0xc2542e), box(0.16, 1.9, 1, 0, 1.1, -6.9, 0xc2542e), cyl(0.14, 0.14, 1, 0, 1.9, 0, STEEL, 6), ball(1.36, 0, 0.18, 0.5, 0x142028, 1, 0.9, 1.5, 12), ...[-1, 1].flatMap((s) => [bar([s * 1.2, -1.9, -1.9], [s * 1.2, -1.9, 2.2], 0.14, 0x303238), bar([s * 0.8, -1.1, 0.8], [s * 1.2, -1.9, 0.8], 0.1, 0x303238), bar([s * 0.8, -1.1, -0.8], [s * 1.2, -1.9, -0.8], 0.1, 0x303238)]), ball(0.42, 0, -1.35, 2, 0x18181c), box(1, 0.7, 0.2, 1.5, 0.1, 0.2, 0x202228)]), M.paint, H.g);
  H.blades = mesh(merge([new THREE.BoxGeometry(11, 0.06, 0.34), new THREE.BoxGeometry(0.34, 0.06, 11)]), new THREE.MeshBasicMaterial({ color: 0x20222a }), H.g, false); H.blades.position.y = 2.4;

  // --- searchlights sweeping the sky, faint by day ------------------------------------------------------------------------
  const beamMat = beamMaterial(), beamGeo = new THREE.CylinderGeometry(9, 0.8, 1, 18, 1, true).translate(0, 0.5, 0);
  const lights = [[gate, 30], [gate, -30], [476, 40], [1985, -34], [3300, 30], [3925, -30]].map(([s, lat], i) => {
    const p = at(s, lat), g = group(scene, p.x, 1.6, p.z), b = mesh(beamGeo, beamMat, g, false); b.scale.set(1, 190, 1);
    mesh(merge([cyl(1.2, 1, 1.6, 0, -0.1, 0, 0x33363e, 14), cyl(1.05, 1.05, 0.1, 0, 0.75, 0, 0xfff4d0, 14)]), M.paint, g); mesh(box(2.6, 0.7, 2.6, p.x, 0.1, p.z, STEEL), M.paint);
    return { g, i };
  });

  // --- golf carts and forklifts on the service roads -------------------------------------------------------------------------
  const LOOPS = [[[-326, 118], [-26, 118], [-26, -56], [-326, -56]], [[-14, 114], [180, 114], [180, -56], [-14, -56]], [[190, 114], [426, 114], [426, 84], [190, 84]], [[-14, -66], [180, -66], [180, -296], [-14, -296]], [[-416, 375], [36, 375], [36, 369], [-416, 369]]].map((pts) => { const len = pts.map((p, i) => Math.hypot(pts[(i + 1) % pts.length][0] - p[0], pts[(i + 1) % pts.length][1] - p[1])); return { pts, len, total: len.reduce((a, b) => a + b) }; });
  const carts = []; LOOPS.forEach((l) => { for (let u = rand() * 40; u < l.total - 30; u += 90 + rand() * 90) carts.push({ l, u }); });
  const cartMesh = new THREE.InstancedMesh(SET.golfCart(), M.paint, carts.length); cartMesh.frustumCulled = false; cartMesh.castShadow = true; scene.add(cartMesh);

  // --- tumbleweeds, down the western street and across it ---------------------------------------------------------------------
  const weedGeo = new THREE.IcosahedronGeometry(1, 1); { const p = weedGeo.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.7 + ((i * 7919) % 97) / 97 * 0.5; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } }
  const weeds = new THREE.InstancedMesh(weedGeo, new THREE.MeshBasicMaterial({ color: 0x8a6430, wireframe: true }), 14); weeds.frustumCulled = false; scene.add(weeds);

  // --- the steam train ---------------------------------------------------------------------------------------------------------
  let rails = null;
  if (cross) {
    const X = at(cross.s, 0), pts = [[-62, X.z], [980, X.z]], tr = new Train({ points: pts, cars: 3, speed: 27, accel: 4, dwell: 5, carLen: 12, locoLen: 12, offset: 21 }), tc = X.x - pts[0][0], w = hw + 3;
    const sleepers = []; for (let x = pts[0][0]; x < pts[1][0]; x += 1.6) if (Math.abs(x - X.x) > w) sleepers.push({ x, y: groundY(x, X.z) + 0.06, z: X.z });
    scene.add(instanced(new THREE.BoxGeometry(0.34, 0.2, 2.8), new THREE.MeshStandardMaterial({ color: 0x5a4028, roughness: 0.95 }), sleepers, { cast: false, receive: true }));
    mesh(merge([-0.8, 0.8].map((d) => box(pts[1][0] - pts[0][0], 0.16, 0.12, (pts[0][0] + pts[1][0]) / 2, 0.06, X.z + d, 0x8a8d92))), M.paint, scene, false);
    const loco = SET.steamLoco(12), coach = SET.coachGeo(12);
    const units = tr.units.map((u) => mesh(u.kind === 'loco' ? loco : coach, M.paint));
    const on = glowMat(0xff2010, 4.5), offM = new THREE.MeshBasicMaterial({ color: 0x401010 }), lamps = [], arms = [];
    for (const sd of [-1, 1]) for (const al of [-1, 1]) {
      const p = at(cross.s + al * (w + 3), sd * (hw + 2.4)), g = group(scene, p.x, p.y, p.z), headY = X.heading + (al < 0 ? Math.PI : 0);
      mesh(merge([cyl(0.13, 0.13, 4.8, 0, 2.4, 0, 0xf2f2f2, 7), box(2.6, 0.34, 0.08, 0, 0, 0, 0xf2f2f2).rotateZ(0.6).rotateY(headY).translate(0, 4.4, 0), box(2.6, 0.34, 0.08, 0, 0, 0, 0xc2281c).rotateZ(-0.6).rotateY(headY).translate(0, 4.4, 0)]), M.paint, g);
      for (const lx of [-0.5, 0.5]) { const l = mesh(new THREE.CircleGeometry(0.32, 12), offM, g, false); l.position.set(Math.cos(headY) * lx + Math.sin(headY) * 0.16, 3.5, -Math.sin(headY) * lx + Math.cos(headY) * 0.16); l.rotation.y = headY; lamps.push({ l, ph: lx > 0 ? 1 : 0 }); }
      const pivot = group(g, 0, 1.4, 0); pivot.rotation.y = X.heading + (sd * Math.PI) / 2;
      const arm = group(pivot); mesh(merge(Array.from({ length: 8 }, (_, k) => box(0.2, 0.24, (hw + 1) / 8, 0, 0, (k + 0.5) * (hw + 1) / 8, k % 2 ? 0xf2f2f2 : 0xc2281c))), M.paint, arm); arms.push(arm);
    }
    rails = { tr, units, lamps, on, offM, arms, entry: { train: tr, s: cross.s, tc, w }, fc: {}, y: X.y, puff: 0 };
  }

  // --- the moon ------------------------------------------------------------------------------------------------------------------
  let luna = null;
  if (moon) {
    const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2, emissive: 0x5a6a88, emissiveIntensity: 0.4 });
    const p = at(moon.b - 24, 0), g = group(scene, p.x, 17, p.z); g.rotation.y = p.heading;
    mesh(merge([cyl(2.6, 3, 2.4, 0, 0, 0, 0xe0a83a, 8), cyl(1.5, 2.2, 2, 0, 2.2, 0, 0xd8dce4, 8), ball(1.1, 0, 3.6, 0, 0xd8dce4), box(0.9, 0.9, 0.2, 0, 2.4, 2, 0x20303c), cyl(1.1, 0.6, 1, 0, -1.6, 0, 0x4a4e58, 12), bar([0, 4, 0], [1.8, 5.6, 0], 0.1, 0xd8dce4), ...[0.8, 2.36, 3.93, 5.5].flatMap((a) => [bar([Math.cos(a) * 2.4, 0.6, Math.sin(a) * 2.4], [Math.cos(a) * 4.6, -2.8, Math.sin(a) * 4.6], 0.2, 0xd8dce4), cyl(0.7, 0.7, 0.2, Math.cos(a) * 4.6, -2.9, Math.sin(a) * 4.6, 0xe0a83a, 10)])]), skin, g, false);
    const jet = mesh(new THREE.ConeGeometry(1.3, 7, 14, 1, true).rotateX(Math.PI).translate(0, -5.4, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 1.1, 2.6), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), g, false);
    const wire = []; for (const [x, z] of [[-2, 0], [2, 0]]) wire.push(bar([x, 1, z], [x, 13.4, z], 0.05, 0x9aa4b0)); mesh(merge(wire), M.paint, g, false);
    // the earth: a painted ball on a rope
    const [c, ctx] = SET.canvas(512, 256); ctx.fillStyle = '#1c6ac8'; ctx.fillRect(0, 0, 512, 256); for (let k = 0; k < 26; k++) { ctx.fillStyle = k % 3 ? '#4aa04a' : '#e8d8a0'; ctx.beginPath(); ctx.ellipse(rand() * 512, 50 + rand() * 150, 20 + rand() * 40, 12 + rand() * 26, rand() * 3, 0, 7); ctx.fill(); } ctx.fillStyle = 'rgba(255,255,255,0.75)'; for (let k = 0; k < 40; k++) { ctx.beginPath(); ctx.ellipse(rand() * 512, rand() * 256, 20 + rand() * 40, 4 + rand() * 8, 0.2, 0, 7); ctx.fill(); }
    const ep = at(moon.a + 118, 23), earth = mesh(new THREE.SphereGeometry(6.4, 26, 18), new THREE.MeshBasicMaterial({ map: SET.tex(c), color: 0xf0f4ff }), scene, false); earth.position.set(ep.x, 21, ep.z); mesh(box(0.1, 8, 0.1, ep.x, 29, ep.z, 0x9aa4b0), M.paint, scene, false);
    const suit = merge([box(0.8, 1, 0.6, 0, 1.4, 0, 0xf4f6fa), box(0.66, 0.8, 0.36, 0, 1.5, -0.46, 0xd8dce4), ball(0.42, 0, 2.2, 0, 0xf4f6fa), ball(0.33, 0, 2.22, 0.16, 0xe0a030), ...[-1, 1].flatMap((s) => [bar([s * 0.24, 1, 0], [s * 0.32, 0, 0.1], 0.34, 0xf4f6fa), bar([s * 0.42, 1.8, 0], [s * 0.95, 1.5, 0.35], 0.28, 0xf4f6fa)]), box(0.03, 14, 0.03, 0, 9, 0, 0x9aa4b0)]);
    const floaters = [[40, -17, 7], [66, 18, 9], [92, -20, 11], [150, 19, 6], [172, -18, 8], [186, 20, 10]].map(([d, lat, y]) => { const q = at(moon.a + d, lat), o = mesh(suit, skin, scene, false); o.position.set(q.x, y, q.z); o.scale.setScalar(1.25); return { o, y }; });
    luna = { g, jet, earth, floaters, p };
  }

  // --- the ring of fire, the burning corner of the city -------------------------------------------------------------------------------
  {
    const f = [];
    if (ring) for (let k = 0; k < 64; k++) { const a = (k / 64) * Math.PI * 2, x = Math.cos(a) * (ring.r + 0.4), y = Math.sin(a) * (ring.r + 0.4); if (ring.y + y > 0.2) f.push([ring.x + Math.cos(ring.h) * x, ring.y + y, ring.z - Math.sin(ring.h) * x, 2.4, 1.5]); }
    for (const [x, z] of [[-18, 22], [14, -20], [30, 8], [-34, -14], [44, 34]]) f.push([city.x + x, 0.8, city.z + z, 5, 3], [city.x + x + 1.5, 0.6, city.z + z + 1, 3.4, 2.4]);
    const m = flames(f, 14); scene.add(m); loops.push(m.material);
  }

  // --- the T-rex: rubber skin, steel bones, a turntable under him ------------------------------------------------------------------------
  const rex = (() => {
    const p = rexAt, X = at(p.s, p.lat), parts = SET.rexParts(), S = 1.4, g = group(scene, X.x, groundY(X.x, X.z) + 1, X.z), body = group(g, 0, 6.5 * S, 0);
    g.rotation.y = face(X, 1);
    const inner = group(body); inner.scale.setScalar(S); inner.position.y = 0;
    mesh(parts.body.translate(0, -6.5, 0), M.paint, inner);
    const tail = group(inner, 0, 0, -4.2); mesh(parts.tail, M.paint, tail);
    const neck = group(inner, 0, 1.6, 4.5); mesh(parts.neck, M.paint, neck);
    const head = group(neck, 0, 2.8, 1.5); mesh(parts.head, M.paint, head);
    const jaw = group(head, 0, -0.45, 0.1); mesh(parts.jaw, M.paint, jaw);
    const legs = [-1, 1].map((s) => { const t = group(g, s * 1.75 * S, 6.4 * S, -0.2 * S); t.scale.setScalar(S); mesh(parts.thigh, M.paint, t); const k = group(t, 0, -2.9, 1); mesh(parts.shin, M.paint, k); return { t, k }; });
    return { g, body, tail, neck, head, jaw, legs, S, home: g.rotation.y, ry: g.rotation.y, X, lunge: 0, snap: 0, yaw: 0, s: p.s, lat: p.lat, loose: false, run: false, step: 0, v: 0, mouth: new V3(), roar: 0, hold: 0 };
  })();

  // --- the man in the rubber suit ------------------------------------------------------------------------------------------------------------
  const big = (() => {
    const parts = SET.monsterParts(), S = 19, g = group(scene, city.x, -0.3, city.z), b = group(g, 0, 0.7 * S, 0); b.scale.setScalar(S);
    const torso = group(b); mesh(parts.torso, M.paint, torso);
    const tail = group(torso, 0, 0.16, -0.3); mesh(parts.tail, M.paint, tail);
    const head = group(torso, 0, 1.4, 0.04); mesh(parts.head, M.paint, head); const jaw = group(head, 0, -0.06, 0.04); mesh(parts.jaw, M.paint, jaw);
    const arms = [-1, 1].map((s) => { const a = group(torso, s * 0.42, 1.12, 0.02); mesh(parts.arm, M.paint, a); return a; });
    const legs = [-1, 1].map((s) => { const a = group(g, s * 0.25 * S, 0.7 * S, 0); a.scale.setScalar(S); mesh(parts.leg, M.paint, a); return a; });
    return { g, b, torso, tail, head, jaw, arms, legs, S, ry: 0.4, last: 0, roar: 0 };
  })();
  // tin tanks that shell him, planes on wires round his head
  const tanks = [[-22, 30, 2.6], [8, 34, 3.3], [32, -4, -1.4], [-36, 4, 1.7]].map(([x, z, ry], i) => ({ x: city.x + x, z: city.z + z, ry, i, next: i }));
  { const g = merge([box(2.2, 0.8, 3.4, 0, 0.6, 0, 0x5a6a3a), box(1.4, 0.7, 1.6, 0, 1.3, -0.2, 0x66783f), bar([0, 1.4, 0.4], [0, 1.9, 2.8], 0.26, 0x4a5830), box(0.5, 0.9, 3.7, -1.1, 0.45, 0, 0x2a2c24), box(0.5, 0.9, 3.7, 1.1, 0.45, 0, 0x2a2c24)]); scene.add(instanced(g, M.paint, tanks.map((t) => ({ x: t.x, y: -0.3, z: t.z, ry: t.ry })))); }
  const planes = new THREE.InstancedMesh(merge([box(0.8, 0.8, 4.4, 0, 0, 0, 0xc83a24), box(6, 0.14, 1.1, 0, -0.3, 0.6, 0xf0e2c4), box(6, 0.14, 1.1, 0, 0.9, 0.7, 0xf0e2c4), box(2.2, 0.12, 0.8, 0, 0.1, -2, 0xf0e2c4), box(0.12, 1, 0.8, 0, 0.5, -2, 0xc83a24), box(1.8, 0.1, 0.1, 0, 0, 2.3, 0x201c18), box(0.04, 22, 0.04, 0, 11, 0, 0x18181a), ...[-1, 1].map((s) => box(0.1, 1.2, 0.1, s * 2.4, 0.3, 0.7, STEEL))]), M.paint, 4); planes.frustumCulled = false; scene.add(planes);
  mesh(merge([bar([city.x - 26, 58, city.z], [city.x + 26, 58, city.z], 0.7, 0xd0a030), bar([city.x, 58, city.z - 26], [city.x, 58, city.z + 26], 0.7, 0xd0a030), bar([city.x + 30, 0, city.z + 40], [city.x + 30, 60, city.z + 40], 1.6, 0xd0a030), bar([city.x + 44, 62, city.z + 58], [city.x, 59, city.z], 1.2, 0xd0a030), box(4, 3, 4, city.x + 44, 60, city.z + 58, 0x33363e)]), M.paint);

  // --- the long-necks in the trees, the pterosaurs on wires, the volcano ---------------------------------------------------------------------------
  const longs = [[2230, -30], [2590, -34], [2330, 50], [2742, -30]].map(([s, lat], i) => {
    const p = at(s, lat), g = group(scene, p.x, groundY(p.x, p.z) - 1, p.z), c = [0x5a7a8a, 0x7a8a4a, 0x8a6a5a, 0x5a7a8a][i];
    g.rotation.y = face(p, Math.sign(lat)) + (i % 2 ? 0.7 : -0.7);
    mesh(SET.loft([[0, 5, -12, 0.3, 0.3], [0, 6, -7, 1.3, 1.3], [0, 7, -2, 2.9, 2.8], [0, 7.4, 2, 2.6, 2.6], [0, 9, 4.6, 1.5, 1.6]], (t, u) => (u < -0.4 ? 0xd8cca0 : c), 12), M.paint, g); mesh(merge([[-1.6, 2], [1.6, 2], [-1.6, -3], [1.6, -3]].map(([x, z]) => cyl(0.9, 0.8, 6, x, 3, z, c, 9))), M.paint, g);
    const n = group(g, 0, 8.6, 4.2); mesh(merge([SET.loft([[0, -0.6, -0.4, 1.5, 1.6], [0, 3.5, 2.2, 1, 1.05], [0, 8, 3.6, 0.7, 0.72], [0, 12, 4.4, 0.55, 0.6], [0, 13, 5, 0.75, 0.7], [0, 12.8, 6.6, 0.55, 0.45], [0, 12.6, 7.4, 0.2, 0.2]], (t, u) => (u < -0.4 ? 0xd8cca0 : c), 11), ball(0.16, 0.66, 13.3, 5.4, 0x100c08), ball(0.16, -0.66, 13.3, 5.4, 0x100c08)]), M.paint, n);
    return { n, i };
  });
  const wingGeo = new THREE.BufferGeometry(); wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 1.4, 0, 0, -1, 4.6, 0, 0.2, 0, 0, 1.4, 4.6, 0, 0.2, 2, 0, 1.3], 3)); wingGeo.computeVertexNormals();
  const birdMat = new THREE.MeshStandardMaterial({ color: 0xb07040, roughness: 0.9, side: THREE.DoubleSide });
  const birds = Array.from({ length: 5 }, (_, i) => { const g = group(); mesh(merge([box(0.5, 0.5, 2.4, 0, 0, 0, 0xb07040), colored(new THREE.ConeGeometry(0.26, 2, 6).rotateX(Math.PI / 2).translate(0, 0.2, 2.1), 0xe8b060), colored(new THREE.ConeGeometry(0.2, 1.3, 5).rotateX(-Math.PI / 2).translate(0, 0.5, 0.6), 0xd84a2a), box(0.04, 14, 0.04, 0, 7, 0, 0x18181a)]), M.paint, g, false); const w = [1, -1].map((s) => { const m = mesh(wingGeo, birdMat, g, false); m.scale.x = s; return m; }); return { g, w, i }; });

  // --- the storm -----------------------------------------------------------------------------------------------------------------------------------------
  let storm = null;
  if (sea) {
    const nu = 72, nv = 34, pos = [], out = [], vv = [], idx = [];
    for (let i = 0; i <= nu; i++) { const s = sea.a + ((sea.b - sea.a) * i) / nu, p = at(s, sea.l0, {}), q = at(s, sea.l1, {}); for (let j = 0; j <= nv; j++) { const f = j / nv; pos.push(p.x + (q.x - p.x) * f, sea.y, p.z + (q.z - p.z) * f); out.push(p.rx, p.rz); vv.push(f * (sea.l1 - sea.l0), s); if (i && j) { const k = i * (nv + 1) + j; idx.push(k - nv - 2, k - nv - 1, k - 1, k - 1, k - nv - 1, k); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aOut', new THREE.Float32BufferAttribute(out, 2)); g.setAttribute('aV', new THREE.Float32BufferAttribute(vv, 2)); g.setIndex(idx);
    const mat = seaMaterial(sunDir), water = mesh(g, mat, scene, false); water.frustumCulled = false;
    const ship = group(), parts = SET.galleon(), sp = at(3022, 62); ship.position.set(sp.x, sea.y, sp.z); ship.rotation.y = sp.heading + 0.9; ship.scale.setScalar(1.12);
    mesh(parts.wood, M.ship, ship); mesh(parts.sails, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }), ship);
    const [fc, f2] = SET.canvas(256, 160); f2.fillStyle = '#141216'; f2.fillRect(0, 0, 256, 160); f2.fillStyle = '#f4efe4'; f2.beginPath(); f2.arc(128, 66, 34, 0, 7); f2.fill(); f2.fillRect(110, 88, 36, 22); f2.lineWidth = 11; f2.strokeStyle = '#f4efe4'; for (const s of [-1, 1]) { f2.beginPath(); f2.moveTo(128 - s * 62, 112); f2.lineTo(128 + s * 62, 146); f2.stroke(); } f2.fillStyle = '#141216'; for (const x of [115, 141]) { f2.beginPath(); f2.arc(x, 64, 9, 0, 7); f2.fill(); } for (const x of [119, 128, 137]) f2.fillRect(x - 1.5, 96, 3, 14);
    const flag = mesh(new THREE.PlaneGeometry(6.4, 4, 10, 1).translate(3.2, 0, 0), new THREE.MeshStandardMaterial({ map: SET.tex(fc, false), side: THREE.DoubleSide, roughness: 0.9 }), ship); flag.position.set(0, 32.6, -1); flag.rotation.y = 2.4;
    const crewG = group(ship, 0, 3.7, 0), pirates = []; for (let k = 0; k < 9; k++) pirates.push({ x: (k % 3) * 2.4 - 2.4, y: k > 6 ? 3 : 0, z: k > 6 ? -14 : -7 + Math.floor(k / 3) * 7, ry: -1.2 + rand(), s: 1.15, color: [0xc83a24, 0xf0e2c4, 0x2a4a6a][k % 3] }); const pm = crowdMesh(SET.person(0x1c1a20), pirates, uT); pm.userData.chunkable = false; crewG.add(pm);
    // rain from pipes on cranes, and the wave machine: iron plungers along the far side
    const n = Math.round(1100 * density), rp = new Float32Array(n * 6), rd = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const p = at(sea.a + 26 + rand() * (sea.b - sea.a - 52), hw - 8 + rand() * 100), y = rand(); rp.set([p.x, 0, p.z, p.x, 1, p.z], i * 6); rd.set([y, y], i * 2); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3)); rg.setAttribute('aY', new THREE.BufferAttribute(rd, 1));
    const rain = new THREE.LineSegments(rg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: { value: 0 } }, vertexShader: 'attribute float aY; uniform float uT; void main() { float y = fract(aY - uT * 1.25) * 30.0; vec3 p = vec3(position.x + y * 0.05, y + position.y * 1.7, position.z); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }', fragmentShader: 'void main() { gl_FragColor = vec4(0.85, 0.94, 1.0, 0.3); }' })); rain.frustumCulled = false; rain.renderOrder = 3; scene.add(rain); loops.push(rain.material);
    const bars = []; for (const s of [2960, 3050, 3140]) { const a = at(s, hw + 101, {}), b = at(s, hw + 6, {}); bars.push(bar([a.x, 0, a.z], [a.x, 33, a.z], 1.1, 0xd0a030), bar([a.x, 32, a.z], [b.x, 32, b.z], 0.8, 0xd0a030)); for (const l of [16, 40, 64]) { const p = at(s - 12, hw + l, {}), q = at(s + 12, hw + l, {}); bars.push(bar([p.x, 31, p.z], [q.x, 31, q.z], 0.3, STEEL)); } } mesh(merge(bars), M.paint);
    const plunge = []; for (let s = sea.a + 14; s < sea.b - 10; s += 14) { const p = at(s, sea.l1 - 3.4, {}); plunge.push({ x: p.x, z: p.z, ry: p.heading }); }
    const pl = new THREE.InstancedMesh(merge([box(2.6, 6, 11, 0, 3, 0, 0xc2542e), box(0.6, 9, 0.6, 0, 9, -3, STEEL), box(0.6, 9, 0.6, 0, 9, 3, STEEL)]), M.paint, plunge.length); pl.frustumCulled = false; scene.add(pl);
    storm = { mat, ship, flag, sp, pl, plunge, flash: 0, next: 4, crash: 0 };
  }

  // small things far away are not drawn: [object, x, z, how far off it still shows], looked at a few a frame
  const small = [...cranes.map((c) => [c.g, c.p.x, c.p.z, 330]), ...longs.map((l) => [l.n.parent, l.n.parent.position.x, l.n.parent.position.z, 520]), ...lights.map((l) => [l.g.children[1], l.g.position.x, l.g.position.z, 260])];
  if (luna) for (const o of [luna.g, luna.earth, ...luna.floaters.map((f) => f.o)]) small.push([o, luna.p.x, luna.p.z, 420]);
  if (cross) for (const l of rails.lamps) small.push([l.l.parent, at(cross.s, 0).x, at(cross.s, 0).z, 400]);
  for (const b of birds) small.push([b.g, -290, -330, 480]);
  let look = 0;

  // --- the big scene ----------------------------------------------------------------------------------------------------------------------------------------
  const booms = [];
  const spot = (s, lat, size, lap = 9) => booms.push({ s, lat, size, lap, next: 0 });
  for (const [s, l] of [[150, 17], [182, -17], [500, 16], [540, -17], [575, 17], [1070, 17], [1120, -18], [1185, 18], [1330, 18], [1390, 19], [1440, 18], [1560, 20], [1640, -20], [1700, 20], [1795, -18], [2045, 18], [2130, -19], [2190, -18], [2300, 20], [2345, -18], [2570, -18], [2690, -19], [2835, -18], [2895, -18], [3190, -18], [3260, 19], [3300, 18], [3390, -18], [3475, 18], [3530, -18], [3610, -19], [3680, 18], [3760, -18], [3840, 18], [3930, -18], [4010, 17], [4060, -17], [4110, 17]]) spot(s, Math.sign(l) * (hw + Math.abs(l) - 8), 1);
  // small charges on every lap: squibs on the western roofs, shells round the rubber terror, jets of fire at the jump
  const squibs = []; for (let s = 676; s < 892; s += 27) squibs.push({ s, lat: (s % 2 ? 1 : -1) * (hw + 7.6), y: 9.5, next: 0 });
  const wall = wall12 ? { ...wall12, y: wall12.g.position.y, a: 0, v: 0, on: false, open: false, wait: -1 } : null;
  const S = { world: null, final: false, laps: 3, k: 0, last: 0, lapS: 0, day: null, jet: 0, sinceFinal: 0 };
  const dings = every(2.3), noise = (name, o) => { if (S.world?.sound) S.world.sound(name, o); };
  let coming = false; // the train, at the crossing
  const DUSK = { top: new THREE.Color(0x1a2250), horizon: new THREE.Color(0xe0603a), bottom: new THREE.Color(0x3a2a40), cloud: new THREE.Color(0xb0506a), fog: new THREE.Color(0x7a4a58), sun: new THREE.Color(0xff8a50), hemi: new THREE.Color(0x7a86d0) };
  const tmpC = new THREE.Color();

  function setNight(k) {
    for (const [m, a, b] of night.mats) m.color.setScalar(a + (b - a) * k);
    for (const [m, a, b] of night.emissive) m.emissiveIntensity = a + (b - a) * k;
    night.pools.material.opacity = k * 0.22; night.pools.visible = k > 0.01;
    beamMat.uniforms.uK.value = 0.05 + 0.3 * k; fx.mat.uniforms.uLight.value = 1 - k; if (storm) storm.mat.uniforms.uDay.value = 1 - k * 0.8;
    const w = S.world; if (!w) return;
    const u = w.sky.material.uniforms;
    if (!S.day) S.day = { top: u.uTop.value.clone(), horizon: u.uHorizon.value.clone(), bottom: u.uBottom.value.clone(), cloud: u.uCloudColor.value.clone(), sunY: u.uSunDir.value.clone(), fog: w.scene.fog.color.clone(), sun: w.sun.color.clone(), hemi: w.hemi.color.clone() };
    const d = S.day;
    u.uTop.value.lerpColors(d.top, DUSK.top, k); u.uHorizon.value.lerpColors(d.horizon, DUSK.horizon, k); u.uBottom.value.lerpColors(d.bottom, DUSK.bottom, k); u.uCloudColor.value.lerpColors(d.cloud, DUSK.cloud, k); u.uStars.value = 0.001 + k * 0.8; u.uHorizonSharp.value = 0.5 - k * 0.08;
    u.uSunDir.value.set(d.sunY.x, d.sunY.y - k * 0.42, d.sunY.z).normalize();
    w.scene.fog.color.lerpColors(d.fog, DUSK.fog, k); w.sun.color.lerpColors(d.sun, DUSK.sun, k); w.hemi.color.lerpColors(d.hemi, DUSK.hemi, k);
  }

  function resetAll() {
    S.final = false; S.k = 0; S.sinceFinal = 0; S.last = 0; fx.clear(); H.on = false; cable.s = cable.a; truck.s = truck.a; truck.v = 0; clap.t = 9;
    for (const b of [...booms, ...squibs]) b.next = 0;
    for (const t of tanks) t.next = t.i;
    if (storm) { storm.next = 4; storm.flash = 0; }
    Object.assign(rex, { loose: false, run: false, lunge: 0, snap: 0, yaw: 0, ry: rex.home, s: rexAt.s, lat: rexAt.lat, v: 0, step: 0, roar: 0, hold: 0 });
    big.roar = 0;
    if (wall) { Object.assign(wall, { a: 0, v: 0, on: false, open: false, wait: -1 }); wall.g.rotation.x = 0; wall.g.position.y = wall.y; wall.frame.scale.z = 1; }
    setNight(0);
  }

  // a leg that walks: ph its place in the stride, k how far it swings
  const stride = (leg, ph, k) => { const c = Math.sin(ph); leg.t.rotation.x = -c * 0.55 * k; leg.k.rotation.x = Math.max(0, Math.cos(ph)) * 0.9 * k; };
  function updateRex(dt, time, s, F) {
    const r = rex;
    if (r.loose) {
      const d = track.deltaS(s, rexAt.s);
      if (!r.run && d < 125 && d > -40) { r.run = true; r.roar = 1; noise('roar', { follow: r.mouth, vol: 1.4 }); fx.burst(SPARK, r.X.x, 3, r.X.z, 30, 12, 14, 1, 0.6, [0x9ad0ff, 0xffe0a0]); }
      if (r.run) { // he keeps up as long as he can, just ahead of you
        const left = rexAt.s + 188 - r.s, want = left < 2 ? 0 : Math.min(left * 2.5, Math.max(24, Math.min(72, 60 + (track.deltaS(r.s, s) + 30) * 1.4)));
        r.v += (want - r.v) * Math.min(1, dt * 2.6); r.s += r.v * dt;
      }
    }
    at(r.s, r.lat, P); const lift = r.loose ? 0 : 1;
    const gy = groundY(P.x, P.z), moving = Math.min(1, Math.abs(r.v) / 9);
    r.g.position.set(P.x, (r.gy = r.gy === undefined || dt <= 0 ? gy : r.gy + (gy - r.gy) * Math.min(1, dt * 6)) + lift, P.z);
    // where the nearest car is from where he stands
    const dx = F.x - P.x, dz = F.z - P.z, dist = Math.hypot(dx, dz), ahead = track.deltaS(s, r.s);
    const walkDir = P.heading, home = face(P, 1), want = moving > 0.25 ? walkDir + 0.28 : home + Math.max(-0.45, Math.min(0.45, Math.atan2(Math.sin(Math.atan2(dx, dz) - home), Math.cos(Math.atan2(dx, dz) - home)) * (dist < 160 ? 0.5 : 0)));
    r.ry = turnTo(r.ry, want + (r.loose ? 0 : Math.sin(time * 0.4) * 0.1), Math.min(1, dt * (moving > 0.2 ? 3 : 1.4))); r.g.rotation.y = r.ry;
    const go = (ahead > -14 && ahead < 100) || (r.run && ahead > -20 && ahead < 60) ? 1 : 0;
    if (go && r.lunge < 0.05) { if (r.roar < 0.5) noise('roar', { follow: r.mouth, vol: 1.2 }); r.roar = 1; }
    r.lunge += (go - r.lunge) * Math.min(1, dt * (go ? 3.4 : 1.5)); r.roar = Math.max(0, r.roar - dt * 0.5);
    let yaw = Math.atan2(Math.sin(Math.atan2(dx, dz) - r.ry), Math.cos(Math.atan2(dx, dz) - r.ry)); if (dist > 170) yaw = Math.sin(time * 0.5) * 0.7;
    r.yaw += (Math.max(-0.95, Math.min(0.95, yaw)) - r.yaw) * Math.min(1, dt * 3.5);
    const k = r.lunge, bite = Math.max(0, Math.sin(time * 9)) * k, idle = Math.sin(time * 1.3) * 0.05;
    r.body.rotation.x = 0.3 * k + idle * 0.6 + moving * 0.08; r.body.position.y = 6.5 * r.S + Math.abs(Math.sin(r.step)) * 0.5 * moving - 0.7 * k;
    r.neck.rotation.set(0.95 * k + idle - 0.35 * r.roar * (1 - k), r.yaw * 0.55, 0); r.head.rotation.set(-0.72 * k + Math.sin(time * 1.7) * 0.06 - 0.25 * r.roar * (1 - k), r.yaw * 0.45, Math.sin(time * 0.9) * 0.08);
    r.jaw.rotation.x = 0.16 + 0.55 * bite + 0.6 * r.roar * (1 - k) + 0.08 * Math.sin(time * 2);
    r.tail.rotation.set(0.05 - 0.2 * k, Math.sin(time * 1.1 + r.step * 0.5) * (0.22 + 0.2 * moving), 0);
    const st = r.step; r.step += (r.v * dt) / 4.6; stride(r.legs[0], r.step, moving); stride(r.legs[1], r.step + Math.PI, moving);
    if (moving > 0.3 && Math.floor(st / Math.PI) !== Math.floor(r.step / Math.PI) && dt > 0) noise('thud', { x: P.x, y: gy, z: P.z, vol: 0.8 });
    if (moving > 0.3 && Math.floor(st / Math.PI) !== Math.floor(r.step / Math.PI)) fx.burst(PUFF, P.x, gy + 0.4, P.z, 7, 9, 3, 1.4, 3.4, 0xa8905e);
    r.head.updateWorldMatrix(true, false); r.mouth.set(0, -0.4, 3).applyMatrix4(r.head.matrixWorld);
  }

  function updateBig(dt, time, s, F) {
    const b = big, ph = time * 1.55, i = Math.floor(ph / Math.PI), c = Math.sin(ph), d = Math.hypot(F.x - b.g.position.x, F.z - b.g.position.z);
    const w = time * 0.13; b.g.position.set(city.x + Math.sin(w) * 15, -0.3, city.z + Math.sin(w * 2) * 7);
    b.ry = turnTo(b.ry, d < 260 ? Math.atan2(F.x - b.g.position.x, F.z - b.g.position.z) : Math.atan2(Math.cos(w), Math.cos(w * 2)), Math.min(1, dt * 0.9)); b.g.rotation.y = b.ry;
    if (i !== b.last) { b.last = i; const sd = i % 2 ? -1 : 1, x = b.g.position.x + Math.cos(b.ry) * sd * 3.4, z = b.g.position.z - Math.sin(b.ry) * sd * 3.4; if (d < 420) fx.burst(PUFF, x, 0.6, z, 12, 17, 4, 1.8, 5, 0xc0a888); noise('thud', { x, y: 0.6, z, vol: 0.9, pitch: 0.8 }); if (d < 170 && i % 5 === 0) { b.roar = 1; noise('roar', { x, y: 1.5 * b.S, z, vol: 1.2, pitch: 0.72 }); } }
    b.roar = Math.max(0, b.roar - dt * 0.55); const r = smooth(0, 0.4, b.roar);
    b.legs[0].position.y = 0.7 * b.S + Math.max(0, c) * 4.4; b.legs[1].position.y = 0.7 * b.S + Math.max(0, -c) * 4.4; b.legs[0].rotation.x = -Math.max(0, c) * 0.75; b.legs[1].rotation.x = -Math.max(0, -c) * 0.75;
    b.b.position.y = 0.7 * b.S + Math.abs(c) * 0.5; b.torso.rotation.set(0.08 - 0.2 * r, Math.cos(ph) * 0.12, c * 0.09);
    b.arms[0].rotation.set(-0.9 - 0.7 * c - 1.1 * r, 0, -0.35 - 0.3 * r); b.arms[1].rotation.set(-0.9 + 0.7 * c - 1.1 * r, 0, 0.35 + 0.3 * r);
    b.head.rotation.set(-0.35 * r + 0.12, Math.sin(time * 0.7) * 0.3 * (1 - r), -c * 0.08); b.jaw.rotation.x = 0.12 + 0.6 * r + 0.06 * Math.sin(time * 3); b.tail.rotation.y = Math.sin(time * 1.2) * 0.4;
    for (const t of tanks) if (time > t.next && d < 400) { t.next = time + 1.6 + ((t.i * 0.7 + time) % 1.3); const x = t.x + Math.sin(t.ry) * 3, z = t.z + Math.cos(t.ry) * 3; fx.burst(FIRE, x, 1.8, z, 3, 3, 3, 0.4, 1.6, 0xffffff); fx.burst(PUFF, x, 1.8, z, 3, 3, 2, 1, 1.8, 0xd8d0c0); if (S.final || t.i === 1) fx.burst(SPARK, b.g.position.x, 14 + t.i * 3, b.g.position.z, 9, 9, 6, 0.7, 0.8, 0xffc040); }
    for (let k = 0; k < 4; k++) { const a = time * (0.75 + k * 0.05) + k * 1.57, R = 19 + (k % 2) * 5; m4.compose(v3.set(city.x + Math.cos(a) * R, 31 + (k % 3) * 4 + Math.sin(time * 1.3 + k) * 2, city.z + Math.sin(a) * R), q4.setFromEuler(e3.set(0, -a, 0.35)), one); planes.setMatrixAt(k, m4); }
    planes.instanceMatrix.needsUpdate = true;
  }

  return {
    trains: rails ? [rails.entry] : [],
    // under the jaws while he snaps at the road; through stage 12 where the wall fell
    deed(v) {
      if (rex.lunge > 0.55 && Math.hypot(v.x - rex.mouth.x, v.z - rex.mouth.z) < 8.5) return 'jaws';
      if (scene12 && v.onSC && v.sc === scene12) return 'wall';
      return null;
    },
    onLap({ lap, laps, final, reset, world }) {
      S.world = world; S.laps = laps;
      if (reset) resetAll();
      clap.draw(lap, final && laps > 1); if (!reset) clap.t = 0;
      const last = final && laps > 1;
      if (scene12 && (reset || !last)) world.setShortcut(scene12, false);
      if (!last) return reset ? null : { title: `TAKE ${lap}`, sub: 'FROM THE TOP, EVERYONE' };
      S.final = true; S.sinceFinal = 0; rex.loose = true; if (wall) wall.wait = 15;
      return { title: 'ACTION!', sub: 'THE BIG SCENE, AND ONLY ONE TAKE' };
    },
    update(dt, time, camera, focus) {
      if (time < S.last) { fx.clear(); H.on = false; for (const b of [...booms, ...squibs]) b.next = 0; for (const t of tanks) t.next = time; if (storm) storm.next = time + 3; }
      S.last = time; uT.value = time; fx.update(time);
      for (const m of loops) { m.uniforms.uT.value = time; if (m.uniforms.uPx) m.uniforms.uPx.value = innerHeight * 0.75; }
      const F = focus || at(0, 0, Q); track.project(F.x, F.z, near.idx ?? -1, near); const s = near.s, w = S.world;

      // the sun goes down over the first half minute of the last lap
      if (S.final && S.k < 1) { S.sinceFinal += dt; S.k = smooth(0, 22, S.sinceFinal); setNight(S.k); }
      if (w) { // (the world has set its lights for this frame already, dimmed for the tunnel)
        const k = S.k; w.sun.intensity *= 1 - 0.74 * k; w.hemi.intensity *= 1 - 0.25 * k; w.scene.environmentIntensity *= 1 - 0.55 * k;
        if (luna) { track.project(camera.position.x, camera.position.z, -1, P); const d = Math.min(track.deltaS(moon.a, P.s), track.deltaS(P.s, moon.b)); if (d > 0 && Math.abs(P.lateral) < hw + 24 && camera.position.y < moon.H) { const i = smooth(0, 24, d); w.sun.intensity = Math.min(w.sun.intensity, 3.5 * (1 - 0.9 * i)); w.hemi.intensity = Math.min(w.hemi.intensity, 1.15 * (1 - 0.45 * i)); } }
      }

      // the clapperboard: held open through the countdown, shut on GO, and again as every lap begins
      const shut = clap.t; clap.t += dt;
      if ((shut < 1.25 && clap.t >= 1.25) || (time >= 3.3 && time - dt < 3.3)) { at(44, -(hw + 11), P); noise('clap', { x: P.x, y: 9, z: P.z, vol: 1.5, pitch: 0.7 }); }
      const count = time < 3.2 ? 1 : 0, open = count ? smooth(0, 1, time) : clap.t < 1.6 ? 1 - smooth(1.15, 1.25, clap.t) : time < 3.3 ? 1 - (time - 3.2) * 10 : 0;
      clap.arm.rotation.z = 0.55 * Math.max(0, open) + (Math.sin(time * 0.7) > 0.96 ? 0.06 : 0);
      clap.mega.rotation.set(-0.1 + Math.sin(time * 5) * 0.06, Math.sin(time * 1.1) * 0.5, 0);

      for (let k = 0; k < 6; k++) { const q = small[look = (look + 1) % small.length]; q[0].visible = Math.hypot(camera.position.x - q[1], camera.position.z - q[2]) < q[3]; }
      for (const c of cranes) { const dx = F.x - c.p.x, dz = F.z - c.p.z, d = Math.hypot(dx, dz), on = d < 170; c.arm.rotation.y = turnTo(c.arm.rotation.y, on ? Math.atan2(dx, dz) * 1 : c.home + Math.sin(time * 0.3 + c.i) * 0.7, Math.min(1, dt * (on ? 2.6 : 0.8))); // (never low over the road)
        c.arm.rotation.x += ((on ? -0.12 : -0.3 + Math.sin(time * 0.4 + c.i * 2) * 0.12) - 0.26 - c.arm.rotation.x) * Math.min(1, dt * 1.6); }
      { const c = cable, on = track.deltaS(c.a - 120, s) > 0 && track.deltaS(s, c.b) > 0, want = on ? Math.max(c.a, Math.min(c.b, s + 24)) : c.a + (Math.sin(time * 0.25) * 0.5 + 0.5) * (c.b - c.a); c.s += Math.max(-70 * dt, Math.min(95 * dt, want - c.s)); at(c.s, 0, P); c.g.position.set(P.x, 12.4 + Math.sin(time * 2) * 0.12, P.z); c.g.rotation.set(on ? 0.42 : 0.2, turnTo(c.g.rotation.y, on ? P.heading + Math.PI : time * 0.4, Math.min(1, dt * 4)), 0); }
      { const c = truck, on = s > c.a - 110 && s < c.b + 60, want = on ? Math.min(c.b, s + 18) : s > c.b + 60 || s < c.a - 400 ? c.a : c.s; c.v += (Math.max(-14, Math.min(74, (want - c.s) * 1.3)) - c.v) * Math.min(1, dt * 2.4); c.s = Math.max(c.a, Math.min(c.b, c.s + c.v * dt)); at(c.s, hw + 11, P); c.g.position.set(P.x, -0.25, P.z); c.g.rotation.y = P.heading; const a = Math.atan2(F.x - P.x, F.z - P.z) - P.heading; c.arm.rotation.y = turnTo(c.arm.rotation.y, a, Math.min(1, dt * 3)); if (on && Math.abs(c.v) > 12 && Math.random() < dt * 24) fx.one(PUFF, P.x, 0.3, P.z, (Math.random() - 0.5) * 3, 1.5, (Math.random() - 0.5) * 3, 1.1, 2.4, 0xc8a878); }

      { // the helicopter: ahead, off to the side the sun is on, over the moon's roof
        at(s + 78, -30 + Math.sin(time * 0.21) * 16, P); const ty = P.y + 30 + Math.sin(time * 0.5) * 3 + (moon ? 32 * smooth(260, 120, Math.abs(track.deltaS(s + 40, (moon.a + moon.b) / 2))) : 0) + 24 * smooth(220, 120, Math.abs(track.deltaS(s + 60, 3560)));
        if (!H.on) { H.on = true; H.x = P.x; H.y = ty + 30; H.z = P.z; }
        const k = 1 - Math.exp(-dt * 1.6), ox = H.x, oz = H.z; H.x += (P.x - H.x) * k; H.y += (ty - H.y) * k; H.z += (P.z - H.z) * k;
        const v = Math.hypot(H.x - ox, H.z - oz) / Math.max(dt, 1e-3); H.ry = turnTo(H.ry, Math.atan2(F.x - H.x, F.z - H.z), Math.min(1, dt * 2)); H.g.position.set(H.x, H.y, H.z); H.g.rotation.set(0.18, H.ry, Math.min(0.3, v * 0.005) * Math.sin(time * 0.4)); H.blades.rotation.y = time * 34; }
      for (const l of lights) l.g.rotation.set(0.42 + Math.sin(time * 0.5 + l.i) * 0.22, time * (l.i % 2 ? 0.35 : -0.3) + l.i * 1.7, 0);

      carts.forEach((c, i) => { let u = (c.u + time * 7) % c.l.total, j = 0; while (u > c.l.len[j]) u -= c.l.len[j++]; const a = c.l.pts[j], b = c.l.pts[(j + 1) % c.l.pts.length], f = u / c.l.len[j], x = a[0] + (b[0] - a[0]) * f, z = a[1] + (b[1] - a[1]) * f; m4.compose(v3.set(x, -0.22, z), q4.setFromEuler(e3.set(0, Math.atan2(b[0] - a[0], b[1] - a[1]), 0)), sc3.setScalar(1.15)); cartMesh.setMatrixAt(i, m4); });
      cartMesh.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < 14; i++) { const v = 6 + (i % 4) * 1.7, u = (time * v + i * 61) % 420, hop = Math.abs(Math.sin(time * 2.1 + i)) * 1.1, r = 0.55 + (i % 3) * 0.2; if (i < 9) at(1000 - u, Math.sin(time * 0.4 + i * 2) * 7 + (i % 3 - 1) * 2, P); else { P.x = 330 + u * 0.75; P.z = -34 - (i - 9) * 9; P.y = -0.2; } m4.compose(v3.set(P.x, P.y + r * 0.9 + hop, P.z), q4.setFromEuler(e3.set(time * v / r * (i < 9 ? 1 : 0), i < 9 ? P.heading + Math.PI : 0, i < 9 ? 0 : -time * v / r)), sc3.setScalar(r)); weeds.setMatrixAt(i, m4); }
      weeds.instanceMatrix.needsUpdate = true;

      if (rails) {
        const { tr, fc } = rails; tr.setTime(time);
        tr.layout().forEach((u, i) => { const o = rails.units[i]; o.position.set(u.x, 0.05, u.z); o.rotation.y = u.heading + (u.back ? Math.PI : 0); if (u.kind === 'loco' && (u.back ? tr.dir < 0 : tr.dir > 0) && tr.v > 1 && time > rails.puff && Math.abs(u.x - F.x) < 420) { rails.puff = time + 0.11; const f = u.back ? -1 : 1; fx.one(PUFF, u.x + f * 3.6, 6.2, u.z, tr.dir * tr.v * 0.35, 6, (Math.random() - 0.5) * 2, 2.2, 3, 0xf4f0ea); } });
        tr.crossing(rails.entry.tc, rails.entry.w, fc, 8); const warn = fc.now || fc.tIn < 6, blink = Math.floor(time * 2.5) % 2;
        if (warn && !coming) noise('whistle', { follow: rails.units[tr.dir > 0 ? 0 : rails.units.length - 1].position, vol: 1.5 });
        if (warn && dings(time)) noise('crossing', at(cross.s, 0, P));
        coming = warn;
        for (const l of rails.lamps) l.l.material = warn && blink === l.ph ? rails.on : rails.offM;
        for (const a of rails.arms) a.rotation.x += ((warn ? 0 : -Math.PI / 2.2) - a.rotation.x) * Math.min(1, dt * 3);
      }

      if (luna) {
        const d = track.deltaS(s, moon.b - 24); luna.g.position.y = 17.5 + Math.sin(time * 0.8) * 1.4; luna.g.rotation.set(Math.sin(time * 0.9) * 0.05, luna.p.heading + time * 0.15, Math.cos(time * 0.7) * 0.06);
        const j = 0.75 + 0.35 * Math.sin(time * 31) * Math.sin(time * 17); luna.jet.scale.set(1, j, 1); luna.earth.rotation.y = time * 0.2;
        if (d > -60 && d < 230 && Math.random() < dt * 30) fx.one(PUFF, luna.g.position.x, 9, luna.g.position.z, (Math.random() - 0.5) * 12, -7, (Math.random() - 0.5) * 12, 1.1, 2.6, 0x9ab4e8);
        for (const [i, f] of luna.floaters.entries()) { f.o.position.y = f.y + Math.sin(time * 0.6 + i * 1.9) * 1.6; f.o.rotation.set(Math.sin(time * 0.5 + i) * 0.35, time * 0.25 + i, Math.sin(time * 0.4 + i * 2) * 0.4); }
      }

      updateRex(dt, time, s, F); updateBig(dt, time, s, F);
      for (const l of longs) l.n.rotation.set(0.12 + Math.sin(time * 0.45 + l.i) * 0.16, Math.sin(time * 0.3 + l.i * 2) * 0.5, 0);
      for (const b of birds) { const a = time * 0.32 + b.i * 1.256, R = 38 + (b.i % 2) * 16; b.g.position.set(-290 + Math.cos(a) * R * 1.8, 44 + b.i * 3 + Math.sin(time * 0.7 + b.i) * 3, -330 + Math.sin(a) * R); b.g.rotation.set(0, Math.atan2(-Math.sin(a) * 1.8, Math.cos(a)), 0.25); const f = Math.sin(time * 5 + b.i) * 0.45; b.w[0].rotation.z = f; b.w[1].rotation.z = -f; }
      if (Math.random() < dt * 5) fx.one(PUFF, jungle.volcano.x + (Math.random() - 0.5) * 10, jungle.volcano.y - 4, jungle.volcano.z, 4, 9, 2, 5.5, 15, S.final ? 0x4a3a38 : 0xb8a8a0);
      if (S.final && Math.random() < dt * 14) fx.one(SPARK, jungle.volcano.x, jungle.volcano.y, jungle.volcano.z, (Math.random() - 0.5) * 30, 26 + Math.random() * 16, (Math.random() - 0.5) * 30, 3, 3, 0xff7a20);

      if (storm) {
        const u = storm.mat.uniforms; u.uT.value = time;
        const h = waveAt(time, 52), h2 = waveAt(time, 68); storm.ship.position.y = 1.4 + h * 0.75 + Math.sin(time * 0.9) * 0.4; storm.ship.rotation.z = (h - h2) * 0.05 + Math.sin(time * 0.8) * 0.07; storm.ship.rotation.x = Math.sin(time * 0.63) * 0.06;
        { const p = storm.flag.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 1.3 - time * 7) * 0.12 * p.getX(i)); p.needsUpdate = true; }
        const push = Math.max(0, Math.sin((time / 7.5) * 6.283 + 0.9)); storm.plunge.forEach((q, i) => { m4.compose(v3.set(q.x, -2.4 + push * 3.6 + Math.sin(i * 0.9 + time) * 0.3, q.z), q4.setFromEuler(e3.set(0, q.ry, 0)), one); storm.pl.setMatrixAt(i, m4); }); storm.pl.instanceMatrix.needsUpdate = true;
        // the wave breaks on the back of the wall-ride: spray over the road
        const c = (time / 7.5) % 1, d = track.deltaS(s, bank.s0);
        if (c >= 0.76 && ((time - dt) / 7.5) % 1 < 0.76) { at(bank.s0 + bank.span / 2, hw + 4, P); noise('splash', { x: P.x, y: 5, z: P.z, vol: 1.4, pitch: 0.65 }); }
        if (c > 0.74 && c < 0.93 && d < 330 && d > -330 && Math.random() < dt * 75) for (let k = 0; k < 3; k++) { at(bank.s0 + 8 + Math.random() * (bank.span - 16), hw + 2.5, P); const v = 5 + Math.random() * 9; fx.one(PUFF, P.x, 6.4, P.z, -P.rx * v, 8 + Math.random() * 9, -P.rz * v, 1.5, 3.4, 0xeef8f8); }
        if (time > storm.next) { storm.next = time + 3.5 + Math.random() * 5; storm.flash = 1; } storm.flash = Math.max(0, storm.flash - dt * 3.2); u.uFlash.value = storm.flash > 0.55 || (storm.flash > 0.15 && storm.flash < 0.35) ? storm.flash : 0; sea.cloth.emissiveIntensity = 0.12 + u.uFlash.value * 1.6;
      }

      // charges: small ones every lap, big ones on the last
      for (const q of squibs) { const d = track.deltaS(s, q.s); if (d > 6 && d < 34 && time > q.next) { q.next = time + 20; at(q.s, q.lat, P); fx.burst(PUFF, P.x, q.y, P.z, 5, 5, 6, 1.1, 2, 0xe0c090); fx.burst(SPARK, P.x, q.y, P.z, 8, 7, 9, 0.6, 0.5, 0xffd060); } }
      if (jump) { const d = track.deltaS(s, jump.sLip); if (d > -4 && d < 55) { S.jet -= dt; if (S.jet < 0) { S.jet = 0.05; for (const sd of [-1, 1]) { at(jump.sLip - 1, sd * (hw + 2.5), P); fx.one(FIRE, P.x, 2.5, P.z, 0, 26, 0, 0.6, 3.4, 0xffffff); } } } }
      if (S.final) for (const b of booms) { const d = track.deltaS(s, b.s); if (d > 22 && d < 70 && time > b.next) { b.next = time + 25; at(b.s, b.lat, P); fx.boom(P.x, groundY(P.x, P.z), P.z, b.size); noise('explosion', { x: P.x, y: P.y, z: P.z, vol: 0.6 + 0.4 * b.size }); } }
      // confetti at the line
      if (S.lapS > L - 60 && s < 60) noise('crowd', { x: at(20, hw + 5, P).x, y: 2, z: P.z });
      if (S.lapS > L - 60 && s < 60) for (const sd of [-1, 1]) for (let k = 0; k < 70; k++) { at(18 + Math.random() * 60, sd * (hw + 2), P); fx.one(CONFETTI, P.x, 3 + Math.random() * 3, P.z, -P.rx * sd * Math.random() * 16, 12 + Math.random() * 14, -P.rz * sd * Math.random() * 16, 4.2, 0.42, [0xff4a3a, 0xffd23f, 0x3ad8c0, 0xf4efe4, 0xa86af0][k % 5]); }
      S.lapS = s;

      // the painted wall over the fork: a warning puff, then it comes down and there is a road behind it
      if (wall && S.final && !wall.on) { wall.wait -= dt; const d = track.deltaS(s, scene12.a); if (wall.wait < 0 || (d > 0 && d < 125)) { wall.on = true; noise('creak', { ...scene12.path.pointAt(wall.u, 0), vol: 1.5, far: 0.15 }); for (const l of [-9, 0, 9]) { const p = scene12.path.pointAt(wall.u + 2, l); fx.boom(p.x, 0.5, p.z, 0.55); } } }
      if (wall && wall.on && wall.a < Math.PI / 2) {
        wall.v += (0.7 + Math.sin(wall.a) * 4.4) * dt; wall.a += wall.v * dt;
        if (wall.a > 0.45 && !wall.open) { wall.open = true; if (w) w.setShortcut(scene12, true); }
        if (wall.a >= Math.PI / 2 - 0.004) { wall.a = Math.PI / 2; for (const n of ['thud', 'clatter']) noise(n, { ...scene12.path.pointAt(wall.u + 7, 0), vol: 1.4, pitch: 0.7, far: 0.2 }); for (let k = 0; k < 16; k++) { const p = scene12.path.pointAt(wall.u + 1 + (k % 4) * 4, -12 + k * 1.6); fx.burst(PUFF, p.x, 0.4, p.z, 3, 10, 3, 1.8, 4.6, 0xd0b080); } }
        wall.g.rotation.x = Math.min(Math.PI / 2 - 0.004, wall.a); wall.g.position.y = wall.y + 0.13 * Math.sin(wall.g.rotation.x); // (it comes to lie on the road) wall.frame.scale.z = Math.max(0.02, 1 - wall.a / 1.2);
      }
    },
  };
}
