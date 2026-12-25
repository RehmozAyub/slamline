// Procedural car models. carBodies.js says what the eight cars look like; here their cross-sections
// become a skin with real wheel wells, glass and pillars, plus liveries, wheels and lights. Static
// parts are merged per material, so a car costs only a handful of draw calls, and each kind of car
// is built once and shared by everyone who drives it.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { radialTexture, markText } from './textures.js';
import { BODIES } from './carBodies.js';
import { IS_MOBILE } from './config.js';
import { WHEELS, byId } from './cosmetics.js';

export const CAR_STYLES = Object.keys(BODIES);

// --- the skin ---------------------------------------------------------------------
// keys: rows of [u, ...values]. Values at u: straight lines between the rows (folded metal), or
// smooth curves that never overshoot a row.
function interp(keys, u, straight = false) {
  const n = keys.length;
  if (u <= keys[0][0]) return keys[0].slice(1);
  if (u >= keys[n - 1][0]) return keys[n - 1].slice(1);
  let i = 0;
  while (u > keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1], h = b[0] - a[0], t = (u - a[0]) / h;
  return a.slice(1).map((v, k) => {
    const c = k + 1, d = (b[c] - v) / h;
    if (straight) return v + (b[c] - v) * t;
    const tangent = (j) => {
      if (j === 0 || j === n - 1) return d;
      const d0 = (keys[j][c] - keys[j - 1][c]) / (keys[j][0] - keys[j - 1][0]), d1 = (keys[j + 1][c] - keys[j][c]) / (keys[j + 1][0] - keys[j][0]);
      return d0 * d1 <= 0 ? 0 : (2 * d0 * d1) / (d0 + d1);
    };
    const t2 = t * t, t3 = t2 * t;
    return v * (2 * t3 - 3 * t2 + 1) + tangent(i) * h * (t3 - 2 * t2 + t) + b[c] * (3 * t2 - 2 * t3) + tangent(i + 1) * h * (t3 - t2);
  });
}

// one half of a cross-section: points [x, y, corner radius, v before the corner, v after it] from
// the middle of the floor out and up to the middle of the top. Its corners become short curves.
function roundHalf(pts, steps) {
  const out = [];
  pts.forEach((p, i) => {
    const [x, y, r, v0, v1] = p;
    if (!r || i === 0 || i === pts.length - 1) { out.push([x, y, v0]); if (v1 !== v0) out.push([x, y, v1]); return; }
    const a = pts[i - 1], b = pts[i + 1], la = Math.hypot(a[0] - x, a[1] - y), lb = Math.hypot(b[0] - x, b[1] - y);
    const ka = la > 1e-5 ? Math.min(r, la * 0.48) / la : 0, kb = lb > 1e-5 ? Math.min(r, lb * 0.48) / lb : 0;
    const ax = x + (a[0] - x) * ka, ay = y + (a[1] - y) * ka, bx = x + (b[0] - x) * kb, by = y + (b[1] - y) * kb;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps, q = 1 - t;
      out.push([q * q * ax + 2 * q * t * x + t * t * bx, q * q * ay + 2 * q * t * y + t * t * by, v0 + (v1 - v0) * t]);
    }
  });
  return out;
}

// skin a row of half sections, mirrored to a full ring each: rows = [{ z, u, half }]
function skin(rows, crease, x0 = 0) {
  const pos = [], uv = [], idx = [], H = rows[0].half.length, R = H * 2;
  const caps = [];
  for (const { z, u, half } of rows) {
    const ring = [...half.map(([x, y, v]) => [x, y, v]), ...half.slice().reverse().map(([x, y, v]) => [-x, y, 0.5 - v])];
    for (const [x, y, v] of ring) { pos.push(x + x0, y, z); uv.push(u, v); }
    caps.push(ring);
  }
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < R - 1; j++) {
    const a = i * R + j, b = a + 1, c = a + R, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  for (const [i, front] of [[0, false], [rows.length - 1, true]]) {
    const ring = caps[i], base = pos.length / 3, z = rows[i].z;
    let ys = 0;
    for (const [x, y] of ring) { pos.push(x + x0, y, z); uv.push(0.01, 0.25); ys += y; }
    pos.push(x0, ys / R, z); uv.push(0.01, 0.25);
    for (let j = 0; j < R; j++) { const a = base + j, b = base + ((j + 1) % R); if (front) idx.push(base + R, a, b); else idx.push(base + R, b, a); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return toCreasedNormals(g, crease);
}

// where the flat body texture sits: metres of height and width around the car, the same all along it
function frameOf(S) {
  const lo = Math.min(...S.body.map((k) => k[5])), hi = Math.max(...S.body.map((k) => k[7])), wide = Math.max(...S.body.map((k) => k[3]));
  return { midY: (lo + hi) / 2, tall: hi - lo, P: 2 * (hi - lo) + 4 * wide };
}

// the wheel wells: { z, y: axle height, r: opening, inner: x of the inside wall }
function wellsOf(S) {
  const A = S.axles;
  return [0, 1].map((k) => {
    const z = (k ? -1 : 1) * A.base / 2, r = A.r[k] + (A.gap ?? 0.05);
    return { z, y: A.r[k], r, inner: A.x[k] - A.w[k] / 2 - (k ? 0.03 : 0.07), x: A.x[k], w: A.w[k] };
  });
}

// the skin of a body (or a pod beside it: x0) with its wheel wells cut out
function bodySkin(S, keys, { x0 = 0, wells = [], pod = false } = {}) {
  const L = S.length, { midY, P } = frameOf(S), u0 = keys[0][0], u1 = keys[keys.length - 1][0];
  const us = new Set(keys.map((k) => k[0]));
  const N = S.sharp ? 10 : 24;
  for (let i = 0; i <= N; i++) us.add(u0 + (u1 - u0) * (i / N));
  for (const w of wells) {
    for (let i = 0; i <= 12; i++) us.add((w.z + Math.cos((i / 12) * Math.PI) * w.r) / L + 0.5);
    for (const s of [-1, 1]) us.add((w.z + s * (w.r + 0.004)) / L + 0.5);
  }
  const list = [...us].filter((u) => u >= u0 && u <= u1).sort((a, b) => a - b).filter((u, i, a) => !i || u - a[i - 1] > 2e-4);
  const [rs, rb, rh, rt] = S.round, vy = (y) => (y - midY) / P, vx = (x) => 0.25 - x / P, D = -0.25;
  const rows = list.map((u) => {
    let [wB, wM, wS, wC, yB, yM, yS, yC, wF] = interp(keys, u, S.sharp);
    const yF = wF === undefined ? yS + (yC - yS) * 0.35 : yS;
    if (wF === undefined) wF = wS - (wS - wC) * 0.35;
    const z = (u - 0.5) * L;
    let y0 = yB, inner = wB * 0.8;
    for (const w of wells) {
      const dz = Math.abs(z - w.z);
      if (dz > w.r + 1e-6) continue;
      const yA = Math.min(w.y + Math.sqrt(Math.max(0, w.r * w.r - dz * dz)), yS - 0.02);
      inner = pod ? 0 : Math.min(w.inner, wB - 0.03);
      if (yA > yM) { wB = wM = wM + (wS - wM) * ((yA - yM) / (yS - yM)); y0 = yA; yM = yA + 0.001; } else if (yA > yB) { wB += (wM - wB) * ((yA - yB) / (yM - yB)); y0 = yA; }
    }
    const half = roundHalf([
      [0, yB, 0, D, D], [inner, yB, 0, D, D], [inner, y0, 0, D, D], [wB, y0, 0, D, D], // floor, inside wall and roof of a well: all dark
      [wB, y0, rs, vy(y0), vy(y0)], [wM, yM, rb, vy(yM), vy(yM)], [wS, yS, rh, vy(yS), vx(wS)], [wF, yF, wF === wS ? 0 : rt, vx(wF), vx(wF)], [wC, yC, rt, vx(wC), vx(wC)], [0, yC, 0, 0.25, 0.25],
    ], S.corner || 3);
    return { z, u, half };
  });
  // (corners without a radius give fewer points: every row must have the same number)
  return skin(rows, S.sharp ? 0.42 : 0.75, x0);
}

function cabinSkin(S) {
  const keys = S.cabin, L = S.length, us = new Set(keys.map((k) => k[0])), a = keys[0][0], b = keys[keys.length - 1][0];
  if (!S.sharp) for (let i = 0; i <= 20; i++) us.add(a + (b - a) * (i / 20));
  const bubble = !S.roof;
  const rows = [...us].sort((p, q) => p - q).map((u) => {
    const [wB, wT, yB, yT] = interp(keys, u, S.sharp), r = bubble ? 0.4 : S.sharp ? 0.03 : 0.1;
    return { z: (u - 0.5) * L, u, half: roundHalf([[0, yB - 0.06, 0, 0, 0], [wB, yB - 0.06, 0, 0, 0], [wB, yB, 0, 0, 0], [wT, yT, r, 0, 0], [0, yT, 0, 0, 0]], bubble ? 8 : 4) };
  });
  return skin(rows, S.sharp ? 0.42 : 0.8);
}

function roofSkin(S) {
  const [a, b] = S.roof, us = new Set([a, b, ...S.cabin.map((k) => k[0]).filter((u) => u > a && u < b)]);
  if (!S.sharp) for (let i = 1; i < 8; i++) us.add(a + (b - a) * (i / 8));
  const rows = [...us].sort((p, q) => p - q).map((u) => {
    const [, wT, , yT] = interp(S.cabin, u, S.sharp);
    return { z: (u - 0.5) * S.length, u: 0.01, half: roundHalf([[0, yT - 0.05, 0, 0.25, 0.25], [wT + 0.025, yT - 0.05, 0, 0.25, 0.25], [wT + 0.004, yT + 0.012, S.sharp ? 0.02 : 0.09, 0.25, 0.25], [0, yT + 0.022, 0, 0.25, 0.25]], 4) };
  });
  return skin(rows, 0.6);
}

// --- surface textures ------------------------------------------------------------
// Metallic flake: tiny random normals under the smooth clearcoat.
let flakeTex = null;
function flakeNormalTexture() {
  if (flakeTex) return flakeTex;
  const N = 128, data = new Uint8Array(N * N * 4);
  let sd = 9;
  const r = () => { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; };
  for (let i = 0; i < N * N; i++) {
    const x = (r() - 0.5) * 0.9, y = (r() - 0.5) * 0.9, z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
    data[i * 4] = (x * 0.5 + 0.5) * 255; data[i * 4 + 1] = (y * 0.5 + 0.5) * 255; data[i * 4 + 2] = (z * 0.5 + 0.5) * 255; data[i * 4 + 3] = 255;
  }
  flakeTex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  flakeTex.wrapS = flakeTex.wrapT = THREE.RepeatWrapping;
  flakeTex.repeat.set(36, 18);
  flakeTex.generateMipmaps = true;
  flakeTex.minFilter = THREE.LinearMipmapLinearFilter;
  flakeTex.magFilter = THREE.LinearFilter;
  flakeTex.needsUpdate = true;
  return flakeTex;
}

// --- liveries --------------------------------------------------------------------
// Paint, graphics and baked shading in one texture: x along the car (rear -> front), rows around it
// (the +x side centred on the canvas's top and bottom edges, the -x side on its middle, the car's top
// at three quarters of the way down, its floor at one quarter). Graphics are drawn in metres on a side view (x from the
// rear bumper, y up from the ground) and stamped onto both sides.
const liveryCache = new Map(); // key -> texture (small LRU; a race needs at most 9 at once)
const hexCss = (h) => `#${h.toString(16).padStart(6, '0')}`;

function liveryPalette(paintHex) {
  const pc = new THREE.Color(paintHex);
  const hsl = {};
  pc.getHSL(hsl);
  const lum = 0.2126 * pc.r + 0.7152 * pc.g + 0.0722 * pc.b;
  const light = lum > 0.45 ? '#15161a' : '#f3f3f3';
  const accent = hsl.s < 0.25
    ? (hsl.l > 0.5 ? '#e8163c' : '#ff8a00')
    : `#${new THREE.Color().setHSL((hsl.h + 0.5) % 1, 0.9, hsl.l > 0.5 ? 0.38 : 0.58).getHexString()}`;
  return { base: hexCss(paintHex), light, accent, lum };
}

function liveryTexture(styleId, S, paintHex) {
  const key = `${styleId}:${paintHex}`;
  if (liveryCache.has(key)) {
    const t = liveryCache.get(key);
    liveryCache.delete(key);
    liveryCache.set(key, t);
    return t;
  }
  const W = 1024, H = IS_MOBILE ? 512 : 1024, L = S.length;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const pal = liveryPalette(paintHex);
  g.fillStyle = pal.base;
  g.fillRect(0, 0, W, H);

  const { midY, P, tall } = frameOf(S);
  const pu = W / L, pv = H / P; // canvas px per metre along / around the body
  const X = (m) => m * pu;
  let Y = (m) => -(m - midY) * pv;
  const ra = L / 2 - S.axles.base / 2, fa = L / 2 + S.axles.base / 2; // axle positions from the rear
  let mirror = false;
  // run fn once per side in that side's frame (+x side wraps across the top/bottom edges)
  const side = (fn) => {
    for (const [ty, flip, mir] of [[H, 1, true], [0, 1, true], [H / 2, -1, false]]) {
      g.save();
      g.beginPath(); g.rect(0, ty - (tall / 2) * pv - 2, W, tall * pv + 4); g.clip(); // (not onto the top or the floor)
      g.translate(0, ty); g.scale(1, flip); mirror = mir; fn(); g.restore();
    }
  };
  // top view: y = metres across the car from the centre line
  const top = (fn) => { const Y0 = Y; Y = (m) => -m * pv; g.save(); g.translate(0, 0.75 * H); mirror = false; fn(); g.restore(); Y = Y0; };
  const poly = (pts, fill) => {
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))));
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  };
  const line = (x0, y0, x1, y1, w, col) => {
    g.beginPath(); g.moveTo(X(x0), Y(y0)); g.lineTo(X(x1), Y(y1));
    g.lineWidth = w * pv; g.strokeStyle = col; g.lineCap = 'butt'; g.stroke();
  };
  // text h metres tall, reading correctly on both sides
  const text = (str, x, y, h, fill, { stroke = null, box = null, weight = 800 } = {}) => {
    g.save();
    g.translate(X(x), Y(y));
    g.scale(mirror ? -1 : 1, pv / pu);
    g.font = `italic ${weight} ${h * pu * 1.25}px Bahnschrift, 'Arial Narrow', 'Segoe UI', sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const w = g.measureText(str).width;
    if (box) { g.fillStyle = box; g.fillRect(-w / 2 - h * pu * 0.3, -h * pu * 0.72, w + h * pu * 0.6, h * pu * 1.44); }
    if (stroke) { g.lineWidth = h * pu * 0.18; g.strokeStyle = stroke; g.lineJoin = 'round'; g.strokeText(str, 0, 0); }
    g.fillStyle = fill;
    g.fillText(str, 0, 0);
    g.restore();
  };

  if (styleId === 'wedge') { // VIPER: black below the fold, a blade of light along it
    side(() => {
      poly([[0, 0.56], [L, 0.3], [L, 0], [0, 0]], '#111216');
      poly([[ra + 0.5, 0.6], [L, 0.33], [L, 0.36], [ra + 0.42, 0.68]], pal.light);
      text('SLAM', L / 2 + 0.05, 0.36, 0.14, pal.accent);
    });
    top(() => { for (const s of [-1, 1]) poly([[fa - 0.75, s * 0.1], [L, s * 0.06], [L, s * 0.2], [fa - 0.75, s * 0.42]], pal.light); });
  } else if (styleId === 'gt') { // BOLT: a pale band over the nose, a coach line, a roundel
    const gold = pal.lum > 0.55 ? '#6a4a10' : '#e0b860';
    side(() => { line(0.2, 0.66, L - 0.4, 0.62, 0.018, gold); line(0.2, 0.7, L - 0.45, 0.66, 0.008, gold); });
    top(() => {
      poly([[fa + 0.74, -1.2], [fa + 0.88, -1.2], [fa + 0.88, 1.2], [fa + 0.74, 1.2]], pal.light);
      for (const s of [-1, 1]) line(0, s * 0.15, L, s * 0.15, 0.012, gold);
    });
  } else if (styleId === 'hatch') { // RAPTOR: a chequered belt
    side(() => {
      const sq = 0.085;
      for (let i = 0; i < 42; i++) for (let r = 0; r < 3; r++) if ((i + r) % 2) poly([[i * sq, 0.27 + r * sq], [(i + 1) * sq, 0.27 + r * sq], [(i + 1) * sq, 0.27 + (r + 1) * sq], [i * sq, 0.27 + (r + 1) * sq]], pal.light);
      line(0, 0.27, L, 0.27, 0.02, pal.accent); line(0, 0.27 + sq * 3, L, 0.27 + sq * 3, 0.02, pal.accent);
      text('RAPTOR', L * 0.5 - 0.42, 0.72, 0.13, pal.light);
    });
  } else if (styleId === 'muscle') { // TITAN: hot-rod flames licking back from the nose
    side(() => {
      const grd = g.createLinearGradient(X(L), 0, X(L * 0.45), 0);
      grd.addColorStop(0, '#fff2a0'); grd.addColorStop(0.35, '#ffb020'); grd.addColorStop(0.75, '#ff4a10'); grd.addColorStop(1, '#c01010');
      g.beginPath();
      g.moveTo(X(L), Y(0.3));
      let px = L, py = 0.3;
      for (const [ty, tx] of [[0.36, 0.56], [0.47, 0.44], [0.58, 0.6], [0.68, 0.48], [0.78, 0.64]]) {
        const tipX = L * tx;
        g.bezierCurveTo(X(px - 0.4), Y(py), X(tipX + 0.35), Y(ty - 0.05), X(tipX), Y(ty));
        g.bezierCurveTo(X(tipX + 0.3), Y(ty + 0.03), X(L * 0.78), Y(ty + 0.02), X(L * 0.82), Y(ty + 0.05));
        px = L * 0.82; py = ty + 0.05;
      }
      g.lineTo(X(L), Y(0.86));
      g.closePath();
      g.fillStyle = grd; g.fill();
      g.lineWidth = 0.012 * pv; g.strokeStyle = '#3a0804'; g.stroke();
    });
  } else if (styleId === 'hyper') { // PHANTOM: a dark waist that breaks up towards the tail, neon edges
    const bars = [[ra + 1.15, 0.95], [ra + 0.92, 0.16], [ra + 0.72, 0.11], [ra + 0.56, 0.07], [ra + 0.43, 0.04]];
    side(() => {
      for (const [x, w] of bars) poly([[x, 1.2], [x + w, 1.2], [x + w - 0.4, 0], [x - 0.4, 0]], '#121317');
      line(fa - 0.7, 0.3, L, 0.24, 0.03, pal.accent);
    });
    top(() => {
      for (const [x, w] of bars) poly([[x, -1.2], [x + w, -1.2], [x + w, 1.2], [x, 1.2]], '#121317');
      for (const s of [-1, 1]) line(fa - 0.7, s * 0.55, L, s * 0.55, 0.03, pal.accent);
    });
  } else if (styleId === 'rally') { // ROGUE: a slashed door, sponsor panels
    side(() => {
      poly([[L * 0.5 + 0.3, 0.4], [L * 0.5 + 0.75, 1.3], [L, 1.3], [L, 0.4]], pal.light);
      poly([[L * 0.5 + 0.12, 0.4], [L * 0.5 + 0.57, 1.3], [L * 0.5 + 0.68, 1.3], [L * 0.5 + 0.23, 0.4]], pal.accent);
      text('ROGUE', 0.52, 1.07, 0.14, pal.light);
    });
    top(() => { poly([[L * 0.72, -1.2], [L, -1.2], [L, 1.2], [L * 0.72, 1.2]], pal.light); poly([[L * 0.72, -0.2], [L, -0.2], [L, 0.2], [L * 0.72, 0.2]], pal.accent); });
  } else if (styleId === 'jet') { // JETSTREAM: a grey belly, shark teeth, a black patch ahead of the glass
    side(() => {
      poly([[0, 0.5], [L * 0.6, 0.46], [L, 0.42], [L, 0], [0, 0]], '#8d949e');
      poly([[L * 0.8, 0.47], [L * 0.97, 0.45], [L * 0.8, 0.33]], '#15161a');
      for (let i = 0; i < 6; i++) { const x = L * 0.8 + i * 0.12; poly([[x, 0.465], [x + 0.1, 0.46], [x + 0.05, 0.415]], '#ffffff'); }
      text('07', L * 0.66, 0.6, 0.15, pal.light);
    });
    top(() => { poly([[L * 0.8, -0.1], [L * 0.98, -0.02], [L * 0.98, 0.02], [L * 0.8, 0.1]], '#15161a'); });
  } else if (styleId === 'star') { // PULSAR: night-blue flanks, light lines to the nose
    side(() => { poly([[0, 0.5], [L, 0.36], [L, 0], [0, 0]], '#0a0c1c'); line(0, 0.5, L, 0.36, 0.03, '#5ff0ff'); });
    top(() => { for (const s of [-1, 1]) line(L * 0.6, s * 0.3, L * 0.95, 0, 0.025, '#5ff0ff'); });
  }

  // baked shading: darker towards the floor and round the wheels, panel seams; the floor is black
  side(() => {
    const [, , , , yB, , yS] = interp(S.body, 0.5, S.sharp), grd = g.createLinearGradient(0, Y(yS), 0, Y(yB - 0.05));
    grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(0.45, 'rgba(0,0,0,0.05)'); grd.addColorStop(1, 'rgba(0,0,0,0.55)');
    g.fillStyle = grd; g.fillRect(0, Y(yS), W, Y(yB - 0.2) - Y(yS));
    if (S.open) return;
    wellsOf(S).forEach((w) => {
      g.save();
      g.translate(X(w.z + L / 2), Y(w.y)); g.scale(pu, pv);
      const a = g.createRadialGradient(0, 0, w.r, 0, 0, w.r + 0.13);
      a.addColorStop(0, 'rgba(0,0,0,0.5)'); a.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = a; g.fillRect(-1, -1, 2, 2);
      g.restore();
    });
    const cab = S.cabin, x1 = (cab[cab.length - 1][0] - 0.03) * L, x0 = Math.max(cab[1][0] * L, ra + S.axles.r[1] + 0.12), sill = yB + 0.09, k = 'rgba(12,12,14,0.8)';
    line(x0, sill, x0 - 0.05, yS, 0.01, k); line(x1, sill, x1 - 0.04, yS, 0.01, k); line(x0, sill, x1, sill, 0.01, k);
    line(x0 + 0.07, yS - 0.13, x0 + 0.24, yS - 0.13, 0.025, 'rgba(12,12,14,0.9)');
  });
  g.fillStyle = '#060607';
  g.fillRect(0, 0.25 * H - 0.05 * H, W, 0.1 * H);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  liveryCache.set(key, t);
  while (liveryCache.size > 14) {
    const [k, old] = liveryCache.entries().next().value;
    liveryCache.delete(k);
    old.dispose();
  }
  return t;
}

// --- geometry helpers -----------------------------------------------------------
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), SC = new THREE.Vector3();
function xf(geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  E.set(rx, ry, rz);
  Q.setFromEuler(E);
  M4.compose(V.set(x, y, z), Q, SC.set(sx, sy, sz));
  return geo.applyMatrix4(M4);
}

function mergeClean(list, keepUv = false) {
  const clean = list.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    if (!n.attributes.normal) n.computeVertexNormals();
    for (const k of Object.keys(n.attributes)) if (!(k === 'position' || k === 'normal' || (keepUv && k === 'uv'))) n.deleteAttribute(k);
    // parts without their own uvs sample a plain patch of the body texture (rear of the roof line)
    if (keepUv && !n.attributes.uv) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2).map((_, i) => (i % 2 ? 0.25 : 0.01)), 2));
    return n;
  });
  return mergeGeometries(clean, false);
}

class Parts {
  constructor() { this.b = {}; }
  add(key, geo, keepUv = false) {
    if (!keepUv && geo.attributes.uv) geo.deleteAttribute('uv');
    (this.b[key] ||= []).push(geo);
    return geo;
  }
  box(key, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) { return this.add(key, xf(new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz)); }
  // cylinder whose axis points along z (lamps, exhausts)
  tube(key, r, len, seg, x, y, z, r2 = r, open = false) { return this.add(key, xf(new THREE.CylinderGeometry(r, r2, len, seg, 1, open), x, y, z, Math.PI / 2)); }
  // one geometry per material
  merge() { return Object.fromEntries(Object.entries(this.b).map(([k, list]) => [k, mergeClean(list, true)])); }
}

// --- shared materials / textures --------------------------------------------------
const shared = {};
const texCache = new Map();
function sharedMats() {
  if (shared.glass) return shared;
  shared.glass = new THREE.MeshPhysicalMaterial({ color: 0x07090d, metalness: 0.25, roughness: 0.05, envMapIntensity: 1.7 });
  shared.tire = new THREE.MeshStandardMaterial({ color: 0x111113, roughness: 0.85 });
  shared.trim = new THREE.MeshStandardMaterial({ color: 0x0d0e11, metalness: 0.3, roughness: 0.55 });
  shared.carbon = new THREE.MeshStandardMaterial({ color: 0x1a1c20, metalness: 0.5, roughness: 0.3 });
  shared.chrome = new THREE.MeshStandardMaterial({ color: 0xdddddd, metalness: 1, roughness: 0.14 });
  shared.rimMats = {
    chrome: new THREE.MeshStandardMaterial({ color: 0xd8dce4, metalness: 1, roughness: 0.16 }),
    gunmetal: new THREE.MeshStandardMaterial({ color: 0x3a3d44, metalness: 0.9, roughness: 0.3 }),
    white: new THREE.MeshStandardMaterial({ color: 0xf0f0f0, metalness: 0.3, roughness: 0.35 }),
    black: new THREE.MeshStandardMaterial({ color: 0x141416, metalness: 0.6, roughness: 0.35 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xd4a32a, metalness: 1, roughness: 0.28 }),
  };
  shared.rimDark = new THREE.MeshStandardMaterial({ color: 0x1a1b1f, metalness: 0.6, roughness: 0.4 });
  shared.calipers = new Map();
  shared.shadowTex = radialTexture('rgba(0,0,0,0.85)', 'rgba(0,0,0,0)');
  shared.gun = shared.rimMats.gunmetal;
  shared.gold = shared.rimMats.gold;
  shared.red = new THREE.MeshStandardMaterial({ color: 0xff1a30, metalness: 0.4, roughness: 0.35, emissive: 0x500008 }); // wheel lips
  shared.neon = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff2fd0).multiplyScalar(2.6) });
  shared.amberPaint = new THREE.MeshStandardMaterial({ color: 0xff7a00, metalness: 0.2, roughness: 0.45 }); // springs
  shared.caliperGeo = new THREE.BoxGeometry(1, 1, 1);
  shared.decalGeo = new THREE.PlaneGeometry(0.4, 0.4);
  shared.plateGeo = new THREE.PlaneGeometry(0.44, 0.13);
  shared.plateMat = new THREE.MeshStandardMaterial({ map: plateTexture(), roughness: 0.5 });
  return shared;
}

function caliperMat(hex) {
  if (!shared.calipers.has(hex)) shared.calipers.set(hex, new THREE.MeshStandardMaterial({ color: hex, roughness: 0.4, metalness: 0.3 }));
  return shared.calipers.get(hex);
}

function plateTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 72;
  const g = c.getContext('2d');
  g.fillStyle = '#f4f1e6'; g.fillRect(0, 0, 256, 72);
  g.strokeStyle = '#222'; g.lineWidth = 6; g.strokeRect(3, 3, 250, 66);
  g.fillStyle = '#1a1a1a'; g.font = 'bold 48px Bahnschrift, "Segoe UI", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('SLAMLINE', 128, 38, 232);
  const t = markText(new THREE.CanvasTexture(c)); // reads the right way round in a mirrored race too
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function numberTexture(num, square) {
  const key = `${num}-${square}`;
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#f6f6f6';
  if (square) { g.beginPath(); g.roundRect(6, 14, 116, 100, 14); g.fill(); } else { g.beginPath(); g.arc(64, 64, 58, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = '#111';
  g.font = 'italic 900 78px Bahnschrift, "Segoe UI", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(num), 64, 70);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return t;
}

// --- wheels -----------------------------------------------------------------------
const WHEEL_STYLES = {
  holes: { holes: 5 }, // a flat dish with five round holes
  wire: { spokes: 28, w: 0.022, twist: 0.5 },
  spoke5: { spokes: 8, w: 0.13 },
  dish: { spokes: 5, w: 0.2, bolts: true },
  disc: { spokes: 3, w: 0.05, cover: true },
  rally: { spokes: 6, w: 0.16, bolts: true },
  turbine: { spokes: 14, w: 0.06, twist: 0.35 },
  halo: { spokes: 0, cover: true, ring: true },
};

// a tyre of radius and width 1, lying along x; rim: how much of it the rim fills
function tyreGeo(rim) {
  const pts = [[rim - 0.02, -0.4], [rim, -0.5], [0.9, -0.5], [0.97, -0.44], [1, -0.34], [1, 0.34], [0.97, 0.44], [0.9, 0.5], [rim, 0.5], [rim - 0.02, 0.4]];
  return toCreasedNormals(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 30).rotateZ(Math.PI / 2), 0.6);
}

// the merged parts of a wheel: { tire, dark, rim, chrome, glow ... }, made once per kind of car and axle.
// ws: the shape, one of the above or an earned one's (cosmetics.js, WHEELS): spokes of width w, twisted or
// leaning over (swirl; cross: both ways, a lattice), on a solid disc or not, saw teeth, a coloured lip or ring
function wheelParts(S, k, ws = WHEEL_STYLES[S.wheel.style]) {
  const r = S.axles.r[k], width = S.axles.w[k], R = S.chunky ? 0.58 : 0.72, p = new Parts();
  p.add('tire', tyreGeo(R).scale(width, r, r));
  if (S.chunky) for (let i = 0; i < 22; i++) for (const sx of [-1, 1]) p.add('tire', xf(new THREE.BoxGeometry(width * 0.4, 0.035, 0.07).translate(sx * width * 0.27, r + 0.004, 0), 0, 0, 0, ((i + (sx > 0 ? 0.5 : 0)) / 22) * Math.PI * 2));
  const disc = (key, rr, w, seg = 28) => p.add(key, xf(new THREE.CylinderGeometry(rr * r, rr * r, w, seg), 0, 0, 0, 0, 0, Math.PI / 2));
  const full = ws.disc && !ws.teeth;
  disc(ws.holes || ws.cover || full ? 'rim' : 'dark', R, width * (ws.cover ? 0.96 : ws.holes || full ? 0.86 : 0.55));
  if (ws.teeth) disc('rim', R * 0.7, width * 0.88);
  for (const sx of [-1, 1]) {
    p.add(ws.lip || 'rim', new THREE.TorusGeometry((R - 0.02) * r, 0.035 * r, 6, 30).rotateY(Math.PI / 2).translate(sx * width * 0.47, 0, 0));
    const x = sx * width * 0.44;
    for (let i = 0; i < ws.spokes * (ws.cross ? 2 : 1); i++) p.add(ws.cover ? 'dark' : 'rim', xf(new THREE.BoxGeometry(0.03 + (ws.cover ? 0.012 : 0), (R - 0.1) * r, ws.w * r).rotateX(ws.swirl ? (i < ws.spokes ? ws.swirl : -ws.swirl) : 0).translate(0, (R / 2) * r, 0), x + (ws.cover ? sx * 0.012 : 0), 0, 0, (i / ws.spokes) * Math.PI * 2, 0, sx * (ws.twist || 0) * 0.35));
    if (ws.holes) for (let i = 0; i < ws.holes; i++) { const a = (i / ws.holes) * Math.PI * 2; p.add('dark', xf(new THREE.CylinderGeometry(0.17 * r, 0.17 * r, 0.02, 16), sx * width * 0.432, Math.cos(a) * 0.42 * r, Math.sin(a) * 0.42 * r, 0, 0, Math.PI / 2)); }
    if (ws.bolts) for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * Math.PI * 2; p.add('chrome', xf(new THREE.CylinderGeometry(0.03 * r, 0.03 * r, 0.04, 6), sx * width * 0.47, Math.cos(a) * 0.2 * r, Math.sin(a) * 0.2 * r, 0, 0, Math.PI / 2)); }
    if (ws.teeth) for (let i = 0; i < ws.teeth; i++) p.add('rim', xf(new THREE.CylinderGeometry(0.13 * r, 0.13 * r, 0.03, 3).rotateZ(Math.PI / 2).rotateX(0.5).translate(0, (R - 0.19) * r, 0), x, 0, 0, (i / ws.teeth) * Math.PI * 2));
    if (ws.ring) p.add(ws.ring === true ? 'glow' : ws.ring, new THREE.TorusGeometry(0.5 * r, 0.03 * r, 6, 30).rotateY(Math.PI / 2).translate(sx * width * 0.485, 0, 0));
  }
  disc('chrome', 0.13, width * 1.0, 12);
  return p.merge();
}

// --- the static parts of a car ------------------------------------------------------
// the wheels of one kind of car, [front, rear]: its own, or an earned set
const wheelSets = new Map();
function wheelSet(styleId, w) {
  if (!w.look) return buildStyle(styleId).wheels;
  const key = `${styleId}:${w.id}`;
  if (!wheelSets.has(key)) wheelSets.set(key, [0, 1].map((k) => wheelParts(BODIES[styleId], k, w.look)));
  return wheelSets.get(key);
}

const builds = new Map(); // style -> { geo: { material: geometry }, wheels: [front, rear], exhausts, sideX }
function buildStyle(styleId) {
  if (builds.has(styleId)) return builds.get(styleId);
  const S = BODIES[styleId], L = S.length, p = new Parts(), wells = wellsOf(S);
  const z = (u) => (u - 0.5) * L;
  // half width of the body at height y
  const sideX = (u, y) => {
    const [wB, wM, wS, , yB, yM, yS] = interp(S.body, u, S.sharp);
    if (y <= yM) return wB + (wM - wB) * Math.max(0, Math.min(1, (y - yB) / (yM - yB)));
    return wM + (wS - wM) * Math.min(1, (y - yM) / (yS - yM));
  };
  p.add('paint', bodySkin(S, S.body, { wells: S.open ? [] : wells }), true);
  if (S.pods) for (const s of [-1, 1]) p.add('paint', plainUv(bodySkin(S, S.pods, { x0: s * S.axles.x[0], wells, pod: true })), true);
  p.add('glass', cabinSkin(S));
  const beam = (key, a, b, w, h) => {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length();
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(B, A, Math.abs(d.y) / len > 0.98 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0)));
    return p.add(key, new THREE.BoxGeometry(w, h, len).applyQuaternion(q).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2));
  };
  if (S.roof) {
    const mat = S.roofMat || 'paint', cab = S.cabin, [ra, rb] = S.roof;
    p.add(mat, roofSkin(S), true);
    // pillars down the corners of the glass, a dark one between the doors
    const corner = (u, s) => { const [, wT, , yT] = interp(cab, u, S.sharp); return [s * (wT - 0.008), yT - 0.004, z(u)]; };
    for (const s of [-1, 1]) {
      for (const [from, to] of [[rb, cab[cab.length - 1][0]], [ra, cab[0][0]]]) {
        const N = S.sharp ? 1 : 4, us = S.sharp ? [from, ...cab.map((k) => k[0]).filter((u) => (u - from) * (u - to) < 0).sort((a, b) => Math.abs(a - from) - Math.abs(b - from)), to] : Array.from({ length: N + 1 }, (_, i) => from + (to - from) * (i / N));
        for (let i = 0; i < us.length - 1; i++) beam(mat, corner(us[i], s), corner(us[i + 1], s), 0.055, 0.035);
      }
      if (S.corner) continue; // (the rounded ones have a single side window)
      const um = ra + (rb - ra) * 0.45, [wB, wT, yB, yT] = interp(cab, um, S.sharp);
      beam('trim', [s * wB, yB, z(um) - 0.05], [s * (wT + 0.004), yT, z(um)], 0.02, 0.09);
    }
  }
  // the edge of each wheel opening: a thin lip, or a wide flare
  if (!S.open) {
    const [mat, wide, thick] = S.flare || ['paint', 0, 0.018];
    for (const w of wells) for (const s of [-1, 1]) {
      if (!S.flare) { // (follows the body in and out)
        const path = Array.from({ length: 15 }, (_, i) => { const a = (i / 14) * Math.PI, y = w.y + Math.sin(a) * w.r, zz = w.z + Math.cos(a) * w.r; return new THREE.Vector3(s * (sideX(zz / L + 0.5, y) - 0.004), y, zz); });
        p.add(mat, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path), 22, thick, 6));
        continue;
      }
      const x = sideX(w.z / L + 0.5, w.y + 0.1) - 0.012;
      p.add(mat, new THREE.TorusGeometry(w.r + thick * 0.4, thick, 6, 26, Math.PI).rotateY(Math.PI / 2).scale(wide / thick / 2, 1, 1).translate(s * (x + wide * 0.2), w.y, w.z));
    }
  }

  const tail = z((S.pods || S.body)[0][0]), nose = z(S.body[S.body.length - 1][0]), exhausts = [];
  const extrude = (pts, t) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b))), { depth: t, bevelEnabled: false });
  S.build({
    p, z, sideX, beam, exhausts, tail, nose, frontZ: wells[0].z, rearZ: wells[1].z,
    both: (fn) => { fn(-1); fn(1); },
    add: (key, geo, x, y, zz) => p.add(key, geo.translate(x, y, zz)),
    // an upright plate, outline [z, y]; at: [x, y, z, lean] moves it afterwards
    fin: (key, pts, x, t, at = null) => {
      const g = extrude(pts, t).rotateY(-Math.PI / 2).translate(x + t / 2, 0, 0);
      return p.add(key, at ? xf(g, at[0], at[1], at[2], 0, 0, at[3]) : g);
    },
    // a lying plate, outline [x, z], tilted back (rx) or sideways (rz) about its own place
    slab: (key, pts, y, t, rx = 0, rz = 0) => {
      const cz = pts.reduce((a, q) => a + q[1], 0) / pts.length, x0 = rz ? pts[0][0] : 0;
      return p.add(key, xf(extrude(pts, t).rotateX(Math.PI / 2).translate(-x0, t / 2, -cz), x0, y, cz, rx, 0, rz));
    },
    oval: (w, h, t) => new THREE.CylinderGeometry(1, 1, t, 30).rotateX(Math.PI / 2).scale(w, h, 1),
    ovalRing: (w, h, t) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 24 }, (_, i) => new THREE.Vector3(Math.cos((i / 24) * Math.PI * 2) * w, Math.sin((i / 24) * Math.PI * 2) * h, 0)), true), 40, t, 7, true),
    cylX: (r, len) => new THREE.CylinderGeometry(r, r, len, 12).rotateZ(Math.PI / 2),
    ball: (r) => new THREE.SphereGeometry(r, 14, 10),
    dart: (r, len) => new THREE.LatheGeometry([[0, -len / 2], [r, -len / 2], [r, len * 0.3], [r * 0.5, len * 0.43], [0, len / 2]].map(([a, b]) => new THREE.Vector2(a, b)), 12).rotateX(Math.PI / 2),
    // a strip over a wheel, from angle a (0 = ahead of it, half a turn = behind) on for `span`
    guard: (key, x, zz, r, w, a, span) => p.add(key, new THREE.CylinderGeometry(r, r, w, 18, 1, true, a, span).rotateZ(Math.PI / 2).translate(x, wells[0].y, zz)),
    // a box whose size changes along the car: [z, half width, bottom, top]
    box4: (key, x, rows) => p.add(key, skin(rows.slice().sort((a, b) => a[0] - b[0]).map(([zz, w, y0, y1]) => ({ z: zz, u: 0.01, half: roundHalf([[0, y0, 0, 0.25, 0.25], [w, y0, 0.04, 0.25, 0.25], [w, y1, 0.05, 0.25, 0.25], [0, y1, 0, 0.25, 0.25]], 3) })), 0.6, x), true),
    spare: (x, y, zz, r, w, tilt) => {
      p.add('tire', xf(tyreGeo(0.58).scale(w, r, r).rotateY(Math.PI / 2), x, y, zz, tilt));
      p.add('gun', xf(new THREE.CylinderGeometry(r * 0.58, r * 0.58, w * 0.7, 20).rotateX(Math.PI / 2), x, y, zz, tilt));
      p.add('gold', xf(new THREE.TorusGeometry(r * 0.5, 0.03, 6, 22).translate(0, 0, -w * 0.46), x, y, zz, tilt));
    },
    ex: (x, y, r, seg = 14) => {
      p.tube('chrome', r, 0.24, seg, x, y, tail - 0.02, r * 1.1);
      p.tube('trim', r * 0.78, 0.02, seg, x, y, tail - 0.14);
      exhausts.push([x, y, tail - 0.16]);
    },
    diffuser: (w, y, n) => {
      p.box('trim', w, 0.16, 0.34, 0, y, tail + 0.1, 0.3);
      for (let k = 0; k < n; k++) p.box('carbon', 0.025, 0.2, 0.4, (k / (n - 1) - 0.5) * w * 0.92, y - 0.06, tail + 0.06);
    },
    splitter: (hw, y) => p.box('carbon', hw * 2, 0.035, 0.4, 0, y, nose - 0.13),
    mirrors: (u, y, key = 'paint') => {
      const [wB] = interp(S.cabin, u, S.sharp);
      for (const s of [-1, 1]) { p.box(key, 0.17, 0.1, 0.09, s * (wB + 0.14), y + 0.06, z(u)); beam('trim', [s * (wB - 0.02), y - 0.02, z(u)], [s * (wB + 0.1), y + 0.03, z(u)], 0.03, 0.03); p.box('chrome', 0.14, 0.075, 0.005, s * (wB + 0.14), y + 0.06, z(u) - 0.047); }
    },
    plate: (y) => { p.plate = [y, tail - 0.03]; },
  });
  const out = { geo: p.merge(), plate: p.plate, wheels: [wheelParts(S, 0), wheelParts(S, 1)], exhausts: exhausts.map((e) => new THREE.Vector3(...e)), sideX };
  builds.set(styleId, out);
  return out;
}

// a pod shows the plain paint: every point of it looks at the same patch of the livery
function plainUv(g) {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) if (uv.getY(i) > -0.24 && uv.getY(i) < 0.74) uv.setXY(i, 0.01, 0.25);
  return g;
}

// --- the car --------------------------------------------------------------------
// finish: undefined (metallic paint), 'metal' (brushed metal) or 'chrome' (mirror); wheels: an id (cosmetics.js, WHEELS)
export function buildCar(styleId, paintHex, { underglow = null, number = null, finish = null, wheels: rims = 'stock' } = {}) {
  if (!BODIES[styleId]) styleId = CAR_STYLES[0];
  const S = BODIES[styleId], L = S.length, mats = sharedMats(), B = buildStyle(styleId);
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const paint = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, metalness: 0.6, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.3, side: THREE.DoubleSide,
    normalMap: flakeNormalTexture(), normalScale: new THREE.Vector2(0.14, 0.14),
  });
  const stripe = new THREE.MeshPhysicalMaterial({ color: 0xf2f2f2, metalness: 0.2, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.05 });
  // paint, finish and the stripe that contrasts with it (also used to repaint in the showroom)
  const applyPaint = (hex, fin) => {
    paint.map = liveryTexture(styleId, S, hex);
    Object.assign(paint, { metalness: 0.6, roughness: 0.38, clearcoat: 1, envMapIntensity: 1.3 });
    if (fin === 'chrome') Object.assign(paint, { metalness: 1, roughness: 0.12, clearcoat: 0.4, envMapIntensity: 1.8 });
    else if (fin === 'metal') Object.assign(paint, { metalness: 0.95, roughness: 0.3, envMapIntensity: 1.5 });
    const pc = new THREE.Color(hex);
    stripe.color.setHex(0.2126 * pc.r + 0.7152 * pc.g + 0.0722 * pc.b > 0.45 ? 0x121316 : 0xf2f2f2);
  };
  applyPaint(paintHex, finish);
  const light = (hex, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k) });
  const headMat = light(0xe8f2ff, 5), tailMat = light(0xff1028, 2.5), amberMat = light(0xffb040, 3), glowMat = light(0x30e8ff, 2.6), burnerMat = light(0xff7a20, 2.8);

  const own = { paint, stripe, head: headMat, tail: tailMat, amber: amberMat, glow: glowMat, burner: burnerMat };
  for (const [key, geo] of Object.entries(B.geo)) {
    const mesh = new THREE.Mesh(geo, own[key] || mats[key]);
    mesh.castShadow = !['head', 'tail', 'amber', 'glow', 'burner'].includes(key);
    mesh.receiveShadow = key === 'paint';
    body.add(mesh);
  }

  const wheels = [];
  for (const [side, k] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) {
    const group = new THREE.Group(), spin = new THREE.Group(), r = S.axles.r[k], width = S.axles.w[k];
    // brake caliper: steers with the wheel but does not spin
    const cal = new THREE.Mesh(shared.caliperGeo, caliperMat(S.caliper));
    cal.scale.set(width * 0.72, 0.28 * r, 0.42 * r);
    cal.position.set(0, 0.36 * r, -0.12 * r);
    group.add(spin, cal);
    group.position.set(side * S.axles.x[k], r, (k ? -1 : 1) * S.axles.base / 2);
    root.add(group);
    wheels.push({ group, spin, front: k === 0, side, r });
  }
  const setWheels = (id) => {
    const w = byId(WHEELS, id), set = wheelSet(styleId, w);
    for (const o of wheels) {
      o.spin.clear();
      for (const [key, geo] of Object.entries(set[o.front ? 0 : 1])) {
        const m = new THREE.Mesh(geo, key === 'rim' ? mats.rimMats[w.rim || S.wheel.rim] : key === 'glow' ? glowMat : key === 'dark' ? mats.rimDark : mats[key]);
        m.castShadow = key === 'tire';
        o.spin.add(m);
      }
    }
  };
  setWheels(rims);

  // decals: racing numbers, licence plate
  const decals = [];
  if (number !== null && ['hatch', 'muscle', 'rally'].includes(styleId)) {
    const m = new THREE.MeshBasicMaterial({ map: numberTexture(number, styleId === 'rally'), transparent: true, polygonOffset: true, polygonOffsetFactor: -2 });
    const u = styleId === 'muscle' ? 0.42 : 0.5, [, , , , yB, yM] = interp(S.body, u), y = yM + (styleId === 'rally' ? 0.1 : 0.06);
    for (const sx of [-1, 1]) {
      const d = new THREE.Mesh(shared.decalGeo, m);
      d.position.set(sx * (B.sideX(u, yM) + 0.012), Math.max(y, yB + 0.24), (u - 0.5) * L);
      d.rotation.y = sx * Math.PI / 2;
      body.add(d);
    }
    decals.push(m);
  }
  if (B.plate) {
    const pl = new THREE.Mesh(shared.plateGeo, mats.plateMat);
    pl.position.set(0, B.plate[0], B.plate[1]);
    pl.rotation.y = Math.PI;
    body.add(pl);
  }

  // contact shadow
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.7, L + 0.8), new THREE.MeshBasicMaterial({ map: mats.shadowTex, transparent: true, depthWrite: false, opacity: 0.75 }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  shadow.renderOrder = 1;
  root.add(shadow);

  let ug = null;
  if (underglow) {
    const glowTex = radialTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)');
    ug = new THREE.Mesh(new THREE.PlaneGeometry(3.4, L + 1.4), new THREE.MeshBasicMaterial({ map: glowTex, color: new THREE.Color(underglow).multiplyScalar(1.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    ug.rotation.x = -Math.PI / 2;
    ug.position.y = 0.06;
    root.add(ug);
    decals.push(ug.material);
  }

  return {
    root, body, wheels, paint, tailMat, headMat, exhausts: B.exhausts, shadow,
    length: L, halfBase: S.axles.base / 2, eye: S.eye,
    ownMaterials: [paint, stripe, headMat, tailMat, amberMat, glowMat, burnerMat, shadow.material, ...decals],
    ownGeometry: [shadow.geometry, ...(ug ? [ug.geometry] : [])],
    setBrake(on) { tailMat.color.setHex(0xff1028).multiplyScalar(on ? 7 : 2.5); },
    // a new paint without rebuilding the car (the paint picker); the underglow follows it
    setPaint(hex, fin = null) {
      applyPaint(hex, fin);
      if (ug) ug.material.color.setHex(hex).multiplyScalar(1.6);
    },
    setWheels,
    setGhost(on) { root.visible = on ? (Math.floor(performance.now() / 90) % 2 === 0) : true; },
  };
}

// (the shapes stay: the next car of that kind uses them)
export function disposeCar(car) {
  for (const g of car.ownGeometry) g.dispose();
  for (const m of car.ownMaterials) m.dispose();
}

// build every kind of car's shapes in quiet moments (the title screen), so turning the wheel on the car
// screen never waits for one
export async function prepareCars() {
  for (const id of CAR_STYLES) { buildStyle(id); await new Promise((r) => setTimeout(r, 40)); }
}
