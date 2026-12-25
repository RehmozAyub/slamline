// What TOY ROOM is made of: its pictures (wallpaper, floorboards, the town rug, quilt, book covers,
// crayon drawings, cardboard) and the shapes of the toys. Metres: 1 cm of a real room is 2 m here.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { rng, colored, merge } from '../scenery.js';
import { markText } from '../textures.js';

export const COL = { red: 0xe23a34, orange: 0xff7a1e, yellow: 0xffc928, green: 0x3fae5a, blue: 0x2f74d0, sky: 0x5cc0ea, purple: 0x8a55c8, pink: 0xf58ab0, white: 0xf6f1e6, cream: 0xf0dfba, wood: 0xc89058, brown: 0x8a5a36, black: 0x24262e };
const HUES = [COL.red, COL.yellow, COL.blue, COL.green, COL.orange, COL.purple];

// --- pictures ------------------------------------------------------------------------------------
function canvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(c, rx = 1, ry = 1) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
const css = (h) => '#' + h.toString(16).padStart(6, '0');
const dot = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 6.29); g.fill(); };
const star = (g, x, y, r, c, n = 5) => { g.fillStyle = c; g.beginPath(); for (let k = 0; k < n * 2; k++) { const a = (k / n) * Math.PI - Math.PI / 2, q = k % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); };

// wallpaper: teal stripes with balloons, clouds and stars (one tile: 200 x 200 m)
export function wallpaper() {
  const S = 1024, [c, g] = canvas(S);
  g.fillStyle = '#5fb4be'; g.fillRect(0, 0, S, S);
  g.fillStyle = '#6bbfc8'; for (let x = 0; x < S; x += 128) g.fillRect(x, 0, 64, S);
  const cloud = (x, y, k) => { for (const [dx, dy, r] of [[-44, 8, 26], [-14, -12, 36], [24, -4, 32], [52, 10, 22], [4, 14, 30]]) dot(g, x + dx * k, y + dy * k, r * k, '#f7f1df'); };
  const balloon = (x, y, a, b) => {
    g.save(); g.beginPath(); g.moveTo(x - 22, y + 84); g.bezierCurveTo(x - 100, y - 10, x - 62, y - 88, x, y - 88); g.bezierCurveTo(x + 62, y - 88, x + 100, y - 10, x + 22, y + 84); g.closePath(); g.clip();
    for (let k = -3; k <= 3; k++) { g.fillStyle = k % 2 ? a : b; g.beginPath(); g.ellipse(x + k * 25, y, 14, 100, 0, 0, 6.29); g.fill(); }
    g.restore();
    g.strokeStyle = '#7a4a2c'; g.lineWidth = 4; g.beginPath(); g.moveTo(x - 18, y + 84); g.lineTo(x - 13, y + 108); g.moveTo(x + 18, y + 84); g.lineTo(x + 13, y + 108); g.stroke();
    g.fillStyle = '#9a6238'; g.beginPath(); g.roundRect(x - 16, y + 106, 32, 24, 5); g.fill();
  };
  balloon(256, 250, '#ef5a46', '#f7f1df'); balloon(768, 762, '#ffc23a', '#ef7a3a');
  cloud(768, 230, 1.25); cloud(256, 790, 1.25); cloud(520, 520, 0.7);
  for (const [x, y, r] of [[512, 90, 24], [60, 470, 20], [960, 500, 24], [500, 960, 20], [70, 60, 16], [1000, 960, 16], [430, 600, 13], [610, 380, 15]]) star(g, x, y, r, '#ffd95a');
  return tex(c);
}

// honey-coloured floorboards, 5 boards across (one tile: 260 m along x, 130 m along z)
export function floorboards(rand) {
  const W = 2048, H = 1024, [c, g] = canvas(W, H), B = 5, bh = H / B;
  for (let b = 0; b < B; b++) {
    const cut = Math.floor((0.12 + ((b * 0.37) % 0.8)) * W);
    for (const [x0, x1] of [[0, cut], [cut, W]]) {
      const l = 0.86 + rand() * 0.24;
      g.fillStyle = `rgb(${214 * l},${160 * l},${102 * l})`; g.fillRect(x0, b * bh, x1 - x0, bh);
      g.save(); g.beginPath(); g.rect(x0, b * bh, x1 - x0, bh); g.clip();
      for (let k = 0; k < 74; k++) { // the grain
        const y = b * bh + rand() * bh, d = 4 + rand() * 12, x = x0 - 50 + rand() * (x1 - x0);
        g.strokeStyle = rand() < 0.7 ? `rgba(112,66,30,${0.07 + rand() * 0.15})` : `rgba(255,222,170,${0.08 + rand() * 0.1})`;
        g.lineWidth = 1 + rand() * 4.5; g.beginPath(); g.moveTo(x, y);
        g.bezierCurveTo(x + 200, y - d, x + 420, y + d, x + 560 + rand() * 500, y); g.stroke();
      }
      if (rand() < 0.75) { const x = x0 + (0.2 + rand() * 0.6) * (x1 - x0), y = b * bh + bh * (0.3 + rand() * 0.4); for (let r = 26; r > 0; r -= 6) { g.fillStyle = `rgba(96,52,22,${0.16 + (26 - r) * 0.008})`; g.beginPath(); g.ellipse(x, y, r * 2.1, r, 0, 0, 6.29); g.fill(); } }
      g.restore();
      g.fillStyle = 'rgba(60,32,14,0.8)'; g.fillRect(x0 - 2, b * bh, 4, bh);
      for (const x of [x0 + 16, x1 - 16]) for (const f of [0.22, 0.78]) dot(g, x, b * bh + bh * f, 4.5, 'rgba(70,40,20,0.75)');
    }
    g.fillStyle = 'rgba(56,30,14,0.85)'; g.fillRect(0, b * bh - 3, W, 6);
    g.fillStyle = 'rgba(255,226,180,0.4)'; g.fillRect(0, b * bh + 3, W, 3);
  }
  return tex(c);
}

// the play rug: a little town seen from above, streets, roofs, a pond, a football pitch
export function townRug(rand) {
  const S = 2048, [c, g] = canvas(S);
  g.fillStyle = '#5da455'; g.fillRect(0, 0, S, S);
  const X = [330, 760, 1300, 1730], Y = [360, 860, 1240, 1700], road = '#56606e';
  g.strokeStyle = '#d8d2c0'; g.lineWidth = 128; const net = () => { for (const x of X) { g.beginPath(); g.moveTo(x, Y[0]); g.lineTo(x, Y[3]); g.stroke(); } for (const y of Y) { g.beginPath(); g.moveTo(X[0], y); g.lineTo(X[3], y); g.stroke(); } };
  g.lineCap = 'round'; net(); g.strokeStyle = road; g.lineWidth = 104; net();
  g.strokeStyle = '#f4f0e0'; g.lineWidth = 7; g.setLineDash([34, 30]); g.lineCap = 'butt'; net(); g.setLineDash([]);
  for (const x of X) for (const y of Y) { g.fillStyle = road; g.fillRect(x - 52, y - 52, 104, 104); }
  for (const [x, y, v] of [[X[1], 610, 1], [X[2], 1480, 1], [1030, Y[1], 0], [560, Y[3], 0], [1510, Y[2], 0]]) for (let k = -3; k <= 3; k++) { g.fillStyle = '#f4f0e0'; if (v) g.fillRect(x + k * 15 - 5, y - 24, 9, 48); else g.fillRect(x - 24, y + k * 15 - 5, 48, 9); }
  // a roundabout with a fountain in the middle of town
  dot(g, X[1], Y[2], 150, '#d8d2c0'); dot(g, X[1], Y[2], 138, road); dot(g, X[1], Y[2], 66, '#d8d2c0'); dot(g, X[1], Y[2], 56, '#7cc46a'); dot(g, X[1], Y[2], 28, '#58b8e8');
  const roof = (x, y, w, h, hue) => { g.fillStyle = 'rgba(30,50,30,0.35)'; g.fillRect(x + 9, y + 10, w, h); g.fillStyle = hue; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(x, y, w, h / 2); g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 4; g.strokeRect(x, y, w, h); g.beginPath(); g.moveTo(x, y + h / 2); g.lineTo(x + w, y + h / 2); g.stroke(); };
  const tree = (x, y, r) => { dot(g, x + 5, y + 6, r, 'rgba(20,50,20,0.35)'); dot(g, x, y, r, '#2f7a3c'); dot(g, x - r * 0.25, y - r * 0.25, r * 0.55, '#4a9a4c'); };
  const roofs = ['#d8483a', '#e88a2a', '#3a78c8', '#c8b03a', '#8a4ab0', '#c85a7a'];
  const blocks = [[400, 430, 290, 360], [830, 430, 400, 360], [1370, 430, 290, 360], [400, 930, 200, 130], [1370, 930, 290, 240], [400, 1330, 260, 300], [960, 1310, 270, 320], [1370, 1310, 290, 320], [930, 930, 300, 240]];
  blocks.forEach(([x, y, w, h], k) => {
    if (k === 1) { // the pond, with a duck
      g.fillStyle = '#e8d8a0'; g.beginPath(); g.ellipse(x + 200, y + 180, 170, 130, 0.3, 0, 6.29); g.fill(); g.fillStyle = '#4fb2e6'; g.beginPath(); g.ellipse(x + 200, y + 180, 152, 113, 0.3, 0, 6.29); g.fill();
      dot(g, x + 190, y + 190, 26, '#ffd23a'); dot(g, x + 214, y + 168, 16, '#ffd23a'); g.fillStyle = '#f08020'; g.fillRect(x + 226, y + 164, 18, 9); return;
    }
    if (k === 7) { // the football pitch
      g.fillStyle = '#4a9648'; g.fillRect(x, y, w, h); g.strokeStyle = '#f4f0e0'; g.lineWidth = 7; g.strokeRect(x + 14, y + 14, w - 28, h - 28); g.beginPath(); g.moveTo(x + 14, y + h / 2); g.lineTo(x + w - 14, y + h / 2); g.stroke(); g.beginPath(); g.arc(x + w / 2, y + h / 2, 42, 0, 6.29); g.stroke(); g.strokeRect(x + 90, y + 14, w - 180, 44); g.strokeRect(x + 90, y + h - 58, w - 180, 44); return;
    }
    if (k === 6) { g.fillStyle = road; g.fillRect(x, y, w, h); dot(g, x + w / 2, y + h / 2, 92, '#f4f0e0'); dot(g, x + w / 2, y + h / 2, 80, road); g.fillStyle = '#f4f0e0'; g.fillRect(x + w / 2 - 40, y + h / 2 - 46, 16, 92); g.fillRect(x + w / 2 + 24, y + h / 2 - 46, 16, 92); g.fillRect(x + w / 2 - 30, y + h / 2 - 8, 60, 16); return; }
    for (let q = 0; q < 4; q++) { const w2 = w * (0.3 + rand() * 0.1), h2 = h * (0.3 + rand() * 0.08); roof(x + (q % 2) * w * 0.54 + 8, y + (q > 1 ? h * 0.54 : 0) + 8, w2, h2, roofs[Math.floor(rand() * 6)]); }
    for (let q = 0; q < 5; q++) tree(x + rand() * w, y + h * 0.47 + rand() * 20, 13 + rand() * 9);
  });
  for (let k = 0; k < 90; k++) { const e = rand() < 0.5, a = 190 + rand() * 1670, b = rand() < 0.5 ? 200 + rand() * 50 : 1800 + rand() * 50; tree(e ? a : b, e ? b : a, 14 + rand() * 12); }
  for (const [w, o, col] of [[90, 45, '#d8483a'], [22, 101, '#f4e8c8'], [26, 125, '#2f6ab8']]) { g.strokeStyle = col; g.lineWidth = w; g.strokeRect(o, o, S - 2 * o, S - 2 * o); } // the woven border
  const img = g.getImageData(0, 0, S, S), d = img.data; // tufts
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (y * S + x) * 4, n = ((x + y) % 4 < 2 ? 7 : -7) + (y % 4 < 2 ? 5 : -5); d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(img, 0, 0);
  return markText(tex(c));
}

// a patchwork quilt (one tile: 8 x 8 patches)
export function quilt(rand) {
  const S = 1024, P = 128, [c, g] = canvas(S), set = ['#e8584a', '#f6ead0', '#3f7fc4', '#ffc648', '#5aa86a', '#f08aa8', '#6a5ab0', '#58b8c8'];
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const a = set[(x * 3 + y * 5 + Math.floor(rand() * 2)) % 8], b = set[(x * 5 + y * 3 + 4) % 8], X = x * P, Y = y * P, k = Math.floor(rand() * 5);
    g.fillStyle = a; g.fillRect(X, Y, P, P);
    g.save(); g.beginPath(); g.rect(X, Y, P, P); g.clip();
    if (k === 0) for (let q = 0; q < 16; q++) dot(g, X + 16 + (q % 4) * 32, Y + 16 + Math.floor(q / 4) * 32, 8, b);
    if (k === 1) for (let q = 0; q < 4; q++) { g.fillStyle = b; g.fillRect(X + q * 32, Y, 14, P); }
    if (k === 2) star(g, X + 64, Y + 66, 46, b);
    if (k === 3) for (let q = 0; q < 16; q++) if ((q + Math.floor(q / 4)) % 2) { g.fillStyle = b; g.fillRect(X + (q % 4) * 32, Y + Math.floor(q / 4) * 32, 32, 32); }
    g.restore();
    g.strokeStyle = 'rgba(60,30,30,0.35)'; g.lineWidth = 5; g.strokeRect(X, Y, P, P);
    g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 3; g.setLineDash([9, 7]); g.strokeRect(X + 9, Y + 9, P - 18, P - 18); g.setLineDash([]);
  }
  return tex(c);
}

// picture books' covers: made-up titles, one bold picture each
const TITLES = [['THE BRAVE', 'LITTLE SPANNER'], ['GOODNIGHT,', 'GEARBOX'], ['COUNT TO', '330 KM/H'], ['THE CAT WHO', 'ATE A RACE'], ['WHO PUT OUT', 'THE MOON?'], ['TEN SMALL', 'TRAFFIC JAMS']];
export function bookCover(k) {
  const W = 512, H = 640, [c, g] = canvas(W, H), bg = ['#2f6ab8', '#3a2f6e', '#e8543a', '#f0a02a', '#1f3a5e', '#3f9a5a'][k % 6], fg = ['#ffd84a', '#f6ead0', '#ffffff', '#5a2a1a', '#ffe27a', '#fff2c0'][k % 6];
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(22, 22, W - 44, H - 44);
  g.fillStyle = fg; g.textAlign = 'center'; g.font = '900 58px "Arial Rounded MT Bold", "Segoe UI", sans-serif';
  TITLES[k % 6].forEach((t, i) => g.fillText(t, W / 2, 108 + i * 66, W - 80));
  const x = W / 2, y = 410;
  if (k % 6 === 0) { g.save(); g.translate(x, y); g.rotate(0.6); g.fillStyle = '#dfe6ee'; g.fillRect(-20, -110, 40, 230); dot(g, 0, -130, 52, '#dfe6ee'); g.fillStyle = bg; g.fillRect(-20, -200, 40, 64); g.restore(); dot(g, x - 12, y - 2, 7, '#222'); dot(g, x + 16, y + 16, 7, '#222'); }
  else if (k % 6 === 1 || k % 6 === 4) { dot(g, x, y, 110, '#ffe27a'); dot(g, x + 46, y - 26, 96, bg); for (const [a, b] of [[110, 270], [400, 300], [420, 520], [96, 540]]) star(g, a, b, 20, '#fff'); }
  else if (k % 6 === 3) { dot(g, x, y + 20, 108, '#3a3036'); for (const s of [-1, 1]) { g.fillStyle = '#3a3036'; g.beginPath(); g.moveTo(x + s * 98, y - 20); g.lineTo(x + s * 92, y - 136); g.lineTo(x + s * 22, y - 74); g.fill(); dot(g, x + s * 40, y, 25, '#d8f04a'); g.fillStyle = '#222'; g.fillRect(x + s * 40 - 5, y - 20, 10, 40); } dot(g, x, y + 44, 12, '#f58ab0'); }
  else { for (let q = 0; q < 3; q++) { const yy = y - 80 + q * 84, xx = x - 40 + q * 40; g.fillStyle = ['#ffc928', '#5cc0ea', '#f58ab0'][q]; g.beginPath(); g.roundRect(xx - 80, yy - 14, 160, 40, 14); g.roundRect(xx - 44, yy - 42, 88, 40, 14); g.fill(); dot(g, xx - 46, yy + 28, 17, '#222'); dot(g, xx + 46, yy + 28, 17, '#222'); } }
  return markText(tex(c));
}

// a child's crayon drawings on white paper: a house, a very big cat, a rocket
export function crayonDrawing(k, rand) {
  const W = 768, H = 544, [c, g] = canvas(W, H);
  g.fillStyle = '#f7f3e8'; g.fillRect(0, 0, W, H); g.lineCap = g.lineJoin = 'round';
  const line = (col, w, pts) => { for (let q = 0; q < 3; q++) { g.strokeStyle = col; g.globalAlpha = 0.6; g.lineWidth = w * (0.6 + rand() * 0.6); g.beginPath(); pts.forEach(([x, y], i) => { const X = x + (rand() - 0.5) * 7, Y = y + (rand() - 0.5) * 7; if (i) g.lineTo(X, Y); else g.moveTo(X, Y); }); g.stroke(); } g.globalAlpha = 1; };
  const ring = (x, y, r, col, w) => line(col, w, Array.from({ length: 19 }, (_, i) => [x + Math.cos(i / 2.86) * r, y + Math.sin(i / 2.86) * r]));
  const fill = (x0, y0, x1, y1, col) => line(col, 13, Array.from({ length: 26 }, (_, i) => [i % 2 ? x1 : x0, y0 + ((y1 - y0) * i) / 25]));
  if (k === 0) {
    fill(250, 250, 500, 440, '#f0a860'); line('#c83a2a', 12, [[230, 250], [375, 120], [520, 250], [230, 250]]); line('#5a3a2a', 10, [[250, 250], [250, 440], [500, 440], [500, 250]]);
    fill(340, 340, 400, 438, '#2f6ab8'); ring(660, 96, 50, '#ffb81e', 13); for (let a = 0; a < 8; a++) line('#ffb81e', 9, [[660 + Math.cos(a * 0.785) * 66, 96 + Math.sin(a * 0.785) * 66], [660 + Math.cos(a * 0.785) * 96, 96 + Math.sin(a * 0.785) * 96]]);
    line('#3f9a4a', 18, Array.from({ length: 24 }, (_, i) => [20 + i * 32, 452 + (i % 2) * 26])); ring(130, 300, 40, '#3f9a4a', 16); line('#7a4a2a', 14, [[130, 340], [130, 440]]);
  } else if (k === 1) {
    ring(384, 300, 150, '#5a5a66', 13); for (const s of [-1, 1]) { line('#5a5a66', 13, [[384 + s * 134, 224], [384 + s * 126, 92], [384 + s * 52, 160]]); ring(384 + s * 58, 270, 27, '#4aa83a', 13); for (const d of [-14, 6, 26]) line('#5a5a66', 5, [[384 + s * 44, 345 + d * 0.5], [384 + s * 220, 330 + d * 2]]); }
    line('#f0608a', 15, [[366, 328], [402, 328], [384, 346], [366, 328]]); line('#5a5a66', 9, [[384, 346], [350, 374], [326, 362]]); line('#5a5a66', 9, [[384, 346], [418, 374], [442, 362]]);
    g.fillStyle = '#d8402a'; g.font = '900 60px "Comic Sans MS", "Segoe Print", cursive'; g.fillText('MISTER PAWS', 176, 520);
  } else {
    fill(330, 170, 440, 380, '#d8402a'); line('#3a4a6a', 11, [[330, 380], [330, 170], [385, 60], [440, 170], [440, 380], [330, 380]]); ring(385, 220, 26, '#3a8ad8', 11); for (const s of [-1, 1]) line('#3a8ad8', 14, [[385 + s * 55, 300], [385 + s * 112, 402], [385 + s * 55, 380]]);
    for (const [x, col] of [[350, '#ffb81e'], [385, '#ff7a1e'], [420, '#ffb81e']]) line(col, 14, [[x, 396], [x + 6, 440], [x - 6, 470], [x, 520]]); for (const [x, y] of [[120, 110], [620, 150], [660, 400], [150, 380]]) star(g, x, y, 27, '#ffc21e');
  }
  return markText(tex(c));
}

// cardboard inside a box: paper ribs, a fold, air holes that let the light in (one tile: 8 x 8 m)
export function cardboard() {
  const S = 512, [c, g] = canvas(S), [e, h] = canvas(S);
  g.fillStyle = '#b98a58'; g.fillRect(0, 0, S, S); h.fillStyle = '#000'; h.fillRect(0, 0, S, S);
  for (let x = 0; x < S; x += 16) { g.fillStyle = x % 32 ? 'rgba(255,226,180,0.13)' : 'rgba(80,46,18,0.13)'; g.fillRect(x, 0, 8, S); }
  g.fillStyle = 'rgba(70,40,16,0.4)'; g.fillRect(0, 0, S, 5);
  for (const k of [g, h]) { k.fillStyle = '#ffe9b8'; k.beginPath(); k.arc(256, 256, 42, 0, 6.29); k.fill(); }
  g.strokeStyle = '#7a5026'; g.lineWidth = 7; g.beginPath(); g.arc(256, 256, 46, 0, 6.29); g.stroke();
  return { map: tex(c), emissive: tex(e) };
}
// what is printed on the outside of that box
export function boxPrint(text) {
  const [c, g] = canvas(512, 256);
  g.fillStyle = '#c0905c'; g.fillRect(0, 0, 512, 256); g.fillStyle = '#5a3416'; g.textAlign = 'center'; g.font = '900 74px "Segoe UI", sans-serif';
  text.forEach((t, i) => g.fillText(t, 256, 108 + i * 84, 380));
  for (const x of [52, 460]) { g.beginPath(); g.moveTo(x, 34); g.lineTo(x + 36, 96); g.lineTo(x + 12, 96); g.lineTo(x + 12, 216); g.lineTo(x - 12, 216); g.lineTo(x - 12, 96); g.lineTo(x - 36, 96); g.fill(); }
  return markText(tex(c));
}

// the doll's house cut open: three floors of rooms, and the same rooms with their lamps on
export function dollRooms() {
  const W = 1024, H = 768, [c, g] = canvas(W, H), [e, h] = canvas(W, H);
  h.fillStyle = '#000'; h.fillRect(0, 0, W, H);
  const papers = ['#f4c8d0', '#c8e0f0', '#f6e6a8', '#d0ecc8', '#e6d0f0', '#f8d8b0', '#c0e4dc', '#f0b8a0', '#e8e4d4'];
  for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) {
    const x = q * 341, y = r * 256, k = r * 3 + q;
    g.fillStyle = papers[k]; g.fillRect(x, y, 341, 256);
    g.fillStyle = 'rgba(255,255,255,0.35)'; for (let s = 0; s < 341; s += 34) g.fillRect(x + s, y, 12, 256);
    g.fillStyle = '#9a6a3e'; g.fillRect(x, y + 228, 341, 28);
    const box = (bx, by, w, hh, col) => { g.fillStyle = col; g.beginPath(); g.roundRect(x + bx, y + by, w, hh, 8); g.fill(); };
    if (k === 0) { box(40, 168, 200, 60, '#c84a5a'); box(40, 120, 26, 108, '#7a3a2a'); box(66, 150, 54, 28, '#fff'); }
    if (k === 1) { box(110, 120, 120, 108, '#e8f0f4'); box(130, 80, 80, 40, '#8ac4e0'); }
    if (k === 2) { box(60, 90, 90, 138, '#8a5a36'); box(190, 178, 110, 50, '#5a8ac8'); }
    if (k === 3) { box(50, 160, 220, 40, '#a8683a'); box(70, 200, 16, 30, '#a8683a'); box(236, 200, 16, 30, '#a8683a'); box(110, 124, 20, 36, '#e04a3a'); }
    if (k === 4) { box(30, 150, 270, 78, '#3f8a7a'); box(30, 110, 270, 50, '#4a9a8a'); }
    if (k === 5) { box(40, 70, 130, 158, '#6a4a30'); for (let s = 0; s < 3; s++) for (let b = 0; b < 7; b++) box(50 + b * 16, 80 + s * 50, 12, 40, css(HUES[(b + s) % 6])); }
    if (k === 6) { box(40, 100, 90, 128, '#e8e4dc'); box(150, 140, 150, 88, '#c84a3a'); }
    if (k === 7) { box(110, 70, 120, 158, '#c83a34'); dot(g, x + 208, y + 160, 7, '#ffd84a'); }
    if (k === 8) { box(60, 130, 220, 98, '#4a6ab0'); dot(g, x + 110, y + 220, 20, '#222'); dot(g, x + 230, y + 220, 20, '#222'); }
    dot(g, x + 170, y + 34, 20, '#fff4c8');
    const glow = h.createRadialGradient(x + 170, y + 40, 8, x + 170, y + 90, 210);
    glow.addColorStop(0, '#fff0c0'); glow.addColorStop(0.35, '#d89048'); glow.addColorStop(1, '#4a2408');
    h.fillStyle = glow; h.fillRect(x + 6, y + 6, 329, 244);
  }
  return { map: tex(c), emissive: tex(e) };
}

// the cat's eye: a green iris with a slit; `wide`: the big black pupils of a cat on the hunt
export function eyeTexture(wide = false) {
  const S = 256, [c, g] = canvas(S);
  const gr = g.createRadialGradient(128, 128, 10, 128, 128, 126);
  gr.addColorStop(0, '#f4ff7a'); gr.addColorStop(0.6, '#b8e03a'); gr.addColorStop(0.9, '#4a8a2a'); gr.addColorStop(1, '#1c3a18');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  g.fillStyle = '#0a0c08'; g.beginPath(); g.ellipse(128, 128, wide ? 58 : 17, 92, 0, 0, 6.29); g.fill();
  dot(g, 98, 88, 17, '#fff');
  return tex(c);
}

// four wooden letters to a side of an alphabet block (atlas 4 x 4)
export function letters() {
  const S = 512, [c, g] = canvas(S), L = 'ABCDEFGHJKLMRSTZ';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 88px "Arial Rounded MT Bold", "Segoe UI", sans-serif';
  for (let k = 0; k < 16; k++) { const x = (k % 4) * 128, y = Math.floor(k / 4) * 128, h = css(HUES[k % 6]); g.fillStyle = h; g.fillRect(x, y, 128, 128); g.fillStyle = '#f2dcb0'; g.fillRect(x + 13, y + 13, 102, 102); g.fillStyle = h; g.fillText(L[k], x + 64, y + 70); }
  return markText(tex(c));
}

// --- shapes --------------------------------------------------------------------------------------
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
// a painted part, turned and moved into place
export const part = (geo, hex, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, top = null) => {
  if (rx) geo.rotateX(rx); if (ry) geo.rotateY(ry); if (rz) geo.rotateZ(rz);
  return colored(geo.translate(x, y, z), hex, top);
};
export const rbox = (w, h, d, r = 1, seg = 2) => new RoundedBoxGeometry(w, h, d, seg, r);
export const ball = (r, sx = 1, sy = 1, sz = 1, w = 18, h = 12) => new THREE.SphereGeometry(r, w, h).scale(sx, sy, sz);
export const rod = (r0, r1, h, n = 12) => new THREE.CylinderGeometry(r1, r0, h, n); // r0: at the foot
// a rod from a to b
export function limb(a, b, r, hex, n = 10) {
  const d = V3(...b).sub(V3(...a)), g = new THREE.CapsuleGeometry(r, d.length(), 4, n);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d.clone().normalize()));
  return colored(g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), hex);
}

// a studded building block, nx x nz studs (6 m apart); white, painted per instance
export const BRICK = { p: 6, h: 7.2 };
export function brick(nx, nz) {
  const { p, h } = BRICK, w = [part(rbox(nx * p - 0.15, h - 0.1, nz * p - 0.15, 0.35, 1), 0xffffff, 0, h / 2, 0)];
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) w.push(part(new THREE.CylinderGeometry(1.75, 1.85, 1.4, 12), 0xffffff, (i - (nx - 1) / 2) * p, h + 0.6, (k - (nz - 1) / 2) * p));
  return merge(w);
}

// lying along +z, 34 m long, painted per instance (the paper sleeve stays pale)
export function crayon() {
  const c = 0xffffff, d = 0xd8d8d8;
  return merge([part(rod(2, 2, 25, 14), c, 0, 2, 0, Math.PI / 2), part(rod(1.7, 1.7, 30, 14), d, 0, 2, 0.6, Math.PI / 2), part(rod(1.7, 0.7, 4, 14), c, 0, 2, 17.4, Math.PI / 2),
    ...[-10.5, 10.5].map((z) => part(rod(2.05, 2.05, 1, 14), 0x303038, 0, 2, z, Math.PI / 2))]);
}
export function pencil(hex) {
  return merge([part(rod(1.7, 1.7, 44, 6), hex, 0, 1.6, 0, Math.PI / 2), part(rod(1.7, 0.35, 5, 6), 0xecc890, 0, 1.6, 24.4, Math.PI / 2), part(rod(0.42, 0.05, 1.4, 6), 0x2a2a30, 0, 1.6, 27.3, Math.PI / 2),
    part(rod(1.8, 1.8, 3, 12), 0xc8ccd4, 0, 1.6, -23.4, Math.PI / 2), part(rod(1.7, 1.7, 3, 12), 0xf08a9a, 0, 1.6, -26.2, Math.PI / 2)]);
}

// a book lying flat: covers, a rounded spine along -x, pale pages; w x d, h thick, base at y = 0
export function book(w, h, d, hex) {
  const t = Math.min(0.7, h * 0.14);
  return merge([part(new THREE.BoxGeometry(w, t, d), hex, 0, t / 2, 0), part(new THREE.BoxGeometry(w, t, d), hex, 0, h - t / 2, 0),
    part(new THREE.CylinderGeometry(h / 2, h / 2, d, 10, 1, false, Math.PI, Math.PI), hex, -w / 2, h / 2, 0, Math.PI / 2, 0, 0),
    part(new THREE.BoxGeometry(w - 1.4, h - 2 * t, d - 2), 0xf3ead2, -0.4, h / 2, 0)]);
}

// a teddy sitting, about 130 m tall, facing +z; { body, head (its neck at the origin), arm }
export function teddy(fur = 0xb4783c, pale = 0xe8c48c) {
  const D = 0x2a2024;
  const body = merge([
    part(ball(33, 1, 1.12, 0.92, 26, 18), fur, 0, 38, 0), part(ball(22, 1, 1.15, 0.6, 20, 14), pale, 0, 36, 17),
    ...[-1, 1].flatMap((s) => [limb([s * 20, 14, 8], [s * 32, 13, 44], 13, fur, 14), part(ball(13.5, 1, 1, 0.5), pale, s * 33, 15, 57)]),
    limb([-28, 58, 4], [-46, 30, 20], 10, fur, 14),
    part(new THREE.TorusGeometry(20, 4.5, 8, 24), COL.red, 0, 74, 2, Math.PI / 2), part(ball(9, 1.3, 0.8, 0.5), COL.red, -11, 71, 22, 0, 0, 0.4), part(ball(9, 1.3, 0.8, 0.5), COL.red, 11, 71, 22, 0, 0, -0.4), part(ball(4.5), 0xb02a28, 0, 71, 25),
  ]);
  const head = merge([
    part(ball(27, 1.06, 0.98, 0.95, 26, 18), fur, 0, 22, 0), part(ball(13, 1.15, 0.85, 0.8, 18, 12), pale, 0, 14, 21), part(ball(4.6, 1.3, 0.9, 0.8), D, 0, 19, 32),
    part(new THREE.TorusGeometry(5, 0.7, 6, 14, Math.PI), D, 0, 14.5, 31, 0, 0, Math.PI),
    ...[-1, 1].flatMap((s) => [part(ball(3.4), D, s * 10.5, 27, 23.5), part(ball(1), 0xffffff, s * 10.5 + 1, 28.4, 26.4), part(ball(11, 1, 1, 0.55), fur, s * 21, 42, -2), part(ball(7, 1, 1, 0.5), pale, s * 21, 42, 2)]),
  ]);
  return { body, head, arm: merge([limb([0, 0, 0], [22, 24, 6], 10, fur, 14), part(ball(9, 1, 1, 0.45), pale, 24, 27, 14)]) };
}

// a floppy plush rabbit, sitting, 90 m with its ears
export function rabbit(fur = 0xf0b8c4) {
  const w = 0xfff4ee, D = 0x2a2024;
  return merge([part(ball(20, 1, 1.15, 0.9, 20, 14), fur, 0, 22, 0), part(ball(13, 1, 1.1, 0.5), w, 0, 22, 10), part(ball(16, 1.05, 0.95, 0.95, 20, 14), fur, 0, 52, 2), part(ball(8, 1.2, 0.8, 0.7), w, 0, 47, 14), part(ball(2.4, 1.2, 0.8, 0.8), COL.pink, 0, 50, 20.5),
    ...[-1, 1].flatMap((s) => [part(ball(2.3), D, s * 6.6, 56, 15.8), limb([s * 7, 64, 0], [s * 11, 88, -4], 5, fur), limb([s * 7.4, 68, 3], [s * 10.6, 85, -0.6], 2.8, COL.pink), limb([s * 11, 8, 6], [s * 16, 7, 26], 7, fur), limb([s * 17, 34, 4], [s * 21, 18, 16], 6, fur)])]);
}

// the wind-up robot: feet are separate (they walk), the key turns; feet stand at y = 0, x = +-side
export function robot(side, legH) {
  const T = COL, y0 = legH - 3, W = side * 2 + 8;
  const body = merge([
    part(rbox(W, 5, 17, 1.6), 0x4a5262, 0, y0 + 2, 0), part(rbox(W - 7, 25, 18, 2.6), T.red, 0, y0 + 16, 0), part(rbox(W - 17, 15, 2, 0.8), T.cream, 0, y0 + 17, 9.4),
    ...[-1, 0, 1].map((k) => part(new THREE.CylinderGeometry(2.6, 2.6, 1.2, 18), [T.yellow, T.blue, T.green][k + 1], k * 8, y0 + 20, 10.6, Math.PI / 2)), ...[-2, -1, 0, 1, 2].map((k) => part(rbox(2.6, 3.6, 1.2, 0.4, 1), 0x4a5262, k * 4.4, y0 + 13, 10.6)),
    ...[-1, 1].flatMap((s) => [part(ball(5.4), 0x9aa2b0, s * (W / 2 - 1), y0 + 23, 0), limb([s * (W / 2 + 1), y0 + 21, 0], [s * (W / 2 + 5), y0 + 4, 5], 2.9, 0x9aa2b0), part(rbox(6.4, 6.4, 6.4, 1.4), T.yellow, s * (W / 2 + 5.6), y0, 7)]),
    part(rod(4.6, 4.6, 5), 0x9aa2b0, 0, y0 + 30, 0),
  ]);
  const head = merge([part(rbox(22, 15, 15, 2.6), T.blue, 0, 8, 0), part(rbox(16, 3, 1.4, 0.5), 0x2a303c, 0, 3.6, 7.6), ...[-2, -1, 0, 1, 2].map((k) => part(rbox(1.7, 2.6, 1.7, 0.3, 1), T.cream, k * 3, 3.6, 7.8)),
    ...[-1, 1].flatMap((s) => [part(rod(3.1, 3.1, 1.6, 18), T.cream, s * 5.4, 10.4, 7.8, Math.PI / 2), part(rod(2, 2, 3.4), T.yellow, s * 12, 8, 0, 0, 0, Math.PI / 2)]), part(rod(0.6, 0.6, 7, 6), 0x9aa2b0, 0, 18, 0)]);
  const eyes = merge([-1, 1].map((s) => part(ball(2.5, 1, 1, 0.6), 0xffffff, s * 5.4, 10.4, 8.8)).concat(part(ball(1.7), 0xffffff, 0, 22.4, 0)));
  const leg = merge([part(rbox(8, legH - 6, 10, 1.6), 0x9aa2b0, 0, legH / 2 + 1.5, 0), part(rbox(9, 6.4, 19, 1.8), T.yellow, 0, 3.2, 3), part(rbox(8.6, 2.4, 10.6, 0.6, 1), T.red, 0, legH * 0.55, 0)]);
  const key = merge([part(rod(1, 1, 8, 8), 0xd8b04a, 0, 0, -4, Math.PI / 2), ...[-1, 1].map((s) => part(new THREE.TorusGeometry(4, 1.2, 8, 16), 0xd8b04a, s * 5, 0, -8.6))]);
  return { body, head, eyes, leg, key, neck: y0 + 32, back: y0 + 17 };
}

// a tin drummer, 46 m tall, facing +z; its arms swing about the shoulders
export function drummer() {
  const R = COL.red, B = 0x2a3a6a, G = 0xe8b83a, F = 0xf4c8a0;
  const body = merge([part(rod(12, 12, 2.4, 24), COL.green, 0, 1.2, 0), ...[-1, 1].flatMap((s) => [part(rod(3.2, 3.4, 14), B, s * 4, 9.4, 0), part(rbox(5, 3, 8, 1.2, 1), 0x20222a, s * 4, 3.6, 1.4), part(rod(2.4, 2.4, 1.4, 14), G, s * 7.6, 28.6, 0)]),
    part(rod(6.6, 7.6, 14, 18), R, 0, 22.6, 0), part(rod(7, 7, 2), 0xf6f1e6, 0, 16.6, 0), ...[0, 1, 2].map((k) => part(ball(0.9), G, 0, 20 + k * 3.4, 7.3)), part(ball(5.6, 1, 1.05, 1), F, 0, 34.6, 0), part(ball(1.1), 0xe89080, 0, 34, 5.6),
    ...[-1, 1].flatMap((s) => [part(ball(0.8), 0x20222a, s * 2.1, 36, 5), part(ball(1.2, 1, 1, 0.4), 0xf08a80, s * 3.4, 33.4, 4.5)]), part(rod(5.6, 6.6, 9.5, 18), B, 0, 42, 0), part(rod(6.8, 6.8, 1.2, 18), G, 0, 37.8, 0), part(ball(1.6), G, 0, 41.6, 6.4), part(ball(2.4, 1, 1.4, 1), R, 0, 48.4, 0)]);
  const drum = merge([part(rod(7.4, 7.4, 8, 22), COL.blue, 0, 0, 0), ...[-3.7, 3.7].map((y) => part(rod(7.8, 7.8, 1, 22), G, 0, y, 0)), part(rod(7, 7, 0.5, 22), 0xf6f1e6, 0, 4.2, 0), ...Array.from({ length: 9 }, (_, k) => limb([Math.cos(k * 0.698) * 7.5, -3.4, Math.sin(k * 0.698) * 7.5], [Math.cos(k * 0.698 + 0.35) * 7.5, 3.4, Math.sin(k * 0.698 + 0.35) * 7.5], 0.3, 0xf6f1e6, 5))]);
  const arm = merge([limb([0, 0, 0], [0, -6, 7], 2.1, R), part(ball(2.3), F, 0, -6.6, 9), limb([0, -6, 9], [0, -3.4, 19], 0.6, 0xc89058, 6), part(ball(1.4), 0xf2dcb0, 0, -3.2, 20)]);
  return { body, drum, arm };
}

// the toy train, noses along +z: [engine, wagon with blocks, coach]
export function trainGeos() {
  const w = (z) => [-1, 1].map((s) => part(new THREE.CylinderGeometry(1.7, 1.7, 1, 16), COL.yellow, s * 2.5, 1.7, z, 0, 0, Math.PI / 2));
  const base = (len, hex) => [part(rbox(5, 1.8, len, 0.6, 1), hex, 0, 2.8, 0)];
  const loco = merge([...base(17, COL.black), part(rod(2.7, 2.7, 10.4, 20), COL.red, 0, 6.2, 2.4, Math.PI / 2), part(rod(2.9, 2.9, 1.2, 20), 0xe8b83a, 0, 6.2, 7.4, Math.PI / 2), part(rod(2, 2, 0.6, 18), COL.black, 0, 6.2, 8.2, Math.PI / 2), part(rod(0.9, 1.6, 4.4), COL.black, 0, 10.4, 5), part(rod(1.8, 1.8, 0.8), 0xe8b83a, 0, 12.6, 5), part(ball(1.5, 1, 1.1, 1), 0xe8b83a, 0, 9.2, 0.6),
    part(rbox(5.6, 8, 6, 0.7), COL.blue, 0, 7.4, -5.4), part(rbox(6.6, 1, 7.4, 0.4, 1), COL.yellow, 0, 11.8, -5.4), ...[-1, 1].map((s) => part(new THREE.BoxGeometry(0.3, 2.8, 3), 0xbfe8ff, s * 2.8, 8.8, -5.4)), part(new THREE.ConeGeometry(3.2, 2.6, 4), COL.yellow, 0, 2, 9, Math.PI / 2, 0, Math.PI / 4), ...[-5.4, -0.6, 4.2].flatMap(w)]);
  const wagon = merge([...base(13, COL.green), ...[-1, 1].map((s) => part(rbox(0.8, 3.4, 13, 0.3, 1), COL.green, s * 2.5, 5, 0)), ...[-1, 1].map((s) => part(rbox(5, 3.4, 0.8, 0.3, 1), COL.green, 0, 5, s * 6.1)), part(rbox(3.6, 4, 4, 0.4, 1), COL.yellow, 0, 6.2, -3.4, 0, 0.15), part(rbox(3.4, 3.4, 3.4, 0.4, 1), COL.purple, 0, 6, 1.2, 0, -0.2), part(ball(1.9), COL.orange, 0, 6.8, 4.4), ...[-4, 4].flatMap(w)]);
  const coach = merge([...base(13, COL.black), part(rbox(5.4, 6, 12.6, 0.8), COL.orange, 0, 6.4, 0), part(rbox(6, 1.2, 13.4, 0.5, 1), COL.cream, 0, 9.8, 0), ...[-1, 1].flatMap((s) => [-4, 0, 4].map((z) => part(new THREE.BoxGeometry(0.3, 2.6, 2.6), 0xbfe8ff, s * 2.7, 7.2, z))), ...[-4, 4].flatMap(w)]);
  return [loco, wagon, coach];
}

// a wooden toy plane, nose along +z, 26 m across; its propeller apart
export function plane() {
  return { body: merge([part(ball(3, 1, 1, 3.6, 16, 12), COL.red, 0, 0, 0), part(rbox(26, 0.9, 5.4, 0.4, 1), COL.yellow, 0, 3.6, 2), part(rbox(24, 0.8, 5, 0.4, 1), COL.yellow, 0, -1, 2), ...[-1, 1].flatMap((s) => [limb([s * 8, -0.8, 3], [s * 8, 3.4, 3], 0.25, COL.wood, 6), part(rod(1.4, 1.4, 0.8, 14), COL.black, s * 2.6, -4.4, 3, 0, 0, Math.PI / 2), limb([s * 1.4, -2, 3], [s * 2.6, -4.4, 3], 0.3, COL.wood, 6)]), part(rbox(9, 0.7, 3.4, 0.3, 1), COL.yellow, 0, 0.6, -9.6), part(rbox(0.7, 5, 3.4, 0.3, 1), COL.blue, 0, 2.6, -9.6), part(ball(1.6), 0xf4c8a0, 0, 3, -2), part(ball(1.7, 1, 0.8, 1), COL.brown, 0, 3.8, -2.2)]), prop: merge([part(rbox(9, 1, 0.4, 0.2, 1), COL.wood, 0, 0, 0), part(ball(1), COL.blue, 0, 0, 0)]) };
}

// a turned spinning top standing on its point, 34 m across
export function spinningTop() {
  const prof = [[0.2, 0], [1.4, 1.6], [6, 8], [14.6, 15], [17, 18.6], [16.4, 22], [9, 26], [3, 27.6], [1.5, 29], [1.5, 40], [3, 41], [3, 43], [0, 44]].map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.LatheGeometry(prof, 36).toNonIndexed(), p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i += 3) {
    const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, a = Math.atan2(p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2), p.getX(i) + p.getX(i + 1) + p.getX(i + 2));
    c.set(y > 28 ? COL.wood : y > 21 ? HUES[Math.floor((a / Math.PI + 1) * 6) % 6] : y > 15 ? COL.yellow : y > 8 ? COL.red : COL.blue);
    for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], (i + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// a beach ball of six panels
export function beachBall(r) {
  const g = new THREE.SphereGeometry(r, 36, 20).toNonIndexed(), p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color(), set = [COL.red, COL.white, COL.blue, COL.white, COL.yellow, COL.white];
  for (let i = 0; i < p.count; i += 3) {
    const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, a = Math.atan2(p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2), p.getX(i) + p.getX(i + 1) + p.getX(i + 2));
    c.set(Math.abs(y) > r * 0.96 ? COL.white : set[Math.floor((a / Math.PI + 1) * 3) % 6]);
    for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], (i + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// the audience: peg people and rubber ducks, painted per instance where they are white
export const pegDoll = () => merge([part(rod(1.7, 1.2, 4.6, 12), 0xffffff, 0, 2.3, 0), part(ball(1.45, 1, 1, 1, 12, 8), 0xf4cfa4, 0, 5.6, 0), part(ball(1.52, 1, 0.62, 1, 12, 6), 0x6a4226, 0, 6.2, -0.1), ...[-0.5, 0.5].map((x) => part(ball(0.2, 1, 1, 1, 6, 4), 0x222222, x, 5.7, 1.4))]);
export const duck = () => merge([part(ball(2.6, 1, 0.8, 1.25, 14, 10), 0xffcf2a, 0, 2, 0), part(ball(1.7, 1, 1, 1, 12, 8), 0xffcf2a, 0, 4.9, 1.6), part(ball(0.9, 1.3, 0.45, 1.2, 8, 6), 0xf07a1e, 0, 4.6, 3.3), part(new THREE.ConeGeometry(1.2, 2, 8), 0xffcf2a, 0, 3, -3.2, -0.9), ...[-0.8, 0.8].map((x) => part(ball(0.26, 1, 1, 1, 6, 4), 0x222222, x, 5.4, 2.9))]);
