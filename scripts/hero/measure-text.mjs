// Measures every string the README hero sets (scripts/generate-hero.mjs) in its embedded Geist and Geist Mono, in Chrome, and
// writes scripts/hero/text-widths.json. Run it after changing the hero's words: node scripts/hero/measure-text.mjs
// Needs a Chrome or Chromium: CHROME=/path/to/chrome, or Google Chrome in its usual macOS or Linux place.
// The widths are the browser's own (canvas measureText: the same shaping and kerning as SVG text).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { path } from '../lib/data.mjs';
import { heroSvgs } from '../generate-hero.mjs';
import { assertBrowserAllowed } from '../lib/no-browser.mjs';

assertBrowserAllowed();   // never on a machine marked no-browser (the Studio); before anything starts

const chrome = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => p && existsSync(p));
if (!chrome) { console.error('no Chrome found: set CHROME=/path/to/chrome'); process.exit(2); }

const { need } = heroSvgs();
const font = readFileSync(path('scripts', 'hero', 'Geist-var-latin.woff2')).toString('base64');
const mono = readFileSync(path('scripts', 'hero', 'GeistMono-var-latin.woff2')).toString('base64');
const dir = mkdtempSync(join(tmpdir(), 'hero-measure-'));
try {
  const page = join(dir, 'measure.html');
  writeFileSync(page, `<!doctype html><meta charset="utf-8"><body><script>
const keys = ${JSON.stringify(need)};
const face = new FontFace('Geist', 'url(data:font/woff2;base64,${font})', { weight: '100 900' });
const faceMono = new FontFace('Geist Mono', 'url(data:font/woff2;base64,${mono})', { weight: '100 900' });
Promise.all([face.load(), faceMono.load()]).then(() => {
  document.fonts.add(face); document.fonts.add(faceMono);
  const c = document.createElement('canvas').getContext('2d'), out = {};
  for (const k of keys) {
    const isMono = k[0] === 'M', [size, wt, ...rest] = (isMono ? k.slice(1) : k).split('/'), s = rest.join('/');
    c.font = wt + ' ' + size + 'px ' + (isMono ? '"Geist Mono"' : 'Geist'); // a key starting M is Geist Mono
    out[k] = Math.round(c.measureText(s).width * 100) / 100;
  }
  document.body.textContent = 'WIDTHS' + JSON.stringify(out) + 'END';
}, (e) => { document.body.textContent = 'FAILED ' + e; });
</script>`);
  const dom = execFileSync(chrome, ['--headless', '--disable-gpu', '--no-first-run', `--user-data-dir=${join(dir, 'profile')}`, '--virtual-time-budget=5000', '--dump-dom', `file://${page}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 60000 });
  const m = /WIDTHS(.*)END/s.exec(dom);
  if (!m) { console.error('Chrome did not measure:', dom.slice(0, 200)); process.exit(1); }
  const widths = JSON.parse(m[1]);
  const sorted = Object.fromEntries(Object.keys(widths).sort().map((k) => [k, widths[k]]));
  writeFileSync(path('scripts', 'hero', 'text-widths.json'), JSON.stringify(sorted, null, 1) + '\n');
  console.log(`scripts/hero/text-widths.json: ${Object.keys(sorted).length} strings`);
} finally { rmSync(dir, { recursive: true, force: true }); }
