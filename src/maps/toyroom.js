// TOY ROOM: the cars are toys, racing over the floor of a child's bedroom that is a kilometre wide to
// them. North past the robot to the window and through a plastic loop, down through the dark under the
// bed, round the cat, off a pile of picture books over the toy railway, under the desk, up the banked
// curve round the marble run and home through a cardboard box. On the final lap the light goes out,
// the toys come alive and the cat hunts (toyroomLife.js); toyroomProps.js has the pictures and shapes.
import * as THREE from 'three';
import { LAYOUTS, LAYOUT_SCALE } from './layouts.js';
import { ROOM, BOOKS } from './toyroom.data.js';
import { filleted } from './shape.js';
import { rng, colored, merge, instanced } from '../scenery.js';
import { addWorldDetail } from '../detail.js';
import { radialTexture } from '../textures.js';
import { TUNNEL_STYLES } from '../tunnel.js';
import * as T from './toyroomProps.js';
import { toyroomLife } from './toyroomLife.js';

const { COL, part, rbox, ball, rod, limb } = T;
const ORANGE = 0xf0601a, GLOW = 0xffc23a;
const SUN = new THREE.Vector3(-0.5, 0.62, -0.6).normalize(); // in at the window: from the left as the race sets off
const WINDOW = { x0: -262, x1: 138, y0: 112, y1: 384 };
const BED = { x0: -606, x1: -344, z0: -112, z1: 254, y: 47 }; // y: its underside
const DESK = { x0: 424, x1: 650, z0: -196, z1: 188, y: 150 };
const RUG = { x: 108, z: 62, w: 446, d: 440 };
export const CAT = { x: -168, z: 122 };

TUNNEL_STYLES.underbed = { shell: false, shade: 0.85 };
TUNNEL_STYLES.cardboard = { profile: 'box', width: 3.4, height: 10.5, hull: 'slab', top: 13.4, inner: 'cardboard', textures: T.cardboard, glow: 0xffffff, glowI: 1.5, gutter: null, lamps: null, slab: 0xb98a58, shade: 0.75 };

// what the sun leaves in the shade and the window's own patch of light, painted once for the whole
// floor. The real shadows reach only so far round a car: these take over beyond that (`uNear`).
function floorLight(casters, dims) {
  const W = ROOM.x1 - ROOM.x0, D = ROOM.z1 - ROOM.z0, S = 2048, c = document.createElement('canvas'), k = S / W;
  c.width = S; c.height = Math.round(D * k);
  const g = c.getContext('2d'), dx = -SUN.x / SUN.y, dz = -SUN.z / SUN.y;
  g.fillStyle = '#000'; g.fillRect(0, 0, S, c.height);
  const hull = (pts) => { // (the outline of a shadow: Andrew's monotone chain)
    const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const half = (q) => { const h = []; for (const v of q) { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], v) <= 0) h.pop(); h.push(v); } h.pop(); return h; };
    return [...half(p), ...half(p.reverse())];
  };
  const draw = (pts) => { g.beginPath(); pts.forEach(([x, z]) => g.lineTo((x - ROOM.x0) * k, (z - ROOM.z0) * k)); g.fill(); };
  g.globalCompositeOperation = 'lighter';
  g.filter = 'blur(5px)'; g.fillStyle = '#00ff00';
  const { x0, x1, y0, y1 } = WINDOW, m = 6, xm = (x0 + x1) / 2, ym = (y0 + y1) / 2;
  for (const [a, b] of [[x0, xm - m], [xm + m, x1]]) for (const [p, q] of [[y0, ym - m], [ym + m, y1]]) draw([[a, p], [b, p], [b, q], [a, q]].map(([x, y]) => [x + dx * y, ROOM.z0 + dz * y]));
  g.globalCompositeOperation = 'source-over';
  const soft = document.createElement('canvas'); soft.width = S; soft.height = c.height;
  const h = soft.getContext('2d'); h.fillStyle = '#000'; h.fillRect(0, 0, S, c.height); h.fillStyle = '#ff0000'; h.filter = 'blur(2.5px)';
  for (const { pts, y0: a, y1: b, blur } of casters) { h.filter = `blur(${blur ?? 2.5}px)`; const p = hull([...pts.map(([x, z]) => [x + dx * a, z + dz * a]), ...pts.map(([x, z]) => [x + dx * b, z + dz * b])]); h.beginPath(); p.forEach(([x, z]) => h.lineTo((x - ROOM.x0) * k, (z - ROOM.z0) * k)); h.fill(); }
  g.filter = 'none'; g.globalCompositeOperation = 'lighter'; g.drawImage(soft, 0, 0);
  for (const { pts, k: a, blur } of dims) { g.filter = `blur(${blur * k}px)`; g.fillStyle = `rgb(0,0,${Math.round(a * 255)})`; draw(pts); } // where little light of any kind gets
  g.filter = 'none';
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.anisotropy = 4;
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: { uMap: { value: t }, uBox: { value: new THREE.Vector4(ROOM.x0, ROOM.z0, 1 / W, 1 / D) }, uDark: { value: new THREE.Color(0.5, 0.5, 0.62) }, uDim: { value: new THREE.Color(0.36, 0.34, 0.44) }, uLit: { value: new THREE.Color(0.62, 0.5, 0.3) }, uNear: { value: 58 } },
    vertexShader: 'varying vec3 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform sampler2D uMap; uniform vec4 uBox; uniform vec3 uDark, uLit, uDim; uniform float uNear; varying vec3 vP;
      void main() {
        vec4 m = texture2D(uMap, (vP.xz - uBox.xy) * uBox.zw);
        float a = m.r * smoothstep(uNear, uNear + 22.0, distance(vP.xz, cameraPosition.xz));
        gl_FragColor = vec4(mix(vec3(1.0), uDark, a) * (1.0 + uLit * m.g * (1.0 - m.r)) * mix(vec3(1.0), uDim, m.b), 1.0);
      }`,
  });
}

export default {
  id: 'toyroom',
  name: 'TOY ROOM',
  tagline: 'Very small cars, one very big cat',
  weatherLabel: 'PLAYTIME',
  layout: LAYOUTS.toyroom,
  exposure: 0.94,
  envIntensity: 0.72,
  bloom: { strength: 0.18, radius: 0.35, threshold: 1.25 },
  fog: { color: 0xc8d4d2, density: 0.00022 },
  sky: {
    top: 0x3f8fe0, horizon: 0xcfeaf6, bottom: 0x9ac0a0, sunDir: SUN, sunColor: 0xfff0c8, sunSize: 0.0016, sunIntensity: 6, glow: 0.5,
    clouds: 0.8, cloudColor: 0xffffff, stars: 0, horizonSharp: 0.5,
  },
  sun: { color: 0xffe6b8, intensity: 2.8 },
  hemi: { sky: 0xe8f0ff, ground: 0xc08a58, intensity: 1.12 },
  smoke: [0.86, 0.85, 0.88],
  headlights: true, // (only lit once the light goes out)
  trackStyle: {
    road: { base: '#4a5264', line: '#fff6dc', edge: '#ffd23a', lanes: 3, roughness: 0.55, cracks: 0, patches: 0, wear: 0.2, aggregate: 0.06, oil: 0, seed: 77 }, // smooth moulded plastic
    kerb: null,
    barrier: { type: 'wall', color: ORANGE, height: 1.05, glow: [GLOW, GLOW], glowIntensity: 1.5 },
    embankment: 0xe05a1a,
    shoulder: 0xf26a20,
    shortcut: { color: 0x3f7fd0, guide: 0xffd23f, studs: 0xffe08a },
    rail: { road: 0xff7a1e, glow: GLOW, glowIntensity: 2.6, steel: 0x2f6ad0, under: 0xf0641c },
    accent: '#ff7a1e',
  },

  build({ scene, track, index, density, envScene, shortcut, rails = [], jumps = [], tunnels = [], crossings = [] }) {
    const rand = rng(4711), hw = track.halfWidth, casters = [], dims = [];
    const glows = []; // materials that shine by night: { mat, day, night } (how strongly)
    const lit = (mat, day, night) => { glows.push({ mat, day, night, color: mat.isMeshBasicMaterial ? mat.color.clone() : null }); return mat; };
    // (the barriers' and signs' light lines, made with the track)
    { const seen = new Set(); scene.traverse((o) => { const m = o.material; if (m && m.isMeshBasicMaterial && !m.map && !m.transparent && !seen.has(m)) { seen.add(m); lit(m, 1, 1.5); } }); }

    // materials: painted by vertex colours
    const V = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
    const plastic = V({ roughness: 0.34 }), wood = addWorldDetail(V({ roughness: 0.6 }), { fine: [0.22, 0.22], macro: [0.02, 0.2], rough: 0.1, triplanar: true }), tin = V({ roughness: 0.3, metalness: 0.45 }), paper = V({ roughness: 0.85 });
    const plush = addWorldDetail(V({ roughness: 1 }), { fine: [0.9, 0.62], macro: [0.12, 0.25], rough: 0, triplanar: true });
    const flat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
    const mesh = (geo, mat, x = 0, y = 0, z = 0, ry = 0, parent = scene, cast = true) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = cast; m.receiveShadow = true;
      parent.add(m);
      return m;
    };
    // tell the floor about a big thing's shadow: a box, or a round thing
    const rect = (x, z, w, d, ry = 0) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + (a * w / 2) * Math.cos(ry) + (b * d / 2) * Math.sin(ry), z - (a * w / 2) * Math.sin(ry) + (b * d / 2) * Math.cos(ry)]);
    const shadeBox = (x, z, w, d, y0, y1, ry = 0) => casters.push({ pts: rect(x, z, w, d, ry), y0, y1 });
    const shadeRound = (x, z, r, y0, y1) => casters.push({ pts: Array.from({ length: 14 }, (_, i) => [x + Math.cos(i / 2.228) * r, z + Math.sin(i / 2.228) * r]), y0, y1 });
    const clear = (x, z, r) => index.nearest(x, z, 3).dist > hw + 3 + r;

    // --- the room: floor, walls, ceiling, window, door --------------------------------------------
    const { x0, x1, z0, z1, h: H } = ROOM, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, W = x1 - x0, D = z1 - z0;
    const uvMetres = (g, u, v = u) => { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * u, a.getY(i) * v); return g; };
    const boards = T.floorboards(rand);
    const floorMat = addWorldDetail(new THREE.MeshStandardMaterial({ map: boards, roughness: 0.5 }), { fine: [0.5, 0.22], macro: [0.012, 0.22], rough: 0.25 });
    const floor = mesh(uvMetres(new THREE.PlaneGeometry(W, D), W / 260, D / 130).rotateX(-Math.PI / 2), floorMat, cx, 0, cz, 0, scene, false);
    const papered = new THREE.MeshStandardMaterial({ map: T.wallpaper(), roughness: 0.95 });
    const wallAt = (w, x, z, ry) => mesh(uvMetres(new THREE.PlaneGeometry(w, H), w / 200, H / 200), papered, x, H / 2, z, ry, scene, false);
    wallAt(D, x0, cz, Math.PI / 2); wallAt(D, x1, cz, -Math.PI / 2); wallAt(W, cx, z1, Math.PI);
    { // the north wall, with the window cut out of it
      const s = new THREE.Shape([[x0, 0], [x1, 0], [x1, H], [x0, H]].map(([x, y]) => new THREE.Vector2(x, y))), w = WINDOW;
      s.holes.push(new THREE.Path([[w.x0, w.y0], [w.x0, w.y1], [w.x1, w.y1], [w.x1, w.y0]].map(([x, y]) => new THREE.Vector2(x, y))));
      mesh(uvMetres(new THREE.ShapeGeometry(s), 1 / 200), papered, 0, 0, z0, 0, scene, false);
    }
    const ceiling = lit(flat(0xf2eee2, { roughness: 1, emissive: 0xdfe6ee }), 0.34, 0);
    mesh(new THREE.PlaneGeometry(W, D).rotateX(Math.PI / 2), ceiling, cx, H, cz, 0, scene, false);
    const white = flat(0xded9cc, { roughness: 0.45 });
    { // skirting boards like cliffs, a rail under the ceiling, a pale line where wall and skirting meet
      const g = [], doorA = -76, doorB = 118;
      const run = (w, x, z, ry) => { for (const [h, d, y] of [[21, 5, 0], [3, 3.4, 21], [8, 4, H - 10], [5, 9, H - 5]]) g.push(new THREE.BoxGeometry(w, h, d).translate(0, y + h / 2, d / 2).rotateY(ry).translate(x, 0, z)); };
      run(D, x0, cz, Math.PI / 2); run(D, x1, cz, -Math.PI / 2); run(W, cx, z0, 0);
      run(doorA - x0, (doorA + x0) / 2, z1, Math.PI); run(x1 - doorB, (doorB + x1) / 2, z1, Math.PI);
      mesh(merge(g), white, 0, 0, 0, 0, scene, false);
      // the door, its frame, its round brass handle; at night the landing's light under it
      const dg = [], w = doorB - doorA, dx = (doorA + doorB) / 2;
      dg.push(rbox(16, 384, 9, 1.5).translate(-w / 2 + 2, 192, 0), rbox(16, 384, 9, 1.5).translate(w / 2 - 2, 192, 0), rbox(w + 12, 16, 9, 1.5).translate(0, 384, 0), new THREE.BoxGeometry(w - 18, 370, 3).translate(0, 191, 1));
      for (const [px, py, pw, ph] of [[-40, 92, 58, 130], [40, 92, 58, 130], [-40, 272, 58, 176], [40, 272, 58, 176]]) for (const [bw, bh, bx, by] of [[pw, 4, 0, ph / 2], [pw, 4, 0, -ph / 2], [4, ph, -pw / 2, 0], [4, ph, pw / 2, 0]]) dg.push(rbox(bw, bh, 3, 1, 1).translate(px + bx, py + by, -1.8));
      mesh(merge(dg), white, dx, 0, z1 - 3, 0, scene, false);
      mesh(merge([ball(8, 1, 1, 0.8).translate(0, 0, -9), rod(3, 3, 9).rotateX(Math.PI / 2).translate(0, 0, -4)]), flat(0xd8a83a, { metalness: 0.8, roughness: 0.25 }), dx - w / 2 + 22, 186, z1 - 4, 0, scene, false);
      mesh(new THREE.BoxGeometry(w - 18, 4, 1), lit(new THREE.MeshBasicMaterial({ color: 0xffd08a }), 0.05, 3), dx, 2.4, z1 - 5, 0, scene, false);
    }
    { // the window's frame and sill, trees outside, curtains
      const w = WINDOW, ww = w.x1 - w.x0, wh = w.y1 - w.y0, mx = (w.x0 + w.x1) / 2, my = (w.y0 + w.y1) / 2, g = [];
      for (const [bw, bh, bx, by, d] of [[ww + 24, 12, 0, wh / 2 + 4, 14], [ww + 24, 12, 0, -wh / 2 - 4, 14], [12, wh, -ww / 2 - 4, 0, 14], [12, wh, ww / 2 + 4, 0, 14], [10, wh, 0, 0, 9], [ww, 9, 0, 0, 8], [4, wh, -ww / 4, 0, 5], [4, wh, ww / 4, 0, 5]]) g.push(rbox(bw, bh, d, 1.2, 1).translate(bx, by, 0));
      g.push(rbox(ww + 60, 6, 74, 2).translate(0, -wh / 2 - 12, 30));
      mesh(merge(g), white, mx, my, z0 - 2, 0, scene, false);
      const trees = [];
      for (let k = 0; k < 22; k++) { const x = -900 + k * 78 + rand() * 30, r = 60 + rand() * 60; trees.push(part(ball(r, 1, 0.9, 0.6, 10, 8), [0x4a8a44, 0x5a9a4a, 0x3f7a3f][k % 3], x, 60 + rand() * 90, z0 - 380 - rand() * 160)); }
      mesh(merge(trees), V({ roughness: 1 }), 0, 0, 0, 0, scene, false);
    }
    const curtains = [-1, 1].map((sd) => { // hung from a pole; they breathe (update)
      const g = new THREE.PlaneGeometry(96, 366, 40, 8), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const u = p.getX(i) / 96, v = 0.5 - p.getY(i) / 366; p.setXYZ(i, p.getX(i) * (0.78 + 0.22 * Math.cos((v - 0.62) * 5)), p.getY(i) - 183, Math.sin(u * 40) * (3 + v * 3.4)); }
      g.computeVertexNormals();
      return mesh(g, flat(0xf07a56, { roughness: 1, side: THREE.DoubleSide }), (sd < 0 ? WINDOW.x0 - 34 : WINDOW.x1 + 34), 408, z0 + 22, 0, scene, false);
    });
    mesh(merge([rod(2.6, 2.6, 560).rotateZ(Math.PI / 2), ball(7).translate(-284, 0, 0), ball(7).translate(284, 0, 0)]), flat(0xc89a4a, { metalness: 0.5, roughness: 0.35 }), (WINDOW.x0 + WINDOW.x1) / 2, 410, z0 + 22, 0, scene, false);
    // shafts of sunlight from the panes down to the floor
    const beamMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uTime: { value: 0 }, uK: { value: 1 }, uC: { value: new THREE.Color(1, 0.86, 0.58) } },
      vertexShader: 'varying vec2 vU; varying vec3 vP; void main() { vU = uv; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uTime, uK; uniform vec3 uC; varying vec2 vU; varying vec3 vP;
        void main() { float e = smoothstep(0.0, 0.12, vU.x) * smoothstep(1.0, 0.88, vU.x) * (1.0 - smoothstep(0.35, 1.0, vU.y));
          float s = 0.75 + 0.25 * sin(vU.x * 19.0 + uTime * 0.13) * sin(vU.x * 7.0 - uTime * 0.09);
          float n = smoothstep(40.0, 190.0, distance(vP, cameraPosition));
          gl_FragColor = vec4(uC * e * s * n * uK * 0.036, 1.0); }`,
    });
    {
      const pos = [], uv = [], idx = [], { x0: a, x1: b, y0: lo, y1: hi } = WINDOW, quad = (p, q) => { // from the edge p-q along the light to the floor
        const n = pos.length / 3; for (const [e, u] of [[p, 0], [q, 1]]) for (const v of [0, 1]) { const t = v * (e[1] / SUN.y); pos.push(e[0] - SUN.x * t, e[1] - SUN.y * t, z0 + 6 - SUN.z * t); uv.push(u, v); } idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
      };
      for (let k = 0; k <= 8; k++) { const x = a + ((b - a) * k) / 8; quad([x, lo], [x, hi]); }
      for (let k = 0; k <= 4; k++) { const y = lo + ((hi - lo) * k) / 4; quad([a, y], [b, y]); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
      const m = mesh(g, beamMat, 0, 0, 0, 0, scene, false); m.renderOrder = 5; m.frustumCulled = false;
    }

    // --- the rug, with its tassels ------------------------------------------------------------------
    mesh(new THREE.BoxGeometry(RUG.w, 0.6, RUG.d), [0, 1, 2, 3, 4, 5].map((k) => (k === 2 ? addWorldDetail(new THREE.MeshStandardMaterial({ map: T.townRug(rand), roughness: 1 }), { fine: [1.3, 0.55], macro: [0.03, 0.2], rough: 0 }) : flat(0xb03a30, { roughness: 1 }))), RUG.x, 0.02, RUG.z, 0, scene, false);
    {
      const list = [];
      for (let x = -RUG.w / 2 + 2; x < RUG.w / 2; x += 3.4) for (const s of [-1, 1]) list.push({ x: RUG.x + x, y: 0.22, z: RUG.z + s * (RUG.d / 2 + 5), ry: (rand() - 0.5) * 0.35 });
      scene.add(instanced(new THREE.CapsuleGeometry(0.55, 9, 2, 5).rotateX(Math.PI / 2), flat(0xf2e6c8, { roughness: 1 }), list, { cast: false, receive: true }));
    }

    // --- the bed: a mesa on four posts, a dark world under it ----------------------------------------
    {
      const B = BED, w = B.x1 - B.x0, d = B.z1 - B.z0, bx = (B.x0 + B.x1) / 2, bz = (B.z0 + B.z1) / 2, g = [], C = 0xe8dcc4;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const top = sz < 0 ? 178 : 124, x = bx + sx * (w / 2 - 9), z = bz + sz * (d / 2 - 9);
        g.push(part(rbox(17, top, 17, 2), C, x, top / 2, z), part(ball(12), C, x, top + 9, z)); shadeBox(x, z, 17, 17, 0, top);
      }
      g.push(part(rbox(w - 20, 15, 7, 1.5), C, bx, B.y + 8, B.z1 - 9), part(rbox(w - 20, 15, 7, 1.5), C, bx, B.y + 8, B.z0 + 9), part(rbox(7, 15, d - 20, 1.5), C, B.x1 - 9, B.y + 8, bz), part(rbox(7, 15, d - 20, 1.5), C, B.x0 + 9, B.y + 8, bz));
      g.push(part(rbox(w - 24, 74, 8, 3), C, bx, 122, B.z0 + 9), part(rbox(w - 24, 32, 8, 3), C, bx, 96, B.z1 - 9));
      for (let z = B.z0 + 24; z < B.z1 - 14; z += 19) g.push(part(new THREE.BoxGeometry(w - 26, 2.4, 9), 0x5a4636, bx, B.y + 2, z)); // the slats, seen from below
      mesh(merge(g), wood);
      mesh(rbox(w - 28, 30, d - 26, 7), flat(0xf6f2ea, { roughness: 1 }), bx, B.y + 20, bz);
      // the quilt, hanging over the side toward the room in folds; a pillow; a rabbit
      const qt = T.quilt(rand); qt.repeat.set(1.5, 1.6);
      const q = new THREE.PlaneGeometry(1, 1, 60, 40), p = q.attributes.position, half = w / 2 - 10, L = half + 14 + 62;
      for (let i = 0; i < p.count; i++) {
        const u = (p.getX(i) + 0.5) * L, v = p.getY(i) + 0.5, over = Math.max(0, u - half - 14 + 30), z = B.z0 + 100 + v * (d - 116);
        const bump = Math.sin(u * 0.06 + v * 9) * 1.4 + Math.sin(v * 23 + u * 0.03) * 1.1;
        const a = Math.min(1, over / 22) * Math.PI / 2, fall = Math.max(0, over - 22);
        p.setXYZ(i, bx + 3 + Math.min(u, half - 16) + Math.sin(a) * 20 + (fall > 0 ? Math.sin(v * 46) * Math.min(4, fall * 0.12) : 0), B.y + 38 + (over ? 0 : bump) - (1 - Math.cos(a)) * 18 - fall, z);
      }
      q.computeVertexNormals();
      mesh(q, new THREE.MeshStandardMaterial({ map: qt, roughness: 1, side: THREE.DoubleSide }));
      mesh(ball(52, 1.55, 0.36, 0.72, 28, 16), flat(0xf8f4ec, { roughness: 1 }), bx, B.y + 48, B.z0 + 62);
      mesh(T.rabbit(), plush, bx + 58, B.y + 42, B.z0 + 122, 1.15).scale.setScalar(0.95);
      casters.push({ pts: rect(bx, bz, w, d), y0: B.y, y1: B.y + 36 }); dims.push({ pts: rect(bx, bz, w - 14, d - 30), k: 0.92, blur: 13 });
    }

    // --- the desk and its chair, legs like towers --------------------------------------------------
    {
      const K = DESK, w = K.x1 - K.x0, d = K.z1 - K.z0, dx = (K.x0 + K.x1) / 2, dz = (K.z0 + K.z1) / 2, g = [], C = 0xc48a50, C2 = 0x3a86c0;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = dx + sx * (w / 2 - 10), z = dz + sz * (d / 2 - 10); g.push(part(rbox(17, K.y, 17, 2), C, x, K.y / 2, z), part(rbox(20, 6, 20, 2), C2, x, 3, z)); shadeBox(x, z, 17, 17, 0, K.y); }
      g.push(part(rbox(w + 8, 10, d + 8, 3), C, dx, K.y + 4, dz), part(rbox(w - 30, 20, 5, 1), C, dx, K.y - 11, K.z0 + 10), part(rbox(w - 30, 20, 5, 1), C, dx, K.y - 11, K.z1 - 10), part(rbox(5, 20, d - 30, 1), C, K.x1 - 10, K.y - 11, dz));
      for (const k of [0, 1]) g.push(part(rbox(5, 24, d / 2 - 18, 1.2), C2, K.x0 + 8, K.y - 13, dz + (k - 0.5) * (d / 2 - 10)), part(ball(5), COL.yellow, K.x0 + 3, K.y - 13, dz + (k - 0.5) * (d / 2 - 10)));
      casters.push({ pts: rect(dx, dz, w + 8, d + 8), y0: K.y, y1: K.y + 8 }); dims.push({ pts: rect(dx, dz, w, d), k: 0.3, blur: 40 });
      // on it: a lamp leaning out, pots of pencils, a globe, a pile of books
      const top = K.y + 9;
      g.push(part(rod(26, 22, 6, 24), COL.red, dx + 40, top + 3, dz - 120), limb([dx + 40, top + 4, dz - 120], [dx + 62, top + 92, dz - 120], 2.6, 0xb8bcc4), limb([dx + 62, top + 92, dz - 120], [dx - 18, top + 142, dz - 118], 2.6, 0xb8bcc4), part(ball(6), COL.red, dx + 62, top + 92, dz - 120), part(new THREE.ConeGeometry(27, 36, 24, 1, true), COL.red, dx - 30, top + 134, dz - 118, 0, 0, -0.5));
      g.push(part(rod(15, 17, 40, 20), COL.green, dx - 66, top + 20, dz + 60)); for (let k = 0; k < 7; k++) g.push(part(rod(1.9, 1.9, 58, 6), HUES6[k % 6], dx - 66 + Math.cos(k) * 7, top + 44 + (k % 3) * 4, dz + 60 + Math.sin(k) * 7, Math.sin(k) * 0.16, 0, -Math.cos(k) * 0.16));
      for (const [k, bw] of [[0, 78], [1, 70], [2, 74], [3, 58]].entries()) g.push(T.book(bw[1], 9, 56, HUES6[(k * 2 + 1) % 6]).rotateY(k * 0.22 - 0.2).translate(dx + 20, top + k * 9, dz + 128));
      mesh(merge(g), wood);
      const globe = merge([part(ball(27, 1, 1, 1, 28, 18), 0x3a8ad0, 0, 44, 0), ...[[0.3, 0.4, 13], [1.6, 0.1, 15], [2.7, 0.5, 11], [3.9, -0.3, 14], [5.1, 0.2, 12], [5.8, -0.6, 9]].map(([a, b, r]) => part(ball(r, 1, 1, 0.22, 10, 8), 0x5cb05a, 0, 0, 26.2, 0, 0, 0).rotateX(-b).rotateY(a).translate(0, 44, 0)), part(rod(18, 14, 5, 20), COL.brown, 0, 2.5, 0), part(new THREE.TorusGeometry(31, 1.6, 8, 30, Math.PI), 0xd8a83a, 0, 44, 0, 0, 0, -Math.PI / 2 - 0.4), part(rod(2, 2, 14), 0xd8a83a, 0, 10, 0)]);
      mesh(globe, plastic, dx + 40, top, dz + 20, 0, scene, false);
      // the chair, pushed back from the desk
      const c = [], S = { x: 372, z: -66, w: 92, y: 92 };
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = S.x + sx * 38, z = S.z + sz * 38; c.push(part(rod(4.2, 6, S.y, 12), C2, x, S.y / 2, z)); shadeRound(x, z, 5, 0, S.y); }
      c.push(part(rbox(S.w, 8, S.w, 3), C, S.x, S.y + 2, S.z), ...[-1, 1].map((s) => part(rod(4.6, 3.6, 104, 12), C2, S.x - 40, S.y + 54, S.z + s * 38)), ...[0, 1, 2].map((k) => part(rbox(5, 15, 78, 2), C, S.x - 40, S.y + 40 + k * 28, S.z)), ...[-1, 1].map((s) => part(rod(2.2, 2.2, 74, 8), C2, S.x, 40, S.z + s * 38, 0, 0, Math.PI / 2)));
      shadeBox(S.x, S.z, S.w, S.w, S.y, S.y + 6); shadeBox(S.x - 40, S.z, 6, 80, S.y, S.y + 104);
      mesh(merge(c), wood);
    }

    // --- along the walls: a bookcase, a toy chest, a radiator, sockets, pictures, a clock -----------
    {
      const g = [], X = 396, w = 330, hS = 344, C = 0xf0e8d8, spines = [];
      g.push(...[-1, 1].map((s) => part(rbox(9, hS, 46, 1.5), C, X + s * w / 2, hS / 2, z1 - 24)), part(new THREE.BoxGeometry(w, hS, 3), 0xd8ccb4, X, hS / 2, z1 - 3));
      for (let k = 0; k <= 4; k++) {
        const y = 6 + k * 84; g.push(part(rbox(w, 8, 46, 1.2), C, X, y, z1 - 24));
        if (k < 4) for (let x = X - w / 2 + 12; x < X + w / 2 - 14;) { if (rand() < 0.12) { x += 26; continue; } const t = 7 + rand() * 9, bh = 48 + rand() * 24; spines.push({ x: x + t / 2, y: y + 4 + bh / 2, z: z1 - 26, sx: t - 0.6, sy: bh, sz: 34, rz: rand() < 0.12 ? 0.14 : 0, color: HUES6[Math.floor(rand() * 6)] }); x += t; }
      }
      mesh(merge(g), wood, 0, 0, 0, 0, scene, false);
      scene.add(instanced(new THREE.BoxGeometry(1, 1, 1), flat(0xffffff, { roughness: 0.7 }), spines, { cast: false }));
      const covers = [0, 3].map((k) => new THREE.MeshStandardMaterial({ map: T.bookCover(k), roughness: 0.6 })); // two books facing out
      covers.forEach((m, k) => mesh(new THREE.PlaneGeometry(54, 68), m, X - 70 + k * 150, 128 + k * 84, z1 - 46.5, Math.PI, scene, false));
      casters.push({ pts: rect(X, z1 - 24, w, 46), y0: 0, y1: hS });
    }
    mesh(merge([part(rbox(170, 74, 74, 4), 0x4a9ac8, 0, 37, 0), part(rbox(176, 13, 80, 4), COL.yellow, 0, 80, 0), ...[-1, 1].map((s) => part(rbox(8, 76, 78, 2), 0x2f6aa0, s * 62, 38, 0)), part(rbox(20, 15, 4, 2), 0xd8a83a, 0, 70, 39), ...[0, 1, 2, 3].map((k) => part(ball(9 + k * 2), HUES6[k], -50 + k * 34, 92, (k % 2) * 14 - 8))]), plastic, 560, 0, -462, 0, scene, false);
    shadeBox(560, -462, 176, 80, 0, 86);
    { // the radiator under the window
      const g = []; for (let k = 0; k < 24; k++) g.push(rbox(11, 76, 13, 3, 1).translate(-184 + k * 16, 50, 0)); g.push(rod(3, 3, 390).rotateZ(Math.PI / 2).translate(0, 20, 0), rod(3, 3, 390).rotateZ(Math.PI / 2).translate(0, 80, 0));
      mesh(merge(g), white, -62, 0, z0 + 14, 0, scene, false);
    }
    for (const [x, z, ry] of [[-300, z1 - 6, Math.PI], [262, z0 + 6, 0], [x1 - 6, 300, -Math.PI / 2]]) mesh(merge([part(rbox(34, 34, 3, 1.4), 0xf8f4ea, 0, 44, 0), part(rod(12, 12, 1, 24), 0xe0dacb, 0, 44, 1.6, Math.PI / 2), ...[-5, 5].map((k) => part(rod(1.8, 1.8, 1, 12), 0x30323a, k, 44, 2.2, Math.PI / 2))]), plastic, x, 0, z, ry, scene, false);
    const art = [0, 1, 2].map((k) => new THREE.MeshStandardMaterial({ map: T.crayonDrawing(k, rand), roughness: 0.95 }));
    for (const [k, x, y, z, ry, s] of [[1, x0 + 3, 262, 372, Math.PI / 2, 1.05], [2, x0 + 3, 250, -300, Math.PI / 2, 1], [0, -300, 220, z1 - 3, Math.PI, 1.15], [2, 200, 250, z1 - 3, Math.PI, 0.8], [1, 420, 260, z0 + 3, 0, 1.2], [0, x1 - 3, 262, 330, -Math.PI / 2, 1]]) { const m = mesh(new THREE.PlaneGeometry(144, 102), art[k], x, y, z, ry, scene, false); m.scale.setScalar(s); m.rotation.z = (k - 1) * 0.07; }
    const clock = new THREE.Group(); // it ticks (toyroomLife)
    mesh(merge([part(rod(46, 46, 6, 40), COL.red, 0, 0, 0, Math.PI / 2), part(rod(40, 40, 1, 40), 0xfbf6e8, 0, 0, 3.4, Math.PI / 2), ...Array.from({ length: 12 }, (_, k) => part(rbox(k % 3 ? 2 : 4, k % 3 ? 6 : 9, 1, 0.4, 1), 0x30323a, Math.sin(k * 0.5236) * 33, Math.cos(k * 0.5236) * 33, 4.2, 0, 0, -k * 0.5236))]), plastic, 0, 0, 0, 0, clock, false);
    clock.position.set(x1 - 5, 292, -20); clock.rotation.y = -Math.PI / 2; scene.add(clock);

    // --- toys lying about -------------------------------------------------------------------------------
    const bricks = [[4, 2], [2, 2], [1, 2]].map(([a, b]) => ({ a, b, geo: T.brick(a, b), list: [] }));
    const lay = (k, x, y, z, ry, color) => bricks[k].list.push({ x, y, z, ry, color });
    const reserved = []; // [x, z, r]: taken by something big
    const free = (x, z, r) => x > x0 + r + 6 && x < x1 - r - 6 && z > z0 + r + 12 && z < z1 - r - 12 && clear(x, z, r) && !reserved.some(([a, b, q]) => Math.hypot(a - x, b - z) < q + r);
    const hold = (x, z, r) => reserved.push([x, z, r]);
    hold(CAT.x, CAT.z, 78); hold(-168, -150, 78); hold(385, -215, 52); hold(372, -66, 62); hold(-555, 452, 62); hold(396, 488, 60); hold(560, -462, 100); hold(BED.x0 + 131, 70, 0);
    // (and what moves about: the beach ball's lane, the spinning top, the robot's feet, the drummers, the night-light)
    for (let x = -30; x > -410; x -= 30) hold(x, -272, 28); hold(132, 28, 48); hold(-556, -372, 44); hold(48, 334, 34);
    for (let s = 176; s < 342; s += 12) for (const sd of [-1, 1]) { const p = track.pointAt(s, sd * (hw + 9)); hold(p.x, p.z, 10); }
    const line = filleted([[545, 66], [385, 66], [300, 225], [155.6, 300], [155.6, 425], [-530, 425], [-530, -425], [545, -425]], [40, 55, 55, 40, 45, 60, 60, 60], () => 0, 14).map(([x, , z]) => [x, z]);
    const railD = (x, z) => { let d = 1e9; for (let i = 0; i < line.length; i++) { const [ax, az] = line[i], [bx, bz] = line[(i + 1) % line.length], ex = bx - ax, ez = bz - az, f = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))); d = Math.min(d, Math.hypot(x - ax - ex * f, z - az - ez * f)); } return d; };
    const place = (x, z, r) => free(x, z, r) && railD(x, z) > r + 7;

    // a town of building blocks left of the start straight, a castle right of the first corner
    const tower = (x, z, n, k = 0, hue = null) => { const b = bricks[k]; for (let j = 0; j < n; j++) lay(k, x, j * T.BRICK.h, z, (j % 2 && b.a === b.b ? Math.PI / 2 : 0) + (k ? 0 : (j % 2) * Math.PI * (rand() < 0.5 ? 1 : 0)), hue ?? HUES6[Math.floor(rand() * 6)]); shadeBox(x, z, b.a * 6, b.b * 6, 0, n * T.BRICK.h); hold(x, z, Math.max(b.a, b.b) * 3.3); };
    for (let k = 0; k < 90 && bricks[0].list.length + bricks[1].list.length < 250; k++) { const x = -34 - rand() * 96, z = -232 + rand() * 250, q = rand() < 0.6 ? 0 : 1; if (place(x, z, 16)) tower(x, z, 2 + Math.floor(rand() * rand() * 13), q); }
    {
      const X = 140, Z = -232, wall = (dx, dz, n, along) => { for (let j = 0; j < n; j++) for (const o of [-12, 12]) lay(0, X + dx + (along ? 0 : o), j * T.BRICK.h, Z + dz + (along ? o : 0), along ? Math.PI / 2 : 0, j % 2 ? 0xd8d2c4 : 0xb8b4ac); };
      wall(0, -30, 4, false); wall(-36, 0, 4, true); wall(36, 0, 4, true);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { for (let j = 0; j < 9; j++) lay(1, X + sx * 36, j * T.BRICK.h, Z + sz * 30, 0, j > 7 ? COL.blue : 0xc8c4ba); }
      for (const o of [-18, 18]) for (let j = 0; j < 5; j++) lay(1, X + o, j * T.BRICK.h, Z + 30, 0, COL.red); lay(0, X - 6, 5 * T.BRICK.h, Z + 30, 0, COL.yellow); lay(0, X + 12, 5 * T.BRICK.h, Z + 30, 0, COL.yellow);
      shadeBox(X, Z, 84, 72, 0, 30); for (const sx of [-1, 1]) for (const sz of [-1, 1]) shadeBox(X + sx * 36, Z + sz * 30, 12, 12, 0, 66); hold(X, Z, 58);
      for (const sx of [-1, 1]) mesh(merge([part(new THREE.ConeGeometry(10, 18, 16), COL.red, 0, 9, 0), part(rod(0.5, 0.5, 14, 6), 0xf0f0f0, 0, 24, 0), part(new THREE.BoxGeometry(9, 5, 0.4), COL.yellow, 4.6, 28, 0)]), plastic, X + sx * 36, 9 * T.BRICK.h, Z + 30);
    }
    // the odd brick lying about, hazards for bare feet
    for (let k = 0; k < Math.round(90 * density); k++) { const x = x0 + 20 + rand() * (W - 40), z = z0 + 20 + rand() * (D - 40), q = Math.floor(rand() * 3); if (place(x, z, 13)) { lay(q, x, 0, z, rand() * 6.28, HUES6[Math.floor(rand() * 6)]); if (rand() < 0.25) lay(1, x, T.BRICK.h, z, rand() * 6.28, HUES6[Math.floor(rand() * 6)]); } }

    // wooden alphabet blocks in heaps
    {
      const s = 17, geo = rbox(s, s, s, 1.1), uv = geo.attributes.uv, n = geo.attributes.normal, mats = T.letters(), list = Array.from({ length: 4 }, () => []);
      const geos = list.map((_, q) => { const g = geo.clone(), u = g.attributes.uv; for (let i = 0; i < u.count; i++) { const side = Math.abs(n.getX(i)) > 0.6 ? 0 : Math.abs(n.getY(i)) > 0.6 ? 1 : 2, k = (q * 5 + side * 3) % 16; u.setXY(i, ((k % 4) + uv.getX(i)) / 4, (3 - Math.floor(k / 4) + uv.getY(i)) / 4); } return g; });
      const heap = (x, z) => { if (!place(x, z, 26)) return; hold(x, z, 26); const a = rand() * 6; for (const [dx, y, dz, r] of [[-9.5, 0, 0, 0.1], [9.8, 0, 2, -0.2], [0, 17, 1, 0.3], [4, 0, 19, 0.7]]) list[Math.floor(rand() * 4)].push({ x: x + dx * Math.cos(a) + dz * Math.sin(a), y: y + 8.5, z: z - dx * Math.sin(a) + dz * Math.cos(a), ry: a + r }); shadeBox(x, z, 34, 20, 0, 17, a); };
      for (const [x, z] of [[86, -96], [150, 178], [-20, 92], [-24, 300], [-330, 300], [360, 150], [420, -330], [556, 260], [-60, -270], [-400, -440], [560, 440], [200, -40], [-280, 60], [100, 306], [-300, -400], [350, 420]]) heap(x, z);
      const mat = new THREE.MeshStandardMaterial({ map: mats, roughness: 0.62 });
      geos.forEach((g, i) => { if (list[i].length) scene.add(instanced(g, mat, list[i], { receive: true })); });
    }
    // crayons like felled trees, pencils, marbles, buttons, crumpled paper
    {
      const cr = [], pe = [], mb = [], bt = [];
      const spots = [[-220, 396], [-150, 392], [30, 402], [330, 404], [430, 402], [-390, 400], [-300, -388], [-60, -384], [100, -388], [250, -400], [430, -390], [150, 110], [330, -170], [-262, 150], [-60, 170], [-270, -40], [400, 160], [600, -100], [600, 120], [-400, -250], [-300, -262]];
      for (const [x, z] of spots) for (let q = 0; q < 3; q++) { const X = x + (rand() - 0.5) * 60, Z = z + (rand() - 0.5) * 24; if (place(X, Z, 13)) { cr.push({ x: X, y: 0, z: Z, ry: z > 380 || z < -380 ? Math.PI / 2 + (rand() - 0.5) * 0.7 : rand() * 6.28, color: HUES6[(q + cr.length) % 6] }); hold(X, Z, 6); } }
      for (let k = 0; k < 70; k++) { const x = x0 + 30 + rand() * (W - 60), z = z0 + 30 + rand() * (D - 60); if (k % 3 && place(x, z, 5)) mb.push({ x, y: 3.4, z, s: 3.4, color: [0x7ad0f0, 0xf09ac0, 0xa0e090, 0xf0d060, 0xb090f0][k % 5] }); else if (place(x, z, 24) && k % 3 === 0 && k < 50) { pe.push({ x, y: 0, z, ry: rand() * 6.28 }); hold(x, z, 14); } else if (place(x, z, 8)) bt.push({ x, y: 0, z, ry: rand() * 6, color: HUES6[k % 6] }); }
      scene.add(instanced(T.crayon(), V({ roughness: 0.6 }), cr, { receive: true }), instanced(T.pencil(0xf2b82a), plastic, pe, { receive: true }));
      scene.add(instanced(ball(1, 1, 1, 1, 14, 10), flat(0xffffff, { roughness: 0.08, metalness: 0.1 }), mb));
      const but = new THREE.Shape(); but.absarc(0, 0, 7, 0, 6.2832); for (const [a, b] of [[-2, -2], [2, -2], [2, 2], [-2, 2]]) { const q = new THREE.Path(); q.absarc(a, b, 1, 0, 6.2832); but.holes.push(q); }
      scene.add(instanced(new THREE.ExtrudeGeometry(but, { depth: 1.4, bevelSize: 0.5, bevelThickness: 0.4, bevelSegments: 2, curveSegments: 12 }).rotateX(-Math.PI / 2), flat(0xffffff, { roughness: 0.4 }), bt, { receive: true }));
      const balls = []; for (let k = 0; k < 6; k++) balls.push({ x: 598 + (rand() - 0.5) * 60, y: 7, z: -300 + (rand() - 0.5) * 60, s: 7 + rand() * 3, rx: rand() * 6, ry: rand() * 6 });
      const crumple = new THREE.IcosahedronGeometry(1, 3), cp = crumple.attributes.position; for (let i = 0; i < cp.count; i++) { const x = cp.getX(i), y = cp.getY(i), z = cp.getZ(i), f = 0.86 + 0.2 * Math.abs(Math.sin(x * 7 + y * 5) * Math.cos(z * 6 - y * 4)); cp.setXYZ(i, x * f, y * f, z * f); } crumple.computeVertexNormals();
      scene.add(instanced(crumple, flat(0xf6f2e6, { flatShading: true, roughness: 0.9 }), balls));
      mesh(new THREE.CylinderGeometry(32, 25, 70, 28, 1, true), flat(0x5aa0a8, { side: THREE.DoubleSide, roughness: 0.4 }), 604, 35, -236); shadeRound(604, -236, 30, 0, 70);
    }
    // drawings and picture books on the floor
    for (const [k, x, z, ry] of [[1, -330, -440, 0.3], [0, 320, -420, -0.2], [2, -90, 470, 0.15], [0, 20, 470, -0.25], [1, 590, 340, 1.2]]) { const m = mesh(new THREE.PlaneGeometry(76, 54).rotateX(-Math.PI / 2), art[k], x, 0.16, z, ry, scene, false); m.material.polygonOffset = true; }
    [[2, 95, 470, 0.4], [4, 330, 60, 0.5], [5, -290, -230, -0.3], [1, 570, -350, 0.2]].forEach(([k, x, z, ry]) => {
      if (!place(x, z, 36)) return;
      mesh(T.book(50, 7, 62, [0x2f6ab8, 0x3a2f6e, 0xe8543a, 0xf0a02a, 0x1f3a5e, 0x3f9a5a][k]), paper, x, 0, z, ry); hold(x, z, 34); shadeBox(x, z, 56, 62, 0, 7, ry);
      mesh(new THREE.PlaneGeometry(49, 61).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: T.bookCover(k), roughness: 0.5 }), x, 7.06, z, ry, scene, false);
    });

    // --- the pile of picture books the road climbs, a gap in it for the railway ------------------------
    {
      const S = LAYOUT_SCALE, t = 2.15, j = jumps[0], z = BOOKS.z * S, lip = track.pointAt(j.sLip, 0).x, land = track.pointAt(j.sLand, 0).x, g = [], xs = (up, y) => { const [a, b] = up ? [0, lip] : [land, BOOKS.down[1] * S]; for (let q = 0; q <= 200; q++) { const x = up ? a + ((b - a) * q) / 200 : b - ((b - a) * q) / 200; if (track.project(x, z).y - 0.35 >= y) return x; } return null; };
      for (let k = 0; (k + 1) * t < BOOKS.h + 0.9; k++) for (const up of [true, false]) {
        const e = xs(up, (k + 1) * t); if (e === null) continue;
        const a = up ? e : land + 0.4 + (k % 2) * 2, b = up ? lip - 0.4 - (k % 2) * 2 : e; if (b - a < 12) continue;
        const w = 33 + ((k * 7) % 4) * 2.4, bk = T.book(w, t, b - a, [COL.blue, COL.red, COL.green, COL.purple, COL.yellow][(k + (up ? 0 : 2)) % 5]).rotateY(Math.PI / 2);
        g.push(bk.translate((a + b) / 2, k * t, z + ((k * 5) % 3) - 1));
      }
      mesh(merge(g), paper);
      shadeBox((60 + lip) / 2, z, lip - 60, 34, 0, 8); shadeBox((land + 250) / 2, z, 250 - land, 34, 0, 8);
    }

    // --- the wooden railway round the room ----------------------------------------------------------------
    const crossY = (x, z) => { const c = crossings[0]; if (!c) return 0; const p = track.pointAt(c.s, 0); return Math.max(0, 1 - Math.max(0, Math.hypot(x - p.x, z - p.z) - 13) / 26); };
    {
      const pos = [], uv = [], idx = [], n = line.length; let along = 0;
      for (let i = 0; i <= n; i++) {
        const [x, z] = line[i % n], [ax, az] = line[(i - 1 + n) % n], [bx, bz] = line[(i + 1) % n], l = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / l, nz = (bx - ax) / l, y = 0.62 + crossY(x, z) * 0.33;
        if (i) along += Math.hypot(x - line[i - 1][0], z - line[i - 1][1]);
        [[-5.2, -0.4], [-4.6, y], [4.6, y], [5.2, -0.4]].forEach(([o, h], k) => { pos.push(x + nx * o, h, z + nz * o); uv.push([0, 0.06, 0.94, 1][k], along / 40); });
        if (i < n) for (let k = 0; k < 3; k++) { const a = i * 4 + k; idx.push(a, a + 1, a + 4, a + 1, a + 5, a + 4); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const c = document.createElement('canvas'); c.width = 128; c.height = 512; const q = c.getContext('2d');
      q.fillStyle = '#e2b67c'; q.fillRect(0, 0, 128, 512); for (let k = 0; k < 40; k++) { q.fillStyle = `rgba(130,80,36,${0.06 + rand() * 0.1})`; q.fillRect(rand() * 128, 0, 1 + rand() * 2, 512); }
      for (const x of [30, 90]) { q.fillStyle = '#8a5a2e'; q.fillRect(x, 0, 9, 512); q.fillStyle = '#f4d29c'; q.fillRect(x + 9, 0, 2, 512); } q.fillStyle = 'rgba(70,40,18,0.8)'; q.fillRect(0, 0, 128, 4); q.beginPath(); q.arc(64, 14, 9, 0, 6.3); q.fill();
      const tx = new THREE.CanvasTexture(c); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
      mesh(g, new THREE.MeshStandardMaterial({ map: tx, roughness: 0.6, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 0, 0, 0, 0, scene, false);
    }

    // --- the cardboard box: open flaps at both ends, printing on its sides -----------------------------------
    {
      const bx = tunnels.find((t) => t.style === 'cardboard'), st = TUNNEL_STYLES.cardboard, wOut = hw + st.width + 3, card = flat(0xc0905c, { roughness: 1, side: THREE.DoubleSide }), print = new THREE.MeshStandardMaterial({ map: T.boxPrint(['THIS WAY UP', 'PROBABLY']), roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 });
      if (bx) {
        for (const [s, dir] of [[bx.a, -1], [bx.b, 1]]) {
          const p = track.pointAt(s, 0), g = new THREE.Group();
          const flap = (w, h, x, y, rx, ry) => { const f = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.7).translate(0, h / 2, 0), card); f.position.set(x, y, 0); f.rotation.order = 'YXZ'; f.rotation.set(rx, ry, 0); f.castShadow = f.receiveShadow = true; g.add(f); return f; };
          flap(wOut * 2, 13, 0, st.top - p.y, dir * 0.95, 0); // the lid, propped up over the road
          for (const sd of [-1, 1]) { const f = new THREE.Mesh(new THREE.BoxGeometry(12, st.top, 0.7).translate(sd * 6, st.top / 2, 0), card); f.position.set(sd * wOut, -p.y, 0); f.rotation.y = -sd * dir * 0.7; f.castShadow = f.receiveShadow = true; g.add(f); }
          g.position.set(p.x, p.y, p.z); g.rotation.y = p.heading; scene.add(g);
        }
        for (const sd of [-1, 1]) { const m = track.pointAt((bx.a + bx.b) / 2, sd * (wOut + 0.9)); mesh(new THREE.PlaneGeometry(26, 9.5), print, m.x, 6.6, m.z, m.heading + (sd > 0 ? -Math.PI / 2 : Math.PI / 2), scene, false); }
        const m = track.pointAt((bx.a + bx.b) / 2, 0); casters.push({ pts: rect(m.x, m.z, wOut * 2, bx.b - bx.a - 6, m.heading), y0: 0, y1: 13 });
      }
    }

    // --- the doll's house, cut open toward the start straight -----------------------------------------------------
    {
      const g = new THREE.Group(), w = 122, h = 96, d = 50, R = T.dollRooms(), C = 0xf6e2c8;
      const roofC = 0xc84a5a, f = [part(new THREE.BoxGeometry(w, h, 3), C, 0, h / 2, -d / 2), ...[-1, 1].map((s) => part(new THREE.BoxGeometry(3, h, d), C, s * w / 2, h / 2, 0)), part(rbox(w + 14, 5, d + 12, 1.4), 0x7ab06a, 0, 2, 0)];
      for (let k = 0; k <= 3; k++) f.push(part(new THREE.BoxGeometry(w, 2.6, d), k === 3 ? C : 0xa87848, 0, 4 + (k * (h - 5)) / 3, 0)); for (const s of [-1, 1]) f.push(part(new THREE.BoxGeometry(2.4, h, d - 6), C, s * w / 6, h / 2, -2));
      for (const s of [-1, 1]) f.push(part(rbox(76, 4, d + 14, 1.2), roofC, s * 32, h + 22, 0, 0, 0, -s * 0.62)); f.push(part(rbox(13, 34, 13, 1.2), 0xb85a42, 34, h + 36, -8), part(rbox(16, 4, 16, 1), C, 34, h + 54, -8));
      const tri = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, 43)]); f.push(part(new THREE.ExtrudeGeometry(tri, { depth: 2, bevelEnabled: false }), C, 0, h, -d / 2)); f.push(part(rod(7, 7, 3, 20), 0x8ac8e8, 0, h + 16, -d / 2 + 3, Math.PI / 2));
      for (let k = 0; k < 9; k++) { const X = (k % 3 - 1) * 40.6, Y = 6 + Math.floor(k / 3) * 30.4; f.push(part(rbox(12, 6, 9, 1.4, 1), HUES6[k % 6], X - 7, Y + 3, 8), part(rod(0.7, 0.7, 11, 6), 0x7a5030, X + 11, Y + 5.6, 10), part(new THREE.ConeGeometry(4, 5, 12, 1, true), COL.yellow, X + 11, Y + 13, 10)); }
      mesh(merge(f), V({ roughness: 0.6, side: THREE.DoubleSide }), 0, 0, 0, 0, g);
      mesh(new THREE.PlaneGeometry(w - 3, h - 4), lit(new THREE.MeshStandardMaterial({ map: R.map, emissiveMap: R.emissive, emissive: 0xffffff, emissiveIntensity: 0.25, roughness: 0.9 }), 0.25, 1.9), 0, h / 2 + 1, -d / 2 + 2, 0, g, false);
      g.position.set(-168, 0, -150); g.rotation.y = 1.05; scene.add(g); shadeBox(-168, -150, w, d, 0, h + 26, 1.05);
    }

    // --- under the bed: dust bunnies, a sock, a torch somebody lost, eyes in the dark (toyroomLife) ----------------
    {
      const fluff = new THREE.IcosahedronGeometry(1, 3), p = fluff.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = 0.8 + 0.34 * Math.abs(Math.sin(x * 23 + z * 17) * Math.cos(y * 21 - x * 13)); p.setXYZ(i, x * f, y * f * 0.8, z * f); fluff.attributes.normal.setXYZ(i, x, y, z); }
      const hairs = []; for (let k = 0; k < 420; k++) { const a = rand() * 6.28, b = Math.acos(rand() * 1.7 - 0.7), v = new THREE.Vector3(Math.sin(b) * Math.cos(a), Math.cos(b) * 0.8, Math.sin(b) * Math.sin(a)); hairs.push(new THREE.CircleGeometry(0.12 + rand() * 0.1, 3).scale(0.4, 0.75, 1).rotateZ((rand() - 0.5) * 2.8).rotateY(rand() * 6).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().normalize())).translate(v.x * 0.94, v.y * 0.94, v.z * 0.94)); }
      const wool = merge([fluff, ...hairs].map((q) => colored(q, 0xffffff)));
      const list = [], eyes = []; for (let k = 0; k < 26; k++) { const x = BED.x0 + 20 + rand() * 230, z = BED.z0 + 20 + rand() * 320, s = 4 + rand() * 7; if (!place(x, z, s)) continue; list.push({ x, y: s * 0.6, z, s, ry: rand() * 6 }); if (k % 3 === 0) { const a = Math.atan2(-468 - x, 40); for (const q of [-1, 1]) eyes.push({ x: x + Math.sin(a) * s * 0.8 + Math.cos(a) * q * s * 0.28, y: s * 0.95, z: z + Math.cos(a) * s * 0.8 - Math.sin(a) * q * s * 0.28, s: s * 0.13 }); } }
      scene.add(instanced(wool, flat(0x8d8694, { roughness: 1, side: THREE.DoubleSide }), list), instanced(ball(1, 1, 1, 1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), eyes, { cast: false }));
      const sock = new THREE.CatmullRomCurve3([[0, 7, -34], [2, 7, -8], [4, 7, 12], [14, 6, 24], [30, 5, 26]].map(([x, y, z]) => new THREE.Vector3(x, y, z))), sg = new THREE.TubeGeometry(sock, 48, 8, 14).toNonIndexed(), sp = sg.attributes.position, sc = new Float32Array(sp.count * 3), c = new THREE.Color();
      for (let i = 0; i < sp.count; i += 3) { const k = Math.floor((i / sp.count) * 14); c.set(k > 12 ? COL.red : k % 2 ? 0xf4efe2 : COL.red); for (let q = 0; q < 3; q++) sc.set([c.r, c.g, c.b], (i + q) * 3); } sg.setAttribute('color', new THREE.BufferAttribute(sc, 3)); sg.scale(1, 0.72, 1);
      mesh(merge([sg, part(ball(8.2, 1, 0.72, 1), COL.red, 30, 3.6, 26)]), plush, -412, 0, 150, 0.5);
      // the torch: its beam lies across the road
      const L = { x: -404, z: -30, a: -Math.PI / 2 - 0.32 };
      mesh(merge([part(rod(5, 5, 34, 18), COL.blue, 0, 5.4, -10, Math.PI / 2), part(rod(5.2, 8.4, 9, 18), 0x30323a, 0, 6.4, 11, Math.PI / 2), part(rbox(3, 1.6, 6, 0.6, 1), COL.red, 0, 10.6, -6)]), plastic, L.x, 0, L.z, L.a);
      mesh(new THREE.CircleGeometry(7.4, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff0c0).multiplyScalar(4) }), L.x + Math.sin(L.a) * 15.8, 6.4, L.z + Math.cos(L.a) * 15.8, L.a, scene, false);
      const cone = new THREE.CylinderGeometry(34, 7, 150, 28, 1, true).rotateX(Math.PI / 2).translate(0, 0, 75);
      const cm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: 'varying float vL; varying vec3 vN, vV; void main() { vL = position.z / 150.0; vec4 m = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = m.xyz; gl_Position = projectionMatrix * m; }', fragmentShader: 'varying float vL; varying vec3 vN, vV; void main() { float e = abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(vec3(1.0, 0.88, 0.6) * 0.15 * e * e * pow(1.0 - vL, 1.4) * smoothstep(12.0, 60.0, length(vV)), 1.0); }' });
      mesh(cone, cm, L.x + Math.sin(L.a) * 16, 6.4, L.z + Math.cos(L.a) * 16, L.a, scene, false).renderOrder = 4;
      const pool = mesh(new THREE.PlaneGeometry(56, 150).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: radialTexture('rgba(255,226,160,0.15)', 'rgba(255,200,120,0)'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), L.x + Math.sin(L.a) * 66, 1.02, L.z + Math.cos(L.a) * 66, L.a, scene, false); pool.renderOrder = 3;
    }

    // --- plush mountains: the teddy in the corner -----------------------------------------------------------------------
    const bear = T.teddy(), teddy = new THREE.Group();
    mesh(bear.body, plush, 0, 0, 0, 0, teddy);
    const teddyHead = mesh(bear.head, plush, 0, 72, 2, 0, teddy), teddyArm = mesh(bear.arm, plush, 27, 58, 4, 0, teddy);
    teddy.position.set(-552, 0, 456); teddy.rotation.y = 2.5; scene.add(teddy); shadeRound(-552, 456, 40, 0, 70); shadeRound(-552, 456, 26, 70, 125);

    // glow-in-the-dark edges and dashes on the road: only seen once the light is out
    const phosphor = lit(new THREE.MeshBasicMaterial({ color: 0x8affb0, transparent: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 0, 1.25);
    {
      const pos = [], idx = [], P = {}, off = (s) => rails.some((r) => r.inSpan(s)) || jumps.some((j) => j.near(s, 4)) || crossings.some((c) => Math.abs(track.deltaS(c.s, s)) < 9);
      const quad = (s0, s1, a, b) => { const n = pos.length / 3; for (const s of [s0, s1]) for (const l of [a, b]) { track.pointAt(s, l, P); pos.push(P.x, P.y + 0.03, P.z); } idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); };
      for (let s = 0; s < track.length - 2; s += 4) { if (off(s) || off(s + 4)) continue; for (const e of [-1, 1]) quad(s, s + 4, e * (hw - 0.95), e * (hw - 0.6)); }
      for (let s = 2.8; s < track.length - 8; s += 10) if (!off(s) && !off(s + 4.4)) for (const e of [-hw / 3, hw / 3]) quad(s, s + 4.4, e - 0.13, e + 0.13); // (over the painted dashes)
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      phosphor.side = THREE.DoubleSide; mesh(g, phosphor, 0, 0, 0, 0, scene, false).renderOrder = 1;
    }

    // --- everything that moves, and the final lap ----------------------------------------------------------------------------
    const life = toyroomLife({
      scene, track, rand, density, shortcut, crossings, line, mesh, lit, glows, mats: { plastic, wood, tin, plush, paper, flat, V }, shadeBox, shadeRound, lay, hold, place, railD, crossY,
      cat: CAT, sill: { y: WINDOW.y0 - 16, z: z0 + 30, x: (WINDOW.x0 + WINDOW.x1) / 2 }, clock, curtains, beamMat, teddy: { head: teddyHead, arm: teddyArm }, phosphor, bed: BED,
    });
    for (const b of bricks) if (b.list.length) scene.add(instanced(b.geo, flat(0xffffff, { roughness: 0.32 }), b.list, { receive: true }));

    // the floor's light and shade, over the floor and the rug, and once more over the road
    const shade = floorLight(casters, dims);
    mesh(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2), shade, cx, 0.36, cz, 0, scene, false).renderOrder = -2;
    {
      const pos = [], idx = [], P = {}, n = Math.floor(track.length / 4);
      for (let k = 0; k <= n; k++) { const s = (k * track.length) / n; for (const l of [-hw - 2, hw + 2]) { track.pointAt(s, l, P); pos.push(P.x, P.y + 0.02, P.z); } const hole = jumps.some((j) => j.near(s, 2)) || rails.some((r) => r.inSpan(s, 4)); if (k < n && !hole) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
      const m = shade.clone(); m.uniforms = shade.uniforms; m.side = THREE.DoubleSide; mesh(g, m, 0, 0, 0, 0, scene, false).renderOrder = -1;
    }

    // reflections: teal walls, a honey floor, a white ceiling and one big bright window
    const env = (w, h, x, y, z, ry, rx, c, k = 1) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); envScene.add(m); };
    env(400, 200, 0, 60, -200, 0, 0, 0x6ab0b8, 0.8); env(400, 200, 0, 60, 200, 0, 0, 0x7ab8bc, 1.1); env(400, 200, -200, 60, 0, Math.PI / 2, 0, 0x6ab0b8, 0.8); env(400, 200, 200, 60, 0, Math.PI / 2, 0, 0x7abcc0, 1.2);
    env(400, 400, 0, 160, 0, 0, Math.PI / 2, 0xfff6e8, 1.1); env(400, 400, 0, -14, 0, 0, Math.PI / 2, 0xc08a54, 0.8); env(130, 80, -24, 80, -196, 0, 0, 0xfff4dc, 5);

    // the first picture (still behind the loading screen) draws everything once, in view or not: so many
    // painted textures would each cost a stutter when they first come into sight
    let culled = null;
    const drawAll = () => { culled = []; scene.traverse((o) => { if (o.isMesh && o.frustumCulled) { o.frustumCulled = false; culled.push(o); } }); floor.onAfterRender = () => { for (const o of culled) o.frustumCulled = true; culled = []; floor.onAfterRender = () => {}; }; };

    return {
      landmark: life.landmark, trains: life.trains, obstacles: life.obstacles, deed: life.deed,
      onLap(o) { shade.uniforms.uNear.value = o.world.sun.castShadow ? 58 : -100; return life.onLap(o); }, // (no real shadows: the painted ones everywhere)
      update(dt, time, camera, focus) { if (!culled) drawAll(); life.update(dt, time, camera, focus); },
    };
  },
};
const HUES6 = [COL.red, COL.yellow, COL.blue, COL.green, COL.orange, COL.purple];
