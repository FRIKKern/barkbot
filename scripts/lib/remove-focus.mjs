// A remove button on a waiting picture or file pressed from the keyboard (Attachments.tsx) takes the
// item out and leaves focus on the next Remove, the previous one if it was last, or Prompt if none
// remain, so a keyboard user can clear several in a row and type on. Before this the pressed button went
// with its item and the focus fell to the page body.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after the waiting viewer).
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

export async function removeFocus({ check, precondition, ev, open, base, until, stub, page }) {
  const rows = stub.rows, sent0 = stub.sent.length;
  const drop = (...names) => ev((b64, names) => {
    const dt = new DataTransfer();
    for (const n of names) dt.items.add(n.endsWith('.png')
      ? new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), n], n, { type: 'image/png' })
      : new File([n], n, { type: 'text/plain' }));
    document.querySelector('.convo > .composer-wrap .composer').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, PNG, names);
  const seen = () => ev(() => {
    const w = document.querySelector('.convo > .composer-wrap');
    const a = document.activeElement;
    return {
      line: w.querySelector('.composer-undo')?.textContent.trim() ?? null,
      reading: !!w.querySelector('.composer-attachments [data-read=reading]'),
      waiting: [...w.querySelectorAll('.attach-file:not([data-read=reading]), .attach-pic:not([data-read=reading])')].map((x) => x.getAttribute('aria-label')),
      focus: w.contains(a) && a?.matches('.attach-file-remove, .attach-pic-remove') ? a.getAttribute('aria-label') : a?.matches('.prompt') && w.contains(a) ? 'Prompt' : a?.tagName ?? null,
    };
  });
  const pictures = ['first.png', 'second.png'], all = [...pictures, 'note.txt'];
  const has = (s, names) => JSON.stringify(s.waiting) === JSON.stringify(names);
  const count = (n) => until(async () => {
    const s = await seen();
    return !s.reading && s.waiting.length === n;
  }, 10000, `${n} waiting`);
  const focusRemove = (name) => ev((n) => document.querySelector(`.convo > .composer-wrap button[aria-label="Remove ${n}"]`).focus(), name);
  const emptyBox = async () => {
    await open(`${base}/`);
    await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap .composer')), 15000, 'the composer');
    const empty = await seen();
    precondition('nothing waiting or removed before the drop', !empty.waiting.length && !empty.reading && !empty.line, { empty });
  };
  const start = async (name) => {
    await emptyBox();
    await drop('note.txt', ...pictures);
    await count(3);
    await focusRemove(name);
    const s0 = await seen();
    precondition('first.png, second.png and note.txt wait in the composer', has(s0, all) && !s0.line && s0.focus === 'Remove ' + name, { s0 });
  };
  const before = async (names, name) => {
    const s = await seen();
    precondition(`before removing ${name}`, has(s, names) && !s.reading && s.focus === 'Remove ' + name && stub.sent.length === sent0, { s });
  };
  const enter = async (names, name = names[0]) => {
    await before(names, name);
    try {
      await send('keyDown');
    } finally {
      await send('keyUp');
    }
    await count(names.length - 1);
    return seen();
  };
  const send = (type, autoRepeat = false) => page.send('Input.dispatchKeyEvent', {
    type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, ...(type === 'keyDown' && { text: '\r', autoRepeat }),
  });
  // Start just before the buttons. Even the first Open must be reached by a real Tab.
  const tabs = async () => {
    const row = '.convo > .composer-wrap .composer-attachments';
    const tab = (type) => page.send('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    const stops = [];
    const previous = await ev((s) => document.querySelector(s).getAttribute('tabindex'), row);
    try {
      const ready = await ev((s) => {
        const list = document.querySelector(s);
        list.tabIndex = -1;
        list.focus();
        return document.activeElement === list;
      }, row);
      precondition('focus starts on the attachment list itself', ready, { row });
      for (let i = 0; i < 4; i++) {
        try {
          await tab('keyDown');
        } finally {
          await tab('keyUp');
        }
        stops.push(await ev((s) => {
          const a = document.activeElement;
          return a.matches(`${s} [role=listitem] button`) ? a.getAttribute('aria-label') : null;
        }, row));
      }
    } finally {
      await ev((s, old) => {
        const list = document.querySelector(s);
        if (old === null) list.removeAttribute('tabindex');
        else list.setAttribute('tabindex', old);
      }, row, previous);
    }
    return stops;
  };
  const pair = async (first, second, expected) => {
    await emptyBox();
    await drop(first);
    await count(1);
    const one = await seen();
    precondition(`only ${first} waits before adding ${second}`, has(one, [first]) && !one.reading && !one.line, one);
    await drop(second);
    await count(2);
    const both = await seen(), picked = `${first} then ${second}`;
    precondition(picked + ' are both ready', !both.reading && !both.line && both.waiting.includes(first) && both.waiting.includes(second), both);
    const items = await ev(() => [...document.querySelectorAll('.convo > .composer-wrap .composer-attachments[role=list] > [role=listitem]')].map(x => x.getAttribute('aria-label')));
    check(picked + ': document order is ' + expected.join(', '), has(both, expected) && JSON.stringify(items) === JSON.stringify(expected), { items, both });
    const stops = await tabs();
    const buttons = expected.flatMap(n => [n.endsWith('.png') ? 'Open image full screen' : 'Open ' + n, 'Remove ' + n]);
    check(picked + ': Tab reaches Open and Remove in that order for each item', JSON.stringify(stops) === JSON.stringify(buttons), { stops, buttons });

    // Remove the first pick, once from each end of the mixed row.
    await focusRemove(first);
    const left = await enter(both.waiting, first);
    check(picked + ': removing the first pick focuses the other Remove', has(left, [second]) && left.focus === 'Remove ' + second && stub.sent.length === sent0, left);
    const last = await enter([second]);
    check(picked + ': removing the last item returns to Prompt without sending', !last.waiting.length && !last.reading && last.focus === 'Prompt' && stub.sent.length === sent0, last);
  };
  // The first down moves focus. Observe the real repeat there, then release before reading the result.
  const held = async (names, name, left, next) => {
    await before(names, name);
    let repeat;
    try {
      await send('keyDown');
      await count(left.length);
      const first = await seen();
      precondition('one removal and focus on the neighbouring button before repeat',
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
    await pair('note.txt', 'ahead.txt', ['note.txt', 'ahead.txt']);
    await pair('first.png', 'note.txt', ['first.png', 'note.txt']);
    await pair('note.txt', 'first.png', ['first.png', 'note.txt']);

    await start('first.png');
    const s1 = await enter(all);
    check('with two pictures and a file waiting, Enter on the first remove button leaves two items and focus on the next remove button (the focus fell to the page body before)',
      has(s1, ['second.png', 'note.txt']) && s1.focus === 'Remove second.png', { s1 });
    const s2 = await enter(['second.png', 'note.txt']);
    const s3 = await enter(['note.txt']);
    check('removing the rest by Enter moves the focus to the next remove button, then into Prompt when nothing is left; nothing is sent',
      has(s2, ['note.txt']) && s2.focus === 'Remove note.txt' && s3.waiting.length === 0 && s3.focus === 'Prompt' && stub.sent.length === sent0, { s2, s3 });

    await start('note.txt');
    const removed = await held(all, 'note.txt', pictures, 'second.png');
    precondition('note.txt is absent and Undo is available', !removed.waiting.includes('note.txt') && !!removed.line, { removed });
    await ev(() => document.querySelector('.convo > .composer-wrap .composer-undo button').click());
    await count(removed.waiting.length + 1);
    const back = await seen();
    check('Undo after holding Enter restores note.txt after both pictures', has(back, all) && !back.line && stub.sent.length === sent0, { back });

    // The file is now last. Take it out again, then clear the two pictures from the first one.
    await focusRemove('note.txt');
    const pairLeft = await enter(all, 'note.txt');
    check('removing the last file leaves both pictures and focuses the preceding Remove',
      has(pairLeft, pictures) && pairLeft.focus === 'Remove second.png', pairLeft);
    await focusRemove('first.png');
    const single = await enter(pictures);
    const none = await enter(['second.png']);
    check('Enter on the two pictures alone moves to the second Remove and then Prompt without sending',
      has(single, ['second.png']) && single.focus === 'Remove second.png' && none.waiting.length === 0 && none.focus === 'Prompt' && stub.sent.length === sent0, { single, none });

    await start('first.png');
    const space = { key: ' ', code: 'Space', windowsVirtualKeyCode: 32 };
    try {
      await page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...space, text: ' ' });
    } finally {
      await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...space });
    }
    await count(2);
    const spaced = await seen();
    check('Space removes first.png and focuses Remove second.png', has(spaced, ['second.png', 'note.txt']) && spaced.focus === 'Remove second.png', { spaced });
    await held(['second.png', 'note.txt'], 'second.png', ['note.txt'], 'note.txt');

    // Three identical Remove labels. Read the blob each Open button offers, without moving focus or opening a tab.
    const bytes = () => ev(() => Promise.all([...document.querySelectorAll('.convo > .composer-wrap .attach-file-open')].map(async (button) => {
      const open = window.open, urls = [];
      try {
        window.open = (url) => { urls.push(String(url)); return null; };
        button.click();
      } finally {
        window.open = open;
      }
      if (urls.length !== 1 || !urls[0].startsWith('blob:')) return null;
      const data = new Uint8Array(await (await fetch(urls[0])).arrayBuffer());
      return data.length === 1 ? data[0] : null;
    })));
    await emptyBox();
    await ev(() => {
      const dt = new DataTransfer();
      for (const byte of ['A', 'B', 'C']) dt.items.add(new File([byte], 'note.txt', { type: 'text/plain' }));
      document.querySelector('.convo > .composer-wrap .composer').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    });
    await count(3);
    const three = await seen(), abc = await bytes();
    precondition('three one-byte notes wait in order A, B, C', has(three, ['note.txt (1)', 'note.txt (2)', 'note.txt (3)']) && JSON.stringify(abc) === '[65,66,67]', { three, abc });
    const point = await ev(() => {
      const [first, second] = document.querySelectorAll('.convo > .composer-wrap .attach-file-remove');
      second.focus();
      const r = first.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      return document.activeElement === second && first.contains(document.elementFromPoint(x, y)) ? { x, y } : null;
    });
    precondition('Remove B has focus and the mouse can reach Remove A', !!point, { point });
    const mouse = (type) => page.send('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 });
    await mouse('mouseMoved');
    try {
      await mouse('mousePressed');
    } finally {
      await mouse('mouseReleased');
    }
    await count(2);
    const bc = await bytes(), two = await seen();
    precondition('the mouse removed A, leaving B and C with a Remove button focused',
      has(two, ['note.txt (1)', 'note.txt (2)']) && JSON.stringify(bc) === '[66,67]' && two.focus === 'Remove note.txt', { two, bc });
    try {
      await send('keyDown');
    } finally {
      await send('keyUp');
    }
    await count(1);
    const one = await seen(), last = await bytes();
    check('after a mouse click removes A, Enter still removes B and leaves only C',
      has(one, ['note.txt']) && last.length === 1 && last[0] === 67 && one.focus === 'Remove note.txt' && stub.sent.length === sent0, { one, last });
  } finally {
    stub.rows = rows;
    await open(`${base}/`);
  }
}
