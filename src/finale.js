// Tools for what a map puts on for the final lap: a mood for the whole track (sky, fog and light
// easing into other colours), jets of sparks, lava or water, a ribbon laid along a stretch of road
// (a flood, sand, foam), and a column of smoke.
import * as THREE from 'three';
import { radialTexture } from './textures.js';

const SKY = { top: 'uTop', horizon: 'uHorizon', bottom: 'uBottom', cloudColor: 'uCloudColor', sunColor: 'uSunColor' };
const SKYK = { clouds: 'uClouds', stars: 'uStars', glow: 'uGlow', rays: 'uRays', sunIntensity: 'uSunIntensity' };

// The mood `to`: any of { top, horizon, bottom, cloudColor, sunColor, clouds, stars, glow, rays,
// sunIntensity } (the sky, as in a map's def), fog, density, sun (the light's colour), hemiSky,
// hemiGround, and sunK, hemiK, envK: how bright those lights get, as a share of the usual.
// more: [[THREE.Color, colour (hex or THREE.Color)], ...] that change with it (water, windows ...).
// The map calls bind(world) in onLap, set(on, now) to start (now: at once), update(dt) every frame.
export class Mood {
  constructor(to, { secs = 5, more = [] } = {}) {
    this.to = to; this.secs = secs; this.more = more;
    this.k = 0; this.on = false; // k: how far in (0 as usual - 1)
    this.flash = 0; // lightning, an explosion: lights up the sky and the ground, dies away by itself
    this.world = null; this.colors = null; this.numbers = null;
  }

  bind(world) {
    if (this.world === world) return;
    this.world = world;
    const u = world.sky.material.uniforms, t = this.to, c = [], n = [];
    const color = (obj, hex) => { if (hex !== undefined) c.push([obj, obj.clone(), new THREE.Color(hex)]); };
    const number = (obj, key, v) => { if (v !== undefined) n.push([obj, key, obj[key], v]); };
    for (const k in SKY) color(u[SKY[k]].value, t[k]);
    for (const k in SKYK) number(u[SKYK[k]], 'value', t[k]);
    color(world.scene.fog.color, t.fog); color(world.scene.background, t.fog);
    number(world.scene.fog, 'density', t.density);
    color(world.sun.color, t.sun); color(world.hemi.color, t.hemiSky); color(world.hemi.groundColor, t.hemiGround);
    for (const [obj, hex] of this.more) color(obj, hex);
    this.colors = c; this.numbers = n;
  }

  set(on, now = false) {
    this.on = on;
    if (now) { this.k = on ? 1 : 0; this.flash = 0; this.paint(); }
  }

  paint() {
    if (!this.world) return;
    const k = this.k * this.k * (3 - 2 * this.k);
    for (const [obj, a, b] of this.colors) obj.lerpColors(a, b, k);
    for (const [obj, key, a, b] of this.numbers) obj[key] = a + (b - a) * k;
  }

  update(dt) {
    const w = this.world;
    if (!w) return;
    const goal = this.on ? 1 : 0;
    if (this.k !== goal) { this.k = this.on ? Math.min(1, this.k + dt / this.secs) : Math.max(0, this.k - dt / this.secs); this.paint(); }
    // (world.update has just set these for this frame)
    const { sunK = 1, hemiK = 1, envK = 1 } = this.to;
    w.sun.intensity *= 1 + (sunK - 1) * this.k;
    w.hemi.intensity *= 1 + (hemiK - 1) * this.k;
    w.scene.environmentIntensity *= 1 + (envK - 1) * this.k;
    if (!w.weather) w.sky.material.uniforms.uFlash.value = 0;
    if (this.flash > 0.01) {
      w.hemi.intensity += this.flash * 1.6;
      w.sky.material.uniforms.uFlash.value += this.flash;
      this.flash *= Math.exp(-dt * 5);
    }
  }
}

// Jets of glowing drops (lava, sparks) or water, all on the GPU: every drop flies its jet's arc over
// and over. jets: { x, y, z, h, dx, dz, spread, ph }: height h (m), landing dx, dz away, spread: how
// far the drops scatter. uPower (0-1) turns the whole thing up and down. color: [r, g, b] at the foot
// and `cool` at the end of the flight (above 1 glows); glow false: ordinary (not additive) drops
export function spouts(jets, per, { color = [4, 1.4, 0.3], cool = [1.2, 0.12, 0.02], size = 1.6, secs = 3, glow = true, opacity = 1 } = {}) {
  const N = jets.length * per, pos = new Float32Array(N * 3), arc = new Float32Array(N * 4), rnd = new Float32Array(N * 4);
  jets.forEach((j, k) => {
    for (let i = 0; i < per; i++) {
      const n = k * per + i, a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * (j.spread ?? 6);
      pos.set([j.x, j.y, j.z], n * 3);
      arc.set([(j.dx || 0) + Math.cos(a) * r, j.h * (0.55 + Math.random() * 0.45), (j.dz || 0) + Math.sin(a) * r, j.ph || 0], n * 4);
      rnd.set([(i + Math.random()) / per, 0.5 + Math.random(), j.drop || 0, 0], n * 4);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aArc', new THREE.BufferAttribute(arc, 4));
  g.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 4));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uTime: { value: 0 }, uPx: { value: 900 }, uPower: { value: 0 }, uSize: { value: size }, uSecs: { value: secs }, uA: { value: new THREE.Vector3(...color) }, uB: { value: new THREE.Vector3(...cool) }, uAlpha: { value: opacity } },
    vertexShader: /* glsl */ `
      attribute vec4 aArc, aRnd;
      uniform float uTime, uPx, uPower, uSize, uSecs; uniform vec3 uA, uB;
      varying vec3 vC; varying float vK;
      void main() {
        float t = fract(uTime / uSecs + aRnd.x), pw = uPower * (0.8 + 0.2 * sin(uTime * 2.1 + aArc.w * 6.28));
        vec3 p = position + vec3(aArc.x * t, 4.0 * aArc.y * t * (1.0 - t) * pw - aRnd.z * t * t, aArc.z * t);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = uPower > 0.01 ? projectionMatrix * mv : vec4(0.0, 0.0, 2.0, 1.0);
        gl_PointSize = clamp(uPx * uSize * aRnd.y / max(1.0, -mv.z), 1.5, 60.0);
        vC = mix(uA, uB, smoothstep(0.1, 0.9, t));
        vK = smoothstep(0.0, 0.03, t) * (1.0 - smoothstep(0.85, 1.0, t)) * min(1.0, uPower * 2.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uAlpha; varying vec3 vC; varying float vK;
      void main() { float a = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)) * vK * uAlpha; gl_FragColor = vec4(vC${glow ? ' * a' : ''}, a); }`,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false; pts.visible = false; pts.renderOrder = 3;
  // power 0-1, called every frame (0 hides it)
  pts.userData.run = (time, power) => { pts.visible = power > 0.01; mat.uniforms.uTime.value = time; mat.uniforms.uPower.value = power; mat.uniforms.uPx.value = innerHeight * 0.9; };
  return pts;
}

// A ribbon lying on a path (the main road or a shortcut's) from s = a to b: uv.x 0-1 across, uv.y in metres
// along it. lat: [from, to] across the road; up(s, side): height over the surface; cols: how many strips across
export function roadRibbon(path, a, b, lat, up, cols = 1, step = 3) {
  const pos = [], uv = [], idx = [], rows = Math.max(1, Math.round((b - a) / step)), p = {};
  for (let r = 0; r <= rows; r++) {
    const s = a + ((b - a) * r) / rows;
    for (let c = 0; c <= cols; c++) {
      const f = c / cols, l = lat[0] + (lat[1] - lat[0]) * f;
      path.pointAt(path.wrapS(s), l, p);
      pos.push(p.x, p.y + (typeof up === 'function' ? up(s, l) : up), p.z);
      uv.push(f, s - a);
      if (r < rows && c < cols) { const i = r * (cols + 1) + c, j = i + cols + 1; idx.push(i, i + 1, j, i + 1, j + 1, j); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// A column of smoke rising from (x, y, z) and leaning with the wind: seen from all over the track
export class SmokeColumn {
  constructor(scene, { x, y, z, h = 180, w = 60, lean = [40, 10], color = 0x1c1a1a, glow = null, n = 14 }) {
    Object.assign(this, { x, y, z, h, w, lean, k: 0, on: false });
    const map = radialTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)', 64);
    this.puffs = Array.from({ length: n }, (_, i) => {
      const m = new THREE.SpriteMaterial({ map, color: glow && i % 4 === 0 ? glow : color, transparent: true, depthWrite: false, opacity: 0, rotation: i * 1.7 });
      const sp = new THREE.Sprite(m);
      sp.visible = false;
      scene.add(sp);
      return sp;
    });
  }

  set(on, now = false) { this.on = on; if (now) this.k = on ? 1 : 0; }

  update(dt, time) {
    this.k = Math.max(0, Math.min(1, this.k + (this.on ? dt : -dt) / 4));
    this.puffs.forEach((sp, i) => {
      sp.visible = this.k > 0;
      if (!sp.visible) return;
      const t = (time * 0.045 + i / this.puffs.length) % 1;
      sp.position.set(this.x + this.lean[0] * t + Math.sin(time * 0.3 + i) * 5, this.y + t * this.h, this.z + this.lean[1] * t + Math.cos(time * 0.27 + i * 2) * 5);
      const s = this.w * (0.35 + t * 1.3);
      sp.scale.set(s, s, 1);
      sp.material.opacity = 0.75 * this.k * Math.min(1, t * 8) * (1 - t);
    });
  }
}
