// Closing Find (app/src/components/FindBar.tsx), with Escape and with its Close button. With a match the focus goes to the
// message the match is in, and the conversation stays where Find put it; with none it goes back where it was before
// Command+F (Ctrl+F off a Mac). The same whether Find was opened from a message or from Prompt: eight ways in all. The bar
// and its marks are gone each time. Before, it always went back: from a message, that scrolled the match out of sight.
// Control: the button is named Close find and Tab from the field reaches it. Run on the live page against the stand-in.
export async function findClose({ check, precondition, ev, open, base, until, wait, stub, page, click }) {
  // Forty messages, so the match (10) and the message one is on (38) are never in view together.
  stub.rows = Array.from({ length: 40 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Message ${i + 1}, words enough to wrap the column at least once, so forty of them overflow it by far.${i === 9 ? ' An acorn.' : ''}` }));
  await open(`${base}/`);
  await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) === 40, 30000, 'the forty stored rows').catch(() => {});
  precondition('the live page shows the forty stored rows, Prompt, and no find bar',
    await ev(() => document.querySelectorAll('.bubble').length === 40 && !!document.querySelector('.prompt') && !document.querySelector('.find-bar')), {});

  const modifiers = (await ev(() => /Mac|iPhone|iPad/.test(navigator.platform))) ? 4 : 2;
  const press = async (key, code, vk, mods = 0) => {
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, modifiers: mods });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, modifiers: mods });
  };
  const read = () => ev(() => {
    const reg = globalThis.CSS?.highlights, a = document.activeElement, log = document.querySelector('.transcript');
    const rows = [...log.querySelectorAll('[data-key]')], r = rows[9]?.getBoundingClientRect(), v = log.getBoundingClientRect();
    return {
      bar: !!document.querySelector('.find-bar'),
      count: document.querySelector('.find-count')?.textContent ?? null,
      marked: reg ? (reg.get('find')?.size ?? 0) : document.querySelectorAll('.find-mark').length,
      on: a?.classList.contains('prompt') ? 'Prompt' : a?.classList.contains('find-field') ? 'field' : rows.includes(a) ? rows.indexOf(a) + 1 : (a?.getAttribute('aria-label') ?? a?.tagName ?? null),
      way: rows.flatMap((e, i) => (e.tabIndex === 0 ? [i + 1] : [])),
      top: Math.round(log.scrollTop),
      tenInView: !!r && r.top >= v.top && r.bottom <= v.bottom,
    };
  });
  // From Prompt or from message 38, Command+F and the words.
  const search = async (from, words) => {
    await ev((from) => { const e = from === 'Prompt' ? document.querySelector('.prompt') : document.querySelectorAll('.transcript [data-key]')[from - 1]; e.scrollIntoView({ block: 'nearest', behavior: 'instant' }); e.focus(); }, from);
    await wait(100);
    const was = (await read()).on;
    await press('f', 'KeyF', 70, modifiers);
    await until(async () => (await read()).on === 'field', 3000, 'the find field').catch(() => {});
    await wait(60); // its words are selected in the next frame
    await page.send('Input.insertText', { text: words });
    await until(async () => (await read()).count === (words === 'acorn' ? '1 of 1' : 'No matches'), 3000, 'the count').catch(() => {});
    await wait(300); // the match is brought into view over a few frames
    return { was, ...(await read()) };
  };
  const close = async (by) => {
    const at = await ev(() => { const r = document.querySelector('.find-bar button[aria-label="Close find"]')?.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; });
    if (by === 'Escape') await press('Escape', 'Escape', 27);
    else if (at) await click(at.x, at.y);
    await until(async () => !(await read()).bar, 3000, 'the bar closed').catch(() => {});
    await wait(200);
    return read();
  };

  for (const from of ['Prompt', 38]) for (const by of ['Escape', 'Close find']) {
    const start = from === 'Prompt' ? 'Prompt' : `message ${from}`;
    const a = await search(from, 'acorn'), hit = await close(by);
    check(`Find opened from ${start}, a match in message 10, closed with ${by}: the focus is on message 10, which stays in view and is the one in Tab's way`,
      a.was === from && a.on === 'field' && a.marked === 1 && a.tenInView && !hit.bar && hit.marked === 0 && hit.on === 10 && hit.tenInView && Math.abs(hit.top - a.top) <= 1 && JSON.stringify(hit.way) === '[10]', { a, hit });
    const b = await search(from, 'walrus'), none = await close(by);
    check(`Find opened from ${start}, no match, closed with ${by}: the focus is back on ${start}`,
      b.was === from && b.on === 'field' && b.marked === 0 && !none.bar && none.on === from, { b, none });
  }

  const s3 = await search('Prompt', 'acorn');
  const names = [];
  for (let i = 0; i < 4 && names.at(-1) !== 'Close find'; i++) {
    await press('Tab', 'Tab', 9);
    names.push((await read()).on);
  }
  check('control: the button is named Close find and Tab from the field reaches it (past Previous and Next)',
    s3.on === 'field' && names.at(-1) === 'Close find' && names.includes('Next match'), { s3, names });
  await close('Escape');
  await ev(() => document.activeElement?.blur?.());
  stub.rows = [];
}
