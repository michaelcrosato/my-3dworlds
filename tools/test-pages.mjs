// The two pages as files, cut off from the network. Use --browsers chromium,firefox,webkit for a hand-off.
// Set HEADED=1 where a browser needs a display to create a WebGL context.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { firefox, webkit } from 'playwright';
import { chromium } from './browser.mjs';
import { check } from './lines.mjs';

const which = { chromium, firefox, webkit };
const at = process.argv.indexOf('--browsers');
const browsers = at < 0 ? ['chromium'] : process.argv[at + 1].split(',');
const here = fileURLToPath(new URL('..', import.meta.url));
const dir = process.argv.indexOf('--dir');
const folder = dir === -1 ? join(here, 'dist') : process.argv[dir + 1];
const viewport = { width: 960, height: 640 };

async function opened(browser, url, id, language) {
  const errors = [], page = await browser.newPage({ viewport });
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('request', r => { if (r.url().split(/[?#]/)[0] !== url && !/^(blob|data):/.test(r.url())) errors.push('External request ' + r.url()); });
  await page.addInitScript(() => {
    // Exercise the fallback even in a browser with WebGPU.
    delete Navigator.prototype.gpu;
    for (const k of ['GPUShaderStage', 'GPUBufferUsage', 'GPUTextureUsage', 'GPUMapMode', 'GPUColorWrite']) delete window[k];
  });
  if (language) await page.addInitScript(() => {
    const seen = window.__drawn = new Set();
    let engine;
    Object.defineProperty(window, 'My3D2dge', { configurable: true, get() { return engine; }, set(e) {
      engine = e;
      const font = e && e.font;
      if (!font || font._noted) return;
      font._noted = true;
      for (const k of ['text', 'title']) {
        const draw = font[k];
        font[k] = function (g, text, ...rest) { seen.add(String(text)); return draw.call(this, g, text, ...rest); };
      }
    } });
  });
  try {
    await page.goto(url + (language ? '?backend=webgl&lang=' + language : ''), { timeout: 120000 });
    await page.waitForFunction(() => window.__game && __game.game.sceneName === 'title', null, { timeout: 120000 });
    assert.equal(await page.evaluate(() => __game.titleMenu.items.length), 1);
    assert.equal(await page.evaluate(() => My3D2dge.World3D.backend), 'WebGL 2');
    if (id === 'action') assert(await page.evaluate(() => !!window.ASSETS?.action3d && !!My3D2dge.shapeMesh('action3d:barrel')), 'missing action barrel');
    if (!language) {
      const guide = await page.evaluate(() => {
        const el = k => document.getElementById(k);
        el('guideBtn').click(); const text = el('guideText').textContent;
        el('guideClose').click(); return text;
      });
      assert.match(guide, /^my-3Dworlds v[\s\S]*\n# my-3D2dge API card/);
    }
    await page.evaluate(id => __game.game.go(id, null, { fade: 0 }), id);
    await page.waitForFunction(id => __game.game.sceneName === id && __game.scenes[id].world.stats.frames > 2, id, { timeout: 60000 });
    let proof;
    if (language) {
      const got = await page.evaluate(() => ({ lang: My3D2dge.lang.code, words: [...__drawn] }));
      assert.equal(got.lang, language);
      if (language === 'en-XA') {
        assert(got.words.length, 'no HUD text observed');
        const bare = got.words.filter(s => /\p{L}{3,}/u.test(s) && !/[[\]áéíóúñçÁÉÍÓÚÑÇ]/.test(s));
        assert.deepEqual(bare, [], 'words outside the lines files: ' + JSON.stringify(bare.slice(0, 8)));
      }
    } else {
      const hashes = await page.evaluate(id => [0, 1].map(() => __game.scenes[id].run(600)), id);
      assert.match(hashes[0], /^[\da-f]{8}$/);
      assert.equal(hashes[0], hashes[1]); proof = hashes[0];
    }
    assert.deepEqual(await page.evaluate(() => __game.game.errors.map(e => e.message)), []);
    assert.deepEqual(errors, []);
    return proof;
  } catch (e) {
    throw new Error([id, language || 'proof', e.message, ...errors.slice(0, 3)].join(' '), { cause: e });
  } finally { await page.close(); }
}

const hashes = {};
for (const name of browsers) {
  if (!Object.hasOwn(which, name)) throw new Error('Unknown browser ' + name);
  const browser = await which[name].launch({
    headless: process.env.HEADED !== '1',
    executablePath: process.env[name.toUpperCase() + '_PATH'] || undefined
  });
  try {
    for (const id of ['action', 'shooter']) {
      const file = join(folder, 'my-3dworlds-' + id + '.html'), url = pathToFileURL(file).href;
      const html = readFileSync(file, 'utf8');
      assert(html.includes('<title>my-3Dworlds · ' + id[0].toUpperCase() + id.slice(1) + '</title>'), file + ' has the wrong title');
      assert.deepEqual(check(html).errors, []);
      const hash = await opened(browser, url, id);
      hashes[id] ??= hash; assert.equal(hashes[id], hash, 'browser mismatch: ' + id);
      console.log('ok', name, id, '600 steps twice', hash);
      for (const language of ['en-XA', 'zh-XC', 'ar-XB']) {
        await opened(browser, url, id, language);
        console.log('ok', name, id, language);
      }
    }
  } finally { await browser.close(); }
}
