// Heightfield terrain that blends smoothly down to the road, plus a spatial index of the track
// for "distance to track" queries used when scattering scenery.
import * as THREE from 'three';
import { addWorldDetail } from './detail.js';

// Value noise + fbm (deterministic)
function hash(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
export function noise2(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, z, oct = 5) {
  let v = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { v += a * noise2(x * f, z * f); f *= 2.02; a *= 0.5; }
  return v;
}
// fbm(x / scale, y / scale, oct) for every pixel of an S x S picture: the same numbers, much faster
// (each corner of the noise's grid is worked out once, not again for every pixel near it)
export function fbmGrid(S, scale, oct = 4) {
  const out = new Float64Array(S * S);
  let a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) {
    const n = Math.floor(((S - 1) / scale) * f) + 2, h = new Float64Array(n * n);
    for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) h[z * n + x] = hash(x, z);
    const xs = new Int32Array(S), us = new Float64Array(S);
    for (let p = 0; p < S; p++) { const q = (p / scale) * f, t = q - (xs[p] = Math.floor(q)); us[p] = t * t * (3 - 2 * t); }
    for (let y = 0; y < S; y++) {
      const row = xs[y] * n, v = us[y];
      for (let x = 0; x < S; x++) {
        const k = row + xs[x], u = us[x], p = h[k], q = h[k + 1], r = h[k + n], s = h[k + n + 1];
        out[y * S + x] += a * (p + (q - p) * u + (r - p) * v + (p - q - r + s) * u * v);
      }
    }
    f *= 2.02; a *= 0.5;
  }
  return out;
}

export { TrackIndex, CompositeIndex } from './terrain-index.js';

const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function makeHeightFn(index, natural, { hw, near = -1.4, blendStart = 14, blendEnd = 90 }) {
  return (x, z) => {
    const n = index.nearest(x, z, 3);
    const nat = natural(x, z);
    if (!isFinite(n.dist)) return nat;
    const k = smooth(hw + blendStart, hw + blendEnd, n.dist);
    return (n.y + near) * (1 - k) + nat * k;
  };
}

// size and res: one number for a square, or [x, z] for a rectangle; angle turns it about its
// centre (the local z axis points along (sin angle, cos angle))
export function buildTerrain({ size, res, center = [0, 0], angle = 0, heightAt, colorAt, material }) {
  const [w, d] = Array.isArray(size) ? size : [size, size], [rw, rd] = Array.isArray(res) ? res : [res, res];
  const g = new THREE.PlaneGeometry(w, d, rw, rd);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const col = new THREE.Color();
  const cs = Math.cos(angle), sn = Math.sin(angle);
  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i), lz = pos.getZ(i);
    const x = center[0] + lx * cs + lz * sn, z = center[1] - lx * sn + lz * cs;
    const h = heightAt(x, z);
    pos.setXYZ(i, x, h, z);
  }
  g.computeVertexNormals();
  const nrm = g.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    colorAt(col, pos.getX(i), pos.getY(i), pos.getZ(i), nrm.getY(i));
    colors[i * 3] = col.r; colors[i * 3 + 1] = col.g; colors[i * 3 + 2] = col.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = material || addWorldDetail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }), { fine: [0.32, 0.42], macro: [0.012, 0.35], rough: 0.1, triplanar: true });
  const mesh = new THREE.Mesh(g, mat);
  mesh.receiveShadow = true;
  mesh.userData.frame = { center, w, d, rw, rd, cs, sn };
  return mesh;
}

// Where (x, z) is in a terrain mesh made by buildTerrain: its local position and how far in
// from the nearest edge (negative outside)
export function terrainLocal(mesh, x, z) {
  const { center, w, d, cs, sn } = mesh.userData.frame;
  const dx = x - center[0], dz = z - center[1];
  const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
  return { lx, lz, inset: Math.min(w / 2 - Math.abs(lx), d / 2 - Math.abs(lz)) };
}

// A fast height lookup from a terrain mesh made by buildTerrain (bilinear between its vertices,
// so it follows the ground as drawn); null outside it. Read before the mesh is changed.
export function terrainSampler(mesh) {
  const { w, d, rw, rd } = mesh.userData.frame, p = mesh.geometry.attributes.position, n = rw + 1;
  const ys = new Float32Array(p.count);
  for (let k = 0; k < p.count; k++) ys[k] = p.getY(k);
  return (x, z) => {
    const { lx, lz } = terrainLocal(mesh, x, z);
    const fx = ((lx + w / 2) / w) * rw, fz = ((lz + d / 2) / d) * rd;
    if (fx < 0 || fz < 0 || fx > rw || fz > rd) return null;
    const ix = Math.min(rw - 1, Math.floor(fx)), iz = Math.min(rd - 1, Math.floor(fz)), u = fx - ix, v = fz - iz, k = iz * n + ix;
    return (ys[k] * (1 - u) + ys[k + 1] * u) * (1 - v) + (ys[k + n] * (1 - u) + ys[k + n + 1] * u) * v;
  };
}

// Distant mountain ring for backdrops.
export function mountainRing({ inner = 1400, outer = 3200, segs = 160, rings = 10, peak = 500, snowLine = 260, rock = 0x6d6a70, snow = 0xf4f7ff, grass = 0x4a6a3a, seed = 0, baseY = -20 }) {
  const pos = [], colors = [], idx = [];
  const c = new THREE.Color(), cr = new THREE.Color(rock), cs = new THREE.Color(snow), cg = new THREE.Color(grass);
  for (let r = 0; r <= rings; r++) {
    const rad = inner + (outer - inner) * (r / rings);
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
      const ridge = Math.sin((r / rings) * Math.PI);
      const n = fbm(x * 0.0022 + seed, z * 0.0022 - seed, 5);
      const h = baseY + ridge * (Math.pow(n, 1.6) * peak * 1.6 + 30);
      pos.push(x, h, z);
      if (h > snowLine + (n - 0.5) * 80) c.copy(cs);
      else if (h > snowLine * 0.45) c.copy(cr);
      else c.copy(cg).lerp(cr, h / (snowLine * 0.45));
      colors.push(c.r, c.g, c.b);
    }
  }
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * segs + s, b = r * segs + ((s + 1) % segs), c2 = (r + 1) * segs + s, d = (r + 1) * segs + ((s + 1) % segs);
      idx.push(a, c2, b, b, c2, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // make sure normals face up
  const nrm = g.attributes.normal;
  let sum = 0;
  for (let i = 0; i < nrm.count; i++) sum += nrm.getY(i);
  if (sum < 0) {
    const ia = g.index.array;
    for (let i = 0; i < ia.length; i += 3) { const t = ia[i + 1]; ia[i + 1] = ia[i + 2]; ia[i + 2] = t; }
    g.computeVertexNormals();
  }
  return new THREE.Mesh(g, addWorldDetail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }), { fine: [0.03, 0.35], macro: [0.004, 0.3], rough: 0, triplanar: true }));
}
