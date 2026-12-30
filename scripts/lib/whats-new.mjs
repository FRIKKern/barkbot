// Settings > Updates' notes mark opens What's new on the live page: what the newest changes to the
// app in this build did, newest first (app/running-build.ts reads them from git; scripts/running-build.test.mjs has which). Before
// this the mark was a dead icon. A second press closes the list, and so does Escape, which leaves
// Settings open and the focus on the mark. Control: the oracle-settings-updates scene keeps the
// plain captured mark, no button. Escape with the focus outside the list and its mark: escapeAnywhere, below.
import { readBuild } from '../../app/running-build.ts';

export async function whatsNew({ check, precondition, ev, open, base, click, key, wait, until, stub, host }) {
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
    return !!at;
  };
  const MARK = '.overlay [role=dialog] button.set-notes';
  const read = () => ev((m) => {
    const d = document.querySelector('.overlay [role=dialog]');
    const b = d?.querySelector(m.replace('.overlay [role=dialog] ', ''));
    const list = d?.querySelector('.set-whatsnew-list');
    return {
      head: d?.querySelector('.set-head h2')?.textContent ?? null,
      mark: !!b,
      expanded: b?.getAttribute('aria-expanded') ?? null,
      rows: list ? [...list.querySelectorAll('li')].map((li) => li.textContent) : null,
      focused: !!b && document.activeElement === b,
    };
  }, MARK);
  const newest = readBuild()?.changes?.[0] ?? '';

  stub.hosts = host(true);
  await open(`${base}/`);
  await until(async () => (await ev(() => !!document.querySelector('button[aria-label^="Open account menu"]') && document.querySelector('.computer-state')?.textContent === 'Asleep')), 30000, 'the live page with its computer').catch(() => {});
  await wait(300);
  await clickOn('button[aria-label^="Open account menu"]');
  await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
  await clickOn('.overlay [data-test-settings]');
  await ev(() => [...document.querySelectorAll('.overlay .set-tab')].find((b) => b.textContent.trim() === 'Updates')?.setAttribute('data-test-tab', 'Updates'));
  await clickOn('.overlay [data-test-tab="Updates"]');
  const shut = await read();
  precondition('Settings > Updates opened on the live page with its notes mark a button, the list closed', shut.head === 'Updates' && shut.mark && shut.rows === null && newest !== '', { shut, newest });

  await clickOn(MARK);
  const opened = await read();
  await key('Escape');
  await wait(200);
  const escaped = await read();
  await clickOn(MARK);
  const again = await read();
  await clickOn(MARK);
  const pressed = await read();
  // The press on the mark, the list shut. Check for updates is answered with another build here, so that the line under the mark holds its
  // Reload. A square of 24 must fit somewhere round the mark where its four corners and its middle all meet it; the info mark beside it,
  // the line under it, right below the mark and along its whole width, Reload and Check for updates must each be met, not the mark.
  await until(() => ev(() => !document.querySelector('.set-whatsnew-list')), 3000, 'the list to go').catch(() => {});
  await ev(() => {
    const real = window.fetch;
    window.fetch = (input, init) => (new URL(input?.url ?? input, location.href).pathname === '/api/version' ? Promise.resolve(Response.json({ build: 'another' })) : real(input, init));
    [...document.querySelectorAll('.overlay [role=dialog] button')].find((b) => b.textContent.trim() === 'Check for updates')?.click();
  });
  await until(() => ev(() => !!document.querySelector('.overlay .set-uptodate button.link')), 3000, 'Reload').catch(() => {});
  const press = await ev((m) => {
    const mark = document.querySelector(m), r = mark.getBoundingClientRect(), line = document.querySelector('.overlay .set-uptodate'), under = line.getBoundingClientRect();
    const at = (x, y) => document.elementFromPoint(x, y), meets = (x, y) => !!at(x, y) && mark.contains(at(x, y));
    const square = (left, top) => [[0.25, 0.25], [23.75, 0.25], [0.25, 23.75], [23.75, 23.75], [12, 12]].every(([x, y]) => meets(left + x, top + y));
    let room = false;
    for (let x = r.right - 24; x <= r.left && !room; x++) for (let y = r.bottom - 24; y <= r.top && !room; y++) room = square(x, y);
    const whole = (e) => { if (!e) return null; const b = e.getBoundingClientRect(); return [[b.left + 1, b.top + b.height / 2], [b.right - 1, b.top + b.height / 2], [b.left + b.width / 2, b.top + 1], [b.left + b.width / 2, b.bottom - 1], [b.left + b.width / 2, b.top + b.height / 2]].every(([x, y]) => e.contains(at(x, y))); };
    const spans = []; for (let x = r.left - 12; x <= r.right + 12; x += 2) spans.push(meets(x, under.top + 0.25));
    const update = [...document.querySelectorAll('.overlay [role=dialog] button')].find((b) => b.textContent.trim() === 'Check for updates'), u = update?.getBoundingClientRect();
    return { shut: !document.querySelector('.set-whatsnew-list'), drawn: [r.width, r.height], room, info: whole(mark.closest('.set-label').querySelector('span.set-info')), line: spans.length > 0 && !spans.includes(true),
      reload: whole(line.querySelector('button.link')), update: !!u && update.contains(at(u.left + 1, u.top + u.height / 2)) && update.contains(at(u.left + u.width / 2, u.top + 1)) };
  }, MARK);

  await open(`${base}/gate/oracle-settings-updates`);
  await until(async () => (await read()).head === 'Updates', 15000, 'the oracle-settings-updates scene').catch(() => {});
  const gate = { ...(await read()), plain: await ev(() => !!document.querySelector('.overlay [role=dialog] span.set-notes')) };

  check(`pressing Updates' notes mark opens What's new, newest first: its first row is what the newest change to the app in this checkout did ('${newest}'), at most 12 rows`, opened.expanded === 'true' && opened.rows?.[0] === newest && opened.rows.length <= 12, { opened, newest });
  check("Escape closes What's new, Settings stays open on Updates, and the focus is on the mark", escaped.rows === null && escaped.expanded === 'false' && escaped.head === 'Updates' && escaped.focused, escaped);
  check("a second press on the mark closes What's new (control: the press before it opened it again)", again.rows?.[0] === newest && pressed.rows === null && pressed.expanded === 'false', { again, pressed });
  check('a press on the mark takes a whole square of 24 round the 16 drawn (WCAG 2.5.8), and nothing of the info mark, the line under it, Reload or Check for updates',
    press.shut && press.drawn.join() === '16,16' && press.room && press.info && press.line && press.reload === true && press.update, press);
  check('control: the oracle-settings-updates scene keeps the captured notes mark, no button', gate.head === 'Updates' && !gate.mark && gate.plain, gate);

  await escapeAnywhere({ check, precondition, ev, open, base, click, key, until, newest });
}

// Escape with What's new open and the focus not on its mark: on the dialog, and in Search settings, where Command+F puts it. Before, the
// whole of Settings closed. The dialog stands in for Safari, which is said to give a pressed button no focus: this check puts the focus
// there itself, and Safari is not tried. One Escape takes one layer: words in the search field first when it has the focus, then the
// list, then Settings. Controls, the same before and after: the search field's words go alone, and with the list closed Escape closes
// Settings. Where a red step closed Settings, the next one opens it again. Nothing is written on the page to find a control by, and the
// page is loaded anew at the end, red or green: no words, open list or kept section is left on it.
async function escapeAnywhere({ check, precondition, ev, open, base, click, key, until, newest }) {
  // A wait that runs out is told by its words, and every check and precondition below that waits holds them to be null.
  const late = (fn, what, ms = 10000) => until(fn, ms, what).then(() => null, (e) => e.message);
  const DIALOG = '.overlay [role=dialog][aria-label="BarkBot settings"]', MARK = `${DIALOG} button[aria-label="What's new"]`, NAMED = 'input[aria-label="Search settings"]', FIELD = `${DIALOG} ${NAMED}`;
  // The search field is read only where it is the one field of its name on the whole page and stands in Settings: with two, or none, it has
  // no words and never the focus here. `led`: the list of matches is the one that field says it leads to (aria-controls).
  const read = () => ev((dialog, button, input, named) => {
    const d = document.querySelector(dialog), mark = document.querySelector(button), on = document.activeElement;
    const fields = document.querySelectorAll(named).length, field = fields === 1 ? document.querySelector(input) : null;
    const list = d?.querySelector('[role=region][aria-label="What\'s new"]'), hits = d?.querySelector('[role=listbox][aria-label="Matching settings"]');
    return {
      settings: !!d,
      layers: document.querySelectorAll('.overlay :is([role=dialog], [role=menu])').length,
      head: d?.querySelector('.set-head h2')?.textContent ?? null,
      expanded: mark?.getAttribute('aria-expanded') ?? null,
      first: list?.querySelector('li')?.textContent ?? null,
      list: !!list,
      fields,
      words: field?.value ?? null,
      hits: hits ? hits.querySelectorAll('[role=option]').length : null,
      led: !!field && !!hits && field.getAttribute('aria-controls') === hits.id,
      focus: !d ? 'no Settings' : on === d ? 'dialog' : on === mark ? 'mark' : field && on === field ? 'search' : on?.tagName ?? null,
    };
  }, DIALOG, MARK, FIELD, NAMED);
  const isOpen = (s) => s.layers === 1 && s.head === 'Updates' && s.list && s.expanded === 'true' && s.first === newest;
  const isShut = (s) => s.layers === 1 && s.head === 'Updates' && !s.list && s.expanded === 'false';
  // Presses the middle of the one control that `sel` and its words (null: any) name, once it stands still over two frames and is what
  // lies under that point. None, or more than one, is never pressed.
  const press = async (what, sel, words = null) => {
    let seen = null;
    const missing = await late(async () => {
      seen = await ev(async (s, w) => {
        const named = () => [...document.querySelectorAll(s)].filter((e) => w === null || e.textContent.trim() === w);
        const where = () => { const [e, more] = named(); if (!e || more) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return r.width && r.height ? [r.x + r.width / 2, r.y + r.height / 2] : null; };
        const first = where();
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const then = where();
        const met = !!then && named()[0].contains(document.elementFromPoint(...then));
        return { count: named().length, met, at: first && met && first.join() === then.join() ? then : null };
      }, sel, words);
      return seen.count === 1 && !!seen.at;
    }, what);
    precondition(`exactly one of ${what} is there, still and free to press`, missing === null && seen?.count === 1, { missing, seen });
    await click(...seen.at);
  };
  // Escape with the page as `from` says, then the state once `then` holds. Whatever else the key does it has done by that read: the page
  // has answered both its press and its release (key), and has drawn twice since `then` held.
  const escape = async (what, from, then) => {
    const before = await read();
    precondition(`before Escape: ${what}`, from(before), before);
    await key('Escape');
    const ranOut = await late(async () => then(await read()), `what Escape does with ${what}`);
    await ev(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))));
    return { ranOut, ...(await read()) };
  };
  // Settings on Updates with the list closed: as it stands, or opened from the account menu.
  const onUpdates = async () => {
    const now = await read();
    if (!now.settings) {
      precondition('nothing is open before the account menu', now.layers === 0, now);
      await press('the account menu', 'button[aria-label^="Open account menu"]');
      await press("the account menu's Settings", '.overlay [role=menuitem]', 'Settings');
      await press("Settings' Updates", `${DIALOG} nav[aria-label="Settings sections"] button`, 'Updates');
    }
    const ranOut = await late(async () => isShut(await read()), "Updates with What's new closed");
    precondition("Settings is open on Updates, What's new closed", ranOut === null, { ranOut, ...(await read()) });
  };
  const openList = async () => {
    await onUpdates();
    await press('the notes mark', MARK);
    const ranOut = await late(async () => isOpen(await read()), "What's new to open");
    precondition("a press on the notes mark opens What's new", ranOut === null, { ranOut, ...(await read()) });
  };

  try {
    await open(`${base}/`);
    const ready = await late(() => ev(() => !!document.querySelector('button[aria-label^="Open account menu"]') && document.querySelector('.computer-state')?.textContent === 'Asleep'), 'the live page with its computer', 30000);
    precondition('the live page is up, Settings not open', ready === null && !(await read()).settings, { ready });

    await openList();
    await ev((sel) => document.querySelector(sel)?.focus(), DIALOG);
    const dialog = await escape("What's new open and the focus on the dialog", (s) => isOpen(s) && s.focus === 'dialog', (s) => !s.list);
    check("Escape with the focus on the dialog (put there by this check, in place of Safari) closes What's new alone: Settings stays open on Updates, the focus on the mark", dialog.ranOut === null && isShut(dialog) && dialog.focus === 'mark', dialog);

    await openList();
    const empty = await read();
    precondition('exactly one Search settings is on the page, in Settings, and it is empty before the word is typed', empty.fields === 1 && empty.words === '' && empty.hits === null, empty);
    await ev((sel) => { document.querySelector(sel)?.focus(); document.execCommand('insertText', false, 'update'); }, FIELD);
    const typed = await late(async () => { const s = await read(); return s.words === 'update' && s.hits > 0 && s.led; }, 'the matches for the typed word');
    precondition('the word typed in that one field shows matches in the list it leads to', typed === null, { typed, ...(await read()) });
    const words = await escape("What's new open and words in Search settings", (s) => isOpen(s) && s.focus === 'search' && s.words === 'update' && s.hits > 0 && s.led, (s) => s.hits === null);
    check("control: Escape in Search settings with words in it empties the field alone: What's new stays open, the focus in the field", words.ranOut === null && isOpen(words) && words.words === '' && words.focus === 'search', words);
    const field = await escape("What's new open and the focus in the empty Search settings", (s) => isOpen(s) && s.focus === 'search' && s.words === '' && s.hits === null, (s) => !s.list);
    check("the next Escape there closes What's new alone: Settings stays open on Updates, the focus on the mark", field.ranOut === null && isShut(field) && field.focus === 'mark', field);

    await onUpdates();
    const closed = await escape("Settings open on Updates and What's new closed", isShut, (s) => !s.settings);
    check("control: Escape with What's new closed closes Settings", closed.ranOut === null && !closed.settings && closed.layers === 0, closed);
  } finally {
    await open(`${base}/`);
  }
}
