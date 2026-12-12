// Go to bot (Switcher.tsx) matches as Library and Connect apps do (matchWords, overlays/data.ts):
// every word of the query is part of the name, in any order, case and accents aside. With `second`
// named Zoë Review, 'zoe' lists it alone, 'review zo' too, and Enter opens it. Control: 'zzz' lists
// no bot and announces it. Also check the dialog and keyboard focus in a narrow and short viewport.
export async function switcherWords({ check, precondition, ev, open, base, until, wait, page, first, second }) {
  const state = () => ev(() => {
    const box = document.querySelector('[role=dialog][aria-label="Go to bot"]');
    const field = box?.querySelector('input');
    const list = box?.querySelector('[role=listbox]');
    const selected = box?.querySelector('[role=option][aria-selected=true]');
    const status = box?.querySelector('[role=status]');
    const bounds = box?.getBoundingClientRect();
    const option = selected?.getBoundingClientRect();
    const scrollArea = list?.getBoundingClientRect();
    const ring = field && getComputedStyle(field);
    return {
      bot: new URLSearchParams(location.search).get('bot'),
      header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
      box: !!box,
      inBox: !!box && box.contains(document.activeElement),
      rows: box ? [...box.querySelectorAll('[role=option]')].map((o) => o.textContent.trim()) : [],
      lit: selected?.textContent.trim() ?? null,
      active: field?.getAttribute('aria-activedescendant') ?? null,
      none: status?.textContent.trim() ?? null,
      statusBesideList: !!status && !list?.contains(status),
      onPrompt: document.activeElement?.matches('.prompt'),
      ring: ring && field.matches(':focus-visible') && ring.outlineStyle === 'solid' && parseFloat(ring.outlineWidth) >= 2,
      scheme: box && getComputedStyle(box).colorScheme,
      fits: innerWidth === 390 && !!bounds && bounds.left >= 16 && bounds.right <= innerWidth - 16 && bounds.top >= 0 && bounds.bottom <= innerHeight,
      scrolls: list && list.scrollHeight > list.clientHeight,
      selectedInView: !!option && !!scrollArea && option.top >= scrollArea.top && option.bottom <= scrollArea.bottom,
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
  const show = async () => {
    await ev(() => document.querySelector('.prompt')?.focus());
    await cmdK();
    await until(async () => (await state()).inBox, 5000, 'the Go to bot field').catch(() => {});
    return state();
  };
  const type = async (text) => {
    await page.send('Input.insertText', { text });
    await wait(300);
    return state();
  };
  const size = (height) => page.send('Emulation.setDeviceMetricsOverride', { width: 390, height, deviceScaleFactor: 0, mobile: false });
  const theme = (value) => ev((t) => {
    if (t === null) document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', t);
  }, value);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  await open(`${base}/?bot=${first.id}`);
  await until(async () => (await state()).header === first.name, 15000, `${first.name}'s page`).catch(() => {});
  await wait(300);
  const start = await state();
  precondition(`the live page is on ${first.name} and no Go to bot box is open`, start.bot === first.id && !start.box, start);

  const previousTheme = await ev(() => document.documentElement.getAttribute('data-theme'));
  try {
    await size(700);
    await theme('dark');
    const opened = await show();
    check('at 390 px in dark mode, Go to bot fits, the field has a visible focus ring and the empty status is ready', opened.fits && opened.scheme === 'dark' && opened.inBox && opened.ring && opened.none === '' && opened.statusBesideList, opened);
    await theme('light');
    const light = await state();
    check('at 390 px in light mode, Go to bot fits and the field still has a visible focus ring', light.fits && light.scheme === 'light' && light.inBox && light.ring, light);

    const plain = await type('zoe');
    check(`typing zoe in Go to bot lists ${second.name} alone, highlighted`, same(plain.rows, [second.name]) && plain.lit === second.name, plain);
    await press('Escape', 'Escape', 27);
    const closed = await state();
    check('Escape from Go to bot returns focus to Prompt', !closed.box && closed.onPrompt, closed);

    await show();
    const none = await type('zzz');
    check('typing zzz clears the active option and announces No bot by that name beside the list', none.rows.length === 0 && none.active === null && none.none === 'No bot by that name' && none.statusBesideList && none.inBox, none);
    await press('Enter', 'Enter', 13);
    const stayed = await state();
    check('Enter with no result keeps focus in Go to bot on the same conversation', stayed.box && stayed.inBox && stayed.bot === first.id, stayed);
    await press('Escape', 'Escape', 27);

    await size(160);
    await show();
    await press('ArrowDown', 'ArrowDown', 40);
    await press('ArrowDown', 'ArrowDown', 40);
    await until(async () => (await state()).selectedInView, 3000, 'the highlighted row to scroll into view').catch(() => {});
    const short = await state();
    check('in a short window the list scrolls to keep the last highlighted bot visible and the dialog fits', short.fits && short.scrolls && short.selectedInView && short.lit === second.name && short.inBox, short);

    const turned = await type('review zo');
    check(`typing review zo, its words in the other order, lists ${second.name} alone, highlighted`, same(turned.rows, [second.name]) && turned.lit === second.name && turned.none === '', turned);
    await press('Enter', 'Enter', 13);
    await until(async () => (await state()).header === second.name, 10000, `${second.name}'s header`).catch(() => {});
    const went = await state();
    check(`Enter opens ${second.name}: the box is gone, the page is on its ?bot= and the header names it`, !went.box && went.bot === second.id && went.header === second.name, went);
  } finally {
    await theme(previousTheme);
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
