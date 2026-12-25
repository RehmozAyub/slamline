// Player progress (pure logic): six stars per track (three for the race itself, three for that track's
// objectives, maps/objectives.js), achievements over the whole career (achievements.js) and everything
// they unlock (cosmetics.js). It lives inside the settings object (localStorage); career.js runs it.
//   stars: { map: [won, 5 takedowns, no crash] }   goals: { map: [objective ids done] }
//   signatures: { map: [spots found] }             totalTakedowns
//   n: lifetime counters { deed: times, '+deed': its values added up, '#deed': most in a race, '^deed': largest }
//   cars: [won with]   done: [achievement ids]     own: [what was unlocked, 'kind:id': once earned, never lost]
import { OBJECTIVES } from './maps/objectives.js';
import { ACHIEVEMENTS, ACHIEVEMENT_BY_ID } from './achievements.js';
import { REWARDS } from './cosmetics.js';

export const STARS = [
  { id: 'win', name: 'WINNER', desc: 'Win the race' },
  { id: 'wrecker', name: 'WRECKER', desc: '5 takedowns in one race' },
  { id: 'clean', name: 'CLEAN RUN', desc: 'Finish without crashing' },
];
export const STAR_TAKEDOWNS = 5;

export function emptyProgress() {
  return { stars: {}, goals: {}, signatures: {}, totalTakedowns: 0, n: {}, cars: [], done: [], own: [] };
}

// A save from any version, made complete in place. Before there were objectives and achievements the
// chrome paint took 6 stars and the gold one 12: whoever had them keeps them.
export function upgradeProgress(P) {
  const old = !P.own, blank = emptyProgress();
  for (const [k, v] of Object.entries(blank)) if (P[k] === undefined || P[k] === null || Array.isArray(P[k]) !== Array.isArray(v) || typeof P[k] !== typeof v) P[k] = v;
  for (const m of Object.keys(P.stars)) if (!Array.isArray(P.stars[m])) delete P.stars[m];
  if (old) {
    const s = classicStars(P);
    if (s >= 6) P.own.push('paint:chrome');
    if (s >= 12) P.own.push('paint:gold');
  }
  checkAchievements(P);
  collectRewards(P);
  return P;
}

// --- stars ----------------------------------------------------------------------
const classicStars = (P) => Object.values(P.stars).reduce((a, arr) => a + arr.filter(Boolean).length, 0);

export function starCount(P) {
  return classicStars(P) + Object.values(P.goals).reduce((a, g) => a + Math.min(3, g.length), 0)
    + P.done.reduce((a, id) => a + (ACHIEVEMENT_BY_ID[id]?.stars || 0), 0);
}

// how many there are on these tracks and in the achievements
export const starTotal = (maps) => maps.length * 6 + ACHIEVEMENTS.reduce((a, x) => a + x.stars, 0);

export const goalDone = (P, map, goal) => (P.goals[map] || []).includes(goal.id);

// a track's six: [won, 5 takedowns, no crash, objective 1, 2, 3]
export function trackStars(P, map) {
  const s = P.stars[map] || [];
  return [0, 1, 2].map((i) => !!s[i]).concat((OBJECTIVES[map] || []).map((g) => goalDone(P, map, g)));
}

// Which of the race's own stars a finished race earned: { pos, takedowns, crashes }
export function starsEarned({ pos, takedowns, crashes }) {
  return [pos === 1, takedowns >= STAR_TAKEDOWNS, crashes === 0];
}

// merge a finished race into progress; returns the new ones (indices into STARS)
export function recordRace(P, map, result) {
  const cur = P.stars[map] || [false, false, false], got = starsEarned(result);
  P.stars[map] = got.map((g, i) => g || !!cur[i]);
  return [0, 1, 2].filter((i) => got[i] && !cur[i]);
}

// Mark a signature spot found; true when it is new.
export function discoverSignature(P, map, sigId) {
  const list = P.signatures[map] || (P.signatures[map] = []);
  if (list.includes(sigId)) return false;
  list.push(sigId);
  return true;
}

// --- what a player does in a race -------------------------------------------------
// R: that race so far, for one player: { map, car, deeds, best } (session.js, deed())

const uses = (k) => new Set(ACHIEVEMENTS.flatMap((a) => a[k] || []));
const COUNTED = new Set([...uses('total'), ...uses('each')]), SUMMED = uses('sum'), RACED = uses('race'), TOPPED = uses('top');
const WITHOUT = ACHIEVEMENTS.filter((a) => a.without);
// deeds nobody reports as they happen: they are only in R.best (session.js, updateDeeds)
const POLLED = ['lead', 'speed', 'chain'];

const round = (v) => Math.round(v * 10) / 10;

function goalMet(g, R, value) {
  if (g.without && R.deeds[g.without]) return false;
  if (g.under !== undefined) return value <= g.under;
  return (g.best ? R.best[g.deed] || 0 : R.deeds[g.deed] || 0) >= (g.need || 1);
}

function meetGoals(P, R, deed, value) {
  const got = (OBJECTIVES[R.map] || []).filter((g) => g.deed === deed && !goalDone(P, R.map, g) && goalMet(g, R, value));
  if (got.length) P.goals[R.map] = [...(P.goals[R.map] || []), ...got.map((g) => g.id)];
  return got;
}

// Count a deed; returns what it completed: { goals: [objectives], achievements }
export function noteDeed(P, R, id, value = 1) {
  const n = P.n;
  if (id === 'takedown') P.totalTakedowns++;
  if (COUNTED.has(id)) n[id] = (n[id] || 0) + 1;
  if (SUMMED.has(id)) n[`+${id}`] = round((n[`+${id}`] || 0) + value);
  if (RACED.has(id)) n[`#${id}`] = Math.max(n[`#${id}`] || 0, R.deeds[id] || 0);
  if (TOPPED.has(id)) n[`^${id}`] = Math.max(n[`^${id}`] || 0, round(value));
  for (const a of WITHOUT) if (a.total.includes(id) && !R.deeds[a.without]) { const k = `${id}-${a.without}`; n[k] = (n[k] || 0) + 1; }
  if (id === 'win' && R.car && !P.cars.includes(R.car)) P.cars.push(R.car);
  return { goals: meetGoals(P, R, id, value), achievements: checkAchievements(P) };
}

// the same for what goes on all the time (time in front, top speed, the chain): call now and then
export function notePolled(P, R) {
  const goals = [];
  let top = false;
  for (const id of POLLED) {
    const v = R.best[id] || 0;
    if (TOPPED.has(id) && round(v) > (P.n[`^${id}`] || 0)) { P.n[`^${id}`] = round(v); top = true; }
    if (v) goals.push(...meetGoals(P, R, id, v));
  }
  return { goals, achievements: top ? checkAchievements(P) : [] };
}

// how far along an objective is in this race: { have, need }
export function goalProgress(g, R) {
  const need = g.need || 1;
  if (g.under !== undefined || (g.without && R.deeds[g.without])) return { have: 0, need: 1, off: !!(g.without && R.deeds[g.without]) };
  const v = g.best ? R.best[g.deed] || 0 : R.deeds[g.deed] || 0;
  return { have: Math.min(need, need % 1 ? round(v) : Math.floor(v)), need };
}

// --- achievements -----------------------------------------------------------------
export function achievementProgress(P, a) {
  const n = P.n, times = (d) => n[a.without ? `${d}-${a.without}` : d] || 0;
  let have = 0;
  if (a.of === 'takedowns') have = P.totalTakedowns;
  else if (a.of === 'signatures') have = Object.values(P.signatures).reduce((s, l) => s + l.length, 0);
  else if (a.of === 'tracks') have = Object.values(P.stars).filter((s) => s[0]).length;
  else if (a.of === 'cars') have = P.cars.length;
  else if (a.of === 'full') have = Object.keys(P.stars).filter((m) => { const s = trackStars(P, m); return s.length === 6 && s.every(Boolean); }).length;
  else if (a.total) have = a.total.reduce((s, d) => s + times(d), 0);
  else if (a.each) have = a.each.filter((d) => n[d]).length;
  else have = n[(a.sum ? '+' : a.race ? '#' : '^') + (a.sum || a.race || a.top)] || 0;
  const done = P.done.includes(a.id);
  return { have: done ? a.need : Math.min(a.need, Math.floor(have)), need: a.need, done };
}

// the ones just reached (marked as done)
export function checkAchievements(P) {
  const got = ACHIEVEMENTS.filter((a) => { const p = achievementProgress(P, a); return !p.done && p.have >= p.need; });
  P.done.push(...got.map((a) => a.id));
  return got;
}

// --- rewards ------------------------------------------------------------------------
// how far along something to earn is: { have, need }
export function rewardProgress(P, unlock) {
  if (unlock.ach) { const { have, need } = achievementProgress(P, ACHIEVEMENT_BY_ID[unlock.ach]); return { have, need }; }
  const need = unlock.takedowns || unlock.stars;
  return { have: Math.min(need, unlock.takedowns ? P.totalTakedowns : starCount(P)), need };
}

export const owned = (P, kind, id) => P.own.includes(`${kind}:${id}`);

// what has just been earned (and is yours from now on)
export function collectRewards(P) {
  const got = REWARDS.filter((r) => { if (owned(P, r.kind, r.id)) return false; const p = rewardProgress(P, r.unlock); return p.have >= p.need; });
  P.own.push(...got.map((r) => `${r.kind}:${r.id}`));
  return got;
}

// what to do for it; a secret achievement stays one
export function unlockText(unlock) {
  if (unlock.ach) { const a = ACHIEVEMENT_BY_ID[unlock.ach]; return a.secret ? 'A SECRET ACHIEVEMENT' : a.desc.toUpperCase(); }
  return unlock.takedowns ? `${unlock.takedowns} TAKEDOWNS` : `${unlock.stars} STARS`;
}

// the reward closest to being earned (of one kind, or of all)
export function nextReward(P, kind = null) {
  let best = null, bk = -1;
  for (const r of REWARDS) {
    if ((kind && r.kind !== kind) || owned(P, r.kind, r.id) || (r.unlock.ach && ACHIEVEMENT_BY_ID[r.unlock.ach].secret)) continue;
    const p = rewardProgress(P, r.unlock), k = p.have / p.need;
    if (k > bk) { bk = k; best = { ...r, ...p }; }
  }
  return best;
}
