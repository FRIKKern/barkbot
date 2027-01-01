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

  // Start on the Zoë just picked. This rule gets no stub records: use the same panel a person uses.
  const panel = (bot) => until(() => ev((id) => new URLSearchParams(location.search).get('bot') === id
    && !!document.querySelector('.app[data-panel=open] aside:not([inert]) .who-name:not([readonly])')
    && !document.querySelector('.switcher'), bot.id), 8000, `${bot.name}'s editable panel`);
  const saved = () => until(() => ev(() => window.dispatchEvent(new Event('beforeunload', { cancelable: true }))), 5000, 'the edits saved');
  const click = (selector) => ev((s) => document.querySelector(s).click(), selector);
  const edit = async (selector, text) => {
    await until(() => ev((s) => !!document.querySelector(s), selector), 5000, selector);
    await ev((s) => { const f = document.querySelector(s); f.focus(); f.select(); }, selector);
    if (text) await page.send('Input.insertText', { text });
    else await press('Backspace', 'Backspace', 8);
    await press('Enter', 'Enter', 13);
    await until(() => ev((s, v) => document.querySelector(s)?.value === v, selector, text), 3000, 'the edited text');
    await saved();
  };
  const rename = async (name) => {
    await edit('.who-name', name);
    await until(async () => (await state()).header === name, 5000, 'the new name in the header');
  };
  const describe = async (line) => {
    await click('.bot-gear');
    await edit('.bot-page-line', line);
    await click('.bot-page button[aria-label="Close"]');
    await until(() => ev(() => !document.querySelector('.bot-page')), 3000, 'the bot page closed');
  };
  const face = async (star) => {
    await click('.who-face');
    await until(() => ev(() => !!document.querySelector('.avatar-editor .shape-btn')), 3000, 'the avatar editor');
    await click(star ? '.avatar-editor [aria-label="star character shape"]' : '.avatar-editor [aria-label="Reset character to default"]');
    await until(() => ev((s) => !!document.querySelector(s), star ? '.who-face [data-shape=star]' : '.who-face .face.eyed'), 3000, 'the picked face');
    await press('Escape', 'Escape', 27);
    await until(() => ev(() => !document.querySelector('.avatar-editor')), 3000, 'the editor closed');
    await saved();
  };
  const options = () => ev(() => {
    const field = document.querySelector('.switcher-field');
    const list = document.querySelector('.switcher-list')?.getBoundingClientRect();
    return [...document.querySelectorAll('.switcher [role=option]')].map((o) => {
      const name = o.querySelector('.switcher-words > span'), place = o.querySelector('.switcher-place');
      const r = place?.getBoundingClientRect(), row = o.getBoundingClientRect();
      return {
        label: o.getAttribute('aria-label'), number: place?.textContent, clue: o.querySelector('.switcher-clue')?.textContent,
        face: o.querySelector('.face-looks')?.dataset.shape ?? (o.querySelector('.face.eyed') ? 'plain' : null),
        active: field === document.activeElement && field.getAttribute('aria-activedescendant') === o.id && o.ariaSelected === 'true',
        cut: !!name && name.scrollWidth > name.clientWidth && getComputedStyle(name).textOverflow === 'ellipsis',
        visible: !!r && r.width > 0 && r.height > 0 && place.scrollWidth <= place.clientWidth && name.clientWidth > 0
          && name.getBoundingClientRect().right <= r.left && r.right <= row.right && r.right <= list.right && r.top >= list.top && r.bottom <= list.bottom,
      };
    });
  });
  const pair = (rows, name) => rows.length === 2 && rows.every((o, i) => o.visible && o.number === `${i + 1} of 2`
    && o.label === [name, o.number, o.clue].filter(Boolean).join(', '));
  const long = 'Research ' + 'for the next review '.repeat(6).trim();
  const line = 'Quarterly plans';
  let changedFirst = false, changedSecond = false;
  await panel(second);
  try {
    await rename(first.name);
    await show();
    const both = await type('ada'), twins = await options();
    precondition('two matches for ada after renaming Zoë without reloading', both.rows.length === 2 && both.query === 'ada', both);
    check('the two plain Adas have visible numbers and distinct spoken names, the first active',
      pair(twins, 'Ada') && twins[0].active && twins.every((o) => o.face === 'plain' && !o.clue), twins);
    await click('.switcher [role=option]');
    await panel(first);
    check('clicking the first Ada opens her conversation', (await state()).bot === first.id, await state());
    await show();
    await type('ada');
    await press('ArrowDown', 'ArrowDown', 40);
    const down = await options();
    check('Down changes the active descendant to the other Ada', pair(down, 'Ada') && down[1].active && !down[0].active, down);
    await press('Enter', 'Enter', 13);
    await panel(second);
    check('Enter opens the second Ada by id', (await state()).bot === second.id, await state());

    changedSecond = true;
    await rename('Ada  Review');
    await open(`${base}/?bot=${first.id}`);
    await panel(first);
    changedFirst = true;
    await rename('Ada Review');
    await show();
    const spaced = await type('REVIEW ada');
    precondition('both spellings of Ada Review match', spaced.rows.length === 2, spaced);
    await press('ArrowDown', 'ArrowDown', 40);
    const choices = await options();
    check('Go to bot numbers both Ada Reviews even though the extra space disappears on screen',
      choices.every((o, i) => o.visible && o.number === `${i + 1} of 2`) && choices[1]?.active, choices);
    await press('Enter', 'Enter', 13);
    await panel(second);
    check('Enter opens the marked Ada Review with the extra space', (await state()).bot === second.id, await state());

    await rename('Cafe\u0301');
    await open(`${base}/?bot=${first.id}`);
    await panel(first);
    await rename('Café');
    await show();
    const cafes = await type('Café');
    precondition('both spellings of Café match', cafes.rows.length === 2, cafes);
    await press('ArrowDown', 'ArrowDown', 40);
    const accented = await options();
    check('both Cafés have visible numbers and distinct spoken names, with the second selected',
      accented.length === 2 && accented.every((o, i) => o.visible && o.number === `${i + 1} of 2`
        && o.label?.normalize('NFC') === `Café, ${o.number}`) && accented[1].active, accented);
    await press('Enter', 'Enter', 13);
    await panel(second);
    check('Enter opens the Café with the separate accent by id', (await state()).bot === second.id, await state());

    await rename(long);
    await describe(line);
    await face(true);
    await open(`${base}/?bot=${first.id}`);
    await panel(first);
    await rename(long + ' East');
    await show();
    const distinct = await type('research');
    precondition('only the ending distinguishes the two names', same(distinct.rows, [long + ' East', long]), distinct);
    const whole = await ev(() => [...document.querySelectorAll('.switcher [role=option]')].map((row) => {
      const name = document.createRange();
      name.selectNodeContents(row);
      return { lines: name.getClientRects().length, fits: row.scrollWidth <= row.clientWidth && row.scrollHeight <= row.clientHeight };
    }));
    check('Go to bot shows both long names through the last word before a pick',
      whole.length === 2 && whole.every((row) => row.fits && row.lines >= 2), whole);
    await press('Escape', 'Escape', 27);
    await rename(long);
    await describe(line);
    await size(700);
    await show();
    const narrow = await type('research'), wide = await options();
    check('at 390 both long names shorten separately from the numbers and equal descriptions leave the faces distinct',
      narrow.fits && pair(wide, long) && wide.every((o) => o.cut && o.clue?.includes(line))
        && wide[0].face === 'plain' && wide[1].face === 'star' && wide[1].clue.includes('star'), wide);
    await ev(() => document.querySelector('.switcher-field').select());
    const description = await type('quarterly');
    check('only names are searched', description.rows.length === 0 && description.none === 'No bot by that name', description);
    await press('Escape', 'Escape', 27);
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
    if ((await state()).box) await press('Escape', 'Escape', 27);
    try {
      if (changedFirst) {
        await open(`${base}/?bot=${first.id}`);
        await panel(first);
        await rename(first.name);
        await describe('');
      }
    } finally {
      await open(`${base}/?bot=${second.id}`);
      await panel(second);
      await rename(second.name);
      if (changedSecond) {
        await describe('');
        await face(false);
      }
    }
  }
  await show();
  const alone = await type('ada');
  check('after renaming back, Ada has just her name again', same(alone.rows, [first.name]) && alone.lit === first.name, alone);
  await press('Escape', 'Escape', 27);
}
