// A roller coaster as it stands in the park: rails, spine and ties along a CoasterPath, supports down
// to the ground wherever no road is in the way, bulbs chasing along it, and its trains full of riders
// who throw their arms up when it dives. Also the log flume's chute and boats, which run on the same
// kind of line.
import * as THREE from 'three';
import { merge, colored, instanced } from '../scenery.js';
import { box, cyl, ball, bar, beamMaterial, Bulbs } from './coasterKit.js';

// a bar of `sides` sides and radius r, `b` metres right of and `h` metres above the line, from u0 to u1
function sweep(path, u0, u1, step, tubes) {
  const pos = [], nrm = [], idx = [], P = {}, n = Math.max(1, Math.round((u1 - u0) / step));
  for (const { b, h, r, sides = 4, rh = r } of tubes) {
    const base = pos.length / 3;
    for (let k = 0; k <= n; k++) {
      path.pose(u0 + ((u1 - u0) * k) / n, P);
      for (let i = 0; i < sides; i++) {
        const a = ((i + 0.5) / sides) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), l = b + c * r, m = h + s * rh;
        pos.push(P.x + P.bx * l + P.ux * m, P.y + P.by * l + P.uy * m, P.z + P.bz * l + P.uz * m);
        nrm.push(P.bx * c + P.ux * s, P.by * c + P.uy * s, P.bz * c + P.uz * s);
        if (k < n) { const p = base + k * sides + i, q = base + k * sides + ((i + 1) % sides); idx.push(p, q, p + sides, q, q + sides, p + sides); }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setIndex(idx);
  return g;
}

// one car of a train, front along +z, standing on the rails at y = 0; and its four riders, calm or arms up
export function carGeo(lead, a, b) {
  const p = [box(1.75, 0.22, 3.3, 0, 0.5, 0, 0x20222c), box(0.14, 0.62, 3.2, -0.84, 0.88, 0, a), box(0.14, 0.62, 3.2, 0.84, 0.88, 0, a), box(1.7, 0.75, 0.16, 0, 0.95, -1.56, a), box(1.7, 0.6, 0.14, 0, 0.9, 1.52, a),
    box(0.18, 0.12, 3.24, -0.86, 1.22, 0, b), box(0.18, 0.12, 3.24, 0.86, 1.22, 0, b), box(1.5, 0.9, 0.18, 0, 1.1, 0.2, 0x2a2430), box(1.5, 0.9, 0.18, 0, 1.1, -1.35, 0x2a2430)];
  for (const z of [-1.1, 1.1]) for (const x of [-0.75, 0.75]) p.push(box(0.2, 0.34, 0.5, x, 0.2, z, 0x15161c));
  if (lead) {
    p.push(colored(new THREE.SphereGeometry(0.9, 10, 7).scale(0.98, 0.62, 1.5).translate(0, 0.92, 1.6), a), box(0.4, 0.1, 1.6, 0, 1.44, 1.7, b));
    for (const x of [-0.5, 0.5]) p.push(ball(0.2, x, 1.02, 2.72, 0xffffff, 6));
  }
  return merge(p);
}
export function ridersGeo(up, seats = [[-0.42, 0.75], [0.42, 0.75], [-0.42, -0.8], [0.42, -0.8]]) {
  const p = [], SHIRT = [0xffd23f, 0x35c2ff, 0xf6f0e4, 0xff7ab8];
  seats.forEach(([x, z], i) => {
    p.push(box(0.5, 0.66, 0.32, x, 1.36, z, SHIRT[i % 4]), colored(new THREE.OctahedronGeometry(0.23, 1).translate(x, 1.92, z + 0.02), [0xd8a078, 0x8a5a3a, 0xe8b890, 0xc08a60][i % 4]), box(0.3, 0.14, 0.3, x, 2.1, z - 0.04, [0x3a2418, 0x15100c, 0xc89040, 0xb03a2a][i % 4]));
    for (const s of [-1, 1]) p.push(up ? bar([x + s * 0.27, 1.6, z], [x + s * 0.36, 2.42, z + 0.16], 0.07, 0xd8a078, 4) : bar([x + s * 0.27, 1.55, z], [x + s * 0.2, 1.25, z + 0.5], 0.07, 0xd8a078, 4));
  });
  return merge(p);
}

const ROOM = 4.5; // seconds between two trains, at the least

export class CoasterRide {
  // look: { rail, spine, tie, leg (colours), wood (a trestle instead of steel columns), every (m between supports),
  //         car: [colour, trim], cars (a train's), bulbs: [hues], gap (m between bulbs) }
  // free(x, z, r): no road within r metres there; ground(x, z): the height of the ground
  constructor({ scene, path, look, paint, bulbs, free, ground, trains = 8, most = trains }) {
    Object.assign(this, { path, look, scene, n: trains, usual: trains, most });
    const mat = (c, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.38, metalness: 0.35, emissive: c, emissiveIntensity: 0.22, ...extra });
    const add = (geo, m, cast = true) => { const o = new THREE.Mesh(geo, m); o.castShadow = cast; scene.add(o); return o; };
    const railMat = mat(look.rail), spineMat = mat(look.spine), n = Math.ceil(path.length / 220), L = path.length;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * L, b = ((k + 1) / n) * L;
      add(sweep(path, a, b, 1.8, [{ b: -0.8, h: 0, r: 0.15 }, { b: 0.8, h: 0, r: 0.15 }]), railMat, false);
      if (!look.wood) add(sweep(path, a, b, 2.4, [{ b: 0, h: -1.05, r: 0.42, sides: 6 }]), spineMat);
      else add(sweep(path, a, b, 3, [{ b: -0.8, h: -0.45, r: 0.2, rh: 0.4 }, { b: 0.8, h: -0.45, r: 0.2, rh: 0.4 }, { b: -2, h: 1.0, r: 0.07 }, { b: 2, h: 1.0, r: 0.07 }]), spineMat);
    }
    // ties
    const P = {}, m = new THREE.Matrix4(), ties = [];
    for (let u = 0; u < L; u += look.wood ? 1.6 : 2.6) ties.push(u);
    const tieGeo = look.wood ? new THREE.BoxGeometry(4.2, 0.14, 0.34).translate(0, -0.2, 0) : merge([new THREE.BoxGeometry(1.7, 0.12, 0.2).translate(0, -0.12, 0), new THREE.BoxGeometry(0.22, 0.9, 0.16).translate(0, -0.6, 0)]);
    const tie = instanced(tieGeo, mat(look.tie), ties.map(() => ({ x: 0, y: 0, z: 0 })), { cast: false });
    ties.forEach((u, i) => tie.setMatrixAt(i, this.matrix(u, m, P)));
    scene.add(tie);
    // supports
    const legs = [], down = new THREE.Vector3(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), ax = new THREE.Vector3();
    const leg = (ax0, ay, az, bx, by, bz, r) => legs.push([ax0, ay, az, bx, by, bz, r]);
    const clear = (x0, y0, z0, x1, z1, g) => { // no part of a leg where cars could touch it
      for (let f = 0; f <= 1; f += 0.1) { const y = y0 + (g - 1 - y0) * f; if (y - g < 9 && !free(x0 + (x1 - x0) * f, z0 + (z1 - z0) * f, y - g < 5.5 ? 3.4 : 1)) return false; }
      return true;
    };
    const R = look.legR ?? (look.wood ? 0.26 : 0.5);
    for (let u = 4; u < L; u += look.every) {
      path.pose(u, P);
      if (P.uy < 0.3) continue;
      const x = P.x - P.ux * 1.2, y = P.y - P.uy * 1.2, z = P.z - P.uz * 1.2, l = Math.hypot(P.bx, P.bz) || 1, bx = P.bx / l, bz = P.bz / l, g0 = ground(x, z), c = y - g0;
      if (c < 0.8) continue;
      if (c < 13 && !look.wood && clear(x, y, z, x, z, g0)) { leg(x, y, z, x, g0 - 1, z, R); continue; }
      const feet = [];
      for (const sd of [-1, 1]) {
        const w0 = look.wood ? 1.8 + c * 0.1 : 2 + c * 0.17;
        for (const w of [w0, 9, 13, 17, 21, 26]) {
          if (w < w0) continue;
          const fx = x + bx * sd * w, fz = z + bz * sd * w, g = ground(fx, fz), tx = x + bx * sd * (look.wood ? 1.6 : 0.2), tz = z + bz * sd * (look.wood ? 1.6 : 0.2);
          if (!clear(tx, y, tz, fx, fz, g)) continue;
          leg(tx, y, tz, fx, g - 1, fz, R); feet.push([tx, tz, fx, fz, g, sd]);
          break;
        }
      }
      if (feet.length === 2) { // cross ties (and an X between them on a trestle)
        const at = (f, h) => { const k = Math.min(1, (y - h) / Math.max(1, y - f[4])); return [f[0] + (f[2] - f[0]) * k, h, f[1] + (f[3] - f[1]) * k]; };
        const every = look.wood ? 6 : 17, [a, b] = feet, low = Math.max(a[4], b[4]) + (free(x, z, 12) ? 3 : 14);
        for (let h = y - every * 0.6, prev = null; h > low; h -= every) {
          const p = at(a, h), r = at(b, h);
          leg(...p, ...r, R * 0.6);
          if (prev && look.wood) leg(...prev, ...r, R * 0.5);
          prev = p;
        }
      }
    }
    const geo = look.wood ? new THREE.BoxGeometry(1.7, 1, 1.7) : new THREE.CylinderGeometry(1, 1, 1, 7, 1, true);
    const legMesh = instanced(geo, mat(look.leg, { metalness: 0.1, emissiveIntensity: look.wood ? 0.1 : 0.16 }), legs.map(() => ({ x: 0, y: 0, z: 0 })));
    legs.forEach(([x0, y0, z0, x1, y1, z1, r], i) => {
      down.set(x0 - x1, y0 - y1, z0 - z1);
      const len = down.length();
      legMesh.setMatrixAt(i, m.compose(ax.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), q.setFromUnitVectors(up, down.normalize()), new THREE.Vector3(r, len, r)));
    });
    scene.add(legMesh);
    // bulbs down both sides, chasing the way the trains go
    if (bulbs) for (let u = 0, k = 0; u < L; u += look.gap ?? 4, k++) {
      path.pose(u, P);
      const lift = u > path.u.lift && u < path.u.top;
      for (const sd of [-1, 1]) bulbs.add(P.x + P.bx * sd * 1.12 - P.ux * 0.25, P.y + P.by * sd * 1.12 - P.uy * 0.25, P.z + P.bz * sd * 1.12 - P.uz * 0.25, lift ? 0xfff0c8 : look.bulbs[Math.floor(k / 3) % look.bulbs.length], { size: 0.4, ph: k / 8, rate: lift ? 2.4 : 1.6 });
    }
    // the trains
    const mover = (g, mt, N = most * look.cars) => { const o = new THREE.InstancedMesh(g, mt, N); o.frustumCulled = false; o.castShadow = true; o.count = 0; scene.add(o); return o; };
    this.lead = mover(carGeo(true, ...look.car), paint, most); this.cars = mover(carGeo(false, ...look.car), paint);
    this.calm = mover(ridersGeo(false), paint); this.wild = mover(ridersGeo(true), paint);
    const lampGeo = merge([box(0.3, 0.22, 0.05, -0.5, 1.02, 2.95, 0xfff4d8), box(0.3, 0.22, 0.05, 0.5, 1.02, 2.95, 0xfff4d8), box(0.06, 0.1, 2.9, -0.94, 0.6, 0, look.car[1]), box(0.06, 0.1, 2.9, 0.94, 0.6, 0, look.car[1])]);
    this.lamps = mover(lampGeo, new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(3, 3, 3) }));
    this.lamps.castShadow = false;
    // (seen from afar a car is a few boxes)
    this.far = mover(merge([box(1.8, 1.0, 3.4, 0, 0.85, 0, look.car[0]), box(1.84, 0.16, 3.4, 0, 1.3, 0, look.car[1]), ...[0.75, -0.8].flatMap((z, i) => [box(1.3, 0.7, 0.3, 0, 1.6, z, i ? 0xffd23f : 0x35c2ff), box(1.1, 0.4, 0.3, 0, 2.1, z, 0xd8a078)])]), paint);
    this.far.castShadow = false;
    // headlights on the front car, so that nobody below is surprised: a beam ahead and two flares seen from anywhere
    this.beam = mover(new THREE.ConeGeometry(1, 1, 12, 1, true).rotateX(Math.PI).translate(0, 0.5, 0).scale(3.4, 1, 3.4), beamMaterial(0xfff0c8, 0.55), most);
    this.beam.castShadow = false; this.beam.renderOrder = 3;
    this.flares = new Bulbs(bulbs.mat);
    for (let k = 0; k < most * 2; k++) this.flares.add(0, -50, 0, 0xfff2d0, { size: 1.6, rate: 0 });
    this.flares = this.flares.mesh(scene);
    this.flares.frustumCulled = false;
    this.ahead = new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, -1, 1.0, 0, 30, 0, 3, 0, 0, 0, 1); // (the cone lies along the track, 30 m long)
    this.all = [this.lead, this.cars, this.calm, this.wild, this.lamps, this.far];
    this.pos = Array.from({ length: most }, () => ({ u: 0, on: false, x: 0, y: 0, z: 0, tail: { x: 0, y: 0, z: 0 }, off: 0, busy: 0, v: 0, quiet: -99 })); // each train's front and its last car
    this.P = P; this.m = m; this.shine = new THREE.Matrix4();
  }

  matrix(u, m, P = {}) {
    const p = this.path.pose(u, P);
    return m.set(-p.bx, p.ux, p.tx, p.x, -p.by, p.uy, p.ty, p.y, -p.bz, p.uz, p.tz, p.z, 0, 0, 0, 1);
  }

  // the first `usual` trains run evenly spread; more of them take the places in between, and are only let in
  // where nobody sees them come from: the station, or far off. now: put everything back at once
  setTrains(n, now = false) { this.n = n; if (now) this.pos.forEach((t, k) => { t.on = k < n; t.off = 0; }); }
  // how many seconds train k runs behind the first
  behind(k) { const { usual: a, path } = this; return ((k < a ? k : k - a + 0.5) * path.period) / a; }

  // is there room on the line for train k to come in?
  room(k) {
    const T = this.path.period, at = this.pos[k].off - this.behind(k);
    for (let j = 0; j < this.n; j++) { if (j === k || !this.pos[j].on) continue; const d = (((at - this.pos[j].off + this.behind(j)) % T) + T) % T; if (Math.min(d, T - d) < ROOM) return false; }
    return true;
  }

  // hold single trains back or hurry them, so that one is at each place when the race is.
  // meets: [{ t (the place, in seconds along the line), eta (seconds until the race is there) }], soonest first. now: put
  // them there at once
  steer(dt, clock, rate, meets, now = false) {
    const T = this.path.period, wrap = (x) => ((((x + T / 2) % T) + T) % T) - T / 2;
    for (const t of this.pos) t.busy = 0;
    let turn = 0;
    for (const m of meets) {
      let best = null, by = 1e9;
      for (let k = 0; k < this.n; k++) {
        const t = this.pos[k];
        if (!t.on || t.busy) continue;
        const d = wrap(m.t - (clock + m.eta * rate - this.behind(k) + t.off));
        if (Math.abs(d) < Math.abs(by)) { by = d; best = t; }
      }
      if (!best) continue;
      best.busy = ++turn;
      if (now) best.off += by;
      else best.off += Math.max(-0.7, Math.min(0.9, by / Math.max(0.8, m.eta - 0.5))) * dt;
    }
    for (const t of this.pos) if (!t.busy) t.off -= Math.max(-0.12, Math.min(0.12, t.off)) * dt;
    // and never one into the back of another: at least ROOM seconds between them
    for (let again = now ? 6 : 1; again > 0; again--) for (let k = 0; k < this.n; k++) for (let j = 0; j < this.n; j++) {
      const a = this.pos[k], b = this.pos[j];
      if (j === k || !a.on || !b.on) continue;
      const d = wrap(b.off - this.behind(j) - a.off + this.behind(k)); // (b runs d seconds ahead of a)
      if (d < 0 || d >= ROOM) continue;
      const push = now ? ROOM - d : Math.min(1.2 * dt, ROOM - d);
      if (a.busy && (!b.busy || a.busy < b.busy)) b.off += push; else a.off -= push;
    }
  }

  // eye: where the camera is
  update(clock, eye) {
    const { path, look, P, m } = this, pitch = 3.75;
    const put = (o) => o.setMatrixAt(o.count++, m);
    for (const o of this.all) o.count = 0;
    this.beam.count = 0;
    const lit = this.flares.geometry.attributes.position;
    let nl = 0;
    for (let k = 0; k < this.most; k++) {
      const T = this.pos[k], u = k < this.n ? path.uAt(clock - this.behind(k) + T.off) : T.u;
      if (k < this.n && !T.on) { path.pose(u, P); T.on = this.room(k) && ((u > path.u.station + 24 && u < path.u.depart) || (P.x - eye.x) ** 2 + (P.z - eye.z) ** 2 > 380 * 380); }
      if (k >= this.n) T.on = false;
      T.u = u;
      if (!T.on) continue;
      for (let j = 0; j < look.cars; j++) {
        this.matrix(u - j * pitch, m, P);
        if (!j || j === look.cars - 1) { const e = j ? T.tail : T; e.x = P.x; e.y = P.y; e.z = P.z; }
        if (!j) {
          T.v = P.v;
          for (let sd = -1; sd < 2; sd += 2) lit.setXYZ(nl++, P.x + P.tx * 3.1 + P.ux + P.bx * sd * 0.6, P.y + P.ty * 3.1 + P.uy + P.by * sd * 0.6, P.z + P.tz * 3.1 + P.uz + P.bz * sd * 0.6);
          this.beam.setMatrixAt(this.beam.count++, this.shine.multiplyMatrices(m, this.ahead));
        }
        put(this.lamps);
        if ((P.x - eye.x) ** 2 + (P.z - eye.z) ** 2 > 230 * 230) { put(this.far); continue; }
        put(j ? this.cars : this.lead); put(P.ty < -0.2 || P.uy < 0.5 || P.v > 41 ? this.wild : this.calm);
      }
    }
    for (const o of this.all) o.instanceMatrix.needsUpdate = true;
    this.beam.instanceMatrix.needsUpdate = lit.needsUpdate = true;
    this.flares.geometry.setDrawRange(0, nl);
  }

  // a fast train just coming within r metres of f, or null; each is only told once in a while (time: seconds)
  passing(f, r, time) {
    for (const t of this.pos) if (t.on && t.v > 14 && !(Math.abs(time - t.quiet) < 7) && (t.x - f.x) ** 2 + (t.y - f.y) ** 2 + (t.z - f.z) ** 2 < r * r) { t.quiet = time; return t; }
    return null;
  }

  // is a train (any part of it) on the stretch [a, b] of the line?
  on(a, b) { const len = this.look.cars * 3.75; return this.pos.some((t) => t.on && t.u > a && t.u - len < b); }
  // is either end of a train within r metres of (x, y, z)?
  near(x, y, z, r) { const by = (e) => (e.x - x) ** 2 + (e.y - y) ** 2 + (e.z - z) ** 2 < r * r; return this.pos.some((t) => t.on && (by(t) || by(t.tail))); }
}

// the log flume: a trough of running water on the same kind of line, on wooden legs, boats floating down it
export function buildFlume({ scene, path, paint, water, free, ground, boats = 5 }) {
  const wood = new THREE.MeshStandardMaterial({ color: 0x9a6238, roughness: 0.85, emissive: 0x9a6238, emissiveIntensity: 0.14 });
  const n = Math.ceil(path.length / 120), add = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = true; scene.add(o); return o; }, dry = [];
  // (in the pool the boats float free: no trough between `splash` and `lift`)
  const a0 = path.u.lift, a1 = path.u.splash + (path.u.splash < a0 ? path.length : 0);
  for (let k = 0; k < n; k++) {
    const a = a0 + ((a1 - a0) * k) / n, b = a0 + ((a1 - a0) * (k + 1)) / n;
    add(sweep(path, a, b, 2.5, [{ b: -1.7, h: 0.1, r: 0.16, rh: 0.8 }, { b: 1.7, h: 0.1, r: 0.16, rh: 0.8 }, { b: 0, h: -0.7, r: 1.9, rh: 0.14 }]), wood);
    const w = sweep(path, a, b, 2.5, [{ b: 0, h: -0.1, r: 1.6, rh: 0.05 }]);
    dry.push(add(w, water)); dry[k].castShadow = false;
  }
  const legs = [], P = {};
  for (let u = a0 + 4; u < a1 - 6; u += 7) {
    path.pose(u, P);
    for (const sd of [-1, 1]) { const x = P.x + P.bx * sd * 1.6, z = P.z + P.bz * sd * 1.6, g = ground(x, z), h = P.y - 0.8 - g; if (h > 0.5 && free(x, z, 2)) legs.push({ x, y: g + h / 2 - 0.5, z, sx: 0.4, sy: h + 1, sz: 0.4 }); }
  }
  scene.add(instanced(new THREE.BoxGeometry(1, 1, 1), wood, legs));
  const log = merge([colored(new THREE.CylinderGeometry(1.15, 1.15, 5.4, 10).rotateX(Math.PI / 2).scale(1, 0.62, 1).translate(0, 0.35, 0), 0x7a4a26), cyl(1.0, 1.0, 0.1, 0, 0, 0, 0xd8a868, 10).rotateX(Math.PI / 2).scale(1, 0.62, 1).translate(0, 0.35, 2.72), box(1.3, 0.2, 4.2, 0, 0.98, 0, 0x4a2c16), ridersGeo(true, [[0, 1.4], [0, 0.2], [0, -1.0]]).translate(0, -0.1, 0)]);
  const mesh = new THREE.InstancedMesh(log, paint, boats), m = new THREE.Matrix4(), at = Array.from({ length: boats }, () => 0);
  mesh.frustumCulled = false; mesh.castShadow = true;
  scene.add(mesh);
  return {
    at, path,
    update(clock) {
      for (let k = 0; k < boats; k++) {
        const u = at[k] = path.uAt(clock - (k * path.period) / boats), p = path.pose(u, P);
        m.set(-p.bx, p.ux, p.tx, p.x, -p.by, p.uy, p.ty, p.y, -p.bz, p.uz, p.tz, p.z, 0, 0, 0, 1);
        mesh.setMatrixAt(k, m);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    // seconds since a boat last hit the water
    since(clock) { const s = path.period / boats, t = clock - path.timeAt(path.u.splash); return ((t % s) + s) % s; },
  };
}
