// BarkBot can be put in a window of its own (Install in Chrome and Edge, Add to Dock in Safari), with its name and the Labrador.
// This holds what those browsers ask for: the manifest and its icons (app/public/, scripts/generate-app-icons.mjs), the links in
// the document (app/src/routes/__root.tsx), and the server's answers. No browser: that Install is offered, and what the Dock
// shows, is not seen here.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { after, before, test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { inflateSync } from 'node:zlib';
import { path } from './lib/data.mjs';

const APP = path('app'), MANIFEST = '/barkbot.webmanifest';
const file = (href) => join(APP, 'public', href);
const manifest = () => JSON.parse(readFileSync(file(MANIFEST), 'utf8'));
const hex = (css) => '#' + css.match(/\d+/g).slice(0, 3).map((v) => (+v).toString(16).padStart(2, '0')).join('');
const bg = (sheet) => hex(readFileSync(path('app', 'src', 'styles', sheet), 'utf8').match(/^\s*--bg: (rgb\([^)]*\));/m)[1]);

// The generator's PNGs: 8 bits, red green blue alpha, one IDAT, rows unfiltered.
function picture(href) {
  const b = readFileSync(file(href));
  assert.equal(b.toString('latin1', 0, 8), '\x89PNG\r\n\x1a\n', `${href} is a PNG`);
  const width = b.readUInt32BE(16), height = b.readUInt32BE(20), rows = inflateSync(b.subarray(41, 41 + b.readUInt32BE(33)));
  assert.deepEqual([b[24], b[25], rows.length], [8, 6, height * (width * 4 + 1)], `${href} is whole`);
  return { width, height, at: (x, y) => [...rows.subarray(y * (width * 4 + 1) + 1 + x * 4, y * (width * 4 + 1) + 5 + x * 4)] };
}
const eachPixel = ({ width, height, at }, f) => { for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) f(at(x, y), x, y); };

test('the manifest has every field the browsers ask for, and opens where the page opens', () => {
  const { icons, ...rest } = manifest(), dark = bg('base.css');
  assert.deepEqual(rest, { id: '/', name: 'BarkBot', short_name: 'BarkBot', start_url: '/', scope: '/', display: 'standalone', background_color: dark, theme_color: dark });
  for (const purpose of ['any', 'maskable']) assert.deepEqual(icons.filter((i) => i.purpose === purpose).map((i) => i.sizes), ['192x192', '512x512'], `${purpose}: the two sizes`);
});

test('the manifest holds no address, person or key', () => {
  for (const i of manifest().icons) assert.deepEqual([Object.keys(i).sort().join(), /^\/[a-z0-9-]+\.png$/.test(i.src)], ['purpose,sizes,src,type', true]);
  assert.doesNotMatch(readFileSync(file(MANIFEST), 'utf8'), /:\/\/|@|token|key/i);
});

test('each icon is there with the size it says', () => {
  for (const { src, sizes, type } of [...manifest().icons, { src: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }]) {
    const { width, height } = picture(src);
    assert.deepEqual([`${width}x${height}`, type], [sizes, 'image/png'], src);
  }
});

test('an icon the system cuts is covered to its edges, with the dog inside the middle circle', () => {
  const cut = [...manifest().icons.filter((i) => i.purpose === 'maskable').map((i) => i.src), '/apple-touch-icon.png'];
  assert.equal(cut.length, 3);
  for (const src of cut) {
    const p = picture(src), ground = p.at(0, 0).join();
    let out = 0, clear = 0, dog = 0;
    eachPixel(p, (c, x, y) => {
      if (c[3] !== 255) clear++;
      if (c.join() === ground) return;
      dog++;
      if (Math.hypot(x + 0.5 - p.width / 2, y + 0.5 - p.height / 2) > p.width * 0.4) out++;
    });
    // The Mac and the iPhone cut a rounded square, not a circle: the apple one only needs to be covered.
    assert.deepEqual([clear, dog > 0, src.startsWith('/maskable') ? out : 0], [0, true, 0], src);
  }
});

test('the icons are the Labrador of mark.ts, stitch for stitch', () => {
  const ts = readFileSync(path('app', 'src', 'components', 'mark.ts'), 'utf8');
  const want = Array.from({ length: 16 }, () => Array(16).fill('.'));
  for (const ink of ['fill', 'line', 'ink']) for (const [, x, y, w] of ts.match(new RegExp(`^  ${ink}: '([^']+)'`, 'm'))[1].matchAll(/M(\d+) (\d+)h(\d+)/g)) want[y / 2].fill(ink[0] === 'i' ? 'k' : ink[0], x / 2, (+x + +w) / 2);
  const rows = want.map((r) => r.join('')).filter((r) => /[^.]/.test(r));
  for (const src of [...manifest().icons.map((i) => i.src), '/apple-touch-icon.png']) {
    const p = picture(src), ground = p.at(p.width / 2, 0).slice(0, 3).join();
    let left = p.width, right = 0, top = p.height, bottom = 0;
    eachPixel(p, (c, x, y) => { if (c.slice(0, 3).join() !== ground) { left = Math.min(left, x); right = Math.max(right, x + 1); top = Math.min(top, y); bottom = Math.max(bottom, y + 1); } });
    const stitch = (right - left) / 16;
    assert.deepEqual([Number.isInteger(stitch), (bottom - top) / stitch], [true, rows.length], `${src}: whole stitches`);
    // Which colour is which ink is read from the picture itself: one colour an ink, and never the same for two.
    const inks = new Map([[ground, '.']]);
    const seen = rows.map((row, y) => [...row].map((k, x) => {
      const c = p.at(left + Math.floor((x + 0.5) * stitch), top + Math.floor((y + 0.5) * stitch)).slice(0, 3).join();
      if (!inks.has(c) && ![...inks.values()].includes(k)) inks.set(c, k);
      return inks.get(c) ?? '?';
    }).join(''));
    assert.deepEqual(seen, rows, src);
  }
  execFileSync(process.execPath, [path('scripts', 'generate-app-icons.mjs'), '--check'], { stdio: 'pipe' });
});

// The app in a folder of its own on a dev server, away from any .env (as load-again.test.mjs does).
let dir, kid, gone, base, html, log = '';
before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'own-window-'));
  mkdirSync(join(dir, 'app'));
  for (const f of ['src', 'public', 'package.json', 'tsconfig.json', 'vite.config.ts', 'running-build.ts']) if (existsSync(join(APP, f))) cpSync(join(APP, f), join(dir, 'app', f), { recursive: true });
  symlinkSync(join(APP, 'node_modules'), join(dir, 'app/node_modules'));
  const port = await new Promise((resolve, reject) => { const s = createServer(); s.on('error', reject); s.listen(0, '127.0.0.1', () => { const { port: p } = s.address(); s.close(() => resolve(p)); }); });
  const env = { ...process.env, BARKBOT_VITE_CACHE_DIR: join(dir, '.cache/vite') };
  for (const k of Object.keys(env)) if (k.startsWith('BARKPARK_') || k.startsWith('GIT_') || k === 'NODE_TEST_CONTEXT') delete env[k];
  kid = spawn(process.execPath, [join(APP, 'node_modules/vite/bin/vite.js'), 'dev', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: join(dir, 'app'), env, stdio: ['ignore', 'pipe', 'pipe'] });
  gone = new Promise((resolve) => kid.once('exit', resolve));
  for (const s of [kid.stdout, kid.stderr]) s.on('data', (d) => { log += d; });
  base = `http://127.0.0.1:${port}`;
  for (let i = 0; ; i++) {
    const r = await fetch(`${base}/`, { headers: { accept: 'text/html' } }).catch(() => null);
    if (r?.ok) { html = await r.text(); break; }
    if (i > 240 || kid.exitCode !== null) throw new Error(`the dev server did not draw the page\n${log.slice(-2000)}`);
    await wait(250);
  }
});
after(async () => { if (kid) { kid.kill(); await gone; } if (dir) rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); });

const links = (rel) => [...html.matchAll(/<link\b[^>]*>/g)].map(([tag]) => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, k, v]) => [k.toLowerCase(), v]))).filter((l) => l.rel === rel);

test('the document links the manifest, asked for with the browser\'s sign-in, and Safari\'s icon; the tab\'s icon stands', () => {
  assert.deepEqual(links('manifest'), [{ rel: 'manifest', href: MANIFEST, crossorigin: 'use-credentials' }]);
  assert.deepEqual(links('apple-touch-icon'), [{ rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' }]);
  assert.deepEqual(links('icon').map((l) => [l.type, l.href.startsWith('data:image/svg+xml,')]), [['image/svg+xml', true]]);
});

test('the server answers with the manifest and the icons, each as what it is, and keeps none of them for later', async () => {
  for (const [href, type] of [[MANIFEST, 'application/manifest+json'], ...manifest().icons.map((i) => [i.src, i.type]), ['/apple-touch-icon.png', 'image/png']]) {
    const r = await fetch(base + href), body = Buffer.from(await r.arrayBuffer());
    assert.deepEqual([r.status, r.headers.get('content-type')?.split(';')[0]], [200, type], href);
    assert.ok(body.equals(readFileSync(file(href))), `${href}: the file itself`);
    assert.doesNotMatch(r.headers.get('cache-control') ?? '', /immutable|max-age=[1-9]/, href);
  }
});

test('the window\'s frame is the app\'s own ground in the theme on the page, also when the theme changes', () => {
  const script = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).filter((s) => s.includes('theme-color'));
  assert.equal(script.length, 1, 'one script sets it');
  for (const first of [null, 'dark', 'light']) {
    let theme = first, changed;
    const head = [], root = { getAttribute: (n) => (n === 'data-theme' ? theme : null) };
    runInNewContext(script[0], {
      document: { documentElement: root, createElement: (tag) => ({ tag }), head: { appendChild: (m) => head.push(m) } },
      MutationObserver: class { constructor(f) { this.f = f; } observe(on, { attributeFilter }) { if (on === root && attributeFilter.includes('data-theme')) changed = this.f; } },
    });
    const frame = () => head.map((m) => `${m.tag} ${m.name} ${m.content}`);
    for (const next of [first, 'light', 'dark', 'light', null]) {
      if (next !== theme) { theme = next; changed?.(); }
      assert.deepEqual(frame(), [`meta theme-color ${bg(next === 'light' ? 'light.css' : 'base.css')}`], `${first} then ${next}`);
    }
  }
});

test('no service worker: nothing is kept offline, so an old copy of the page is never shown', () => {
  const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
  for (const f of [...walk(join(APP, 'src')), ...walk(join(APP, 'public'))]) assert.ok(!/serviceWorker|caches\.open/.test(readFileSync(f, 'latin1')), f);
  assert.deepEqual(readdirSync(join(APP, 'public')).sort(), ['apple-touch-icon.png', 'barkbot.webmanifest', 'icon-192.png', 'icon-512.png', 'maskable-192.png', 'maskable-512.png']);
});
