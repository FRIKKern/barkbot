// A reply lands while a message's menu is open (app/src/components/MessageActions.tsx) and the conversation follows it: the menu
// still shuts, and the focus goes back to that message's More. Typing there still goes to Prompt, even the first letter and its repeats.
// The conversation stays at its end, also when the reply is so tall that More is far out of sight.
// A wheel that shuts the menu gives the focus back too. A wheel down at the end leaves the menu open until a reply moves More.
// Controls: Escape gives the focus to More and the next letter is written; once the focus has left More the next letter is written,
// also when the focus is back on that same More, and when its menu has been opened again and shut with Escape;
// the focus put elsewhere while the menu is open stays there; a press on Prompt takes it; scrolled up, a reply moves nothing and
// the menu stays, its keys at work.
// A later letter must arrive in Prompt before we compare the whole word.
// How the time is held: "in the first moment" is not left to how fast this machine is. The page notes when the scroll shut the menu,
// and a key sent with `at` is given that time plus `at` ms as its own (`timeStamp`), before the app hears it. The late word has its
// real time: it is sent once the page's clock is well past the half second, and a slow machine only makes that later.
// Run inside the stand-in's open conversation (behaviour.mjs, after message-copy-focus), at 1042 x 760.
const TALL = Array.from({ length: 40 }, (_, i) => `Part ${i + 1} of a reply taller than the window.`).join('\n\n');

export async function messageMenuFollow({ check, precondition, ev, open, base, until, key, stub, page, windowFocus, session }) {
  const look = () => ev(() => {
    const t = document.querySelector('.transcript'), p = document.querySelector('.prompt'), a = document.activeElement, m = document.querySelector('.msg-menu');
    const rows = [...document.querySelectorAll('.transcript [data-key]')], more = rows.at(-1)?.querySelector('.msg-action[data-act=more]');
    return {
      focus: !a || a === document.body ? 'page' : a === p ? 'Prompt' : a === t ? 'conversation' : a.closest('.msg-menu') ? `menu: ${a.textContent.trim()}` : a.matches('.msg-action[data-act=more]') ? `More of ${a.closest('[data-key]')?.dataset.key}` : a.getAttribute('aria-label') ?? a.tagName,
      menu: !!m, expanded: t?.querySelector('.msg-action[aria-expanded=true]')?.closest('[data-key]')?.dataset.key ?? null,
      prompt: p?.innerText.trim() ?? null, rows: rows.length, last: rows.at(-1)?.dataset.key ?? null, more: !!more,
      gap: t ? t.scrollHeight - t.clientHeight - t.scrollTop : null, top: t?.scrollTop ?? null, over: t ? t.scrollHeight - t.clientHeight : null, jump: !!document.querySelector('.jump-latest'),
    };
  });
  // How far down the window a message's More stands.
  const moreAt = (row) => ev((k) => document.querySelector(`[data-key="${k}"] .msg-action[data-act=more]`)?.getBoundingClientRect().top ?? null, row);
  const stroke = (c, kind, more = {}) => page.send('Input.dispatchKeyEvent', { type: kind, key: c, code: `Key${c.toUpperCase()}`, windowsVirtualKeyCode: c.toUpperCase().charCodeAt(0), ...(kind === 'keyDown' && { text: c, unmodifiedText: c }), ...more });
  // `at`: the key's own time, in ms after the menu was shut; without it, its real one. `held`: as many repeats, `heldAt` after.
  const heard = () => ev(() => window.__keys);
  const stamp = (at) => ev((at) => { window.__at = at; }, at);
  const letter = async (c, { at = null, held = 0, heldAt = null } = {}) => {
    if (at !== null) precondition('the page noted when the menu was shut', await ev(() => typeof window.__shut === 'number'), { c, at });
    const n = (await heard()).length;
    try {
      await stamp(at);
      await stroke(c, 'keyDown');
      await stamp(heldAt);
      for (let i = 0; i < held; i++) await stroke(c, 'keyDown', { autoRepeat: true });
    } finally {
      try { await stroke(c, 'keyUp'); } finally { await stamp(null); }
    }
    const keys = (await heard()).slice(n);
    precondition(`the page heard ${c} with the time it was given`, keys.length === held + 1 && keys.every((k, i) => k.key === c && k.repeat === i > 0 && (i ? heldAt : at) === (k.given ? Math.round(k.after) : null)), keys);
  };
  // Letters one after the other, from an empty Prompt with no menu open.
  const write = async (...letters) => {
    const was = await look();
    precondition('no menu is open and Prompt is empty before the first letter', letters.length > 0 && !was.menu && !was.expanded && was.prompt === '', was);
    for (const [c, how] of letters) await letter(c, how);
  };
  const inPrompt = async (c) => { await until(async () => (await look()).prompt?.includes(c), 10000, `${c} in Prompt`); return look(); };
  const clear = async () => {
    await ev(() => { const p = document.querySelector('.prompt'); p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); document.activeElement?.blur?.(); });
    await until(async () => { const l = await look(); return l.prompt === '' && l.focus === 'page'; }, 10000, 'an empty Prompt and the focus on the page');
  };
  // At the end, and the page knows it: with Jump to latest gone the next reply is followed.
  const toEnd = async () => {
    await ev(() => { const t = document.querySelector('.transcript'); t.scrollTop = t.scrollHeight; });
    await until(async () => { const l = await look(); return l.more && l.gap < 2 && !l.jump; }, 10000, 'the end of the conversation');
  };
  const pointer = (x, y, more = {}) => page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, ...more });
  // One turn of the wheel over the conversation, `by` down (below 0: up), and the conversation has heard it.
  const wheel = async (by) => {
    const at = await ev(() => { const r = document.querySelector('.transcript').getBoundingClientRect(); return [r.left + 8, r.top + r.height / 2]; });
    const n = await ev(() => window.__wheels.length);
    await pointer(...at, { type: 'mouseWheel', deltaX: 0, deltaY: by });
    await until(() => ev((n) => window.__wheels.length > n, n), 10000, 'the page to hear the wheel');
    const turns = (await ev(() => window.__wheels)).slice(n);
    precondition('the wheel turned over the conversation, that way', turns.length > 0 && turns.every((t) => t.over && Math.sign(t.by) === Math.sign(by)), turns);
  };
  const wheelUp = async (by) => {
    const from = await look();
    precondition('the conversation stands at its end before the wheel up', from.gap < 2 && !from.jump, from);
    await wheel(-by);
    await until(async () => (await look()).jump, 10000, 'the wheel to take the conversation up from its end');
    // Until it stands: six looks a frame apart at the same place.
    const stands = await ev(async () => {
      const t = document.querySelector('.transcript'), end = performance.now() + 10000;
      for (let was = NaN, n = 0; performance.now() < end;) {
        await new Promise((ok) => requestAnimationFrame(ok));
        if (t.scrollTop === was) { if (++n === 6) return true; } else { n = 0; was = t.scrollTop; }
      }
      return false;
    });
    if (!stands) throw new Error('the conversation never stood still after the wheel');
    await pointer(2, 2);
  };

  const kept = stub.rows, before = new Set(stub.streams);
  const stream = () => stub.streams.find((s) => s.sid === session && !before.has(s) && !s.destroyed);
  // A new row on the open stream, seen on the page. It was not there before.
  const land = async (words) => {
    const seq = stub.rows.length + 1, row = { seq, role: 'assistant', source_markdown: words }, there = await look();
    precondition('the conversation is open, with every row so far and not the one to come', !!stream() && there.rows === seq - 1 && there.last === `seq-${seq - 1}`, { there, seq, open: !!stream() });
    stub.rows = [...stub.rows, row];
    stream().write(`id: ${seq}\nevent: message\ndata: ${JSON.stringify(row)}\n\n`);
    await until(async () => { const l = await look(); return l.rows === seq && l.last === `seq-${seq}`; }, 10000, `row ${seq} on the page`);
  };
  // More on message `row`, from the keyboard. Its menu was not there before.
  const openMenu = async (row) => {
    const was = await look();
    precondition('no menu is open and Prompt is empty', !!row && !was.menu && !was.expanded && was.prompt === '', was);
    await ev((k) => document.querySelector(`[data-key="${k}"] .msg-action[data-act=more]`).focus({ preventScroll: true }), row);
    await ev(() => { window.__shut = null; });
    const on = await look();
    precondition('the focus is on that More', !on.menu && !on.expanded && on.focus === `More of ${row}`, on);
    await key('Enter');
    await until(async () => { const l = await look(); return l.menu && l.expanded === row && l.focus === 'menu: Copy'; }, 10000, 'the menu, its Copy with the focus');
    return look();
  };
  // Wait for the menu to unmount and its effect to clear aria-expanded on More.
  const closed = (why) => until(async () => { const l = await look(); return !l.menu && !l.expanded; }, 10000, why);
  // The menu of the newest message open at the end; then a reply lands, the conversation follows it, and the menu is gone.
  const landOnMenu = async (words, meanwhile, focus = 'menu: Copy') => {
    await toEnd();
    const row = (await look()).last, up = await openMenu(row);
    if (meanwhile) await meanwhile();
    const from = await moreAt(row), ready = await look();
    precondition('the menu is open at the end of the conversation', ready.menu && ready.expanded === row && ready.focus === focus && ready.gap < 2 && !ready.jump && ready.prompt === '' && up.last === row && ready.last === row, ready);
    await ev(() => { window.__shut = null; });
    await land(words);
    await until(async () => { const l = await look(); return l.more && !l.menu && !l.expanded && l.gap < 2; }, 10000, 'the end to be followed and the menu to go');
    const to = await moreAt(row);
    precondition('the reply moved that More', from !== null && to !== null && to < from - 1, { from, to });
    return { row, now: await look(), to };
  };

  const notes = ['__ears', '__shut', '__at', '__keys', '__wheels'];
  let observing = false, wasAway = false;
  try {
    stub.rows = Array.from({ length: 30 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Stored row ${i + 1}: words enough to wrap the column at least once, so thirty of them overflow the conversation by far.` }));
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1042, height: 760, deviceScaleFactor: 1, mobile: false });
    await open(`${base}/`);
    wasAway = await ev(() => !!document.hasFocus.standIn);
    await windowFocus(true);
    await pointer(2, 2);
    await until(async () => { const l = await look(); return !!stream() && l.rows === 30 && l.more; }, 30000, 'the thirty stored rows and the stream');
    precondition('the page has none of our notes', await ev((names) => names.every((k) => !(k in window)), notes), notes);
    observing = true;
    await ev(() => {
      window.__shut = window.__at = null; window.__keys = []; window.__wheels = [];
      const { signal } = (window.__ears = new AbortController());
      // On the window, on the way down: before the menu hears the same scroll, and before anything of the app hears the key.
      window.addEventListener('scroll', (e) => {
        if (e.target === document.querySelector('.transcript') && document.activeElement?.closest('.msg-menu')) window.__shut = performance.now();
      }, { capture: true, signal });
      window.addEventListener('wheel', (e) => { window.__wheels.push({ by: e.deltaY, over: !!e.target.closest?.('.transcript') }); }, { capture: true, passive: true, signal });
      window.addEventListener('keydown', (e) => {
        const given = window.__at !== null;
        if (given) Object.defineProperty(e, 'timeStamp', { value: window.__shut + window.__at });
        window.__keys.push({ key: e.key, repeat: e.repeat, given, after: e.timeStamp - window.__shut, now: performance.now() - window.__shut });
      }, { capture: true, signal });
    });
    await clear();
    const start = await look();
    precondition('thirty messages overflow the conversation, Prompt is empty', start.rows === 30 && start.over > 400 && start.prompt === '', start);

    // A short reply.
    const short = await landOnMenu('A reply that lands under the menu.');
    check("a reply lands while a message's menu is open: the menu shuts and the focus is back on that message's More", short.now.focus === `More of ${short.row}`, short);
    await write(['c', { at: 250 }], ['x', { at: 300 }]);
    const typed = await inPrompt('x');
    check('a letter a quarter of a second after the reply and the next one both reach Prompt', typed.prompt === 'cx' && typed.focus === 'Prompt', typed);
    await clear();

    // A word begun later, by the page's real clock.
    const later = await landOnMenu('Another reply that lands under the menu.');
    await until(() => ev(() => typeof window.__shut === 'number' && performance.now() - window.__shut > 700), 10000, 'the half second to be well over');
    const waits = await look();
    check('half a second later the focus is still on More', waits.focus === `More of ${later.row}` && waits.prompt === '', waits);
    await write(['h'], ['e'], ['y']);
    const word = await inPrompt('y'), first = (await heard()).at(-3);
    // The key's time and the page's are one clock, or the half second would mean nothing.
    precondition('the first letter was pressed after the half second, by its own time', first.key === 'h' && !first.given && first.after > 600 && first.after <= first.now + 1, first);
    check('control: a word begun then is written whole, its first letter too', word.prompt === 'hey' && word.focus === 'Prompt', word);
    await clear();

    // The wheel, with the menu open at the end.
    await toEnd();
    const newest = (await look()).last;
    await openMenu(newest);
    const end = await look();
    precondition('the menu is open at the end, before the wheel', end.menu && end.focus === 'menu: Copy' && end.gap < 2 && !end.jump, end);
    await wheelUp(300);
    await closed('the wheel to shut the menu');
    const wheeled = await look();
    check('the wheel shuts the menu, and the focus is back on More', wheeled.focus === `More of ${newest}`, wheeled);
    check('control: … and the conversation stays where the wheel took it', wheeled.gap > 100 && wheeled.jump, wheeled);
    await write(['h', { at: 250 }], ['x', { at: 300 }]);
    const whole = await inPrompt('x');
    check('control: after the wheel every letter is written in Prompt, at once too', whole.prompt === 'hx', whole);
    await clear();

    // The wheel turned down at the end moves nothing. Only the reply closes the menu.
    const idle = await landOnMenu('A reply that lands after a wheel that moved nothing.', async () => {
      const row = (await look()).last, was = { ...await look(), more: await moreAt(row) };
      precondition('the menu is open at the end, before the wheel that moves nothing', was.menu && was.focus === 'menu: Copy' && was.gap < 2 && !was.jump, was);
      await wheel(300);
      await pointer(2, 2);
      const l = { ...await look(), more: await moreAt(row), shut: await ev(() => window.__shut) };
      precondition('the wheel moved nothing, and the menu is there with the focus', l.menu && l.focus === 'menu: Copy' && l.top === was.top && l.more !== null && l.more === was.more && l.shut === null, { was, l });
    });
    check('a wheel that moved nothing, then a reply lands: the focus is back on More', idle.now.focus === `More of ${idle.row}`, idle);
    await write(['c', { at: 250 }], ['x', { at: 300 }]);
    const unmoved = await inPrompt('x');
    check('after the idle wheel and reply, both letters reach Prompt', unmoved.prompt === 'cx' && unmoved.focus === 'Prompt', unmoved);
    await clear();
    await wheelUp(300);

    // Control: scrolled up, a reply moves nothing.
    const mid = await ev(() => { const v = document.querySelector('.transcript').getBoundingClientRect(); return [...document.querySelectorAll('.transcript [data-key]')].find((r) => { const b = r.getBoundingClientRect(); return b.top > v.top + 100 && b.bottom < v.bottom - 100; })?.dataset.key ?? null; });
    const up = await look();
    precondition('the conversation stands above its end, a message in sight', up.jump && up.gap > 100 && !!mid, { up, mid });
    await openMenu(mid);
    await land('A reply below what is read.');
    await until(async () => (await look()).gap > up.gap + 10, 10000, 'the new row to lie below');
    // A later key's work shows that the menu is there and hears it.
    const landed = await look();
    precondition('the menu is still open, the focus on Copy, right before the arrow', landed.menu && landed.focus === 'menu: Copy', landed);
    await key('ArrowDown');
    await until(async () => (await look()).focus === 'menu: Copy request ID', 10000, 'ArrowDown in the menu');
    const stays = await look();
    check('control: scrolled up, a reply moves nothing: the menu stays and its keys work', stays.menu && stays.expanded === mid && stays.focus === 'menu: Copy request ID' && Math.abs(stays.top - up.top) < 1, { up, stays });
    await key('Escape');
    await closed('Escape to shut the last menu');

    // Control: from there the wheel takes the conversation down, all the way to its end. That scroll is the person's own too.
    await openMenu(mid);
    const above = await look();
    precondition('the menu is open above the end', above.menu && above.focus === 'menu: Copy' && above.jump && above.gap > 100, above);
    await wheel(5000);
    await until(async () => { const l = await look(); return l.more && !l.menu && !l.expanded && l.gap < 2 && !l.jump; }, 10000, 'the wheel to reach the end and shut the menu');
    await pointer(2, 2);
    const down = await look();
    check('the wheel down to the end shuts the menu, and the focus is back on More', down.focus === `More of ${mid}`, down);
    await write(['h', { at: 250 }], ['x', { at: 300 }]);
    const all = await inPrompt('x');
    check('control: … and every letter is written in Prompt, at once too', all.prompt === 'hx', all);
    await clear();

    // One so tall that More is out of sight.
    const tall = await landOnMenu(TALL);
    precondition('the reply took that More out of sight', tall.to < 0, tall);
    check('a reply taller than the window: the focus is back on More, out of sight', tall.now.focus === `More of ${tall.row}`, tall);
    check('control: … and the conversation stands at its end', tall.now.gap < 2 && !tall.now.jump, tall.now);
    await write(['c', { at: 250, held: 3, heldAt: 900 }], ['x', { at: 950 }]);
    const held = await inPrompt('x');
    check('the first letter, all three repeats and the next letter reach Prompt', held.prompt === 'ccccx' && held.focus === 'Prompt', held);
    await clear();

    // More can stay pinned beside the tall reply. Give the next menu a short row whose More must move.
    const beforeShort = await look();
    precondition('no menu is open after the tall reply', !beforeShort.menu && !beforeShort.expanded && beforeShort.prompt === '', beforeShort);
    await land('A short message after the tall reply.');
    await until(async () => {
      const l = await look();
      return !l.menu && l.more && l.last !== beforeShort.last && l.gap < 2 && !l.jump;
    }, 10000, 'the new short message at the end with its menu closed');

    // Control: the focus leaves More, and the next letter is written.
    await landOnMenu('A second short reply.');
    await ev(() => document.querySelector('.transcript').focus({ preventScroll: true }));
    const left = await look();
    precondition('the focus has gone on to the conversation', left.focus === 'conversation' && left.prompt === '', left);
    await write(['h', { at: 250 }], ['x', { at: 300 }]);
    const after = await inPrompt('x');
    check('control: once the focus has left More, the next letter is written in Prompt', after.prompt === 'hx', after);
    await clear();

    // Control: the same, but the focus comes back to that More before the letter.
    const again = await landOnMenu('A reply before the focus goes and comes back.');
    await ev(() => document.querySelector('.transcript').focus({ preventScroll: true }));
    precondition('the focus has gone from that More', (await look()).focus === 'conversation', again);
    await ev((k) => document.querySelector(`[data-key="${k}"] .msg-action[data-act=more]`).focus({ preventScroll: true }), again.row);
    const home = await look();
    precondition('the focus is back on the same More', home.focus === `More of ${again.row}`, home);
    await write(['h', { at: 250 }], ['x', { at: 300 }]);
    const returned = await inPrompt('x');
    check('control: back on the same More, the next letter is written in Prompt', returned.prompt === 'hx', returned);
    await clear();

    // Control: two menus after each other on one More. A reply shuts the first, Escape the second: nothing of the first is left. The
    // letter has its time from the first, inside its half second.
    const twice = await landOnMenu('A reply between two menus of one message.');
    const firstShut = await ev(() => window.__shut);
    precondition('the page noted when the first menu was shut', typeof firstShut === 'number', firstShut);
    await openMenu(twice.row);
    await key('Escape');
    await closed('Escape to shut the second menu');
    const second = await look();
    await ev((t) => { window.__shut = t; }, firstShut);
    await write(['h', { at: 250 }], ['x', { at: 300 }]);
    const both = await inPrompt('x');
    check('control: a second menu shut with Escape, right after one a reply shut: the next letter is written in Prompt', second.focus === `More of ${twice.row}` && both.prompt === 'hx', { second, both });
    await clear();

    // Two replies, each under a menu of its own, and no letter between.
    const one = await landOnMenu('The first of two replies, each under a menu.');
    const two = await landOnMenu('The second of two replies, each under a menu.');
    precondition('they were the menus of two messages', one.row !== two.row, { one, two });
    await write(['c', { at: 250 }], ['x', { at: 300 }]);
    const twoWrote = await inPrompt('x');
    check('two menus each shut by a reply return focus to their own More and both letters reach Prompt', one.now.focus === `More of ${one.row}` && two.now.focus === `More of ${two.row}` && twoWrote.prompt === 'cx' && twoWrote.focus === 'Prompt', { one, two, twoWrote });
    await clear();

    // Control: the focus is not in the menu.
    const elsewhere = await landOnMenu('A third short reply.', async () => {
      await ev(() => document.querySelector('.prompt').focus({ preventScroll: true }));
      const l = await look();
      precondition('the focus is in Prompt with the menu still open', l.focus === 'Prompt' && l.menu, l);
    }, 'Prompt');
    check('control: with the focus in Prompt while the menu is open, it stays in Prompt', elsewhere.now.focus === 'Prompt', elsewhere);
    await clear();

    // Control: Escape, as before.
    await toEnd();
    const last = (await look()).last;
    await openMenu(last);
    await key('Escape');
    await closed('Escape to shut the menu');
    const escaped = await look();
    await ev(() => { window.__shut = performance.now(); }); // no scroll shut it
    await write(['h', { at: 250 }], ['x', { at: 300 }]);
    const wrote = await inPrompt('x');
    check('control: Escape gives the focus to More, and the next letter is written in Prompt', escaped.focus === `More of ${last}` && wrote.prompt === 'hx', { escaped, wrote });
    await clear();

    // Control: a press on Prompt.
    await openMenu(last);
    // Where the menu does not lie over it.
    const spot = await ev(() => { const p = document.querySelector('.prompt'), r = p.getBoundingClientRect(), y = r.top + r.height / 2; for (let x = r.left + 10; x < r.right - 10; x += 10) if (p.contains(document.elementFromPoint(x, y))) return [x, y]; return null; });
    const beforePress = await look();
    precondition('Prompt has a place to press beside the open menu', !!spot && beforePress.menu && beforePress.expanded === last && beforePress.focus === 'menu: Copy', { spot, beforePress });
    const [x, y] = spot;
    try { await pointer(x, y, { type: 'mousePressed', button: 'left', clickCount: 1 }); }
    finally { await pointer(x, y, { type: 'mouseReleased', button: 'left', clickCount: 1 }); }
    await closed('the press to shut the menu');
    const pressed = await look();
    check('control: a press on Prompt shuts the menu and takes the focus there', pressed.focus === 'Prompt', pressed);
    await pointer(2, 2);
    await clear();
  } finally {
    // Nothing left for the next rule: no rows, listeners, notes, words, focus or size, and the pointer on nothing.
    stub.rows = kept;
    try {
      if (observing) await ev((names) => {
        window.__ears?.abort();
        for (const k of names) delete window[k];
        const p = document.querySelector('.prompt');
        p?.replaceChildren(); p?.dispatchEvent(new InputEvent('input', { bubbles: true })); document.activeElement?.blur?.();
      }, notes);
    } finally {
      try { await page.send('Emulation.clearDeviceMetricsOverride'); }
      finally {
        try { await pointer(1, 1); } finally { if (wasAway) await windowFocus(false); }
      }
    }
  }
}
