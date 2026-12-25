// One race: cars, AI, collisions, Burnout events (boost, near miss, draft, takedowns, crashes),
// power-ups, effects, cameras, audio and HUD feed. Supports one or two human players
// (split screen); each human has their own boost meter, power-up, camera and HUD.
// Online (opts.net) 2-8 players race on their own devices: every car has an owner (a player id,
// p0 = the host, who also runs the AI); cars owned by another device are "remote" - no physics or AI here, their state
// comes from net/online.js. Wrecking a remote car asks its owner to (see takedown()).
import * as THREE from 'three';
import { Vehicle } from './vehicle.js';
import { AIDriver } from './ai.js';
import { buildCar, disposeCar } from './carModel.js';
import { Effects } from './fx.js';
import { RaceTracker } from './race.js';
import { BoostSystem, RULES, isNearMiss, isDrafting, classifyImpact, isPushTakedown, isWallCrash } from './burnout.js';
import { flamePush } from './abilities.js';
import { CARS, PAINTS, BASE_PAINTS, AI_NAMES, AI_STYLES, LAPS, CAR_COUNT, clampCars } from './config.js';
import { wrapAngle } from './trackMath.js';
import { PickupState, layoutPickups, strikeTarget, stepShot, inBox, aiWantsPower, POWERS, PICKUP_RULES, AI_POWER } from './powerups.js';
import { PickupVisuals } from './pickups.js';
import { DriveAssist, ASSIST_RULES } from './assist.js';
import { signatureAt, hairpinS } from './signatures.js';
import { constrainOnRoads } from './shortcut.js';
import { tryEnterRail, railStep, railContacts, RAIL } from './rail.js';
import { jumpAt, bankAt, gripAt, zoneAt, clearOfRocks } from './features.js';
import { FenceProps } from './props.js';
import { RivalMarkers } from './markers.js';
import { FLAMES, WHEELS, HORNS, byId } from './cosmetics.js';

// what a human sees when a power-up (or a rival) wrecks them
const VICTIM_LABEL = { 'TAKEDOWN!': 'TAKEN OUT', 'RICOCHET TAKEDOWN': 'RICOCHETED', SHOCKWAVE: 'SHOCKWAVED', 'LANDED ON': 'CRUSHED', 'AIR STRIKE': 'BLINDSIDED', GRINDER: 'GROUND DOWN', SHUNT: 'SHUNTED' };
// named takedowns pay more boost than a plain one
const TAKEDOWN_BONUS = { 'AIR STRIKE': 1.5, 'LANDED ON': 1.5, GRINDER: 1.3, SHUNT: 1.15 };
const CAR_HIGH = 1.7; // a car this far (or less) over another is touching it

const CIRCLE_R = 1.05;
const CIRCLE_OFF = 1.2;
const SUB_DT = 1 / 120;

// seeded random (online: both devices build the same grid)
function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle(list, rand) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export class RaceSession {
  constructor(game, world, opts) {
    this.game = game;
    this.world = world;
    this.track = world.track;
    this.def = world.def;
    this.shortcuts = world.shortcuts || null; // ShortcutSet
    this.rails = world.rails || []; // loops, corkscrews, helixes (rail.js)
    this.jumps = world.jumps || []; // gaps to fly (features.js)
    this.wormholes = (world.tunnels || []).filter((t) => t.style === 'wormhole');
    this.drawbridges = this.jumps.filter((j) => j.spec.sign === 'DRAWBRIDGE');
    this.banks = world.banks || []; // wall-rides (features.js)
    this.trains = world.trains || []; // trains over level crossings: { train, s, tc, w }
    this.ice = world.ice || []; // frozen stretches of road (features.js)
    this.blasts = world.blasts || []; // jet blast behind a jet taking off (Skyport): { active, x, y, z, dx, dz }
    this.obstacles = world.obstacles || []; // boulders and snow drifts on the road (hazards.js)
    this.zones = world.zones || []; // flood water, sand ... (features.js)
    this.lap = 1; // the leader's
    this.landmark = world.landmark || null;
    this.hairpin = hairpinS(this.track);
    this.tmpP = {}; this.tmpQ = {};
    this.finalLap = false;
    this.laps = opts.laps ?? LAPS;
    const humanDefs = opts.players || [{ carIndex: opts.carIndex, paintIndex: opts.paintIndex }];
    // online: { role: 'host' | 'guest', me: player id, seed }; players[i] = { id, name, carIndex, paintIndex }
    const netOpts = opts.net || null;
    // now and then a race is mirrored (Settings: MIRRORED TRACKS); online, everyone's roll matches
    this.mirrored = !!opts.mirror && (netOpts ? mulberry32((netOpts.seed ^ 0x5f3759df) >>> 0)() : Math.random()) < 0.3;
    this.online = !!netOpts;
    this.role = netOpts ? netOpts.role : null;
    this.me = netOpts ? netOpts.me : null; // this device's player id online
    this.net = null; // the Online controller, attached by it
    const rand = netOpts ? mulberry32(netOpts.seed) : Math.random;
    this.split = !this.online && humanDefs.length > 1;
    this.fx = new Effects(world.scene);
    this.fx.smokeColor = this.def.smoke;
    this.state = 'countdown';
    this.countdown = 3.6;
    this.lastCount = 4;
    this.time = 0;
    this.timeScale = 1;
    this.slowmo = 0;
    this.finishTimer = 0;
    this.firstFinishAt = null;
    this.impactCooldown = 0;
    this.aiPowerCooldown = 6; // AI rivals hold fire for the first seconds
    this.tmpV = new THREE.Vector3(); this.tmpV2 = new THREE.Vector3(); this.tmpV3 = new THREE.Vector3();
    this.tmpM = new THREE.Matrix4();

    // grid: 8 cars; one player starts mid-pack, two players share a row
    const names = shuffle(AI_NAMES, rand);
    const aiSkill = [0.98, 0.955, 0.995, 0.94, 0.97, 0.95, 0.985];
    const aiAggro = [0.3, 0.7, 0.2, 0.85, 0.5, 0.4, 0.6];
    const humanPaints = humanDefs.map((h) => h.paintIndex);
    const paints = shuffle(PAINTS.slice(0, BASE_PAINTS).filter((p, i) => !humanPaints.includes(i)), rand);
    const numbers = shuffle([3, 7, 11, 13, 21, 44, 77, 88, 99, 5, 23, 61], rand);
    // grid size: opts.cars (players + AI); the players start mid-pack (slots 4 and 5 of 8)
    const total = Math.max(humanDefs.length, clampCars(opts.cars ?? CAR_COUNT.def));
    const last = total - 1;
    const nh = humanDefs.length;
    let humanSlots;
    if (nh === 1) humanSlots = [Math.min(5, last)];
    else if (nh === 2) humanSlots = [Math.min(4, last - 1), Math.min(5, last)];
    else { // online groups start mid-pack together
      const first = Math.max(0, Math.min(total - nh, Math.ceil(total / 2) - Math.ceil(nh / 2)));
      humanSlots = humanDefs.map((h, i) => first + i);
    }
    const aiCount = total - humanDefs.length;
    // rival styles in proportion to the field: about one AI in six of each (staggered so a
    // small field gets a bully first), dealt out at random; the rest are all-rounders
    const styles = [];
    AI_STYLES.forEach((st, k) => { for (let i = Math.round((aiCount - k) / 6); i > 0; i--) styles.push(st); });
    while (styles.length < aiCount) styles.push(null);
    const aiStyles = shuffle(styles, rand);
    // their cars: every kind once before any comes twice
    const garage = [];
    while (garage.length < aiCount) garage.push(...shuffle(CARS.slice(), rand));
    // some rivals show off earned flames and wheels (rolled apart from `rand`: it never shifts the grid)
    const rl = netOpts ? mulberry32((netOpts.seed ^ 0x2c1b3c6d) >>> 0) : Math.random;
    const flash = (list, chance) => (rl() < chance ? list[1 + Math.floor(rl() * (list.length - 1))] : list[0]);
    const L = this.track.length;
    this.cars = [];
    this.humans = [];
    let ai = 0;
    for (let slot = 0; slot < aiCount + humanDefs.length; slot++) {
      const row = Math.floor(slot / 2), col = slot % 2;
      const s = L - 12 - row * 11 - col * 5;
      const lat = col ? 4.2 : -4.2;
      const hi = humanSlots.indexOf(slot);
      const isPlayer = hi >= 0;
      const hd = isPlayer ? humanDefs[hi] : null;
      const spec = isPlayer ? CARS[hd.carIndex] : garage[ai];
      // online: who drives this car (AI cars are the host's)
      const owner = !this.online ? null : isPlayer ? hd.id : 'p0';
      const remote = this.online && owner !== this.me;
      const local = isPlayer && !remote; // a human playing on this device
      const paint = isPlayer ? PAINTS[hd.paintIndex].hex : paints[ai % paints.length].hex;
      const flame = isPlayer ? byId(FLAMES, hd.flame) : flash(FLAMES, 0.35), wheels = isPlayer ? hd.wheels : flash(WHEELS, 0.45).id;
      const v = new Vehicle(spec);
      v.placeOnTrack(this.track, s, lat, 0);
      const model = buildCar(spec.style, paint, { underglow: this.def.underglow ? paint : null, number: isPlayer ? hi + 1 : numbers[ai], finish: isPlayer ? PAINTS[hd.paintIndex].finish : null, wheels });
      v.eye = model.eye; // where the HOOD camera sits
      model.root.rotation.order = 'YXZ';
      world.scene.add(model.root);
      const car = {
        id: this.online ? (isPlayer ? (local ? 'player' : hd.id) : `ai${ai}`) : isPlayer ? (hi === 0 ? 'player' : 'player2') : `ai${ai}`,
        name: isPlayer ? (this.split ? `P${hi + 1}` : this.online ? hd.name || (local ? 'YOU' : 'FRIEND') : 'YOU') : names[ai],
        isPlayer, vehicle: v, model, spec, paint, flame, horn: isPlayer ? byId(HORNS, hd.horn) : null, human: null, owner, remote, index: slot,
        ai: isPlayer || remote ? null : new AIDriver(v, this.track, { lane: lat * 0.6, skill: aiSkill[ai % aiSkill.length], aggression: aiAggro[ai % aiAggro.length], shortcuts: this.shortcuts ? this.shortcuts.list : [], style: aiStyles[ai] }),
        controls: { steer: 0, throttle: 0, brake: 0, handbrake: false, boost: false },
        power: null, powerTime: 0,
        pushedAt: -99, pushedBy: null, lastContact: -99, prevFwd: [0, 0], respawn: 0, mul: 1,
      };
      if (isPlayer && !remote) {
        const H = {
          index: this.online ? 0 : hi, car, boost: new BoostSystem(RULES, v.perk), powerHeld: false, drafting: false,
          wrongWayTime: 0, takedowns: 0, boostVis: 0, flash: 0, wasBoosting: false, finished: false,
          rig: game.rigs[this.online ? 0 : hi], input: null, incoming: false, shieldUntil: -99,
          rival: null, crashes: 0, paybacks: 0, drama: '',
          deeds: {}, best: {}, deedAt: {}, // what they did this race: see deed()
          assist: new DriveAssist(this.track), assistOn: game.assistOn(this.online ? 0 : hi),
        };
        car.human = H;
        this.humans[H.index] = H;
      } else if (!isPlayer) ai++;
      this.cars.push(car);
    }
    this.vehicles = this.cars.map((c) => c.vehicle);
    this.player = this.humans[0].car; // primary player (debug hooks, single-player code paths)
    this.racers = this.cars.filter((c) => c.isPlayer); // every human, here or on the other device
    this.race = new RaceTracker(L, this.laps, this.cars.map((c) => c.id));
    for (const c of this.cars) this.race.update(c.id, c.vehicle.s, 0);

    // road pickups and power-up objects
    // (none on a set piece: they would float over a curl or a gap)
    const pickList = layoutPickups(L, this.track.halfWidth, { rand }).filter((p) => !this.nearRail(p.s, 25) && !this.jumps.some((j) => j.near(p.s, 30)) && !this.banks.some((b) => b.inSpan(p.s, 10)));
    for (const sc of this.shortcuts ? this.shortcuts.list : []) {
      if (!sc.boostRing) continue;
      // a boost ring halfway along: a reason to find this one
      const sp = sc.path.pointAt(sc.path.length / 2, 0);
      pickList.push({ kind: 'boost', s: sc.mainS(sc.path.length / 2), lateral: 0, pos: sp });
    }
    this.pickState = new PickupState(pickList);
    this.pickVis = new PickupVisuals(world.scene, this.track, this.pickState.items);
    this.shots = []; // ricochet shots: {owner, s, lat, vs, vl, t}
    this.slicks = []; // oil slicks: {owner, id, s, lat, t}
    this.slickId = 0;
    this.pendingStrikes = [];
    this.markers = new RivalMarkers(world.scene, this.humans.length);
    this.fences = new FenceProps(world.scene, this.shortcuts ? this.shortcuts.list : [], this.def.trackStyle.shortcut);

    if (this.def.headlights) {
      for (const H of this.humans) {
        const spot = new THREE.SpotLight(0xe8f0ff, 120, 90, 0.55, 0.6, 1.4);
        spot.position.set(0, 0.8, 2.0);
        spot.target.position.set(0, 0, 30);
        H.car.model.root.add(spot, spot.target);
      }
    }
    for (const H of this.humans) H.rig.snap = true;
    if (world.startLap) world.startLap(1, this.laps, true);
  }

  // Something a player did, for the objectives and achievements (progress.js). H.deeds[id] counts it over
  // the race, H.best[id] keeps the largest value (seconds in the air, km/h ...). The ids:
  //   drift (s), nearmiss, air (s), roll / spin / donut, jump (a set piece's), loop, corkscrew, wallride (s),
  //   shortcut, fence, blast, boost, power + power:<kind>, wreck, takedown + takedown:<label>, payback,
  //   sig:<kind>, lap (s), chain (the multiplier), speed (km/h), lead (s in front, all told), and at the
  //   finish: finish, win, podium, clean (never wrecked), last-win (won after being last on the final lap)
  //   map:<name>  from the map itself (its scenery.deed)
  deed(H, id, value = 1) {
    if (!H || this.state === 'countdown') return;
    H.deeds[id] = (H.deeds[id] || 0) + 1;
    H.best[id] = Math.max(H.best[id] ?? -Infinity, value);
    if (this.game.onDeed) this.game.onDeed(H, id, value, this);
  }

  // the leader starts another lap: tell the map; a stretch of road that is due to fall does so as
  // soon as nobody is on it or about to be
  updateTrackChanges() {
    const lead = this.race.standings()[0], lap = Math.max(1, Math.min(this.laps, lead.maxLap + 1));
    if (lap > this.lap && this.world.startLap) {
      this.lap = lap;
      const say = this.world.startLap(lap, this.laps);
      if (say) this.popupAll(say.title, say.sub || '', say.kind || 'hot');
    }
    for (const j of this.jumps) if (j.due && !this.cars.some((c) => { const d = j.d(c.vehicle.s); return d > -90 && d < j.ramp + j.gap + 12; })) this.world.dropJump(j);
  }

  // the deeds nothing else reports: time in front, top speed, the chain, the map's own
  updateDeeds(dt) {
    if (this.state !== 'racing') return;
    const first = this.race.standings()[0];
    for (const H of this.humans) {
      const v = H.car.vehicle;
      if (H.finished || v.wrecked) continue;
      if (first.id === H.car.id) H.best.lead = (H.best.lead || 0) + dt;
      if (v.flow < 1) H.cleanRun = false;
      else if (!H.cleanRun) { H.cleanRun = true; if (!(this.time < H.cleanSaid + 25)) { H.cleanSaid = this.time; this.popup('CLEAN RUN', 'TOP SPEED UP', 'good', H); } }
      H.best.speed = Math.max(H.best.speed || 0, v.speed * 3.6);
      H.best.chain = Math.max(H.best.chain || 0, H.boost.multiplier);
      if (v.onSC !== H.wasSC) { H.wasSC = v.onSC; if (v.onSC) this.deed(H, 'shortcut'); }
      if (this.world.deed) {
        const id = this.world.deed(v, this.time);
        if (id && !(this.time < H.deedAt[id] + 5)) this.deed(H, `map:${id}`);
        if (id) H.deedAt[id] = this.time; // (once each time through)
      }
    }
  }

  dispose() {
    for (const c of this.cars) {
      this.world.scene.remove(c.model.root);
      disposeCar(c.model);
    }
    this.pickVis.dispose();
    this.markers.dispose();
    this.fences.dispose();
    this.game.audio.setIntensity(0);
    for (const o of [this.fx.skids.mesh, this.fx.smoke.points, this.fx.glow.points, this.fx.debris.mesh]) {
      this.world.scene.remove(o);
      o.geometry.dispose();
      o.material.dispose();
    }
  }

  // --- single-player compatibility accessors (debug hooks and tests) ---------------------
  get playerVehicle() { return this.player.vehicle; }
  get boost() { return this.humans[0].boost; }
  get power() { return this.player.power; }
  set power(v) { this.player.power = v; }
  get takedowns() { return this.humans.reduce((a, H) => a + H.takedowns, 0); }
  get shot() { return this.shots.find((s) => s.owner === this.player) || null; }

  setAssist(i, on) { if (this.humans[i]) this.humans[i].assistOn = on; }

  // camera shake for a player; on a phone it vibrates too
  shake(H, amount) {
    H.rig.addShake(amount);
    this.game.haptic(H, amount);
  }

  popup(title, sub = '', kind = '', H = this.humans[0]) { this.game.ui.popup(title, sub, kind, H ? H.index : 0); }
  popupAll(title, sub = '', kind = '') { for (const H of this.humans) this.popup(title, sub, kind, H); }

  humanProgress() {
    let sum = 0;
    for (const c of this.racers) sum += this.race.byId.get(c.id).progress;
    return sum / this.racers.length;
  }

  // the closest human-driven car to v (online: either player); H is set for a player on this device
  nearestHuman(v) {
    let best = null, bd = Infinity;
    for (const c of this.racers) {
      const hv = c.vehicle;
      const d = (hv.x - v.x) ** 2 + (hv.z - v.z) ** 2;
      if (d < bd) { bd = d; best = c; }
    }
    return { car: best, H: best ? best.human : null, d2: bd };
  }

  // slow motion (never online: it would slow the other player's race too)
  slowMo(t) { if (!this.online) this.slowmo = Math.max(this.slowmo, t); }

  // --- main update ----------------------------------------------------------------
  update(realDt) {
    const game = this.game;
    this.slowmo = Math.max(0, this.slowmo - realDt);
    const targetScale = this.slowmo > 0 ? 0.22 : 1;
    this.timeScale += (targetScale - this.timeScale) * Math.min(1, realDt * (this.slowmo > 0 ? 12 : 3));
    const dt = realDt * this.timeScale;
    this.time += dt;
    this.impactCooldown -= realDt;

    for (const H of this.humans) H.input = game.input.drive(H.index, this.split);
    if (this.online && game.state !== 'race') for (const H of this.humans) H.input = { steer: 0, throttle: 0, brake: 1, handbrake: false, boost: false, power: false };
    if (this.net && this.state === 'countdown') this.countdown = this.net.countdownLeft(); // GO at the same moment on both devices

    // countdown
    if (this.state === 'countdown') {
      this.countdown -= realDt;
      // the track's song starts with the countdown (online: once everyone has loaded) and drops at GO;
      // a moment in, as the very first frame can take long
      if (!this.songOn && this.countdown < 3.55) { this.songOn = true; game.audio.raceMusic(this.world.def.id, Math.max(0, this.countdown - 0.6)); }
      if (this.songOn && this.countdown > 0.6) game.audio.raceAim(this.countdown - 0.6);
      const n = Math.ceil(this.countdown - 0.6);
      if (n < this.lastCount && n >= 1) { this.lastCount = n; game.ui.countdown(String(n)); game.audio.blip(520, 0.12, 0.25); for (const H of this.humans) game.haptic(H, 0.12); }
      if (this.countdown <= 0.6 && this.lastCount > 0) {
        this.lastCount = 0;
        game.ui.countdown('GO!');
        game.audio.blip(1040, 0.35, 0.3);
        for (const H of this.humans) game.haptic(H, 0.45);
        this.state = 'racing';
        this.race.start(this.time);
        for (const H of this.humans) {
          if ((H.input.rev ?? H.input.throttle) > 0.5) { H.boost.add(15); this.popup('PERFECT START', '+BOOST', 'good', H); }
        }
      }
    }
    const racing = this.state === 'racing' || this.state === 'finished';

    // boost meters
    for (const H of this.humans) {
      const pv = H.car.vehicle;
      let drafting = false;
      if (racing && !pv.wrecked) drafting = this.inSlipstream(H.car);
      // riding in a jet's blast counts as drafting, with a shove and a bonus the first time
      if (this.blasts.length && racing && !pv.wrecked && this.inBlast(pv)) {
        drafting = true;
        const b = this.inBlast(pv), push = 5 * dt;
        pv.vx += b.dx * push; pv.vz += b.dz * push;
        if (!H.blastScored && this.state === 'racing') { H.blastScored = true; this.deed(H, 'blast'); this.scoreEvent(H, 'JET BLAST', H.boost.event(RULES.nearMissGain * 2)); }
        H.blastCool = 4;
      } else if (H.blastCool > 0 && (H.blastCool -= dt) <= 0) H.blastScored = false;
      H.drafting = drafting;
      const events = H.boost.update(dt, {
        drifting: racing && pv.drifting && pv.speed > 15,
        drafting,
        boostHeld: this.state === 'racing' && !H.finished && H.input.boost && !pv.wrecked,
      });
      for (const e of events) if (e.type === 'drift') { this.scoreEvent(H, 'DRIFT', e.gained); this.deed(H, 'drift', e.time); }
      if (H.boost.boosting && !H.wasBoosting) {
        const kick = pv.kickReady;
        game.audio.whoosh(true, kick ? 0.6 : 0.35);
        this.shake(H, kick ? 0.7 : 0.3);
      }
      H.wasBoosting = H.boost.boosting;
    }

    // controls
    if (this.trains.length) this.trainCaps();
    const hp = this.humanProgress();
    for (const c of this.cars) {
      const v = c.vehicle;
      if (c.remote) continue;
      if (!racing) {
        c.controls = { steer: 0, throttle: 0, brake: 1, handbrake: false, boost: false };
        continue;
      }
      const H = c.human;
      if (H && this.state === 'racing' && !H.finished && !this.autopilot) {
        // a mirrored race is drawn flipped, so steering is flipped to match what the player sees
        const inp = this.mirrored ? { ...H.input, steer: -H.input.steer } : H.input;
        const ctl = H.assistOn ? H.assist.apply(v, inp) : inp;
        c.controls = { ...ctl, boost: H.boost.boosting, draft: H.drafting };
        c.mul = 1;
        c.manual = true; // driven by a person (the helix lets them steer freely)
      } else {
        c.manual = false;
        if (!c.ai) c.ai = new AIDriver(v, this.track, { lane: v.lateral, skill: 0.8, aggression: 0, shortcuts: this.shortcuts ? this.shortcuts.list : [] });
        c.ai.hazards = this.obstacles;
        const me = this.race.byId.get(c.id);
        const target = H ? null : this.nearestHuman(v).car;
        const ctl = c.ai.think(dt, this.cars, target ? target.vehicle : null, H ? me.progress : hp, me.progress);
        c.mul = H ? (this.autopilotMul ?? 0.85) : c.ai.mul;
        if (racing && !v.wrecked) this.rivalPerks(c, ctl, dt);
        c.controls = ctl;
        if (ctl.needsReset && !v.wrecked) { v.placeOnTrack(this.track, v.s, 0, 10); v.ghost = 1.5; }
      }
    }

    if (racing) this.flames(dt);

    // physics substeps (cars are held on the grid during the countdown)
    if (this.net) this.net.beforePhysics(dt);
    const steps = racing ? Math.min(8, Math.max(1, Math.ceil(dt / SUB_DT))) : 0;
    const h = dt / steps;
    for (let k = 0; k < steps; k++) {
      for (const c of this.cars) {
        if (c.remote) { if (c.vehicle.wrecked) c.vehicle.updateWreck(h); continue; } // driven on the other device
        const v = c.vehicle, prevU = v.onSC ? v.scU : -1, prevSC = v.sc;
        if (v.ride) {
          const rail = v.ride.rail, out = railStep(v, c.controls, h, c.mul, !!c.manual, c.manual && c.human.assistOn ? 0.9 : RAIL.bankAssist);
          if (out === 'done') this.onRailDone(c, rail);
          if (v.railHit) this.onRailScrape(c, v.railHit);
          continue;
        }
        if (this.ice.length) v.surface = v.onSC ? 1 : gripAt(this.ice, this.track, v.s);
        if (this.zones.length) {
          const z = v.air || v.wrecked ? null : zoneAt(this.zones, this.track, v);
          v.zone = z; v.wade = z ? z.drag || 0 : 0;
          v.surface = z ? z.grip ?? 1 : this.ice.length ? v.surface : 1;
        }
        v.update(h, c.controls, c.mul);
        const hit = this.constrainCar(c, h);
        if (hit) this.onWallHit(c, hit);
        if (v.air && this.jumps.length) this.checkGap(c);
        if (this.trains.length && !v.wrecked && v.ghost <= 0) this.checkTrains(c);
        if (v.onSC && v.sc === prevSC && v.sc.fence && this.fences.hit(v.sc, prevU, v.scU, v)) this.onFence(c);
        if (this.rails.length && tryEnterRail(v, this.rails, this.track, this.tmpL || (this.tmpL = {}))) this.onRailEnter(c);
      }
      if (this.rails.length) railContacts(this.vehicles);
      this.collide();
    }
    for (const c of this.cars) if (c.vehicle.events && c.vehicle.events.length) this.onAirEvents(c);
    if (racing) this.setPieceSounds();
    if (this.obstacles.length && racing) this.hitObstacles(dt);
    this.fences.update(dt, this.cars);

    for (const c of this.cars) {
      if (!c.vehicle.wrecked || c.remote) continue;
      c.respawn -= dt;
      if (c.respawn <= 0) this.respawn(c);
    }

    if (racing) { this.updateRaceEvents(dt); this.updateFinalLap(dt); this.updateTrackChanges(); this.updateDeeds(dt); }
    if (racing) this.updatePickups(dt);
    this.pickVis.update(dt, this.time);
    this.updateFx(dt);
    if (this.banks.length) this.updateBanks(dt);
    this.syncModels();
    this.updatePresentation(realDt, dt);
    if (this.net) this.net.afterUpdate(realDt);
  }

  // --- the cars' abilities (abilities.js) -----------------------------------------------
  // is car c in somebody's slipstream? (never in that of a car whose boost flame shoves it out)
  inSlipstream(c) {
    const v = c.vehicle;
    for (const o of this.cars) {
      if (o === c || o.vehicle.wrecked || (o.vehicle.perk.wash && o.vehicle.boosting)) continue;
      const r = this.relative(v, o.vehicle);
      if (isDrafting({ fwd: r.fwd, lat: r.lat, speed: v.speed }, v.perk)) return true;
    }
    return false;
  }

  // what fills a player's meter faster fills a rival's too: the slipstream, and long bends for a car
  // that is paid for drifts (near misses: updateRaceEvents)
  rivalPerks(c, ctl, dt) {
    const v = c.vehicle, P = v.perk;
    let more = 0;
    if (P.draftGain > 1 && this.inSlipstream(c)) { ctl.draft = true; more += RULES.draftGain * P.draftGain; }
    if (P.driftGain > 1 && Math.abs(v.yawRate) > 0.45 && v.speed > 30) more += RULES.driftGain * P.driftGain;
    c.ai.boostFuel = Math.min(100, c.ai.boostFuel + more * dt);
  }

  // a boost flame that shoves whoever follows: back, and out to the side they are on. Online each
  // device moves its own cars, by the boosting it sees.
  flames(dt) {
    for (const f of this.cars) {
      const F = f.vehicle, P = F.perk;
      if (!P.wash || !F.boosting || F.wrecked || F.ride || F.air) continue;
      for (const c of this.cars) {
        const v = c.vehicle;
        if (c === f || c.remote || v.wrecked || v.ghost > 0 || v.ride || v.air || Math.abs(v.y - F.y) > 3) continue;
        const r = this.relative(F, v), k = flamePush(-r.fwd, r.lat, P);
        if (!k) continue;
        const fx = Math.sin(F.heading), fz = Math.cos(F.heading), back = P.wash * k * dt, side = P.washSide * k * dt * (r.lat < 0 ? -1 : 1);
        v.vx -= fx * back + fz * side; v.vz -= fz * back - fx * side;
        if (f.isPlayer && !c.isPlayer) { c.pushedAt = this.time; c.pushedBy = f; } // (into the wall: a takedown)
        const H = c.human;
        if (H && !(this.time < H.scorchedAt + 6)) { this.popup('SCORCHED', `by ${f.name}`, 'bad', H); this.shake(H, 0.4); }
        if (H) H.scorchedAt = this.time;
      }
    }
  }

  // --- shortcut ---------------------------------------------------------------------
  // Keeps a car on whichever road it is on. At the fork and the merge the barrier between the
  // roads is open, and a car crossing that edge switches roads. On the shortcut, v.s is mapped
  // back onto the main road (so race progress keeps working) and v.scU / v.scIdx hold the
  // position along the shortcut.
  constrainCar(c, dt) {
    const hit = constrainOnRoads(c.vehicle, this.track, this.shortcuts, dt, this.tmpP, this.tmpQ, this.jumps, this.banks);
    return hit || (this.rails.length ? this.railEnd(c.vehicle) : null);
  }

  // Under the end of a helix's roof the road ends in a solid wall (the car park's end): driving
  // back up the road the wrong way, you hit it instead of going through to the spiral's start.
  railEnd(v) {
    if (v.air || v.onSC || v.wrecked || v.ride) return null;
    for (const r of this.rails) {
      if (!r.release) continue;
      const back = this.track.deltaS(v.s, r.s1);
      if (back <= 0 || back > 5) continue;
      const p = this.track.pointAt(r.s1 + 0.05, v.lateral, this.tmpE || (this.tmpE = {}));
      v.x = p.x; v.z = p.z; v.s = this.track.wrapS(r.s1 + 0.05); v.idx = p.idx;
      const nx = p.tx, nz = p.tz, vn = -(v.vx * nx + v.vz * nz);
      if (vn <= 0) return null;
      const speed = Math.hypot(v.vx, v.vz), out = Math.max(vn * 1.3, vn + 1.5), fr = Math.min(0.45, vn * 0.022) / v.mass;
      v.vx = (v.vx + nx * out) * (1 - fr); v.vz = (v.vz + nz * out) * (1 - fr);
      v.yawRate *= 0.6; v.scraping = 1;
      return { vn, angle: (Math.asin(Math.min(1, vn / Math.max(speed, 1e-3))) * 180) / Math.PI, speed, nx, nz, x: p.x - nx, y: v.y + 0.5, z: p.z - nz };
    }
    return null;
  }

  // --- trains at level crossings (train.js) ----------------------------------------------
  // AI rivals ease off for a train that will be on the crossing when they get there
  trainCaps() {
    for (const e of this.trains) e.fc = e.train.crossing(e.tc, e.w, e.fc || {});
    for (const c of this.cars) {
      if (!c.ai) continue;
      const v = c.vehicle;
      let cap = null;
      for (const e of this.trains) {
        const d = this.track.deltaS(v.s, e.s);
        if (d < 0 || d > 280) continue;
        const eta = d / Math.max(v.speed, 5);
        if (!e.fc.now && !(eta > e.fc.tIn - 0.8 && eta < e.fc.tOut + 0.3)) continue;
        // get there just after it has gone (or stop short if it isn't going)
        const after = Number.isFinite(e.fc.tOut) ? d / (e.fc.tOut + 0.4) : Math.sqrt(2 * 22 * Math.max(0, d - e.w - 6));
        cap = Math.min(cap ?? Infinity, after);
      }
      c.ai.speedCap = cap;
    }
  }

  // run over by a train: a human is flattened; a rival shoved in front of it is a takedown
  checkTrains(c) {
    const v = c.vehicle;
    if (v.ride || v.air) return;
    for (const e of this.trains) {
      if (Math.abs(this.track.deltaS(v.s, e.s)) > 30 || !e.train.hits(v.x, v.z, 1.1, this.tmpT || (this.tmpT = {}))) continue;
      if (c.remote) return;
      const P = e.train.at(e.tc, {}), dx = P.dx * e.train.dir, dz = P.dz * e.train.dir;
      if (c.human) this.crashHuman(c.human, 'FLATTENED', dx, dz);
      else {
        const by = c.pushedBy && c.pushedBy.human && this.time - c.pushedAt < 2.5 ? c.pushedBy : null;
        if (by) this.takedown(c, dx, dz, 'TRAIN WRECK', false, by);
        else {
          c.crashS = v.s; v.crash(dx, dz, 1.6); c.respawn = 3;
          this.fx.explosion(v.x, v.y + 0.6, v.z, v.vx, v.vz, c.paint, v.y);
          if (this.audibility(v) > 0.05) this.game.audio.crash();
        }
      }
      return;
    }
  }

  // the set pieces' own sounds, for the players on this device: the wormhole roars round
  // them, the raised drawbridge groans as they come up to it, the ski jump's crowd roars as
  // they fly off it
  setPieceSounds() {
    const audio = this.game.audio, T = this.track;
    let roar = 0;
    for (const H of this.humans) {
      const v = H.car.vehicle, s = v.s, prev = H.soundS ?? s;
      H.soundS = s;
      if (v.wrecked || v.onSC) { H.wasAir = false; continue; }
      for (const w of this.wormholes) {
        const into = T.deltaS(w.a, s), len = T.deltaS(w.a, w.b);
        const k = into < -60 || into > len + 40 ? 0 : into < 0 ? 1 + into / 60 : into > len ? 1 - (into - len) / 40 : 1;
        roar = Math.max(roar, k * Math.min(1, 0.4 + v.speed / 80));
      }
      for (const j of this.drawbridges) {
        if (!j.on) continue;
        const mark = T.wrapS(j.sRamp - 70);
        if (T.deltaS(mark, prev) < 0 && T.deltaS(mark, s) >= 0 && T.deltaS(mark, s) < 20 && !(this.time < H.creakAt + 4)) { audio.creak(0.9); H.creakAt = this.time; }
      }
      if (v.air && !H.wasAir) {
        const j = jumpAt(this.jumps, s, 20);
        if (j && (j.spec.cheer || j.spec.sign === 'SKI JUMP') && !(this.time < H.cheerAt + 4)) { audio.cheer(0.9); H.cheerAt = this.time; }
      }
      H.wasAir = !!v.air;
    }
    audio.roar(roar);
  }

  // fell short of a jump: down into the gap, and back on the road past it
  checkGap(c) {
    const v = c.vehicle, j = jumpAt(this.jumps, v.s);
    if (!j || !j.inGap(v.s) || v.airY > this.track.y[v.idx] - 7) return;
    if (c.remote) return;
    if (c.human) this.crashHuman(c.human, 'WIPED OUT', -Math.sin(v.heading), -Math.cos(v.heading));
    else { v.crash(0, 0, 0.6); c.respawn = 2.6; this.fx.explosion(v.x, v.airY + 0.6, v.z, v.vx, v.vz, c.paint, v.airY); }
    c.crashS = this.track.wrapS(j.sLand + 12);
  }

  // boulders wreck a car that hits them fast (a slow one is stopped); snow drifts bog it down
  hitObstacles(dt) {
    for (const c of this.cars) {
      const v = c.vehicle;
      if (c.remote || v.wrecked || v.ride || v.onSC) continue;
      for (const h of this.obstacles) {
        if (!h.active) continue;
        const dx = v.x - h.x, dz = v.z - h.z, d = Math.hypot(dx, dz), reach = h.r + 1;
        if (d > reach || (v.air ? v.airY : v.y) > h.y + h.r * (h.kind === 'rock' ? 1.3 : 0.5)) continue;
        if (h.kind === 'snow') {
          const k = Math.max(0, 1 - dt * 2.4 * v.perk.rough);
          v.vx *= k; v.vz *= k;
          if (Math.random() < dt * 20) this.fx.tyreSmoke(v.x, v.y, v.z, v.vx, v.vz, 0.8);
          continue;
        }
        if (v.ghost > 0) continue; // just back on the road
        const sp = v.speed, nx = dx / (d || 1), nz = dz / (d || 1);
        if (sp > 16) {
          if (c.human) this.crashHuman(c.human, h.label || 'ROCKFALL', -nx, -nz);
          else { c.crashS = v.s; v.crash(-nx, -nz, 1); c.respawn = 2.8; this.fx.explosion(v.x, v.y + 0.6, v.z, v.vx, v.vz, c.paint, v.y); this.noteWreck(v); }
        } else {
          v.x = h.x + nx * reach; v.z = h.z + nz * reach;
          v.vx *= 0.4; v.vz *= 0.4;
        }
      }
    }
  }

  // a car wrecked at v.s: the map may answer (the avalanche comes down ...)
  noteWreck(v) { if (this.world.onWreck) this.world.onWreck(v.s); }

  // smashed through a fence into a hidden shortcut
  onFence(c) {
    const v = c.vehicle;
    v.vx *= 0.94; v.vz *= 0.94;
    this.fx.sparks(v.x + Math.sin(v.heading) * 2, v.y + 0.8, v.z + Math.cos(v.heading) * 2, v.vx, v.vz, 10, 0.6);
    const vol = c.human ? 1 : this.audibility(v);
    if (vol > 0.05) this.game.audio.impact(0.6 * vol);
    if (c.human) {
      this.deed(c.human, 'fence');
      this.shake(c.human, 0.5);
      this.popup('SMASHED THROUGH', 'SECRET SHORTCUT', 'good', c.human);
    }
  }

  // ramps: airtime fills the boost meter; a spin or barrel roll pays extra
  onAirEvents(c) {
    const H = c.human, v = c.vehicle;
    for (const e of v.events) {
      if (e.type !== 'land') continue;
      if (e.impact > 6) { this.fx.tyreSmoke(v.x, v.y, v.z, v.vx, v.vz, 1.2); if (H) this.shake(H, Math.min(0.6, e.impact / 25)); }
      if (!H || e.airTime < 0.35) continue;
      if (e.airTime > 1) this.game.haptic(H, Math.min(1.5, e.airTime * 0.6), true);
      const air = Math.round(e.airTime * 10) / 10;
      this.deed(H, 'air', e.airTime);
      if (e.trick && e.clean) this.deed(H, e.trick);
      if (this.jumps.some((j) => j.on && j.near(v.s, 60))) this.deed(H, 'jump');
      if (e.trick && e.clean) {
        const name = { roll: 'BARREL ROLL', spin: 'FLAT SPIN', donut: 'AERIAL DONUT' }[e.trick];
        const bonus = e.trick === 'donut' ? 1.3 : 0.8;
        this.scoreEvent(H, name, H.boost.event(RULES.takedownGain * bonus + e.airTime * 10));
      } else {
        this.scoreEvent(H, `AIR TIME ${air.toFixed(1)}s`, H.boost.event(8 + e.airTime * 14));
      }
    }
    v.events.length = 0;
  }

  // --- set pieces: rails (rail.js), wall-rides (features.js) ----------------------------
  // is main-road position s on (or within `margin` of) a rail?
  nearRail(s, margin = 0) {
    return this.rails.some((r) => { const d = this.track.deltaS(r.sA - margin, s); return d >= 0 && d <= this.track.deltaS(r.sA, r.sB) + 2 * margin; });
  }

  // in a set piece proper (not its flat lead-in or lead-out)
  inRail(s) { return this.rails.some((r) => r.inSpan(s)); }

  onRailEnter(c) {
    const H = c.human;
    if (!H) return;
    this.shake(H, 0.25);
    this.game.audio.whoosh(true, 0.3);
  }

  // scraping a helix's wall: sparks and a knock, never a crash
  onRailScrape(c, hit) {
    const v = c.vehicle, H = c.human;
    if (hit.vn > 3) this.fx.sparks(hit.x, hit.y, hit.z, v.vx, v.vz, Math.min(24, hit.vn * 2), Math.min(1.6, hit.vn / 12));
    if (H && hit.vn > 4 && this.impactCooldown <= 0) {
      this.game.audio.impact(Math.min(0.8, hit.vn / 20));
      this.shake(H, Math.min(0.4, hit.vn / 30));
      this.impactCooldown = 0.15;
    }
  }

  // made it through: boost for a human, and a chime (off a helix it's the landing that pays)
  onRailDone(c, rail) {
    const H = c.human, name = { loop: 'LOOP THE LOOP', corkscrew: 'CORKSCREW' }[rail.kind];
    if (!H || !name || this.state !== 'racing') return;
    this.deed(H, rail.kind);
    this.scoreEvent(H, name, H.boost.event(RULES.nearMissGain * 1.6));
    this.game.audio.whoosh(false, 0.35);
  }

  // the jet blast (if any) the car is in: behind a jet on its take-off run, the cone of hot air
  // spreading as it goes
  inBlast(v) {
    for (const b of this.blasts) {
      if (!b.active) continue;
      const rx = v.x - b.x, rz = v.z - b.z;
      const along = -(rx * b.dx + rz * b.dz), lat = Math.abs(rx * b.dz - rz * b.dx);
      if (along > 20 && along < 190 && lat < 16 + along * 0.4 && v.y < b.y + 22) return b;
    }
    return null;
  }

  // Drawn poses on the wall-rides: a car on a curl leans with it (v.pose, like on a rail).
  // Humans riding high on the wall for a while get boost when they come down.
  updateBanks(dt) {
    for (const c of this.cars) {
      const v = c.vehicle;
      if (v.ride) continue;
      const b = !v.wrecked && !v.air && !v.onSC ? bankAt(this.banks, v.s) : null;
      v.pose = b ? b.pose(v.s, v.lateral, v.heading, v.bankPose || (v.bankPose = {})) : null;
      const H = c.human;
      if (!H) continue;
      const high = v.pose && v.pose.roll > 0.8;
      if (high) H.wallTime = (H.wallTime || 0) + dt;
      else if (H.wallTime) {
        if (H.wallTime > 0.6 && this.state === 'racing') this.deed(H, 'wallride', H.wallTime);
        if (H.wallTime > 0.6 && this.state === 'racing') this.scoreEvent(H, `WALL RIDE ${H.wallTime.toFixed(1)}s`, H.boost.event(6 + H.wallTime * 9));
        H.wallTime = 0;
      }
    }
  }

  // where a car is drawn (on a rail or a curl: its 3D pose, not its track-space spot)
  viewFocus(v) { return v.pose && !v.wrecked ? v.pose : v; }

  // road direction under a car (the shortcut's when it is on it)
  roadHeading(v) {
    return v.onSC && v.sc ? v.sc.path.headingAt(v.scIdx) : this.track.headingAt(v.idx);
  }

  // per-human race summary for stars and progress
  humanStats() {
    return this.humans.map((H) => ({ index: H.index, pos: this.race.position(H.car.id), takedowns: H.takedowns, crashes: H.crashes, finished: H.finished }));
  }

  // --- road pickups and power-ups -------------------------------------------------
  updatePickups(dt) {
    const game = this.game;
    // online the host runs the pickups: blocks come back (with their new power) when it says so
    if (this.role !== 'guest') {
      for (const it of this.pickState.update(dt)) { this.pickVis.setActive(it, true); if (this.net) this.net.pickupBack(it); }
    }
    for (const c of this.cars) {
      const v = c.vehicle;
      if (v.wrecked || c.remote) continue;
      const it = this.pickState.near(v.x, v.z);
      if (!it) continue;
      const H = c.human;
      if (it.kind === 'boost') {
        this.takePickup(it);
        if (H) {
          this.deed(H, 'boost');
          const gained = H.boost.add(PICKUP_RULES.boostAmount);
          this.popup('BOOST PICKUP', `+${Math.round(gained)} BOOST`, 'good', H);
          game.audio.pickup(false);
        } else if (c.ai) c.ai.boostFuel = Math.min(100, c.ai.boostFuel + PICKUP_RULES.aiBoostFuel);
      } else if (H) {
        // a new block always replaces the power-up you hold
        this.takePickup(it);
        const old = c.power;
        c.power = it.power;
        this.popup(POWERS[c.power].name, old && old !== c.power ? `REPLACED ${POWERS[old].name}` : this.powerKey(H) === 'TAP' ? 'TAP POWER TO UNLEASH' : `PRESS ${this.powerKey(H)} TO UNLEASH`, 'power', H);
        game.audio.pickup(true);
        game.haptic(H, 0.2);
      } else if (!c.power) {
        // an AI grabs a block only some of the time (one roll per block it drives through)
        if (!c.blockRoll || c.blockRoll.id !== it.id || this.time - c.blockRoll.t > 3) c.blockRoll = { id: it.id, t: this.time, take: Math.random() < AI_POWER.pickChance };
        if (!c.blockRoll.take) continue;
        this.takePickup(it);
        c.power = it.power;
        c.powerTime = 0;
      }
    }

    this.updateShots(dt);
    this.updateSlicks(dt);
    for (let i = this.pendingStrikes.length - 1; i >= 0; i--) {
      const ps = this.pendingStrikes[i];
      ps.t -= dt;
      if (ps.t > 0) continue;
      this.pendingStrikes.splice(i, 1);
      const v = ps.car.vehicle;
      if (!v.wrecked) this.takedown(ps.car, Math.sin(v.heading), Math.cos(v.heading), 'STRUCK DOWN', false, ps.owner);
    }

    // fire on key press (edge)
    // (online: shots and slicks from either device fly on both; each checks only its own cars)
    for (const H of this.humans) {
      const pressed = H.input.power && !H.powerHeld;
      H.powerHeld = !!H.input.power;
      if (pressed && H.car.power && this.state === 'racing' && !H.finished && !H.car.vehicle.wrecked && !H.car.vehicle.ride) { this.deed(H, 'power'); this.deed(H, `power:${H.car.power}`); this.usePower(H.car); }
    }
    if (this.state === 'racing') this.updateAIPowers(dt);

    // warn humans about a ricochet coming up behind them
    for (const H of this.humans) {
      const hv = H.car.vehicle;
      const me = this.roadPos(H.car);
      H.incoming = !hv.wrecked && this.shots.some((sh) => {
        if (sh.owner === H.car || sh.sc !== me.sc) return false;
        const d = this.roadOf(sh.sc).deltaS(sh.s, me.s);
        return d > 0 && d < 90;
      });
    }
  }

  takePickup(it) {
    this.pickState.take(it);
    this.pickVis.setActive(it, false);
    if (this.net) this.net.pickupTaken(it);
  }

  // AI rivals fire the power-ups they picked up, now and then (see AI_POWER)
  updateAIPowers(dt) {
    const R = AI_POWER;
    this.aiPowerCooldown -= dt;
    for (const c of this.cars) {
      if (c.human || !c.power || c.remote || c.isPlayer) continue;
      c.powerTime += dt;
      const v = c.vehicle;
      if (this.aiPowerCooldown > 0 || c.powerTime < R.minHold || v.wrecked || v.ghost > 0 || v.ride) continue;
      if (Math.random() > dt * R.useRate) continue;
      if (!aiWantsPower(c.power, this.aiPowerContext(c))) continue;
      this.usePower(c);
      this.aiPowerCooldown = R.cooldown * (0.8 + Math.random() * 0.5);
    }
  }

  aiPowerContext(me) {
    const v = me.vehicle, track = this.track;
    const myProg = this.race.byId.get(me.id).progress;
    const ctx = { held: me.powerTime, near: [], ahead: [], behind: [], myLat: v.lateral, strike: null };
    const rivals = [];
    for (const c of this.cars) {
      if (c === me || c.vehicle.wrecked || c.vehicle.ghost > 0) continue;
      const o = c.vehicle;
      const shielded = !!c.human && this.time < c.human.shieldUntil;
      const d = track.deltaS(v.s, o.s); // + = ahead on the road
      const info = { gap: Math.abs(d), lat: o.lateral, shielded, dist: Math.hypot(o.x - v.x, o.z - v.z) };
      ctx.near.push(info);
      (d > 0 ? ctx.ahead : ctx.behind).push(info);
      rivals.push({ car: c, shielded, wrecked: false, progress: this.race.byId.get(c.id).progress });
    }
    ctx.ahead.sort((a, b) => a.gap - b.gap);
    ctx.strike = strikeTarget(myProg, rivals);
    return ctx;
  }

  // how loud an event at position p is for the humans (1 close by, 0 far away)
  audibility(p) {
    return Math.max(0, Math.min(1, 1.15 - Math.sqrt(this.nearestHuman(p).d2) / 220));
  }

  powerKey(H) {
    if (this.game.input.lastDevice === 'pad') return 'LB';
    if (this.game.input.lastDevice === 'touch' && !this.split) return 'TAP';
    return this.split && H.index === 1 ? 'ENTER' : 'E';
  }

  // Fire car `me`'s power-up (human or AI).
  usePower(me = this.player) {
    const game = this.game;
    const H = me.human;
    const pv = me.vehicle;
    const kind = me.power;
    const vol = H ? 1 : this.audibility(pv);
    const others = this.cars.filter((c) => c !== me);
    if (kind === 'shockwave') {
      me.power = null;
      this.pickVis.shockwave(pv.x, pv.y, pv.z);
      this.fx.sparks(pv.x, pv.y + 0.6, pv.z, pv.vx, pv.vz, 50, 2);
      if (this.net) this.net.powerFx({ kind: 'shockwave', x: pv.x, y: pv.y, z: pv.z });
      if (vol > 0.02) game.audio.shockwave(vol);
      if (H) { this.shake(H, 0.9); H.flash = Math.max(H.flash, 0.3); }
      let hits = 0;
      for (const c of others) {
        if (c.vehicle.wrecked || c.vehicle.ghost > 0) continue;
        const dx = c.vehicle.x - pv.x, dz = c.vehicle.z - pv.z;
        const d = Math.hypot(dx, dz);
        if (d < PICKUP_RULES.shockRadius) { this.takedown(c, dx / (d || 1), dz / (d || 1), 'SHOCKWAVE', true, me); hits++; }
      }
      if (!H) return;
      if (!hits) this.popup('SHOCKWAVE', 'NO ONE IN RANGE', '', H);
      else {
        this.popup(hits > 1 ? `SHOCKWAVE ×${hits}` : 'SHOCKWAVE', `${hits} TAKEDOWN${hits > 1 ? 'S' : ''}`, 'takedown', H);
        this.slowMo(this.split ? 0.8 : 1.4);
        H.flash = 0.5;
        this.shake(H, 1);
      }
    } else if (kind === 'ricochet') {
      me.power = null;
      const R = PICKUP_RULES;
      const at = this.roadPos(me);
      const shot = this.addShot({
        owner: me, sc: at.sc, s: at.s + 4, lat: at.lat,
        vs: Math.max(R.shotMinSpeed, pv.speed + R.shotSpeed),
        vl: (Math.random() < 0.5 ? -1 : 1) * (12 + Math.random() * 4),
        t: 0,
      });
      if (this.net) this.net.shotFired(shot);
      if (vol > 0.02) game.audio.fire(vol);
      if (H) { this.popup('RICOCHET', 'FIRED!', 'power', H); this.shake(H, 0.25); }
    } else if (kind === 'oil') {
      me.power = null;
      const R = PICKUP_RULES;
      const at = this.roadPos(me), road = this.roadOf(at.sc);
      const s = at.sc ? Math.max(0, at.s - R.slickBehind) : this.track.wrapS(at.s - R.slickBehind);
      const edge = Math.max(0, road.halfWidth - R.slickHalfLat * 0.75); // keep the spill on the road
      const lat = Math.max(-edge, Math.min(edge, at.lat));
      const p = road.pointAt(s, lat);
      const sl = this.addSlick({ owner: me, sc: at.sc, s, lat, t: R.slickLife });
      if (this.net) this.net.slickDropped(sl);
      for (let k = 0; k < 14; k++) {
        const a = Math.random() * Math.PI * 2, r = 1.5 + Math.random() * 3;
        this.fx.smoke.spawn(p.x + Math.cos(a) * 0.6, p.y + 0.3, p.z + Math.sin(a) * 0.6, Math.cos(a) * r, 2.5 + Math.random() * 2.5, Math.sin(a) * r,
          0.45 + Math.random() * 0.2, 0.22 + Math.random() * 0.15, 0.04, 0.04, 0.05, { drag: 0.2, grav: 14, alpha: 0.9 });
      }
      if (vol > 0.02) game.audio.splat(vol);
      if (H) this.popup('OIL SLICK', 'DROPPED BEHIND YOU', 'power', H);
    } else if (kind === 'strike') {
      const pe = this.race.byId.get(me.id);
      const rivals = others.filter((c) => c.vehicle.ghost <= 0 && !c.vehicle.ride).map((c) => ({ car: c, wrecked: c.vehicle.wrecked, progress: this.race.byId.get(c.id).progress }));
      const t = strikeTarget(pe.progress, rivals);
      if (!t) { if (H) this.popup('LIGHTNING STRIKE', 'NO TARGET AHEAD', '', H); return; }
      me.power = null;
      const v = t.car.vehicle;
      this.pickVis.lightning(new THREE.Vector3(v.x + 6, v.y + 70, v.z - 4), new THREE.Vector3(v.x, v.y + 0.8, v.z));
      if (this.net) this.net.powerFx({ kind: 'strike', target: t.car.index });
      game.audio.thunder(t.car.human ? 1 : Math.max(vol, this.audibility(v)));
      if (H) H.flash = Math.max(H.flash, 0.45);
      this.pendingStrikes.push({ car: t.car, owner: me, t: 0.12 });
    }
  }

  // shots and slicks (also spawned by the other device online: net/online.js)
  addShot(sh) {
    sh.id = sh.id ?? `${this.me || 'l'}-${++this.slickId}`;
    sh.vis = this.pickVis.addShot();
    this.shots.push(sh);
    return sh;
  }

  addSlick(sl) {
    const R = PICKUP_RULES;
    sl.id = sl.id ?? `${this.me || 'l'}-${++this.slickId}`;
    const p = this.roadOf(sl.sc).pointAt(sl.s, sl.lat);
    this.slicks.push(sl);
    this.pickVis.addSlick(sl.id, p.x, p.y, p.z, p.heading, R.slickHalfS, R.slickHalfLat);
    return sl;
  }

  removeShot(id, hit) {
    const i = this.shots.findIndex((s) => s.id === id);
    if (i < 0) return;
    const sh = this.shots[i];
    this.pickVis.removeShot(sh.vis);
    this.shots.splice(i, 1);
    const p = this.roadOf(sh.sc).pointAt(sh.s, hit ? 0 : sh.lat);
    this.fx.sparks(p.x, p.y + 0.7, p.z, 0, 0, 30, 1.5);
  }

  // ricochet shots: fly ahead, bounce off the barriers, wreck the first rival they touch
  // where a car is in the coordinates of the road it is on: { sc (null = main road), s, lat }
  roadPos(c) {
    const v = c.vehicle;
    return v.onSC && v.sc ? { sc: v.sc, s: v.scU, lat: v.scLat ?? 0 } : { sc: null, s: v.s, lat: v.lateral };
  }

  roadOf(sc) { return sc ? sc.path : this.track; }

  // ricochet shots follow whichever road they were fired on (a shortcut, then the main road
  // after it merges back); they only hit cars on that same road
  updateShots(dt) {
    const R = PICKUP_RULES;
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const sh = this.shots[i];
      const valid = (c) => c !== sh.owner && !c.vehicle.wrecked && c.vehicle.ghost <= 0 && !c.vehicle.air && !c.vehicle.ride;
      // along-road gap from the shot to car c, or null when c is on another road
      const gap = (c) => { const at = this.roadPos(c); return at.sc !== sh.sc ? null : { ds: this.roadOf(sh.sc).deltaS(sh.s, at.s), lat: at.lat }; };
      let target = null, best = 90;
      for (const c of this.cars) {
        if (!valid(c)) continue;
        const g = gap(c);
        if (g && g.ds > -1 && g.ds < best) { best = g.ds; target = { lat: g.lat }; }
      }
      const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
      let hitCar = null;
      for (let k = 0; k < steps && !hitCar; k++) {
        const road = this.roadOf(sh.sc);
        if (stepShot(sh, dt / steps, road.halfWidth, target)) {
          const p = road.pointAt(sh.s, sh.lat);
          this.fx.sparks(p.x + p.rx * Math.sign(sh.lat) * 0.6, p.y + 0.7, p.z + p.rz * Math.sign(sh.lat) * 0.6, 0, 0, 14, 1);
          const vol = this.audibility(p);
          if (vol > 0.05) this.game.audio.ping(vol);
        }
        // off the end of a shortcut: carry on down the main road
        if (sh.sc && sh.s >= sh.sc.path.length - 1) {
          const p = sh.sc.path.pointAt(sh.s, sh.lat);
          const q = this.track.project(p.x, p.z);
          sh.sc = null; sh.s = q.s; sh.lat = Math.max(-this.track.halfWidth + 1, Math.min(this.track.halfWidth - 1, q.lateral));
        }
        if (!sh.sc && this.inRail(sh.s)) { sh.t = Infinity; break; } // shots don't go round a loop

        for (const c of this.cars) {
          const g = valid(c) && !c.remote && gap(c);
          if (g && inBox(g.ds, g.lat, sh.lat, R.shotHitS, R.shotHitLat)) { hitCar = c; break; }
        }
      }
      const road = this.roadOf(sh.sc);
      if (hitCar || sh.t > R.shotLife) {
        this.pickVis.removeShot(sh.vis);
        this.shots.splice(i, 1);
        const p = road.pointAt(sh.s, hitCar ? 0 : sh.lat);
        if (hitCar) { this.takedown(hitCar, p.tx, p.tz, 'RICOCHET TAKEDOWN', false, sh.owner); if (this.net) this.net.shotEnded(sh.id); }
        else this.fx.sparks(p.x, p.y + 0.7, p.z, 0, 0, 30, 1.5);
        continue;
      }
      const p = road.pointAt(sh.s, sh.lat);
      this.pickVis.showShot(sh.vis, p.x, p.y + 0.75, p.z, this.time);
      if (Math.random() < 0.9) this.fx.glow.spawn(p.x, p.y + 0.75, p.z, (Math.random() - 0.5) * 2, Math.random(), (Math.random() - 0.5) * 2, 0.35, 0.7, 6, 2.6, 0.4, { drag: 0.1 });
    }
  }

  // oil slicks: anyone except the owner driving through spins out and crashes; they evaporate fast
  updateSlicks(dt) {
    const R = PICKUP_RULES;
    for (let i = this.slicks.length - 1; i >= 0; i--) {
      const sl = this.slicks[i];
      sl.t -= dt;
      if (sl.t <= 0) { this.pickVis.removeSlick(sl.id); this.slicks.splice(i, 1); continue; }
      for (const c of this.cars) {
        if (c === sl.owner || c.remote || c.vehicle.wrecked || c.vehicle.ghost > 0 || c.vehicle.speed < 8 || c.vehicle.air) continue;
        const at = this.roadPos(c);
        if (at.sc !== sl.sc) continue; // on the other road
        if (inBox(this.roadOf(sl.sc).deltaS(sl.s, at.s), at.lat, sl.lat, R.slickHalfS, R.slickHalfLat)) {
          const v = c.vehicle;
          v.yawRate += (Math.random() < 0.5 ? -1 : 1) * 6;
          this.takedown(c, -Math.cos(v.heading), Math.sin(v.heading), 'SLICKED', false, sl.owner);
        }
      }
    }
  }

  relative(from, to) {
    const fx = Math.sin(from.heading), fz = Math.cos(from.heading);
    const dx = to.x - from.x, dz = to.z - from.z;
    return { fwd: dx * fx + dz * fz, lat: dx * -fz + dz * fx };
  }

  scoreEvent(H, label, gained) {
    const m = H.boost.multiplier;
    this.popup(label, `+${Math.round(gained)} BOOST${m > 1 ? `  ×${m}` : ''}`, 'good', H);
    this.game.audio.chime(m);
  }

  updateRaceEvents(dt) {
    for (const c of this.cars) {
      // a wreck tumbling down the road doesn't gain places (or cross the line)
      if (c.vehicle.wrecked) continue;
      const r = this.race.update(c.id, c.vehicle.s, this.time);
      if (r === 'finish' && this.firstFinishAt === null && c.isPlayer) this.firstFinishAt = this.time;
      const H = c.human;
      if (!H || !r) continue;
      const e = this.race.byId.get(c.id);
      if (r === 'lap') {
        const lt = e.lapTimes[e.lapTimes.length - 1];
        const lap = e.maxLap + 1;
        this.deed(H, 'lap', lt);
        if (lap === this.laps) H.wasLast = this.race.position(c.id) === this.cars.length;
        this.popup(lap === this.laps ? 'FINAL LAP' : `LAP ${lap}`, `${e.bestLap === lt && e.lapTimes.length > 1 ? 'BEST ' : ''}${this.game.fmt(lt)}`, lap === this.laps ? 'hot' : '', H);
      } else if (r === 'finish') {
        H.finished = true;
        if (this.net) this.net.finished(e.finishTime);
        if (this.firstFinishAt === null) this.firstFinishAt = this.time;
        const pos = this.race.position(c.id);
        this.deed(H, 'lap', e.lapTimes[e.lapTimes.length - 1]);
        for (const [id, on] of [['finish', true], ['win', pos === 1], ['podium', pos <= 3], ['clean', !H.crashes], ['last-win', pos === 1 && H.wasLast]]) if (on) this.deed(H, id);
        this.popup(pos === 1 ? 'VICTORY' : `FINISHED P${pos}`, this.game.fmt(e.finishTime), pos === 1 ? 'hot' : '', H);
        this.game.audio.whoosh(false, 0.3);
      }
    }
    // the race ends when every human has finished (or 40 s after the first one did)
    const allIn = this.racers.every((c) => (c.human ? c.human.finished : this.race.byId.get(c.id).finished));
    if (this.state === 'racing' && this.firstFinishAt !== null && (allIn || this.time - this.firstFinishAt > 40)) {
      this.state = 'finished';
      this.finishTimer = 0;
    }
    if (this.state === 'finished') {
      this.finishTimer += dt;
      if (this.finishTimer > 4 && !this.resultsShown) {
        this.resultsShown = true;
        this.game.showResults(this.results());
      }
    }

    for (const H of this.humans) {
      const pv = H.car.vehicle;
      if (!pv.wrecked) {
        for (const c of this.cars) {
          if (c === H.car) continue;
          const ov = c.vehicle;
          const r = this.relative(pv, ov);
          const rel = this.relative(ov, pv);
          const now = -rel.fwd, was = c.prevFwd[H.index];
          // a daredevil rival squeezing past is paid for it too
          if (c.ai && ov.perk.nearMiss > 1 && isNearMiss({ prevFwd: -was, fwd: -now, lat: r.lat, relSpeed: ov.speed - pv.speed, sinceContact: this.time - c.lastContact })) c.ai.boostFuel = Math.min(100, c.ai.boostFuel + RULES.nearMissGain * ov.perk.nearMiss);
          if (!ov.wrecked && Math.abs(r.lat) < 6 && isNearMiss({ prevFwd: c.prevFwd[H.index], fwd: -rel.fwd, lat: r.lat, relSpeed: pv.speed - ov.speed, sinceContact: this.time - c.lastContact })) {
            this.deed(H, 'nearmiss');
            this.scoreEvent(H, pv.perk.nearMiss > 1 ? 'DAREDEVIL' : 'NEAR MISS', H.boost.event(RULES.nearMissGain * pv.perk.nearMiss));
            this.game.audio.whoosh(false, 0.25);
          }
          c.prevFwd[H.index] = -rel.fwd; // + while the other car is ahead of this human
        }
      }
      const off = Math.abs(wrapAngle(pv.heading - this.roadHeading(pv)));
      if (off > 1.9 && pv.speed > 4 && !pv.wrecked) H.wrongWayTime += dt; else H.wrongWayTime = 0;
    }
  }

  // final lap: the music lifts, and a player right behind the leader gets pulled along
  updateFinalLap(dt) {
    let finalLap = false;
    const st = this.race.standings();
    for (const H of this.humans) {
      H.drama = '';
      const e = this.race.byId.get(H.car.id);
      if (H.finished || this.state !== 'racing' || this.race.displayLap(H.car.id) < this.laps || H.car.vehicle.wrecked) continue;
      finalLap = true;
      const pos = st.indexOf(e) + 1;
      if (pos > 1) {
        const ahead = st[pos - 2];
        const gap = ahead.progress - e.progress;
        if (!ahead.finished && gap > 0 && gap < 35) { H.drama = 'CATCH THEM!'; H.boost.add(8 * dt); }
      } else if (st[1] && !st[1].finished && e.progress - st[1].progress < 30) H.drama = 'HOLD THEM OFF!';
    }
    if (finalLap !== this.finalLap) { this.finalLap = finalLap; this.game.audio.setIntensity(finalLap ? 1 : 0); }
  }

  // --- collisions ---------------------------------------------------------------
  collide() {
    const cars = this.cars;
    for (let i = 0; i < cars.length; i++) {
      for (let j = i + 1; j < cars.length; j++) {
        const A = cars[i].vehicle, B = cars[j].vehicle;
        const moveA = !cars[i].remote, moveB = !cars[j].remote; // online: the other device moves its own cars
        if (!moveA && !moveB) continue;
        if (A.ghost > 0 || B.ghost > 0) continue;
        if (A.ride || B.ride) continue; // on a loop: railContacts handles it
        if (A.wrecked && B.wrecked) continue;
        // heights: a car in the air off a ramp can clear one below it, or land on it
        const yA = A.air ? A.airY : A.y, yB = B.air ? B.airY : B.y, dy = yA - yB;
        if (Math.abs(dy) > (A.air || B.air ? CAR_HIGH + 0.4 : 1.6)) continue;
        const dx0 = B.x - A.x, dz0 = B.z - A.z;
        if (dx0 * dx0 + dz0 * dz0 > 36) continue;
        let best = null;
        for (const sa of [-1, 1]) {
          const ax = A.x + Math.sin(A.heading) * CIRCLE_OFF * sa, az = A.z + Math.cos(A.heading) * CIRCLE_OFF * sa;
          for (const sb of [-1, 1]) {
            const bx = B.x + Math.sin(B.heading) * CIRCLE_OFF * sb, bz = B.z + Math.cos(B.heading) * CIRCLE_OFF * sb;
            const dx = bx - ax, dz = bz - az;
            const d = Math.hypot(dx, dz);
            const pen = CIRCLE_R * 2 - d;
            if (pen > 0 && (!best || pen > best.pen)) best = { pen, nx: dx / (d || 1), nz: dz / (d || 1), cx: (ax + bx) / 2, cz: (az + bz) / 2 };
          }
        }
        if (!best) continue;
        // one coming down out of the air onto the other: the one underneath is flattened
        const topA = A.air && !B.air && dy > 0.5, topB = B.air && !A.air && dy < -0.5;
        if ((topA || topB) && !(topA ? A : B).wrecked) {
          if ((topA ? A : B).vy < 2) this.landOn(topA ? cars[i] : cars[j], topA ? cars[j] : cars[i], best);
          continue;
        }
        const { pen, nx, nz } = best;
        const mA = A.wrecked ? 3 : A.mass, mB = B.wrecked ? 3 : B.mass;
        const tot = mA + mB;
        // a car owned elsewhere acts as a solid body this one bounces off
        const fA = moveB ? mB / tot : 1, fB = moveA ? mA / tot : 1;
        if (moveA) { A.x -= nx * pen * fA; A.z -= nz * pen * fA; }
        if (moveB) { B.x += nx * pen * fB; B.z += nz * pen * fB; }
        const pA = A.vx * nx + A.vz * nz; // A moving toward B
        const pB = -(B.vx * nx + B.vz * nz); // B moving toward A
        const closing = pA + pB;
        if (closing <= 0) continue;
        const jImp = (1.3 * closing) / (1 / mA + 1 / mB);
        if (moveA) { A.vx -= (nx * jImp) / mA; A.vz -= (nz * jImp) / mA; }
        if (moveB) { B.vx += (nx * jImp) / mB; B.vz += (nz * jImp) / mB; }
        const spin = Math.min(1.5, closing * 0.05);
        if (moveA) A.yawRate += (Math.random() - 0.5) * spin;
        if (moveB) B.yawRate += (Math.random() - 0.5) * spin;
        this.onCarHit(cars[i], cars[j], closing, nx, nz, best.cx, best.cz, pA, pB);
      }
    }
  }

  // car `top` came down on `low` from a jump: `low` is crushed (a takedown for `top`) and
  // `top` bounces off it and flies on
  landOn(top, low, at) {
    const T = top.vehicle, L = low.vehicle;
    const moveT = !top.remote;
    if (moveT) {
      T.airY = Math.max(T.airY, L.y + CAR_HIGH);
      T.vy = Math.max(T.vy, 4);
      T.vx *= 0.96; T.vz *= 0.96;
    }
    const y = L.y + 1.2;
    this.fx.sparks(at.cx, y, at.cz, T.vx, T.vz, 30, 1.6);
    if (L.wrecked || this.state !== 'racing') return;
    if (top.remote && top.isPlayer) return; // their device decides
    const dirX = Math.sin(T.heading), dirZ = Math.cos(T.heading);
    if (this.net && top.isPlayer && low.isPlayer) { this.net.claimHit(top, low, 'takedown', dirX, dirZ, Math.abs(T.vy) + 10); return; }
    this.takedown(low, dirX, dirZ, 'LANDED ON', !top.human && !low.human, top);
  }

  onCarHit(ca, cb, closing, nx, nz, cx, cz, pA, pB) {
    const y = (ca.vehicle.y + cb.vehicle.y) / 2 + 0.6;
    if (closing > 2) this.fx.sparks(cx, y, cz, (ca.vehicle.vx + cb.vehicle.vx) / 2, (ca.vehicle.vz + cb.vehicle.vz) / 2, Math.min(40, 6 + closing * 2), Math.min(2, closing / 10));
    if (!ca.human && !cb.human) return;
    if (this.state !== 'racing') return;
    if (closing > 3 && this.impactCooldown <= 0) {
      this.game.audio.impact(Math.min(1.2, closing / 15));
      for (const c of [ca, cb]) if (c.human) this.shake(c.human, Math.min(0.8, closing / 20));
      this.impactCooldown = 0.15;
    }
    ca.lastContact = cb.lastContact = this.time;
    if (ca.vehicle.wrecked || cb.vehicle.wrecked) return;
    // who is the aggressor? the car contributing most of the closing speed
    const shareA = Math.max(0, pA) / (Math.max(0, pA) + Math.max(0, pB) + 1e-3);
    const aAttacks = shareA >= 0.5;
    const attacker = aAttacks ? ca : cb, victim = aAttacks ? cb : ca;
    const share = aAttacks ? shareA : 1 - shareA;
    const dir = aAttacks ? 1 : -1; // normal points from ca to cb
    const av = attacker.vehicle, side = Math.abs(nx * Math.sin(av.heading) + nz * Math.cos(av.heading)) < 0.7; // hit with its flank
    // online, the two players: both devices claim the hit, the earliest claim wins (net/hits.js)
    if (this.net && ca.isPlayer && cb.isPlayer) {
      const kind = classifyImpact({ closing, playerShare: share, side }, RULES, av.perk);
      if (kind === 'takedown' || kind === 'push') this.net.claimHit(attacker, victim, kind, nx * dir, nz * dir, closing);
      return;
    }
    if (attacker.remote && attacker.isPlayer) return; // the other player rammed an AI: their device decides
    if (attacker.human) {
      const kind = classifyImpact({ closing, playerShare: share, side }, RULES, av.perk);
      if (kind === 'takedown') {
        const name = this.takedownName(attacker, victim, nx * dir, nz * dir);
        this.takedown(victim, nx * dir, nz * dir, name === 'TAKEDOWN!' && side && closing < RULES.takedownImpact ? 'BATTERED' : name, false, attacker);
      }
      else if (kind === 'push') { victim.pushedAt = this.time; victim.pushedBy = attacker; }
    } else {
      // an AI rammed a human: 'playerWrecked' when the AI supplied almost all the closing speed
      const kind = classifyImpact({ closing, playerShare: 1 - share, side }, victim.human.assistOn ? ASSIST_RULES : RULES, av.perk);
      if (kind === 'playerWrecked') {
        attacker.kills = (attacker.kills || 0) + 1;
        this.crashHuman(victim.human, VICTIM_LABEL[this.takedownName(attacker, victim, nx * dir, nz * dir)], nx * dir, nz * dir, attacker);
        if (this.net && attacker.remote) this.net.credit(attacker, victim, 'TAKEN OUT', true);
      }
    }
  }

  onWallHit(c, hit) {
    if (this.state === 'countdown') return;
    const v = c.vehicle;
    if (hit.vn > 3) this.fx.sparks(hit.x, hit.y, hit.z, v.vx, v.vz, Math.min(30, hit.vn * 2), Math.min(2, hit.vn / 12));
    if (v.wrecked || this.state !== 'racing') return;
    const H = c.human;
    const bank = this.banks.length ? bankAt(this.banks, v.s) : null;
    // off a ramp, just landed, or riding up a wall-ride: walls only bounce
    const flying = v.air || v.landCool > 0 || (bank && Math.sign(v.lateral) === bank.side);
    if (H) {
      if (!H.finished && !flying && isWallCrash({ speed: hit.speed, angleDeg: hit.angle }, H.assistOn ? ASSIST_RULES : RULES)) {
        this.crashHuman(H, 'WRECKED', hit.nx, hit.nz);
      } else if (hit.vn > 4 && this.impactCooldown <= 0) {
        this.game.audio.impact(Math.min(1, hit.vn / 18));
        this.shake(H, Math.min(0.6, hit.vn / 25));
        H.flash = Math.max(H.flash, Math.min(0.12, hit.vn / 150));
        this.impactCooldown = 0.15;
      }
    }
    if (!flying && c.pushedBy && c.pushedBy !== c && isPushTakedown({ sincePush: this.time - c.pushedAt, wallSpeed: hit.vn })) {
      this.takedown(c, hit.nx, hit.nz, 'GRINDER', false, c.pushedBy); // shoved into the wall
    }
  }

  // what kind of takedown: hit from the air, pinned against the wall, rammed from behind, or a
  // plain one (n: the push direction, from the attacker into the victim)
  takedownName(attacker, victim, nx, nz) {
    const A = attacker.vehicle, V = victim.vehicle, hw = this.track.halfWidth;
    if (A.air) return 'AIR STRIKE';
    if (!V.onSC && Math.abs(V.lateral) > hw - 2) {
      const p = this.track.pointAt(V.s, 0, this.tmpP2 || (this.tmpP2 = {}));
      const out = (nx * p.rx + nz * p.rz) * Math.sign(V.lateral); // pushing it toward its wall
      if (out > 0.45) return 'GRINDER';
    }
    const fx = Math.sin(V.heading), fz = Math.cos(V.heading);
    if (nx * fx + nz * fz > 0.8 && A.vx * fx + A.vz * fz > 15) return 'SHUNT';
    return 'TAKEDOWN!';
  }

  // Wreck car `c`; car `byCar` caused it (a human gets the takedown credited).
  // Online: a car owned by the other device is wrecked there (it is shown wrecked here at once);
  // a takedown by the other player is credited on their device. fromNet: the other device
  // already did the crediting.
  takedown(c, dirX, dirZ, label = 'TAKEDOWN!', quiet = false, byCar = this.player, fromNet = false) {
    const v = c.vehicle;
    if (v.wrecked || v.ride) return; // nothing wrecks a car going round a loop
    if (c.remote) {
      if (!fromNet) this.net.wreck(c, dirX, dirZ, label, quiet, byCar);
      this.showRemoteWreck(c, dirX, dirZ);
    } else if (c.human) {
      this.crashHuman(c.human, VICTIM_LABEL[label] || label, dirX, dirZ, byCar);
      // an AI power-up just got this human: AIs leave them alone for a while
      if (byCar && !byCar.human && label !== 'TAKEDOWN!') c.human.shieldUntil = this.time + AI_POWER.humanShield;
    } else {
      c.crashS = v.s;
      this.noteWreck(v);
      v.crash(dirX, dirZ, 1.3);
      c.respawn = 3.4;
      this.fx.explosion(v.x, v.y + 0.6, v.z, v.vx, v.vz, c.paint, v.y);
      this.game.audio.crash();
    }
    c.pushedAt = -99;
    c.pushedBy = null;
    if (byCar && byCar !== c) byCar.kills = (byCar.kills || 0) + 1; // for the results table
    // the attacker plays on another device: credit them there (also when the host judged a
    // crash between two guests: the victim's device only wrecks, it never credits)
    if (byCar && byCar !== c && byCar.remote && !fromNet) this.net.credit(byCar, c, label, quiet);
    if (fromNet) return;
    this.credit(byCar && byCar !== c ? byCar.human : null, c, label, quiet);
  }

  // a car owned by the other device just got wrecked: show it now (its owner confirms)
  showRemoteWreck(c, dirX, dirZ) {
    const v = c.vehicle;
    if (v.wrecked) return;
    c.crashS = v.s;
    v.crash(dirX, dirZ, c.isPlayer ? 1 : 1.3);
    c.wreckShownAt = this.time;
    this.fx.explosion(v.x, v.y + 0.6, v.z, v.vx, v.vz, c.paint, v.y);
    const vol = this.audibility(v);
    if (vol > 0.05) this.game.audio.crash();
  }

  // takedown credit for human `by` (on this device) for wrecking car c
  credit(by, c, label = 'TAKEDOWN!', quiet = false) {
    if (!by) return;
    const v = c.vehicle;
    by.takedowns++;
    this.game.audio.horn(by.car.horn, 1, 0.22); // (once the bang is over)
    const payback = by.rival === c;
    if (payback) { by.rival = null; by.paybacks++; }
    const sig = this.signatureFor(c, by.car);
    this.deed(by, 'takedown'); this.deed(by, `takedown:${label}`);
    if (payback) this.deed(by, 'payback');
    if (sig) this.deed(by, `sig:${sig.id}`);
    let gained = by.boost.event(RULES.takedownGain * (TAKEDOWN_BONUS[label] ?? 1));
    if (payback) gained += by.boost.add(RULES.takedownGain * 0.7);
    if (sig) gained += by.boost.add(15);
    if (sig) this.game.onSignature(by.index, sig, this.def.id);
    if (quiet && !sig && !payback) return;
    const m = by.boost.multiplier;
    const title = sig ? sig.name : payback ? 'PAYBACK!' : label;
    const tag = sig ? '  SIGNATURE' : payback ? '  RIVAL DOWN' : '';
    this.popup(title, `${c.name}${tag}${gained >= 1 ? `  +${Math.round(gained)} BOOST` : ''}${m > 1 ? `  ×${m}` : ''}`, 'takedown', by);
    if (quiet) return;
    by.flash = 0.5;
    this.shake(by, 1);
    if (label === 'LANDED ON') this.game.haptic(by, 1.5, true);
    if (this.online) return; // online: no slow motion, and the camera stays on the road
    this.slowmo = this.split ? 0.8 : 1.4;
    by.rig.startCrashCam(v, this.split ? 1.0 : 1.4, Math.random() < 0.5 ? 1 : -1);
  }

  // named spot this takedown happened at (see signatures.js), or null
  signatureFor(c, byCar) {
    return signatureAt(this.def.id, {
      track: this.track, s: c.crashS ?? c.vehicle.s, hairpin: this.hairpin, landmark: this.landmark,
      onShortcut: !!(c.vehicle.onSC || (byCar && byCar.vehicle.onSC)),
    });
  }

  crashHuman(H, label, dirX, dirZ, byCar = null) {
    const car = H.car, v = car.vehicle;
    if (v.wrecked || v.ride) return;
    car.crashS = v.s;
    this.noteWreck(v);
    v.crash(dirX, dirZ, 1);
    car.respawn = 2.4;
    H.boost.resetChain();
    H.crashes++;
    if (byCar && byCar.remote && byCar.horn) this.game.audio.horn(byCar.horn, 0.8, 0.22); // a friend online got you: you hear about it
    this.deed(H, 'wreck');
    const grudge = byCar && !byCar.human;
    if (grudge) H.rival = byCar; // now your rival
    this.fx.explosion(v.x, v.y + 0.6, v.z, v.vx, v.vz, car.paint, v.y);
    this.game.audio.crash();
    this.game.haptic(H, 1.5);
    this.popup(label, byCar ? `by ${byCar.name}${grudge ? ' · NEW RIVAL' : ''}` : 'CRASH', 'bad', H);
    this.slowMo(this.split ? 0.8 : 1.8);
    H.flash = 0.35;
    H.rig.startCrashCam(v, this.split ? 1.2 : 1.8, 1);
  }

  // back on the road where the car crashed (an AI a little further back), not where the wreck
  // stopped sliding
  respawn(c) {
    const v = c.vehicle;
    let s = c.crashS ?? v.s;
    if (!c.human) {
      s = this.track.wrapS(s - AI_POWER.respawnSetback);
      for (const r of this.racers) {
        const d = this.track.deltaS(r.vehicle.s, s);
        if (Math.abs(d) < 30) s = this.track.wrapS(r.vehicle.s - 40);
      }
    } else s = clearOfRocks(this.track, this.obstacles, s);
    // never back on the road in a loop's stretch: just past it instead
    for (const r of this.rails) if (this.track.deltaS(r.sA - 25, s) >= 0 && this.track.deltaS(s, r.sB) >= 0) s = this.track.wrapS(r.sB + 18);
    for (const j of this.jumps) if (j.near(s, 25)) s = this.track.wrapS(j.sLand + 12);
    v.placeOnTrack(this.track, s, c.human ? 0 : c.ai.lane, c.human ? 24 : 20);
    v.ghost = 1.6;
    c.respawn = 0;
  }

  resetPlayer(i = 0) {
    const H = this.humans[i];
    if (!H) return;
    const v = H.car.vehicle;
    if (v.wrecked || v.ride || this.state !== 'racing') return;
    v.placeOnTrack(this.track, v.s, 0, 0);
    v.ghost = 1.5;
  }

  // --- effects ------------------------------------------------------------------
  updateFx(dt) {
    const fx = this.fx;
    const spray = this.def.weather && this.def.weather.spray;
    for (const c of this.cars) {
      const v = c.vehicle;
      if (v.wrecked) {
        if (Math.random() < dt * 20) fx.smoke.spawn(v.x, v.wreckY + 0.5, v.z, 0, 2, 0, 1.5, 1.5, 0.15, 0.15, 0.16, { drag: 0.4, grow: 3 });
        for (const w of c.model.wheels) fx.skids.add(c.id + w.side + w.front, 0, 0, 0, 0, 0, false);
        continue;
      }
      const fxv = Math.sin(v.heading), fzv = Math.cos(v.heading);
      const rx = -fzv, rz = fxv;
      const skidding = !v.air && !v.pose && (v.drifting || Math.abs(v.slip) > 0.2 || (v.braking && v.speed > 25)) && v.speed > 8;
      for (const side of [-1, 1]) {
        const wx = v.x + rx * side * 0.95 - fxv * c.model.halfBase;
        const wz = v.z + rz * side * 0.95 - fzv * c.model.halfBase;
        fx.skids.add(c.id + side, wx, v.y, wz, fxv, fzv, skidding);
        const sliding = !v.air && (v.drifting || Math.abs(v.slip) > 0.28);
        if (sliding && v.speed > 8 && Math.random() < dt * (v.drifting ? 40 : 14)) fx.tyreSmoke(wx, v.y, wz, v.vx, v.vz, v.drifting ? 1.1 : 0.6);
      }
      if (spray && !v.air && !v.pose && v.speed > 16 && this.nearestHuman(v).d2 < 120 * 120 && Math.random() < dt * v.speed * (c.human ? 0.12 : 0.3)) {
        const side = Math.random() < 0.5 ? -1 : 1;
        fx.smoke.spawn(v.x + rx * side * 0.95 - fxv * (c.model.halfBase + 0.4), v.y + 0.3, v.z + rz * side * 0.95 - fzv * (c.model.halfBase + 0.4),
          v.vx * 0.35 + (Math.random() - 0.5) * 2, 1 + Math.random() * 1.5, v.vz * 0.35 + (Math.random() - 0.5) * 2,
          0.3 + Math.random() * 0.25, 0.3, spray[0], spray[1], spray[2], { drag: 0.2, grow: 0.9, grav: 2, alpha: 0.22 });
      }
      const P = v.perk, wing = P.glide < 1 && v.air, clean = v.flow > 0.6;
      if ((wing || clean) && !v.pose && this.nearestHuman(v).d2 < 140 * 140) this.streaks(v, wing ? 1.05 : 0.7, wing ? 0.7 : 0.55, wing ? [0.35, 0.75, 1.2] : [0.8, 0.4, 1.3], wing ? 0.25 : v.flow * 0.2);
      const wash = v.zone && v.zone.spray;
      if (wash && !v.air && !v.pose && v.speed > 10 && this.nearestHuman(v).d2 < 140 * 140 && Math.random() < dt * Math.min(60, v.speed * (c.human ? 0.9 : 0.6))) {
        const side = Math.random() < 0.5 ? -1 : 1, k = 0.5 + v.speed / 90;
        fx.smoke.spawn(v.x + rx * side * 1.1 + fxv * 0.8, v.y + 0.2, v.z + rz * side * 1.1 + fzv * 0.8,
          v.vx * 0.55 + rx * side * 5 * k, (2.5 + Math.random() * 3) * k, v.vz * 0.55 + rz * side * 5 * k,
          0.5 + Math.random() * 0.3, 0.45, wash[0], wash[1], wash[2], { drag: 0.25, grow: 1.6, grav: 12, alpha: 0.5 });
      }
      if (v.scraping > 0.5 && v.speed > 8 && !v.pose) {
        const side = Math.sign(v.lateral);
        fx.sparks(v.x + rx * side * 1.1, v.y + 0.4, v.z + rz * side * 1.1, v.vx, v.vz, 2, 0.6);
      }
    }
  }

  // two thin lines of light behind a car (`wide` m apart from its middle, `high` m up): off a glider's
  // wings in the air, off the tail of one on a clean run
  streaks(v, wide, high, c, life) {
    const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
    for (let k = 0; k < 12; k++) {
      const side = k & 1 ? 1 : -1, back = 1.7 + (k >> 1) * v.speed / 360;
      this.fx.glow.spawn(v.x - fx * back - fz * side * wide, v.y + high, v.z - fz * back + fx * side * wide, 0, 0, 0, life, 0.09, c[0], c[1], c[2], {});
    }
  }

  syncModels() {
    for (const c of this.cars) {
      const v = c.vehicle, m = c.model;
      if (v.wrecked) {
        m.root.position.set(v.x, v.wreckY, v.z);
        m.root.quaternion.set(v.wreck.qx, v.wreck.qy, v.wreck.qz, v.wreck.qw);
        m.body.position.y = -0.6;
        m.body.rotation.set(0, 0, 0);
        for (const w of m.wheels) w.group.position.y = w.r - 0.6;
      } else {
        const P = v.pose;
        if (P) {
          // going round a loop: drawn on the rail (x = left, y = the rail's up, z = forward)
          this.tmpM.makeBasis(this.tmpV.set(-P.bx, -P.by, -P.bz), this.tmpV2.set(P.ux, P.uy, P.uz), this.tmpV3.set(P.tx, P.ty, P.tz));
          m.root.quaternion.setFromRotationMatrix(this.tmpM);
          m.root.position.set(P.x, P.y, P.z);
        } else {
          m.root.rotation.set(v.pitch, v.heading + (v.trickYaw || 0), v.roll + (v.trickRoll || 0), 'YXZ');
          m.root.position.set(v.x, v.y, v.z);
        }
        m.body.position.y = 0;
        m.body.rotation.set(v.bodyPitch, 0, v.bodyRoll);
        for (const w of m.wheels) {
          w.group.position.y = w.r;
          w.spin.rotation.x = v.wheelSpin;
          if (w.front) w.group.rotation.y = -v.steer * 0.42;
        }
      }
      m.shadow.visible = !v.wrecked;
      m.setBrake(v.braking);
      m.setGhost(v.ghost > 0);
    }
  }

  emitFlames(c, count) {
    const v = c.vehicle, m = c.model;
    const power = v.perk.wash ? 2 : v.kick > 0 ? 1.8 : 1; // (how long the flames are)
    m.root.updateMatrixWorld();
    // on a loop the car really moves along the rail, not along its track-space line
    const P = v.pose, sp = v.ride ? v.ride.vF : v.speed;
    const bx = P ? -P.tx : -Math.sin(v.heading), bz = P ? -P.tz : -Math.cos(v.heading);
    const vx = P ? P.tx * sp : v.vx, vz = P ? P.tz * sp : v.vz;
    for (const e of m.exhausts) {
      this.tmpV.copy(e);
      m.body.localToWorld(this.tmpV);
      for (let k = 0; k < count; k++) this.fx.flame(this.tmpV.x, this.tmpV.y, this.tmpV.z, bx, bz, vx, vz, c.flame, power);
    }
  }

  updatePresentation(realDt, dt) {
    const game = this.game;
    for (const H of this.humans) {
      H.boostVis += ((H.boost.boosting ? 1 : 0) - H.boostVis) * Math.min(1, realDt * 5);
      if (H.boost.boosting && !H.car.vehicle.wrecked) this.emitFlames(H.car, 3);
    }
    for (const c of this.cars) {
      if (c.human || c.vehicle.wrecked || !(c.remote ? c.vehicle.boosting : c.ai && c.ai.boosting)) continue;
      if (this.nearestHuman(c.vehicle).d2 > 90 * 90) continue;
      this.emitFlames(c, c.vehicle.perk.wash ? 3 : 1);
    }
    this.fx.update(dt);

    const slowmoFx = Math.max(0, 1 - this.timeScale) / 0.78;
    for (const H of this.humans) {
      // the results screen can switch split screen back to one view mid-update
      if (H.index >= game.renderer.fxs.length) continue;
      const pv = H.car.vehicle;
      const speedRatio = Math.min(1.2, pv.speed / 80);
      const driftDir = pv.drifting ? Math.sign(pv.slip) * Math.min(1, Math.abs(pv.slip) * 2.5) : 0;
      H.rig.update(dt, realDt, pv, { speedRatio, boost: H.boostVis, time: this.time, driftDir });

      // post fx for this player's view
      const s = Math.max(0, (speedRatio - 0.35) / 0.65);
      H.flash *= Math.exp(-realDt * 6);
      const fx = game.renderer.fxs[H.index];
      const cine = H.rig.inCrashCam ? 0.15 : 1;
      fx.blur = (s * s * 0.55 + H.boostVis * 0.65) * cine + (this.slowmo > 0 ? 0.2 : 0);
      fx.lines = (Math.max(0, (speedRatio - 0.6) / 0.4) * 0.5 + H.boostVis * 0.9) * cine;
      fx.ca = H.boostVis * 1.2 + H.flash * 3;
      fx.boost = H.boostVis;
      fx.flash = H.flash;
      fx.slowmo = slowmoFx;

      game.audio.updateEngine({
        speed: pv.wrecked ? 0 : pv.speed, top: pv.spec.topSpeed,
        throttle: this.state === 'countdown' ? (H.input.rev ?? H.input.throttle) : pv.wrecked ? 0 : H.car.controls.throttle,
        boost: H.boostVis, slip: pv.air ? 0 : pv.drifting ? Math.min(1, Math.abs(pv.slip) * 2) : Math.max(0, Math.abs(pv.slip) - 0.15) * 2,
        scraping: pv.scraping > 0.5 && pv.speed > 5 ? Math.min(1, pv.speed / 40) : 0,
        active: !pv.wrecked, slowmo: slowmoFx, volume: this.split ? 0.7 : 1, style: pv.spec.style,
      }, H.index);

      const e = this.race.byId.get(H.car.id);
      const eng = game.audio.engineState(H.index);
      game.ui.hud({
        speed: pv.speed * 3.6,
        rpm: eng.rpm ?? Math.min(1, pv.speed / pv.spec.topSpeed),
        gear: eng.gear ?? 1,
        position: this.race.position(H.car.id),
        total: this.cars.length,
        lap: this.race.displayLap(H.car.id),
        laps: this.laps,
        lapTime: this.state === 'countdown' ? 0 : e.finished ? e.lapTimes[e.lapTimes.length - 1] : this.time - e.lapStart,
        bestLap: e.bestLap,
        boost: H.boost.boost / RULES.maxBoost,
        boosting: H.boost.boosting,
        multiplier: H.boost.multiplier,
        chain: H.boost.chainTimer / RULES.chainWindow,
        takedowns: H.takedowns,
        drafting: H.drafting && !H.boost.boosting,
        wrongWay: H.wrongWayTime > 1.2,
        camera: H.rig.inCrashCam,
        power: H.car.power,
        powerKey: this.powerKey(H),
        assist: H.assistOn,
        incoming: H.incoming,
        drama: H.drama,
      }, H.index);
      game.minimaps[H.index].draw(this.cars, H.car, H.rival);
    }
    this.markers.update(this.humans.map((H) => H.rival), this.time);
    game.audio.setSlowmo(slowmoFx);
    this.world.update(dt, this.time, this.viewFocus(this.humans[0].car.vehicle), game.renderer.cameras[0]);
  }

  results() {
    return this.race.standings().map((e, i) => {
      const c = this.cars.find((k) => k.id === e.id);
      return {
        pos: i + 1, name: c.name, car: c.spec.name, isPlayer: c.isPlayer && !c.remote, racer: c.isPlayer, paint: c.paint,
        time: e.finished ? e.finishTime : null, best: e.bestLap,
        takedowns: c.human ? c.human.takedowns : c.kills || 0, owner: c.owner,
      };
    });
  }

  // debug: jump the player to just before the line on the final lap
  debugFinalLap() {
    const e = this.race.byId.get('player');
    e.lap = this.laps - 1; e.maxLap = this.laps - 1;
    const v = this.player.vehicle;
    v.placeOnTrack(this.track, this.track.length - 60, 0, 50);
    e.lastS = v.s;
  }
}
