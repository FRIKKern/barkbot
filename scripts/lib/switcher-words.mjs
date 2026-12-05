// Go to bot (Switcher.tsx) matches as Library and Connect apps do (matchWords, overlays/data.ts):
// every word of the query is part of the name, in any order, case and accents aside. With `second`
// named Zoë Review, 'zoe' lists it alone, 'review zo' too, and Enter opens it. Control: 'zzz' lists
// no bot. Keys are sent as macOS sends them: ⌘ held, a key down with no text.
export async function switcherWords({ check, precondition, ev, open, base, until, wait, page, first, second }) {
  const state = () => ev(() => {
    const box = document.querySelector('[role=dialog][aria-label="Go to bot"]');
    return {
      bot: new URLSearchParams(location.search).get('bot'),
      header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
      box: !!box,
      inBox: !!box && box.contains(document.activeElement),
      rows: box ? [...box.querySelectorAll('[role=option]')].map((o) => o.textContent.trim()) : [],
      lit: box?.querySelector('[role=option][aria-selected=true]')?.textContent.trim() ?? null,
      none: box?.querySelector('.switcher-none')?.textContent.trim() ?? null,
    };
  });
  const K = { key: 'k', code: 'KeyK', windowsVirtualKeyCode: 75 };
  const cmdK = async () => {
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...K, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...K, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 0 });
  };
  const press = async (key, code, vk) => {
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: vk });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk });
  };
  const search = async (text) => {
    await ev(() => document.querySelector('.prompt')?.focus());
    await cmdK();
    await until(async () => (await state()).inBox, 5000, 'the Go to bot field').catch(() => {});
    await page.send('Input.insertText', { text });
    await wait(300);
    return state();
  };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  await open(`${base}/?bot=${first.id}`);
  await until(async () => (await state()).header === first.name, 15000, `${first.name}'s page`).catch(() => {});
  await wait(300);
  const start = await state();
  precondition(`the live page is on ${first.name} and no Go to bot box is open`, start.bot === first.id && !start.box, start);

  const plain = await search('zoe');
  check(`typing zoe in Go to bot lists ${second.name} alone, highlighted`, same(plain.rows, [second.name]) && plain.lit === second.name, plain);
  await press('Escape', 'Escape', 27); await wait(300);

  const none = await search('zzz');
  check('control: typing zzz lists no bot and says so', none.rows.length === 0 && none.none === 'No bot by that name', none);
  await press('Escape', 'Escape', 27); await wait(300);

  const turned = await search('review zo');
  check(`typing review zo, its words in the other order, lists ${second.name} alone, highlighted`, same(turned.rows, [second.name]) && turned.lit === second.name, turned);
  await press('Enter', 'Enter', 13);
  await until(async () => (await state()).header === second.name, 10000, `${second.name}'s header`).catch(() => {});
  const went = await state();
  check(`Enter opens ${second.name}: the box is gone, the page is on its ?bot= and the header names it`, !went.box && went.bot === second.id && went.header === second.name, went);
}
