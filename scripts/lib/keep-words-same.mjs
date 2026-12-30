// Two messages that look the same are two messages (app/src/chat/outbox.ts): every pasted picture is called image.png, and
// short words are written again. And the edges of a browser's storage. On the live page with Ada (`first`) and Bea
// (`second`), against the stand-in Barkpark. Helpers from keep-words.mjs. In each, what a person wrote is in the end sent
// once, or in the box, and a line never says "safe" of what is not.
//  a. image.png on its way, another image.png in the box, a reload: both are there.
//  b. the first image.png goes late: the other one, alone in the box, stays.
//  c. two tabs, an image.png in each: the first tab sends its own, the second keeps its own, also after a reload.
//  d. "yes please" is taken, and again "yes please", whose answer is lost: one row of it stands in the conversation after a
//     reload, and the second is still in the box with a line; with two rows there, the box is empty.
//  e. the same with two pictures of one name: the first one's row does not clear the second.
//  f. words about the picture open in the viewer, a reload while they are on their way: they are in the bot's box with that
//     picture; sent again it ran once, with the picture.
//  g. two messages with a picture each fail while another bot is open: both words and both pictures are back, in order.
//     Reloaded there, they still are.
//  h. words typed before the browser's store has answered: after the kept ones, and never twice.
//  i. a message with no answer, changed by a letter: "safe" is gone and does not come back with the letter; sent, it has a
//     key of its own. Emptied, the browser keeps none of its words.
//  j. one message that failed, in two tabs, Enter in both: it ran once.
//  k. the browser's storage is full at Enter, then a reload: the words are there.
//  l. what an earlier BarkBot kept under barkbot.key.*: gone, and the same words in the box say to look first.
//  m. two messages about the picture in the viewer, both failing there: the viewer closed, both words stand once in the
//     bot's box, with the picture once; the same with one message; and a picture that stood in that box stays kept.
//  n. a first message whose conversation is not open yet, and the browser's Back: back at its bot, without a reload, its
//     words are there.
//  o. a message that failed while another bot was open, beside words left in the box: read back, and the box emptied, its
//     tile says Draft no more.
//  p. one message in two tabs, Enter in both, and the first ends with an unknown outcome: the second does not go by
//     itself; both boxes have the words, and say to look first. What is noted of its tries for both tabs holds no words, and
//     notes a day old are gone.
//  q. a draft that says to look first, refused before Barkpark looks at its key, twice, and once more after a reload: the
//     box says so each time, till the message is taken.
//  r. words of its own in each of two tabs: neither box takes the other's; one loaded again has its own; the other closed, its
//     words come beside them when the bot is opened again, with a line, also after a reload.
import { hands } from './keep-words.mjs';

const DOT = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const picture = (tail) => ({ name: 'image.png', type: 'image/png', b64: Buffer.concat([Buffer.from(DOT, 'base64'), Buffer.from(tail)]).toString('base64') });
const A = picture('one'), B = picture('two');
const src = (p) => `data:image/png;base64,${p.b64}`;

/** What is noted of messages' tries ([key, note] each): the send key and what came of it, and nothing the person wrote. Also
 *  read of what the real modules store (outbox.test.mjs), so it cannot be right only here. */
export const notesHoldNoWords = (kept, words) => kept?.length > 0 && !JSON.stringify(kept).includes(words) && kept.every(([, v]) => Object.keys(v).sort().join() === 'at,sends' && v.sends.length > 0 && v.sends.every((t) => t.key && t.how && Object.keys(t).every((x) => ['id', 'key', 'to', 'at', 'how', 'next', 'files'].includes(x))));

export async function keepWordsSame(rule) {
  const { check, precondition, ev, base, until, wait, key, page, stub, rec, hostId, first, second, connect, chromeJson } = rule;
  const NEW = { name: 'Dov', id: 'd5e6f708-192a-4b3c-9d4e-5f60718293a4' }, was = { ids: structuredClone(stub.prefs.get('barkbot.bots')), sessions: [...stub.sessions] };
  const kept = [first, second].map((b) => [b.session, stub.rowsBy.get(b.session)]);
  const { state, settle, go, pick, attach, write, letGo, onItsWay, reloadNow, clear, forget } = hands(rule);
  const drop = () => { stub.holdDrop = false; stub.heldSends.splice(0).forEach((x) => x()); };
  const take = () => { stub.holdTake = false; stub.heldSends.splice(0).forEach((x) => x()); };
  const has = (s, ...pics) => s.srcs.length === pics.length && pics.every((p) => s.srcs.includes(src(p)));
  const row = (seq, text, ...ids) => ({ seq, role: 'user', source_markdown: text, inserted_at: new Date().toISOString(), ...(ids.length ? { attachments: ids.map((id) => ({ id, media_type: 'image/png', byte_size: 72, name: 'image.png' })) } : {}) });
  const rows = (...more) => stub.rowsBy.set(first.session, [{ seq: 1, role: 'user', source_markdown: first.says }, ...more]);
  const focus = () => ev(() => document.querySelector('.prompt')?.focus());
  const send = async () => { const h = stub.heldSends.length; await focus(); await key('Enter'); return onItsWay(h); };
  const SAFE = /again is safe/, LOOK = /look in the conversation/;
  const tab = async (f) => {
    const browser = await connect(await chromeJson('version'));
    const { targetId } = await browser.send('Target.createTarget', { url: `${base}/?bot=${first.id}` });
    const two = await connect((await chromeJson('list')).find((x) => x.id === targetId));
    const look = () => two.evaluate(() => ({ header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null, prompt: document.querySelector('.prompt')?.innerText.trim() ?? null, line: document.querySelector('.composer-refused')?.textContent ?? null, srcs: [...document.querySelectorAll('.composer-attachments img')].map((x) => x.src) })).catch(() => ({ srcs: [] }));
    const is = async (want, ms = 8000) => { await until(async () => want(await look()), ms, 'tab two').catch(() => {}); return look(); };
    // Its name stands there before the page is live: a file picked then is heard by nobody.
    const live = () => two.evaluate(() => { const a = document.querySelector('.app'); return document.readyState === 'complete' && !!a && Object.keys(a).some((k) => k.startsWith('__reactFiber$')); }).catch(() => false);
    try { await until(live, 30000, 'tab two live').catch(() => {}); await is((s) => s.header === first.name, 20000); await wait(800); return await f(two, look, is); } finally { await browser.send('Target.closeTarget', { targetId }).catch(() => {}); two.close(); browser.close(); }
  };

  try {
    first.says = 'apples are for Ada'; second.says = 'bananas are for Bea';
    rows(); stub.rowsBy.set(second.session, [{ seq: 1, role: 'user', source_markdown: second.says }]);
    await go(first);
    const start = await state();
    precondition(`${first.name}'s box is empty`, start.header === first.name && start.prompt === '' && !start.chips.length && !start.line, start);

    // a.
    stub.holdDrop = true;
    await attach(A, 1);
    const awayA = await send();
    await attach(B, 1);
    await wait(300);
    await reloadNow(first);
    const both = await settle((s) => s.srcs.length === 2);
    check('two different pictures both called image.png, one on its way and one in the box, and a reload: both are in the box, with a line that does not say again is safe', awayA && has(both, A, B) && LOOK.test(both.line ?? '') && !SAFE.test(both.line ?? ''), { line: both.line, n: both.srcs.length });
    drop();
    await clear();

    // b.
    stub.holdTake = true;
    await attach(A, 1);
    const awayB = await send();
    await pick(second);
    await pick(first).then(() => wait(500));
    if ((await state()).chips.length) await clear();
    await attach(B, 1);
    take();
    await wait(1200);
    const stays = await state();
    await reloadNow(first);
    const staysAfter = await settle((s) => s.srcs.length === 1);
    check('an image.png that goes late does not take another image.png out of the box, nor out of what the browser keeps', awayB && has(stays, B) && has(staysAfter, B), { now: stays.chips, after: staysAfter.chips });
    await clear();

    // c.
    await tab(async (two, look, is) => {
      await two.evaluate((f) => { const input = document.querySelector('.composer-wrap input[type=file]'); const dt = new DataTransfer(); dt.items.add(new File([Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0))], f.name, { type: f.type })); input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true })); }, B);
      const had = await is((s) => s.srcs.length === 1);
      await wait(400);
      const s0 = stub.sent.length;
      await attach(A, 1);
      await focus(); await key('Enter');
      await until(() => stub.sent.length > s0, 5000, 'the first tab\'s').catch(() => {});
      await wait(800);
      const mine = await state(), theirs = await look();
      await two.send('Page.reload');
      await wait(500);
      const after = await is((s) => s.header === first.name && s.srcs.length === 1, 15000);
      check('two tabs, an image.png in each: the first sends its own, and the second still has its own, also after a reload', has(had, B) && stub.sent.length === s0 + 1 && !mine.chips.length && has(theirs, B) && has(after, B), { had: had.srcs.length, mine: mine.chips, theirs: theirs.srcs.length, after: after.srcs.length });
    });
    await reloadNow(first); await settle((s) => s.chips.length === 1, 3000); await clear();

    // d.
    const YES = 'yes please';
    await write(YES); await focus(); await key('Enter'); await wait(800);
    stub.holdDrop = true;
    await write(YES);
    const awayD = await send();
    rows(row(2, YES));
    await reloadNow(first);
    await settle((s) => s.said.includes(YES)); await wait(1000);
    const one = await state();
    drop();
    rows(row(2, YES), row(3, YES));
    await reloadNow(first);
    const two = await settle((s) => s.prompt === ''); await wait(500);
    const none = await state();
    check('the same short words twice, the first taken and the answer to the second lost: with one row of them in the conversation the second is still in the box, with a line; with two rows it went, and the box is empty', awayD && one.prompt === YES && /may have been sent/.test(one.line ?? '') && two.prompt === '' && none.prompt === '' && !none.line, { one, none });
    if (none.prompt) await clear();

    // e.
    const uploadA = stub.uploads.length, sendA = stub.sent.length, keyA = stub.keyed.length;
    const pictureRows = () => ev(() => [...document.querySelectorAll('.turn-attached .tile-open')].map((t) => t.getAttribute('aria-disabled')));
    precondition('no earlier chip, held send or tile before the first pick', !(await state()).chips.length && !stub.heldSends.length && !(await pictureRows()).length, none);
    await attach(A, 1); await focus();
    const ready = async (p) => {
      const s = await state();
      return has(s, p) && s.chips.length === 1 && s.prompt === '' && await ev(() => document.activeElement.matches('.prompt'));
    };
    precondition('only the first picture waits before Enter', await ready(A) && stub.uploads.length === uploadA && stub.sent.length === sendA, { uploadA, sendA });
    await key('Enter');
    await until(async () => {
      const tiles = await pictureRows();
      return stub.uploads.length === uploadA + 1 && stub.sent.length === sendA + 1 && tiles.length === 1 && !tiles[0] && !(await state()).chips.length;
    }, 15000, 'the first picture to go');
    const idA = stub.uploads[uploadA];
    stub.holdDrop = true;
    await attach(B, 1); await focus();
    precondition('only the second picture waits for its own send', await ready(B) && !stub.heldSends.length && stub.keyed.length === keyA + 1 &&
      stub.uploads.length === uploadA + 1 && stub.sent.length === sendA + 1, { idA });
    await key('Enter');
    await until(() => stub.heldSends.length === 1 && stub.keyed.length === keyA + 2 && stub.uploads.length === uploadA + 2 && stub.sent.length === sendA + 2, 15000, 'the second picture held');
    const idB = stub.uploads[uploadA + 1], keyB = stub.keyed[keyA + 1].key, awayE = stub.heldSends.length === 1;
    const takenB = () => ev((k) => {
      const note = JSON.parse(localStorage.getItem('barkbot.went.' + k));
      return note && note.ok === 1;
    }, keyB);
    precondition('two distinct uploads and the second not known to have gone', !!idA && !!idB && idA !== idB && !!keyB && await takenB() === false, { idA, idB });
    const fresh = async () => {
      const origin = await ev(() => performance.timeOrigin);
      await reloadNow(first);
      await until(() => ev((before) => performance.timeOrigin !== before && !!document.querySelector('.share[data-stored=known]'), origin), 30000, 'stored rows on a new page');
    };
    rows(row(4, '', idA));
    await fresh();
    await until(async () => (await pictureRows()).length === 1 && has(await state(), B) && /may have been sent/.test((await state()).line ?? ''), 15000, 'the first row beside the second draft');
    const pic = await state();
    drop();
    precondition('the first row did not settle the second send', await takenB() === false, pic);
    rows(row(4, '', idA), row(5, '', idB));
    await fresh();
    await until(async () => (await pictureRows()).length === 2 && await takenB() && !(await state()).chips.length && !(await state()).line, 15000, 'the second stored row to settle its own send');
    const noPic = await state();
    check('the same with two pictures of one name: the row of the first does not clear the second; its own row does', awayE && has(pic, B) && /may have been sent/.test(pic.line ?? '') && !noPic.chips.length && !noPic.line, { pic: [pic.chips, pic.line], noPic: [noPic.chips, noPic.line] });
    if (noPic.chips.length) await clear();

    // f.
    const shown = idA;
    rows(row(6, 'a picture to ask about', shown));
    await rule.open(`${base}/?bot=${first.id}`);
    await until(async () => (await pictureRows()).length === 1 && (await state()).said.includes('a picture to ask about'), 15000, 'the one stored picture');
    precondition('the picture is ready and no viewer is open', !!shown && await ev(() => !document.querySelector('.viewer')), { shown });
    await ev(() => document.querySelector('.turn-attached .picture-tiles .tile-open').click());
    await until(() => ev((id) => document.querySelector('.viewer-stage img')?.getAttribute('src')?.endsWith('/' + id) && document.querySelector('#viewer-name')?.textContent === 'image.png' && !!document.querySelector('.viewer .prompt'), shown), 10000, 'image.png in the viewer');
    stub.holdDrop = true;
    const sF = stub.sent.length, kF = stub.keyed.length, hF = stub.heldSends.length, uploads = stub.uploads.length;
    await ev(() => document.querySelector('[role=dialog].viewer .prompt')?.focus());
    precondition('the question is new in both boxes', await ev(() => document.activeElement.matches('.viewer .prompt') && !document.activeElement.innerText.trim() &&
      !document.querySelector('.convo > .composer-wrap .prompt').innerText.trim() && !document.querySelector('.composer-attachments, .composer-refused')), { shown });
    await page.send('Input.insertText', { text: 'what is this' });
    precondition('the viewer holds the question and nothing has gone', stub.sent.length === sF && stub.keyed.length === kF && !hF && await ev(() => document.activeElement.matches('.viewer .prompt') && document.activeElement.innerText.trim() === 'what is this'), { sF, kF, hF });
    await key('Enter');
    await until(() => stub.heldSends.length === hF + 1 && stub.sent[sF]?.content === 'what is this', 15000, 'the held viewer message');
    const awayF = stub.heldSends.length === hF + 1;
    await fresh();
    await until(async () => { const s = await state(); return s.prompt === 'what is this' && s.chips.length === 1 && /may have been sent/.test(s.line ?? ''); }, 15000, 'the restored viewer question, picture and warning');
    const about = await state();
    drop();
    await focus();
    const replays = stub.replays;
    precondition('one request before retrying the restored picture', about.chips[0] === 'image.png' && stub.keyed.length === kF + 1 && !!stub.keyed[kF].key && stub.sent.length === sF + 1 &&
      await ev(() => !document.querySelector('.viewer') && document.activeElement.matches('.prompt') && document.activeElement.innerText.trim() === 'what is this' &&
        document.querySelectorAll('.attach-pic').length === 1 && !document.querySelector('.transcript').textContent.includes('what is this')), about);
    await key('Enter');
    await until(async () => { const s = await state(); return stub.keyed.length >= kF + 2 && stub.replays > replays && s.prompt === '' && !s.chips.length &&
      await ev(() => !document.querySelector('.bubble[data-sending]') && [...document.querySelectorAll('.bubble-user .bubble-text')].some((b) => b.textContent === 'what is this')); }, 15000, 'the retry to be answered');
    const asked = stub.keyed.slice(kF);
    check('both requests were for these words, with one replay and no further upload', asked.length === 2 && asked.every((a) => a.content === 'what is this') && stub.replays === replays + 1 && stub.uploads.length === uploads, { asked });
    check('words about the picture open in the viewer, and a reload while they are on their way: they are in the box with that picture, and sent again it ran once, with the picture', awayF && about.prompt === 'what is this' && about.chips[0] === 'image.png' && /may have been sent/.test(about.line ?? '') && stub.sent.length === sF + 1 && JSON.stringify(stub.sent.at(-1).attachments) === JSON.stringify([{ id: shown, name: 'image.png' }]) && asked.length === 2 && asked[0].key === asked[1].key, { about, asked, sent: stub.sent.slice(sF) });
    rows();

    // g.
    await go(first);
    stub.holdSend = true;
    await attach(A, 1); await write('with the first');
    const awayG = await send();
    await attach(B, 1); await write('with the second');
    await focus(); await key('Enter'); await wait(300); // it stays in the box, behind the first
    await pick(second);
    letGo(false);
    await settle((s) => s.drafts.includes(first.name));
    const pair = await pick(first).then(() => settle((s) => s.srcs.length === 2));
    await wait(500);
    await reloadNow(first);
    const pairAfter = await settle((s) => s.srcs.length === 2);
    check('a message with an image.png on its way and one more behind it, the first failing while another bot is open: both words and both pictures are back, in the order they were sent, with a line, also after a reload', awayG && (pair.prompt ?? '').split('\n').filter((x) => x.trim()).join('|') === 'with the first|with the second' && pair.srcs[0] === src(A) && pair.srcs[1] === src(B) && !!pair.line && pairAfter.prompt === pair.prompt && pairAfter.srcs.join() === pair.srcs.join(), { prompt: pair.prompt, n: pair.srcs.length, line: pair.line, after: pairAfter.prompt, nAfter: pairAfter.srcs.length });
    await clear();

    // h.
    const slow = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `{ const open = IDBFactory.prototype.open; IDBFactory.prototype.open = function (...a) { const r = open.apply(this, a); let f = null; Object.defineProperty(r, 'onsuccess', { get: () => f, set: (x) => { f = x; } }); r.addEventListener('success', (e) => setTimeout(() => f?.call(r, e), 4000)); return r; }; }` });
    const early = async (text) => { await reloadNow(first); await write(text); const at = (await state()).prompt; await wait(4500); return { at, then: (await state()).prompt }; };
    const alone = await early('hello');
    await clear(); await write('kept before'); await wait(300);
    const after = await early('typed early');
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: slow.identifier });
    await reloadNow(first);
    const later = await settle((s) => s.prompt !== '');
    check('words typed before the browser\'s store has answered stand once, after what it had kept, also after a reload', alone.at === 'hello' && alone.then === 'hello' && after.at === 'typed early' && (after.then ?? '').split('\n').filter((x) => x.trim()).join('|') === 'kept beforetyped early' && later.prompt.split('\n').filter((x) => x.trim()).join('|') === 'kept beforetyped early', { alone, after, later: later.prompt });
    await clear();

    // i.
    const kI = stub.keyed.length;
    stub.dropAnswer = true;
    await write('a secret plan'); await focus(); await key('Enter');
    const lost = await settle((s) => s.prompt !== '' && !!s.line);
    stub.dropAnswer = false;
    await focus();
    await page.send('Input.insertText', { text: 's' });
    const changed = await settle((s) => LOOK.test(s.line ?? ''), 2000);
    await key('Backspace');
    await wait(300);
    const undone = await state();
    await reloadNow(first);
    const reloaded = await settle((s) => s.prompt !== '');
    await focus(); await key('Enter'); await settle((s) => s.prompt === ''); await wait(500);
    const keysI = stub.keyed.slice(kI).map((k) => k.key);
    stub.dropAnswer = true;
    await write('a secret plan'); await focus(); await key('Enter');
    await settle((s) => s.prompt !== '' && !!s.line);
    stub.dropAnswer = false;
    await clear(); await wait(500);
    const words = await ev(() => Object.keys(localStorage).filter((k) => String(localStorage.getItem(k)).includes('secret plan') && !k.startsWith('barkbot.sent.') /* Up brings back what was sent */));
    check('a message with no answer, changed by a letter: the line says to look first, also once the letter is gone again and after a reload, and it goes under a key of its own; emptied, the browser has none of its words in a draft or a message', SAFE.test(lost.line ?? '') && LOOK.test(changed.line ?? '') && undone.prompt === 'a secret plan' && LOOK.test(undone.line ?? '') && !SAFE.test(undone.line ?? '') && LOOK.test(reloaded.line ?? '') && new Set(keysI).size === 2 && !words.length, { lost: lost.line, changed: changed.line, undone, reloaded: reloaded.line, keysI, words });

    // j.
    stub.failSend = true;
    await write('once from two tabs'); await focus(); await key('Enter');
    await settle((s) => s.prompt !== '');
    stub.failSend = false;
    await wait(300);
    await tab(async (two, look, is) => {
      const seen = await is((s) => s.prompt === 'once from two tabs');
      const sJ = stub.sent.length;
      await two.evaluate(() => document.querySelector('.prompt')?.focus());
      const enter = (t) => t(() => document.querySelector('.composer button[aria-label="Send message"]')?.click());
      await Promise.all([enter(ev), enter((f) => two.evaluate(f))]);
      const gone = await settle((s) => s.prompt === ''), goneToo = await is((s) => s.prompt === '');
      await wait(1500);
      check('one message that failed, in the boxes of two tabs, and sent from both at once: it ran once, and stands in neither', seen.prompt === 'once from two tabs' && stub.sent.length === sJ + 1 && gone.prompt === '' && goneToo.prompt === '' && !(await state()).prompt && !(await look()).prompt, { seen, sent: stub.sent.slice(sJ), gone: gone.prompt, goneToo });
    });

    // p.
    stub.failSend = true;
    await write('one try is enough'); await focus(); await key('Enter');
    await settle((s) => s.prompt !== '');
    stub.failSend = false;
    await wait(300);
    const notes = (old) => ev((old) => new Promise((ok) => { const r = indexedDB.open('barkbot-tries', 1); r.onupgradeneeded = () => r.result.createObjectStore('waiting'); r.onsuccess = () => { const t = r.result.transaction('waiting', 'readwrite'), s = t.objectStore('waiting'), all = []; if (old) s.put({ sends: [], at: Date.now() - 25 * 3600_000 }, 'old'); const c = s.openCursor(); c.onsuccess = () => { if (!c.result) return; all.push([c.result.key, c.result.value]); c.result.continue(); }; t.oncomplete = () => { r.result.close(); ok(all); }; }; r.onerror = () => ok(null); }), old);
    const planted = await notes(true); // before the second tab opens: its page clears the old ones, 10 s after its box has what was kept
    await tab(async (two, look, is) => {
      const seen = await is((s) => s.prompt === 'one try is enough');
      const sP = stub.sent.length;
      // Both at once: each page stands still till one moment, so neither hears of the other's Enter first, and there is no
      // answer before both have pressed. A later Enter takes the message over, and then the words are only where that was.
      let pressed;
      stub.afterTake = { status: 500, body: { error: { code: 'internal_error', message: 'Internal server error' } }, when: new Promise((ok) => (pressed = ok)) };
      const enter = (at) => { while (Date.now() < at); const had = document.querySelector('.prompt')?.innerText.trim(), late = Date.now() - at; document.querySelector('.composer button[aria-label="Send message"]')?.click(); return { had, late }; };
      const at = Date.now() + 2000;
      const enters = await Promise.all([ev(enter, at), two.evaluate(enter, at)]).finally(() => pressed());
      precondition('both tabs had the words as Enter was pressed in them', enters.every((x) => x.had === 'one try is enough'), enters);
      await wait(2500);
      const mine = await settle((s) => s.prompt !== ''), theirs = await is((s) => s.prompt !== '');
      stub.afterTake = null;
      check('one message in two tabs, sent from both at once, the first with an unknown outcome: it goes once, and both boxes have the words and say to look first', seen.prompt === 'one try is enough' && stub.sent.length === sP + 1 && [mine, theirs].every((s) => s.prompt === 'one try is enough' && LOOK.test(s.line ?? '') && !SAFE.test(s.line ?? '')), { sent: stub.sent.slice(sP), enters, mine: [mine.prompt, mine.line], theirs: [theirs.prompt, theirs.line] });
      const cleared = async () => { const all = await notes(false); return !!all && !all.some(([k]) => k === 'old'); };
      await until(cleared, 20000, 'the note a day old is gone').catch(() => {});
      const kept = await notes(false);
      check('what is noted of its tries for both tabs: the send key and the outcome, no words, and the note a day old is gone', planted?.some(([k]) => k === 'old') && notesHoldNoWords(kept, 'one try is enough') && !kept.some(([k]) => k === 'old'), kept);
    });
    await clear();

    // k.
    await go(first);
    await write('words with no room for them'); await wait(400);
    const room = await ev(() => { let n = 0; for (let size = 2 ** 20; size >= 1; size = Math.floor(size / 2)) for (;;) { try { localStorage.setItem(`barkbot.full.${n}`, 'x'.repeat(size)); n++; } catch { break; } if (n > 400) break; } try { localStorage.setItem('barkbot.full.z', 'x'.repeat(40)); return true; } catch { return false; } });
    stub.holdDrop = true;
    const awayK = await send();
    await wait(300);
    await reloadNow(first);
    const roomless = await settle((s) => s.prompt !== '');
    await ev(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('barkbot.full.')) localStorage.removeItem(k); });
    drop();
    check('the browser\'s storage is full at Enter, and a reload while the message is on its way: its words are in the box', !room && awayK && roomless.prompt === 'words with no room for them', { room, awayK, roomless });
    await clear();

    // l.
    await write('from an earlier BarkBot'); await wait(400);
    await ev((s) => localStorage.setItem('barkbot.key.0b1c', JSON.stringify({ sessionId: s, content: 'from an earlier BarkBot', key: '0b1c', at: Date.now() - 60000, refs: [], images: [], imageNames: [], files: [] })), first.session);
    await reloadNow(first);
    const old = await settle((s) => s.prompt !== '');
    const keysL = await ev(() => Object.keys(localStorage).filter((k) => k.startsWith('barkbot.key.')));
    check('what an earlier BarkBot kept of a message that may have gone is taken away, and the same words in the box say to look first', old.prompt === 'from an earlier BarkBot' && LOOK.test(old.line ?? '') && !SAFE.test(old.line ?? '') && !keysL.length, { old, keysL });
    await clear();

    // m.
    rows(row(7, 'a picture to ask about', shown));
    await go(first);
    const inViewer = (t) => ev((t) => { const p = document.querySelector('[role=dialog].viewer .prompt'); p?.focus(); return !!p && t !== null; }, t);
    const openIt = async () => { await ev(() => document.querySelector('.turn-attached .picture-tiles .tile-open')?.click()); await until(() => inViewer(''), 5000, 'the viewer').catch(() => {}); await wait(400); };
    const ask = async (t) => { const h = stub.heldSends.length; await inViewer(''); await page.send('Input.insertText', { text: t }); await key('Enter'); return onItsWay(h); };
    const shut = async () => { await ev(() => document.querySelector('[role=dialog].viewer button[aria-label="Back to chat"]')?.click()); await until(() => ev(() => !document.querySelector('[role=dialog].viewer')), 5000, 'the viewer closed').catch(() => {}); };
    const plainLines = (t) => (t ?? '').split('\n').map((x) => x.trim()).filter(Boolean).join('|');
    stub.holdSend = true;
    await openIt();
    const m1 = await ask('what is it');
    letGo(false); await wait(800);
    await shut();
    const oneBack = await settle((s) => s.prompt !== '' && s.chips.length === 1);
    stub.holdSend = true;
    await openIt();
    const m2 = await ask('and what more');
    await inViewer(''); await page.send('Input.insertText', { text: 'and who drew it' }); await key('Enter'); await wait(300); // it stays in that box, behind the other
    // The picture that stands in the bot's own box is still kept for it while the same picture is asked about.
    const keeps = await ev((bot) => new Promise((ok) => { const r = indexedDB.open('barkbot-waiting'); r.onsuccess = () => { const g = r.result.transaction('waiting').objectStore('waiting').get(bot); g.onsuccess = () => { r.result.close(); ok(g.result?.pictures?.length ?? 0); }; }; r.onerror = () => ok(-1); }), first.id);
    letGo(false); await wait(800);
    await shut();
    await settle((s) => /drew/.test(s.prompt ?? '')); await wait(500);
    const twoBack = await state();
    check('messages about the picture in the viewer that failed there: the viewer closed, one stands in the bot\'s box with the picture; two more join it, each once, and the picture kept there stayed kept', m1 && m2 && oneBack.prompt === 'what is it' && oneBack.chips.length === 1 && !!oneBack.line && keeps === 1 && plainLines(twoBack.prompt).split('|').sort().join('|') === 'and what more|and who drew it|what is it' && twoBack.chips.every((c) => c === 'image.png') && twoBack.chips.length === 2 && !!twoBack.line, { m1, m2, oneBack: [oneBack.prompt, oneBack.chips, oneBack.line], keeps, twoBack: [twoBack.prompt, twoBack.chips, twoBack.line] });
    await clear(); rows();

    // n.
    stub.prefs.set(`barkbot.bot.${NEW.id}`, rec(NEW.name, hostId, null));
    stub.prefs.set('barkbot.bots', { ids: [...(was.ids?.ids ?? []), NEW.id] });
    await go(second);
    await pick(NEW);
    stub.slowNew = true;
    await write('before anything opened'); await focus(); await key('Enter');
    await until(() => stub.slow.size > 0, 8000, 'its conversation').catch(() => {});
    await ev(() => history.back());
    const gone = await settle((s) => s.bot === second.id && s.said.includes(second.says), 15000);
    await wait(500);
    const again = await pick(NEW).then(() => settle((s) => s.prompt !== ''));
    stub.slow.clear(); stub.slowNew = false;
    check('a first message whose conversation is not open yet, and the browser\'s Back: at its bot again, without a reload, its words are in the box with a line that it was not sent', gone.bot === second.id && again.prompt === 'before anything opened' && /not sent/.test(again.line ?? ''), { gone: gone.bot, again });
    await clear();

    // o.
    await go(first);
    stub.holdSend = true;
    await write('no draft after this');
    const awayO = await send();
    await write('left in the box'); await wait(300);
    await pick(second);
    letGo(false);
    const marked = await settle((s) => s.drafts.includes(first.name));
    const joined = await pick(first).then(() => settle((s) => /no draft after this/.test(s.prompt ?? '')));
    await clear(); await wait(500);
    await pick(second); await wait(500);
    const unmarked = await state();
    check('a message that failed while another bot was open, read back and taken out of the box: its tile said Draft, and does no more', awayO && marked.drafts.includes(first.name) && /no draft after this/.test(joined.prompt ?? '') && !unmarked.drafts.includes(first.name), { marked: marked.drafts, joined: joined.prompt, unmarked: unmarked.drafts });

    // q.
    await go(first);
    const PLAN = 'a plan that may have gone', MORE = `${PLAN}, and more`;
    stub.dropAnswer = true;
    await write(PLAN); await focus(); await key('Enter');
    await settle((s) => s.prompt === PLAN && !!s.line);
    stub.dropAnswer = false;
    await focus(); await page.send('Input.insertText', { text: ', and more' });
    const doubted = await settle((s) => s.prompt === MORE && LOOK.test(s.line ?? ''));
    precondition('a draft of its own says to look first', doubted.prompt === MORE && LOOK.test(doubted.line ?? '') && !SAFE.test(doubted.line ?? ''), doubted);
    const says = (s) => s.prompt === MORE && LOOK.test(s.line ?? '') && !SAFE.test(s.line ?? '');
    // Enter, and what stands there once Barkpark has refused it and the words are back.
    const refused = async () => {
      const n = stub.failedSends.length;
      await focus(); await key('Enter');
      await until(() => stub.failedSends.length > n, 8000, 'the refusal').catch(() => {});
      return { asked: stub.failedSends.length - n, ...await settle((s) => s.prompt === MORE && /Too many requests/.test(s.over ?? '')) };
    };
    stub.tooMany = true;
    const once = await refused(), twice = await refused();
    await reloadNow(first);
    const read = await settle((s) => s.prompt === MORE && !!s.line);
    const thrice = await refused();
    stub.tooMany = false;
    const sQ = stub.sent.length;
    await focus(); await key('Enter');
    await until(() => stub.sent.length > sQ, 8000, 'the message to go').catch(() => {});
    const taken = await settle((s) => s.prompt === '' && !s.line);
    const short = ({ asked, prompt, line, over }) => ({ asked, prompt, line, over });
    check('a draft that says to look first, sent and refused with "too many requests": the conversation says why and the box still says to look first, also at the second refusal, after a reload and at the one after that; taken, the box is empty', [once, twice, thrice].every((s) => s.asked === 1 && /Too many requests/.test(s.over ?? '') && says(s)) && says(read) && stub.sent.length === sQ + 1 && stub.sent.at(-1).content === MORE && taken.prompt === '' && !taken.line, { once: short(once), twice: short(twice), read: short(read), thrice: short(thrice), sent: stub.sent.slice(sQ), taken: short(taken) });

    // r.
    await (async () => {
      await go(first);
      await write('written in the first tab');
      await until(() => ev((b) => Object.keys(localStorage).some((k) => k.startsWith(`barkbot.own.${b}.`)), first.id), 5000, 'the first tab\'s words kept').catch(() => {});
      const said = (s) => (s.prompt ?? '').split('\n').map((x) => x.trim()).filter(Boolean);
      const both = await tab(async (two, look, is) => {
        const read = await is((s) => s.prompt === 'written in the first tab');
        await two.evaluate(() => { const p = document.querySelector('.prompt'); p.focus(); const sel = getSelection(); sel.selectAllChildren(p); });
        await two.send('Input.insertText', { text: 'written in the second tab' });
        const theirs = await is((s) => s.prompt === 'written in the second tab');
        await until(() => ev((b) => Object.keys(localStorage).filter((k) => k.startsWith(`barkbot.own.${b}.`)).length === 2, first.id), 5000, 'both tabs\' words kept').catch(() => {});
        const mine = await state();
        await focus(); await page.send('Input.insertText', { text: ', and more' });
        const longer = await settle((s) => s.prompt === 'written in the first tab, and more');
        await reloadNow(first);
        const again = await settle((s) => s.prompt !== '');
        return { read, theirs, mine, longer, again, after: await look() };
      });
      check('words in two tabs: neither box takes the other\'s, and the one loaded again has its own', both.read.prompt === 'written in the first tab' && both.theirs.prompt === 'written in the second tab' && both.mine.prompt === 'written in the first tab' && both.again.prompt === 'written in the first tab, and more' && !both.again.line && both.after.prompt === 'written in the second tab', both);
      const beforeOpen = await state();
      await pick(second); await pick(first);
      const together = await settle((s) => said(s).length === 2);
      await reloadNow(first);
      const kept2 = await settle((s) => said(s).length === 2);
      await focus(); await page.send('Input.insertText', { text: '!' });
      const typed = await settle((s) => !s.line);
      check('the second tab closed: its words come when the bot is opened again, not before, over the first\'s, which were written later, with a line that goes as its person writes; also after a reload', beforeOpen.prompt === 'written in the first tab, and more' && [together, kept2].every((s) => said(s).join('|') === 'written in the second tab|written in the first tab, and more' && /written in another tab/.test(s.line ?? '')) && !typed.line, { beforeOpen, together, kept2, typed });
      await clear();
    })();
  } finally {
    stub.slow.clear(); stub.slowNew = false;
    stub.prefs.delete(`barkbot.bot.${NEW.id}`); if (was.ids) stub.prefs.set('barkbot.bots', was.ids); stub.sessions = was.sessions;
    stub.holdSend = false; stub.holdDrop = false; stub.holdTake = false; stub.dropAnswer = false; stub.failSend = false; stub.tooMany = false; stub.afterTake = null; stub.heldSends.splice(0).forEach((answer) => answer());
    await forget();
    for (const [id, r] of kept) if (r) stub.rowsBy.set(id, r); else stub.rowsBy.delete(id);
  }
}
