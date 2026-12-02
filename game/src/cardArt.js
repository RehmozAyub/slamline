// Track-card art on Samsung Internet.
// Some versions and settings of Samsung Internet force their own dark mode even on pages that declare
// themselves dark (index.html's color-scheme), and that dark mode repaints every CSS background with a
// flat dark colour, so the cards' gradient art disappears. Canvas pixels are left alone (the 3D view is
// untouched), so there each card's art is drawn into a canvas from the very same CSS rules (.c-<map> .art).
// Every other browser, the Android app and the desktop app keep the plain CSS.

export const FORCED_DARK_BROWSER = typeof navigator !== 'undefined' && /SamsungBrowser/.test(navigator.userAgent);

let rulesText = null;
const cache = new Map(); // `${id} ${w}x${h}@${dpr}` -> Promise<HTMLImageElement | null>

// The CSS of every map's art (.c-snow .art, .c-snow .art::after, ...)
function artRules() {
  if (rulesText !== null) return rulesText;
  const out = [];
  for (const sheet of document.styleSheets) {
    let rules;
    try { rules = sheet.cssRules; } catch { continue; }
    for (const r of rules) if (r.selectorText && /\.c-[\w-]+/.test(r.selectorText)) out.push(r.cssText);
  }
  rulesText = out.join('\n');
  return rulesText;
}

// The art of one map at one size, as an SVG picture of the CSS (decoded once, drawn into canvases)
function picture(id, w, h, dpr) {
  const key = `${id} ${w}x${h}@${dpr}`;
  if (cache.has(key)) return cache.get(key);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * dpr}" height="${h * dpr}" viewBox="0 0 ${w} ${h}">`
    + `<foreignObject x="0" y="0" width="${w}" height="${h}">`
    + `<div xmlns="http://www.w3.org/1999/xhtml" class="c-${id}" style="position:relative;width:${w}px;height:${h}px;overflow:hidden;margin:0;padding:0">`
    + `<style>${artRules().replace(/&/g, '&amp;').replace(/</g, '&lt;')}</style>`
    + '<div class="art" style="position:absolute;inset:0"></div></div></foreignObject></svg>';
  const p = new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
  cache.set(key, p);
  return p;
}

const mapOf = (el) => {
  const host = el.closest('[class^="c-"], [class*=" c-"]');
  const m = host && host.className.match(/(?:^|\s)c-([\w-]+)/);
  return m ? m[1] : null;
};

// Draw the art of every card under root into canvases (Samsung Internet only)
export function paintCardArt(root, tries = 0) {
  if (!FORCED_DARK_BROWSER || !root) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  let unsized = false;
  for (const art of root.querySelectorAll('.art')) {
    const id = mapOf(art);
    if (!id || !root.contains(art.closest('[class^="c-"], [class*=" c-"]'))) continue;
    const w = Math.round(art.offsetWidth), h = Math.round(art.offsetHeight);
    if (!w || !h) { unsized = true; continue; }
    picture(id, w, h, dpr).then((img) => {
      if (!img || !art.isConnected) return;
      let cv = art.querySelector(':scope > canvas.artc');
      if (!cv) { cv = document.createElement('canvas'); cv.className = 'artc'; art.prepend(cv); }
      cv.width = w * dpr;
      cv.height = h * dpr;
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      art.classList.add('drawn');
    });
  }
  // the screen may still be laying out (hidden a frame ago): try again shortly
  if (unsized && tries < 10) requestAnimationFrame(() => paintCardArt(root, tries + 1));
}
