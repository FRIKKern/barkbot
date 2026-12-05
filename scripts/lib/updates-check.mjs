// Settings > Updates' Check for updates asks the server which build it runs (chat/version.ts) and
// compares it with the page's own: the app runs pinned (PINNED_VERSION), so it reads "You're up to
// date"; with the version call's answer rewritten in the browser to another build (DevTools Fetch,
// response stage) it reads "A newer BarkBot is running (abc1234)" with Reload, and Reload reloads
// the page. Before this the button did nothing and the line was a grey bar.
// Runs before the computer-goes-away block: that block's Fetch.requestPaused listener passes every
// paused request once it is done, and cdp.mjs has no way to take a listener off. This one only acts
// while armed, and is disarmed however its step ends, so a retry or a later Fetch user is not touched.
import { PINNED_VERSION } from './pinned-version.mjs';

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
  precondition('Settings > Updates opened on the live page, its line a placeholder before Check for updates', before.head === 'Updates' && before.bar, before);
  await press();
  await until(async () => /up to date/.test((await read()).status ?? ''), 10000, 'the check to answer').catch(() => {});
  const same = await read();
  check(`Check for updates on the live page, the server running the page's own build (${PINNED_VERSION}), reads "You're up to date" with no Reload`, same.status === "You're up to date" && !same.reload && !same.bar, { before, same });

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
