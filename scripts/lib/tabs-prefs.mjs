// Settings > General's switches flipped in one tab act in the other open tabs at once: setPref posts
// the flip on a BroadcastChannel and every page applies the flips it hears (routes/index.tsx).
// Two tabs as tabs-mute.mjs opens them: this page is A, a second tab B from CDP
// Target.createTarget. Control: before A's flip, plain Enter in B's Prompt sends.
// And back: B flips a switch in its own Settings, and A's, open all the while, stands as B left it.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const SID = '00000000-0000-4000-8000-0000000005e9';
const SEND = 'Send with ⌘↵';
const SWITCH = `.overlay [role=switch][aria-label="${SEND}"]`;
const PROMPT = 'main [role=textbox][aria-label="Prompt"]';
const box = (s) => { const b = document.querySelector(s); return b ? { text: b.innerText, chars: b.innerText.replace(/\n/g, '').trim().length } : null; };

export async function tabsPrefs({ check, precondition, connect, chromeJson, ev, open, base, click, until, wait, stub, host, session, freshStore, leftDialogs }) {
  const runner = { check, connect, chromeJson, ev, base, until, stub, host, session, leftDialogs };
  await freshPick(runner, false);
  await freshPick(runner, true);
  await freshPick(runner, false, 'idle');
  await freshPick(runner, false, 'refused');
  await freshPick(runner, false, 'pending');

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

    // A turns spelling off. B sees it and turns it back on before A's write lands.
    const key = 'barkbot.settings', spell = '.overlay [role=switch][aria-label="Check spelling while typing"]';
    const checked = (s) => document.querySelector(s)?.getAttribute('aria-checked');
    const held = { key, field: 'spellCheck', max: 3000 }, previous = stub.holdPut;
    await until(() => stub.prefs.get(key)?.sendWithCmdEnter === false, 5000, 'the preceding switch saved');
    const start = stub.writes.length;
    const writes = () => stub.writes.slice(start).filter((w) => w.key === key && w.body.field === held.field).map((w) => w.body.item);
    try {
      stub.holdPut = held;
      await ev((s) => document.querySelector(s).click(), spell);
      await until(async () => held.pending && await b.evaluate(checked, spell) === 'false', 5000, 'B to see spelling off while A is saving');
      await press(spell);
      await until(async () => await ev(checked, spell) === 'true' && await b.evaluate(checked, spell) === 'true', 5000, 'both tabs to show spelling on');
      await until(() => held.done && writes().length >= 2, 8000, 'both spelling writes to land');
    } finally {
      held.pending?.();
      stub.holdPut = previous;
    }
    const saved = stub.prefs.get(key)?.spellCheck, reads = stub.readKeys.length;
    await open(`${base}/`);
    const enabled = await ev((s) => {
      const prompt = document.querySelector(s);
      return !!prompt && prompt.getAttribute('spellcheck') !== 'false';
    }, PROMPT);
    check('turning spelling back on in B while A saves off leaves spelling on after a reload',
      JSON.stringify(writes()) === '[false,true]' && saved === true && stub.readKeys.slice(reads).includes(key) && enabled,
      { writes: writes(), saved, enabled });
  } finally {
    stub.prefs.delete('barkbot.settings');
    await browser.send('Target.closeTarget', { targetId }).catch(() => {});
    b.close(); browser.close();
    await ev(() => document.querySelector('.overlay button[aria-label="Close dialog"]')?.click()).catch(() => {});
  }
}

// A different device can change the store but cannot reach this page's channel.
// Give each case its own storage, document and sessions, including on a retry.
async function freshPick({ check, connect, chromeJson, ev, base, until, stub, host, session, leftDialogs }, recovery, retry) {
  const rule = ({
    idle: 'Check again with no pending save takes the new Send setting from another computer',
    refused: 'a refused switch after Check again stays on locally with Try again and stays off in the store',
    pending: 'Check again reads off before the save lands, yet Enter adds a line and Command+Enter sends both lines once',
  })[retry] ?? (recovery
    ? 'after a failed settings read on Ada, picking Bea removes the warning and shows the saved switches'
    : 'Enter sends on Ada, then a switch saved elsewhere shows on for Bea and Enter adds a line until Command+Enter');
  const key = 'barkbot.settings', warning = 'Your settings could not be read, so the defaults are shown';
  const bot = (name) => ({ name, id: randomUUID(), sid: randomUUID(), row: name + ' ' + randomUUID() });
  const ada = bot('Ada'), bea = bot('Bea'), bots = [ada, bea];
  const before = { ...stub }, seen = {}, errors = [];
  const field = 'sendWithCmdEnter', held = { key, field, max: 60000 };
  const writes = () => stub.writes.filter((w) => w.key === key).map(({ method, body, failed }) => ({ method, body, failed }));
  const patch = { method: 'PATCH', body: { op: 'set', field, item: true }, failed: retry === 'refused' };
  let browser, browserContextId, page, front;
  const record = (e) => errors.push(e.message ?? String(e));
  try {
    const url = await ev(() => location.href);
    front = (await chromeJson('list')).find((t) => t.type === 'page' && t.url === url)?.id;
    assert.ok(front, 'original tab');
    browser = await connect(await chromeJson('version'));
    ({ browserContextId } = await browser.send('Target.createBrowserContext', { disposeOnDetach: true }));
    const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank', browserContextId });
    let target;
    await until(async () => {
      const tabs = (await chromeJson('list')).filter((t) => t.type === 'page');
      seen.tabs = tabs.length;
      target = tabs.find((t) => t.id === targetId);
      return !!target;
    }, 20000, 'the isolated tab');
    page = await connect(target);
    await page.send('Page.bringToFront');

    Object.assign(stub, {
      hosts: host(true), fleet: 'idle', sessions: bots.map((b) => session(b.sid)), rowsBy: new Map(),
      prefs: new Map(), fail: new Map(), failShow: new Map(), idem: new Map(),
      opened: [], lastIds: [], shown: [], fullReads: [], rowReads: [], readKeys: [], writes: [], sent: [], to: [], keyed: [],
    });
    stub.prefs.set('barkbot.bots', { ids: bots.map((b) => b.id) });
    for (const b of bots) {
      stub.prefs.set('barkbot.bot.' + b.id, { name: b.name, host_id: stub.hosts[0].id, session_id: b.sid, created_at: '2026-11-15T09:00:00Z' });
      stub.rowsBy.set(b.sid, [{ seq: 1, role: 'user', source_markdown: b.row }]);
    }
    stub.prefs.set(key, { notify: false, sendWithCmdEnter: false, spellCheck: true });
    if (recovery) stub.fail.set('GET ' + key, 500);

    const observe = () => page.evaluate((prompt, cmd) => {
      const p = document.querySelector(prompt), log = document.querySelector('.transcript');
      const error = log?.querySelector('.chat-error');
      const menu = [...document.querySelectorAll('.overlay [role=menuitem]')].some((x) => x.textContent.trim().startsWith('Settings'));
      return {
        document: performance.timeOrigin, bot: new URLSearchParams(location.search).get('bot'), log: log?.dataset.botId,
        rows: [...document.querySelectorAll('.transcript .bubble-user:not([data-sending]) .bubble-text')].map((x) => x.textContent),
        box: p?.dataset.bot, text: p?.innerText, focused: p === document.activeElement, spell: p?.getAttribute('spellcheck'),
        editable: p?.isContentEditable && !!p.getClientRects().length && !p.closest('[inert]'),
        error: error?.getClientRects().length ? error.innerText : null, menu,
        retry: document.querySelector('.load-failed button')?.textContent,
        notes: log?.querySelectorAll('.setting-again[data-field="sendWithCmdEnter"]').length,
        cmd: document.querySelector(cmd)?.getAttribute('aria-checked'),
        spelling: document.querySelector('.overlay [role=switch][aria-label="Check spelling while typing"]')?.getAttribute('aria-checked'),
      };
    }, PROMPT, SWITCH);
    const see = async (what, ready) => {
      await until(async () => ready(seen.last = await observe()), 25000, what);
      return seen.last;
    };
    const click = (selector) => page.evaluate((s) => document.querySelector(s).click(), selector);
    const settings = async (flip = false) => {
      await click('button[aria-label^="Open account menu"]');
      await see('the account menu', (s) => s.menu);
      await page.evaluate(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((x) => x.textContent.trim().startsWith('Settings')).click());
      const { cmd, spelling } = await see('both switches', (s) => s.cmd && s.spelling);
      if (flip) {
        assert.equal(cmd, 'false');
        assert.deepEqual(writes(), []);
        await click(SWITCH);
        await see('Send with Command+Enter turned on', (s) => s.cmd === 'true');
      }
      await click('.overlay button[aria-label="Close dialog"]');
      await see('Settings to close and release Prompt', (s) => !s.cmd && !s.menu && s.editable);
      return { cmd, spelling };
    };
    const loaded = (b, offset) => see(b.name + ' with a fresh settings GET, her row and an empty Prompt', (s) =>
      stub.readKeys.slice(offset).includes(key) && stub.opened.includes(b.sid) && s.bot === b.id && s.log === b.id &&
      s.rows.includes(b.row) && s.box === b.id && s.editable && s.text === '');
    const type = async (text, want = text) => {
      await page.send('Input.insertText', { text });
      await see('the exact text in the focused Prompt', (s) => s.focused && s.text === want);
    };
    const enter = async (cmd = false) => {
      const event = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, modifiers: cmd ? 4 : 0 };
      try {
        await page.send('Input.dispatchKeyEvent', { ...event, type: cmd ? 'rawKeyDown' : 'keyDown', text: cmd ? '' : '\r' });
      } finally {
        await page.send('Input.dispatchKeyEvent', { ...event, type: 'keyUp' });
      }
    };
    const posts = () => stub.keyed.map(({ to, content }) => [to, content]);
    const accepted = async (b, text, offset) => {
      await see(b.name + ' to accept the message and finish sending', (s) =>
        stub.sent.slice(offset).some((m) => m.content === text) && s.box === b.id && s.text === '' && s.rows.includes(text));
    };

    // The runner's leave listens on the original tab. This navigation belongs to the isolated one.
    const leave = leftDialogs(page, { owner: () => 'tabs-prefs', fault: record });
    await leave(() => page.send('Page.navigate', { url: base + '/?bot=' + ada.id }));
    seen.ada = await loaded(ada, 0);
    seen.before = await settings();
    assert.deepEqual(seen.before, { cmd: 'false', spelling: 'true' });
    const expected = [];
    if (recovery) {
      assert.ok(seen.ada.error?.startsWith(warning), 'the read warning on Ada');
      stub.fail.delete('GET ' + key);
    } else if (!retry) {
      const control = 'control ' + randomUUID();
      await page.evaluate((s) => document.querySelector(s).focus(), PROMPT);
      await type(control);
      assert.deepEqual(posts(), []);
      await enter();
      await accepted(ada, control, 0);
      expected.push([ada.sid, control]);
      assert.deepEqual(posts(), expected);
      assert.deepEqual(stub.to, [ada.sid]);
      assert.equal(stub.sent.length, 1);
    }

    assert.ok(!stub.opened.includes(bea.sid), 'Bea has not been opened');
    if (retry === 'pending') {
      stub.holdPut = held;
      await settings(true);
      await until(() => !!held.pending, 15000, 'the switch PATCH held before writing');
      assert.deepEqual(writes(), [patch]);
      assert.equal(stub.prefs.get(key)[field], false);
    }
    // A bot-list failure only gives a notice. The computer list brings up Check again.
    if (retry) stub.failHosts = true;
    else stub.prefs.set(key, { ...stub.prefs.get(key), sendWithCmdEnter: true, spellCheck: !recovery });
    let start = stub.readKeys.length;
    const hosts = stub.hostReads;
    await click('.rail-list [data-bot="' + bea.id + '"] .rail-tile');
    if (retry) {
      seen.failure = await see('the failed pick', (s) => stub.hostReads > hosts && s.bot === bea.id && s.retry === 'Check again' && !s.box);
      stub.failHosts = false;
      assert.ok(!stub.opened.includes(bea.sid));
      // Only the retry can return spelling off. The pending field must still be off in that very read.
      assert.equal(stub.prefs.get(key)[field], false);
      stub.prefs.set(key, { ...stub.prefs.get(key), spellCheck: false, ...(retry === 'idle' && { sendWithCmdEnter: true }) });
      start = stub.readKeys.length;
      await page.evaluate(() => { const b = document.querySelector('.load-failed button'); b.focus(); b.click(); });
    }
    seen.bea = await loaded(bea, start);
    assert.equal(seen.bea.document, seen.ada.document, 'the pick did not reload the page');
    if (retry) {
      assert.equal(seen.bea.spell, 'false');
      assert.equal(seen.bea.focused, true);
      assert.equal(seen.bea.error, null);
      assert.equal(seen.bea.notes, 0);
      assert.equal(stub.prefs.get(key)[field], retry === 'idle');
      if (retry === 'pending') {
        seen.waiting = await settings();
        assert.ok(held.pending && !held.done, 'the PATCH still waits after Bea drew the retry');
        held.pending();
        assert.equal(stub.prefs.get(key)[field], true);
      } else if (retry === 'refused') {
        stub.fail.set('PATCH ' + key, 422);
        await settings(true);
        seen.refusal = await see('one Send warning with Try again', (s) => s.notes === 1 && s.error?.includes(SEND) && s.error.includes('Try again'));
        assert.deepEqual(writes(), [patch]);
        assert.equal(stub.prefs.get(key)[field], false);
      }
    }
    seen.after = await settings();
    if (recovery) {
      assert.deepEqual([seen.bea.error, seen.bea.spell, seen.after], [null, 'false', { cmd: 'true', spelling: 'false' }]);
    } else {
      const first = 'first ' + randomUUID(), last = 'last ' + randomUUID(), both = first + '\n' + last;
      await page.evaluate((s) => document.querySelector(s).focus(), PROMPT);
      await type(first);
      assert.deepEqual(posts(), expected);
      const sent = stub.sent.length;
      await enter();
      seen.enter = await see('a line break or a post of the first line', (s) =>
        (s.text?.trim() === first && s.text.includes('\n')) || stub.sent.slice(sent).some((m) => m.content === first));
      if (stub.sent.length > sent) await accepted(bea, first, sent);
      assert.deepEqual([seen.after.cmd, posts()], ['true', expected], 'Send with ⌘↵ on and no post from plain Enter');
      if (retry === 'pending') assert.deepEqual(seen.waiting, { cmd: 'true', spelling: 'false' });
      await type(last, both);
      assert.deepEqual(posts(), expected);
      const command = stub.sent.length;
      assert.equal(command, sent);
      await enter(true);
      await accepted(bea, both, command);
      expected.push([bea.sid, both]);
    }
    assert.deepEqual(posts(), expected);
    assert.deepEqual(stub.to, expected.map(([to]) => to));
    assert.deepEqual(stub.sent.map((m) => m.content), expected.map(([, words]) => words));
    assert.deepEqual(writes(), retry === 'pending' || retry === 'refused' ? [patch] : []);
    if (retry) {
      assert.equal(stub.prefs.get(key)[field], retry !== 'refused');
      assert.equal((await observe()).notes, retry === 'refused' ? 1 : 0);
    }
  } catch (e) {
    record(e);
  } finally {
    held.pending?.();
    stub.failHosts = before.failHosts;
    if (!('holdPut' in before)) delete stub.holdPut;
    try {
      page?.close();
      if (browserContextId) await browser.send('Target.disposeBrowserContext', { browserContextId });
      if (page) await until(() => {
        seen.live = stub.streams.filter((s) => bots.some((b) => b.sid === s.sid)).map((s) => s.sid);
        return !seen.live.length;
      }, 20000, 'the isolated tab to release its streams');
    } catch (e) { record(e); }
    try {
      if (browser && front) await browser.send('Target.activateTarget', { targetId: front });
    } catch (e) { record(e); }
    browser?.close();
    if (errors.length && stub.prefs !== before.prefs) Object.assign(seen, {
      opened: stub.opened, reads: stub.readKeys, posts: stub.keyed.map(({ to, content }) => [to, content]),
      accepted: stub.sent.map((m) => m.content), to: stub.to, settings: stub.prefs.get(key), writes: stub.writes.filter((w) => w.key === key),
    });
    Object.assign(stub, before);
    if (!('lastIds' in before)) delete stub.lastIds;
  }
  check(rule, errors.length === 0, { errors, seen });
}
