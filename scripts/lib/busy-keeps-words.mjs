// Enter while the bot works (app/src/chat/bot-busy.ts): nothing is sent, the words stay in the box, and a quiet line says why.
// On the live page with Ada (`first`), whose turns this rule plays itself (behaviour.mjs `turns`).
//  0. A page just opened while the bot works: its first Enter sends nothing either, and the line is there.
//  1. Enter in mid-answer, and a press of the Send button: nothing goes, the words and the focus stay, the line is there.
//  2. The bot done: the line says that the words can be sent now, for as long as they stand there, nothing has gone by itself, and
//     Enter gives the bot the words, once, and takes the line away.
//  3. That Enter came as the answer ended: the message stands in the conversation at once, and gets a turn of its own.
//  4. How the line looks, at 390 and 1042, Light and Dark: one line of words inside the page, clear of the last thing said, and
//     read at 4.5:1 or more.
//  5. A question open, and an Allow open: the box says "Choose an answer above" of the question, and Enter sends nothing and
//     says that the bot waits for the answer. (The oracle's box says "Type your answer…", which is not true here.)
//  6. A red line, the quiet line and "Removed" with its Undo at once, at 390 by 800 and by 300: one above the other in that order
//     from the box, none over another, under the header, and the box whole and within reach. Empty, the quiet line takes no room.
//  7. The bot at work and the page not knowing: the line says that it may not have got the message, with Send again and Dismiss, which
//     takes it away and leaves the focus in the box. At 390 and 1042 the two stand on one line: after the words, or both
//     under them from their left edge.
//  8. 208 high with Find open, "Removed" is seen alone, under Find's bar, and the quiet line when it has gone; a screen reader has the quiet line
//     all the time. Control: with both seen Undo's line would lie over the bar. (The red line there: line-hides.mjs, 7.)
// Control: with the bot at rest a message goes at once.
import { hands } from './keep-words.mjs';

export async function busyKeepsWords(rule) {
  const { check, ev, until, wait, key, page, stub, say, flip, ends, first, shot } = rule;
  const kept = stub.rowsBy.get(first.session), fleet = stub.fleet, { go, write, clear, forget } = hands(rule);
  const one = { ran: [], without: [], busy: false }, LINE = `${first.name} is still answering. Send this after.`;
  const look = () => ev(() => ({
    prompt: document.querySelector('.prompt')?.innerText.trim() ?? null, says: document.querySelector('.prompt')?.dataset.placeholder ?? null, card: !!document.querySelector('.qcard, .ask-leave'), quiet: document.querySelector('.composer-quiet')?.textContent || null, works: !!document.querySelector('.working'),
    mine: [...document.querySelectorAll('.bubble[data-role="user"] .bubble-text')].map((b) => b.textContent), line: document.querySelector('.chat-error')?.textContent ?? null, focus: !!document.activeElement?.matches('.prompt'),
  }));
  const is = async (want, ms = 8000) => { await until(async () => want(await look()), ms, 'the page').catch(() => {}); return look(); };
  const text = { native: { params: { item: { type: 'text' } } } };
  const says = (words) => { say('item_started', text); say('text_delta', { native: { delta: words } }); say('item_completed', text); };
  try {
    first.says = 'apples are for Ada';
    stub.rowsBy.set(first.session, [{ seq: 1, role: 'user', source_markdown: first.says }, { seq: 2, role: 'assistant', source_markdown: 'So they are.' }]);
    // 0.
    stub.fleet = 'idle'; flip(first.session, 'working');
    await go(first);
    const s = stub.sent.length;
    await write('early'); await key('Enter');
    const early = await is((x) => x.quiet === LINE);
    check('a page just opened while the bot works: its first Enter sends nothing, the words stay, and the line says why', early.prompt === 'early' && early.quiet === LINE && !early.mine.includes('early') && stub.sent.length === s, early);
    await clear();
    flip(first.session, 'idle');
    await go(first);
    stub.turns.set(first.session, one);
    const s0 = stub.sent.length;
    await write('one'); await key('Enter');
    const started = await is((s) => s.works && one.ran.length === 1);
    check('the bot at rest: a message goes at once', stub.sent.length === s0 + 1 && started.works && started.prompt === '' && !started.quiet, started);
    const room = await ev(() => document.querySelector('.convo > .composer-wrap .composer-quiet')?.getBoundingClientRect().height ?? null);
    check('the quiet line stands there with no words, and takes no room', room === 0, { room });

    // 1.
    says('First half.');
    await write('two'); await key('Enter');
    const enter = await is((s) => s.quiet === LINE);
    await ev(() => document.querySelector('.composer button[aria-label="Send message"]')?.click()); await wait(300);
    const button = await look();
    check('Enter while the bot works, and a press of the Send button: nothing goes, the words stay, and a line says why', [enter, button].every((s) => s.prompt === 'two' && s.quiet === LINE && !s.mine.includes('two')) && enter.focus && stub.sent.length === s0 + 1, { enter, button });

    // 4.
    const seen = [];
    for (const width of [390, 1042]) for (const theme of ['light', 'dark']) {
      await page.send('Emulation.setDeviceMetricsOverride', { width, height: 760, deviceScaleFactor: 2, mobile: false });
      await ev((t) => { document.documentElement.dataset.theme = t; }, theme); await wait(350);
      seen.push({ width, theme, ...(await ev(() => {
        const e = document.querySelector('.composer-quiet'), r = e.getBoundingClientRect(), convo = document.querySelector('.convo').getBoundingClientRect(), box = document.querySelector('.composer').getBoundingClientRect();
        const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
        const drawn = (...all) => { c.clearRect(0, 0, 1, 1); for (const x of all) { c.fillStyle = x; c.fillRect(0, 0, 1, 1); } return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3); };
        const lum = (rgb) => { const [r, g, b] = rgb.map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
        const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg'), own = getComputedStyle(e.closest('.composer-lines > *')).backgroundColor;
        const [a, b] = [lum(drawn(bg, own, getComputedStyle(e).color)), lum(drawn(bg, own))];
        const last = [...document.querySelectorAll('.transcript .bubble, .transcript .working')].at(-1).getBoundingClientRect();
        return { high: r.height, clear: last.bottom <= r.top + 0.5, inside: r.left >= convo.left && r.right <= convo.right + 0.5 && r.bottom <= box.top + 0.5, reads: +((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(2), solid: own !== 'rgba(0, 0, 0, 0)' };
      })) });
      await shot?.(`busy-${width}-${theme}`);
    }
    await page.send('Emulation.clearDeviceMetricsOverride'); await ev(() => { delete document.documentElement.dataset.theme; });
    check('the line, at 390 and 1042, Light and Dark: one line of words inside the page, above the box and clear of the last thing in the conversation, on a ground of its own, read at 4.5:1 or more', seen.length === 4 && seen.every((s) => s.high < 30 && s.clear && s.inside && s.solid && s.reads >= 4.5), seen);

    // 8. Before 6, so that no red line is there. The page's own five seconds for Undo are nine here.
    const drawnLow = () => ev(() => {
      const q = (s) => document.querySelector(`.convo > ${s}`), box = (e) => { const r = e?.getBoundingClientRect(); return r ? { top: r.top, bottom: r.bottom, high: r.height } : null; };
      const lines = q('.composer-wrap > .composer-lines'), quiet = lines.querySelector('.composer-quiet'), undo = lines.querySelector('.composer-undo'), css = getComputedStyle(quiet);
      const one = lines.getAttribute('data-one'); lines.removeAttribute('data-one'); const both = box(undo); if (one !== null) lines.setAttribute('data-one', one);
      return { seen: css.clipPath === 'none' && quiet.getBoundingClientRect().height >= 27, heard: css.display !== 'none' && css.visibility === 'visible' && !quiet.closest('[aria-hidden=true]') ? quiet.textContent : null, red: !!lines.querySelector('.composer-refused'), quiet: box(quiet), undo: box(undo), both, bar: box(q('.find-bar')), composer: box(q('.composer-wrap .composer')) };
    });
    const undoIs = (there, ms) => until(() => ev((want) => !!document.querySelector('.convo > .composer-wrap .composer-undo') === want, there), ms, `the line with Undo ${there ? 'there' : 'gone'}`).catch(() => {});
    await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 800, deviceScaleFactor: 2, mobile: false });
    await ev((png) => {
      const real = window.setTimeout; window.__realTimeout = real; window.setTimeout = (f, ms, ...rest) => real(f, ms === 5000 ? 9000 : ms, ...rest);
      const dt = new DataTransfer(); dt.items.add(new File([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))], 'the lake.png', { type: 'image/png' }));
      document.querySelector('.convo > .composer-wrap .composer').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    }, 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==');
    await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap .attach-pic:not([data-read=reading]) .attach-pic-remove')), 5000, 'the waiting picture').catch(() => {});
    const findKey = (await ev(() => /Mac|iPhone|iPad/.test(navigator.platform))) ? 4 : 2;
    for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, modifiers: findKey });
    await until(() => ev(() => !!document.querySelector('.convo > .find-bar')), 3000, 'Find').catch(() => {});
    await ev(() => document.querySelector('.convo > .composer-wrap .attach-pic-remove')?.click()); await undoIs(true, 3000);
    await wait(400); // the box is on its way down
    const roomy = await drawnLow();
    await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 208, deviceScaleFactor: 2, mobile: false }); await wait(300);
    const low = await drawnLow();
    await shot?.('busy-low-find-removed');
    await undoIs(false, 15000); await wait(300);
    const then = await drawnLow();
    await shot?.('busy-low-find-after');
    await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 800, deviceScaleFactor: 2, mobile: false });
    await ev(() => { window.setTimeout = window.__realTimeout; document.querySelector('.convo .find-field')?.focus(); }); await key('Escape');
    await until(() => ev(() => !document.querySelector('.find-bar')), 3000, 'Find closed').catch(() => {});
    const three = { roomy, low, then };
    check('control: 208 high with Find open, the quiet line and "Removed" are there with no red line, and with both seen Undo would lie over Find\'s bar', !low.red && low.heard === LINE && !!low.undo && !!low.bar && low.both.top < low.bar.bottom && !then.undo, three);
    check('there "Removed" is seen alone, whole, under Find\'s bar and over the box, and the quiet line when it has gone; a screen reader has the quiet line all the time', !low.seen && low.undo?.top >= low.bar?.bottom && low.undo.high >= 27 && low.undo.bottom <= low.composer.top && then.seen && then.quiet.top >= then.bar?.bottom && then.quiet.bottom <= then.composer.top && [roomy, low, then].every((s) => s.heard === LINE), three);
    check('control: 800 high with Find open both are seen, Undo\'s over the quiet one', roomy.seen && !!roomy.undo && roomy.undo.bottom <= roomy.quiet.top + 0.5, three);

    // 6.
    const all = {};
    for (const height of [800, 300]) {
      await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height, deviceScaleFactor: 2, mobile: false });
      await ev((png) => {
        const dt = new DataTransfer();
        dt.items.add(new File([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))], 'a.png', { type: 'image/png' }));
        dt.items.add(new File([new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112])], 'b.heic', { type: 'image/heic' }));
        document.querySelector('.convo > .composer-wrap .composer').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
      }, 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==');
      await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap .attach-pic:not([data-read=reading]) .attach-pic-remove')), 5000, 'the waiting picture').catch(() => {});
      await ev(() => document.querySelector('.convo > .composer-wrap .attach-pic-remove')?.click());
      await ev(() => document.querySelector('.prompt')?.focus()); await key('Enter');
      await until(() => ev(() => ['.composer-refused', '.composer-quiet', '.composer-undo'].every((q) => document.querySelector(`.convo > .composer-wrap ${q}`)?.textContent)), 3000, 'the three lines').catch(() => {});
      all[height] = await ev(() => {
        const wrap = document.querySelector('.convo > .composer-wrap'), of = (q) => { const e = wrap.querySelector(q), b = e?.getBoundingClientRect(); return b ? { top: Math.round(b.top), bottom: Math.round(b.bottom), words: e.textContent.length } : null; };
        const p = wrap.querySelector('.prompt'), at = p.getBoundingClientRect(), hit = document.elementFromPoint(at.x + at.width / 2, at.y + at.height / 2);
        return { red: of('.composer-refused'), quiet: of('.composer-quiet'), undo: of('.composer-undo'), box: of('.composer'), high: innerHeight, press: !!hit && (p.contains(hit) || hit.contains(p)) };
      });
      await shot?.(`busy-three-lines-${height}`);
    }
    await page.send('Emulation.clearDeviceMetricsOverride');
    check('a red line, the quiet line and Undo at once, at 390 by 800 and by 300: each in its place above the box, none over another, under the header, and the box whole and within reach', [800, 300].every((h) => {
      const { red, quiet, undo, box, high, press } = all[h];
      return !!red && quiet?.words > 0 && !!undo && undo.top >= 60 && undo.bottom <= quiet.top && quiet.bottom <= red.top && red.bottom <= box.top && box.bottom <= high && press;
    }), all);

    // 5.
    const asked = [];
    for (const [tool, input] of [['AskUserQuestion', { questions: [{ question: 'Which tree?', header: 'Tree', multiSelect: false, options: [{ label: 'maple' }, { label: 'birch' }] }] }], ['Bash', { command: 'ls' }]]) {
      say('approval_requested', { approval_id: `busy-${tool}`, native: { kind: 'approval_requested', approval_id: `busy-${tool}`, tool_name: tool, input } }); flip(first.session, 'blocked');
      await is((s) => s.card);
      await ev(() => document.querySelector('.prompt')?.focus()); await key('Enter');
      asked.push(await is((s) => s.quiet?.includes('is waiting for your answer')));
      say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } }); flip(first.session, 'working');
      await is((s) => !s.card);
    }
    const after = await is((s) => s.quiet === LINE);
    check('a question open, and an Allow open: Enter sends nothing, the words stay, and the line says that the bot waits for the answer; the box says to choose above for the question; answered, the line says again that the bot works', asked.every((s) => s.card && s.prompt === 'two' && s.quiet === `${first.name} is waiting for your answer in the conversation. Your message stays here.`) && asked[0].says === 'Choose an answer above' && asked[1].says === `Message ${first.name}` && after.quiet === LINE && stub.sent.length === s0 + 1, { asked, after });

    // 2 and 3.
    says('Second half.'); ends(first.session);
    await is((s) => s.quiet !== LINE); await wait(700); // the page looks again at what holds it, every 500 ms
    const over = await look(), went = stub.sent.length - s0;
    await ev(() => document.querySelector('.prompt')?.focus()); await key('Enter');
    const at = await is((s) => s.mine.at(-1) === 'two', 3000);
    const done = await is((s) => one.ran.length === 2 && s.works, 9000);
    await wait(1500);
    check('the bot done: the line says for as long as the words stand there that they can be sent now, and nothing went by itself; Enter then puts the message in the conversation at once, and the line goes', over.quiet === 'You can send this now.' && at.quiet === null && over.prompt === 'two' && went === 1 && at.prompt === '' && at.mine.at(-1) === 'two', { over, went, at });
    check('… and the bot is given it once, in a turn of its own', JSON.stringify(one.ran) === '["one","two"]' && !one.without.length && stub.sent.length === s0 + 2 && done.line === null && done.mine.filter((x) => x === 'two').length === 1, { one, line: done.line, mine: done.mine });
    ends(first.session); await wait(4000);

    // 7.
    one.busy = true;
    await write('three'); await key('Enter');
    const told = await is((s) => s.line !== null), names = await ev(() => [...document.querySelectorAll('.chat-error button')].map((b) => b.textContent));
    const acts = [];
    for (const [width, theme] of [[390, 'light'], [1042, 'dark']]) {
      await page.send('Emulation.setDeviceMetricsOverride', { width, height: 760, deviceScaleFactor: 2, mobile: false });
      await ev((t) => { document.documentElement.dataset.theme = t; }, theme); await wait(350);
      acts.push({ width, ...(await ev(() => {
        const line = document.querySelector('.chat-error'), words = document.createRange(); words.selectNodeContents(line.firstChild);
        const last = [...words.getClientRects()].filter((r) => r.width > 1).at(-1), left = line.getBoundingClientRect().left, [a, b] = [...line.querySelectorAll('button')].map((x) => x.getBoundingClientRect());
        const beside = Math.abs(a.top - last.top) < 9;
        return { together: Math.abs(a.top - b.top) < 1 && b.left > a.right, beside, starts: Math.round(beside ? a.left - last.right : a.left - left), inside: b.right <= line.getBoundingClientRect().right + 0.5 };
      })) });
      await shot?.(`busy-not-got-${width}-${theme}`);
    }
    await page.send('Emulation.clearDeviceMetricsOverride'); await ev(() => { delete document.documentElement.dataset.theme; });
    check('Send again and Dismiss stand on one line at 390 and 1042: after the words, or both under them from their left edge', acts.every((x) => x.together && x.inside && (x.beside ? x.starts >= 4 && x.starts <= 14 : Math.abs(x.starts) <= 1)), acts);
    await ev(() => { const b = document.querySelector('.chat-dismiss'); b?.focus(); }); await key('Enter');
    const gone = await is((s) => s.line === null && s.focus);
    one.busy = false; flip(first.session, 'idle');
    check('a message the bot may not have got: the line says so and names the bot, with Send again and Dismiss; dismissed by keyboard, it is gone and the box has the focus', one.without.at(-1) === 'three' && !!told.line?.startsWith(`${first.name} was busy and may not have got this one.`) && names.join() === 'Send again,Dismiss' && gone.line === null && gone.focus, { told, names, gone, without: one.without });
  } finally {
    stub.turns.delete(first.session);
    flip(first.session, 'idle'); stub.fleet = fleet;
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    await ev(() => { delete document.documentElement.dataset.theme; }).catch(() => {});
    await clear().catch(() => {});
    await forget();
    if (kept) stub.rowsBy.set(first.session, kept); else stub.rowsBy.delete(first.session);
  }
}
