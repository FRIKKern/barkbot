// Go to bot (Switcher.tsx) matches as Library and Connect apps do (matchWords, overlays/data.ts):
// every word of the query is part of the name, in any order, case and accents aside. With `second`
// named Zoë Review, 'zoe' lists it alone, 'review zo' too, and Enter opens it. Check the live status
// across result changes, and the dialog's fit, focus and contrast at narrow sizes.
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
    const statusWatch = window.__switcherStatusWatch;
    return {
      bot: new URLSearchParams(location.search).get('bot'),
      header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
      box: !!box,
      inBox: !!box && box.contains(document.activeElement),
      rows: box ? [...box.querySelectorAll('[role=option]')].map((o) => o.textContent.trim()) : [],
      lit: selected?.textContent.trim() ?? null,
      active: field?.getAttribute('aria-activedescendant') ?? null,
      query: field?.value ?? null,
      none: status?.textContent.trim() ?? null,
      live: status?.getAttribute('aria-live') ?? null,
      sameStatus: !!status && statusWatch?.node === status,
      statusChanges: statusWatch?.changes ?? null,
      statusBesideList: !!status && !list?.contains(status),
      onPrompt: document.activeElement?.matches('.prompt'),
      ring: ring && field.matches(':focus-visible') && ring.outlineStyle === 'solid' && parseFloat(ring.outlineWidth) >= 2,
      scheme: box && getComputedStyle(box).colorScheme,
      fits: innerWidth === 390 && !!bounds && bounds.left >= 16 && bounds.right <= innerWidth - 16 && bounds.top >= 0 && bounds.bottom <= innerHeight,
      scrolls: list && list.scrollHeight > list.clientHeight,
      selectedInView: !!option && !!scrollArea && option.top >= scrollArea.top && option.bottom <= scrollArea.bottom,
    };
  });
  const contrasts = () => ev(() => {
    const box = document.querySelector('[role=dialog][aria-label="Go to bot"]');
    const field = box?.querySelector('input');
    const selected = box?.querySelector('[role=option][aria-selected=true]');
    const other = box?.querySelector('[role=option][aria-selected=false]');
    if (!field || !selected || !other) return {};
    // The computed sRGB colours can be translucent. Blend them before measuring luminance.
    const channels = (css) => css.slice(css.indexOf('(') + 1, -1).split(/[, /]+/).map(Number);
    const paint = (css, behind, opacity = 1) => {
      const [r, g, b, alpha = 1] = channels(css);
      const coverage = alpha * opacity;
      return [r, g, b].map((value, i) => value * coverage + behind[i] * (1 - coverage));
    };
    const luminance = (rgb) => {
      const [r, g, b] = rgb.map((value) => {
        const srgb = value / 255;
        return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio = (a, b) => {
      const l1 = luminance(a);
      const l2 = luminance(b);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };
    const dialog = channels(getComputedStyle(box).backgroundColor);
    const fieldBackground = paint(getComputedStyle(field).backgroundColor, dialog);
    const placeholder = getComputedStyle(field, '::placeholder');
    const row = getComputedStyle(selected);
    const fill = paint(row.backgroundColor, dialog);
    const outline = paint(row.outlineColor, fill);
    return {
      placeholder: field.matches(':placeholder-shown') && ratio(paint(placeholder.color, fieldBackground, Number(placeholder.opacity)), fieldBackground),
      marker: row.outlineStyle === 'solid' && parseFloat(row.outlineWidth) > 0 && getComputedStyle(other).outlineStyle === 'none'
        && Math.min(ratio(outline, fill), ratio(outline, dialog)),
    };
  });
  const watchStatus = () => ev(() => {
    const node = document.querySelector('[role=dialog][aria-label="Go to bot"] [role=status]');
    if (!node) return;
    const watch = { node, changes: 0, observer: new MutationObserver((records) => { watch.changes += records.length; }) };
    watch.observer.observe(node, { childList: true, characterData: true, subtree: true });
    window.__switcherStatusWatch = watch;
  });
  const statusIs = (snapshot, message, changes) => snapshot.sameStatus && snapshot.statusBesideList
    && snapshot.live === 'polite' && snapshot.none === message && snapshot.statusChanges === changes;
  const K = { key: 'k', code: 'KeyK', windowsVirtualKeyCode: 75 };
  const cmdK = async () => {
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...K, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...K, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 0 });
  };
  const press = async (key, code, vk, text) => {
    await page.send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, text });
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
  const pressZ = async () => {
    await press('z', 'KeyZ', 90, 'z');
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
    const darkContrast = await contrasts();
    await theme('light');
    const light = await state();
    check('at 390 px in light mode, Go to bot fits and the field still has a visible focus ring', light.fits && light.scheme === 'light' && light.inBox && light.ring, light);
    const lightContrast = await contrasts();
    check('the active bot marker has at least 3:1 contrast in both themes', darkContrast.marker >= 3 && lightContrast.marker >= 3, { darkContrast, lightContrast });
    check('the field placeholder has at least 4.5:1 contrast in both themes', darkContrast.placeholder >= 4.5 && lightContrast.placeholder >= 4.5, { darkContrast, lightContrast });

    const plain = await type('zoe');
    check(`typing zoe in Go to bot lists ${second.name} alone, highlighted`, same(plain.rows, [second.name]) && plain.lit === second.name, plain);
    await press('Escape', 'Escape', 27);
    const closed = await state();
    check('Escape from Go to bot returns focus to Prompt', !closed.box && closed.onPrompt, closed);

    await show();
    await watchStatus();
    const ready = await state();
    check('the original status is empty and polite before typing', statusIs(ready, '', 0), ready);
    const matching = await pressZ();
    check('z still matches Zoë and leaves the same status untouched', matching.query === 'z' && same(matching.rows, [second.name]) && statusIs(matching, '', 0), matching);
    const none = await pressZ();
    const noBot = 'No bot by that name';
    check('zz clears the active option and updates the same polite status once', none.query === 'zz' && none.rows.length === 0 && none.active === null && none.inBox && statusIs(none, noBot, 1), none);
    for (const query of ['zzz', 'zzzz']) {
      const stillNone = await pressZ();
      check(`${query} still has no matches and leaves the same polite status untouched`, stillNone.query === query && stillNone.rows.length === 0 && statusIs(stillNone, noBot, 1), stillNone);
    }
    await press('Enter', 'Enter', 13);
    const stayed = await state();
    check('Enter with no result keeps focus in Go to bot on the same conversation', stayed.box && stayed.inBox && stayed.bot === first.id, stayed);
    await ev(() => document.querySelector('[role=dialog][aria-label="Go to bot"] input')?.select());
    const recovered = await type('zoe');
    check('returning to a match clears the same polite status once', recovered.query === 'zoe' && same(recovered.rows, [second.name]) && statusIs(recovered, '', 2), recovered);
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
    await ev(() => {
      window.__switcherStatusWatch?.observer.disconnect();
      delete window.__switcherStatusWatch;
    });
    await theme(previousTheme);
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
