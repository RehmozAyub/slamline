import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TrackPath } from '../game/src/trackMath.js';
import { LAYOUTS } from '../game/src/maps/layouts.js';
import { RaceTracker } from '../game/src/race.js';
import { BoostSystem, isNearMiss, classifyImpact, isPushTakedown, isWallCrash, RULES } from '../game/src/burnout.js';

const circle = (R, n = 32) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2;
  return [Math.cos(a) * R, 0, Math.sin(a) * R];
});

test('track length and radius of a circle are right', () => {
  const t = new TrackPath(circle(200), { width: 20 });
  assert.ok(Math.abs(t.length - 2 * Math.PI * 200) < 5, `length ${t.length}`);
  assert.ok(Math.abs(t.minRadius() - 200) < 20, `radius ${t.minRadius()}`);
});

test('project(pointAt(s, lat)) round-trips', () => {
  const t = new TrackPath(LAYOUTS.coast.points, { width: 20 });
  for (const s of [0, 123.4, 777, t.length - 3]) {
    for (const lat of [-7, 0, 5.5]) {
      const p = t.pointAt(s, lat);
      const q = t.project(p.x, p.z);
      assert.ok(Math.abs(t.deltaS(s, q.s)) < 0.5, `s ${s} -> ${q.s}`);
      assert.ok(Math.abs(q.lateral - lat) < 0.3, `lat ${lat} -> ${q.lateral}`);
    }
  }
});

test('right vector points to the right of travel direction', () => {
  // at angle 0 the loop travels +z; facing +z the right-hand side is -x, which is the inside,
  // so this loop turns right everywhere.
  const t = new TrackPath(circle(200));
  const p = t.pointAt(0, 5);
  assert.ok(p.x < 200, 'positive lateral should be toward the inside for a right-turning loop');
  assert.ok(t.curv[0] > 0, 'right-turning loop has positive curvature');
});

for (const [id, lay] of Object.entries(LAYOUTS)) {
  test(`layout ${id} is drivable`, () => {
    const t = new TrackPath(lay.points, { width: lay.width });
    assert.ok(t.length > 2000 && t.length < 4500, `length ${t.length.toFixed(0)}`);
    assert.ok(t.minRadius() > 30, `min radius ${t.minRadius().toFixed(1)}`);
    let maxGrade = 0;
    for (let i = 0; i < t.n; i++) maxGrade = Math.max(maxGrade, Math.abs(t.grade[i]));
    assert.ok(maxGrade < 0.16, `grade ${maxGrade}`);
    // no two non-neighbouring parts of the track closer than 2.5 road widths
    const step = 5;
    for (let i = 0; i < t.n; i += step) {
      for (let j = i + step; j < t.n; j += step) {
        const along = Math.min(j - i, t.n - (j - i)) * t.step;
        if (along < 150) continue;
        const d = Math.hypot(t.x[i] - t.x[j], t.z[i] - t.z[j]);
        assert.ok(d > lay.width * 2.5, `sections ${i} and ${j} only ${d.toFixed(1)}m apart`);
      }
    }
  });
}

test('race counts laps, times and finish order', () => {
  const L = 1000;
  const r = new RaceTracker(L, 2, ['p', 'a']);
  r.start(0);
  let time = 0;
  const drive = (id, fromS, dist, dt = 1, speed = 50) => {
    let s = fromS;
    for (let d = 0; d < dist; d += speed * dt) {
      s = (s + speed * dt) % L;
      time += dt;
      r.update(id, s, time);
    }
    return s;
  };
  r.update('p', 990, 0);
  r.update('a', 980, 0);
  assert.equal(r.position('p'), 1);
  drive('p', 990, 20);
  assert.equal(r.displayLap('p'), 1);
  drive('p', 10, 1000);
  assert.equal(r.byId.get('p').lapTimes.length, 1);
  assert.equal(r.displayLap('p'), 2);
  drive('p', 10, 1000);
  assert.ok(r.byId.get('p').finished);
  assert.equal(r.standings()[0].id, 'p');
});

test('reversing over the line does not count laps', () => {
  const r = new RaceTracker(1000, 3, ['p']);
  r.start(0);
  r.update('p', 995, 0);
  r.update('p', 5, 1); // lap 1 starts
  r.update('p', 995, 2); // back over the line
  r.update('p', 5, 3); // forward again - still lap 1
  assert.equal(r.byId.get('p').lapTimes.length, 0);
  assert.equal(r.displayLap('p'), 1);
});

test('boost chain multiplier grows within window and resets after', () => {
  const b = new BoostSystem();
  b.boost = 0;
  b.event(5); // x1
  b.event(5); // x2
  assert.equal(b.multiplier, 2);
  assert.equal(b.boost, 15);
  b.update(RULES.chainWindow + 0.1, { drifting: false, drafting: false, boostHeld: false });
  assert.equal(b.multiplier, 1);
});

test('boost drains while held and needs a minimum to start', () => {
  const b = new BoostSystem();
  b.boost = 3;
  b.update(0.1, { boostHeld: true });
  assert.equal(b.boosting, false);
  b.boost = 50;
  b.update(1, { boostHeld: true });
  assert.equal(b.boosting, true);
  assert.equal(b.boost, 50 - RULES.boostDrain);
});

test('long drift awards a drift event', () => {
  const b = new BoostSystem();
  for (let i = 0; i < 20; i++) b.update(0.1, { drifting: true });
  const ev = b.update(0.1, { drifting: false });
  assert.equal(ev[0]?.type, 'drift');
});

test('near miss / impact / crash rules', () => {
  assert.ok(isNearMiss({ prevFwd: 0.5, fwd: -0.2, lat: 2.6, relSpeed: 12, sinceContact: 3 }));
  assert.ok(!isNearMiss({ prevFwd: 0.5, fwd: -0.2, lat: 5, relSpeed: 12, sinceContact: 3 }));
  assert.ok(!isNearMiss({ prevFwd: 0.5, fwd: -0.2, lat: 2.6, relSpeed: 12, sinceContact: 0.2 }));
  assert.equal(classifyImpact({ closing: 15, playerShare: 0.8 }), 'takedown');
  assert.equal(classifyImpact({ closing: 20, playerShare: 0.1 }), 'playerWrecked');
  assert.equal(classifyImpact({ closing: 5, playerShare: 0.6 }), 'push');
  assert.equal(classifyImpact({ closing: 2, playerShare: 0.6 }), null);
  assert.ok(isPushTakedown({ sincePush: 0.5, wallSpeed: 8 }));
  assert.ok(!isPushTakedown({ sincePush: 2, wallSpeed: 8 }));
  assert.ok(isWallCrash({ speed: 40, angleDeg: 70 }));
  assert.ok(!isWallCrash({ speed: 40, angleDeg: 20 }));
});

import { layoutPickups, PickupState, strikeTarget, randomPower, POWER_IDS, PICKUP_RULES } from '../game/src/powerups.js';

test('pickup layout mixes boosts and power-ups inside the track', () => {
  const list = layoutPickups(3000, 9);
  assert.ok(list.some((p) => p.kind === 'boost') && list.some((p) => p.kind === 'power'));
  for (const p of list) {
    assert.ok(p.s > 100 && p.s < 3000, `s ${p.s}`);
    assert.ok(Math.abs(p.lateral) < 9 - 1, `lateral ${p.lateral}`);
  }
});

test('pickups are taken and respawn after their timer', () => {
  const st = new PickupState([{ kind: 'boost', s: 0, lateral: 0 }, { kind: 'power', s: 10, lateral: 0 }]);
  st.items[0].x = 0; st.items[0].z = 0; st.items[1].x = 50; st.items[1].z = 0;
  const it = st.near(1, 1);
  assert.equal(it.kind, 'boost');
  st.take(it);
  assert.equal(st.near(1, 1), null);
  st.update(PICKUP_RULES.respawnMin - 0.1);
  assert.equal(st.near(1, 1), null);
  const back = st.update(PICKUP_RULES.respawnMax - PICKUP_RULES.respawnMin + 0.2);
  assert.equal(back.length, 1);
  assert.equal(st.near(1, 1).kind, 'boost');
});

test('strike targets the closest rival ahead within range', () => {
  const t = strikeTarget(1000, [
    { id: 'a', progress: 900, wrecked: false },
    { id: 'b', progress: 1150, wrecked: false },
    { id: 'c', progress: 1050, wrecked: true },
    { id: 'd', progress: 1600, wrecked: false },
  ]);
  assert.equal(t.id, 'b');
  assert.equal(strikeTarget(1000, [{ id: 'a', progress: 900, wrecked: false }]), null);
  assert.ok(POWER_IDS.includes(randomPower()));
  assert.deepEqual(POWER_IDS, ['shockwave', 'ricochet', 'strike', 'oil']);
});

import { stepShot, inBox } from '../game/src/powerups.js';

test('ricochet shot bounces off the barriers and stays on the road', () => {
  const hw = 9;
  const p = { s: 0, lat: 0, vs: 90, vl: 14, t: 0 };
  let bounces = 0;
  for (let i = 0; i < 600; i++) {
    if (stepShot(p, 1 / 120, hw)) bounces++;
    assert.ok(Math.abs(p.lat) <= hw - 0.8 + 1e-9, `lat ${p.lat}`);
  }
  assert.ok(bounces >= 2, `bounces ${bounces}`);
  assert.ok(Math.abs(p.s - 450) < 1, `s ${p.s}`);
});

test('ricochet homes toward a target lane', () => {
  const p = { s: 0, lat: -6, vs: 90, vl: 0, t: 0 };
  for (let i = 0; i < 60; i++) stepShot(p, 1 / 120, 9, { lat: 5 });
  assert.ok(p.vl > 0 && p.lat > -6);
});

test('hit boxes for the shot and oil slick', () => {
  assert.ok(inBox(1, 2, 1, 2.6, 1.9));
  assert.ok(!inBox(4, 2, 1, 2.6, 1.9));
  assert.ok(!inBox(0, 5, 1, 2.6, 1.9));
});

import { generatePixels } from '../game/src/asphalt-core.js';

test('asphalt generator produces full RGBA maps with sane normals', () => {
  const r = generatePixels({ base: '#3a3a40', wet: true, cracks: 1, patches: 1 }, 64);
  assert.equal(r.W, 64);
  assert.equal(r.H, 128);
  for (const k of ['albedo', 'normal', 'rough']) assert.equal(r[k].length, 64 * 128 * 4);
  let minZ = 255;
  for (let i = 0; i < 64 * 128; i++) {
    assert.equal(r.albedo[i * 4 + 3], 255);
    minZ = Math.min(minZ, r.normal[i * 4 + 2]);
  }
  assert.ok(minZ > 127, `normals should point out of the surface (min z ${minZ})`);
});

test('asphalt generation is deterministic per seed', () => {
  const a = generatePixels({ seed: 5 }, 32), b = generatePixels({ seed: 5 }, 32), c = generatePixels({ seed: 6 }, 32);
  assert.deepEqual(a.albedo, b.albedo);
  assert.notDeepEqual(a.albedo, c.albedo);
});

import { aiWantsPower, AI_POWER } from '../game/src/powerups.js';
import { DriveAssist, ASSIST_RULES } from '../game/src/assist.js';
import { Vehicle } from '../game/src/vehicle.js';
import { CARS, CAR_BUDGET } from '../game/src/config.js';

test('power-up blocks come in pairs showing two different powers, re-rolled on respawn', () => {
  let seed = 1;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const list = layoutPickups(3000, 9, { rand });
  const powers = list.filter((p) => p.kind === 'power');
  assert.ok(powers.length >= 4 && powers.length % 2 === 0);
  for (let i = 0; i < powers.length; i += 2) {
    assert.equal(powers[i].slot, powers[i + 1].slot);
    assert.notEqual(powers[i].power, powers[i + 1].power);
    assert.ok(POWER_IDS.includes(powers[i].power));
  }
  const st = new PickupState(powers.slice(0, 2));
  for (let k = 0; k < 30; k++) {
    st.take(st.items[0]);
    st.update(PICKUP_RULES.respawnMax + 0.1, rand);
    assert.notEqual(st.items[0].power, st.items[1].power);
  }
});

test('AI only fires power-ups that will likely hit, and spares shielded players', () => {
  const ctx = (o) => ({ held: 5, near: [], ahead: [], behind: [], myLat: 0, strike: null, ...o });
  assert.ok(aiWantsPower('shockwave', ctx({ near: [{ dist: 8, shielded: false }] })));
  assert.ok(!aiWantsPower('shockwave', ctx({ near: [{ dist: 30, shielded: false }] })));
  assert.ok(!aiWantsPower('shockwave', ctx({ near: [{ dist: 8, shielded: false }, { dist: 12, shielded: true }] })));
  assert.ok(aiWantsPower('ricochet', ctx({ ahead: [{ gap: 60, lat: 0, shielded: false }] })));
  assert.ok(!aiWantsPower('ricochet', ctx({ ahead: [{ gap: 60, lat: 0, shielded: true }] })));
  assert.ok(!aiWantsPower('ricochet', ctx({ ahead: [{ gap: 400, lat: 0, shielded: false }] })));
  assert.ok(aiWantsPower('oil', ctx({ behind: [{ gap: 20, lat: 1, shielded: false }] })));
  assert.ok(!aiWantsPower('oil', ctx({ behind: [{ gap: 20, lat: 7, shielded: false }] })));
  assert.ok(aiWantsPower('strike', ctx({ strike: { shielded: false } })));
  assert.ok(!aiWantsPower('strike', ctx({ strike: null })));
  assert.ok(AI_POWER.cooldown >= 5 && AI_POWER.humanShield >= 8);
});

// A sloppy keyboard driver: late, all-or-nothing steering toward a wandering line.
function sloppyLap(t, car, assist, seed) {
  let r = seed;
  const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  const v = new Vehicle(car);
  v.placeOnTrack(t, 0, 0, 0);
  const a = new DriveAssist(t), pt = {};
  let dist = 0, last = v.s, time = 0, hits = 0, crashes = 0, steer = 0, next = 0;
  while (dist < t.length && time < 150) {
    if (time >= next) {
      next = time + 0.1 + rnd() * 0.12;
      const p = t.pointAt(v.s + 10 + v.speed * 0.45, (rnd() - 0.5) * 6, pt);
      const err = Math.atan2(Math.sin(Math.atan2(p.x - v.x, p.z - v.z) - v.heading), Math.cos(Math.atan2(p.x - v.x, p.z - v.z) - v.heading));
      steer = Math.abs(err) < 0.07 ? 0 : -Math.sign(err);
    }
    let c = { steer, throttle: 1, brake: 0, handbrake: false, boost: true };
    if (assist) c = a.apply(v, c);
    v.update(1 / 120, c, 1);
    const h = v.constrain(t);
    if (h && h.vn > 3) hits++;
    if (h && isWallCrash({ speed: h.speed, angleDeg: h.angle }, assist ? ASSIST_RULES : RULES)) crashes++;
    dist += t.deltaS(last, v.s); last = v.s; time += 1 / 120;
  }
  return { time, hits, crashes };
}

test('drive assist helps a sloppy driver but does not steer for you', () => {
  let raw = 0, helped = 0, crashes = 0;
  for (const id of ['city', 'canyon', 'alpine']) {
    const lay = LAYOUTS[id];
    const t = new TrackPath(lay.points, { width: lay.width });
    for (const car of [CARS[1], CARS[4]]) {
      raw += sloppyLap(t, car, false, 5).hits;
      const h = sloppyLap(t, car, true, 5);
      helped += h.hits;
      crashes += h.crashes;
      // hands off the wheel the car is not driven round the track
      const v = new Vehicle(car);
      v.placeOnTrack(t, 0, 0, 0);
      const a = new DriveAssist(t);
      let hits = 0;
      for (let i = 0; i < 120 * 30; i++) {
        v.update(1 / 120, a.apply(v, { steer: 0, throttle: 1, brake: 0, handbrake: false, boost: false }), 1);
        const w = v.constrain(t);
        if (w && w.vn > 3) hits++;
      }
      assert.ok(hits >= 3, `${id} ${car.name}: hands-off car only touched the wall ${hits} times`);
    }
  }
  assert.equal(crashes, 0);
  assert.ok(helped < raw * 0.85, `wall hits with assist ${helped} vs without ${raw}`);
});

test('a car steering away from the rail gets free quickly and keeps its speed', () => {
  const t = new TrackPath(circle(400), { width: 20 });
  const v = new Vehicle(CARS[0]);
  v.placeOnTrack(t, 0, 4, 0);
  v.heading -= 0.45; // angled toward the outside wall (positive lateral is the inside here)
  v.vx = Math.sin(v.heading) * 40; v.vz = Math.cos(v.heading) * 40;
  let hitAt = null, time = 0, freeAt = null;
  while (time < 4 && freeAt === null) {
    const steer = hitAt === null ? 0 : -0.8;
    v.update(1 / 120, { steer, throttle: 1, brake: 0, handbrake: false, boost: false }, 1);
    if (v.constrain(t) && hitAt === null) hitAt = time;
    if (hitAt !== null && time - hitAt > 0.05 && Math.abs(v.lateral) < t.halfWidth - 2.6) freeAt = time;
    time += 1 / 120;
  }
  assert.ok(hitAt !== null, 'never reached the wall');
  assert.ok(freeAt !== null && freeAt - hitAt < 1.0, `stuck for ${freeAt === null ? '>4' : (freeAt - hitAt).toFixed(2)} s`);
  assert.ok(v.speed > 25, `speed ${v.speed.toFixed(1)}`);
});

test('gas while reversing stops the car fast and drives it forward', () => {
  const t = new TrackPath(circle(400), { width: 20 });
  for (const car of CARS) {
    const v = new Vehicle(car);
    v.placeOnTrack(t, 0, 0, 0);
    const go = (c, secs) => { for (let i = 0; i < secs * 120; i++) { v.update(1 / 120, { steer: 0, throttle: 0, brake: 0, handbrake: false, boost: false, ...c }, 1); v.constrain(t); } };
    go({ brake: 1 }, 3); // full reverse
    assert.ok(v.vF < -15, `${car.name} reverse ${v.vF.toFixed(1)}`);
    let time = 0;
    while (v.vF < 0 && time < 5) { go({ throttle: 1 }, 1 / 120); time += 1 / 120; }
    assert.ok(time < 0.8, `${car.name} took ${time.toFixed(2)} s to stop rolling back`);
    go({ throttle: 1 }, 1);
    assert.ok(v.vF > 12, `${car.name} forward ${v.vF.toFixed(1)} after 1 s`);
  }
});

test('every car spends the points budget (a point weighed by what it is worth in a race, within 10%)', () => {
  for (const c of CARS) {
    assert.ok(Math.abs(c.total - CAR_BUDGET) <= CAR_BUDGET * 0.1, `${c.name} ${c.total}`);
    for (const v of Object.values(c.points)) assert.ok(v >= 1 && v <= 10);
  }
  // ...and no two feel the same: the fastest, the quickest off the line, the sharpest and the heaviest stand well apart from the least
  const spread = (k) => Math.max(...CARS.map((c) => c[k])) / Math.min(...CARS.map((c) => c[k]));
  assert.ok(spread('topSpeed') > 1.13 && spread('accel') > 1.7 && spread('turn') > 1.2 && spread('mass') > 2);
});

// --- one ability per car (abilities.js) -------------------------------------------------------------
import { PLAIN, flamePush } from '../game/src/abilities.js';
import { isDrafting } from '../game/src/burnout.js';
const carOf = (id) => CARS.find((c) => c.id === id), perkOf = (id) => carOf(id).ability;
const GO = { throttle: 1, brake: 0, steer: 0, handbrake: false, boost: false };
const straight = () => new TrackPath(circle(3000, 48), { width: 20 });
const drive = (v, secs, c = {}) => { for (let k = 0; k < Math.round(secs * 120); k++) v.update(1 / 120, { ...GO, ...c }); return v.vF; };

test('every car has an ability of its own, said in one short line', () => {
  assert.equal(new Set(CARS.map((c) => c.ability.id)).size, CARS.length);
  for (const { ability: a } of CARS) {
    assert.ok(a.name && a.text && `${a.name}  ${a.text}`.length <= 54, `${a.name}: too long`);
    assert.ok(Object.keys(a).every((k) => k in PLAIN), `${a.name}: a number nobody reads`);
    assert.ok(Object.keys(PLAIN).some((k) => !['id', 'name', 'text'].includes(k) && a[k] !== PLAIN[k]), `${a.name} does nothing`);
  }
});

test('VIPER: a rested boost begins with a kick; tapping the boost does not get more of them', () => {
  const at = (ability) => { const v = new Vehicle({ ...carOf('viper'), ability }); v.vz = 60; const before = v.vz; return drive(v, 0.5, { boost: true }) - before; };
  assert.ok(at(perkOf('viper')) > at(PLAIN) + 10, 'the kick is felt');
  const v = new Vehicle(carOf('viper'));
  v.vz = 60;
  let kicks = 0, was = 0;
  for (let k = 0; k < 120 * 6; k++) { v.update(1 / 120, { ...GO, boost: k % 60 < 12 }); if (v.kick > was) kicks++; was = v.kick; }
  assert.equal(kicks, 1);
  drive(v, perkOf('viper').kickRest + 0.1);
  assert.ok(v.kickReady);
});

test('BOLT: slipstreams from further back and fills more boost', () => {
  const far = { fwd: 28, lat: 0.5, speed: 60 };
  assert.ok(!isDrafting(far) && isDrafting(far, perkOf('bolt')));
  const gain = (perk) => { const b = new BoostSystem(RULES, perk); b.boost = 0; b.update(1, { drafting: true }); return b.boost; };
  assert.ok(gain(perkOf('bolt')) >= gain(PLAIN) * 1.5);
});

test('TITAN: a bump with its flank wrecks a rival, a nudge with its nose does not', () => {
  const bump = { closing: 6, playerShare: 0.8 }, titan = perkOf('titan');
  assert.equal(classifyImpact({ ...bump, side: true }, RULES, titan), 'takedown');
  assert.equal(classifyImpact({ ...bump, side: false }, RULES, titan), 'push');
  assert.equal(classifyImpact({ ...bump, side: true }, RULES, PLAIN), 'push');
  assert.equal(classifyImpact({ closing: 2, playerShare: 0.8, side: true }, RULES, titan), null, 'a brush is still a brush');
  // driven by a rival: a player's car takes less of it, but not a mere bump
  assert.equal(classifyImpact({ closing: 12, playerShare: 0.1, side: true }, RULES, titan), 'playerWrecked');
  assert.equal(classifyImpact({ closing: 12, playerShare: 0.1, side: true }, RULES, PLAIN), null);
  assert.equal(classifyImpact({ closing: 6, playerShare: 0.1, side: true }, RULES, titan), null);
});

test('PHANTOM: faster the longer it stays off the walls, up to a cap; a wall or a wreck takes it back', () => {
  const v = new Vehicle(carOf('phantom')), P = v.perk, t = straight();
  v.placeOnTrack(t, 0, 0, 80);
  const early = drive(v, 3), late = drive(v, 40);
  assert.ok(v.flow === 1 && late > early && late <= v.spec.topSpeed * (1 + P.flow) + 0.1, `${early.toFixed(1)} -> ${late.toFixed(1)}`);
  v.placeOnTrack(t, 100, 0, 80);
  drive(v, 1);
  assert.ok(v.flow > 0);
  const p = t.pointAt(100, 12);
  v.x = p.x; v.z = p.z; v.vx = 60 * p.tx + 8 * p.rx; v.vz = 60 * p.tz + 8 * p.rz;
  assert.ok(v.constrain(t) && v.flow === 0, 'the wall takes it back');
  drive(v, 1); v.crash();
  assert.equal(v.flow, 0);
});

test('ROGUE: drifts pay more; ice, sand and water barely touch it', () => {
  const slide = (perk) => { const b = new BoostSystem(RULES, perk); b.boost = 0; b.update(1, { drifting: true }); return b.boost; };
  assert.ok(slide(perkOf('rogue')) >= slide(PLAIN) * 1.5);
  const wading = (ability) => { const v = new Vehicle({ ...carOf('rogue'), ability }); v.vz = 60; v.wade = 0.2; return drive(v, 3); };
  assert.ok(wading(perkOf('rogue')) > wading(PLAIN) + 4);
  const sliding = (ability) => { const v = new Vehicle({ ...carOf('rogue'), ability }); v.vz = 60; v.vx = 15; v.surface = 0.4; drive(v, 0.2); return Math.abs(v.vR); };
  assert.ok(sliding(perkOf('rogue')) < sliding(PLAIN) * 0.7);
});

test('JETSTREAM: its flame reaches only a car close behind and in line', () => {
  const P = perkOf('jetstream');
  assert.ok(flamePush(5, 0.5, P) > flamePush(13, 0.5, P) && flamePush(13, 0.5, P) > 0);
  for (const [back, lat] of [[30, 0], [-6, 0], [6, 5]]) assert.equal(flamePush(back, lat, P), 0);
  assert.equal(flamePush(5, 0, PLAIN), 0);
});

test('RAPTOR: near misses pay double', () => assert.equal(perkOf('raptor').nearMiss, 2));

import { findShortcuts, constrainOnRoads, ShortcutSet, SHORTCUT } from '../game/src/shortcut.js';
import { layoutFeatures, gripAt, jumpAt } from '../game/src/features.js';
import { AIDriver } from '../game/src/ai.js';
import { signatureAt, hairpinS, SIGNATURES, SIGNATURE_KINDS } from '../game/src/signatures.js';
import { recordRace, discoverSignature, emptyProgress, starsEarned, upgradeProgress, noteDeed, notePolled, starCount, starTotal, trackStars, collectRewards, rewardProgress, owned, achievementProgress, goalProgress, unlockText, nextReward } from '../game/src/progress.js';
import { PAINTS, BASE_PAINTS } from '../game/src/config.js';
import { OBJECTIVES } from '../game/src/maps/objectives.js';
import { ACHIEVEMENTS } from '../game/src/achievements.js';
import { FLAMES, WHEELS, HORNS, REWARDS } from '../game/src/cosmetics.js';

const shortcutCache = new Map();
const shortcutsOf = (id) => {
  if (!shortcutCache.has(id)) {
    const lay = LAYOUTS[id];
    const t = new TrackPath(lay.points, { width: lay.width });
    // as the game builds them: clear of any loop or tunnel (world.js)
    shortcutCache.set(id, { t, list: findShortcuts(t, undefined, 3, SHORTCUT, layoutFeatures(t, lay).avoid) });
  }
  return shortcutCache.get(id);
};

test('every track gets 2-3 smooth shortcuts that save distance and do not overlap', () => {
  for (const id of Object.keys(LAYOUTS)) {
    const { t, list } = shortcutsOf(id);
    assert.ok(list.length >= 2 && list.length <= 3, `${id}: ${list.length} shortcuts`);
    for (const sc of list) {
      assert.ok(sc.saving >= SHORTCUT.minSavingExtra && sc.saving <= SHORTCUT.maxSaving, `${id}: saves ${sc.saving}`);
      for (let i = 0; i < sc.path.n; i++) assert.ok(Math.abs(sc.path.curv[i]) <= 1 / (SHORTCUT.minRadius * 0.85) + 1e-6, `${id}: tight at ${i}`);
      assert.ok(sc.mainGap.some(Boolean), `${id}: no barrier gap`);
      assert.ok(sc.a > 150 && sc.b < t.length - 100, `${id}: too close to the start line`);
    }
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const [p, q] = [list[i], list[j]];
      assert.ok(p.b + 100 < q.a || q.b + 100 < p.a, `${id}: shortcuts ${i} and ${j} overlap`);
    }
    // the first has a full ramp, later ones are hidden behind fences
    assert.ok(list[0].ramps.length === 1 && !list[0].ramps[0].half && !list[0].fence);
    assert.ok(list.slice(1).every((sc) => sc.fence));
  }
});

test('an AI that takes a shortcut drives through it cleanly and gains time', () => {
  for (const id of ['city', 'canyon']) {
    const { t, list } = shortcutsOf(id);
    const set = new ShortcutSet(t, list);
    const lapTime = (chance) => {
      const v = new Vehicle(CARS[1]);
      v.placeOnTrack(t, 0, 0, 0);
      const ai = new AIDriver(v, t, { skill: 1, aggression: 0, shortcuts: list, shortcutChance: chance });
      ai.boostCooldown = 1e9;
      let dist = 0, last = v.s, time = 0, entered = 0, was = false, hits = 0, airs = 0;
      while (dist < t.length && time < 160) {
        const c = ai.think(1 / 120, [], null, 0, 0);
        c.boost = false;
        assert.ok(!c.needsReset, `${id}: AI got stuck`);
        v.update(1 / 120, c, 1);
        const h = constrainOnRoads(v, t, set, 1 / 120);
        if (h && h.vn > 3) hits++;
        if (v.onSC && !was) entered++;
        was = v.onSC;
        if (v.events) { airs += v.events.filter((e) => e.type === 'land' && e.airTime > 0.3).length; v.events.length = 0; }
        dist += t.deltaS(last, v.s); last = v.s; time += 1 / 120;
      }
      return { time, entered, hits, airs };
    };
    const main = lapTime(0), cut = lapTime(2); // 2: certain even for the fenced ones (x0.6)
    assert.equal(main.entered, 0);
    assert.equal(cut.entered, list.length, `${id}: entered ${cut.entered} of ${list.length}`);
    assert.ok(cut.hits <= 1, `${id}: ${cut.hits} wall hits`);
    assert.ok(cut.airs >= 1, `${id}: never got airborne off a ramp`);
    assert.ok(cut.time < main.time, `${id}: shortcuts ${cut.time.toFixed(1)} vs ${main.time.toFixed(1)}`);
  }
});

test('ramp tricks: drift + steer at take-off spins the car round by landing', () => {
  const { t, list } = shortcutsOf('city');
  const set = new ShortcutSet(t, list);
  for (const sc of list.filter((x) => x.ramps.length)) {
    const r = sc.ramps[0];
    const v = new Vehicle(CARS[0]);
    const start = sc.path.pointAt(r.u0 - 25, r.half ? r.half * 2.5 : 0);
    v.placeOnTrack(t, sc.mainS(r.u0 - 25), 0, 0);
    Object.assign(v, { x: start.x, z: start.z, heading: start.heading, vx: Math.sin(start.heading) * 40, vz: Math.cos(start.heading) * 40, onSC: true, sc, scIdx: -1 });
    let landed = null;
    for (let i = 0; i < 600 && !landed; i++) {
      const u = v.onSC ? v.scU : 0;
      const trick = u > r.u0 - 3 && u < r.u0 + r.len + 1;
      v.update(1 / 120, { steer: trick ? 0.8 : 0, throttle: 1, brake: 0, handbrake: trick, boost: false }, 1);
      constrainOnRoads(v, t, set, 1 / 120);
      if (v.events && v.events.length) landed = v.events.find((e) => e.type === 'land');
    }
    assert.ok(landed, 'never landed');
    assert.ok(landed.airTime > 0.5, `air time ${landed.airTime}`);
    assert.equal(landed.trick, r.half ? 'roll' : 'spin');
    assert.ok(landed.clean, 'trick not finished by landing');
    assert.equal(v.trickYaw + v.trickRoll, 0);
  }
});

test('signature takedown spots', () => {
  const t = new TrackPath(LAYOUTS.coast.points, { width: LAYOUTS.coast.width });
  const hp = hairpinS(t);
  const ctx = (o) => ({ track: t, s: 1000, onShortcut: false, hairpin: hp, landmark: { s: [800], range: 80 }, ...o });
  assert.equal(signatureAt('coast', ctx({ s: 820 })).id, 'landmark');
  assert.equal(signatureAt('coast', ctx({ s: hp + 10 })).id, 'hairpin');
  assert.equal(signatureAt('coast', ctx({ s: t.length - 20 })).id, 'line');
  assert.equal(signatureAt('coast', ctx({ onShortcut: true })).id, 'shortcut');
  assert.equal(signatureAt('coast', ctx({ s: (hp + 1500) % t.length, landmark: null })), null);
  for (const defs of Object.values(SIGNATURES)) for (const k of SIGNATURE_KINDS) assert.ok(defs[k].name && defs[k].line);
});

// one player's race so far, as session.js keeps it (deed())
const raceOn = (map, car = 'viper') => ({ map, car, deeds: {}, best: {} });
function doDeed(P, R, id, value = 1) {
  R.deeds[id] = (R.deeds[id] || 0) + 1;
  R.best[id] = Math.max(R.best[id] ?? -Infinity, value);
  return noteDeed(P, R, id, value);
}
const POWERFUL = ['SHOCKWAVE', 'RICOCHET TAKEDOWN', 'STRUCK DOWN', 'SLICKED'];
const DEEDS = new Set(['drift', 'nearmiss', 'air', 'roll', 'spin', 'donut', 'jump', 'loop', 'corkscrew', 'wallride', 'shortcut', 'fence', 'blast', 'boost', 'power', 'wreck',
  'takedown', 'payback', 'lap', 'finish', 'win', 'podium', 'clean', 'last-win', ...['shockwave', 'ricochet', 'strike', 'oil'].map((p) => `power:${p}`), ...SIGNATURE_KINDS.map((k) => `sig:${k}`),
  ...['TAKEDOWN!', 'GRINDER', 'SHUNT', 'AIR STRIKE', 'LANDED ON', 'TRAIN WRECK', ...POWERFUL].map((l) => `takedown:${l}`)]);
const POLLED = ['lead', 'speed', 'chain']; // only ever in `best`

test('stars and signatures', () => {
  assert.deepEqual(starsEarned({ pos: 1, takedowns: 5, crashes: 0 }), [true, true, true]);
  assert.deepEqual(starsEarned({ pos: 2, takedowns: 4, crashes: 1 }), [false, false, false]);
  const P = emptyProgress();
  assert.deepEqual(recordRace(P, 'coast', { pos: 1, takedowns: 12, crashes: 2 }), [0, 1]);
  assert.deepEqual(recordRace(P, 'coast', { pos: 1, takedowns: 0, crashes: 0 }), [2]); // only the new one
  assert.deepEqual(P.stars.coast, [true, true, true]);
  assert.equal(starCount(P), 3);
  assert.ok(discoverSignature(P, 'coast', 'line'));
  assert.ok(!discoverSignature(P, 'coast', 'line'));
});

test('a save from before the objectives loads unharmed and loses nothing', () => {
  const stars = { coast: [true, true, true], city: [true, true, false], snow: [true, false, false] };
  const P = upgradeProgress({ stars: structuredClone(stars), signatures: { coast: ['line'] }, totalTakedowns: 61 });
  assert.deepEqual(P.stars, stars);
  assert.deepEqual(P.signatures, { coast: ['line'] });
  assert.equal(P.totalTakedowns, 61);
  for (const p of ['sunburst', 'toxic', 'sakura', 'midnight', 'chrome']) assert.ok(owned(P, 'paint', p), p); // (6 stars gave the chrome one)
  assert.ok(!owned(P, 'paint', 'gold') && !owned(P, 'paint', 'copper'));
  assert.ok(P.done.includes('rookie'));
  const again = JSON.stringify(P);
  assert.equal(JSON.stringify(upgradeProgress(JSON.parse(again))), again); // once is enough
  const full = upgradeProgress({ stars: { a: [true, true, true], b: [true, true, true], c: [true, true, true], d: [true, true, true] } });
  assert.ok(owned(full, 'paint', 'gold'));
  assert.deepEqual(upgradeProgress({}), emptyProgress());
  assert.deepEqual(upgradeProgress({ stars: { coast: 7 }, n: [], done: 'x', goals: null }), emptyProgress());
});

test('every track has three objectives of its own, and each can be earned', () => {
  const maps = Object.keys(OBJECTIVES);
  assert.ok(maps.length >= 11);
  for (const map of maps) {
    const list = OBJECTIVES[map];
    assert.equal(list.length, 3, map);
    assert.equal(new Set(list.map((g) => g.id)).size, 3, `${map}: ids`);
    const P = emptyProgress();
    for (const g of list) {
      assert.ok(g.id && g.name === g.name.toUpperCase() && g.desc && g.desc.length <= 60, `${map} ${g.id}`);
      if (POLLED.includes(g.deed)) assert.ok(g.best, `${map} ${g.id}: ${g.deed} has no count`);
      else assert.ok(DEEDS.has(g.deed) || /^map:/.test(g.deed), `${map} ${g.id}: nobody reports ${g.deed}`);
      const R = raceOn(map), times = g.best || g.under ? 1 : g.need || 1;
      let got = [];
      if (POLLED.includes(g.deed)) { R.best[g.deed] = g.need * 0.9; assert.equal(notePolled(P, R).goals.length, 0); R.best[g.deed] = g.need; got = notePolled(P, R).goals; } else {
        if (g.under) assert.ok(!doDeed(P, R, g.deed, g.under + 1).goals.length);
        for (let i = 0; i < times; i++) { assert.equal(got.length, 0, `${map} ${g.id}: too early`); assert.ok(goalProgress(g, R).have <= i || g.best); got = doDeed(P, R, g.deed, g.best ? g.need : g.under || 1).goals; }
      }
      assert.ok(got.some((x) => x.id === g.id), `${map} ${g.id} can't be earned`);
      assert.ok(!doDeed(P, R, g.deed, g.need || 1).goals.some((x) => x.id === g.id), 'only once');
      if (g.without) { const Q = emptyProgress(), B = raceOn(map); doDeed(Q, B, g.without); for (let i = 0; i < times; i++) assert.equal(doDeed(Q, B, g.deed).goals.length, 0, `${map} ${g.id}: ${g.without}`); }
    }
    assert.deepEqual(trackStars(P, map).slice(3), [true, true, true]);
  }
});

test('achievements: unique, and every one can be earned', () => {
  assert.equal(new Set(ACHIEVEMENTS.map((a) => a.id)).size, ACHIEVEMENTS.length);
  assert.equal(new Set(ACHIEVEMENTS.map((a) => a.name)).size, ACHIEVEMENTS.length);
  for (const a of ACHIEVEMENTS) {
    assert.ok(a.stars >= 1 && a.stars <= 3 && a.need > 0, a.id);
    for (const d of [...(a.total || []), ...(a.each || []), a.sum, a.race, a.without].filter(Boolean)) assert.ok(DEEDS.has(d), `${a.id}: nobody reports ${d}`);
    const P = emptyProgress();
    let R = raceOn('coast'), got = [];
    const maps = Object.keys(OBJECTIVES);
    for (let i = 0; i < 400 && !got.some((x) => x.id === a.id); i++) {
      if (a.of === 'takedowns') got = doDeed(P, R, 'takedown').achievements;
      else if (a.of === 'signatures') { discoverSignature(P, maps[i >> 2], SIGNATURE_KINDS[i % 4]); got = doDeed(P, R, 'takedown').achievements; } else if (a.of === 'tracks' || a.of === 'cars') { recordRace(P, maps[i % maps.length], { pos: 1, takedowns: 0, crashes: 1 }); got = doDeed(P, raceOn(maps[i % maps.length], CARS[i % CARS.length].id), 'win').achievements; } else if (a.of === 'full') {
        recordRace(P, 'coast', { pos: 1, takedowns: 5, crashes: 0 });
        P.goals.coast = OBJECTIVES.coast.slice(0, i).map((g) => g.id);
        got = doDeed(P, R, 'finish').achievements;
        assert.equal(got.some((x) => x.id === 'full'), i === 3);
      } else if (a.top) { R.best[a.top] = i + 1; got = notePolled(P, R).achievements; } else {
        const list = a.total || a.each || [a.sum || a.race];
        if (!a.race && i % 5 === 0) R = raceOn('coast');
        got = doDeed(P, R, list[i % list.length], 1.3).achievements;
      }
    }
    assert.ok(got.some((x) => x.id === a.id), `${a.id} can't be earned`);
    const p = achievementProgress(P, a);
    assert.ok(p.done && p.have === a.need, a.id);
  }
});

test('what a race may not count: a takedown spoils AFTER YOU, a new race starts the counts again', () => {
  const P = emptyProgress(), R = raceOn('coast');
  doDeed(P, R, 'takedown');
  assert.ok(!doDeed(P, R, 'win').achievements.some((a) => a.id === 'pacifist'));
  for (let k = 0; k < 3; k++) { const Q = raceOn('coast'); for (let i = 0; i < 4; i++) doDeed(P, Q, 'nearmiss'); }
  assert.equal(P.n['#nearmiss'], 4);
  assert.equal(P.totalTakedowns, 1);
  assert.deepEqual(P.cars, ['viper']);
});

test('rewards: unique, within reach, spread out, and yours for good', () => {
  assert.equal(new Set(REWARDS.map((r) => `${r.kind}:${r.id}`)).size, REWARDS.length);
  for (const list of [FLAMES, WHEELS, HORNS]) { assert.ok(!list[0].unlock); assert.equal(new Set(list.map((x) => x.id)).size, list.length); }
  assert.ok(PAINTS.slice(0, BASE_PAINTS).every((p) => !p.unlock) && PAINTS.slice(BASE_PAINTS).every((p) => p.unlock));
  const most = starTotal(Object.keys(OBJECTIVES)), ids = new Set(ACHIEVEMENTS.map((a) => a.id));
  for (const { unlock: u, id } of REWARDS) {
    assert.ok(u.stars ? u.stars <= most * 0.85 : u.takedowns ? u.takedowns <= 300 : ids.has(u.ach), `${id} is out of reach`);
    assert.ok(unlockText(u));
  }
  // by stars alone the next one is never more than 20 away
  const steps = [0, ...REWARDS.map((r) => r.unlock.stars).filter(Boolean).sort((a, b) => a - b)];
  for (let i = 1; i < steps.length; i++) assert.ok(steps[i] - steps[i - 1] <= 20, `a gap before ${steps[i]}`);
  const P = emptyProgress();
  assert.equal(collectRewards(P).length, 0);
  P.totalTakedowns = 10;
  assert.deepEqual(collectRewards(P).map((r) => r.id), ['sunburst']);
  assert.equal(collectRewards(P).length, 0); // told once
  P.totalTakedowns = 0;
  assert.ok(owned(P, 'paint', 'sunburst'));
  P.totalTakedowns = 24;
  assert.equal(nextReward(P, 'paint').id, 'toxic');
  assert.deepEqual(rewardProgress(P, { takedowns: 25 }), { have: 24, need: 25 });
});

test('forks and merges: walls only where a barrier is drawn (no invisible walls)', () => {
  let r = 7;
  const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  let drives = 0, hits = 0;
  for (const id of Object.keys(LAYOUTS)) {
    const { t, list } = shortcutsOf(id);
    const set = new ShortcutSet(t, list);
    for (const sc of list) {
      for (const atMerge of [false, true]) {
        for (let k = 0; k < 120; k++) {
          // drive at a random angle across the gap between the roads
          const v = new Vehicle(CARS[k % CARS.length]);
          if (k % 2) {
            // start on the main road near the fork / merge, close to the shortcut's edge
            const s = atMerge ? sc.b - 10 - rnd() * 60 : sc.a + rnd() * 60;
            v.placeOnTrack(t, s, sc.side * (t.halfWidth - 1.5 - rnd() * 6), 0);
          } else {
            // or on the shortcut itself, near its ends, heading back toward the main road
            const u = atMerge ? sc.path.length - sc.overlapOut - rnd() * 40 : sc.overlapIn * rnd() + 5;
            const p = sc.path.pointAt(u, (rnd() - 0.5) * 2 * (sc.path.halfWidth - 1.2));
            v.placeOnTrack(t, sc.mainS(u), 0, 0);
            Object.assign(v, { x: p.x, z: p.z, heading: p.heading, onSC: true, sc, scIdx: -1 });
          }
          const ang = v.heading + (rnd() - 0.5) * 0.9;
          const sp = 15 + rnd() * 35;
          v.heading = ang; v.vx = Math.sin(ang) * sp; v.vz = Math.cos(ang) * sp;
          drives++;
          for (let i = 0; i < 120; i++) {
            const steer = (rnd() - 0.5) * 2;
            v.update(1 / 120, { steer, throttle: 1, brake: 0, handbrake: false, boost: false }, 1);
            const h = constrainOnRoads(v, t, set, 1 / 120);
            if (!h) continue;
            hits++;
            // the barrier the car touched must exist where it touched
            if (v.onSC) {
              const q = v.sc.path.project(v.x, v.z);
              const side = Math.sign(q.lateral) < 0 ? 0 : 1;
              assert.ok(!v.sc.pathGap[side][q.idx], `${id}: invisible shortcut wall at u=${q.s.toFixed(0)}`);
            } else {
              const p = t.project(v.x, v.z);
              assert.ok(!set.isGap(p.s, Math.sign(p.lateral)), `${id}: invisible main-road wall at s=${p.s.toFixed(0)}`);
            }
          }
        }
      }
    }
  }
  assert.ok(drives > 500 && hits > 0, `drives ${drives} hits ${hits}`);
});

// drive a car up to a ramp lip and through the jump with the given drift / steer inputs
function jump(sc, inputs) {
  const { t, list } = shortcutsOf('city');
  const set = new ShortcutSet(t, list);
  const r = sc.ramps[0];
  const v = new Vehicle(CARS[0]);
  const start = sc.path.pointAt(r.u0 - 30, r.half ? r.half * 2.5 : 0);
  v.placeOnTrack(t, sc.mainS(r.u0 - 30), 0, 0);
  Object.assign(v, { x: start.x, z: start.z, heading: start.heading, vx: Math.sin(start.heading) * 42, vz: Math.cos(start.heading) * 42, onSC: true, sc, scIdx: -1 });
  for (let i = 0; i < 700; i++) {
    const u = v.onSC ? v.scU : 0;
    const c = inputs(u - (r.u0 + r.len), v.air);
    v.update(1 / 120, { throttle: 1, brake: 0, boost: false, steer: 0, handbrake: false, ...c }, 1);
    constrainOnRoads(v, t, set, 1 / 120);
    const e = v.events && v.events.find((x) => x.type === 'land');
    if (e) return e;
  }
  return null;
}

test('flat spin, aerial donut and barrel roll', () => {
  const { list } = shortcutsOf('city');
  const full = list.find((sc) => sc.ramps.length && !sc.ramps[0].half);
  const half = list.find((sc) => sc.ramps.length && sc.ramps[0].half);
  // drift into the lip, let go once airborne: one turn
  const spin = jump(full, (d, air) => ({ handbrake: d > -6 && !air, steer: d > -6 && !air ? 1 : 0 }));
  assert.equal(spin.trick, 'spin');
  assert.ok(spin.clean);
  // keep drift held through the jump: two turns
  const donut = jump(full, (d) => ({ handbrake: d > -6, steer: d > -6 ? -1 : 0 }));
  assert.equal(donut.trick, 'donut');
  assert.ok(donut.clean);
  // drift released a moment before the lip still counts
  const late = jump(full, (d) => ({ handbrake: d > -12 && d < -4, steer: d > -12 && d < -4 ? 1 : 0 }));
  assert.equal(late.trick, 'spin');
  // drift + steer just after take-off also starts one
  const air = jump(full, (d, inAir) => ({ handbrake: inAir && d < 6, steer: inAir && d < 6 ? 1 : 0 }));
  assert.ok(air.trick === 'spin' || air.trick === 'donut', `late start: ${air.trick}`);
  assert.ok(air.clean);
  // no input: just airtime
  assert.equal(jump(full, () => ({})).trick, null);
  if (half) {
    const roll = jump(half, (d, inAir) => ({ handbrake: d > -6 && !inAir, steer: d > -6 && !inAir ? 1 : 0 }));
    assert.equal(roll.trick, 'roll');
    assert.ok(roll.clean);
  }
});

test('fast jumps (with and without tricks) never crash and never hit a wall in the air', () => {
  for (const id of ['city', 'snow', 'jungle']) {
    const { t, list } = shortcutsOf(id);
    const set = new ShortcutSet(t, list);
    let runs = 0, landings = 0;
    for (const sc of list.filter((x) => x.ramps.length)) {
      const r = sc.ramps[0];
      for (let run = 0; run < 24; run++) {
        runs++;
        const v = new Vehicle(CARS[run % CARS.length]);
        const p = sc.path.pointAt(r.u0 - 50, r.half ? r.half * 2 : 0);
        v.placeOnTrack(t, sc.mainS(r.u0 - 50), 0, 0);
        const sp = 40 + (run % 8) * 6;
        Object.assign(v, { x: p.x, z: p.z, heading: p.heading, vx: Math.sin(p.heading) * sp, vz: Math.cos(p.heading) * sp, onSC: true, sc, scIdx: -1 });
        constrainOnRoads(v, t, set, 1 / 120);
        const mode = run % 3, st = run % 2 ? 0.8 : -0.8;
        for (let k = 0; k < 400; k++) {
          const d = (v.onSC ? v.scU : 999) - (r.u0 + r.len);
          const hb = mode === 0 ? false : mode === 1 ? d > -8 && !v.air : d > -8 && d < 15;
          const road = v.onSC ? v.sc.path : t;
          const q = road.project(v.x, v.z);
          const aim = road.pointAt(q.s + 12 + v.speed * 0.35, d < 0 && r.half ? r.half * 2.2 : 0);
          let e = Math.atan2(aim.x - v.x, aim.z - v.z) - v.heading;
          e = Math.atan2(Math.sin(e), Math.cos(e));
          v.update(1 / 120, { throttle: 1, boost: true, brake: 0, steer: hb ? st : Math.max(-1, Math.min(1, -e * 2.4)), handbrake: hb }, 1.32);
          const h = constrainOnRoads(v, t, set, 1 / 120);
          assert.ok(!(h && v.air), `${id}: hit a wall in the air`);
          const flying = v.air || v.landCool > 0;
          assert.ok(!(h && !flying && isWallCrash({ speed: h.speed, angleDeg: h.angle }, RULES)), `${id}: crashed after a jump (run ${run})`);
          if (v.events) for (const ev of v.events.splice(0)) if (ev.type === 'land') { landings++; if (ev.trick) assert.ok(ev.clean, `${id}: sloppy ${ev.trick}`); }
          if (!v.onSC && d > 60) break;
        }
      }
    }
    assert.equal(landings, runs, `${id}: ${landings} landings from ${runs} jumps`);
  }
});

// --- phones: touch steering, the boost button, GRAPHICS AUTO ----------------------------------
import { sliderSteer, tiltAngle, tiltSteer, BoostLatch } from '../game/src/touch.js';
import { autoQuality } from '../game/src/config.js';

test('thumb slider: dead zone, analog in between, full lock, symmetric', () => {
  assert.equal(sliderSteer(0, 60), 0);
  assert.equal(sliderSteer(3, 60), 0);
  const half = sliderSteer(30, 60);
  assert.ok(half > 0.3 && half < 0.6, `half travel steers ${half}`);
  assert.ok(sliderSteer(15, 60) < half && half < sliderSteer(45, 60));
  assert.equal(sliderSteer(60, 60), 1);
  assert.equal(sliderSteer(500, 60), 1);
  assert.equal(sliderSteer(-30, 60), -half);
});

test('tilt: turning the phone clockwise like a wheel steers right, held either way round', () => {
  const g = 9.8, deg = Math.PI / 180;
  // reaction to gravity in device axes (x = right edge, y = top edge in portrait) when the phone
  // is turned clockwise by phi from how it is held in each orientation
  const readings = {
    0: (p) => [-g * Math.sin(p), g * Math.cos(p)], // portrait: top up
    90: (p) => [g * Math.cos(p), g * Math.sin(p)], // landscape, top of the phone to the left
    270: (p) => [-g * Math.cos(p), -g * Math.sin(p)], // landscape, top to the right
  };
  for (const [screen, read] of Object.entries(readings)) {
    for (const sign of [1, -1]) { // iOS reports the opposite sign
      const angle = (p) => { const [x, y] = read(p); return tiltAngle(sign * x, sign * y, Number(screen)); };
      const neutral = angle(0);
      assert.equal(tiltSteer(angle(0), neutral), 0, `${screen}: level`);
      assert.ok(tiltSteer(angle(10 * deg), neutral) > 0.2, `${screen}: clockwise turns right`);
      assert.ok(tiltSteer(angle(-10 * deg), neutral) < -0.2, `${screen}: anticlockwise turns left`);
      assert.equal(tiltSteer(angle(40 * deg), neutral), 1, `${screen}: full lock`);
      assert.equal(tiltSteer(angle(1 * deg), neutral), 0, `${screen}: a shaky hand does nothing`);
    }
  }
});

test('boost button: a tap fires it until the meter is empty, a hold boosts while held', () => {
  const b = new BoostLatch();
  b.down(0); b.up(100);
  assert.ok(b.on, 'tap latches');
  b.update(500, true);
  assert.ok(b.on, 'stays on while boosting');
  b.update(900, false);
  assert.ok(!b.on, 'lets go once the meter runs dry');
  b.down(1000); b.up(1100); b.down(1500); b.up(1600);
  assert.ok(!b.on, 'second tap stops it');
  b.down(2000);
  assert.ok(b.on, 'held');
  b.up(3000);
  assert.ok(!b.on, 'released after a hold');
});

test('graphics AUTO: desktops start high, phones by GPU class', () => {
  assert.equal(autoQuality('ANGLE (NVIDIA Quadro P2000)', false), 'high');
  assert.equal(autoQuality('Adreno (TM) 740', true), 'medium');
  assert.equal(autoQuality('Adreno (TM) 830', true), 'medium');
  assert.equal(autoQuality('Adreno (TM) 650', true), 'low');
  assert.equal(autoQuality('Mali-G715-Immortalis MC11', true), 'medium');
  assert.equal(autoQuality('Mali-G78 MP14', true), 'low');
  assert.equal(autoQuality('Apple GPU', true), 'medium');
  assert.equal(autoQuality('', true), 'low');
});

// --- ice (Whiteout Summit's frozen tarn): the same steering slides wider ------------------------
test('on ice a car grips less: the same flick of steering leaves it sliding sideways longer', () => {
  const slide = (surface) => {
    const v = new Vehicle(CARS[0]);
    v.vx = 0; v.vz = 60; v.heading = 0;
    v.surface = surface;
    for (let k = 0; k < 30; k++) v.update(1 / 120, { throttle: 1, brake: 0, steer: 1, handbrake: false, boost: false });
    let side = 0;
    for (let k = 0; k < 60; k++) {
      v.update(1 / 120, { throttle: 1, brake: 0, steer: 0, handbrake: false, boost: false });
      side += Math.abs(v.vx * Math.cos(v.heading) - v.vz * Math.sin(v.heading)) / 120;
    }
    return side;
  };
  const road = slide(1), ice = slide(0.45);
  assert.ok(ice > road * 1.3, `sideways drift on ice ${ice.toFixed(2)} vs road ${road.toFixed(2)}`);
});

test('the frozen tarn on Whiteout Summit is slippery and only there', () => {
  const lay = LAYOUTS.snow;
  const t = new TrackPath(lay.points, { width: lay.width });
  const { ice } = layoutFeatures(t, lay);
  assert.equal(ice.length, 1);
  const mid = (ice[0].a + ice[0].b) / 2;
  assert.ok(gripAt(ice, t, mid) < 0.6);
  assert.equal(gripAt(ice, t, t.wrapS(ice[0].b + 50)), 1);
  assert.equal(gripAt(ice, t, t.wrapS(ice[0].a - 50)), 1);
});

// --- set-piece jumps (features.js): safe at any speed, tricks land clean -----------------------
const jumpRun = (t, F, j, { sp, lat = 0, boost = false, trick = 0, car = CARS[1], air = null }) => {
  const set = new ShortcutSet(t, []);
  const v = new Vehicle(car);
  v.placeOnTrack(t, t.wrapS(j.sRamp - 60), lat, sp);
  let slam = 0, crash = false, land = null;
  for (let k = 0; k < 120 * 6 && !land; k++) {
    const q = t.project(v.x, v.z), d = t.deltaS(j.sLip, q.s);
    const hb = trick && d > -8 && !v.air;
    const aim = t.pointAt(t.wrapS(q.s + 12 + v.speed * 0.35), lat * 0.5);
    let e = Math.atan2(aim.x - v.x, aim.z - v.z) - v.heading;
    e = Math.atan2(Math.sin(e), Math.cos(e));
    v.update(1 / 120, { throttle: 1, boost, brake: 0, steer: hb ? trick : v.air && air !== null ? air : Math.max(-1, Math.min(1, -e * 2.4)), handbrake: hb }, 1.32);
    const h = constrainOnRoads(v, t, set, 1 / 120, {}, {}, F.jumps, F.banks);
    if (h && v.air) slam = Math.max(slam, h.vn || 0);
    if (h && !v.air && !(v.landCool > 0) && isWallCrash({ speed: h.speed, angleDeg: h.angle }, RULES)) crash = true;
    if (v.events) land = v.events.find((e) => e.type === 'land' && e.airTime > 0.3) || null;
  }
  return { slam, crash, land, lateral: v.lateral };
};

test('set-piece jumps: however fast a car arrives, it follows the road through the air', () => {
  for (const id of Object.keys(LAYOUTS)) {
    const lay = LAYOUTS[id], t = new TrackPath(lay.points, { width: lay.width }), F = layoutFeatures(t, lay);
    for (const j of F.jumps) {
      j.on = true; // (one that only opens on a later lap: the road has fallen)
      for (const sp of [56, 80, 105]) for (const lat of [-6, 0, 6]) {
        const r = jumpRun(t, F, j, { sp, lat, boost: sp > 90 });
        assert.ok(r.land, `${id}: landed (speed ${sp}, lane ${lat})`);
        assert.ok(r.slam < 3, `${id}: hit a wall in the air at ${r.slam.toFixed(1)} m/s (speed ${sp}, lane ${lat})`);
        assert.ok(!r.crash, `${id}: crashed after the jump (speed ${sp}, lane ${lat})`);
      }
    }
  }
});

test('a jump of the final lap is ordinary road until it falls, and leaves the other set pieces room', () => {
  for (const id of ['snow', 'canyon']) {
    const lay = LAYOUTS[id], t = new TrackPath(lay.points, { width: lay.width }), F = layoutFeatures(t, lay);
    const j = F.jumps.find((q) => q.fromLap === 'final'), mid = t.wrapS(j.sLip + j.gap / 2);
    assert.ok(j, `${id} has one`);
    assert.equal(jumpAt(F.jumps, mid), null, `${id}: whole at first`);
    j.on = true;
    assert.equal(jumpAt(F.jumps, mid), j, `${id}: open once it has fallen`);
    for (const o of [...F.jumps.filter((q) => q !== j).map((q) => q.sRamp), ...F.banks.map((q) => q.s0)]) {
      const d = t.deltaS(j.sLand, o);
      assert.ok(d < 0 || d > 120, `${id}: room to land (${d.toFixed(0)} m to the next set piece)`);
    }
  }
});

test('jumps that come or go on the final lap: Canal Quarter swaps its bridges, the Nebula Ring loses a piece', () => {
  const at = (id) => { const lay = LAYOUTS[id], t = new TrackPath(lay.points, { width: lay.width }); return { t, jumps: layoutFeatures(t, lay).jumps }; };
  const canal = at('canal');
  assert.deepEqual(canal.jumps.map((j) => [j.on, j.fromLap, j.untilLap]), [[true, null, 'final'], [false, 'final', null]]);
  const space = at('space'), hole = space.jumps.find((j) => j.fromLap === 'final');
  assert.equal(space.jumps.filter((j) => j.on).length, 1);
  assert.ok(!hole.on && hole.gap > 60, 'there until the final lap, then a long way across');
});

test('PULSAR: flies further off every set-piece jump, steers across the road up there and still lands on it', () => {
  const pulsar = carOf('pulsar'), plain = { ...pulsar, ability: PLAIN };
  for (const id of Object.keys(LAYOUTS)) {
    const lay = LAYOUTS[id], t = new TrackPath(lay.points, { width: lay.width }), F = layoutFeatures(t, lay);
    for (const j of F.jumps) for (const sp of [56, 80, 115]) {
      j.on = true;
      const go = (car, air) => jumpRun(t, F, j, { sp, car, air, boost: sp > 90 });
      const l = go(pulsar, -1), r = go(pulsar, 1), usual = go(plain, 0);
      for (const x of [l, r]) assert.ok(x.land && x.slam < 3 && !x.crash, `${id}: speed ${sp}: ${x.land ? `slam ${x.slam.toFixed(1)}${x.crash ? ', crash' : ''}` : 'no landing'}`);
      assert.ok(l.land.airTime > usual.land.airTime * 1.05, `${id}: ${l.land.airTime.toFixed(2)} s vs ${usual.land.airTime.toFixed(2)} s`);
      assert.ok(r.lateral - l.lateral > 3, `${id}: steers ${(r.lateral - l.lateral).toFixed(1)} m across`);
    }
  }
});

import { LEVEL, riverZ } from '../game/src/maps/dam.data.js';

test('Dam Break: the road is dry on lap 1, and only its two low stretches flood, never deep', () => {
  const lay = LAYOUTS.dam, t = new TrackPath(lay.points, { width: lay.width }), F = layoutFeatures(t, lay), set = new ShortcutSet(t, findShortcuts(t, undefined, 3, undefined, F.avoid));
  const deepest = LEVEL.map((level) => { let d = -Infinity; for (let i = 0; i < t.n; i++) if (Math.abs(t.z[i]) < 260 && t.y[i] < 30) d = Math.max(d, level(t.x[i]) - t.y[i]); return d; });
  assert.ok(deepest[0] < -5, 'lap 1 is dry');
  assert.ok(deepest[1] > 0.1 && deepest[1] < 0.5, `lap 2: ${deepest[1].toFixed(2)} m`);
  assert.ok(deepest[2] > 0.3 && deepest[2] < 0.8, `final lap: ${deepest[2].toFixed(2)} m`);
  // the riverbed route: dips well under lap 2's water, still above the stream on lap 1
  const bed = set.nearestTo(-134, 165);
  bed.sink(F.dips[0].depth);
  const low = Math.min(...bed.path.y), i = bed.path.y.indexOf(low);
  assert.ok(low > LEVEL[0](bed.path.x[i]) + 1 && low < LEVEL[1](bed.path.x[i]) - 2, `lowest at ${low.toFixed(1)}`);
  assert.ok(Math.max(...Array.from(bed.path.grade, Math.abs)) < 0.2, 'no steeper than a car takes');
  assert.ok(Math.abs(riverZ(-580)) < 8, 'the river runs under the bridge');
});

test('set-piece jumps: a drift into the lip spins the car round and lands it clean', () => {
  for (const id of ['canyon', 'coast', 'space']) {
    const lay = LAYOUTS[id], t = new TrackPath(lay.points, { width: lay.width }), F = layoutFeatures(t, lay);
    for (const trick of [-0.8, 0.8]) {
      const r = jumpRun(t, F, F.jumps[0], { sp: 60, trick });
      assert.ok(r.land && r.land.trick === 'spin' && r.land.clean, `${id}: ${r.land ? (r.land.trick || 'no trick') + (r.land.clean ? '' : ' (sloppy)') : 'no landing'}`);
    }
  }
});

import { clearOfRocks } from '../game/src/features.js';

test('a player wrecked by a boulder comes back past the rockfall, not into it', () => {
  const t = new TrackPath(LAYOUTS.canyon.points, { width: 20 });
  const rock = (s) => ({ kind: 'rock', s: t.wrapS(s), r: 1.9 });
  const gap = (s, list) => Math.min(...list.map((h) => Math.abs(t.deltaS(s, h.s))));
  // the canyon's pattern: two boulders about 11 m apart; crashed into the first or the second
  for (const base of [400, t.length - 5]) { // and across the start line
    const list = [rock(base), rock(base + 11)];
    for (const at of [-3, 0, 8, 12]) {
      const s = clearOfRocks(t, list, t.wrapS(base + at));
      assert.ok(gap(s, list) >= 7.9, `crashed at ${at}: back ${gap(s, list).toFixed(1)} m from a boulder`);
      assert.ok(t.deltaS(t.wrapS(base + 11), s) > 0, 'past both of them');
    }
  }
  // boulders further off, and snow drifts, move nobody
  assert.equal(clearOfRocks(t, [rock(480)], 400), 400);
  assert.equal(clearOfRocks(t, [{ kind: 'snow', s: 402, r: 2.6 }], 400), 400);
  assert.equal(clearOfRocks(t, [], 400), 400);
});

// --- the track select screen's pictures -----------------------------------------------------------
import { statSync } from 'node:fs';

test('every track has its picture for the track screen', () => {
  for (const id of Object.keys(LAYOUTS)) {
    const f = statSync(new URL(`../game/pics/${id}.webp`, import.meta.url), { throwIfNoEntry: false });
    assert.ok(f && f.size > 10000, `game/pics/${id}.webp is missing`);
    assert.ok(f.size < 200000, `game/pics/${id}.webp is ${Math.round(f.size / 1024)} KB: keep it under 200`);
  }
});

// --- music ----------------------------------------------------------------------------------------
import { SONGS, parseMelody, degree } from '../game/src/music.js';

test('every track has its own song, written out correctly', () => {
  for (const id of [...Object.keys(LAYOUTS), 'menu']) assert.ok(SONGS[id], `no song for ${id}`);
  const tunes = new Set();
  for (const [id, s] of Object.entries(SONGS)) {
    for (const row of [s.bass, s.arp, ...Object.values(s.drums)]) assert.equal(row.length, 16, `${id}: "${row}" is not a bar of 16ths`);
    for (const p of [s.A, s.B]) {
      const bars = parseMelody(p.mel);
      assert.equal(p.ch.length % bars.length, 0, `${id}: tune and chords have different lengths`);
      for (const n of bars.flat()) {
        assert.ok(Number.isFinite(n.d) && Number.isInteger(n.at), `${id}: a note off the 16ths`);
        const midi = s.root + (p.oct || 0) + degree(s.scale, n.d);
        assert.ok(midi >= 36 && midi <= 88, `${id}: note ${midi} is out of reach`);
      }
      tunes.add(p.mel);
    }
    // the chorus starts on a note of its chord
    const first = parseMelody(s.B.mel)[0][0];
    assert.ok([0, 2, 4].includes((((first.d - s.B.ch[0]) % 7) + 7) % 7), `${id}: the chorus starts off its chord`);
  }
  assert.equal(tunes.size, Object.keys(SONGS).length * 2, 'two songs share a tune');
});

// --- COASTER PARK's roller coaster ------------------------------------------------------------------
import { screamline, nuggetRun, flumeRun } from '../game/src/maps/coasterPath.js';
import { TrackIndex } from '../game/src/terrain-index.js';

test('the coasters run smoothly, clear of the road, slow over the crests and fast in the dips', () => {
  const track = new TrackPath(LAYOUTS.coaster.points, { width: LAYOUTS.coaster.width });
  const index = new TrackIndex(track, 40), F = layoutFeatures(track, LAYOUTS.coaster), sc = findShortcuts(track, index, 3, undefined, F.avoid).find((q) => q.a > 3200);
  assert.ok(sc, 'the way through the station is gone');
  for (const [path, crossings] of [[screamline(track, sc), 4], [nuggetRun(), 2], [flumeRun(), 0]]) {
    let over = 0, was = false;
    for (let i = 0; i < path.n; i++) {
      const j = (i + 1) % path.n, near = index.nearest(path.x[i], path.z[i], 2), on = near.dist < track.halfWidth + 1.5;
      if (on) assert.ok(path.y[i] - near.y > 11, `only ${(path.y[i] - near.y).toFixed(1)} m over the road at ${i}`);
      if (on && !was) over++;
      was = on;
      assert.ok(path.tx[i] * path.tx[j] + path.ty[i] * path.ty[j] + path.tz[i] * path.tz[j] > 0.97, `a kink at ${i}`);
      assert.ok(path.v[i] > 1 && path.v[i] < 60, `${path.v[i].toFixed(1)} m/s at ${i}`);
    }
    assert.equal(over, crossings);
    for (const t of [0, 7.3, path.period * 0.6]) assert.ok(Math.abs(path.timeAt(path.uAt(t)) - t) < 0.1, 'time and place disagree');
  }
  const s = screamline(track, sc);
  assert.ok(s.v[Math.round(s.uAt(s.timeAt(s.u.splash)))] > 2 * s.v[Math.round(s.u.top)], 'no thrill at the bottom');
});

import { heard, every, SOUNDS, MapSounds } from '../game/src/mapSounds.js';
import { readdirSync, readFileSync } from 'node:fs';
test('a sound on the map fades with distance, comes from its side and later from far off', () => {
  const car = { x: 0, y: 0, z: 0 }, cam = { position: { x: 0, y: 3, z: 8 }, quaternion: { x: 0, y: 0, z: 0, w: 1 } };
  const at = (x, z, mirrored = false) => ({ ...heard({}, x, 0, z, 350, car, cam, mirrored) });
  assert.ok(at(5, 0).gain > 0.9);
  assert.ok(at(100, -100).gain < at(40, -40).gain);
  assert.equal(at(360, 0).gain, 0);
  assert.ok(at(60, -20).pan > 0.2 && at(-60, -20).pan < -0.2, 'left and right');
  assert.ok(at(60, -20, true).pan < -0.2, 'a mirrored race swaps them');
  assert.ok(at(200, 0).wait > at(20, 0).wait && at(200, 0).cut < at(20, 0).cut, 'later and duller from far off');
});
test('a repeated map sound keeps its beat and starts over in a new race', () => {
  const due = every(3), hits = [];
  for (let t = 0; t < 10; t += 0.5) if (due(t)) hits.push(t);
  assert.deepEqual(hits, [0, 3, 6, 9]);
  assert.ok(due(0.1), 'a new race starts at once');
});
test('every sound the maps call for exists, and none can break a race', () => {
  for (const n of ['siren', 'crack', 'burst', 'splash', 'whistle', 'bell', 'alarm', 'whale', 'roar', 'explosion', 'coaster', 'cackle', 'firework', 'meow', 'hiss', 'jet', 'horn', 'creak', 'thud', 'crowd']) assert.ok(SOUNDS[n], n);
  const dir = new URL('../game/src/maps/', import.meta.url);
  for (const f of readdirSync(dir).filter((q) => q.endsWith('.js'))) {
    for (const [, n] of readFileSync(new URL(f, dir), 'utf8').matchAll(/(?:\.sound\??\.?|\bnoise|\bbreaking|\bsay)\('(\w+)'/g)) assert.ok(SOUNDS[n], `${f}: ${n}`);
  }
  const off = new MapSounds({ state: 'title', session: null, audio: { ctx: null }, renderer: { cameras: [] } });
  assert.ok(!off.play('crack', { x: 0, y: 0, z: 0 }));
  assert.ok(!off.play('no such sound', { x: 0, z: 0 }));
  off.frame();
});
