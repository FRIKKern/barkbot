// Everything on Activity's Suggested card works by keyboard, wherever the pointer is. Hide shows while the pointer is
// over the window; hidden by visibility it was out of Tab's way too, so with the pointer outside nothing could reach
// it. Now it is hidden by opacity, as a message's actions are (transcript.css), and shows while the keyboard is in the
// card. The live page (/) against the stand-in Barkpark, the pointer put outside the window before it loads.
// Controls: with the keyboard elsewhere Hide is not seen and takes no press; the pointer in the window shows it.
export async function suggestedKeys({ check, precondition, ev, open, base, page, key, wait, until, windowFocus, stub, host, freshStore }) {
  const pointer = async (x, y) => { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await wait(100); };
  const look = () => ev(() => {
    const hide = document.querySelector('aside.details .section-hide'), a = document.activeElement, cs = hide && getComputedStyle(hide);
    return {
      hovered: document.documentElement.matches(':hover'),
      card: [...document.querySelectorAll('aside.details .section-title span')].some((s) => s.textContent === 'Suggested'),
      seen: !!hide && hide.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
      pressable: !!hide && cs.pointerEvents !== 'none' && cs.visibility === 'visible',
      line: document.querySelector('aside.details .section [role=status]')?.textContent.trim() ?? '',
      focus: a === document.body ? 'body' : a?.getAttribute('role') === 'tab' ? `tab ${a.textContent.trim()}` : a?.textContent.trim() ?? null,
      ring: !!a?.matches(':focus-visible'),
    };
  });
  const tabTo = async (name) => { for (let i = 0; i < 6 && (await look()).focus !== name; i++) await key('Tab'); return look(); };

  await pointer(-20, -20);
  stub.hosts = host(true); stub.sessions = []; stub.rows = []; freshStore();
  try {
    await open(`${base}/`); await windowFocus(true);
    await until(async () => (await look()).card, 30000, 'the live page with its Suggested card').catch(() => {});
    await pointer(-20, -20);
    const rest = await look();
    precondition('the live page shows the Suggested card, the pointer outside the window', rest.card && !rest.hovered, rest);
    check('control: with the pointer outside and the keyboard elsewhere Hide is not seen and takes no press', !rest.seen && !rest.pressable, rest);

    // From the Activity tab, Tab: Hide, then the row. Hide shows for both.
    await ev(() => document.querySelector('aside.details [role=tab][aria-selected=true]')?.focus());
    const hide = await tabTo('Hide');
    check('with the pointer outside, Tab from the Activity tab reaches Hide, and it shows', !hide.hovered && hide.focus === 'Hide' && hide.ring && hide.seen && hide.pressable, hide);
    await ev(() => document.querySelector('aside.details [role=tab][aria-selected=true]')?.focus());
    const row = await tabTo('Create a routine');
    check('Hide stays shown while the keyboard is on Create a routine, in the same card', !row.hovered && row.focus === 'Create a routine' && row.ring && row.seen, row);
    await key('Enter');
    await until(async () => (await look()).line !== '', 5000, "the row's line").catch(() => {});
    const pressed = await look();
    check('Enter on Create a routine answers with its line', pressed.line === 'Create a routine is not in BarkBot yet', pressed);
    const past = await (async () => { await key('Tab'); return look(); })();
    check('control: once the keyboard has left the card Hide is gone again', past.focus !== 'Hide' && past.focus !== 'Create a routine' && !past.seen, past);

    // Control: the pointer in the window shows it, as before.
    await pointer(520, 380);
    const over = await look();
    check('control: the pointer over the window shows Hide', over.hovered && over.seen && over.pressable, over);
    await pointer(-20, -20);
    await ev(() => document.querySelector('aside.details [role=tab][aria-selected=true]')?.focus());
    const again = await tabTo('Hide');
    await key('Enter');
    await until(async () => !(await look()).card, 5000, 'the Suggested card to go').catch(() => {});
    const gone = await look();
    check('with the pointer outside, Enter on Hide takes the card away and the focus is on the Activity tab', again.focus === 'Hide' && !gone.card && gone.focus === 'tab Activity', { again, gone });
  } finally {
    await ev(() => document.activeElement?.blur?.());
    await pointer(520, 380);
    freshStore();
  }
}
