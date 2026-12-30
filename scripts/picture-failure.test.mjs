// The picture viewer's failure line (app/src/components/pictureFailure.ts, Viewer.tsx): a lasting
// failure (gone, no access, not a picture) offers nothing to press; one that may pass (the link dropped,
// our route's 502, a 5xx, 429) offers Try again; a 401 is no access (no sign-in to send anyone to). The behaviour rule
// scripts/lib/viewer-broken.mjs holds it on the live page; this holds the sorting, the no-cache ask,
// the retry address, the said-once status, a late Try again's failure kept to its own picture, and the
// line's and the caption's contrast in both themes. Node only: starts no browser.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { pages } from './lib/home-page.mjs';

const { cameBack, FAILURE, failedAfter, failureOf, probe, retryUrl, sayAgain, whenBack } = await import('../app/src/components/pictureFailure.ts');
const read = (p) => readFileSync(new URL(`../app/src/${p}`, import.meta.url), 'utf8');

test('lasting answers offer nothing to press; passing ones offer Try again; 401 is no access', () => {
  const sort = (s) => [failureOf(s), FAILURE[failureOf(s)].retry];
  assert.deepEqual(sort(404), ['gone', false]);
  assert.deepEqual(sort(410), ['gone', false]);
  assert.deepEqual(sort(403), ['denied', false]);
  assert.deepEqual(sort(415), ['unreadable', false]);
  assert.deepEqual(sort(400), ['unreadable', false]);
  // The bytes came (200) but would not draw: the picture itself, so it lasts.
  assert.deepEqual(sort(200), ['unreadable', false]);
  for (const s of [502, 500, 503, 504, 429, 408, 'offline']) assert.deepEqual(sort(s), ['later', true], `status ${s}`);
  // Our route passes Barkpark's 401 through, but the token it refused is the host's, and BarkBot has no
  // sign-in page a new tab could show: a 401 is no access, like 403 and the text reader, with nothing to press.
  assert.deepEqual(sort(401), ['denied', false]);
  assert.ok(!Object.values(FAILURE).some((f) => /sign in/i.test(f.line)), 'no line asks to sign in');
  assert.doesNotMatch(read('components/Viewer.tsx'), /Sign in again|signin/);
  // Each says something different, and none is the old catch-all.
  const lines = Object.values(FAILURE).map((f) => f.line);
  assert.equal(new Set(lines).size, lines.length);
  assert.ok(!lines.includes('This picture could not be loaded'));
});

test('probe asks the address once more without the cache, reads only its status, and never throws', async () => {
  const asked = [];
  let cancelled = 0;
  const answer = (status) => async (url, init) => {
    asked.push([url, init?.cache]);
    return { status, body: { cancel: async () => void cancelled++ } };
  };
  assert.equal(await probe('/api/chat/s/attachments/a', answer(502)), 'later');
  assert.equal(await probe('/api/chat/s/attachments/a', answer(404)), 'gone');
  assert.equal(await probe('/api/chat/s/attachments/a', answer(401)), 'denied');
  assert.deepEqual(asked, Array(3).fill(['/api/chat/s/attachments/a', 'no-store']));
  assert.equal(cancelled, 3);
  // A dropped link (fetch rejects) may pass.
  assert.equal(await probe('/x', async () => { throw new TypeError('Failed to fetch'); }), 'later');
  // A picture still in the composer (blob:) is not fetched: its failure is the picture.
  let fetched = false;
  assert.equal(await probe('blob:http://localhost/1', async () => { fetched = true; return { status: 200 }; }), 'unreadable');
  assert.equal(fetched, false);
});

// A complete one-pixel GIF. The browser reports only an error on the first <img>, not its status.
const gif = Buffer.from('47494638396101000100800000000000ffffff2c00000000010001000002024401003b', 'hex');
const src = '/api/chat/s/attachments/a?name=a.gif#picture';
const picture = (bytes) => new Response(bytes, { headers: { 'Content-Type': 'image/gif' } });

test('the picture failed to load but the next request finds a whole picture: offer Try again', async (t) => {
  const viewer = read('components/Viewer.tsx');
  assert.match(viewer, /onError=\{\(\) => fail\(src, shown\)\}/);
  assert.match(viewer, /probe\(address\)\.then/);
  assert.match(viewer, /why && FAILURE\[why\]\.retry &&/);
  const failed = failedAfter(null, src, src);
  assert.deepEqual(failed, { src, why: null });
  const asked = [], response = picture(gif);
  assert.equal(response.status, 200);
  assert.equal(gif.length, 35);
  assert.deepEqual(Buffer.from(await response.clone().arrayBuffer()), gif);
  const cancel = t.mock.method(response.body, 'cancel');
  const why = await probe(failed.src, async (url, init) => {
    asked.push([url, init.cache]);
    return response;
  });
  assert.deepEqual(asked, [[src, 'no-store']]);
  assert.equal(cancel.mock.callCount(), 1);
  assert.deepEqual(FAILURE[why], { line: 'This picture could not be loaded just now', retry: true });
});

test('undrawable bytes end without another retry, and a 404 ends at once', async () => {
  const bad = Buffer.from('not a GIF'), asked = [], decoded = [];
  const get = async (url) => { asked.push(url); return picture(bad); };
  const reject = async (bytes) => {
    decoded.push(Buffer.from(await bytes.arrayBuffer()));
    throw new DOMException('Bad image', 'InvalidStateError');
  };
  const first = await probe(src, get, reject);
  assert.deepEqual(asked, [src]);
  const again = FAILURE[first].retry;
  const last = again ? await probe(retryUrl(src, 1), get, reject) : first;
  assert.deepEqual(asked, again ? [src, retryUrl(src, 1)] : [src]);
  assert.deepEqual(decoded, again ? [bad] : []);
  assert.deepEqual(FAILURE[last], { line: 'This picture cannot be shown', retry: false });
  const missing = [];
  const gone = await probe(src, async (url) => { missing.push(url); return new Response(null, { status: 404 }); });
  assert.deepEqual(missing, [src]);
  assert.deepEqual(FAILURE[gone], { line: 'This picture is no longer there', retry: false });
});

test('if Try again fails too, a drawable response or an interrupted body still allows recovery', async () => {
  const address = retryUrl(src, 2), decoded = [];
  let closed = 0, reads = 0;
  const decode = async (bytes) => {
    decoded.push(Buffer.from(await bytes.arrayBuffer()));
    return { close: () => { closed++; } };
  };
  const recovered = await probe(address, async () => picture(gif), decode);
  assert.equal(recovered, 'later');
  assert.deepEqual(decoded, [gif]);
  assert.equal(closed, 1);
  const broken = await probe(address, async () => ({
    status: 200, blob: async () => { reads++; throw new TypeError('Transfer interrupted'); },
  }), decode);
  assert.equal(broken, 'later');
  assert.equal(reads, 1);
  assert.deepEqual(decoded, [gif]);
  const stopped = [];
  const aborted = await probe(address, async () => picture(gif), async (bytes) => {
    stopped.push(Buffer.from(await bytes.arrayBuffer()));
    throw new DOMException('Interrupted', 'AbortError');
  });
  assert.deepEqual(stopped, [gif]);
  assert.equal(aborted, 'later');
});

test('Try again loads a fresh address that keeps the name and changes nothing else', () => {
  assert.equal(retryUrl('/api/chat/s/attachments/a', 1), '/api/chat/s/attachments/a?retry=1');
  assert.equal(retryUrl('/api/chat/s/attachments/a?name=x.png', 2), '/api/chat/s/attachments/a?name=x.png&retry=2');
  // A second try replaces the first number, it does not pile them up.
  assert.equal(retryUrl('/api/chat/s/attachments/a?name=x.png&retry=2', 3), '/api/chat/s/attachments/a?name=x.png&retry=3');
  assert.equal(retryUrl('/api/chat/s/attachments/a?retry=2', 3), '/api/chat/s/attachments/a?retry=3');
  assert.equal(retryUrl('/p?retry=1&name=x', 2), '/p?name=x&retry=2');
  assert.equal(retryUrl('blob:http://localhost/1', 4), 'blob:http://localhost/1');
});

test('a Try again that fails after a step to another picture leaves that picture as it is', () => {
  const A = '/api/chat/s/attachments/a';
  const B = '/api/chat/s/attachments/b';
  // A failed; Try again is loading A when the person steps to B, which fails too and says why.
  const onB = { src: B, why: 'gone' };
  // Then A's late Try again fails: B's line stays as it is (before, it was replaced by A's, so B's line
  // went, its <img> was asked again, and its failure was said once more).
  assert.equal(failedAfter(onB, A, B), onB);
  // B loaded fine (no failure): A's late failure starts nothing on B either.
  assert.equal(failedAfter(null, A, B), null);
  // A failure for the picture shown still starts its line, and keeps the one it has.
  assert.deepEqual(failedAfter(null, B, B), { src: B, why: null });
  assert.equal(failedAfter(onB, B, B), onB);
  assert.deepEqual(failedAfter({ src: A, why: 'later' }, B, B), { src: B, why: null });
  // Back on A, its own late Try again failure is A's again.
  assert.deepEqual(failedAfter(null, A, A), { src: A, why: null });
  // The viewer asks it with the picture shown now, not the one the failure was for.
  assert.match(read('components/Viewer.tsx'), /setFailed\(\(f\) => failedAfter\(f, of, srcNow\.current\)\)/);
});

test('the same line said for a new failure still changes the polite status, so it is said once per failure', () => {
  const one = sayAgain('', FAILURE.later.line);
  assert.equal(one, FAILURE.later.line);
  const two = sayAgain(one, FAILURE.later.line);
  assert.notEqual(two, one);
  assert.equal(two.trim(), FAILURE.later.line);
  assert.notEqual(sayAgain(two, FAILURE.later.line), two);
  assert.equal(sayAgain(two, FAILURE.gone.line), FAILURE.gone.line);
});

test('the viewer uses it: the line, Try again inside the dialog, and its status inside the dialog', () => {
  const v = read('components/Viewer.tsx');
  assert.match(v, /from '\.\/pictureFailure'/);
  assert.match(v, /FAILURE\[why\]\.line/);
  assert.match(v, />\s*\{trying \? 'Trying again…' : 'Try again'\}/);
  // The said-once status sits inside the aria-modal dialog, so VoiceOver on macOS reads it.
  const dialog = v.indexOf('role="dialog" aria-modal="true"');
  const status = v.indexOf('className="sr-only viewer-said" role="status"');
  assert.ok(dialog > 0 && status > dialog, 'the viewer status is inside the dialog');
  assert.match(v, /setSaid\(\(was\) => sayAgain\(was, FAILURE\[w\]\.line\)\)/);
});

test('a tile whose picture could not be loaded shows it once the viewer has it; one that is well waits for nothing and is left alone', async (t) => {
  const asked = []; let left = 0;
  await pages(t, { whenBack: (src, show) => { asked.push(src); const off = whenBack(src, show); return () => { left++; off(); }; } });
  const { PictureTiles } = await import('../app/src/components/Cards.tsx?tiles'), { render, reset } = await import('react');
  const flat = (el) => (!el || typeof el !== 'object' ? [] : Array.isArray(el) ? el.flatMap(flat) : [el, ...flat(el.props?.children)]);
  const tile = flat(PictureTiles({ ids: ['a'], picture: (id) => `/p/${id}` })).find((x) => typeof x.type === 'function' && x.props.src);
  const drawn = () => { let tree; for (let i = 0; i < 3; i++) tree = render(() => tile.type(tile.props)); const [img, mark] = flat(tree).filter((x) => x.type === 'img' || x.props?.className === 'tile-broken'); return { img, key: img.key, src: img.props.src, mark: !!mark }; };
  const well = drawn(); assert.deepEqual([well.src, well.mark], ['/p/a', false]);
  cameBack('/p/a', '/p/a'); assert.deepEqual([drawn().key, drawn().src, asked], [well.key, '/p/a', []], 'opened in the viewer: the same <img>, so nothing is loaded again');
  well.img.props.onError(); assert.deepEqual([drawn().mark, asked], [true, ['/p/a']]);
  cameBack('/p/b', '/p/b?retry=1'); assert.equal(drawn().mark, true, 'another picture');
  cameBack('/p/a', '/p/a?retry=1');
  const back = drawn(); assert.deepEqual([back.src, back.mark], ['/p/a?retry=1', false]); assert.notEqual(back.key, well.key, 'a new <img>');
  back.img.props.onError(); assert.equal(drawn().mark, true, 'lost once more');
  cameBack('/p/a', '/p/a?retry=1');
  const again = drawn(); assert.deepEqual([again.src, again.mark], ['/p/a?retry=1', false]); assert.notEqual(again.key, back.key, 'the same address, asked for by a new <img>');
  again.img.props.onError(); drawn(); assert.deepEqual([asked.length, left], [3, 2]);
  reset(); assert.equal(left, 3, 'a tile that has gone waits no more');
  // The viewer says so when Try again has the picture, before it asks whether that is still the one shown, and when its own stage has it.
  const v = read('components/Viewer.tsx');
  assert.match(v, /im\.onload = \(\) => \{\s+cameBack\(of, as\)[^\n]*\n\s+if \(srcNow\.current !== of\) return/);
  assert.match(v, /onLoad=\{\(e\) => \{\s+measure\(e\.currentTarget\)\s+cameBack\(src, shown\)/);
});

// sRGB contrast of `fg` (r, g, b, a) laid on the opaque `bg`.
const lum = ([r, g, b]) => [r, g, b].map((c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
const over = ([r, g, b, a = 1], bg) => [r, g, b].map((c, i) => c * a + bg[i] * (1 - a));
const ratio = (fg, bg) => { const [x, y] = [lum(over(fg, bg)), lum(bg)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const token = (css, name) => {
  const m = css.match(new RegExp(`${name}:\\s*rgb\\((\\d+) (\\d+) (\\d+)(?: / ([\\d.]+))?\\)`));
  assert.ok(m, `${name} is set`);
  return [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]];
};

test('the failure line, the caption and the bot\'s words are 4.5:1 and the focus ring 3:1 in the viewer, dark and light (WCAG 1.4.3, 1.4.11)', () => {
  const css = read('styles/viewer.css');
  const line = css.match(/\.viewer-broken \{[^}]*color: var\((--[\w-]+)\)/)?.[1];
  const caption = css.match(/\.viewer-caption \{[^}]*color: var\((--[\w-]+)\)/)?.[1];
  const ring = css.match(/\.viewer-retry:focus-visible \{[^}]*outline: 2px solid var\((--[\w-]+)\)/)?.[1];
  // The shown thumb's ring is the strip's only mark of which picture is shown (the others are at half opacity).
  const shown = css.match(/\.viewer-thumb\.on \{[^}]*border: 1px solid var\((--[\w-]+)\)/)?.[1];
  assert.ok(line && caption && ring && shown, 'the line, the caption, the ring and the shown thumb name a token');
  const words = css.match(/\.viewer-line \{[^}]*color: var\((--[\w-]+)\)/)?.[1];
  assert.ok(words, "the bot's words name a token");
  // The caption, the strip and the line are inside .viewer-media, which paints nothing: they stand on .viewer's own ground.
  const v = read('components/Viewer.tsx');
  const inMedia = v.indexOf('className="viewer-media"');
  const cap = v.indexOf('className="viewer-caption"');
  assert.ok(inMedia > 0 && cap > inMedia && v.indexOf('className="viewer-composer"') > cap, 'the caption is in .viewer-media');
  assert.ok(v.indexOf('className="viewer-strip"') > cap && v.indexOf('className="viewer-composer"') > v.indexOf('className="viewer-strip"'), 'the strip is in .viewer-media');
  assert.doesNotMatch(css.match(/\.viewer-media \{([^}]*)\}/)[1], /background/);
  assert.match(css, /\.viewer \{[^}]*background: var\(--bg\)/);
  assert.match(css, /\.viewer-compose \{[^}]*background: var\(--bg-raised\)/);
  const of = token;
  for (const [theme, file] of [['dark', 'styles/base.css'], ['light', 'styles/light.css']]) {
    const t = read(file);
    const ground = token(t, '--bg').slice(0, 3);
    const w = ratio(of(t, words), token(t, '--bg-raised').slice(0, 3));
    assert.ok(w >= 4.5, `${theme}: the bot's words ${words} read ${w.toFixed(2)}:1`);
    const l = ratio(of(t, line), ground);
    const c = ratio(of(t, caption), ground);
    const r = ratio(of(t, ring), ground);
    const s = ratio(of(t, shown), ground);
    assert.ok(l >= 4.5, `${theme}: the line ${line} reads ${l.toFixed(2)}:1`);
    assert.ok(c >= 4.5, `${theme}: the caption ${caption} reads ${c.toFixed(2)}:1`);
    assert.ok(r >= 3, `${theme}: the ring ${ring} reads ${r.toFixed(2)}:1`);
    assert.ok(s >= 3, `${theme}: the shown thumb's ring ${shown} reads ${s.toFixed(2)}:1`);
    // Try again's label on its own fill, at rest and hovered (the fill lies on the page).
    const label = of(t, css.match(/\.viewer-retry \{[^}]*color: var\((--[\w-]+)\)/)[1]);
    for (const [state, rule] of [['at rest', /\.viewer-retry \{[^}]*background: var\((--[\w-]+)\)/], ['hovered', /\.viewer-retry:hover[^{]*\{[^}]*background: var\((--[\w-]+)\)/]]) {
      const fillOf = over(of(t, css.match(rule)[1]), ground);
      const b = ratio(label, fillOf);
      assert.ok(b >= 4.5, `${theme}: Try again's label ${state} reads ${b.toFixed(2)}:1`);
    }
  }
});

// Draw Viewer itself with the real picture helpers. Hold the replies to probe and the off-stage
// Images. The viewer registers its handler on each probe before the test awaits that same promise.
async function withViewer(run) {
  const { person } = await import('./lib/viewer-page.mjs');
  const original = globalThis.__viewerPage, image = Object.getOwnPropertyDescriptor(globalThis, 'Image');
  const checks = [], downloads = [];
  const helpers = { cameBack, FAILURE, failedAfter, retryUrl, sayAgain, probe(src) {
    const reply = Promise.withResolvers();
    const done = probe(src, () => reply.promise);
    checks.push({ src, reply, done });
    return done;
  } };
  let me;
  try {
    globalThis.__viewerPage = (n, name) => Object.hasOwn(helpers, name) ? helpers[name] : original(n, name);
    globalThis.Image = class { set src(url) { downloads.push({ url, load: this.onload, fail: this.onerror }); } };
    me = await person();
    await me.look(['north', 'south']);
    const root = me.t.root;
    const part = (name) => root.out.find((x) => x.props?.className === name)?.props;
    const stage = () => root.out.find((x) => x.in.includes('Viewer') && x.type === 'img' && x.props.role === 'button')?.props;
    const clear = (src) => {
      assert.equal(stage()?.src, src);
      assert.equal(part('viewer-broken'), undefined);
      assert.equal(part('viewer-retry'), undefined);
    };
    const button = (busy) => {
      const b = part('viewer-retry');
      assert.ok(b);
      assert.equal(b.children, busy ? 'Trying again…' : 'Try again');
      assert.equal(b['aria-disabled'], busy || undefined);
      assert.equal(b['aria-busy'], busy || undefined);
      return b;
    };
    const holdCheck = (retry) => {
      if (retry) button(true); else clear('/north');
      const before = checks.length;
      if (retry) retry.fail(); else stage().onError();
      root.draw();
      assert.equal(checks.length, before + 1);
      const check = checks[before];
      assert.equal(check.src, retry?.url ?? '/north');
      assert.ok(part('viewer-broken'));
      if (retry) button(true); else assert.equal(part('viewer-retry'), undefined);
      return async () => {
        check.reply.resolve({ status: 502 });
        assert.equal(await check.done, 'later');
        root.draw();
      };
    };
    const fail = async (retry) => {
      const answer = holdCheck(retry);
      await answer();
      button(false);
    };
    const back = async () => {
      assert.ok(part('viewer-broken'));
      assert.equal(part('viewer-thumb on')['aria-label'], 'View media 1 of 2');
      await me.step(1);
      clear('/south');
      await me.step(0);
      clear('/north');
    };
    const press = () => {
      const before = downloads.length;
      button(false).onClick();
      root.draw();
      assert.equal(downloads.length, before + 1);
      assert.equal(downloads[before].url, `/north?retry=${before + 1}`);
      button(true);
      return downloads[before];
    };
    const finish = (current) => {
      const count = downloads.indexOf(current) + 1;
      assert.ok(count > 0);
      assert.equal(downloads.length, count);
      button(true).onClick();
      root.draw();
      assert.equal(downloads.length, count, 'a press while busy starts no second download');
      button(true);
      current.load();
      root.draw();
      clear(current.url);
    };
    await run({ holdCheck, fail, back, press, finish, clear, root });
  } finally {
    globalThis.__viewerPage = original;
    if (image) Object.defineProperty(globalThis, 'Image', image);
    else delete globalThis.Image;
    me?.gone(true);
    for (const check of checks) check.reply.resolve({ status: 502 });
  }
}

test('control: the first 502 and a retry’s own 502 each offer Try again, a load clears the failure', () => withViewer(async ({ fail, press, finish }) => {
  await fail();
  await fail(press());
  finish(press());
}));

test('back on the same picture, a previous visit’s check cannot set a failure', () => withViewer(async ({ holdCheck, back, clear }) => {
  const old = holdCheck();
  await back();
  await old();
  clear('/north');
}));

test('a previous visit’s 502 cannot unlock Try again during the new download', () => withViewer(async ({ holdCheck, back, fail, press, finish }) => {
  const old = holdCheck();
  await back();
  await fail();
  const current = press();
  await old();
  finish(current);
}));

for (const end of ['load', 'failure']) test(`an earlier retry’s ${end} cannot replace the new result`, () => withViewer(async ({ fail, back, press, finish, clear, root }) => {
  await fail();
  const old = press();
  await back();
  await fail();
  const current = press();
  if (end === 'load') { old.load(); root.draw(); }
  finish(current);
  if (end === 'failure') { old.fail(); root.draw(); clear(current.url); }
}));
