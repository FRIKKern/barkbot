// Command+F (Ctrl+F off a Mac) opens the find bar over the conversation (app/src/components/FindBar.tsx):
// typing marks every match in the bubbles, case-insensitive (CSS highlight find-match; the current one
// find-current), with 'n of m' beside the field; Enter steps to the next, its bubble scrolled into view;
// Escape closes the bar, clears the marks and is taken, so the details panel stays open.
// Control: no bar is drawn before Command+F. Run inside the stand-in's open conversation (behaviour.mjs).
export async function findBar({ check, precondition, ev, open, base, until, stub, key, type, page, wait }) {
  const filler = Array.from({ length: 14 }, (_, i) => `Line ${i + 1} of the long middle part, about nothing much.`).join('\n\n');
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'tell me about the oak' },
    { seq: 2, role: 'assistant', source_markdown: filler },
    { seq: 3, role: 'user', source_markdown: 'and the OAK leaves?' },
    { seq: 4, role: 'assistant', source_markdown: filler },
    { seq: 5, role: 'user', source_markdown: 'one more' },
    { seq: 6, role: 'assistant', source_markdown: 'An oak lives long.' },
  ];
  await open(`${base}/`);
  const read = () => ev(() => {
    const bar = document.querySelector('.find-bar');
    const log = document.querySelector('main.convo [role=log]');
    const hl = (n) => (globalThis.CSS?.highlights?.get(n) ? [...CSS.highlights.get(n)] : []);
    const cur = hl('find-current')[0];
    const inView = (() => {
      if (!cur || !log) return false;
      const a = cur.getBoundingClientRect(), b = log.getBoundingClientRect();
      return a.height > 0 && a.top >= b.top && a.bottom <= b.bottom;
    })();
    const texts = log ? [...log.querySelectorAll('.bubble-text')] : [];
    return {
      bubbles: texts.length,
      bar: !!bar,
      focused: !!bar && bar.contains(document.activeElement),
      count: bar?.querySelector('.find-count')?.textContent ?? null,
      marks: hl('find-match').map((r) => r.toString()),
      current: cur ? cur.toString() : null,
      which: cur ? texts.indexOf(cur.startContainer.parentElement?.closest('.bubble-text')) : -1,
      inView,
      panel: document.querySelector('.app')?.getAttribute('data-panel') ?? null,
    };
  });
  await until(async () => (await read()).bubbles === 6, 30000, 'the stored conversation').catch(() => {});
  const before = await read();
  precondition('the live page shows the stored conversation of 6 bubbles with the details panel open', before.bubbles === 6 && before.panel === 'open', { before });
  check('control: before Command+F no find bar is drawn and nothing is marked', !before.bar && before.marks.length === 0, { before });

  const mac = await ev(() => /Mac|iPhone|iPad/.test(navigator.platform));
  const f = { key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, modifiers: mac ? 4 : 2 };
  await ev(() => document.querySelector('main.convo [role=log]')?.focus());
  await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...f });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...f });
  await until(async () => (await read()).focused, 3000, 'the find bar').catch(() => {});
  const opened = await read();
  check('Command+F opens the find bar with its field focused', opened.bar && opened.focused, { opened });

  await type('oak');
  await until(async () => (await read()).count === '1 of 3', 3000, '1 of 3').catch(() => {});
  const typed = await read();
  check("typing oak marks all three (OAK too, case-insensitive) and reads '1 of 3', the first match current and in view",
    typed.count === '1 of 3' && JSON.stringify(typed.marks) === '["oak","OAK","oak"]' && typed.current === 'oak' && typed.which === 0 && typed.inView, { typed });

  await key('Enter');
  await until(async () => (await read()).count === '2 of 3', 3000, '2 of 3').catch(() => {});
  await wait(100);
  const stepped = await read();
  check("Enter steps to '2 of 3': the current match is the OAK in the third bubble, scrolled into view",
    stepped.count === '2 of 3' && stepped.current === 'OAK' && stepped.which === 2 && stepped.inView, { stepped });

  await key('Escape');
  await until(async () => !(await read()).bar, 3000, 'the bar to close').catch(() => {});
  await wait(200);
  const closed = await read();
  check('Escape closes the find bar, clears every mark and is taken: the details panel stays open',
    !closed.bar && closed.marks.length === 0 && closed.current === null && closed.panel === 'open', { closed });
  stub.rows = [];
}
