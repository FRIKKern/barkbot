// A remove button on a waiting picture or file pressed from the keyboard (Attachments.tsx) takes the
// item out and leaves the focus on the next waiting item's remove button, or in Prompt when nothing is
// left, so a keyboard user can clear several in a row and type on. Before this the pressed button went
// with its item and the focus fell to the page body.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after the waiting viewer).
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

export async function removeFocus({ check, precondition, ev, open, base, until, key, stub, page }) {
  const rows = stub.rows, sent0 = stub.sent.length;
  // Two pictures and a file dropped on the main composer's box wait there.
  const drop = () => ev((b64) => {
    const dt = new DataTransfer();
    dt.items.add(new File(['a note\n'], 'note.txt', { type: 'text/plain' }));
    for (const n of ['first.png', 'second.png']) dt.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), n], n, { type: 'image/png' }));
    document.querySelector('.convo > .composer-wrap .composer').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, PNG);
  const seen = () => ev(() => {
    const w = document.querySelector('.convo > .composer-wrap');
    const a = document.activeElement;
    return {
      line: w.querySelector('.composer-undo')?.textContent.trim() ?? null,
      waiting: [...w.querySelectorAll('.attach-file:not([data-read=reading]), .attach-pic:not([data-read=reading])')].map((x) => x.getAttribute('aria-label')),
      focus: w.contains(a) && a?.matches('.attach-file-remove, .attach-pic-remove') ? a.getAttribute('aria-label') : a?.matches('.prompt') && w.contains(a) ? 'Prompt' : a?.tagName ?? null,
    };
  });
  const all = ['note.txt', 'first.png', 'second.png'], pictures = all.slice(1);
  const has = (s, names) => JSON.stringify(s.waiting) === JSON.stringify(names);
  const count = (n) => until(async () => (await seen()).waiting.length === n, 10000, `${n} waiting`);
  const start = async (name) => {
    await open(`${base}/`);
    await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap .composer')), 15000, 'the composer');
    const empty = await seen();
    precondition('nothing waiting or removed before the drop', !empty.waiting.length && !empty.line, { empty });
    await drop();
    await count(3);
    await ev((name) => document.querySelector(`.convo > .composer-wrap button[aria-label="Remove ${name}"]`).focus(), name);
    const s0 = await seen();
    precondition('note.txt, first.png and second.png wait in the composer', has(s0, all) && !s0.line && s0.focus === 'Remove ' + name, { s0 });
  };
  const before = async (names, name) => {
    const s = await seen();
    precondition(`before removing ${name}`, has(s, names) && s.focus === 'Remove ' + name && stub.sent.length === sent0, { s });
  };
  const enter = async (names) => {
    await before(names, names[0]);
    await key('Enter');
    await count(names.length - 1);
    return seen();
  };
  // The first down moves focus. Observe the real repeat there, then release before reading the result.
  const held = async (names, name, left, next) => {
    const send = (type, autoRepeat = false) => page.send('Input.dispatchKeyEvent', {
      type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, ...(type === 'keyDown' && { text: '\r', autoRepeat }),
    });
    await before(names, name);
    let repeat;
    try {
      await send('keyDown');
      await count(left.length);
      const first = await seen();
      precondition('one removal and focus on the next button before repeat',
        has(first, left) && first.focus === 'Remove ' + next && first.line === `Removed ${name} Undo`, { first });
      try {
        await ev(() => {
          const target = document.activeElement;
          window.__removeDown = (e) => {
            if (e.isTrusted && e.key === 'Enter' && e.repeat && e.target === target) window.__removeDown.seen = { prevented: e.defaultPrevented };
          };
          window.addEventListener('keydown', window.__removeDown, { once: true });
        });
        await send('keyDown', true);
      } finally {
        repeat = await ev(() => {
          window.removeEventListener('keydown', window.__removeDown);
          const seen = window.__removeDown?.seen;
          delete window.__removeDown;
          return seen ?? null;
        });
      }
    } finally {
      await send('keyUp');
    }
    const after = await seen();
    precondition(`a real Enter repeat reached Remove ${next}`, !!repeat, { after });
    check(`holding Enter removes only ${name} and leaves Remove ${next} focused`,
      repeat.prevented && has(after, left) && after.focus === 'Remove ' + next && after.line === `Removed ${name} Undo` && stub.sent.length === sent0, { repeat, after });
    return after;
  };
  try {
    stub.rows = [];
    await start('note.txt');
    const s1 = await enter(all);
    check('with two pictures and a file waiting, Enter on the first remove button leaves two items and focus on the next remove button (the focus fell to the page body before)',
      JSON.stringify(s1.waiting) === '["first.png","second.png"]' && s1.focus === 'Remove first.png', { s1 });
    const s2 = await enter(pictures);
    const s3 = await enter(['second.png']);
    check('removing the rest by Enter moves the focus to the next remove button, then into Prompt when nothing is left; nothing is sent',
      JSON.stringify(s2.waiting) === '["second.png"]' && s2.focus === 'Remove second.png' && s3.waiting.length === 0 && s3.focus === 'Prompt' && stub.sent.length === sent0, { s2, s3 });

    await start('note.txt');
    const removed = await held(all, 'note.txt', pictures, 'first.png');
    precondition('note.txt is absent and Undo is available', !removed.waiting.includes('note.txt') && !!removed.line, { removed });
    await ev(() => document.querySelector('.convo > .composer-wrap .composer-undo button').click());
    await count(removed.waiting.length + 1);
    const back = await seen();
    check('Undo after holding Enter restores note.txt before both pictures', has(back, all) && !back.line && stub.sent.length === sent0, { back });

    await start('first.png');
    const space = { key: ' ', code: 'Space', windowsVirtualKeyCode: 32 };
    try {
      await page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...space, text: ' ' });
    } finally {
      await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...space });
    }
    await count(2);
    const spaced = await seen();
    check('Space removes first.png and focuses Remove second.png', has(spaced, ['note.txt', 'second.png']) && spaced.focus === 'Remove second.png', { spaced });
    await held(['note.txt', 'second.png'], 'second.png', ['note.txt'], 'note.txt');
  } finally {
    stub.rows = rows;
    await open(`${base}/`);
  }
}
