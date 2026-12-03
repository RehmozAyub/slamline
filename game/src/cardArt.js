// Track-card art, painted into canvases.
// The art is written in CSS (style.css: .c-<map> .art and its ::after: gradients, tiles, a clip-path).
// Samsung Internet's own dark mode, which some versions and settings force even on pages that declare
// themselves dark (index.html's color-scheme), repaints every CSS gradient as one flat dark colour, and
// it recolours images too, so the card pictures disappear there. It leaves canvases alone (the 3D view
// is never touched), so each card's art is painted here with canvas drawing calls, read from the
// computed CSS: the stylesheet stays the one place the art is described. Every browser takes this
// path, so nothing depends on recognising the browser.

const cache = new Map(); // `${map} ${w}x${h}@${dpr}` -> canvas holding the painted art

// --- reading computed CSS -----------------------------------------------------------------

// split on commas that aren't inside brackets
function splitTop(s) {
  const out = [];
  let depth = 0, start = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (c === ',' && depth === 0) { out.push(s.slice(start, i).trim()); start = i + 1; }
  }
  out.push(s.slice(start).trim());
  return out.filter(Boolean);
}

// a length against a reference size: "12%", "4px", "0"
const len = (v, ref) => (v.endsWith('%') ? (parseFloat(v) / 100) * ref : parseFloat(v) || 0);

// colour stops: "rgb(1, 2, 3) 40%" / "rgba(...)" / "transparent", with an optional position
function parseStops(parts, lineLen) {
  const stops = parts.map((p) => {
    const m = p.match(/^((?:rgba?|hsla?)\([^)]*\)|#[0-9a-f]+|[a-z]+)\s*(.*)$/i);
    return { color: m ? m[1] : p, pos: m && m[2] ? len(m[2], lineLen) : null };
  });
  // CSS fix-up: first defaults to 0, last to the end, gaps spread evenly, never going backwards
  if (stops[0].pos === null) stops[0].pos = 0;
  if (stops[stops.length - 1].pos === null) stops[stops.length - 1].pos = lineLen;
  let max = stops[0].pos;
  for (const s of stops) { if (s.pos !== null) { s.pos = Math.max(s.pos, max); max = s.pos; } }
  for (let i = 1; i < stops.length; i++) {
    if (stops[i].pos !== null) continue;
    let j = i;
    while (stops[j].pos === null) j++;
    const a = stops[i - 1].pos, b = stops[j].pos;
    for (let k = i; k < j; k++) stops[k].pos = a + ((b - a) * (k - i + 1)) / (j - i + 1);
  }
  return stops;
}

const rgba = (c) => {
  const m = c.match(/rgba?\(([^)]*)\)/);
  if (!m) return c === 'transparent' ? [0, 0, 0, 0] : [0, 0, 0, 1];
  const v = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat);
  return [v[0], v[1], v[2], v.length > 3 ? v[3] : 1];
};
const css = (v) => `rgba(${v[0]},${v[1]},${v[2]},${v[3]})`;
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);

// stops (positions along a line of length lineLen) -> canvas gradient stops in 0..1, repeating if asked
function addStops(g, stops, lineLen, repeat) {
  let list = stops.map((s) => ({ c: rgba(s.color), p: s.pos }));
  if (repeat) {
    const first = list[0].p, period = list[list.length - 1].p - first;
    if (period > 0) {
      const out = [];
      const k0 = Math.floor((0 - first) / period) - 1;
      for (let k = k0; first + k * period <= lineLen; k++) for (const s of list) out.push({ c: s.c, p: s.p + k * period });
      list = out;
    }
  }
  if (lineLen <= 0) { g.addColorStop(0, css(list[list.length - 1].c)); return; }
  // canvas takes offsets 0..1 only: cut the list there, interpolating the colours at the ends
  // (just after the start and just before the end, so hard stops sitting on an end come out right)
  const at = (p, after) => {
    for (let i = 0; i < list.length; i++) {
      const hit = after ? list[i].p > p : list[i].p >= p;
      if (!hit) continue;
      if (i === 0) return list[0].c;
      const a = list[i - 1], b = list[i];
      return b.p === a.p ? (after ? b.c : a.c) : mix(a.c, b.c, (p - a.p) / (b.p - a.p));
    }
    return list[list.length - 1].c;
  };
  g.addColorStop(0, css(at(0, true)));
  for (const s of list) if (s.p > 0 && s.p < lineLen) g.addColorStop(s.p / lineLen, css(s.c));
  g.addColorStop(1, css(at(lineLen, false)));
}

// one CSS gradient filling a w x h tile at the origin
function fillGradient(ctx, img, w, h) {
  const m = img.match(/^(repeating-)?(linear|radial)-gradient\((.*)\)$/s);
  if (!m) return;
  const repeat = !!m[1];
  const parts = splitTop(m[3]);
  if (m[2] === 'linear') {
    let ang = 180;
    if (/^-?[\d.]+(deg|turn|rad)$/.test(parts[0])) {
      const a = parts.shift();
      ang = a.endsWith('turn') ? parseFloat(a) * 360 : a.endsWith('rad') ? (parseFloat(a) * 180) / Math.PI : parseFloat(a);
    } else if (/^to /.test(parts[0])) {
      const t = parts.shift();
      ang = { 'to top': 0, 'to right': 90, 'to bottom': 180, 'to left': 270 }[t] ?? 180;
    }
    const r = (ang * Math.PI) / 180, dx = Math.sin(r), dy = -Math.cos(r);
    const L = Math.abs(w * dx) + Math.abs(h * dy);
    const g = ctx.createLinearGradient(w / 2 - (dx * L) / 2, h / 2 - (dy * L) / 2, w / 2 + (dx * L) / 2, h / 2 + (dy * L) / 2);
    addStops(g, parseStops(parts, L), L, repeat);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    return;
  }
  // radial: "[circle|ellipse] [at X Y]", sized to the farthest corner (the CSS default)
  let circle = false, cx = w / 2, cy = h / 2;
  if (!/^(rgba?|hsla?|#|transparent)/.test(parts[0])) {
    const shape = parts.shift();
    circle = /\bcircle\b/.test(shape);
    const at = shape.match(/at\s+(\S+)\s+(\S+)/);
    if (at) { cx = len(at[1], w); cy = len(at[2], h); }
  }
  const fx = Math.max(cx, w - cx), fy = Math.max(cy, h - cy);
  const rx = circle ? Math.hypot(fx, fy) : fx * Math.SQRT2, ry = circle ? rx : fy * Math.SQRT2;
  if (rx <= 0 || ry <= 0) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  addStops(g, parseStops(parts, rx), rx, repeat);
  ctx.fillStyle = g;
  const big = Math.max(w, h) * 4 * (rx / ry + 1);
  ctx.fillRect(-big, -big, big * 2, big * 2);
  ctx.restore();
}

// one element's (or pseudo-element's) background, clip-path, opacity, transform and glow, in its own box
function paintBox(ctx, cs, x, y, w, h) {
  if (w <= 0 || h <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  if (cs.transform && cs.transform !== 'none') {
    const m = cs.transform.match(/matrix\(([^)]*)\)/);
    if (m) {
      const [a, b, c, d, e, f] = m[1].split(',').map(parseFloat);
      const [ox, oy] = cs.transformOrigin.split(' ').map((v, i) => len(v, i ? h : w));
      ctx.translate(ox, oy);
      ctx.transform(a, b, c, d, e, f);
      ctx.translate(-ox, -oy);
    }
  }
  ctx.globalAlpha *= parseFloat(cs.opacity || '1');
  const shadow = cs.boxShadow && cs.boxShadow !== 'none' && cs.boxShadow.match(/^((?:rgba?)\([^)]*\)|#\w+)\s+(-?[\d.]+)px\s+(-?[\d.]+)px\s+([\d.]+)px/);
  if (shadow) {
    ctx.save();
    ctx.shadowColor = shadow[1];
    ctx.shadowOffsetX = parseFloat(shadow[2]);
    ctx.shadowOffsetY = parseFloat(shadow[3]);
    ctx.shadowBlur = parseFloat(shadow[4]);
    ctx.fillStyle = shadow[1];
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  const poly = cs.clipPath && cs.clipPath.match(/^polygon\((.*)\)$/);
  if (poly) {
    ctx.beginPath();
    splitTop(poly[1]).forEach((pt, i) => {
      const [px, py] = pt.trim().split(/\s+/);
      ctx[i ? 'lineTo' : 'moveTo'](len(px, w), len(py, h));
    });
    ctx.closePath();
    ctx.clip();
  }
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  const bg = rgba(cs.backgroundColor || 'transparent');
  if (bg[3] > 0) { ctx.fillStyle = css(bg); ctx.fillRect(0, 0, w, h); }
  const imgs = cs.backgroundImage && cs.backgroundImage !== 'none' ? splitTop(cs.backgroundImage) : [];
  const sizes = splitTop(cs.backgroundSize || ''), places = splitTop(cs.backgroundPosition || ''), reps = splitTop(cs.backgroundRepeat || '');
  // the first layer is on top: paint from the last
  for (let i = imgs.length - 1; i >= 0; i--) {
    const sz = (sizes[i] || 'auto').split(/\s+/);
    // gradients have no size of their own: "auto" fills the box
    const tw = sz[0] === 'auto' ? w : len(sz[0], w), th = sz[1] && sz[1] !== 'auto' ? len(sz[1], h) : h;
    if (tw <= 0 || th <= 0) continue;
    const pos = (places[i] || '0% 0%').split(/\s+/);
    const px = pos[0].endsWith('%') ? (w - tw) * (parseFloat(pos[0]) / 100) : parseFloat(pos[0]) || 0;
    const py = (pos[1] || '50%').endsWith('%') ? (h - th) * (parseFloat(pos[1] || '50') / 100) : parseFloat(pos[1]) || 0;
    const rep = (reps[i] || 'repeat').split(/\s+/);
    const [kx, ky] = rep.length > 1 ? rep : rep[0] === 'repeat-x' ? ['repeat', 'no-repeat'] : rep[0] === 'repeat-y' ? ['no-repeat', 'repeat'] : [rep[0], rep[0]];
    const xs = kx !== 'no-repeat' ? starts(px, tw, w) : [px], ys = ky !== 'no-repeat' ? starts(py, th, h) : [py];
    for (const ty of ys) for (const tx of xs) {
      ctx.save();
      ctx.translate(tx, ty);
      fillGradient(ctx, imgs[i], tw, th);
      ctx.restore();
    }
  }
  ctx.restore();
}
// tile origins covering 0..size
function starts(p, t, size) {
  const out = [];
  for (let s = p - Math.ceil(p / t) * t; s < size; s += t) out.push(s);
  return out;
}

// --- painting the cards -------------------------------------------------------------------

function render(art, id, w, h, dpr) {
  const key = `${id} ${w}x${h}@${dpr}`;
  let cv = cache.get(key);
  if (cv) return cv;
  cv = document.createElement('canvas');
  cv.width = Math.round(w * dpr);
  cv.height = Math.round(h * dpr);
  const ctx = cv.getContext('2d');
  ctx.scale(dpr, dpr);
  paintBox(ctx, getComputedStyle(art), 0, 0, w, h);
  for (const pseudo of ['::before', '::after']) {
    const cs = getComputedStyle(art, pseudo);
    if (!cs.content || cs.content === 'none' || cs.display === 'none') continue;
    paintBox(ctx, cs, parseFloat(cs.left) || 0, parseFloat(cs.top) || 0, parseFloat(cs.width) || 0, parseFloat(cs.height) || 0);
  }
  cache.set(key, cv);
  return cv;
}

const MAP_CLASS = /(?:^|\s)c-([\w-]+)/;

// paint the art of every card under root into canvases; the CSS art stays underneath until it's done
export function paintCardArt(root, tries = 0) {
  if (!root) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  let unsized = false;
  for (const art of root.querySelectorAll('.art')) {
    const host = art.closest('[class*="c-"]');
    const m = host && root.contains(host) && host.className.match(MAP_CLASS);
    if (!m || art.querySelector(':scope > .art')) continue;
    const w = art.offsetWidth, h = art.offsetHeight;
    if (!w || !h) { unsized = true; continue; }
    try {
      const src = render(art, m[1], w, h, dpr);
      let cv = art.querySelector(':scope > canvas.artc');
      if (!cv) { cv = document.createElement('canvas'); cv.className = 'artc'; art.prepend(cv); }
      cv.width = src.width;
      cv.height = src.height;
      cv.getContext('2d').drawImage(src, 0, 0);
      art.classList.add('drawn');
    } catch (err) {
      console.warn('card art', err); // the CSS art stays
    }
  }
  // the screen may still be laying out (hidden a frame ago): try again shortly
  if (unsized && tries < 10) requestAnimationFrame(() => paintCardArt(root, tries + 1));
}
