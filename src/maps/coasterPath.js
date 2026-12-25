// The line a roller coaster runs on (pure logic, no three.js): a closed 3D curve through a list of
// nodes, banked like a real one, with the speed a train has at every metre of it: pulled up the lift
// at a crawl, slow over the crests, fast in the dips, held in the brakes and the station. Trains
// follow one timetable, so any number of them, evenly spread, never meet.

// side view of a loop for a loop length of 1 (the shape the road's own loops have: rail.js)
const LOOP = (() => {
  const N = 400, a = [0], h = [0], ang = [0];
  let x = 0, y = 0, th = 0;
  for (let i = 0; i < N; i++) {
    const d = (4 * Math.PI * Math.sin((Math.PI * (i + 0.5)) / N) ** 2) / N, mid = th + d / 2;
    x += Math.cos(mid) / N; y += Math.sin(mid) / N; th += d;
    a.push(x); h.push(y); ang.push(th);
  }
  return { N, a, h, ang, F: x, H: Math.max(...h) };
})();

// nodes of a loop-the-loop standing at (x, y, z), entered along `heading`, `height` metres tall, its
// exit `offset` metres to the right of its entry
export function loopNodes({ x, y, z, heading, height, offset = 9, tag }) {
  const len = height / LOOP.H, tx = Math.sin(heading), tz = Math.cos(heading), rx = -tz, rz = tx, out = [], n = 30;
  for (let k = 0; k <= n; k++) {
    const i = Math.round((k / n) * LOOP.N), a = (LOOP.a[i] - LOOP.F / 2) * len, t = k / n, o = offset * (t * t * (3 - 2 * t) - 0.5), sn = Math.sin(LOOP.ang[i]);
    out.push({ x: x + tx * a + rx * o, y: y + LOOP.h[i] * len, z: z + tz * a + rz * o, up: [-sn * tx, Math.cos(LOOP.ang[i]), -sn * tz], tag: k === n >> 1 ? tag : undefined });
  }
  return out;
}

const mix = (a, b, t) => a + (b - a) * t;

export class CoasterPath {
  // nodes: { x, y, z, up (which way is up here: loops), roll (a twist, radians, eased between nodes),
  //          tag (names the place: this.u[tag] = metres along the line) }
  // zones the tags mark: 'station' - 'depart' (crawl), 'lift' - 'top' (chain), 'brake' - 'station'
  constructor(nodes, { gravity = 15, loss = 0.011, liftSpeed = 9, stationSpeed = 4.5, minSpeed = 9 } = {}) {
    const m = nodes.length, raw = [], P = (i) => nodes[((i % m) + m) % m];
    const knot = (a, b) => Math.max(1e-3, Math.sqrt(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)));
    for (let i = 0; i < m; i++) {
      const p = [P(i - 1), P(i), P(i + 1), P(i + 2)], t = [0]; // centripetal Catmull-Rom
      for (let k = 0; k < 3; k++) t.push(t[k] + knot(p[k], p[k + 1]));
      const n = Math.max(2, Math.ceil(Math.hypot(p[2].x - p[1].x, p[2].y - p[1].y, p[2].z - p[1].z) / 0.7));
      for (let j = 0; j < n; j++) {
        const f = j / n, u = mix(t[1], t[2], f), o = { i, f };
        for (const c of ['x', 'y', 'z']) {
          const l = (a, b, ta, tb) => (a * (tb - u) + b * (u - ta)) / (tb - ta);
          const a1 = l(p[0][c], p[1][c], t[0], t[1]), a2 = l(p[1][c], p[2][c], t[1], t[2]), a3 = l(p[2][c], p[3][c], t[2], t[3]);
          o[c] = l(l(a1, a2, t[0], t[2]), l(a2, a3, t[1], t[3]), t[1], t[2]);
        }
        raw.push(o);
      }
    }
    raw.push({ ...raw[0], i: m, f: 0 });
    const cum = [0];
    for (let i = 1; i < raw.length; i++) cum.push(cum[i - 1] + Math.hypot(raw[i].x - raw[i - 1].x, raw[i].y - raw[i - 1].y, raw[i].z - raw[i - 1].z));
    this.length = cum[cum.length - 1];
    const n = this.n = Math.round(this.length);
    this.step = this.length / n;
    for (const k of ['x', 'y', 'z', 'tx', 'ty', 'tz', 'ux', 'uy', 'uz', 'v', 't']) this[k] = new Float32Array(n);
    const twist = new Float32Array(n), hint = new Array(n);
    this.u = {};
    let r = 0;
    for (let k = 0; k < n; k++) {
      const s = k * this.step;
      while (cum[r + 1] < s) r++;
      const f = (s - cum[r]) / Math.max(1e-6, cum[r + 1] - cum[r]), a = raw[r], b = raw[r + 1];
      this.x[k] = mix(a.x, b.x, f); this.y[k] = mix(a.y, b.y, f); this.z[k] = mix(a.z, b.z, f);
      const A = P(a.i), B = P(a.i + 1), g = a.f, e = g * g * (3 - 2 * g);
      twist[k] = mix(A.roll || 0, B.roll || 0, e);
      hint[k] = A.up && B.up ? A.up.map((c, j) => mix(c, B.up[j], g)) : null;
    }
    for (let r2 = 0; r2 < raw.length - 1; r2++) if (raw[r2].f === 0 && P(raw[r2].i).tag) this.u[P(raw[r2].i).tag] = cum[r2];
    const w = (i) => ((i % n) + n) % n;
    for (let i = 0; i < n; i++) {
      const a = w(i - 1), b = w(i + 1), dx = this.x[b] - this.x[a], dy = this.y[b] - this.y[a], dz = this.z[b] - this.z[a], l = Math.hypot(dx, dy, dz) || 1;
      this.tx[i] = dx / l; this.ty[i] = dy / l; this.tz[i] = dz / l;
    }

    // --- speed: energy in, a little of it lost along the way ---
    const U = this.u, inside = (s, a, b) => a !== undefined && b !== undefined && (a <= b ? s >= a && s < b : s >= a || s < b);
    let v = liftSpeed;
    const from = Math.round((U.top ?? 0) / this.step);
    for (let k = 0; k < n; k++) {
      const i = w(from + k), s = i * this.step;
      const goal = inside(s, U.lift, U.top) ? liftSpeed : inside(s, U.brake, U.depart) ? stationSpeed : inside(s, U.depart, U.lift) ? liftSpeed : 0;
      if (goal) v += Math.max(-26 / v, Math.min(5 / v, goal - v)) * this.step; // brakes, tyres and chain take a few metres to bite
      else v = Math.sqrt(Math.max(minSpeed * minSpeed, v * v - 2 * gravity * (this.y[w(i + 1)] - this.y[i]) - 2 * gravity * loss * this.step));
      this.v[i] = v;
    }
    let time = 0;
    for (let i = 0; i < n; i++) { this.t[i] = time; time += this.step / this.v[i]; }
    this.period = time;

    // --- banking: lean into the bends as hard as the speed asks for; loops point at their middle ---
    let ux = new Float32Array(n), uy = new Float32Array(n), uz = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = w(i - 6), b = w(i + 6), d = 12 * this.step, k = (this.v[i] ** 2 * 0.85) / d;
      let x = (this.tx[b] - this.tx[a]) * k, z = (this.tz[b] - this.tz[a]) * k, y = gravity;
      const lean = Math.hypot(x, z), most = gravity * 2.2;
      if (lean > most) { x *= most / lean; z *= most / lean; }
      if (hint[i]) [x, y, z] = hint[i];
      const l = Math.hypot(x, y, z) || 1;
      ux[i] = x / l; uy[i] = y / l; uz[i] = z / l;
    }
    for (let pass = 0; pass < 3; pass++) {
      const q = [ux, uy, uz].map((arr) => arr.map((_, i) => { let sum = 0; for (let k = -5; k <= 5; k++) sum += arr[w(i + k)]; return sum; }));
      [ux, uy, uz] = q;
    }
    for (let i = 0; i < n; i++) {
      const tx = this.tx[i], ty = this.ty[i], tz = this.tz[i], d = ux[i] * tx + uy[i] * ty + uz[i] * tz;
      let x = ux[i] - d * tx, y = uy[i] - d * ty, z = uz[i] - d * tz;
      const l = Math.hypot(x, y, z) || 1;
      x /= l; y /= l; z /= l;
      const cs = Math.cos(twist[i]), sn = Math.sin(twist[i]); // turned round the line
      const bx = ty * z - tz * y, by = tz * x - tx * z, bz = tx * y - ty * x;
      this.ux[i] = x * cs + bx * sn; this.uy[i] = y * cs + by * sn; this.uz[i] = z * cs + bz * sn;
    }
    // where a train is t seconds into its round, read off a table
    this.table = new Float32Array(4097);
    for (let k = 0, i = 0; k <= 4096; k++) {
      const t = (k / 4096) * this.period;
      while (i < n - 1 && this.t[i + 1] < t) i++;
      this.table[k] = (i + Math.min(1, (t - this.t[i]) * this.v[i] / this.step)) * this.step;
    }
  }

  wrap(u) { return ((u % this.length) + this.length) % this.length; }

  // metres along the line for a clock time (seconds; goes round and round)
  uAt(time) {
    const f = ((((time / this.period) % 1) + 1) % 1) * 4096, k = Math.floor(f);
    return mix(this.table[k], this.table[k + 1], f - k);
  }

  // the clock time at which a train that left at 0 is at u
  timeAt(u) { return this.t[Math.min(this.n - 1, Math.floor(this.wrap(u) / this.step))]; }

  // position and frame at u: x y z, t forward, u up, b right; v the speed there
  pose(u, out = {}) {
    const f = this.wrap(u) / this.step, i = Math.floor(f) % this.n, j = (i + 1) % this.n, k = f - Math.floor(f);
    for (const c of POSE) out[c] = mix(this[c][i], this[c][j], k);
    let l = Math.hypot(out.tx, out.ty, out.tz) || 1;
    out.tx /= l; out.ty /= l; out.tz /= l;
    const d = out.ux * out.tx + out.uy * out.ty + out.uz * out.tz;
    out.ux -= d * out.tx; out.uy -= d * out.ty; out.uz -= d * out.tz;
    l = Math.hypot(out.ux, out.uy, out.uz) || 1;
    out.ux /= l; out.uy /= l; out.uz /= l;
    out.bx = out.ty * out.uz - out.tz * out.uy; out.by = out.tz * out.ux - out.tx * out.uz; out.bz = out.tx * out.uy - out.ty * out.ux;
    return out;
  }
}
const POSE = ['x', 'y', 'z', 'tx', 'ty', 'tz', 'ux', 'uy', 'uz', 'v'];

// --- COASTER PARK's own two ------------------------------------------------------------------------
// SCREAMLINE, the star of the park: out of its station by the last bends, up the lift beside the
// start straight, down over the road and round most of the lap with it, skimming the lagoon by the
// jump. sc: the way through the station (it opens on the final lap)
export function screamline(track, sc) {
  const W = (x, y, z, o = {}) => ({ x, y, z, ...o });
  const S = (f, o = {}) => { const p = sc.path.pointAt(sc.path.length * f, STATION.lat); return { x: p.x, y: STATION.y, z: p.z, ...o }; };
  const at = track.pointAt(852, -40);
  const helix = (cx, cz, r, a0, a1, y0, y1) => { const n = Math.ceil(Math.abs(a1 - a0) / 0.55); return Array.from({ length: n + 1 }, (_, k) => { const a = mix(a0, a1, k / n); return W(cx + Math.cos(a) * r, mix(y0, y1, k / n), cz + Math.sin(a) * r); }); };
  const R = { roll: Math.PI * 2 }; // (after the barrel roll the twist stays at a full turn)
  return new CoasterPath([
    S(0.16, { tag: 'station' }), S(0.3), S(0.44), S(0.58), S(0.7, { tag: 'depart' }), W(-376, 10.5, 336), W(-420, 10.8, 312), W(-452, 11, 268), W(-466, 13, 214, { tag: 'lift' }),
    // the lift hill, side by side with the start straight
    W(-470, 30, 140), W(-470, 47, 62), W(-470, 64, -16), W(-470, 77, -82), W(-471, 81, -116, { tag: 'top' }),
    // the first drop: over the edge, across the road at the bottom and up again beyond it
    W(-472, 73, -148, { tag: 'drop' }), W(-474, 42, -198), W(-477, 18, -250), W(-480, 13.6, -296, { tag: 'over' }), W(-480, 22, -346), W(-460, 38, -402), W(-416, 44, -440), W(-362, 26, -448), W(-304, 5, -436),
    ...loopNodes({ x: at.x, y: 3.4, z: at.z, heading: Math.PI / 2, height: 42, offset: -10, tag: 'loop' }),
    W(-62, 5, -438), W(-8, 25, -434, { tag: 'hop' }), W(46, 8, -426), W(92, 13, -402),
    // low over the road before the haunted house, a barrel roll above the midway
    W(128, 14.4, -368), W(150, 9, -318), W(160, 7, -256), W(190, 16, -186), W(236, 28, -128, { tag: 'roll' }), W(290, 28, -96, { roll: Math.PI }), W(344, 22, -70, R), W(400, 9, -52, R),
    // over the road and back again on the east side
    W(462, 9, -36, R), W(520, 13.5, -4, R), W(572, 14.6, 34, R), W(612, 11, 88, R), W(600, 13.4, 148, R), W(548, 14.4, 192, R), W(498, 7, 244, R), W(466, 20, 312, R), W(412, 25, 376, R),
    // down to the lagoon: a splashdown next to the jump
    W(344, 8, 408, R), W(288, 1.1, 414, { tag: 'splash', ...R }), W(262, 1.1, 412, R), W(208, 11, 398, R), W(152, 24, 368, R), W(100, 25, 336, R),
    // round the helix and home
    ...helix(70, 270, 42, 2.1, Math.PI / 2 + Math.PI * 4, 23.5, 12.5).map((n) => ({ ...n, ...R })),
    W(10, 11.6, 309, { tag: 'brake', ...R }), W(-60, 10.8, 303, R), W(-122, STATION.y, 312, R),
  ], { stationSpeed: 8 });
}
export const STATION = { lat: 15, y: 10.5 }; // the station's track: beside the shortcut, this high

// NUGGET RUN, the old wooden mine train of GOLD GULCH, over the road and back at the southern bends
export function nuggetRun() {
  const n = [[-4, 15, 507, 'depart'], [-64, 15, 518, 'lift'], [-150, 36, 534], [-190, 42, 538, 'top'], [-226, 38, 526], [-238, 28, 490], [-246, 24, 452], [-274, 23, 416], [-318, 23, 414], [-346, 23, 448], [-354, 17, 500],
    [-386, 13, 540], [-428, 21, 536], [-444, 23, 572], [-410, 14, 604], [-350, 13, 606], [-290, 21, 592], [-226, 14, 588], [-160, 19, 584], [-96, 14, 574], [-40, 15, 562, 'brake'], [4, 15, 552], [22, 15, 526]];
  return new CoasterPath(n.map(([x, y, z, tag]) => ({ x, y, z, tag })), { gravity: 12, liftSpeed: 8, stationSpeed: 6, minSpeed: 8 });
}

// SPLASH BAY's log flume: up its tower south of the road, down the chute into the lagoon
export function flumeRun() {
  const n = [[352, -0.75, 498], [322, -0.75, 516], [326, -0.75, 548], [372, -0.7, 566, 'depart'], [430, 0.2, 574, 'lift'], [490, 14, 580], [548, 27, 578], [586, 32.4, 560], [590, 32.6, 526], [560, 32.4, 505], [532, 32, 501, 'top'], [512, 28.4, 500], [462, 9.5, 499], [438, 1.8, 498], [418, -0.7, 498, 'splash'], [386, -0.75, 497, 'brake']];
  return new CoasterPath(n.map(([x, y, z, tag]) => ({ x, y, z, tag })), { gravity: 11, loss: 0.05, liftSpeed: 8, stationSpeed: 7, minSpeed: 8 });
}
