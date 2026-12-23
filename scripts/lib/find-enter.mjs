// Enter while Find is open (app/src/components/FindBar.tsx, toFind.ts) finds, or does nothing: it never sends what stands in the
// message box. With half a message there and Find open on oak, each way out of Find that leaves it open, and Enter and
// Shift+Enter after it: from the field itself, a press on a match, a press on another message, Jump to latest by mouse and by
// keyboard, and a word typed right after a press on a message, which goes to Find's field. After Jump the focus is in the field,
// and Enter goes to the next match, or back to the only one. Before, Jump and the typed word went to the message box, and Enter
// sent it. Controls: somebody who goes from the message box to Jump comes back to the box; and Enter there sends the words,
// once. The other ways the page moves the focus (Dismiss, Send again, another bot) are in scripts/find-open.test.mjs only.
// Run on the live page against the stand-in.
export async function findEnter({ check, precondition, ev, open, base, until, wait, stub, page, key, click }) {
  const DRAFT = 'half a thought', TREES = { 2: ' An oak.', 4: ' Another oak.', 6: ' An elm.' };
  stub.fleet = null;
  stub.rows = Array.from({ length: 30 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Message ${i + 1}, words enough to wrap the column at least once, so thirty of them overflow it by far.${TREES[i] ?? ''}` }));
  await open(`${base}/`);
  await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) >= 30, 30000, 'the stored rows').catch(() => {});
  await wait(300);
  const read = async () => ({ sent: stub.sent.length, ...(await ev(() => {
    const a = document.activeElement, log = document.querySelector('.transcript'), v = log.getBoundingClientRect(), r = [...(globalThis.CSS?.highlights?.get('find-current') ?? [])][0]?.getBoundingClientRect();
    return {
      on: a?.matches('.prompt') ? 'Prompt' : a?.matches('.find-field') ? 'Find' : a?.matches('.jump-latest') ? 'Jump' : a?.closest('.transcript') ? 'message' : a?.tagName ?? null,
      box: document.querySelector('.prompt')?.innerText.trim() ?? null, word: document.querySelector('.find-field')?.value ?? null, count: document.querySelector('.find-count')?.textContent ?? null,
      inSight: !!r && r.height > 0 && r.top >= v.top && r.bottom <= v.bottom, jump: !!document.querySelector('.jump-latest'), gap: Math.round(log.scrollHeight - log.scrollTop - log.clientHeight),
    };
  })) });
  const is = async (want, what) => { await until(async () => want(await read()), 4000, what).catch(() => {}); await wait(250); return read(); };
  const chord = async (k, code, vk, modifiers, text) => { await page.send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key: k, code, windowsVirtualKeyCode: vk, modifiers, ...(text && { text }) }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk, modifiers }); await wait(60); };
  const shiftEnter = () => chord('Enter', 'Enter', 13, 8, '\r');
  const letters = async (word) => { for (const c of word) await chord(c, `Key${c.toUpperCase()}`, c.toUpperCase().charCodeAt(0), 0, c); };
  // The middle of the match, or of the words of a message in sight that holds none; of the button.
  const at = (what) => ev((what) => {
    const v = document.querySelector('.transcript').getBoundingClientRect();
    const box = what === 'match' ? [...(globalThis.CSS?.highlights?.get('find-current') ?? [])][0]?.getBoundingClientRect()
      : what === 'jump' ? document.querySelector('.jump-latest')?.getBoundingClientRect()
      : [...document.querySelectorAll('.transcript .bubble-text')].filter((b) => !/oak|elm/.test(b.textContent)).map((b) => b.getBoundingClientRect()).find((r) => r.top > v.top + 110 && r.bottom < v.bottom - 80);
    return box ? [box.x + box.width / 2, box.y + box.height / 2] : null;
  }, what);
  const press = async (what) => { const p = await at(what); if (p) await click(...p); return !!p; };
  const keyed = async () => { await ev(() => document.querySelector('.jump-latest')?.focus()); const was = (await read()).on; await key('Enter'); return was === 'Jump'; };
  const both = async () => { await key('Enter'); await wait(300); const enter = await read(); await shiftEnter(); await wait(300); return [enter, await read()]; };
  const s0 = stub.sent.length, held = (s) => s.sent === s0 && s.box === DRAFT && s.word !== null;
  try {
    await ev(() => document.querySelector('.prompt')?.focus());
    await page.send('Input.insertText', { text: DRAFT });
    await chord('f', 'KeyF', 70, (await ev(() => /Mac|iPhone|iPad/.test(navigator.platform))) ? 4 : 2);
    await is((s) => s.on === 'Find', 'the find field');
    await page.send('Input.insertText', { text: 'oak' });
    const start = await is((s) => s.count === '1 of 2' && s.inSight && s.jump, '1 of 2');
    precondition('half a message in the box, and Find open on the first of two matches, far up', held(start) && start.on === 'Find' && start.count === '1 of 2' && start.inSight && start.jump, start);

    const field = await both();
    check('Enter and Shift+Enter in Find step to the next match and back, the focus stays there, and nothing is sent', field.every((s) => held(s) && s.on === 'Find') && field.map((s) => s.count).join() === '2 of 2,1 of 2', field);

    const pressed = {};
    for (const what of ['match', 'message']) pressed[what] = { did: await press(what), on: (await read()).on, after: await both() };
    check('a press on the match, and one on another message: Enter and Shift+Enter after it send nothing', Object.values(pressed).every((x) => x.did && x.on === 'message' && x.after.every(held)), pressed);

    const jumps = {};
    for (const [what, go] of [['by mouse', () => press('jump')], ['by keyboard', keyed]]) {
      const from = await is((s) => s.jump, 'Jump to latest'), did = await go();
      const landed = await is((s) => !s.jump && s.gap < 2, 'the end');
      await key('Enter'); const enter = await is((s) => s.count !== from.count && s.inSight, 'the next match');
      jumps[what] = { from, did, landed, enter };
    }
    check('Jump to latest with Find open, by mouse and by keyboard: the end is there, the focus is in Find, and Enter sends nothing and goes to the next match', Object.values(jumps).every(({ from, did, landed, enter }) => did && !landed.jump && landed.gap < 2 && held(landed) && landed.on === 'Find' && held(enter) && enter.on === 'Find' && enter.count !== from.count && enter.inSight), jumps);

    const did = await press('message'), on = (await read()).on;
    await letters('elm');
    const typed = await is((s) => s.count === '1 of 1' && s.inSight, '1 of 1'), after = await both();
    check('a word typed right after a press on a message goes to Find, in place of the one before, and Enter sends nothing', did && on === 'message' && held(typed) && typed.on === 'Find' && typed.word === 'elm' && typed.count === '1 of 1' && after.every((s) => held(s) && s.on === 'Find'), { did, on, typed, after });
    const gone = await press('jump'), end = await is((s) => !s.jump && s.gap < 2, 'the end');
    await key('Enter'); const back = await is((s) => s.inSight, 'the only match');
    check('with one match, Enter after Jump to latest goes back to it', gone && !end.jump && end.gap < 2 && !end.inSight && end.on === 'Find' && held(back) && back.inSight && back.count === '1 of 1', { gone, end, back });

    await ev(() => document.querySelector('.prompt')?.focus());
    const own = await press('jump'), box = await is((s) => !s.jump, 'the end');
    check('control: somebody who presses Jump to latest from the message box is in the box again', own && held(box) && box.on === 'Prompt', { own, box });
    await key('Enter'); await until(() => stub.sent.length > s0, 5000, 'the message').catch(() => {}); await wait(500);
    const went = stub.sent.slice(s0).map((m) => m.content);
    check('control: and there Enter sends the words, once', JSON.stringify(went) === JSON.stringify([DRAFT]), { went, now: await read() });
  } finally {
    await ev(() => { document.querySelector('.find-close')?.click(); const p = document.querySelector('.prompt'); p?.replaceChildren(); p?.dispatchEvent(new InputEvent('input', { bubbles: true })); }).catch(() => {});
    stub.rows = [];
  }
}
