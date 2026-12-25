// The player's career around progress.js: counts what is done in a race the moment it happens (a small
// card and a run of bells for an objective or achievement), keeps it all stored, says on the results
// screen what was gained, and draws the ACHIEVEMENTS screen and the objectives in the pause menu.
import { saveSettings } from './config.js';
import { MAPS } from './maps/index.js';
import { OBJECTIVES } from './maps/objectives.js';
import { ACHIEVEMENTS } from './achievements.js';
import { REWARDS, REWARD_KINDS } from './cosmetics.js';
import { STARS, upgradeProgress, starCount, starTotal, trackStars, recordRace, noteDeed, notePolled, checkAchievements, goalDone, goalProgress, achievementProgress, collectRewards, rewardProgress, unlockText, nextReward, owned } from './progress.js';

// once over the line the car drives itself: only these still count
const AT_FINISH = new Set(['lap', 'finish', 'win', 'podium', 'clean', 'last-win']);
const SAVE_EVERY = 5; // seconds between saves of the running totals (what is completed is saved at once)
const row = (have, need) => `<u><span style="width:${Math.round((have / need) * 100)}%"></span></u>`;
const stars = (n) => '★'.repeat(n);

export class Career {
  constructor(game) {
    this.game = game;
    upgradeProgress(game.settings.progress);
    this.gains = [];
    this.wait = 0;
    const t = document.createElement('template');
    t.innerHTML = `<section id="s-career" class="screen">
      <h1 class="head"><b>ACHIEVEMENTS</b></h1>
      <div class="c-total"></div>
      <div class="c-scroll" tabindex="-1"></div>
      <div class="hints">↑ ↓ SCROLL &nbsp;·&nbsp; ESC BACK</div>
      <div class="tnav"><b data-a="back">◀ BACK</b></div>
    </section>`;
    this.screen = t.content.firstChild;
    const root = game.ui.root;
    root.insertBefore(this.screen, root.querySelector('#rotate'));
    game.ui.screens.career = this.screen;
    this.list = this.screen.querySelector('.c-scroll');
    window.addEventListener('pagehide', () => this.save());
  }

  get P() { return this.game.settings.progress; }

  save() {
    if (!this.dirty) return;
    this.dirty = false; this.wait = 0;
    saveSettings(this.game.settings);
  }

  // --- in a race -------------------------------------------------------------------
  race(H, S = this.game.session) { return { map: S.def.id, car: H.car.spec.id, deeds: H.deeds, best: H.best }; }

  // session.js, deed()
  onDeed(H, id, value, S) {
    if (H.finished && !AT_FINISH.has(id)) return;
    this.enter(S);
    this.dirty = true;
    const got = noteDeed(this.P, this.race(H, S), id, value);
    if (id === 'finish') this.finished(H, S);
    this.award(H, got);
    if (id === 'takedown') this.unlock();
  }

  // a race this has not seen yet: nothing gained so far
  enter(S) { if (this.session !== S) { this.session = S; this.gains = []; } }

  // the race's own stars, stored as the car crosses the line; the results screen shows them
  finished(H, S) {
    const st = S.humanStats()[H.index];
    for (const k of recordRace(this.P, S.def.id, st)) this.gains.push({ who: H.index, kind: '', html: `★ ${STARS[k].name}` });
    this.dirty = true;
    this.unlock();
    this.award(H, { goals: [], achievements: checkAchievements(this.P) });
  }

  award(H, { goals, achievements }) {
    if (!goals.length && !achievements.length) return;
    const g = this.game;
    for (const x of goals) { g.ui.toast(H.index, x.name, 'TRACK OBJECTIVE', 1); this.gains.push({ who: H.index, kind: '', html: `★ ${x.name}` }); }
    for (const x of achievements) { g.ui.toast(H.index, x.name, 'ACHIEVEMENT', x.stars); this.gains.push({ kind: 'ach', html: `${stars(x.stars)} ${x.name}` }); }
    g.audio.star(Math.max(goals.length ? 1 : 0, ...achievements.map((x) => x.stars)));
    this.dirty = true;
    this.unlock();
    this.save();
  }

  // what the stars, takedowns and achievements so far have earned
  unlock() {
    for (const r of collectRewards(this.P)) {
      this.gains.push({ kind: 'new', html: `${REWARD_KINDS[r.kind]} UNLOCKED: ${r.name}` });
      if (this.game.garage) this.game.garage.fresh.add(`${r.kind}:${r.id}`);
      this.dirty = true;
    }
  }

  frame(dt) {
    const g = this.game, S = g.session;
    if (g.state === 'career') { this.scrollPad(dt); return; }
    if (g.state !== 'race' || !S) return;
    if ((this.poll = (this.poll || 0) - dt) <= 0) {
      this.poll = 0.25;
      if (S.state === 'racing') for (const H of S.humans) if (!H.finished) { this.enter(S); this.award(H, notePolled(this.P, this.race(H, S))); }
    }
    if (this.dirty && (this.wait += dt) > SAVE_EVERY) this.save();
  }

  // the results screen: what this race brought, best news first
  results(S) {
    this.enter(S);
    for (const H of S.humans) if (H.finished) this.finished(H, S); // (a last takedown after the line still counts)
    this.save();
    const many = this.game.players > 1, order = { new: 2, ach: 1 };
    const list = this.gains.slice().sort((a, b) => (order[a.kind] || 0) - (order[b.kind] || 0));
    const out = list.map((x) => ({ kind: x.kind, html: many && x.who !== undefined ? `P${x.who + 1} ${x.html}` : x.html }));
    return out.length > 10 ? [...out.slice(0, 9), { kind: '', html: `+${out.length - 9} MORE` }] : out;
  }

  // --- menus -------------------------------------------------------------------------
  tracks() {
    const P = this.P;
    return MAPS.map((m) => ({ stars: trackStars(P, m.id), goals: OBJECTIVES[m.id] || [] }));
  }

  // the pause menu: this track's objectives and how far they are in this race
  pauseGoals() {
    const S = this.game.session, box = this.game.ui.root.querySelector('#p-goals');
    const P = this.P, map = S.def.id;
    box.innerHTML = `<h2>${S.def.name}<span>${stars(1)} ${trackStars(P, map).filter(Boolean).length} / 6</span></h2>${(OBJECTIVES[map] || []).map((o) => {
      const done = goalDone(P, map, o), p = S.humans.map((H) => goalProgress(o, this.race(H, S)));
      const now = done ? '' : p.map((q, i) => `${p.length > 1 ? `P${i + 1} ` : ''}${q.off ? 'NEXT RACE' : q.need > 1 ? `${q.have} / ${q.need}` : ''}`).filter((x) => /[0-9N]/.test(x.replace(/^P\d /, ''))).join(' · ');
      return `<p class="${done ? 'on' : ''}"><i>${done ? '✔' : '★'}</i><b>${o.name}</b><em>${now}</em><span>${o.desc}</span></p>`;
    }).join('')}`;
  }

  show() {
    const g = this.game, P = this.P;
    g.state = 'career';
    g.ui.show('career');
    const next = nextReward(P);
    this.screen.querySelector('.c-total').innerHTML = `<b><i>★</i>${starCount(P)}</b><span>OF ${starTotal(MAPS)} STARS<br>${P.totalTakedowns} TAKEDOWNS</span>${next ? `<div class="c-next"><span>NEXT ${REWARD_KINDS[next.kind]}: <b>${next.name}</b></span><em>${unlockText(next.unlock)} · ${next.have} / ${next.need}</em>${row(next.have, next.need)}</div>` : ''}`;
    const list = ACHIEVEMENTS.map((a) => ({ a, p: achievementProgress(P, a) })).sort((x, y) => x.p.done - y.p.done || !!x.a.secret - !!y.a.secret || y.p.have / y.p.need - x.p.have / x.p.need);
    const T = this.tracks();
    this.list.innerHTML = `<div class="c-grid">${list.map(({ a, p }) => `<div class="c-card${p.done ? ' on' : ''}"><i>${stars(a.stars)}</i><b>${a.name}</b><span>${a.secret && !p.done ? 'A secret. Keep driving.' : a.desc}</span>${p.done ? '<em>✔ DONE</em>' : a.secret ? '<em>? / ?</em>' : `<em>${p.have} / ${p.need}</em>${row(p.have, p.need)}`}</div>`).join('')}</div>
      <h2>REWARDS</h2><div class="c-grid four">${REWARDS.map((r) => ({ r, got: owned(P, r.kind, r.id), p: rewardProgress(P, r.unlock) })).sort((x, y) => x.got - y.got || y.p.have / y.p.need - x.p.have / x.p.need).map(({ r, got, p }) => `<div class="c-card small${got ? ' on' : ''}"><i>${REWARD_KINDS[r.kind]}</i><b>${r.name}</b><span>${got ? 'YOURS' : unlockText(r.unlock)}</span>${got ? '' : row(p.have, p.need)}</div>`).join('')}</div>
      <h2>TRACKS</h2><div class="c-grid four">${MAPS.map((m, i) => `<div class="c-card small"><b>${m.name}</b><i class="six">${T[i].stars.map((s) => `<s class="${s ? 'on' : ''}">★</s>`).join('')}</i></div>`).join('')}</div>`;
    this.list.scrollTop = 0;
  }

  onAction(a) {
    if (a === 'back' || a === 'confirm') { this.game.showTitle(); return; }
    const d = { up: -0.3, down: 0.3, left: -0.85, right: 0.85 }[a];
    if (d) this.list.scrollBy({ top: d * this.list.clientHeight, behavior: 'smooth' });
  }

  // a stick or cross held down keeps scrolling
  scrollPad(dt) {
    const p = this.game.input.pad();
    if (!p) return;
    const b = (i) => (p.buttons[i] && p.buttons[i].pressed ? 1 : 0), y = Math.abs(p.axes[1] || 0) > 0.3 ? p.axes[1] : b(13) - b(12);
    this.held = y ? (this.held || 0) + dt : 0;
    if (this.held > 0.35) this.list.scrollTop += y * dt * this.list.clientHeight * 1.6;
  }
}
