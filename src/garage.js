// The block at the bottom right of the car screen: small tabs PAINT, FLAME, WHEELS and HORN over one grid of
// chips, dark with a bar while they are still to earn. Whatever is picked shows (or sounds) at once on the
// showroom car: nothing is rebuilt. The choice is kept per player (settings.look).
import { PAINTS, saveSettings } from './config.js';
import { FLAMES, WHEELS, HORNS, byId, paintId } from './cosmetics.js';
import { owned, rewardProgress, unlockText, nextReward } from './progress.js';
import { ShowFlames } from './fx.js';

const TABS = [
  { kind: 'paint', label: 'PAINT', list: PAINTS },
  { kind: 'flame', label: 'FLAME', list: FLAMES, look: 2.5 }, // look: the camera's angle on the car (camera.js)
  { kind: 'wheels', label: 'WHEELS', list: WHEELS, look: 1.8 },
  { kind: 'horn', label: 'HORN', list: HORNS },
];
const css = (hex) => `#${hex.toString(16).padStart(6, '0')}`;
// a flame's spark colour as a chip shows it
const glow = (c) => { const m = Math.max(...c, 1); return `rgb(${c.map((v) => Math.round(255 * Math.min(1, (v / m) ** 0.6))).join(',')})`; };

// small drawings on the chips: a wheel from its shape, a horn from its notes
function wheelIcon(w) {
  const L = w.look, rim = { chrome: '#e6eaf2', gold: '#e3b23a', white: '#fff', black: '#6b7080' }[w.rim] || '#aab0bc';
  if (!L) return '<svg viewBox="-12 -12 24 24"><circle r="10" fill="#0a0b0f" stroke="#777" stroke-width="1.6"/><path d="M-4 3a5 5 0 1 1 8 0" fill="none" stroke="#ccc" stroke-width="1.8"/><path d="M-6.4 1.6L-4 4.6L-1.6 1.6Z" fill="#ccc"/></svg>';
  const lip = { red: '#ff2d3f', neon: '#ff3fd6', chrome: '#e6eaf2' }[L.lip] || rim;
  let s = `<circle r="10.6" fill="#050608"/><circle r="8.2" fill="${L.disc && !L.teeth ? '#8a6414' : '#1b1d23'}" stroke="${lip}" stroke-width="1.7"/>`;
  for (let i = 0; i < L.spokes * (L.cross ? 2 : 1); i++) s += `<path d="M0 0V-7" stroke="${rim}" stroke-width="${Math.max(0.9, L.w * 11)}" transform="rotate(${(i / L.spokes) * 360}) ${L.swirl ? `rotate(${(i < L.spokes ? 1 : -1) * L.swirl * 45} 0 -3.8)` : ''}"/>`;
  if (L.teeth) { s += `<circle r="4.6" fill="${rim}"/>`; for (let i = 0; i < L.teeth; i++) s += `<path d="M-1.5 -4L1.8 -4L-0.9 -7.4Z" fill="${rim}" transform="rotate(${(i / L.teeth) * 360})"/>`; }
  return `<svg viewBox="-12 -12 24 24">${s}<circle r="1.6" fill="#0a0b0f"/></svg>`;
}
function hornIcon(h) {
  if (!h.notes.length) return '<svg viewBox="0 0 24 16"><path d="M3 8H21" stroke="#999" stroke-width="1.6" stroke-dasharray="1.6 2.4"/></svg>';
  const end = Math.max(...h.notes.map((n) => n[0] + n[1]));
  let s = '';
  for (let i = 0; i < 9; i++) {
    const t = ((i + 0.5) / 9) * end, n = h.notes.find((k) => t >= k[0] - 0.02 && t <= k[0] + k[1] + 0.02), k = n ? 2.2 + 4.6 * Math.min(1, Math.log2(n[2][0] / 110) / 2.4) * (n[3] && n[3] < 1 ? 1 - 0.4 * ((t - n[0]) / n[1]) : 1) : 0.7;
    s += `<rect x="${1.5 + i * 2.4}" y="${8 - k}" width="1.5" height="${k * 2}" fill="#fff"/>`;
  }
  return `<svg viewBox="0 0 24 16">${s}</svg>`;
}

export class Garage {
  constructor(game) {
    this.game = game;
    this.tab = 0;
    this.fresh = new Set(); // earned since the game started and not looked at yet
    this.el = document.querySelector('#s-cars .paintshop');
    this.el.innerHTML = `<div class="pstabs">${TABS.map((t, i) => `<b data-t="${i}">${t.label}</b>`).join('')}</div>
      <div class="pshead"><span class="arrow">◀</span><b></b><em></em><span class="arrow">▶</span></div><div class="swatches"></div><div class="plock"></div>`;
    const $ = (s) => this.el.querySelector(s);
    this.tabs = $('.pstabs'); this.name = $('.pshead b'); this.note = $('.pshead em'); this.grid = $('.swatches'); this.lock = $('.plock');
    // what each player had on last time (a paint by its name: the list may grow)
    const kept = Array.isArray(game.settings.look) ? game.settings.look : [];
    [game.sel, game.sel2].forEach((sel, i) => {
      const k = kept[i] || {}, p = PAINTS.findIndex((x) => paintId(x) === k.paint);
      if (p >= 0) sel.paint = p;
      for (const t of TABS.slice(1)) sel[t.kind] = byId(t.list, k[t.kind]).id;
    });
    this.bind();
  }

  get t() { return TABS[this.tab]; }
  idOf(t, i) { return t.kind === 'paint' ? paintId(t.list[i]) : t.list[i].id; }
  open(t, i) { return !t.list[i].unlock || owned(this.game.settings.progress, t.kind, this.idOf(t, i)); }
  index(t = this.t, sel = this.game.pickSel()) { return t.kind === 'paint' ? sel.paint : Math.max(0, t.list.findIndex((x) => x.id === sel[t.kind])); }

  // the car screen comes up, or the other player picks
  refresh() {
    const sel = this.game.pickSel();
    this.flame = null;
    for (const t of TABS) if (!this.open(t, this.index(t))) sel[t.kind] = t.kind === 'paint' ? 0 : t.list[0].id;
    this.render();
  }

  render() {
    const t = this.t, cur = this.index(), P = this.game.settings.progress;
    this.tabs.querySelectorAll('b').forEach((b, i) => { b.classList.toggle('sel', i === this.tab); b.classList.toggle('new', [...this.fresh].some((k) => k.startsWith(`${TABS[i].kind}:`))); });
    this.grid.className = `swatches ${t.kind}`;
    this.grid.innerHTML = t.list.map((x, i) => {
      const open = this.open(t, i), pr = open ? null : rewardProgress(P, x.unlock);
      const c = t.kind === 'paint' ? css(x.hex) : t.kind === 'flame' ? glow(x.colors[0]) : x.rim === 'gold' ? '#e3b23a' : '#cfd6e4';
      const fire = t.kind === 'flame' ? `background-image:linear-gradient(100deg, ${(x.roll ? x.colors : [x.colors[1], x.colors[0]]).map(glow).join(',')}, transparent 96%)` : '';
      const art = t.kind === 'wheels' || t.kind === 'horn' ? `${t.kind === 'horn' ? hornIcon(x) : wheelIcon(x)}<b>${x.name}</b>` : '';
      return `<i class="${i === cur ? 'sel' : ''}${open ? '' : ' locked'}${x.finish ? ' ' + x.finish : ''}${this.fresh.has(`${t.kind}:${this.idOf(t, i)}`) ? ' new' : ''}" data-i="${i}" style="--c:${c};${open || t.kind !== 'flame' ? fire : ''}">${art}${pr ? `<u><span style="width:${Math.round((pr.have / pr.need) * 100)}%"></span></u>` : ''}</i>`;
    }).join('');
    this.info(cur);
  }

  // the line above the chips for number i (picked or pointed at), and what there is to earn
  info(i) {
    const t = this.t, x = t.list[i], open = this.open(t, i), P = this.game.settings.progress;
    this.name.textContent = x.name.toUpperCase();
    this.note.textContent = t.kind === 'paint' ? { chrome: 'CHROME', metal: 'BRUSHED METAL' }[x.finish] || 'METALLIC' : t.kind === 'horn' && i === this.index() ? 'ON EVERY TAKEDOWN' : '';
    const pr = open ? null : rewardProgress(P, x.unlock), next = open && nextReward(P, t.kind);
    this.lock.textContent = pr ? `LOCKED · ${unlockText(x.unlock)} · ${pr.have} / ${pr.need}` : next ? `NEXT: ${next.name} · ${unlockText(next.unlock)} · ${next.have} / ${next.need}` : '';
    this.lock.classList.toggle('dim', !pr);
  }

  choose(i, sound = true) {
    const g = this.game, t = this.t, sel = g.pickSel();
    if (!this.open(t, i)) { this.info(i); g.audio.blip(300, 0.06, 0.08); return; }
    sel[t.kind] = t.kind === 'paint' ? i : t.list[i].id;
    this.fresh.delete(`${t.kind}:${this.idOf(t, i)}`);
    if (sound && t.kind !== 'horn') g.audio.blip(760, 0.03, 0.07);
    this.render();
    this.wear(i);
    if (t.kind === 'horn') { g.audio.hornStop(); g.audio.horn(t.list[i], 0.8); }
    g.settings.look = [g.sel, g.sel2].map((s) => ({ paint: paintId(PAINTS[s.paint]), flame: s.flame, wheels: s.wheels, horn: s.horn }));
    saveSettings(g.settings);
  }

  // left / right: the next one that is yours
  step(d) {
    const n = this.t.list.length;
    let i = this.index();
    do i = (i + d + n) % n; while (!this.open(this.t, i));
    this.choose(i);
  }

  turn(k) {
    this.wear(this.index());
    this.tab = (k + TABS.length) % TABS.length;
    this.game.audio.blip(600, 0.03, 0.06);
    this.render();
  }

  // number i of this tab on the showroom car
  wear(i) {
    const g = this.game, car = g.showroom, t = this.t, x = t.list[i];
    this.flame = t.kind === 'flame' ? x : null;
    if (!car) return;
    if (t.kind === 'paint' && this.shown !== i) { car.setPaint(x.hex, x.finish); this.shown = i; g.paintFlash = 1; }
    if (t.kind === 'wheels') car.setWheels(x.id);
  }

  // every frame on the car screen (on) or the title: the camera's angle, and the flame while one is being picked
  get angle() { return this.t.look ?? null; }
  frame(dt, on, scale) {
    const g = this.game, burn = on && this.t.kind === 'flame' && !!g.showroom;
    if (!burn && !this.fire) return;
    this.fire ||= new ShowFlames();
    if (g.showroom) this.fire.update(dt, g.showroom, burn, this.flame || byId(FLAMES, g.pickSel().flame), scale);
  }

  bind() {
    const chip = (e) => { const c = e.target.closest('.swatches i'); return c ? Number(c.dataset.i) : null; };
    this.tabs.addEventListener('click', (e) => { const b = e.target.closest('b'); if (b) this.turn(Number(b.dataset.t)); });
    this.grid.addEventListener('click', (e) => { const i = chip(e); if (i !== null) this.choose(i); });
    // with a mouse, pointing at a chip shows it on the car (a horn waits for the click)
    this.grid.addEventListener('pointerover', (e) => {
      const i = chip(e);
      if (i === null || e.pointerType === 'touch') return;
      this.info(i);
      if (this.open(this.t, i)) this.wear(i);
    });
    this.grid.addEventListener('pointerleave', () => { if (this.game.state === 'cars') { this.info(this.index()); this.wear(this.index()); } });
    this.el.querySelectorAll('.arrow').forEach((a, k) => a.addEventListener('click', () => this.step(k ? 1 : -1)));
  }
}
