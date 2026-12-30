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
export async function shownAtOnce({ check, precondition, ev, open, base, page, key, click, until, stub }) {
  const rows = stub.rows;
  // Every frame from Enter, as drawn: read in a task of its own right after it.
  const watch = (words) => ev((words) => {
    const frames = window.__seen = []; window.__said = 0;
    const ch = new MessageChannel(); let t0 = null;
    const start = (e) => { if (e.key === 'Enter' && t0 === null) { t0 = performance.now(); requestAnimationFrame(frame); } };
    const observer = new MutationObserver(() => { if (document.querySelector('.slow-said')?.textContent === 'Sending…') window.__said++; });
    window.__stopFrames = () => {
      removeEventListener('keydown', start, true);
      observer.disconnect(); ch.port1.close(); ch.port2.close();
      delete window.__seen; delete window.__said; delete window.__stopFrames;
    };
    addEventListener('keydown', start, { capture: true, once: true });
    observer.observe(document.querySelector('.slow-said'), { childList: true, characterData: true, subtree: true });
    ch.port1.onmessage = () => {
      const row = [...document.querySelectorAll('.turn-user')].filter((r) => r.querySelector('.bubble-text')?.textContent.includes(words)), box = document.querySelector('.transcript').getBoundingClientRect();
      const sign = document.querySelector('.on-its-way'), img = [...document.querySelectorAll('.turn-user .tile img')].at(-1);
      frames.push({ t: Math.round(performance.now() - t0), there: row.length, back: document.querySelector('.convo > .composer-wrap .prompt').innerText.includes(words) ? 1 : 0, foot: row.length ? Math.round(box.bottom - row[0].getBoundingClientRect().bottom) : null, sign: !!sign && getComputedStyle(sign).visibility === 'visible', drawn: !!img && img.complete && img.naturalWidth > 0 });
    };
    const frame = () => { if (window.__seen !== frames) return; ch.port2.postMessage(0); requestAnimationFrame(frame); };
  }, words);
  const seen = () => ev(() => { const s = window.__seen, said = window.__said; window.__stopFrames(); return { s, said }; });
  const enter = async (words) => {
    await ev(() => document.querySelector('.prompt').focus());
    await page.send('Input.insertText', { text: words });
    precondition('only the box holds the new words before Enter', !stub.heldSends.length && !stub.heldUploads.length &&
      await ev((w) => !window.__seen && document.activeElement.matches('.prompt') && document.activeElement.innerText.trim() === w &&
        !document.querySelector('.composer-refused, .on-its-way') && !document.querySelector('.transcript').textContent.includes(w), words), { words });
    await watch(words); await key('Enter');
  };
  const wrong = (s) => s.filter((f) => f.there + f.back !== 1).slice(0, 5);
  const letGo = (ok) => { stub.holdTake = stub.holdSend = false; stub.heldSends.splice(0).forEach((answer) => answer(ok)); };
  const motion = (value) => page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
  try {
    stub.rows = [{ seq: 1, role: 'user', source_markdown: 'an older question' }, { seq: 2, role: 'assistant', source_markdown: 'an older answer' }];
    await open(`${base}/`);
    await until(() => ev(() => document.querySelectorAll('.bubble').length === 2), 15000, 'the stored messages');
    await motion('no-preference'); // a machine that asks for less motion must not decide this rule: the hosted macOS runner does (panel-curve.mjs)
    stub.holdTake = true;
    await enter('a slow one');
    await until(() => stub.heldSends.length > 0, 15000, 'the message on its way');
    precondition('Barkpark has the message and has not answered', stub.heldSends.length === 1, { held: stub.heldSends.length });
    await until(() => ev(() => window.__seen.length > 20 && window.__seen.at(-1).t > 2700), 10000, 'the observed slow send');
    const look = () => ev(() => { const s = document.querySelector('.on-its-way'); if (!s) return null; const r = s.getBoundingClientRect(), b = s.closest('.turn').querySelector('.bubble').getBoundingClientRect(); return { w: r.width, h: r.height, right: Math.round(b.right - r.right), under: Math.round((r.top - b.bottom) * 10) / 10, moves: getComputedStyle(s, '::before').animationName, buttons: s.closest('.turn').querySelectorAll('.msg-action').length }; });
    const sign = await look();
    await motion('reduce');
    const still = await look();
    await motion('no-preference');
    letGo(true);
    await until(async () => !(await look()) && await ev(() => !window.__seen.at(-1).sign && !document.querySelector('.bubble[data-sending]')), 10000, 'the sign to go');
    const { s: slow, said } = await seen(), lit = slow.filter((f) => f.sign), feet = slow.filter((f) => f.t <= lit.at(-1)?.t).map((f) => f.foot); // till the answer: a turn moves it
    // It was watched for as long as the answer was held. How many frames that is, is the machine's: a busy one drew 60 or fewer in the 3 s.
    const watched = slow.length > 20 && slow.at(-1).t > 2700;
    check('words: in the conversation in the first two frames after Enter, and there alone on every frame, while Barkpark does not answer', watched && slow[1]?.there === 1 && !wrong(slow).length, { frames: slow.length, to: slow.at(-1)?.t, first: slow.slice(0, 3), wrong: wrong(slow) });
    check('no sign for 2 s, then a bar of 20 by 4 just under the bubble, 8 from its right edge; the message does not move for it; gone with the answer', lit.length > 0 && lit[0].t >= 1950 && slow.every((f) => f.t < 2500 || f.t > 2700 || f.sign) && !slow.at(-1).sign && sign?.w === 20 && sign.h === 4 && sign.right === 8 && sign.under >= 0 && sign.under <= 2 && sign.buttons === 0 && Math.max(...feet) - Math.min(...feet) <= 1, { from: lit[0]?.t, sign, feet: [Math.min(...feet), Math.max(...feet)] });
    check('its piece crosses it, and stands still with reduced motion; "Sending…" is said once', sign?.moves === 'way-over' && still?.moves === 'none' && said === 1, { moves: sign?.moves, still: still?.moves, said });

    // The bot has just ended its turn, so this one rests first (chat/bot-busy.ts), in the same bubble.
    stub.holdSend = true;
    await enter('one that fails');
    await until(() => stub.heldSends.length === 1 && ev(() => window.__seen.length > 20 && window.__seen.at(-1).there === 1), 15000, 'the second on its way');
    letGo(false);
    await until(() => ev(() => !!document.querySelector('.composer-refused') && window.__seen.at(-1).back === 1), 10000, 'its line and the returned words');
    const { s: failed } = await seen();
    check('a send that fails: on every frame the words are in the conversation or in the box, never in both, never in neither, and end in the box', failed.length > 20 && failed[1]?.there === 1 && failed.at(-1).back === 1 && !wrong(failed).length, { first: failed.slice(0, 2), wrong: wrong(failed), last: failed.at(-1) });
    await ev(() => { const p = document.querySelector('.prompt'); p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); });

    stub.holdUpload = true;
    const up = stub.uploads.length;
    await until(() => ev(() => !document.querySelector('.composer-attachments, .composer-refused') && !document.querySelector('.prompt').innerText.trim()), 10000, 'the failed words and alert to clear before picking');
    await ev(async () => {
      const c = document.createElement('canvas'); c.width = c.height = 400; const x = c.getContext('2d'); x.fillStyle = 'teal'; x.fillRect(0, 0, 400, 400);
      const dt = new DataTransfer(); dt.items.add(new File([await new Promise((ok) => c.toBlob(ok, 'image/png'))], 'teal.png', { type: 'image/png' }));
      const input = document.querySelector('.composer-wrap input[type=file]'); input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await until(() => ev(() => document.querySelectorAll('.convo > .composer-wrap .attach-pic:not([data-read=reading])').length === 1), 10000, 'the picture in the box');
    const s0 = stub.sent.length;
    precondition('teal.png waits alone before Enter with no earlier upload or tile', !stub.heldUploads.length && await ev(() => !document.querySelector('.turn-user .tile-open, .viewer') && document.querySelector('.attach-pic')?.getAttribute('aria-label') === 'teal.png'), { s0 });
    await enter('with a picture');
    await until(() => stub.heldUploads.length > 0, 15000, 'the upload');
    const tile = () => ev(() => { const t = [...document.querySelectorAll('.turn-user .tile-open')].at(-1), r = t?.getBoundingClientRect(); return r && { at: [r.x + r.width / 2, r.y + r.height / 2], buttons: t.closest('.turn').querySelectorAll('.msg-action').length, off: t.getAttribute('aria-disabled') }; });
    const opened = () => ev(() => !!document.querySelector('[role=dialog].viewer'));
    await until(tile, 10000, 'the local tile');
    const early = await tile();
    precondition('the local picture is still disabled with no viewer', early.off === 'true' && !(await opened()), early);
    await click(...early.at);
    const frame = await ev(() => window.__seen.length);
    await until(() => ev((n) => window.__seen.length > n && window.__seen.at(-1).drawn, frame), 10000, 'the picture drawn after the early press');
    const shut = !(await opened());
    precondition('the picture is not stored yet', stub.heldUploads.length === 1 && stub.sent.length === s0, { uploads: stub.heldUploads.length });
    stub.holdUpload = false; stub.heldUploads.splice(0).forEach((take) => take());
    await until(async () => stub.sent.length > s0 && !(await tile()).off && await ev(() => !document.querySelector('.bubble[data-sending]')), 15000, 'the message taken');
    const takenAt = await ev(() => window.__seen.at(-1).t);
    await until(() => ev((t) => window.__seen.at(-1).t >= t + 500, takenAt), 10000, 'frames through half a second after acceptance');
    const { s: pic } = await seen(), from = pic.findIndex((f) => f.drawn);
    const after = await tile();
    precondition('the accepted picture can open and is still closed', !!after && !after.off && !(await opened()), after);
    await click(...after.at);
    await until(opened, 10000, 'the viewer');
    const opens = await opened(); if (opens) await key('Escape');
    check('a picture: drawn within three frames or 100 ms of Enter, before it is stored, and on every frame after; the words are once in one place', from >= 0 && (from <= 2 || pic[from].t <= 100) && pic.slice(from).every((f) => f.drawn) && !wrong(pic).length, { from, at: pic[from]?.t, gaps: pic.slice(Math.max(from, 0)).filter((f) => !f.drawn).length, wrong: wrong(pic) });
    const refs = stub.sent[s0]?.attachments;
    check('on its way it has no buttons and opens nothing; then it has both, and Barkpark was given its id and name', early?.buttons === 0 && early.off === 'true' && shut && after?.buttons > 0 && opens && stub.sent.length === s0 + 1 && stub.sent[s0].content === 'with a picture' && stub.uploads.length === up + 1 && refs?.length === 1 && /^[0-9a-f]{64}$/.test(refs[0]?.id ?? '') && refs[0].id === stub.uploads[up] && refs[0].name === 'teal.png', { early, shut, after, opens, named: stub.sent.at(-1)?.attachments });
  } finally {
    letGo(true); stub.holdUpload = false; stub.heldUploads.splice(0).forEach((take) => take()); stub.rows = rows;
    try { await ev(() => window.__stopFrames?.()); }
    finally { await page.send('Emulation.setEmulatedMedia', { features: [] }); }
  }
}
