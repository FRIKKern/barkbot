// Settings > General's switches flipped in one tab act in the other open tabs at once: setPref posts
// the flip on a BroadcastChannel and every page applies the flips it hears (routes/index.tsx).
// Two tabs as tabs-mute.mjs opens them: this page is A, a second tab B from CDP
// Target.createTarget. Control: before A's flip, plain Enter in B's Prompt sends.
// And back: B flips a switch in its own Settings, and A's, open all the while, stands as B left it.
const SID = '00000000-0000-4000-8000-0000000005e9';
const SEND = 'Send with ⌘↵';
const SWITCH = `.overlay [role=switch][aria-label="${SEND}"]`;
const PROMPT = 'main [role=textbox][aria-label="Prompt"]';
const box = (s) => { const b = document.querySelector(s); return b ? { text: b.innerText, chars: b.innerText.replace(/\n/g, '').trim().length } : null; };

export async function tabsPrefs({ check, precondition, connect, chromeJson, ev, open, base, click, until, wait, stub, host, session, freshStore }) {
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
  };
  stub.hosts = host(true); stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(SID)]; stub.failShow.clear();
  stub.opened = [];
  await open(`${base}/`);
  await until(() => stub.opened.includes(SID), 15000, 'the conversation to open in A').catch(() => {});
  // Settings > General in A, opened while A is the front tab.
  await clickOn('button[aria-label^="Open account menu"]');
  await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
  await clickOn('.overlay [data-test-settings]');
  await until(async () => !!(await ev((s) => document.querySelector(s), SWITCH)), 5000, 'Settings > General in A').catch(() => {});
  stub.opened = [];
  const browser = await connect(await chromeJson('version'));
  const { targetId } = await browser.send('Target.createTarget', { url: `${base}/` });
  const t = (await chromeJson('list')).find((x) => x.id === targetId);
  const b = await connect(t);
  const inB = () => b.evaluate(box, PROMPT).catch(() => null);
  const typeInB = async (text) => {
    await b.send('Page.bringToFront').catch(() => {});
    await b.evaluate((s) => { const p = document.querySelector(s); p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); p.focus(); }, PROMPT).catch(() => {});
    await b.send('Input.insertText', { text });
    await wait(200);
    const n = stub.sent.length;
    await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
    await b.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    await until(() => stub.sent.length > n, 3000, 'a send from B').catch(() => {}); await wait(300);
    return { sent: stub.sent.slice(n).map((m) => m.content), prompt: await inB() };
  };
  try {
    await until(() => stub.opened.includes(SID), 20000, 'the conversation to open in B').catch(() => {});
    await until(async () => (await inB()) !== null, 10000, "B's Prompt").catch(() => {});
    await wait(800);
    const ready = { a: await ev((s) => document.querySelector(s)?.getAttribute('aria-checked') ?? null, SWITCH), b: await inB() };
    precondition('the live page is open in two tabs, Settings > General open in A with Send with ⌘↵ off, Prompt in B', ready.a === 'false' && !!ready.b, ready);

    // Control: before the flip, Enter in B sends.
    const control = await typeInB('before the flip');
    check("control: before A's flip, plain Enter in tab B's Prompt sends the words once", JSON.stringify(control.sent) === JSON.stringify(['before the flip']), control);

    // A turns Send with ⌘↵ on; B hears it with no reload and no read of Barkpark.
    await ev((s) => document.querySelector(s)?.click(), SWITCH);
    await until(() => stub.prefs.get('barkbot.settings')?.sendWithCmdEnter === true, 5000, "A's flip to be saved").catch(() => {});
    await wait(300);
    const after = await typeInB('after the flip');
    check('turning Send with ⌘↵ on in tab A makes plain Enter in tab B\'s Prompt add a line instead of sending, without a reload (control: it sent before the flip)',
      control.sent.length === 1 && after.sent.length === 0 && after.prompt?.chars === 'after the flip'.length && /\n/.test(after.prompt?.text ?? ''), { control, after, saved: stub.prefs.get('barkbot.settings') ?? null });

    // B turns it off again in its own Settings. A's has been open since the start.
    const press = (s) => b.evaluate((x) => { const e = [...document.querySelectorAll(x)].find((y) => x !== '.overlay [role=menuitem]' || y.textContent.trim().startsWith('Settings')); e?.click(); return !!e; }, s).catch(() => false);
    const stands = { a: () => ev((s) => document.querySelector(s)?.getAttribute('aria-checked') ?? null, SWITCH), b: () => b.evaluate((s) => document.querySelector(s)?.getAttribute('aria-checked') ?? null, SWITCH).catch(() => null) };
    await press('button[aria-label^="Open account menu"]');
    await until(() => press('.overlay [role=menuitem]'), 3000, "the account menu in B").catch(() => {});
    await until(async () => (await stands.b()) !== null, 3000, 'Settings > General in B').catch(() => {});
    const both = { a: await stands.a(), b: await stands.b() };
    await press(SWITCH);
    await until(async () => (await stands.a()) === 'false', 3000, "A's switch to follow").catch(() => {});
    const back = { both, a: await stands.a(), b: await stands.b(), saved: stub.prefs.get('barkbot.settings')?.sendWithCmdEnter ?? null };
    check("turning Send with ⌘↵ off in tab B's Settings turns the switch off in tab A's Settings, open all the while (control: both said on before)",
      both.a === 'true' && both.b === 'true' && back.b === 'false' && back.a === 'false', back);
  } finally {
    stub.prefs.delete('barkbot.settings');
    await browser.send('Target.closeTarget', { targetId }).catch(() => {});
    b.close(); browser.close();
    await ev(() => document.querySelector('.overlay button[aria-label="Close dialog"]')?.click()).catch(() => {});
  }
}
