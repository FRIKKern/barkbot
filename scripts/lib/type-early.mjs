// What is written in the message box before the page is live stays there (app/src/components/Composer.tsx). The server draws the
// box, so a person can write in it before React has it; a dev server loads the page again by itself when its files are switched,
// and that moment is then long. On the live page with Ada (`first`), against the stand-in Barkpark, in a real browser.
// The page is loaded again with its scripts held back, so it is certain that React has nothing yet when the letters are typed,
// however fast the machine is; then the scripts are let go.
//  a. an empty box: every letter stands there, once, and Enter sends just that, once.
//  b. a draft that was being written as the page went: the new letters go on in its last line, each once; also after one more reload;
//     Enter sends just that.
//  c. Enter in that time sends nothing: what is written before it and after it stands there on two lines.
//  h. a whole message and Enter in that time, and nothing more: nothing is sent, the words stand there and the box says so; one more
//     Enter, with no click, sends it exactly once.
//  d. words copied from a page, with a draft from before: they stand there as plain words after it, and what is typed next, before
//     the page is live and after, comes after them. A copied picture waits with the message.
//  e. something in the page is not as the server drew it (an extension put it there), so React draws all of it anew, the box too:
//     the letters stand in the new box, after the draft from before, and the next ones come after them with no click.
//  f. control: nothing written, the box is empty and says whom you write to.
//  g. the page goes before it is live too, loaded again twice, or left with Back and come to again: the letters stand there each time,
//     once, also when it is live, and after a load of the live page; sent, they do not come back. The page that Back shows has none of them.
// BARKBOT_SHOTS=<folder> saves h as early-enter-1-too-soon.png, early-enter-2-words-stand.png and early-enter-3-sent-once.png (for a person, no check reads them).
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { hands } from './keep-words.mjs';

const NOT_SENT = 'This message was not sent: it is still here.'; // Composer.tsx, EARLY_ENTER_LINE

export async function typeEarly(rule) {
  const { check, precondition, ev, open, base, until, wait, key, page, leave, windowFocus, stub, first } = rule;
  const kept = stub.rowsBy.get(first.session);
  const { state, settle, go, write, clear, forget } = hands(rule);
  const live = () => ev(() => { const p = document.querySelector('.prompt'); return !!p && Object.keys(p).some((k) => k.startsWith('__reactProps$')); });
  const shot = async (name) => { if (process.env.BARKBOT_SHOTS) writeFileSync(join(process.env.BARKBOT_SHOTS, `${name}.png`), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); };
  const bare = (t) => (t ?? '').replace(/\s+/g, ' ').trim();
  // cdp.mjs has no way to take a listener off, and the rules after this one have listeners of their own (updates-check.mjs, the
  // computer goes away): this one answers only while its own Fetch.enable stands. Else it lets go what they are holding.
  let armed = false, holding = false, held = [];
  page.on('Fetch.requestPaused', ({ requestId }) => { if (!armed) return; if (holding) held.push(requestId); else page.send('Fetch.continueRequest', { requestId }).catch(() => {}); });
  // Loaded again, with the box there and no script run; `f` is done in it, and then the page may go on.
  const early = async (f) => {
    await ev(() => { window.__before = true; });
    armed = holding = true; held = [];
    await page.send('Fetch.enable', { patterns: [{ urlPattern: '*', resourceType: 'Script' }] });
    try {
      await leave(() => page.send('Page.reload', {})); // it waits for Chrome's answer only, not for a script held back
      await until(() => ev(() => !window.__before && !!document.querySelector('.prompt')).catch(() => false), 15000, 'the box of the new page');
      await until(() => held.length > 0, 15000, 'a script held back');
      const at = await ev(() => { const r = document.querySelector('.prompt').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
      for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x: at[0], y: at[1], button: 'left', clickCount: 1 });
      const ready = { dead: !(await live()), focus: await ev(() => document.activeElement === document.querySelector('.prompt')) };
      await f();
      return { ...ready, dead: ready.dead && !(await live()), seen: (await state()).prompt };
    } finally {
      holding = false;
      for (const requestId of held.splice(0)) await page.send('Fetch.continueRequest', { requestId }).catch(() => {});
      await page.send('Fetch.disable');
      armed = false;
      await until(live, 30000, 'React to own the box');
    }
  };
  const letters = async (t) => { for (const text of t) await page.send('Input.dispatchKeyEvent', { type: 'char', text }); };
  const inBox = async (words) => { await settle((s) => s.prompt === words); await wait(500); return state(); };
  const mayCopy = async (setting) => { for (const more of [{}, { allowWithoutSanitization: true }]) await page.send('Browser.setPermission', { permission: { name: 'clipboard-write', ...more }, setting, origin: base }); };
  const enter = async () => { const n = stub.sent.length; await key('Enter'); const s = await settle((s) => s.prompt === ''); await wait(300); return { sent: stub.sent.slice(n).map((m) => m.content), after: s.prompt }; };

  try {
    first.says = 'apples are for Ada';
    stub.rowsBy.set(first.session, [{ seq: 1, role: 'user', source_markdown: first.says }]);
    await go(first);
    const start = await state();
    precondition(`${first.name}'s box is empty`, start.header === first.name && start.prompt === '' && !start.line, start);

    // f.
    const none = await early(async () => {});
    precondition('the box is there and has the focus, and React does not own it yet', none.dead && none.focus, none);
    const empty = await settle((s) => s.header === first.name);
    const says = await ev(() => { const p = document.querySelector('.prompt'); return { bare: !p.childNodes.length, words: getComputedStyle(p, '::before').content }; });
    check('control: nothing written before the page is live, and the box is empty and says whom you write to', empty.prompt === '' && says.bare && says.words.includes(first.name), { empty: empty.prompt, says });

    // a.
    const NEW = 'second half';
    const a = await early(() => letters(NEW));
    const stands = await inBox(NEW);
    check('letters typed in an empty box before the page is live: they are seen there, and every one stands there after, once', a.dead && a.seen === NEW && stands.prompt === NEW, { early: a, after: stands.prompt });
    const went = await enter();
    check('… and Enter then sends just them, once', JSON.stringify(went) === JSON.stringify({ sent: [NEW], after: '' }), went);
    await clear();

    // b.
    const OLD = 'First half,', BOTH = `${OLD}${NEW}`;
    await write(OLD); await wait(400);
    const b = await early(() => letters(NEW));
    const joined = await inBox(BOTH);
    check('the same with a draft that was being written: the new letters go on in it, each once', b.dead && b.seen === NEW && joined.prompt === BOTH, { early: b, after: joined.prompt });
    await rule.reload(); await settle((s) => s.header === first.name);
    const again = await inBox(BOTH);
    check('… and so they stand after one more reload', again.prompt === BOTH, again.prompt);
    await ev(() => document.querySelector('.prompt')?.focus());
    const both = await enter();
    check('… and Enter sends just that, once', JSON.stringify(both) === JSON.stringify({ sent: [BOTH], after: '' }), both);
    await clear();

    // c.
    const n = stub.sent.length;
    const c = await early(async () => { await letters('one'); await key('Enter'); await letters('two'); });
    const lines = await inBox('one\ntwo');
    check('Enter before the page is live: nothing is sent, and the words before it and after it stand there on two lines', c.dead && lines.prompt === 'one\ntwo' && stub.sent.length === n, { early: c, after: lines.prompt, sent: stub.sent.slice(n) });
    await clear();

    // h. The fast person: the whole message and Enter before the page is live, and nothing more. Then Enter again, with no click.
    const before = stub.sent.length, FAST = 'sent too soon';
    const h = await early(async () => { await letters(FAST); await key('Enter'); await shot('early-enter-1-too-soon'); });
    // The quiet line over the box. `line` in state() is the red one, of a file that was not taken.
    const quiet = () => ev(() => document.querySelector('.convo > .composer-wrap .composer-quiet')?.textContent ?? null);
    await settle((s) => s.prompt === FAST); await until(async () => !!(await quiet()), 8000, 'the quiet line').catch(() => {});
    const told = await quiet(); await wait(1500);
    const unsent = stub.sent.slice(before).map((m) => m.content), still = await state(), line = await quiet();
    await shot('early-enter-2-words-stand');
    check('a message and Enter before the page is live: nothing is sent, the words stand there, and the box says so', h.dead && !unsent.length && still.prompt === FAST && line === NOT_SENT, { early: h, told, after: still.prompt, line, unsent });
    await key('Enter');
    const gone = await settle((s) => s.prompt === ''); await wait(2000);
    const once = stub.sent.slice(before).map((m) => m.content);
    await shot('early-enter-3-sent-once');
    check('… and one more Enter sends it, exactly once, and the box is empty', JSON.stringify(once) === JSON.stringify([FAST]) && gone.prompt === '' && (await state()).prompt === '', { sent: once, after: gone.prompt });
    await clear();

    // d. From the real clipboard, as the browser pastes by itself.
    await windowFocus(true);
    await mayCopy('granted');
    const paste = () => page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'v', code: 'KeyV', commands: ['paste'] });
    const inIt = (f, what) => until(() => ev(f), 5000, what);
    await ev(() => navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob(['<b style="color: red">red</b> <a href="https://example.com/">words</a>'], { type: 'text/html' }), 'text/plain': new Blob(['red words'], { type: 'text/plain' }) })]));
    await write(OLD); await wait(400);
    const d = await early(async () => { await paste(); await inIt(() => /words/.test(document.querySelector('.prompt').innerText), 'the pasted words'); await letters(' and more'); });
    const PASTED = 'red words and more';
    await inBox(`${OLD}${PASTED}`); await letters('!');
    const pasted = await inBox(`${OLD}${PASTED}!`), plain = await ev(() => [...document.querySelector('.prompt').querySelectorAll('*')].every((x) => /^(DIV|BR)$/.test(x.tagName) && !x.attributes.length));
    check('words copied from a page and pasted before the page is live: they stand there as plain words after the draft from before, and what is typed then and later comes after them', d.dead && bare(d.seen) === PASTED && bare(pasted.prompt) === `${OLD}${PASTED}!` && plain, { early: d, after: pasted.prompt, plain });
    await clear();
    await mayCopy('granted');
    await ev(async () => { const c = document.createElement('canvas'); c.width = 40; c.height = 30; c.getContext('2d').fillRect(0, 0, 40, 30); const png = await new Promise((r) => c.toBlob(r)); await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]); });
    const p = await early(async () => { await letters('look'); await paste(); await inIt(() => !!document.querySelector('.prompt img'), 'the pasted picture'); });
    const picture = await settle((s) => s.prompt === 'look' && s.chips.length === 1), left = await ev(() => document.querySelectorAll('.prompt img').length);
    check('a picture pasted before the page is live waits with the message, beside the words', p.dead && picture.prompt === 'look' && picture.chips.length === 1 && !left, { early: p, after: picture.prompt, chips: picture.chips, left });
    await clear();

    // e.
    await write(OLD); await wait(400);
    const e = await early(async () => { await letters(NEW); await ev(() => { document.querySelector('.prompt').__first = true; document.querySelector('.convo').prepend(document.createElement('i')); }); });
    const anew = await inBox(BOTH), other = await ev(() => !document.querySelector('.prompt').__first);
    precondition('the page was drawn anew, with another box', other, e);
    await letters('!');
    const more = await inBox(`${BOTH}!`);
    check('the page is drawn anew as it goes live, with another box: the letters stand in that one, once, after the draft from before, and the next one comes after them with no click', e.dead && anew.prompt === BOTH && more.prompt === `${BOTH}!`, { early: e, after: anew.prompt, more: more.prompt });
    await clear();
    // g.
    const there = (f) => until(() => ev(f).catch(() => false), 15000, 'the page that comes'), backIn = async () => (await settle((s) => s.prompt === NEW, 3000)).prompt;
    const inTheMoment = {
      'loaded again, twice': async () => {
        const seen = [];
        for (let i = 0; i < 2; i++) {
          await ev(() => { window.__before = true; });
          await leave(() => page.send('Page.reload', {}));
          await there(() => !window.__before && !!document.querySelector('.prompt'));
          seen.push(await backIn());
        }
        return { seen };
      },
      'left with Back and come to again': async () => {
        const { currentIndex: at, entries } = await page.send('Page.getNavigationHistory'), to = (i) => leave(() => page.send('Page.navigateToHistoryEntry', { entryId: entries[i].id }));
        await to(at - 1);
        await there(() => location.pathname.startsWith('/gate/') && !!document.body);
        const other = (await state()).prompt;
        await to(at);
        await there(() => location.pathname === '/' && !!document.querySelector('.prompt'));
        return { other, seen: [await backIn()] };
      },
    };
    for (const [how, goes] of Object.entries(inTheMoment)) {
      await open(`${base}/gate/oracle-turn-1040`); await go(first); // the page that Back shows
      let g;
      const e = await early(async () => { await letters(NEW); g = await goes(); }), live = await inBox(NEW);
      check(`letters typed before the page is live, and it is ${how}, in that moment: they stand there again, once, and also when it is live`, e.dead && g.seen.every((x) => x === NEW) && !(g.other ?? '').includes(NEW) && live.prompt === NEW, { early: e, ...g, after: live.prompt });
      await rule.reload(); await settle((s) => s.header === first.name);
      const kept = await inBox(NEW);
      await ev(() => document.querySelector('.prompt')?.focus());
      const sent = await enter();
      await rule.reload(); await settle((s) => s.header === first.name); await wait(500);
      const over = (await state()).prompt;
      check('… the live page keeps them as its own: loaded again they stand there once, Enter sends just them, once, and then they are gone', kept.prompt === NEW && JSON.stringify(sent) === JSON.stringify({ sent: [NEW], after: '' }) && over === '', { kept: kept.prompt, sent, over });
      await clear();
    }
  } finally {
    await mayCopy('prompt').catch(() => {});
    stub.rowsBy.set(first.session, kept);
    await forget();
  }
}
