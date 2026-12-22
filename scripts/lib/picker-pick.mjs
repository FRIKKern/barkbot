// A pick in the Voice chat card's pickers changes its row (task-d2fde20bf4539af1, item N4).
// Before this, a pick only closed the picker: the overlay host passed onPick={close}, so the value
// was dropped and the row kept what it had. Nothing caught it: Gate A holds each picker open on the
// captured pick, and the keys rule (overlay-keys.mjs) closes the pickers with Escape.
// Grok 1.11.1 (decision 0014): one row. Voice is a button reading the voice's name ("Helix") that opens a
// dialog: the Speed slider, a grid of voices and the Language row, whose value opens a list. On 1.3.0 the grid opens with the picked row 96 under its top, clamped (the
// last rule below, five picks measured). The voice-picker trace, taken on 1.2.3
// (fixtures/oracle-1.2.3/traces/2026-11-19-voice-picker.json): a voice pick
// changes the row at once and leaves the dialog open; the slider's step is 0.1x (range 0..15, 5 = 1.0x).
// The page is the oracle scene (/gate/oracle-turn-1040): the real Shell, the pickers opened from
// their rows by a real click, an option picked by a real click, the slider moved by a real key.
const VOICE = 'button[data-picker="voice-picker"]';
const LANGUAGE = '.voice-dialog [role=combobox][aria-label="Language"]';

export async function pickerPick({ check, precondition, ev, open, base, click, wait, until, windowFocus, page }) {
  const press = async (k, code) => {
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code: k, windowsVirtualKeyCode: code });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: code });
    await wait(150);
  };
  const values = () => ev(([v, l]) => ({ Voice: document.querySelector(v)?.textContent.trim() ?? null, Language: document.querySelector(l)?.textContent.trim() ?? null }), [VOICE, LANGUAGE]);
  const shown = () => ev(() => document.querySelector('.overlay')?.getAttribute('data-overlay') ?? null);
  // The open list's options, or the open dialog's voices, and which are checked; the dialog's speed;
  // whether the checked voice lies inside the grid's view.
  const listed = () => ev(() => {
    const opts = [...document.querySelectorAll('.overlay [role=option]')];
    const text = (o) => (o.querySelector('.option-text div') ?? o).textContent.trim();
    const radios = [...document.querySelectorAll('.overlay [role=radio]')];
    const name = (r) => r.querySelector('.voice-name')?.textContent.trim();
    const grid = document.querySelector('.overlay [role=radiogroup]')?.getBoundingClientRect();
    const on = radios.find((r) => r.getAttribute('aria-checked') === 'true')?.getBoundingClientRect();
    return {
      options: opts.length ? opts.map(text) : radios.map(name),
      checked: opts.length ? opts.filter((o) => o.getAttribute('aria-selected') === 'true').map(text) : radios.filter((r) => r.getAttribute('aria-checked') === 'true').map(name),
      speed: document.querySelector('.overlay .speed-value')?.textContent.trim() ?? null,
      inView: !!(grid && on && on.top >= grid.top && on.bottom <= grid.bottom),
      // Where the grid opened: its scrollTop, and the checked voice's card top under the grid's top.
      scrollTop: document.querySelector('.overlay [role=radiogroup]')?.scrollTop ?? null,
      cardAt: grid && on ? radios.find((r) => r.getAttribute('aria-checked') === 'true').parentElement.getBoundingClientRect().top - grid.top : null,
    };
  });
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
    return !!at;
  };
  // Mark the option or voice named `c` so a real click can find it.
  const mark = (c) => ev((c) => [...document.querySelectorAll('.overlay [role=option], .overlay [role=radio]')].find((o) => (o.querySelector('.option-text div') ?? o.querySelector('.voice-name') ?? o).textContent.trim() === c)?.setAttribute('data-test-choice', ''), c);
  const after = (list, at) => list[(at + 2) % list.length]; // two below the checked one: never the one already picked

  await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
  await until(async () => (await ev((s) => !!document.querySelector(s), VOICE)), 15000, 'the oracle scene').catch(() => {});
  const start = await values();
  precondition('the oracle scene shows the Voice chat card, Voice reading Helix and no Language row, and no overlay open', start.Voice === 'Helix' && start.Language === null && (await shown()) === null, { start, overlay: await shown() });

  // Voice: pick a voice, then step the speed, in one opening.
  await clickOn(VOICE);
  const before = { ...(await listed()), language: (await values()).Language };
  const voice = after(before.options, before.options.indexOf(before.checked[0]));
  await mark(voice);
  await clickOn('.overlay [data-test-choice]');
  const picked = { shown: await shown(), row: (await values()).Voice, checked: (await listed()).checked, speed: (await listed()).speed };
  await ev(() => document.querySelector('.overlay input[aria-label="Speed"]')?.focus());
  await press('ArrowRight', 39);
  const stepped = { row: (await values()).Voice, speed: (await listed()).speed };
  await press('Escape', 27);
  const closed = (await shown()) === null;
  await clickOn(VOICE);
  const again = await listed();
  const now = await values();
  await press('Escape', 27);
  const v = { opened: before.checked, inView: before.inView, speedAtOpen: before.speed, voice, picked, stepped, closed, reopened: { checked: again.checked, speed: again.speed }, now };
  check(`Voice: the dialog opens with Helix checked and in view at 1.0x; picking ${voice} makes the row read "${voice}" (the dialog stays open at 1.0x, as the voice-picker trace); ArrowRight on Speed makes the dialog 1.1x; reopened, it checks ${voice} at 1.1x; Language keeps Auto-detect (control: the row read Helix before)`,
    JSON.stringify(before.checked) === '["Helix"]' && before.inView && before.speed === '1.0x' && before.language === 'Auto-detect' && voice !== 'Helix' &&
    picked.shown === 'voice-picker' && picked.row === voice && picked.speed === '1.0x' && JSON.stringify(picked.checked) === JSON.stringify([voice]) &&
    stepped.row === voice && stepped.speed === '1.1x' && closed &&
    JSON.stringify(again.checked) === JSON.stringify([voice]) && again.speed === '1.1x' && v.now.Voice === voice && v.now.Language === 'Auto-detect', v);

  // Language: a list over the window; a pick closes the list and leaves the window open.
  await clickOn(VOICE);
  await clickOn(LANGUAGE);
  const lb = await listed();
  const lang = after(lb.options, lb.options.indexOf(lb.checked[0]));
  await mark(lang);
  await clickOn('.overlay [data-test-choice]');
  const lClosed = await ev(() => !document.querySelector('[role=listbox]'));
  const lNow = { ...(await values()), shown: await shown(), speed: (await listed()).speed };
  await clickOn(LANGUAGE);
  const lAgain = await listed();
  await press('Escape', 27); // the list
  await press('Escape', 27); // the window
  const l = { opened: lb.checked, choice: lang, closed: lClosed, now: lNow, reopened: lAgain.checked };
  check(`Language: picking ${lang} closes the list, the window stays and its Language row says ${lang}; reopened, it checks ${lang}; Voice keeps "${voice}" at 1.1x (control: it opened with Auto-detect checked, the row's value)`,
    JSON.stringify(lb.checked) === '["Auto-detect"]' && lang !== 'Auto-detect' && lClosed && lNow.Language === lang && lNow.Voice === voice && lNow.speed === '1.1x' && lNow.shown === 'voice-picker' && JSON.stringify(lAgain.checked) === JSON.stringify([lang]), l);

  // Where the grid opens (task-2fc2ce2fe6b03d54): measured on Grok 1.3.0 with five picks
  // (task-5ead377f77510a2d, 2026-11-29), the picked card's row 96 under the grid's top, clamped at
  // both ends: [voice, scrollTop, card's top under the grid's top]. Centring (1.2.3's open, the old
  // code) puts Helix's card at 119, Liora's at 119 and Altair's below the top.
  const ORACLE = [['Altair', 0, 0], ['Aurora', 0, 92], ['Liora', 548, 96], ['Zenith', 964, 232], ['Helix', 364, 96]];
  const opens = [{ voice: 'Helix', scrollTop: before.scrollTop, cardAt: before.cardAt, first: true }];
  for (const [name] of ORACLE) {
    await clickOn(VOICE);
    await mark(name);
    await clickOn('.overlay [data-test-choice]');
    await press('Escape', 27);
    await clickOn(VOICE);
    const o = await listed();
    await press('Escape', 27);
    opens.push({ voice: name, checked: o.checked, scrollTop: o.scrollTop, cardAt: o.cardAt });
  }
  const near = (a, b) => typeof a === 'number' && Math.abs(a - b) <= 1;
  const want = (o) => ORACLE.find(([n]) => n === o.voice);
  check('Voice: the grid opens with the picked card 96 under its top, clamped at both ends, as Grok 1.3.0 measured with five picks: Helix (first open) 364/96, Altair 0/0, Aurora 0/92, Liora 548/96, Zenith 964/232, Helix again 364/96 (scrollTop / card top, within 1 pt; control: each reopen checks the voice just picked)',
    opens.length === ORACLE.length + 1 && opens.every((o) => near(o.scrollTop, want(o)[1]) && near(o.cardAt, want(o)[2]) && (o.first || JSON.stringify(o.checked) === JSON.stringify([o.voice]))), { opens });
}
