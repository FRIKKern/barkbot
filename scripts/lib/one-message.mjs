// One message at a time is in Tab's way (app/src/components/oneMessage.ts). A hundred stored messages, the live page:
// - from Share, Tab reaches Prompt in 8 stops or fewer: the conversation, the newest message, its link, Reply and More,
//   what waits for an answer, Composer actions, Prompt (202 more before); Shift+Tab from there comes to its More;
// - the message you were on last keeps its place when you leave and come back;
// - a message that comes while you stand on an old one moves neither the focus nor Tab; once you have left, it is the way in;
// - a request for leave is in Tab's way whichever message is the one;
// - Reply pressed in an old message, Find, Show in conversation and Jump to latest each make theirs the one;
// - the message the focus comes to is named once, by its own words, and none is hidden from a screen reader;
// - going to another message writes to two of the hundred;
// - a message that comes while Find is open leaves its match the one, and closing Find lands on it;
// - at 390 px the way is the same, each stop inside the window.
// Controls: Alt+Up still goes from message to message; an old message's controls are not in Tab's way until then.
const ALT = 1, META = 4, SHIFT = 8;
const VK = { Tab: 9, ArrowUp: 38, ArrowDown: 40, Enter: 13, Escape: 27, f: 70 };
const N = 100;

export async function oneMessage({ check, precondition, ev, open, base, until, wait, windowFocus, click, stub, say, page }) {
  const press = async (key, modifiers = 0) => { for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key, code: key === 'f' ? 'KeyF' : key, windowsVirtualKeyCode: VK[key], modifiers }); await wait(60); };
  // Where the focus is, by the message's place from 1 and the control's name; and which messages Tab can go to.
  const look = () => ev(() => {
    const rows = [...document.querySelectorAll('[data-transcript] [data-key]')], a = document.activeElement, row = a?.closest('.turn')?.closest('[data-key]') ?? null;
    const name = !a || a === document.body ? 'body' : a.matches('.transcript') ? 'conversation' : rows.includes(a) ? 'message' : a.matches('.prompt') ? 'Prompt' : a.getAttribute('aria-label') || a.textContent.trim();
    return {
      at: row ? rows.indexOf(row) + 1 : 0, name, rows: rows.length,
      way: rows.flatMap((r, i) => (r.tabIndex === 0 ? [i + 1] : [])),
      open: rows.flatMap((r, i) => ([...r.querySelectorAll('a[href], button, [tabindex]')].some((c) => c.tabIndex >= 0) ? [i + 1] : [])),
      hidden: rows.filter((r) => r.closest('[inert], [aria-hidden=true]') || r.querySelector('[inert], button[aria-hidden=true], a[aria-hidden=true]')).length,
    };
  });
  const tabs = async (to, most, back = false) => { const seen = []; for (let i = 0; i < most; i++) { await press('Tab', back ? SHIFT : 0); const l = await look(); seen.push(l.at ? `${l.at} ${l.name}` : l.name); if (l.name === to) break; } return seen; };
  const only = (l, n) => l.way.length === 1 && l.way[0] === n && l.open.every((x) => x === n);
  const focus = (sel) => ev((s) => document.querySelector(s)?.focus(), sel);
  stub.fleet = null;
  stub.rows = Array.from({ length: N }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: i % 2 ? `Answer ${i + 1}, with [a link](https://example.com/${i + 1}).${i === 39 ? ' An acorn.' : ''}` : `Question ${i + 1}, in words of its own.` }));
  stub.rows[50].source_markdown = 'https://example.com/start\nFollow the path along the river until it crosses the railway.\nhttps://example.com/end';
  try {
    await open(`${base}/`); await windowFocus(true);
    await until(async () => (await look()).rows >= N && stub.streams.length > 0, 30000, 'the hundred messages').catch(() => {});
    await wait(400);
    const start = await look();
    precondition('the live page shows a hundred messages, its stream open', start.rows === N && stub.streams.length > 0, { rows: start.rows });

    await focus('.share');
    const down = await tabs('Prompt', 260);
    check(`with ${N} messages Tab goes from Share to Prompt in 8 stops or fewer, through the newest message, its link and its buttons`, down.length <= 8 && down.at(-1) === 'Prompt' && [`${N} message`, `${N} a link`].every((s) => down.includes(s)) && down.filter((s) => s.startsWith(`${N} `)).length === 4, { count: down.length, down: down.slice(0, 12) });
    const up = await tabs('conversation', 12, true);
    check("Shift+Tab goes the same way back: from Prompt to the last button of that message, and out to the conversation", up.at(-1) === 'conversation' && JSON.stringify(up) === JSON.stringify([...down.slice(0, -1)].reverse()), { up, down });

    // To an older one, away, and back.
    await tabs(`More message actions`, 6);
    for (let i = 0; i < 3; i++) await press('ArrowUp', ALT);
    const old = await look(), cost = await ev(async () => {
      const rows = new Set(), seen = new MutationObserver((l) => l.forEach((r) => rows.add(r.target.closest?.('.turn'))));
      seen.observe(document.querySelector('.transcript'), { subtree: true, childList: true, attributes: true });
      const a = document.activeElement;
      a.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', altKey: true, bubbles: true, cancelable: true }));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      seen.disconnect(); rows.delete(null); rows.delete(undefined);
      return rows.size;
    });
    const older = await look();
    check('Alt+Up goes from message to message, and the one it comes to is the only one in Tab\'s way; the step writes to two messages of the hundred', old.at === N - 3 && old.name === 'message' && only(old, N - 3) && older.at === N - 4 && only(older, N - 4) && cost > 0 && cost <= 2, { old, older, cost });
    const away = await tabs('Prompt', 10), back = await tabs('More message actions', 4, true);
    check('left for Prompt and come back by Shift+Tab, it is the message you were on last', away.at(-1) === 'Prompt' && back.at(-1) === `${N - 4} More message actions`, { away, back });

    // A reply lands while you stand on it.
    say('turn_started'); say('text_delta', { native: { delta: 'A reply that came meanwhile.' } }); say('turn_completed');
    await until(async () => (await look()).rows > N, 5000, 'the reply').catch(() => {}); await wait(300);
    const stood = await look();
    await press('Tab', SHIFT);
    const step = await look(), on = await tabs('Prompt', 6), way = await look();
    const inn = await tabs('More message actions', 4, true);
    check('a message that comes while you stand on an old one moves neither the focus nor Tab; when you have left, it is the way in', stood.rows === N + 1 && stood.at === N - 4 && only(stood, N - 4) && step.at === N - 4 && on.at(-1) === 'Prompt' && only(way, N + 1) && inn.at(-1) === `${N + 1} More message actions`, { stood, step, on, way: way.way, inn });

    // Leave asked for while an old message is the one.
    for (let i = 0; i < 4; i++) await press('ArrowUp', ALT);
    say('turn_started'); say('approval_requested', { approval_id: 'one-message', native: { kind: 'approval_requested', approval_id: 'one-message', tool_name: 'Bash', input: { command: 'ls' } } });
    await until(() => ev(() => !!document.querySelector('.ask-allow')), 5000, 'the request').catch(() => {}); await wait(200);
    const waits = await look(), past = await tabs('Prompt', 12);
    check('a request that waits for an answer is in Tab\'s way while an old message is the one', waits.at === N - 3 && only(waits, N - 3) && ['Deny', 'Allow'].every((n) => past.includes(n)) && past.at(-1) === 'Prompt', { at: waits.at, past });
    say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } }); say('turn_completed'); await wait(200);

    // What lands on a message makes it the one: Reply by the mouse, Find, the Library, Jump to latest.
    const middle = (n, sel) => ev((n, s) => { const r = document.querySelectorAll('[data-transcript] [data-key]')[n - 1], e = s ? r?.querySelector(s) : r; e?.scrollIntoView({ block: 'center' }); const b = e?.getBoundingClientRect(); return b ? [b.x + b.width / 2, b.y + b.height / 2] : null; }, n, sel);
    await middle(20); await wait(300);
    const bubble = await middle(20, '.bubble');
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: bubble[0], y: bubble[1] }); await wait(300);
    await click(...(await middle(20, '[data-act=reply]'))); await wait(200);
    const replied = await look(), quoted = await ev(() => document.querySelector('.prompt')?.innerText ?? '');
    const mac = await ev(() => /Mac|iPhone|iPad/.test(navigator.platform));
    await press('f', mac ? META : 2); await until(() => ev(() => !!document.activeElement?.closest('.find-bar')), 3000, 'Find').catch(() => {});
    await page.send('Input.insertText', { text: 'acorn' }); await press('Enter'); await wait(400);
    const found = await look();
    // A message comes while Find is open: the match keeps its place, and closing Find lands on it.
    say('turn_started'); say('text_delta', { native: { delta: 'Another that came while Find was open.' } }); say('turn_completed');
    await until(async () => (await look()).rows > found.rows, 5000, 'the reply under Find').catch(() => {}); await wait(300);
    const held = await look();
    await press('Escape'); await wait(200);
    const closed = await look();
    check('a message that comes while Find is open takes nothing from the match: it is the one still, and closing Find puts the focus on it', held.rows === found.rows + 1 && only(held, 40) && closed.at === 40 && closed.name === 'message' && only(closed, 40), { rows: [found.rows, held.rows], held: held.way, closed: { at: closed.at, name: closed.name, way: closed.way } });
    await ev(async () => (await import('/src/components/reveal.ts')).reveal(document.querySelectorAll('[data-transcript] [data-key]')[9].dataset.key)); await wait(1200);
    const shown = await look();
    await until(() => ev(() => !!document.querySelector('.jump-latest')), 3000, 'Jump to latest').catch(() => {});
    await ev(() => document.querySelector('.jump-latest')?.click()); await wait(1200);
    const latest = await look();
    check('Reply pressed in an old message works at once and makes it the one; so do Find, Show in conversation and Jump to latest', only(replied, 20) && /Answer 20/.test(quoted) && only(found, 40) && shown.at === 10 && only(shown, 10) && latest.way.length === 1 && latest.way[0] === latest.rows, { replied: replied.way, quoted, found: found.way, shown: shown.way, latest: latest.way, rows: latest.rows });

    // As a screen reader hears it: one name, the message's own words once; nothing hidden.
    await focus('.transcript'); await press('Tab');
    const { root } = await page.send('DOM.getDocument', { depth: 0 }), { nodeId } = await page.send('DOM.querySelector', { nodeId: root.nodeId, selector: '[data-transcript] [data-key][tabindex="0"]' });
    const { nodes } = await page.send('Accessibility.getPartialAXTree', { nodeId, fetchRelatives: false });
    const name = nodes.find((n) => !n.ignored)?.name?.value ?? '', told = await ev(() => document.querySelector('.transcript').getAttribute('aria-description') ?? ''), all = await look();
    check('the message the focus comes to is named by its own words, once, without its buttons; none is hidden; the conversation says how to reach the others', name.split('Another that came while Find was open.').length === 2 && !/Reply to|More message/.test(name) && all.hidden === 0 && /Alt/.test(told) && /Option/.test(told), { name, hidden: all.hidden, told });

    // A phone's width: the same way, each stop inside the window.
    await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 760, deviceScaleFactor: 1, mobile: false });
    await until(() => ev(() => innerWidth === 390 && !!document.querySelector('.prompt')?.getClientRects().length), 5000, 'the window at 390').catch(() => {}); await wait(400);
    await focus('.transcript'); await press('ArrowUp', ALT); await press('ArrowUp', ALT); await focus('.transcript');
    const seen = [], outside = [];
    for (let i = 0; i < 10 && !seen.includes('Prompt'); i++) {
      await press('Tab'); await wait(300);
      const l = await look(), b = await ev(() => { const a = document.activeElement, r = (a.matches('.turn') ? a.querySelector('.bubble') : a).getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), shown: a.checkVisibility({ opacityProperty: true, visibilityProperty: true }) }; });
      seen.push(l.at ? `${l.at} ${l.name}` : l.name);
      if (b.left < 0 || b.right > 390 || b.bottom <= 0 || b.top >= 760 || !b.shown) outside.push({ at: seen.at(-1), ...b });
    }
    const narrow = await look();
    check('at 390 px Tab goes through one message to Prompt too, and every stop is shown inside the window', seen[0] === `${narrow.rows - 1} message` && seen.at(-1) === 'Prompt' && seen.length <= 8 && seen.filter((s) => s.endsWith('More message actions')).length === 1 && outside.length === 0, { seen, outside });

    // Both links are inside the scroll port, but the bot's name covers the middle of the first.
    const links = (place) => ev((place) => {
      const box = document.querySelector('.transcript'), first = box.querySelector('.turn-user a[href="https://example.com/start"]');
      const last = box.querySelector('.turn-user a[href="https://example.com/end"]');
      if (!first || !last) return {};
      const top = box.getBoundingClientRect().top;
      if (place) {
        last.focus({ preventScroll: true });
        const r = first.getBoundingClientRect();
        box.scrollTop += r.top + r.height / 2 - top - 30;
      }
      const r = first.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { first: document.activeElement === first, last: document.activeElement === last, top: r.top - top, covered: !!hit?.closest('.bot-pill'), clear: hit === first };
    }, place);
    await links(true); await wait(300);
    const before = await links(false);
    precondition('the second link in your message has focus and the bot name covers the first', before.last && before.covered && before.top > 4, before);
    await press('Tab', SHIFT);
    const after = await links(false);
    check('Shift+Tab brings your first link into view below the bot name', after.first && after.clear && after.top >= 59.5, after);
  } finally {
    await ev(() => document.activeElement?.blur?.());
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 520, y: 380 });
    await page.send('Emulation.clearDeviceMetricsOverride');
    stub.rows = [];
  }
}
