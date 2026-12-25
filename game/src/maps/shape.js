// Building blocks for track centrelines (pure data, no three.js): used by layouts.js and by the maps
// that keep their layout in a file of their own (<map>.data.js).

// Every layout is scaled up from its design size (longer laps, room for the shortcuts).
export const LAYOUT_SCALE = 1.2;

// MAGMA CORE's kind of loop-the-loop needs a sideways jog in the road: its exit comes down `offset`
// metres (world) to the right of its entry, `along` metres on.
export const LOOP_JOG = { along: 74, offset: 24 }; // world metres between the jog's two corners

// Star-shaped loop: radius varies with a few harmonics, so it can never self-intersect.
export function radial({ count, R, harmonics, sx = 1, sz = 1, elevation, rot = 0 }) {
  const pts = [];
  for (let i = 0; i < count; i++) {
    const th = (i / count) * Math.PI * 2;
    let r = 1;
    for (const [k, amp, ph] of harmonics) r += amp * Math.sin(k * th + ph);
    r *= R;
    const a = th + rot;
    pts.push([Math.cos(a) * r * sx, elevation(th), Math.sin(a) * r * sz]);
  }
  return pts;
}

// Polyline with every corner replaced by a circular fillet; straights get evenly spaced points.
export function filleted(corners, radius, y = () => 0, spacing = 45) {
  const m = corners.length;
  const arcs = [];
  for (let i = 0; i < m; i++) {
    const A = corners[(i - 1 + m) % m], P = corners[i], B = corners[(i + 1) % m];
    let d1x = P[0] - A[0], d1z = P[1] - A[1];
    let d2x = B[0] - P[0], d2z = B[1] - P[1];
    const l1 = Math.hypot(d1x, d1z), l2 = Math.hypot(d2x, d2z);
    d1x /= l1; d1z /= l1; d2x /= l2; d2z /= l2;
    const turn = Math.atan2(d1x * d2z - d1z * d2x, d1x * d2x + d1z * d2z);
    const r = Array.isArray(radius) ? radius[i] : radius;
    const t = r * Math.tan(Math.abs(turn) / 2);
    const S = [P[0] - d1x * t, P[1] - d1z * t];
    // left normal of d1 is (-d1z, d1x); centre lies on the inside of the turn
    const side = Math.sign(turn);
    const C = [S[0] - d1z * r * side, S[1] + d1x * r * side];
    const a0 = Math.atan2(S[1] - C[1], S[0] - C[0]);
    const steps = Math.max(2, Math.ceil(Math.abs(turn) / (Math.PI / 10)));
    const pts = [];
    for (let k = 0; k <= steps; k++) {
      const a = a0 + turn * (k / steps);
      pts.push([C[0] + Math.cos(a) * r, C[1] + Math.sin(a) * r]);
    }
    arcs.push(pts);
  }
  const out = [];
  for (let i = 0; i < m; i++) {
    const arc = arcs[i];
    for (const p of arc) out.push(p);
    const end = arc[arc.length - 1], next = arcs[(i + 1) % m][0];
    const len = Math.hypot(next[0] - end[0], next[1] - end[1]);
    const k = Math.floor(len / spacing);
    for (let j = 1; j < k; j++) {
      const f = j / k;
      out.push([end[0] + (next[0] - end[0]) * f, end[1] + (next[1] - end[1]) * f]);
    }
  }
  return out.map(([x, z]) => [x, y(x, z), z]);
}

// a closed loop of points starting from the one nearest (x, z) instead (that's the start line)
export function startAt(points, x, z) {
  let k = 0;
  points.forEach((p, i) => { if (Math.hypot(p[0] - x, p[2] - z) < Math.hypot(points[k][0] - x, points[k][2] - z)) k = i; });
  return [...points.slice(k), ...points.slice(0, k)];
}
