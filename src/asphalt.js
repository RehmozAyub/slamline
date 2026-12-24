// Asphalt road textures, generated on a background worker and cached per road style.
// prewarm() queues every track's road right after startup so loading a track rarely waits; the road
// of a track being loaded goes to the front of the queue.
import * as THREE from 'three';
import { generatePixels } from './asphalt-core.js';

const cache = new Map(); // key -> Promise<{ map, normalMap, roughnessMap }>
const queue = []; // jobs waiting for the worker, which does one at a time: { key, o, size, resolve }
let worker = null, workerFailed = false, busy = null;

function getWorker() {
  if (worker || workerFailed) return worker;
  try {
    worker = new Worker(new URL('./asphalt-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => { const j = busy; busy = null; next(); if (j) j.resolve(e.data); };
    worker.onerror = () => {
      // worker could not start: finish any queued jobs on this thread
      workerFailed = true;
      worker = null;
      for (const j of [busy, ...queue.splice(0)]) if (j) j.resolve(generatePixels(j.o, j.size));
      busy = null;
    };
  } catch {
    workerFailed = true;
  }
  return worker;
}

// hand the worker its next road
function next() {
  if (busy || !worker || !queue.length) return;
  busy = queue.shift();
  worker.postMessage({ id: 0, o: busy.o, size: busy.size });
}

function toTextures({ W, H, albedo, normal, rough }) {
  const tex = (data, srgb) => {
    const t = new THREE.DataTexture(new Uint8Array(data.buffer), W, H, THREE.RGBAFormat);
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  };
  return { map: tex(albedo, true), normalMap: tex(normal, false), roughnessMap: tex(rough, false) };
}

export function getAsphalt(o = {}, size = 'high', first = true) {
  const key = JSON.stringify([o, size]);
  if (cache.has(key)) {
    const i = first ? queue.findIndex((j) => j.key === key) : -1;
    if (i > 0) queue.unshift(...queue.splice(i, 1));
    return cache.get(key);
  }
  const w = getWorker();
  const job = w
    ? new Promise((resolve) => { queue[first ? 'unshift' : 'push']({ key, o, size, resolve }); next(); }).then(toTextures)
    : Promise.resolve().then(() => toTextures(generatePixels(o, size))); // no worker: do it here
  cache.set(key, job);
  return job;
}

// Queue several road styles in the background (fire and forget).
export function prewarm(styles, size) {
  for (const o of styles) getAsphalt(o, size, false);
}
