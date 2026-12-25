// The FILM STUDIO's prop store: everything on the lot that studio.js puts down and studioLife.js
// moves. From the front the sets are worlds; from behind they are plywood, timber and sandbags.
import * as THREE from 'three';
import { colored, merge, rng } from '../scenery.js';
import { markText } from '../textures.js';

export const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const glowMat = (c, k = 3, extra = {}) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), ...extra });
export const PLY = 0xd2a86c, TIMBER = 0xb98a50, STEEL = 0x4a4e56, CREAM = 0xf0e2c4;

// --- small building blocks ---------------------------------------------------------------------
export const box = (w, h, d, x, y, z, hex, ry = 0) => colored(new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z), hex);
export const cyl = (r0, r1, h, x, y, z, hex, n = 10) => colored(new THREE.CylinderGeometry(r0, r1, h, n).translate(x, y, z), hex);
export const ball = (r, x, y, z, hex, sx = 1, sy = 1, sz = 1, n = 10) => colored(new THREE.SphereGeometry(r, n, Math.round(n * 0.7)).scale(sx, sy, sz).translate(x, y, z), hex);
// a square bar from a to b
export function bar(a, b, r, hex) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length();
  const g = new THREE.BoxGeometry(r, len, r);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return colored(g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), hex);
}
// a body drawn through rings: [x, y, z, rx, ry] each; hexAt(t, up) paints it (t along it 0-1, up: -1 belly, 1 back)
export function loft(rings, hexAt, n = 12) {
  const pos = [], col = [], idx = [], c = new THREE.Color(), T = new THREE.Vector3(), R = new THREE.Vector3(), U = new THREE.Vector3();
  const all = [[...rings[0].slice(0, 3), 0.001, 0.001], ...rings, [...rings[rings.length - 1].slice(0, 3), 0.001, 0.001]];
  all.forEach((r, i) => {
    const a = all[Math.max(0, i - 1)], b = all[Math.min(all.length - 1, i + 1)];
    T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    R.set(0, 1, 0);
    if (Math.abs(T.y) > 0.92) R.set(0, 0, -Math.sign(T.y)); // (going straight up or down: its back is behind it)
    R.cross(T).normalize();
    U.crossVectors(T, R);
    for (let k = 0; k <= n; k++) {
      const an = (k / n) * Math.PI * 2, x = Math.cos(an) * r[3], y = Math.sin(an) * r[4];
      pos.push(r[0] + R.x * x + U.x * y, r[1] + R.y * x + U.y * y, r[2] + R.z * x + U.z * y);
      c.set(hexAt((i - 1) / Math.max(1, rings.length - 1), Math.sin(an), k));
      col.push(c.r, c.g, c.b);
      if (i && k < n) { const p = (i - 1) * (n + 1) + k, q = p + n + 1; idx.push(p, p + 1, q, p + 1, q + 1, q); }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g.toNonIndexed();
}

// Everything that stands still goes in here: pieces of one material standing near each other become one mesh.
export class Yard {
  constructor(scene, cell = 150) { this.scene = scene; this.cell = cell; this.bins = new Map(); }

  add(mat, geo, x = 0, y = 0, z = 0, ry = 0, s = 1, rz = 0) {
    const k = `${mat.uuid},${Math.floor(x / this.cell)},${Math.floor(z / this.cell)}`;
    let b = this.bins.get(k);
    if (!b) this.bins.set(k, b = { mat, n: 0, list: [] });
    const S = Array.isArray(s) ? s : [s, s, s];
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, rz, 'YXZ')), new THREE.Vector3(...S));
    b.list.push({ geo, m });
    b.n += geo.attributes.position.count;
  }

  build() {
    const v = new THREE.Vector3(), nm = new THREE.Matrix3();
    for (const b of this.bins.values()) {
      const pos = new Float32Array(b.n * 3), nrm = new Float32Array(b.n * 3), col = new Float32Array(b.n * 3), uv = new Float32Array(b.n * 2);
      let o = 0;
      for (const { geo, m } of b.list) {
        const { position: p, normal: n, color: c, uv: t } = geo.attributes;
        nm.getNormalMatrix(m);
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i).applyMatrix4(m).toArray(pos, (o + i) * 3);
          v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize().toArray(nrm, (o + i) * 3);
        }
        if (c) col.set(c.array, o * 3); else col.fill(1, o * 3, (o + p.count) * 3);
        uv.set(t.array, o * 2);
        o += p.count;
      }
      const g = new THREE.BufferGeometry();
      for (const [k, a, n] of [['position', pos, 3], ['normal', nrm, 3], ['color', col, 3], ['uv', uv, 2]]) g.setAttribute(k, new THREE.BufferAttribute(a, n));
      const mesh = new THREE.Mesh(g, b.mat);
      const lit = !b.mat.isMeshBasicMaterial;
      mesh.castShadow = lit; mesh.receiveShadow = lit;
      this.scene.add(mesh);
    }
    this.bins.clear();
  }
}

// All the lettering on the lot in one texture: every sign a row of its own, centred, so the whole
// picture can be flipped for mirrored races.
export class Signs {
  constructor() { this.rows = []; this.list = []; }

  // text on a board w x h metres at x, y, z facing ry
  add(what, w, h, x, y, z, ry, { bg = '#2a1a10', fg = '#ffe2a0', font = '900 100px Bahnschrift, "Segoe UI", sans-serif', px = 800, rim = null } = {}) {
    const key = `${what}|${(h / w).toFixed(3)}|${bg}|${fg}`;
    let r = this.rows.find((q) => q.key === key);
    if (!r) { r = { key, what, bg, fg, font, rim, w: px, h: Math.round((px * h) / w) }; this.rows.push(r); }
    this.list.push({ r, w, h, x, y, z, ry });
  }

  // one mesh a page: rows fill a picture of at most 4096 lines, then the next
  build(emissive = 0.12) {
    const pages = [];
    for (const r of this.rows) {
      let p = pages[pages.length - 1];
      if (!p || p.h + r.h + 4 > 4096) pages.push(p = { h: 2, rows: [] });
      r.page = p; r.y = p.h; p.h += r.h + 4; p.rows.push(r);
    }
    return pages.map((page) => {
      const c = document.createElement('canvas');
      c.width = 1024; c.height = page.h;
      const g = c.getContext('2d');
      for (const r of page.rows) {
        g.save();
        g.translate(512 - r.w / 2, r.y);
        g.beginPath(); g.rect(0, 0, r.w, r.h); g.clip();
        g.fillStyle = r.bg; g.fillRect(0, 0, r.w, r.h);
        if (r.rim) { g.strokeStyle = r.rim; g.lineWidth = r.h * 0.07; g.strokeRect(r.h * 0.06, r.h * 0.06, r.w - r.h * 0.12, r.h * 0.88); }
        g.font = r.font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = r.fg;
        const lines = r.what.split('\n'), wide = Math.max(...lines.map((t) => g.measureText(t).width)), k = Math.min((r.w * 0.86) / wide, (r.h * 0.74) / (lines.length * 96));
        g.translate(r.w / 2, r.h / 2 + 5 * k); g.scale(k, k);
        lines.forEach((t, i) => g.fillText(t, 0, (i - (lines.length - 1) / 2) * 104));
        g.restore();
      }
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping;
      markText(t);
      const parts = this.list.filter((q) => q.r.page === page).map(({ r, w, h, x, y, z, ry }) => {
        const p = new THREE.PlaneGeometry(w, h), a = p.attributes.uv, u0 = (512 - r.w / 2) / 1024, u1 = (512 + r.w / 2) / 1024;
        for (let i = 0; i < 4; i++) a.setXY(i, a.getX(i) ? u1 : u0, 1 - (r.y + (a.getY(i) ? 0 : r.h)) / page.h);
        return p.rotateY(ry).translate(x, y, z);
      });
      return new THREE.Mesh(merge(parts), new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: emissive, roughness: 0.7 }));
    });
  }
}

// --- painted surfaces -----------------------------------------------------------------------------
export function canvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
export function tex(c, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// sheets of plywood, 2 x 2 of them (4.8 m): grain, knots, screws; one sheet stamped by the workshop
export function plywood() {
  const [c, g] = canvas(512), rand = rng(5);
  for (const x of [0, 256]) for (const y of [0, 256]) {
    const l = 200 + rand() * 26;
    g.fillStyle = `rgb(${l},${l * 0.8},${l * 0.52})`; g.fillRect(x, y, 256, 256);
    g.lineWidth = 1.5;
    for (let k = 0; k < 46; k++) { g.strokeStyle = `rgba(120,76,30,${0.08 + rand() * 0.2})`; const u = x + rand() * 256; g.beginPath(); g.moveTo(u, y); g.bezierCurveTo(u + rand() * 14, y + 80, u - rand() * 14, y + 170, u + rand() * 8, y + 256); g.stroke(); }
    for (let k = 0; k < 4; k++) { g.fillStyle = 'rgba(96,56,20,0.55)'; g.beginPath(); g.ellipse(x + 20 + rand() * 216, y + 20 + rand() * 216, 4, 8, 0, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(60,36,14,0.7)'; g.lineWidth = 3; g.strokeRect(x, y, 256, 256);
  }
  return tex(c);
}

// a sound stage's wall: ribbed sheet, 8 m to a tile, a little sun-bleached
export function stageWall() {
  const [c, g] = canvas(256), rand = rng(9);
  g.fillStyle = '#f4ece0'; g.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 16) { g.fillStyle = 'rgba(90,70,50,0.16)'; g.fillRect(x, 0, 5, 256); g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(x + 6, 0, 3, 256); }
  g.fillStyle = 'rgba(80,60,40,0.22)'; g.fillRect(0, 126, 256, 3);
  for (let k = 0; k < 26; k++) { g.fillStyle = `rgba(110,80,50,${rand() * 0.09})`; g.fillRect(rand() * 256, rand() * 100, 6 + rand() * 20, 60 + rand() * 100); }
  return tex(c);
}

// eight fronts of a western street, 4 x 2 in one picture (no lettering here: that is on the signs)
export function westernFronts() {
  const S = 512, [c, g] = canvas(S * 4, S * 2), rand = rng(21);
  const WALL = ['#a8482c', '#d8b070', '#5c7c86', '#c08a4c', '#8a9a5c', '#b8683a', '#e0cfa4', '#6e5a78'], TRIM = ['#f0dcb4', '#6a2e1c', '#f0e6d0', '#4e2a18', '#f2e2b8', '#2e4a4a', '#8a3a24', '#f0dcb4'];
  for (let k = 0; k < 8; k++) {
    g.save(); g.translate((k % 4) * S, Math.floor(k / 4) * S);
    g.fillStyle = WALL[k]; g.fillRect(0, 0, S, S);
    const up = k % 3 === 1, step = 18; // boards standing up or lying flat
    for (let u = 0; u < S; u += step) {
      g.fillStyle = `rgba(${rand() < 0.5 ? '30,14,4' : '255,236,200'},${0.03 + rand() * 0.12})`;
      if (up) g.fillRect(u, 0, step, S); else g.fillRect(0, u, S, step);
      g.fillStyle = 'rgba(30,14,6,0.42)';
      if (up) g.fillRect(u, 0, 2.5, S); else g.fillRect(0, u, S, 2.5);
    }
    const win = (x, y, w, h) => {
      g.fillStyle = TRIM[k]; g.fillRect(x - 12, y - 14, w + 24, h + 26);
      const q = g.createLinearGradient(x, y, x + w, y + h); q.addColorStop(0, '#ffd48a'); q.addColorStop(0.45, '#7c8a92'); q.addColorStop(1, '#2a3036');
      g.fillStyle = q; g.fillRect(x, y, w, h);
      g.fillStyle = 'rgba(250,240,220,0.8)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + w * 0.4, y); g.quadraticCurveTo(x + w * 0.2, y + h * 0.4, x, y + h * 0.7); g.fill();
      g.beginPath(); g.moveTo(x + w, y); g.lineTo(x + w * 0.6, y); g.quadraticCurveTo(x + w * 0.8, y + h * 0.4, x + w, y + h * 0.7); g.fill();
      g.fillStyle = TRIM[k]; g.fillRect(x + w / 2 - 4, y, 8, h); g.fillRect(x, y + h / 2 - 4, w, 8);
    };
    win(52, 78, 90, 118); win(S - 142, 78, 90, 118); // upstairs
    if (k % 2) win(211, 78, 90, 118);
    win(40, 306, 118, 130); win(S - 158, 306, 118, 130);
    g.fillStyle = TRIM[k]; g.fillRect(186, 286, 140, 226);
    g.fillStyle = '#1c120c'; g.fillRect(198, 298, 116, 214);
    if (k % 4 === 0) { g.fillStyle = '#c08038'; for (const x of [200, 258]) { g.fillRect(x, 356, 54, 96); g.fillStyle = '#7a4818'; for (let y = 366; y < 446; y += 12) g.fillRect(x + 6, y, 42, 5); g.fillStyle = '#c08038'; } }
    else { g.fillStyle = TRIM[(k + 3) % 8]; g.fillRect(204, 304, 104, 208); g.fillStyle = 'rgba(0,0,0,0.3)'; for (const y of [322, 416]) for (const x of [216, 262]) g.fillRect(x, y, 34, 76); }
    g.fillStyle = TRIM[k]; g.fillRect(0, 0, S, 26); g.fillRect(0, 236, S, 20); g.fillRect(0, 0, 16, S); g.fillRect(S - 16, 0, 16, S);
    const d = g.createLinearGradient(0, S, 0, S - 90); d.addColorStop(0, 'rgba(190,140,80,0.6)'); d.addColorStop(1, 'rgba(190,140,80,0)'); g.fillStyle = d; g.fillRect(0, S - 90, S, 90);
    g.restore();
  }
  return tex(c, false);
}

// painted skies for backdrops. kind: 'storm' over the pirates' tank, 'desert' at the end of the western street
export function backdropSky(kind) {
  const [c, g] = canvas(2048, 512), rand = rng(kind === 'storm' ? 3 : 8), W = 2048, H = 512;
  const q = g.createLinearGradient(0, 0, 0, H);
  for (const [t, col] of kind === 'storm' ? [[0, '#16222e'], [0.45, '#33505e'], [0.72, '#8aa49a'], [0.8, '#d8d4a8'], [0.82, '#2c4a52'], [1, '#16323c']] : [[0, '#2f7fc4'], [0.5, '#8cc4de'], [0.74, '#ffe0a0'], [0.76, '#d89050'], [1, '#c27a40']]) q.addColorStop(t, col);
  g.fillStyle = q; g.fillRect(0, 0, W, H);
  const puff = (x, y, r, col) => { const e = g.createRadialGradient(x, y - r * 0.3, 0, x, y, r); e.addColorStop(0, col); e.addColorStop(1, col.replace(/[\d.]+\)$/, '0)')); g.fillStyle = e; g.beginPath(); g.ellipse(x, y, r * 1.7, r * 0.75, 0, 0, 7); g.fill(); };
  if (kind === 'storm') {
    for (let k = 0; k < 150; k++) puff(rand() * W, rand() * 300, 40 + rand() * 110, rand() < 0.55 ? 'rgba(18,28,38,0.42)' : 'rgba(150,176,180,0.24)');
    for (const x of [420, 1500]) for (const [w, col] of [[16, 'rgba(180,220,255,0.35)'], [6, '#f6fcff']]) { // lightning, painted on
      const r2 = rng(x); let px = x, py = 40; g.strokeStyle = col; g.lineWidth = w; g.lineJoin = 'round'; g.beginPath(); g.moveTo(px, py);
      while (py < 390) { px += (r2() - 0.5) * 90; py += 24 + r2() * 30; g.lineTo(px, py); } g.stroke();
    }
    g.strokeStyle = 'rgba(220,240,236,0.5)'; g.lineWidth = 3;
    for (let k = 0; k < 130; k++) { const x = rand() * W, y = 425 + rand() * 80; g.beginPath(); g.arc(x, y, 14 + rand() * 22, Math.PI * 1.15, Math.PI * 1.8); g.stroke(); }
  } else {
    for (let k = 0; k < 40; k++) puff(rand() * W, 60 + rand() * 170, 20 + rand() * 50, 'rgba(255,250,236,0.5)');
    for (const [col, h, n] of [['#c87848', 110, 7], ['#a8522e', 80, 9]]) for (let k = 0; k < n; k++) { const x = rand() * W, w = 60 + rand() * 130, y = 384 - h * (0.6 + rand() * 0.6); g.fillStyle = col; g.beginPath(); g.moveTo(x - w, 390); g.lineTo(x - w * 0.62, y); g.lineTo(x + w * 0.6, y); g.lineTo(x + w, 390); g.fill(); g.fillStyle = 'rgba(255,220,160,0.3)'; g.fillRect(x - w * 0.62, y, w * 1.2, 8); }
  }
  // the last corner is still bare canvas with the painter's pencil lines on it
  g.fillStyle = '#d8ccb0'; g.beginPath(); g.moveTo(W, 0); g.lineTo(W - 330, 0); for (let y = 0; y <= H; y += 26) g.lineTo(W - 330 + y * 0.35 + (rand() - 0.5) * 60, y); g.lineTo(W, H); g.fill();
  g.strokeStyle = 'rgba(60,60,70,0.5)'; g.lineWidth = 3; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(W - 90 - k * 20, 130 + k * 60, 30 + k * 6, 3, 6.4); g.stroke(); }
  return tex(c, false);
}

// the wall across the way into stage 12: the road painted on it, going on for ever
export function paintedRoad() {
  const [c, g] = canvas(1024, 640), q = g.createLinearGradient(0, 0, 0, 330), rand = rng(4);
  q.addColorStop(0, '#2c86d0'); q.addColorStop(1, '#ffe6b0'); g.fillStyle = q; g.fillRect(0, 0, 1024, 330);
  g.fillStyle = '#c8783e'; for (const [x, w, h] of [[150, 170, 130], [860, 200, 160], [360, 90, 70]]) { g.beginPath(); g.moveTo(x - w, 332); g.lineTo(x - w * 0.6, 332 - h); g.lineTo(x + w * 0.55, 332 - h); g.lineTo(x + w, 332); g.fill(); }
  g.fillStyle = '#ffb84a'; g.beginPath(); g.arc(600, 268, 44, 0, 7); g.fill();
  g.fillStyle = '#e2a45e'; g.fillRect(0, 330, 1024, 310);
  for (let k = 0; k < 90; k++) { g.fillStyle = 'rgba(150,84,36,0.35)'; g.fillRect(rand() * 1024, 335 + rand() * 300, 20 + rand() * 60, 3); }
  g.fillStyle = '#3c3a3e'; g.beginPath(); g.moveTo(500, 330); g.lineTo(524, 330); g.lineTo(900, 640); g.lineTo(124, 640); g.fill();
  g.fillStyle = '#ffe9b0'; for (let k = 0; k < 7; k++) { const a = (k / 7) ** 2, b = ((k + 0.55) / 7) ** 2, y0 = 330 + a * 310, y1 = 330 + b * 310; g.beginPath(); g.moveTo(512 - a * 14, y0); g.lineTo(512 + a * 14, y0); g.lineTo(512 + b * 14, y1); g.lineTo(512 - b * 14, y1); g.fill(); }
  g.fillStyle = '#3f7a3a'; for (const [x, y, s] of [[230, 420, 1], [830, 400, 0.8], [120, 500, 1.6]]) { g.fillRect(x, y - 70 * s, 16 * s, 80 * s); g.fillRect(x - 26 * s, y - 40 * s, 30 * s, 12 * s); g.fillRect(x - 26 * s, y - 62 * s, 12 * s, 30 * s); g.fillRect(x + 12 * s, y - 26 * s, 28 * s, 12 * s); g.fillRect(x + 30 * s, y - 54 * s, 12 * s, 38 * s); }
  return tex(c, false);
}

// --- sets --------------------------------------------------------------------------------------------
// the back of a flat w x h: studs, a brace down to the ground every few metres, sandbags on its foot
export function flatBack(w, h) {
  const p = [], n = Math.max(2, Math.round(w / 3.2));
  for (let k = 0; k <= n; k++) {
    const x = -w / 2 + 0.2 + (k / n) * (w - 0.4);
    p.push(box(0.16, h, 0.2, x, h / 2, -0.35, TIMBER));
    if (k % 2 === 0 || n < 4) {
      const d = Math.min(3.4, h * 0.42);
      p.push(bar([x, h * 0.74, -0.4], [x, 0.1, -d], 0.14, TIMBER), bar([x, 0.12, -0.3], [x, 0.12, -d], 0.14, TIMBER));
      p.push(box(1, 0.34, 0.5, x, 0.32, -d + 0.2, 0x8c8464), box(0.8, 0.3, 0.46, x + 0.1, 0.62, -d + 0.25, 0xa29a78));
    }
  }
  for (const y of [0.2, h * 0.36, h * 0.72, h - 0.15]) p.push(box(w, 0.16, 0.2, 0, y, -0.36, TIMBER));
  return merge(p);
}
// uv corners of a plane or box face from a cell of a cols x rows picture
export function cellUV(geo, k, cols, rows) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, ((k % cols) + 0.004 + uv.getX(i) * 0.992) / cols, 1 - (Math.floor(k / cols) + 1 - (0.004 + uv.getY(i) * 0.992)) / rows);
  return geo;
}
// a sheet of plywood w x h seen from behind (and its edges), uv in sheets
export function plySheet(w, h, z = -0.25) {
  const g = new THREE.PlaneGeometry(w, h).rotateY(Math.PI).translate(0, h / 2, z), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 4.8, uv.getY(i) * h / 4.8);
  return colored(g, 0xffffff);
}
// scaffolding w wide, h high, d deep behind a big backdrop
export function scaffold(w, h, d = 3) {
  const p = [], nx = Math.max(1, Math.round(w / 5)), ny = Math.max(1, Math.round(h / 4.5)), c = 0xa8adb4;
  for (let i = 0; i <= nx; i++) for (const z of [-0.8, -0.8 - d]) p.push(box(0.14, h, 0.14, -w / 2 + (i / nx) * w, h / 2, z, c));
  for (let j = 1; j <= ny; j++) {
    const y = (j / ny) * h - 0.3;
    for (const z of [-0.8, -0.8 - d]) p.push(box(w, 0.12, 0.12, 0, y, z, c));
    p.push(box(w, 0.1, d * 0.7, 0, y - 0.4, -0.8 - d / 2, PLY));
    for (let i = (j % 2); i < nx; i += 2) { const x0 = -w / 2 + (i / nx) * w, x1 = x0 + w / nx; p.push(bar([x0, y - h / ny, -0.8 - d], [x1, y, -0.8 - d], 0.1, 0xd0a030)); }
  }
  return merge(p);
}

// a sound stage: walls (uv in metres / 8, painted `hex`) and, apart, what is on them
export function stageGeo(w, h, d, hex, band = 0xc2542e) {
  const walls = [], rise = Math.min(7, w * 0.13), n = 8;
  const side = (len, x, z, ry, hh = h) => { const g = new THREE.PlaneGeometry(len, hh), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * len / 8, uv.getY(i) * hh / 8); walls.push(colored(g.rotateY(ry).translate(x, hh / 2, z), hex)); };
  side(w, 0, d / 2, 0); side(w, 0, -d / 2, Math.PI); side(d, w / 2, 0, Math.PI / 2); side(d, -w / 2, 0, -Math.PI / 2);
  const roof = [], arc = (k) => { const a = (k / n) * 2 - 1; return [a * (w / 2 + 0.6), h - 0.2 + rise * (1 - a * a)]; };
  for (let k = 0; k < n; k++) {
    const [x0, y0] = arc(k), [x1, y1] = arc(k + 1), g = new THREE.BufferGeometry(), D = d / 2 + 0.6;
    g.setAttribute('position', new THREE.Float32BufferAttribute([x0, y0, D, x1, y1, D, x0, y0, -D, x1, y1, D, x1, y1, -D, x0, y0, -D], 3));
    g.computeVertexNormals();
    roof.push(colored(g, 0xb8a890));
    for (const s of [-1, 1]) { // the gable under it
      const t = new THREE.BufferGeometry(), v = [x0, h, s * d / 2, x1, h, s * d / 2, x1, y1, s * d / 2, x0, h, s * d / 2, x1, y1, s * d / 2, x0, y0, s * d / 2];
      if (s < 0) for (let i = 0; i < 18; i += 9) for (let j = 0; j < 3; j++) [v[i + 3 + j], v[i + 6 + j]] = [v[i + 6 + j], v[i + 3 + j]];
      t.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); t.computeVertexNormals();
      roof.push(colored(t, hex));
    }
  }
  const dw = Math.min(13, w * 0.3), dh = h * 0.6;
  roof.push(box(w + 0.3, 1.3, d + 0.3, 0, 0.5, 0, band), box(w + 0.4, 0.5, d + 0.4, 0, h - 0.4, 0, band));
  for (const s of [-1, 1]) {
    roof.push(box(dw, dh, 0.4, 0, dh / 2, s * (d / 2 + 0.15), 0x2f5a5e), box(dw + 1, 0.5, 0.7, 0, dh + 0.2, s * (d / 2 + 0.2), band)); // the elephant door
    for (let x = -dw / 2 + 1; x < dw / 2; x += dw / 6) roof.push(box(0.18, dh, 0.12, x, dh / 2, s * (d / 2 + 0.4), 0x24484c));
    roof.push(box(1.4, 2.4, 0.3, dw / 2 + 4, 1.2, s * (d / 2 + 0.12), 0x6a4a30), box(0.9, 0.5, 0.5, dw / 2 + 4, 3.2, s * (d / 2 + 0.2), 0xff3020)); // the small one, its red light
  }
  for (const [x, z] of [[-w * 0.25, -d * 0.2], [w * 0.2, d * 0.22]]) roof.push(box(4, 2, 3, x, h + rise * 0.8 + 0.8, z, 0x9aa0a4), cyl(0.9, 0.9, 0.5, x, h + rise * 0.8 + 2, z, 0x60666a, 12));
  return { walls: merge(walls), trim: merge(roof) };
}

// a trailer for the stars; k picks its colours
export function trailerGeo(k) {
  const c = [0xf4efe4, 0xc8d8dc, 0xe8c890][k % 3], b = [0xc2542e, 0x2f6a7a, 0x8a3a5a][k % 3];
  return merge([box(2.6, 2.5, 9, 0, 1.9, 0, c), box(2.64, 0.35, 9.04, 0, 1.5, 0, b), box(2.3, 0.25, 8.4, 0, 3.25, 0, 0xd8d4c8), box(0.12, 1.9, 0.9, 1.32, 1.6, 1.2, b), box(0.8, 0.3, 1.2, 1.7, 0.4, 1.2, 0x70747a),
    ...[-2.8, -0.6, 3].map((z) => box(0.1, 0.8, 1.3, 1.31, 2.3, z, 0x26343c)), ...[-2.8, 0.4, 3].map((z) => box(0.1, 0.8, 1.3, -1.31, 2.3, z, 0x26343c)),
    ...[-1, 1].flatMap((s) => [-2.2, -1].map((z) => colored(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 10).rotateZ(Math.PI / 2).translate(s * 1.2, 0.42, z), 0x1c1c1e))),
    box(3, 0.08, 4, 2.7, 2.9, 1.2, b), bar([4.1, 2.9, 3], [4.1, 0, 3], 0.08, STEEL), bar([4.1, 2.9, -0.6], [4.1, 0, -0.6], 0.08, STEEL)]);
}
// a lamp tower: a mast on a tripod; the bank of lamps on top is `lampHead` (it glows)
export const lampTower = (h) => merge([cyl(0.12, 0.2, h, 0, h / 2, 0, STEEL, 6), ...[0, 2.1, 4.2].map((a) => bar([0, h * 0.35, 0], [Math.cos(a) * 2, 0, Math.sin(a) * 2], 0.14, STEEL)), box(4.2, 2.5, 0.25, 0, h + 0.4, -0.2, 0x26282e), box(0.8, 0.34, 0.5, 0, 0.2, 0, 0x8c8464)]);
export const lampHead = (h) => merge([-1.4, 0, 1.4].flatMap((x) => [-0.65, 0.65].map((y) => colored(new THREE.CircleGeometry(0.56, 12).translate(x, h + 0.4 + y, 0), 0xffffff))));

// the water tower with the studio's name round its tank
export function waterTower() {
  const p = [], R = 8, y0 = 27, tank = 0xf0e2c4, red = 0xc2542e;
  p.push(cyl(R, R, 11, 0, y0 + 5.5, 0, tank, 28), cyl(R + 0.25, R + 0.25, 0.8, 0, y0 + 0.5, 0, red, 28), cyl(R + 0.25, R + 0.25, 0.8, 0, y0 + 10.5, 0, red, 28),
    colored(new THREE.ConeGeometry(R + 0.9, 5, 28).translate(0, y0 + 13.5, 0), red), cyl(R, 2, 3, 0, y0 - 1.5, 0, red, 28), cyl(1, 1, y0, 0, y0 / 2, 0, 0xd8ccb0, 10), ball(0.8, 0, y0 + 16.4, 0, 0xffd060));
  p.push(cyl(R + 1.6, R + 1.6, 0.25, 0, y0 - 0.2, 0, STEEL, 28));
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2, b = ((k + 1) / 6) * Math.PI * 2, at = (t, r) => [Math.cos(t) * r, 0, Math.sin(t) * r];
    const foot = at(a, 11), top = at(a, 7.2), foot2 = at(b, 11), top2 = at(b, 7.2), lerp = (u, v, f, y) => [u[0] + (v[0] - u[0]) * f, y, u[2] + (v[2] - u[2]) * f];
    p.push(bar(foot, [top[0], y0, top[2]], 0.7, red));
    for (const [f, g] of [[0.02, 0.5], [0.5, 0.98]]) p.push(bar(lerp(foot, top, f, f * y0), lerp(foot2, top2, g, g * y0), 0.22, STEEL), bar(lerp(foot2, top2, f, f * y0), lerp(foot, top, g, g * y0), 0.22, STEEL));
    p.push(bar(lerp(foot, top, 0.5, y0 / 2), lerp(foot2, top2, 0.5, y0 / 2), 0.35, red));
  }
  return merge(p);
}

// --- the jungle ------------------------------------------------------------------------------------
export function jungleTree(k) {
  const r = rng(40 + k), h = 13 + k * 3, p = [], bark = 0x6a4a30;
  p.push(loft([[0, 0, 0, 1.3, 1.3], [0.2, h * 0.2, 0, 0.7, 0.7], [0.5, h * 0.6, 0.2, 0.55, 0.55], [0.3, h, 0, 0.35, 0.35]], () => bark, 7));
  for (let j = 0; j < 4 + k; j++) {
    const a = r() * 6.28, q = j ? 2.4 + r() * 2.6 : 0, y = h - 1 + r() * 3.4 - q * 0.5, s = 2.6 + r() * 1.6, g = new THREE.IcosahedronGeometry(s, 1), v = g.attributes.position;
    for (let i = 0; i < v.count; i++) { const n = 0.86 + 0.28 * Math.sin(v.getX(i) * 2.3 + v.getZ(i) * 3.1 + v.getY(i) * 1.7); v.setXYZ(i, v.getX(i) * n, v.getY(i) * n * 0.62, v.getZ(i) * n); }
    p.push(colored(g.translate(Math.cos(a) * q, y, Math.sin(a) * q), 0x1f5a26, [0x7cb83a, 0x5aa03a, 0x98b83a][k % 3]));
  }
  return merge(p);
}
export function fern(k) {
  const p = [], n = 8, r = rng(k + 3);
  for (let j = 0; j < n; j++) {
    const g = new THREE.PlaneGeometry(0.9, 3.4, 1, 3), v = g.attributes.position, len = 0.8 + r() * 0.5;
    for (let i = 0; i < v.count; i++) { const t = (v.getY(i) + 1.7) / 3.4; v.setXYZ(i, v.getX(i) * (0.25 + Math.sin(Math.min(1, t + 0.1) * Math.PI) * 0.95), 0.1 + Math.sin(t * 2.1) * 1.9 * len, t * 3 * len); }
    p.push(colored(g.rotateY((j / n) * 6.28 + r() * 0.4), 0x1c5a28, k ? 0xa2cc48 : 0x5cb040));
  }
  const g = merge(p); g.computeVertexNormals();
  return g;
}

// the T-rex, in the pieces that move (studioLife.js hangs them together). He looks along +z.
export function rexParts() {
  const stripe = (t, u, k) => (u < -0.35 ? 0xf0d49a : (Math.sin(t * 34) > 0.45 && u > -0.1 ? 0x6e2a14 : u > 0.75 ? 0x9c3c1a : 0xd06a2a));
  const plain = (t, u) => (u < -0.4 ? 0xf0d49a : 0xc8602a);
  const teeth = (n, z0, z1, x0, x1, y, up) => Array.from({ length: n * 2 }, (_, i) => { const k = Math.floor(i / 2) / (n - 1), s = i % 2 ? 1 : -1; return colored(new THREE.ConeGeometry(0.11, 0.42, 5).rotateX(up ? 0 : Math.PI).translate(s * (x0 + (x1 - x0) * k), y, z0 + (z1 - z0) * k), 0xfff6e0); });
  const thigh = merge([loft([[0, 0.9, -0.2, 0.7, 1.3], [0, 0, 0, 1.05, 1.7], [0, -1.6, 0.5, 0.85, 1.3], [0, -2.9, 1.0, 0.55, 0.72]], plain, 10)]);
  const shin = merge([loft([[0, 0.2, 0, 0.55, 0.7], [0, -1.3, -0.9, 0.42, 0.55], [0, -2.7, -1.0, 0.34, 0.4], [0, -3.2, -0.6, 0.5, 0.36]], plain, 9),
    ...[-0.42, 0, 0.42].flatMap((x) => [box(0.36, 0.34, 1.5, x * 1.3, -3.28, 0.1 + (x ? 0 : 0.25), 0xb4501e, x * 0.6), colored(new THREE.ConeGeometry(0.16, 0.6, 5).rotateX(Math.PI / 2).translate(x * 2.2, -3.3, 1.1 + (x ? 0 : 0.2)), 0x3a2a1c)])]);
  return {
    body: merge([loft([[0, 6.5, -4.4, 1.0, 1.15], [0, 6.5, -2.6, 1.7, 2.0], [0, 6.5, 0, 2.05, 2.4], [0, 6.9, 2.4, 1.85, 2.15], [0, 7.7, 4.1, 1.3, 1.55], [0, 8.3, 5, 1.05, 1.25]], stripe, 14),
      ...[-1, 1].flatMap((s) => [bar([s * 1.35, 6.5, 3.6], [s * 1.6, 5.6, 4.4], 0.36, 0xc8602a), bar([s * 1.6, 5.6, 4.4], [s * 1.35, 5.3, 5.2], 0.26, 0xc8602a), box(0.3, 0.12, 0.4, s * 1.35, 5.25, 5.4, 0x3a2a1c)])]),
    tail: loft([[0, 0, 0.6, 1.1, 1.3], [0, 0.1, -2, 0.95, 1.1], [0, 0.35, -5, 0.6, 0.7], [0, 0.9, -8.4, 0.3, 0.36], [0, 1.6, -11.4, 0.08, 0.1]], stripe, 10),
    neck: loft([[0, -0.3, -0.5, 1.05, 1.3], [0, 0.6, 0.5, 1.0, 1.25], [0, 1.7, 1.1, 0.9, 1.15], [0, 2.7, 1.5, 0.95, 1.1]], stripe, 11),
    head: merge([loft([[0, 0.1, -1.1, 0.8, 0.9], [0, 0.35, 0, 1.2, 1.15], [0, 0.4, 1.1, 1.12, 1.0], [0, 0.3, 2.5, 0.85, 0.72], [0, 0.16, 3.7, 0.68, 0.55], [0, 0.05, 4.2, 0.4, 0.35]], stripe, 12),
      ...[-1, 1].flatMap((s) => [ball(0.3, s * 0.98, 0.85, 1.0, 0xffd020), ball(0.13, s * 1.2, 0.87, 1.12, 0x100804), box(0.3, 0.2, 1, s * 0.95, 1.22, 1.0, 0x9c3c1a)]), ...teeth(8, 1.2, 4, 0.92, 0.36, -0.42, false)]),
    jaw: merge([loft([[0, 0, -0.4, 0.75, 0.4], [0, -0.1, 0.8, 0.92, 0.42], [0, -0.05, 2.4, 0.68, 0.34], [0, 0.02, 3.7, 0.4, 0.22]], () => 0xe0a868, 10), ball(0.5, 0, 0.18, 1.7, 0xc02838, 0.9, 0.35, 2.6), ...teeth(7, 1.3, 3.5, 0.74, 0.36, 0.42, true)]),
    thigh, shin,
  };
}

// The terror of the miniature city: a man in a rubber suit, 1 unit = his 1.05 m, scaled up by whoever shoots him.
export function monsterParts() {
  const skin = (t, u) => (u < -0.45 ? 0xc8e04a : Math.sin(t * 40) > 0.75 ? 0x5a2a8c : 0x8440c0), limb = (t) => (Math.sin(t * 24) > 0.6 ? 0x5a2a8c : 0x8440c0);
  const claw = (x, y, z, s = 0.05) => colored(new THREE.ConeGeometry(s, s * 3.2, 5).rotateX(Math.PI / 2).translate(x, y, z), 0xfff0c8);
  const spikes = Array.from({ length: 6 }, (_, k) => colored(new THREE.ConeGeometry(0.09 + 0.05 * Math.sin(k * 0.62), 0.34 + 0.1 * Math.sin(k * 0.6), 4).rotateX(-0.9).translate(0, 0.6 + k * 0.21, -0.42 + k * 0.045), 0xff8a2a));
  return {
    // (upright bodies: the loft's back is -z)
    torso: merge([loft([[0, 0.02, 0, 0.36, 0.3], [0, 0.3, 0, 0.47, 0.44], [0, 0.62, 0, 0.45, 0.42], [0, 0.98, 0, 0.4, 0.33], [0, 1.22, 0, 0.3, 0.26], [0, 1.36, 0.02, 0.24, 0.24]], (t, u, k) => (u < -0.5 ? 0xc8e04a : Math.sin(t * 26) > 0.86 ? 0x6a34a0 : 0x8440c0), 16),
      ...spikes, box(0.035, 1.1, 0.04, 0.1, 0.72, -0.43, 0xe8e8ee), box(0.07, 0.13, 0.05, 0.1, 1.28, -0.31, 0xe8e8ee), // the zip down his back
      box(0.26, 0.09, 0.05, 0, 1.24, 0.235, 0x181018), ball(0.026, -0.05, 1.25, 0.262, 0xffffff), ball(0.026, 0.05, 1.25, 0.262, 0xffffff)]), // the actor, looking out of the neck
    tail: loft([[0, 0.1, 0.1, 0.3, 0.3], [0, 0, -0.3, 0.26, 0.26], [0, -0.12, -0.8, 0.17, 0.17], [0, -0.16, -1.3, 0.1, 0.1], [0, -0.05, -1.75, 0.03, 0.03]], skin, 9),
    head: merge([loft([[0, 0.1, -0.24, 0.17, 0.17], [0, 0.17, -0.06, 0.28, 0.27], [0, 0.15, 0.14, 0.27, 0.23], [0, 0.06, 0.34, 0.21, 0.14], [0, 0.03, 0.42, 0.12, 0.08]], limb, 12),
      ...[-1, 1].flatMap((s) => [ball(0.1, s * 0.15, 0.36, 0.12, 0xfffbe8), ball(0.045, s * 0.17, 0.37, 0.2, 0x140a18), colored(new THREE.ConeGeometry(0.06, 0.32, 6).rotateZ(-s * 0.5).translate(s * 0.22, 0.48, -0.06), 0xff8a2a)]),
      ...[-0.13, -0.05, 0.05, 0.13].map((x) => colored(new THREE.ConeGeometry(0.025, 0.09, 4).rotateX(Math.PI).translate(x, -0.06, 0.36), 0xfff0c8))]),
    jaw: merge([loft([[0, 0, -0.1, 0.2, 0.08], [0, -0.02, 0.16, 0.2, 0.08], [0, 0.01, 0.34, 0.12, 0.05]], () => 0xc8e04a, 9), box(0.22, 0.02, 0.24, 0, 0.06, 0.1, 0xd02848)]),
    arm: merge([loft([[0, 0.06, 0, 0.15, 0.15], [0, -0.22, 0.04, 0.13, 0.13], [0, -0.46, 0.14, 0.11, 0.11], [0, -0.62, 0.34, 0.12, 0.1]], limb, 9), ...[-0.07, 0, 0.07].map((x) => claw(x, -0.64, 0.46, 0.035))]),
    leg: merge([loft([[0, 0.12, 0, 0.2, 0.22], [0, -0.16, 0.02, 0.23, 0.25], [0, -0.4, 0, 0.2, 0.2], [0, -0.6, 0, 0.23, 0.24]], limb, 10), box(0.4, 0.14, 0.62, 0, -0.63, 0.1, 0x6a34a0), ...[-0.12, 0, 0.12].map((x) => claw(x, -0.64, 0.46, 0.05))]),
  };
}

// --- the pirates' tank -------------------------------------------------------------------------------
// a galleon 40 m long, bow along +z, waterline at 0. Its far side was never built.
export function galleon() {
  const wood = [], sail = [], W = 5.2, brown = 0x7a4a26, dark = 0x4a2a16, gold = 0xe0a83a;
  const half = (z) => W * Math.sqrt(Math.max(0.02, 1 - Math.max(0, (z - 2) / 18.5) ** 2.2)) * (z < -14 ? 0.92 : 1), sheer = (z) => 4.2 + ((z + 2) / 20) ** 2 * 2.6 + (z < -9 ? 2.8 : 0);
  const pos = [], col = [], c = new THREE.Color(), zs = Array.from({ length: 27 }, (_, i) => -20 + i * 1.55), rows = [[-1.6, 0.35], [0, 0.72], [1.4, 0.92], [2.6, 1], [1, 1]]; // (last row: the rail)
  const pt = (z, r, s) => { const [y, k] = rows[r], h = r === 4 ? sheer(z) : y; return [s * half(z) * k * (r === 4 ? 1.04 : 1), h, z + (r < 2 && z > 12 ? -(2 - r) * 1.2 : 0)]; };
  for (let i = 0; i < zs.length - 1; i++) for (let r = 0; r < 4; r++) for (const s of [-1, 1]) {
    const a = pt(zs[i], r, s), b = pt(zs[i + 1], r, s), d = pt(zs[i], r + 1, s), e = pt(zs[i + 1], r + 1, s);
    for (const v of s > 0 ? [a, d, b, b, d, e] : [a, b, d, b, e, d]) pos.push(...v);
    c.set(r === 2 ? gold : r === 1 ? dark : (i + r) % 2 ? brown : 0x8a5630); for (let k = 0; k < 6; k++) col.push(c.r, c.g, c.b);
  }
  const hull = new THREE.BufferGeometry();
  hull.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); hull.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  hull.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); hull.computeVertexNormals();
  wood.push(hull, box(W * 1.9, 0.2, 28, 0, 3.6, -2, 0xa87844), box(W * 1.86, 4.6, 0.4, 0, 4.6, -20, dark), box(W * 1.7, 0.2, 9, 0, 6.6, -15, 0xa87844), box(W * 1.7, 3, 0.3, 0, 5.1, -10.5, brown));
  for (const x of [-2.6, 0, 2.6]) wood.push(box(1.6, 1.5, 0.2, x, 5.2, -20.3, 0xffc860));
  for (let z = -8; z < 12; z += 4) for (const s of [-1, 1]) wood.push(box(0.5, 0.9, 0.9, s * half(z) * 1.0, 2.9, z, 0x1c100a), colored(new THREE.CylinderGeometry(0.22, 0.28, 1.4, 8).rotateZ(Math.PI / 2).translate(s * (half(z) + 0.5), 2.9, z), 0x26262a));
  wood.push(bar([0, 5.4, 18], [0, 9, 29], 0.5, brown), ball(0.7, 0, 5.2, 20, gold));
  for (const [z, h, w] of [[11, 22, 11], [-1, 27, 14], [-13, 20, 9]]) {
    wood.push(cyl(0.22, 0.45, h, 0, 3.5 + h / 2, z, brown, 8), cyl(1.1, 0.8, 1, 0, 3.5 + h * 0.8, z, dark, 10));
    for (const [f, k] of [[0.3, 1], [0.62, 0.78]]) {
      const y = 3.5 + h * f, sh = h * 0.27, sw = w * k;
      wood.push(box(sw + 1, 0.3, 0.3, 0, y + sh, z, brown));
      const g = new THREE.PlaneGeometry(sw, sh, 8, 4), v = g.attributes.position;
      for (let i = 0; i < v.count; i++) { const a = v.getX(i) / sw, b = v.getY(i) / sh; v.setZ(i, (0.25 - a * a) * 7 * (0.5 - b * 0.7)); }
      g.computeVertexNormals();
      sail.push(colored(g.translate(0, y + sh / 2, z + 0.3), 0xe8dcc0, 0xfaf4e4), colored(new THREE.PlaneGeometry(1.8, 1.8).translate(sw * 0.2, y + sh * 0.6, z + 2.2), 0xa8583a));
    }
    for (const s of [-1, 1]) for (const dz of [-1.6, 0, 1.6]) wood.push(bar([0, 3.5 + h * 0.8, z], [s * half(z) * 1.02, 4.4, z + dz * 1.6], 0.07, 0x2a1c12));
  }
  return { wood: merge(wood), sails: merge(sail) };
}

// --- machines ----------------------------------------------------------------------------------------
export function steamLoco(len) {
  const red = 0xb0301e, blk = 0x22242a, brass = 0xe0ac3a, L = len / 2, p = [];
  p.push(box(2.6, 0.5, len, 0, 1.1, 0, red), colored(new THREE.CylinderGeometry(1.15, 1.15, len * 0.55, 16).rotateX(Math.PI / 2).translate(0, 2.7, len * 0.1), 0x2c4a52), colored(new THREE.CylinderGeometry(1.2, 1.2, 0.4, 16).rotateX(Math.PI / 2).translate(0, 2.7, len * 0.38), brass));
  for (const f of [-0.12, 0.06, 0.24]) p.push(colored(new THREE.CylinderGeometry(1.2, 1.2, 0.22, 16).rotateX(Math.PI / 2).translate(0, 2.7, len * f), brass));
  p.push(cyl(1.1, 0.45, 1.6, 0, 5.2, len * 0.3, blk, 12), cyl(0.5, 0.5, 1, 0, 4, len * 0.3, blk, 10), cyl(0.5, 0.55, 1.1, 0, 4.2, len * 0.08, brass, 12), ball(0.5, 0, 4.7, len * 0.08, brass));
  p.push(box(2.7, 2.9, 3.6, 0, 2.9, -len * 0.3, red), box(3.3, 0.25, 4.6, 0, 4.5, -len * 0.3, blk), box(2.74, 1, 1.5, 0, 3.4, -len * 0.3, 0x26343c));
  p.push(colored(new THREE.ConeGeometry(1.7, 1.6, 4).rotateY(Math.PI / 4).scale(1, 1, 0.8).rotateX(0.35).translate(0, 0.75, L + 0.1), red), box(0.9, 0.9, 0.6, 0, 4.4, L * 0.78, brass));
  for (const s of [-1, 1]) { for (const z of [-0.26, -0.06, 0.14]) p.push(colored(new THREE.CylinderGeometry(0.85, 0.85, 0.25, 14).rotateZ(Math.PI / 2).translate(s * 1.25, 0.85, z * len), red)); p.push(box(0.14, 0.2, len * 0.42, s * 1.45, 0.85, -len * 0.06, 0xc8ccd0), colored(new THREE.CylinderGeometry(0.45, 0.45, 0.2, 12).rotateZ(Math.PI / 2).translate(s * 1.2, 0.45, len * 0.34), red)); }
  return merge(p);
}
export function coachGeo(len) {
  const p = [box(2.7, 2.3, len, 0, 2.3, 0, 0xd8a03a), box(2.74, 0.5, len, 0, 1.3, 0, 0x7a2a1c), box(3, 0.3, len + 0.8, 0, 3.6, 0, 0x4a2a1c), box(1.6, 0.4, len * 0.9, 0, 3.9, 0, 0x7a2a1c)];
  for (let z = -len / 2 + 1.4; z < len / 2 - 0.6; z += 2) p.push(box(2.78, 0.95, 1.1, 0, 2.6, z, 0x2c3840));
  for (const s of [-1, 1]) for (const z of [-0.32, 0.32]) p.push(colored(new THREE.CylinderGeometry(0.5, 0.5, 0.2, 10).rotateZ(Math.PI / 2).translate(s * 1.15, 0.5, z * len), 0x2a2a2e));
  return merge(p);
}
export const golfCart = () => merge([box(1.4, 0.4, 2.6, 0, 0.6, 0, 0xf4efe4), box(1.3, 0.8, 0.5, 0, 1, 0.95, 0xf4efe4), box(1.2, 0.3, 0.7, 0, 1, -0.3, 0x7a3a24), box(1.2, 0.8, 0.2, 0, 1.4, -0.7, 0x7a3a24), box(1.6, 0.1, 2.3, 0, 2.2, -0.1, 0xc2542e),
  ...[-0.65, 0.65].flatMap((x) => [bar([x, 1, 0.9], [x, 2.2, 0.7], 0.06, STEEL), bar([x, 0.8, -1.1], [x, 2.2, -1], 0.06, STEEL), ...[-0.85, 0.85].map((z) => colored(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 9).rotateZ(Math.PI / 2).translate(x, 0.3, z), 0x1c1c1e))]),
  box(0.45, 0.7, 0.35, -0.3, 1.5, -0.35, 0x3a6a8a), ball(0.2, -0.3, 2, -0.35, 0xd8a078)]);
export function pickup(hex) {
  return merge([box(2, 0.7, 5, 0, 0.95, 0, hex), box(1.8, 0.75, 1.8, 0, 1.65, 0.5, hex), box(1.84, 0.5, 1.4, 0, 1.7, 0.5, 0x18242c), box(2.04, 0.25, 0.2, 0, 0.7, 2.5, 0x2a2c30),
    ...[-0.95, 0.95].flatMap((x) => [-1.6, 1.6].map((z) => colored(new THREE.CylinderGeometry(0.46, 0.46, 0.35, 12).rotateZ(Math.PI / 2).translate(x, 0.46, z), 0x18181a)))]);
}
export const filmCamera = (s = 1) => merge([box(0.5, 0.6, 1, 0, 0, 0, 0x202228), colored(new THREE.CylinderGeometry(0.2, 0.28, 0.6, 10).rotateX(Math.PI / 2).translate(0, 0, 0.75), 0x101114), ...[-0.2, 0.42].map((z) => colored(new THREE.CylinderGeometry(0.36, 0.36, 0.2, 14).rotateZ(Math.PI / 2).translate(0, 0.6, z), 0x33363e)), box(0.08, 0.4, 0.6, 0.32, 0.05, -0.3, 0xc2542e)]).scale(s, s, s);

// people: feet at 0, facing +z. uv marks what the crowd's shader moves and dyes (x: 1 an arm, y: 1 the clothes that take the instance's colour)
export function person(hat = null) {
  const mark = (g, arm, dye) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, arm, dye); return g; };
  const p = [mark(box(0.34, 0.85, 0.24, 0, 0.42, 0, 0x3a4256), 0, 0), mark(box(0.48, 0.66, 0.28, 0, 1.16, 0, 0xffffff), 0, 1), mark(colored(new THREE.IcosahedronGeometry(0.18, 0).translate(0, 1.68, 0), 0xc89068), 0, 0), mark(box(0.3, 0.12, 0.32, 0, 1.8, -0.03, 0x3a2416), 0, 0)];
  for (const s of [-1, 1]) p.push(mark(box(0.13, 0.62, 0.15, s * 0.31, 1.16, 0, 0xffffff), s, 1), mark(box(0.12, 0.14, 0.14, s * 0.31, 0.8, 0, 0xc89068), s, 0));
  if (hat) p.push(mark(cyl(0.36, 0.36, 0.05, 0, 1.83, 0, hat, 10), 0, 0), mark(cyl(0.15, 0.19, 0.2, 0, 1.94, 0, hat, 8), 0, 0));
  return merge(p);
}
