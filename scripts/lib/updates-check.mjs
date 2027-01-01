// Settings > Updates' Check for updates asks the server which build it runs (chat/version.ts) and
// compares it with the page's own: the app runs pinned (PINNED_VERSION), so it reads "You're up to
// date"; with the version call's answer rewritten in the browser to another build (DevTools Fetch,
// response stage) it reads "A newer BarkBot is running (abc1234)" with Reload, and Reload reloads
// the page. Before this the button did nothing and the line was a grey bar.
// cdp.mjs has no way to take a listener off, so every Fetch.requestPaused listener of the rules acts only
// while its own rule is at it (type-early.test.mjs holds them to that). This one only acts while armed, and
// is disarmed however its step ends, so a retry or a later Fetch user is not touched.
import { PINNED_VERSION } from './pinned-version.mjs';

const SAID = '#barkbot-said'; // the body's region; while Settings is open its own [data-said] region speaks (components/said.ts)
const UP = "You're up to date";
const CHECKING = 'Checking for updates';

export async function updatesCheck({ check, precondition, ev, open, base, click, wait, until, stub, host, page }) {
  console.log("Behaviour · Settings > Updates' Check for updates (the live page, against the stand-in Barkpark)");
  const OTHER = 'abc1234';
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
    return !!at;
  };
  const read = () => ev(() => {
    const d = document.querySelector('.overlay [role=dialog]');
    const s = d?.querySelector('.set-uptodate');
    return { head: d?.querySelector('.set-head h2')?.textContent ?? null, status: s ? s.textContent.trim() : null, bar: !!s?.querySelector('.ph'), reload: !!s?.querySelector('button') };
  });
  const press = async () => {
    await ev(() => [...document.querySelectorAll('.overlay .set-pill')].find((b) => b.textContent.trim() === 'Check for updates')?.setAttribute('data-test-check', ''));
    await clickOn('.overlay [data-test-check]');
  };
  const updates = async () => {
    stub.hosts = host(true);
    await open(`${base}/`);
    await until(async () => (await ev(() => !!document.querySelector('button[aria-label^="Open account menu"]') && document.querySelector('.computer-state')?.textContent === 'Asleep')), 30000, 'the live page with its computer').catch(() => {});
    await wait(300);
    await clickOn('button[aria-label^="Open account menu"]');
    await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
    await clickOn('.overlay [data-test-settings]');
    await ev(() => [...document.querySelectorAll('.overlay .set-tab')].find((b) => b.textContent.trim() === 'Updates')?.setAttribute('data-test-tab', 'Updates'));
    await clickOn('.overlay [data-test-tab="Updates"]');
    return read();
  };

  // Up to date: the server runs the page's own (pinned) build.
  const before = await updates();
  precondition('Settings > Updates opened on the live page, its line Not checked yet before Check for updates', before.head === 'Updates' && before.status === 'Not checked yet' && !before.bar, before);
  await press();
  await until(async () => /up to date/.test((await read()).status ?? ''), 10000, 'the check to answer').catch(() => {});
  const same = await read();
  check(`Check for updates on the live page, the server running the page's own build (${PINNED_VERSION}), reads "You're up to date" with no Reload`, same.status === "You're up to date" && !same.reload && !same.bar, { before, same });

  // While a check runs, how it fails, and the page's one live region (components/said.ts): GET
  // /api/version held, answered with a status, or dropped at the request (DevTools Fetch, request stage).
  // Before this the line said nothing aloud, and every failure read "Could not check for updates just now".
  await sayingChecks({ check, precondition, ev, wait, until, page, updates });

  // A newer build: the version call's answer names another build.
  const armed = { on: true, rewritten: 0 };
  page.on('Fetch.requestPaused', async ({ requestId, request, responseStatusCode, responseHeaders = [] }) => {
    if (!armed.on) return;
    const pass = () => page.send('Fetch.continueResponse', { requestId }).catch(() => {});
    if (request.method !== 'GET' || responseHeaders.some((h) => /^content-type$/i.test(h.name) && /event-stream/.test(h.value))) return pass();
    const r = await page.send('Fetch.getResponseBody', { requestId }).catch(() => null);
    const t = r ? (r.base64Encoded ? Buffer.from(r.body, 'base64').toString() : r.body) : '';
    if (t.length > 400 || !t.includes(`"${PINNED_VERSION}"`)) return pass();
    armed.rewritten++;
    const headers = responseHeaders.filter((h) => !/^(content-length|content-encoding)$/i.test(h.name));
    await page.send('Fetch.fulfillRequest', { requestId, responseCode: responseStatusCode ?? 200, responseHeaders: headers, body: Buffer.from(t.replaceAll(`"${PINNED_VERSION}"`, `"${OTHER}"`)).toString('base64') }).catch(() => pass());
  });
  let newer;
  try {
    await page.send('Fetch.enable', { patterns: [{ urlPattern: '*', resourceType: 'Fetch', requestStage: 'Response' }] });
    await updates();
    await press();
    await until(async () => /newer/.test((await read()).status ?? ''), 10000, 'the check to answer another build').catch(() => {});
    newer = await read();
  } finally {
    armed.on = false; await page.send('Fetch.disable').catch(() => {});
  }
  check(`with the version call answered as another build (${OTHER}), Check for updates reads "A newer BarkBot is running (${OTHER})" with a Reload button (control: the same page read up to date above)`, armed.rewritten > 0 && newer.status === `A newer BarkBot is running (${OTHER}) Reload` && newer.reload, { ...newer, rewritten: armed.rewritten });

  // Reload reloads the page: a mark left on the window is gone after the press.
  await ev(() => { window.__beforeUpdate = true; });
  await clickOn('.overlay .set-uptodate button');
  await until(async () => (await ev(() => document.readyState === 'complete' && !window.__beforeUpdate).catch(() => false)), 15000, 'the page to reload').catch(() => {});
  const reloaded = await ev(() => !window.__beforeUpdate).catch(() => false);
  check('Reload on the newer-build line reloads the page (a mark left on the window is gone)', reloaded === true, { reloaded });
  await wait(1000);
}

// The live regions' lines since `listen` (and whether each was said inside the dialog or on the body),
// the line, the button's state and where the focus is.
const LISTEN = (sel) => {
  window.__said = [];
  window.__saidWhere = [];
  window.__saidObserver?.disconnect();
  if (!document.querySelector(sel)) return false;
  window.__saidObserver = new MutationObserver((ms) => {
    for (const m of ms) {
      if (!m.target.hasAttribute?.('data-said')) continue;
      for (const n of m.addedNodes) if (n.textContent) { window.__said.push(n.textContent); window.__saidWhere.push(m.target.closest('[aria-modal="true"]') ? 'dialog' : 'body'); }
    }
  });
  window.__saidObserver.observe(document.body, { childList: true, subtree: true });
  return true;
};
const STATE = (sel) => {
  const b = document.querySelector(sel);
  const d = document.querySelector('.overlay [role=dialog]');
  const r = d && [...d.children].find((c) => c.hasAttribute('data-said'));
  const line = d?.querySelector('.set-uptodate');
  const pill = d && [...d.querySelectorAll('.set-pill')].find((b) => b.textContent.trim() === 'Check for updates');
  return {
    open: !!d,
    status: line ? line.textContent.trim() : null,
    failed: line?.getAttribute('data-failed') ?? null,
    button: line?.querySelector('button')?.textContent.trim() ?? null,
    busy: pill?.getAttribute('aria-busy') ?? null,
    disabled: !!pill?.disabled,
    focused: !!pill && document.activeElement === pill,
    // The dialog's own region: macOS hides all outside an aria-modal dialog, so this is the one heard while Settings is open.
    region: r ? { inDialog: !!r.closest('[aria-modal="true"]'), role: r.getAttribute('role'), live: r.getAttribute('aria-live'), atomic: r.getAttribute('aria-atomic'), count: d.querySelectorAll('[data-said]').length } : null,
    // The body's region: the one heard once Settings closed.
    bodyRegion: b ? { body: b.parentElement === document.body, inDialog: !!b.closest('.overlay, [role=dialog]'), role: b.getAttribute('role'), live: b.getAttribute('aria-live'), atomic: b.getAttribute('aria-atomic'), count: document.querySelectorAll(sel).length, inert: !!b.closest('[inert]') } : null,
    said: window.__said ?? null,
    where: window.__saidWhere ?? null,
  };
};

async function sayingChecks({ check, precondition, ev, wait, until, page, updates }) {
  const read = () => ev(STATE, SAID);
  // Enter on the focused Check for updates, as a keyboard user presses it.
  const enter = async () => {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    await wait(60);
  };
  const escape = async () => {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await wait(60);
  };
  const focusPill = () => ev(() => { const b = [...document.querySelectorAll('.overlay .set-pill')].find((x) => x.textContent.trim() === 'Check for updates'); b?.focus(); return !!b && document.activeElement === b; });
  // How the version check is answered: held, a status, dropped, or passed.
  const route = { on: true, mode: 'pass', asked: 0, held: [] };
  page.on('Fetch.requestPaused', async ({ requestId, request, responseStatusCode }) => {
    if (!route.on || responseStatusCode !== undefined || !/\/api\/version(?:$|\?)/.test(new URL(request.url).pathname + new URL(request.url).search)) return;
    route.asked++;
    if (route.mode === 'hold') return void route.held.push(requestId);
    if (route.mode === 'newer') return void page.send('Fetch.fulfillRequest', {
      requestId, responseCode: 200, responseHeaders: [{ name: 'content-type', value: 'application/json' }],
      body: Buffer.from(JSON.stringify({ build: 'def5678' })).toString('base64'),
    }).catch(() => {});
    if (route.mode === 'drop') return void page.send('Fetch.failRequest', { requestId, errorReason: 'ConnectionRefused' }).catch(() => {});
    if (typeof route.mode === 'number') return void page.send('Fetch.fulfillRequest', { requestId, responseCode: route.mode, responseHeaders: [{ name: 'content-type', value: 'text/plain' }], body: Buffer.from('refused').toString('base64') }).catch(() => {});
    page.send('Fetch.continueRequest', { requestId }).catch(() => {});
  });
  const release = async () => { const h = route.held.splice(0); for (const id of h) await page.send('Fetch.continueRequest', { requestId: id }).catch(() => {}); };
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
  try {
    await page.send('Fetch.enable', { patterns: [{ urlPattern: '*/api/version*', requestStage: 'Request' }] });
    await updates();
    const listening = await ev(LISTEN, SAID);
    const focused = await focusPill();
    const ready = await read();
    precondition('Settings > Updates open with a live region on the body and one inside the dialog before any press, and Check for updates holding the focus', listening && focused && !!ready.region && !!ready.bodyRegion, ready);

    // 1. While the check runs: Checking…, aria-busy, the focus kept, Checking for updates said; a second press asks nothing.
    route.mode = 'hold';
    await enter();
    await until(() => route.held.length === 1, 10000, 'the held version check').catch(() => {});
    await until(async () => ((await read()).said ?? []).length >= 1, 5000, 'the start to be said').catch(() => {});
    const during = await read();
    // What a screen reader is given: the dialog's region in the accessibility tree, not ignored (the body's, for the record:
    // on macOS it is left out while an aria-modal dialog is open, which is why the message goes inside).
    const heard = { dialog: await axOf(page, '.overlay [role=dialog] > [data-said]'), body: await axOf(page, SAID) };
    await enter();
    await wait(400);
    const askedDuring = route.asked;
    await release();
    route.mode = 'pass';
    await until(async () => (await read()).status === UP && ((await read()).said ?? []).length >= 2, 10000, 'the held check to answer').catch(() => {});
    const after = await read();
    check('while Check for updates runs, its line reads Checking…, the button is aria-busy, stays enabled and keeps the focus, "Checking for updates" is said once in the polite region inside the dialog (and not on the body), and a second Enter asks the server nothing more',
      during.status === 'Checking…' && during.busy === 'true' && !during.disabled && during.focused && during.region?.inDialog === true && during.region.role === 'status' && during.region.live === 'polite' && during.region.atomic === 'true' && during.region.count === 1 && during.bodyRegion?.body === true && during.bodyRegion.count === 1 && JSON.stringify(during.said) === JSON.stringify([CHECKING]) && JSON.stringify(during.where) === JSON.stringify(['dialog']) && askedDuring === 1,
      { during, askedDuring });
    check('while Settings is open, the region the message is said in is in the accessibility tree and not ignored',
      heard.dialog !== null && heard.dialog.ignored === false, heard);
    check(`after the check answers, the line reads "${UP}", aria-busy is gone, the focus is still on Check for updates, and the answer is said once, inside the dialog`,
      after.status === UP && after.busy === null && after.focused && JSON.stringify(after.said) === JSON.stringify([CHECKING, UP]) && JSON.stringify(after.where) === JSON.stringify(['dialog', 'dialog']), after);

    // 2. The same answer twice is said twice: one line per event, not one per change of words.
    await enter();
    await until(async () => ((await read()).said ?? []).length >= 4, 10000, 'the second check to be said').catch(() => {});
    const twice = await read();
    check(`a second press with the same answer is said again in the same region: ${CHECKING}, ${UP}, ${CHECKING}, ${UP}`,
      JSON.stringify(twice.said) === JSON.stringify([CHECKING, UP, CHECKING, UP]) && twice.where?.every((w) => w === 'dialog') && twice.region?.count === 1 && twice.bodyRegion?.count === 1 && twice.focused, twice);

    // Leave the dialog on the answer above. On returning to the tab the page checks once on its own.
    const shown = async (mode, status) => {
      route.mode = mode;
      const before = route.asked;
      await ev(() => document.dispatchEvent(new Event('visibilitychange')));
      await until(async () => route.asked > before && (await read()).status === status, 5000, 'Updates to follow the tab').catch(() => {});
      return { ...await read(), requests: route.asked - before };
    };
    const offer = 'A newer BarkBot is running (def5678) Reload';
    const changed = await shown('newer', offer);
    const current = await shown('pass', UP);
    check('Settings left open shows the new build and Reload on return, then clears the offer when current again',
      twice.status === UP && changed.requests === 1 && changed.status === offer && changed.button === 'Reload' &&
      current.requests === 1 && current.status === UP && !current.button, { changed, current });
    // A reply before the first frame. Count what survives to a frame, since LISTEN sees even a line removed immediately.
    const quick = await ev(async () => {
      const dialog = document.querySelector('.overlay [role=dialog]');
      const region = dialog.querySelector(':scope > [data-said]');
      const pill = [...dialog.querySelectorAll('.set-pill')].find((b) => b.textContent.trim() === 'Check for updates');
      const get = window.fetch, frames = [];
      const before = Number(region.dataset.said);
      window.fetch = (url, init) => url === '/api/version' ? Promise.resolve(new Response(null, { status: 503 })) : get(url, init);
      try { pill.click(); } finally { window.fetch = get; }
      for (let i = 0; i < 6; i++) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        frames.push(region.textContent);
      }
      return { frames, count: Number(region.dataset.said) - before, answer: dialog.querySelector('.set-uptodate').textContent.trim() };
    });
    const start = quick.frames.indexOf(CHECKING);
    check('a quick failure leaves Checking for updates in the dialog’s live region for a frame before the full error replaces it',
      quick.count === 2 && start >= 0 && /did not answer/.test(quick.answer) && quick.frames.at(-1) === quick.answer, quick);

    // 3. Each failure says whether pressing again can help; 401 asks to sign in again. Focus stays on the button.
    const CASES = [
      [503, 'unavailable', null, /did not answer.*Check for updates again/],
      [429, 'unavailable', null, /did not answer.*Check for updates again/],
      ['drop', 'unavailable', null, /did not answer.*Check for updates again/],
      [401, 'unauthorized', 'Sign in again', /sign-in has ended.*Sign in again/],
      [403, 'forbidden', null, /refused.*\(403\).*will not help/],
      [404, 'not-found', 'Reload', /\(404\).*Reload/],
      [502, 'unavailable', null, /did not answer.*Check for updates again/],
    ];
    const failures = [];
    for (const [mode, why, button, words] of CASES) {
      route.mode = mode;
      await ev(LISTEN, SAID);
      await focusPill();
      await enter();
      await until(async () => { const r = await read(); return r.failed === why && (r.said ?? []).length >= 2; }, 10000, `the ${mode} answer`).catch(() => {});
      const r = await read();
      const ok = r.failed === why && r.button === button && words.test(r.status ?? '') && r.focused && r.busy === null && r.said?.[0] === CHECKING && words.test(r.said?.[1] ?? '') && r.said.length === 2 && r.where?.every((w) => w === 'dialog');
      failures.push({ mode, ok, ...r });
    }
    route.mode = 'pass';
    check('503, 429, 502 and no answer read "did not answer… Check for updates again" with no button; 401 asks to sign in again with a Sign in again button; 403 says pressing again will not help, with no button; 404 offers Reload; each is said once in the live region and the focus stays on Check for updates',
      failures.every((f) => f.ok), failures.map(({ mode, ok, status, failed, button, focused, said, where }) => ({ mode, ok, status, failed, button, focused, said, where })));
    check('a lasting failure (401, 403, 404) never reads like one that passes (no "Check for updates again")',
      failures.filter((f) => typeof f.mode === 'number' && [401, 403, 404].includes(f.mode)).every((f) => !/Check for updates again/.test(f.status ?? '')), failures.map(({ mode, status }) => ({ mode, status })));

    // 4. Settings closed while the check runs: the answer is still said, in the same region.
    //    Escape waits for "Checking for updates" to be said in the dialog, not only for the held request:
    //    say() clears the region in one frame and says its line in the next, wherever it is heard then (said.ts),
    //    so an Escape inside those frames has the start said on the body too, by design
    //    (update-check.test.mjs). On a slow runner the request was held before the frames had passed.
    await ev(LISTEN, SAID);
    await focusPill();
    route.mode = 'hold';
    await enter();
    await until(() => route.held.length === 1, 10000, 'the held version check').catch(() => {});
    await until(async () => ((await read()).said ?? []).length >= 1, 5000, 'the start to be said before Escape').catch(() => {});
    const started = await read();
    await escape();
    await until(async () => !(await read()).open, 5000, 'Settings to close').catch(() => {});
    const closed = await read();
    await release();
    route.mode = 'pass';
    await until(async () => ((await read()).said ?? []).length >= 2, 10000, 'the answer after Settings closed').catch(() => {});
    const late = await read();
    check('Settings closed with Escape while a check runs: its answer is still said, once, in the live region on the body',
      !closed.open && late.bodyRegion?.body === true && late.bodyRegion.inDialog === false && late.bodyRegion.count === 1 && !late.bodyRegion.inert && JSON.stringify(late.said) === JSON.stringify([CHECKING, UP]) && JSON.stringify(late.where) === JSON.stringify(['dialog', 'body']), { started, closed, late });

    // 5. 390 px wide, dark and light: the longest line (403) wraps inside the dialog and the window, the
    //    button stays in reach; its text 4.5:1 or more and the focus ring 3:1 or more on what is behind them.
    const looks = [];
    // The ring is drawn on :focus-visible; DevTools forces it on the button, so the measure does not
    // hang on how the focus came there (a script's focus after a click does not show it).
    const forceRing = async (on) => {
      await ev(() => [...document.querySelectorAll('.overlay .set-pill')].find((x) => x.textContent.trim() === 'Check for updates')?.setAttribute('data-test-pill', ''));
      await page.send('DOM.enable').catch(() => {});
      await page.send('CSS.enable').catch(() => {});
      const doc = await page.send('DOM.getDocument', { depth: 0 }).catch(() => null);
      const node = doc && (await page.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '.overlay [data-test-pill]' }).catch(() => null));
      if (node?.nodeId) await page.send('CSS.forcePseudoState', { nodeId: node.nodeId, forcedPseudoClasses: on ? ['focus', 'focus-visible'] : [] }).catch(() => {});
      return !!node?.nodeId;
    };
    await updates();
    await size(390, 800);
    await until(async () => (await ev(() => innerWidth)) === 390, 5000, 'the window at 390 px').catch(() => {});
    try {
      route.mode = 403;
      await focusPill();
      await enter();
      await until(async () => (await read()).failed === 'forbidden', 10000, 'the 403 at 390 px').catch(() => {});
      route.mode = 'pass';
      const forced = await forceRing(true);
      for (const theme of ['dark', 'light']) {
        await ev((t) => document.documentElement.setAttribute('data-theme', t), theme);
        await wait(200);
        looks.push({ theme, forced, ...(await ev(MEASURE)) });
      }
      await forceRing(false);
    } finally {
      route.mode = 'pass';
      await ev(() => document.documentElement.removeAttribute('data-theme')).catch(() => {});
      await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    }
    check('at 390 px, dark and light, the 403 line wraps inside the dialog and the window (no sideways scroll) and Check for updates stays inside the window',
      looks.length === 2 && looks.every((l) => l.vw === 390 && l.line && l.line.r <= l.dialog.r + 0.5 && l.line.r <= l.vw && l.pill && l.pill.l >= 0 && l.pill.r <= l.vw && l.scroll <= l.vw), looks);
    check('the update line\'s text is 4.5:1 or more, and the focus ring on Check for updates 3:1 or more against the dialog, in dark and in light',
      looks.length === 2 && looks.every((l) => l.text >= 4.5 && l.ring >= 3 && l.ringStyle !== 'none' && l.ringWidth >= 2), looks.map(({ theme, text, ring, ringStyle, ringWidth }) => ({ theme, text, ring, ringStyle, ringWidth })));
  } finally {
    route.on = false;
    await release();
    await page.send('Fetch.disable').catch(() => {});
  }
}

// A node's place in the accessibility tree (DevTools Accessibility): ignored or not, and why. Null when it is not there.
async function axOf(page, selector) {
  try {
    await page.send('DOM.enable').catch(() => {});
    await page.send('Accessibility.enable').catch(() => {});
    const doc = await page.send('DOM.getDocument', { depth: 0 });
    const node = await page.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector });
    if (!node?.nodeId) return null;
    const tree = await page.send('Accessibility.getPartialAXTree', { nodeId: node.nodeId, fetchRelatives: false });
    const ax = tree?.nodes?.[0];
    return ax ? { ignored: !!ax.ignored, why: (ax.ignoredReasons ?? []).map((r) => r.name), role: ax.role?.value ?? null } : null;
  } catch {
    return null;
  }
}

// Where the update line and the button are at this width, and their contrast, read from the page.
const MEASURE = () => {
  const parse = (c) => {
    const m = c.match(/rgba?\(([^)]+)\)/);
    if (m) { const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p[3] ?? 1]; }
    const s = c.match(/color\(srgb ([^)]+)\)/);
    if (s) { const p = s[1].split(/[\s/]+/).filter(Boolean).map(Number); return [p[0] * 255, p[1] * 255, p[2] * 255, p[3] ?? 1]; }
    return null;
  };
  const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
  const backOf = (el) => {
    const layers = [];
    for (let e = el; e; e = e.parentElement) { const b = parse(getComputedStyle(e).backgroundColor); if (b && b[3] > 0) layers.push(b); if (b && b[3] === 1) break; }
    let c = [0, 0, 0, 1];
    for (const l of layers.reverse()) c = over(l, c);
    return c;
  };
  const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return Math.round(((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)) * 100) / 100; };
  const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; };
  const d = document.querySelector('.overlay [role=dialog]');
  const line = d?.querySelector('.set-uptodate');
  const pill = d && [...d.querySelectorAll('.set-pill')].find((b) => b.textContent.trim() === 'Check for updates');
  const lineBack = line ? backOf(line) : [0, 0, 0, 1];
  const text = line ? ratio(over(parse(getComputedStyle(line).color), lineBack), lineBack) : 0;
  const cs = pill ? getComputedStyle(pill) : null;
  // The ring sits outside the button (outline-offset): it is read against what is behind the button.
  const ringBack = pill?.parentElement ? backOf(pill.parentElement) : [0, 0, 0, 1];
  const ringColour = cs ? parse(cs.outlineColor) : null;
  const ring = ringColour ? ratio(over(ringColour, ringBack), ringBack) : 0;
  return { vw: innerWidth, scroll: document.documentElement.scrollWidth, dialog: box(d), line: box(line), pill: box(pill), focused: document.activeElement === pill, text, ring, ringStyle: cs?.outlineStyle ?? null, ringWidth: cs ? parseFloat(cs.outlineWidth) : 0 };
};
