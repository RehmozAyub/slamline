// What the final lap's shows have in common: a change of mood (sky, fog, sun and shade easing from the
// map's own look into another one) and soft puffs (spray, smoke, powder snow, steam) placed anew every frame.
import * as THREE from 'three';

const COLORS = { top: 'uTop', horizon: 'uHorizon', bottom: 'uBottom', sunColor: 'uSunColor', cloudColor: 'uCloudColor' };
const NUMBERS = { clouds: 'uClouds', stars: 'uStars', glow: 'uGlow', rays: 'uRays', sunIntensity: 'uSunIntensity', horizonSharp: 'uHorizonSharp', sunSize: 'uSunSize' };
export const ease = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Mood {
  // to: { sky: { any of the def's sky colours and numbers }, fog: { color, density }, sun: { color, k }, hemi: { sky,
  // ground, k }, env } (k and env: a share of the map's own light). seconds: how long the change takes
  constructor(to, seconds = 6) {
    this.to = to;
    this.seconds = seconds;
    this.k = 0; // 0 the map's own look - 1 the other one
    this.on = false;
    this.world = null;
  }

  // from the map's onLap: on or off, `now` at once (a race is being set up)
  set(world, on, now = false) {
    if (this.world !== world) { this.world = world; this.pairs = this.collect(world); }
    this.on = on;
    if (now) { this.k = on ? 1 : 0; this.paint(); }
  }

  // everything that changes, with its own value and the one it goes to
  collect({ sky, scene, sun, hemi }) {
    const T = this.to, U = sky.material.uniforms, colors = [], numbers = [];
    const color = (c, hex) => { if (hex !== undefined) colors.push({ c, a: c.clone(), b: new THREE.Color(hex) }); };
    for (const [k, u] of Object.entries(COLORS)) color(U[u].value, T.sky?.[k]);
    for (const [k, u] of Object.entries(NUMBERS)) if (T.sky?.[k] !== undefined) numbers.push({ o: U[u], k: 'value', a: U[u].value, b: T.sky[k] });
    if (T.fog) {
      color(scene.fog.color, T.fog.color);
      color(scene.background, T.fog.color);
      if (T.fog.density !== undefined) numbers.push({ o: scene.fog, k: 'density', a: scene.fog.density, b: T.fog.density });
    }
    color(sun.color, T.sun?.color);
    color(hemi.color, T.hemi?.sky);
    color(hemi.groundColor, T.hemi?.ground);
    this.probe = scene.children.find((o) => o.isLightProbe) || null;
    return { colors, numbers };
  }

  // one more colour or number of the map's own that goes along (a water colour, a lamp)
  add(o, key, b) { (this.extra || (this.extra = [])).push(o[key].isColor ? { c: o[key], a: o[key].clone(), b: new THREE.Color(b) } : { o, k: key, a: o[key], b }); }

  paint() {
    const k = this.k, all = [this.pairs.colors, this.pairs.numbers, this.extra || []];
    for (const list of all) for (const p of list) { if (p.c) p.c.copy(p.a).lerp(p.b, k); else p.o[p.k] = p.a + (p.b - p.a) * k; }
    if (this.probe) this.probe.intensity = 1 + ((this.to.env ?? 1) - 1) * k;
  }

  // every frame, from the map's update(): the world has just set its lights for this frame, they are dimmed here
  update(dt) {
    if (!this.world) return;
    const goal = this.on ? 1 : 0;
    if (this.k !== goal) {
      const d = dt / this.seconds;
      this.k = this.k < goal ? Math.min(goal, this.k + d) : Math.max(goal, this.k - d);
      this.paint();
    }
    if (!this.k) return;
    const { sun, hemi, scene } = this.world, T = this.to, share = (v) => 1 + ((v ?? 1) - 1) * this.k;
    if (!this.world.studio) sun.intensity *= share(T.sun?.k);
    hemi.intensity *= share(T.hemi?.k);
    scene.environmentIntensity *= share(T.env);
  }
}

// n soft round puffs, each with a place, a size (m), a strength and a shade of its own: put() them, then done()
export class Puffs {
  constructor(scene, n, { color = 0xffffff, additive = false } = {}) {
    this.n = n;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 3); this.look = new Float32Array(n * 3); // look: size, strength, shade
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('look', new THREE.BufferAttribute(this.look, 3).setUsage(THREE.DynamicDrawUsage));
    this.uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uColor: { value: new THREE.Color(color) }, uTall: { value: 720 } }]);
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, fog: true, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: /* glsl */ `
        attribute vec3 look; uniform float uTall; varying float vA, vShade;
        #include <fog_pars_vertex>
        void main() {
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          gl_PointSize = min(look.x * projectionMatrix[1][1] * uTall * 0.5 / max(0.5, -mvPosition.z), 900.0);
          vA = look.y * smoothstep(1.0, 9.0, -mvPosition.z); vShade = look.z;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor; varying float vA, vShade;
        #include <fog_pars_fragment>
        void main() {
          vec2 q = gl_PointCoord - 0.5;
          float a = ${additive ? 'pow(smoothstep(0.5, 0.0, length(q)), 3.0)' : 'smoothstep(0.5, 0.05, length(q))'} * vA;
          if (a < 0.004) discard;
          gl_FragColor = vec4(uColor * vShade * (1.0 - 0.35 * q.y), a);
          ${additive ? '' : '#include <fog_fragment>'}
        }`,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
    const view = new THREE.Vector4();
    this.points.onBeforeRender = (r) => { this.uniforms.uTall.value = r.getCurrentViewport(view).w; };
    this.points.visible = false;
    scene.add(this.points);
  }

  put(i, x, y, z, size, strength, shade = 1) {
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.look[i * 3] = size; this.look[i * 3 + 1] = strength; this.look[i * 3 + 2] = shade;
  }

  hide(i) { this.look[i * 3 + 1] = 0; this.look[i * 3] = 0; }

  done() { this.points.geometry.attributes.position.needsUpdate = true; this.points.geometry.attributes.look.needsUpdate = true; }

  set visible(on) { this.points.visible = on; }
  get visible() { return this.points.visible; }
}
