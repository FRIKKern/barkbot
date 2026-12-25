// From Enter on, one's own message stands in the conversation or in the box: on every drawn frame in one of them, never in
// both, never in neither (routes/index.tsx standing, Composer.tsx putBack). Before, it stood nowhere until Barkpark had
// answered the send: 0.2 to 1 s, and up to 80 s.
//  1. Words, the answer held for 3 s: there in the first two frames, and still; the sign for a slow send (transcript.css
//     .on-its-way) from 2 s on and not before, still with reduced motion, said once; gone with the answer.
//  2. Words, the answer a failure: out of the conversation in the frame they are back in the box.
//  3. A picture, its upload held: drawn from the box's own copy at once and on every frame after, also when Barkpark has it;
//     no buttons on it and no viewer until then, and the message names it by Barkpark's id.
// Control: in 1 and 2 the stand-in holds the message and has not answered; in 3 the picture is not stored.
// Uses stub.holdTake, stub.holdSend, stub.holdUpload.
export async function shownAtOnce({ check, precondition, ev, open, base, page, key, click, until, wait, stub }) {
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'an older question' }, { seq: 2, role: 'assistant', source_markdown: 'an older answer' }];
  await open(`${base}/`);
  await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) === 2, 15000, 'the stored messages').catch(() => {});
  await wait(500);
  // Every frame from Enter, as drawn: read in a task of its own right after it.
  const watch = (words) => ev((words) => {
    window.__seen = []; window.__said = 0;
    const ch = new MessageChannel(); let t0 = null;
    addEventListener('keydown', (e) => { if (e.key === 'Enter' && t0 === null) { t0 = performance.now(); requestAnimationFrame(frame); } }, { capture: true, once: true });
    new MutationObserver(() => { if (document.querySelector('.slow-said')?.textContent === 'Sending…') window.__said++; }).observe(document.querySelector('.slow-said'), { childList: true, characterData: true, subtree: true });
    ch.port1.onmessage = () => {
      const row = [...document.querySelectorAll('.turn-user')].filter((r) => r.querySelector('.bubble-text')?.textContent.includes(words)), box = document.querySelector('.transcript').getBoundingClientRect();
      const sign = document.querySelector('.on-its-way'), img = [...document.querySelectorAll('.turn-user .tile img')].at(-1);
      window.__seen?.push({ t: Math.round(performance.now() - t0), there: row.length, back: document.querySelector('.convo > .composer-wrap .prompt').innerText.includes(words) ? 1 : 0, foot: row.length ? Math.round(box.bottom - row[0].getBoundingClientRect().bottom) : null, sign: !!sign && getComputedStyle(sign).visibility === 'visible', drawn: !!img && img.complete && img.naturalWidth > 0 });
    };
    const frame = () => { if (!window.__seen) return; ch.port2.postMessage(0); requestAnimationFrame(frame); };
  }, words);
  const seen = () => ev(() => { const s = window.__seen, said = window.__said; window.__seen = null; return { s, said }; });
  const enter = async (words) => { await ev(() => document.querySelector('.prompt').focus()); await page.send('Input.insertText', { text: words }); await wait(200); await watch(words); await key('Enter'); };
  const wrong = (s) => s.filter((f) => f.there + f.back !== 1).slice(0, 5);
  const letGo = (ok) => { stub.holdTake = stub.holdSend = false; stub.heldSends.splice(0).forEach((answer) => answer(ok)); };
  const motion = (value) => page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
  try {
    await motion('no-preference'); // a machine that asks for less motion must not decide this rule: the hosted macOS runner does (panel-curve.mjs)
    stub.holdTake = true;
    await enter('a slow one');
    await until(() => stub.heldSends.length > 0, 8000, 'the message on its way').catch(() => {});
    precondition('Barkpark has the message and has not answered', stub.heldSends.length === 1, { held: stub.heldSends.length });
    await wait(2700);
    const look = () => ev(() => { const s = document.querySelector('.on-its-way'); if (!s) return null; const r = s.getBoundingClientRect(), b = s.closest('.turn').querySelector('.bubble').getBoundingClientRect(); return { w: r.width, h: r.height, right: Math.round(b.right - r.right), under: Math.round((r.top - b.bottom) * 10) / 10, moves: getComputedStyle(s, '::before').animationName, buttons: s.closest('.turn').querySelectorAll('.msg-action').length }; });
    const sign = await look();
    await motion('reduce');
    const still = await look();
    await motion('no-preference');
    letGo(true);
    await until(async () => !(await look()), 5000, 'the sign to go').catch(() => {}); await wait(200);
    const { s: slow, said } = await seen(), lit = slow.filter((f) => f.sign), feet = slow.filter((f) => f.t <= lit.at(-1)?.t).map((f) => f.foot); // till the answer: a turn moves it
    // It was watched for as long as the answer was held. How many frames that is, is the machine's: a busy one drew 60 or fewer in the 3 s.
    const watched = slow.length > 20 && slow.at(-1).t > 2700;
    check('words: in the conversation in the first two frames after Enter, and there alone on every frame, while Barkpark does not answer', watched && slow[1]?.there === 1 && !wrong(slow).length, { frames: slow.length, to: slow.at(-1)?.t, first: slow.slice(0, 3), wrong: wrong(slow) });
    check('no sign for 2 s, then a bar of 20 by 4 just under the bubble, 8 from its right edge; the message does not move for it; gone with the answer', lit.length > 0 && lit[0].t >= 1950 && slow.every((f) => f.t < 2500 || f.t > 2700 || f.sign) && !slow.at(-1).sign && sign?.w === 20 && sign.h === 4 && sign.right === 8 && sign.under >= 0 && sign.under <= 2 && sign.buttons === 0 && Math.max(...feet) - Math.min(...feet) <= 1, { from: lit[0]?.t, sign, feet: [Math.min(...feet), Math.max(...feet)] });
    check('its piece crosses it, and stands still with reduced motion; "Sending…" is said once', sign?.moves === 'way-over' && still?.moves === 'none' && said === 1, { moves: sign?.moves, still: still?.moves, said });

    // The bot has just ended its turn, so this one rests first (chat/bot-busy.ts), in the same bubble.
    stub.holdSend = true;
    await enter('one that fails');
    await until(() => stub.heldSends.length > 0, 8000, 'the second on its way').catch(() => {}); await wait(400);
    letGo(false);
    await until(() => ev(() => !!document.querySelector('.composer-refused')), 8000, 'its line').catch(() => {}); await wait(300);
    const { s: failed } = await seen();
    check('a send that fails: on every frame the words are in the conversation or in the box, never in both, never in neither, and end in the box', failed.length > 20 && failed[1]?.there === 1 && failed.at(-1).back === 1 && !wrong(failed).length, { first: failed.slice(0, 2), wrong: wrong(failed), last: failed.at(-1) });
    await ev(() => { const p = document.querySelector('.prompt'); p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); });

    stub.holdUpload = true;
    await ev(async () => {
      const c = document.createElement('canvas'); c.width = c.height = 400; const x = c.getContext('2d'); x.fillStyle = 'teal'; x.fillRect(0, 0, 400, 400);
      const dt = new DataTransfer(); dt.items.add(new File([await new Promise((ok) => c.toBlob(ok, 'image/png'))], 'teal.png', { type: 'image/png' }));
      const input = document.querySelector('.composer-wrap input[type=file]'); input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await until(() => ev(() => document.querySelectorAll('.convo > .composer-wrap .attach-pic:not([data-read=reading])').length === 1), 5000, 'the picture in the box').catch(() => {});
    const s0 = stub.sent.length;
    await enter('with a picture');
    await until(() => stub.heldUploads.length > 0, 8000, 'the upload').catch(() => {});
    const tile = () => ev(() => { const t = [...document.querySelectorAll('.turn-user .tile-open')].at(-1), r = t?.getBoundingClientRect(); return r && { at: [r.x + r.width / 2, r.y + r.height / 2], buttons: t.closest('.turn').querySelectorAll('.msg-action').length, off: t.getAttribute('aria-disabled') }; });
    const opened = () => ev(() => !!document.querySelector('[role=dialog].viewer'));
    const early = await tile(); if (early) await click(...early.at); await wait(300);
    const shut = !(await opened());
    precondition('the picture is not stored yet', stub.heldUploads.length === 1 && stub.sent.length === s0, { uploads: stub.heldUploads.length });
    stub.holdUpload = false; stub.heldUploads.splice(0).forEach((take) => take());
    await until(async () => stub.sent.length > s0 && !(await tile()).off, 8000, 'the message taken').catch(() => {}); await wait(500);
    const { s: pic } = await seen(), from = pic.findIndex((f) => f.drawn);
    const after = await tile(); if (after) await click(...after.at);
    await until(opened, 3000, 'the viewer').catch(() => {});
    const opens = await opened(); if (opens) await key('Escape');
    check('a picture: drawn within three frames or 100 ms of Enter, before it is stored, and on every frame after; the words are once in one place', from >= 0 && (from <= 2 || pic[from].t <= 100) && pic.slice(from).every((f) => f.drawn) && !wrong(pic).length, { from, at: pic[from]?.t, gaps: pic.slice(Math.max(from, 0)).filter((f) => !f.drawn).length, wrong: wrong(pic) });
    check('on its way it has no buttons and opens nothing; then it has both, and Barkpark was given its own id for it', early?.buttons === 0 && early.off === 'true' && shut && after?.buttons > 0 && opens && /^[0-9a-f]{64}$/.test(stub.sent.at(-1)?.attachments?.[0] ?? ''), { early, shut, after, opens, named: stub.sent.at(-1)?.attachments });
  } finally {
    letGo(true); stub.holdUpload = false; stub.heldUploads.splice(0).forEach((take) => take()); stub.rows = [];
    await ev(() => { window.__seen = null; }).catch(() => {});
    await page.send('Emulation.setEmulatedMedia', { features: [] }).catch(() => {});
  }
}
