// VERSION X.Y IS OUT: comparing versions, what counts as an update, the exe's download and swap,
// and the version.json a release writes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import * as web from '../game/src/updates.js';
import { VERSION, LINE } from '../game/src/version.js';
import { exeInfo, exeUrl, makeManifest, assetProblem } from '../tools/update-manifest.mjs';

const updater = createRequire(import.meta.url)('../electron/updater.cjs');
const REPO = 'RehmozAyub/slamline';
const tmp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'slamline-test-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };

test('versions compare as numbers, in the game and in the exe', () => {
  for (const newer of [web.newer, updater.newer]) {
    for (const [a, b] of [['2.10', '2.9'], ['3.0', '2.99'], ['2.28', '2.27'], ['10.0', '9.9']]) {
      assert.equal(newer(a, b), true, `${a} > ${b}`);
      assert.equal(newer(b, a), false, `${b} > ${a}`);
    }
    assert.equal(newer('2.27', '2.27'), false);
  }
});

test('only a proper newer version is worth a prompt', () => {
  assert.deepEqual(web.usable({ version: '2.10', line: 'New' }, '2.9'), { version: '2.10', line: 'New' });
  assert.deepEqual(web.usable({ version: '2.10' }, '2.9'), { version: '2.10', line: '' });
  for (const v of [null, undefined, {}, { version: '2.9' }, { version: '2.8' }, { version: 'undefined' }, { version: '3.0<b>' }, { version: 3 }]) assert.equal(web.usable(v, '2.9'), null);
});

test('the exe takes a version.json from the release script, and nothing that differs from it', () => {
  const info = { size: 98765432, sha256: 'ab'.repeat(32) };
  const good = () => makeManifest(REPO, '2.28', 'What is new', info);
  assert.deepEqual(updater.checkManifest(good(), '2.27'), { version: '2.28', line: 'What is new', url: exeUrl(REPO, '2.28'), ...info });
  assert.equal(updater.checkManifest(good(), '2.28'), null, 'same version');
  assert.equal(updater.checkManifest(good(), '2.100'), null, 'older version');
  const bad = (what, change) => { const m = good(); change(m); assert.equal(updater.checkManifest(m, '2.27'), null, what); };
  bad('http', (m) => { m.exe.url = m.exe.url.replace('https', 'http'); });
  bad('another repository', (m) => { m.exe.url = m.exe.url.replace('RehmozAyub', 'someone'); });
  bad('another host', (m) => { m.exe.url = 'https://github.com.example.org/RehmozAyub/slamline/releases/download/v2.28/Slamline.exe'; });
  bad('a path that climbs out', (m) => { m.exe.url = `${updater.RELEASES}../../../../x/y/releases/download/v2.28/Slamline.exe`; });
  bad('another version\'s exe', (m) => { m.exe.url = exeUrl(REPO, '2.20'); });
  bad('no hash', (m) => { delete m.exe.sha256; });
  bad('a short hash', (m) => { m.exe.sha256 = 'abc'; });
  bad('no size', (m) => { m.exe.size = '98765432'; });
  bad('a huge size', (m) => { m.exe.size = 5e9; });
  bad('no exe', (m) => { delete m.exe; });
  bad('a version that is no number', (m) => { m.version = '2.28-beta'; });
  for (const m of [null, 'x', 7, []]) assert.equal(updater.checkManifest(m, '2.27'), null);
});

test('the download is kept only if size and hash are right', async (t) => {
  const file = path.join(tmp(t), 'x.part'), data = Buffer.alloc(300000, 'slam');
  const up = { url: 'https://x/', size: data.length, sha256: createHash('sha256').update(data).digest('hex') };
  const get = (body, status = 200) => async () => new Response(body, { status });
  const run = (fetch, u = up, signal = new AbortController().signal) => updater.download(fetch, u, file, signal, () => {});
  await run(get(data));
  assert.ok(fs.readFileSync(file).equals(data));
  await assert.rejects(run(get(data), { ...up, sha256: '0'.repeat(64) }), { code: 'damaged' });
  await assert.rejects(run(get(Buffer.concat([data, data]))), { code: 'damaged' });
  await assert.rejects(run(get(data.subarray(0, 1000))), { code: 'offline' });
  await assert.rejects(run(get('gone', 404)), { code: 'offline' });
  await assert.rejects(run(async () => { throw new TypeError('net::ERR_INTERNET_DISCONNECTED'); }), { code: 'offline' });
  const stop = new AbortController();
  const slow = async (url, { signal }) => new Response(new ReadableStream({ start(c) { c.enqueue(data.subarray(0, 10)); signal.addEventListener('abort', () => c.error(new Error('aborted'))); } }));
  setTimeout(() => stop.abort(), 50);
  await assert.rejects(run(slow, up, stop.signal), { code: 'cancelled' });
});

test('the new exe takes the old one\'s place, and the next start clears it away', async (t) => {
  const dir = tmp(t), old = path.join(dir, 'Slamline.exe'), next = updater.nextName(old);
  assert.equal(path.basename(next), 'Slamline.new.exe');
  assert.equal(updater.swapTarget(next), old);
  assert.equal(updater.swapTarget(old), null);
  fs.writeFileSync(old, 'old');
  fs.writeFileSync(next, 'newer');
  assert.equal(await updater.finish(old), null); // the old one starts with a newer one waiting: it stays
  assert.deepEqual(fs.readdirSync(dir).sort(), ['Slamline.exe', 'Slamline.new.exe']);
  assert.equal(await updater.finish(next), null);
  assert.equal(fs.readFileSync(old, 'utf8'), 'newer');
  await updater.finish(old);
  assert.deepEqual(fs.readdirSync(dir), ['Slamline.exe']);
  // the old one can't be replaced: it stays as it was, and the player hears which file to use
  fs.rmSync(old); fs.mkdirSync(old); fs.writeFileSync(path.join(old, 'x'), '');
  fs.writeFileSync(next, 'newer');
  assert.equal(await updater.finish(next, 1), 'Slamline.new.exe');
  assert.deepEqual(fs.readdirSync(dir).sort(), ['Slamline.exe', 'Slamline.new.exe']);
});

test('a new exe that Windows will not run is noticed, and nothing is left waiting for it', async (t) => {
  const file = path.join(tmp(t), 'Slamline.new.exe');
  fs.writeFileSync(file, 'not a program');
  await assert.rejects(updater.handOver(file), { code: 'start' });
  assert.equal(fs.existsSync(path.join(os.tmpdir(), `slamline-update-${process.pid}`)), false);
});

test('a release is only announced when its exe is on GitHub, whole', async (t) => {
  const file = path.join(tmp(t), 'Slamline.exe');
  fs.writeFileSync(file, 'the exe');
  const info = await exeInfo(file);
  const asset = { name: 'Slamline.exe', state: 'uploaded', size: info.size, digest: `sha256:${info.sha256}` };
  assert.equal(assetProblem({ assets: [asset] }, info), null);
  for (const r of [{}, { assets: [] }, { draft: true, assets: [asset] }, { assets: [{ ...asset, state: 'starter' }] }, { assets: [{ ...asset, size: 1 }] }, { assets: [{ ...asset, digest: `sha256:${'0'.repeat(64)}` }] }]) assert.ok(assetProblem(r, info));
});

test('the version and its line are there for updates to read', () => {
  assert.match(VERSION, /^\d+\.\d+$/);
  assert.ok(LINE.length > 10);
});
