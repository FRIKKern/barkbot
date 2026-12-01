// Settings opens from Command+comma on General, and from a press on the Bot's computer card in the
// Activity tab on its Computer page (Details.tsx marks the card with data-picker; overlays/index.tsx
// holds the key). Escape or Close dialog closes it and gives focus back to what had it.
// Controls: a comma without Command opens nothing; an input method's Command+comma opens nothing;
// Command+comma with Settings already open leaves its page as it was.
// The page is the oracle scene (/gate/oracle-turn-1040): the real Shell, the panel open on Activity.

const META = 4;
const COMMA = { key: ',', code: 'Comma', windowsVirtualKeyCode: 188 };
const CMD = { key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91 };
const CARD = 'aside.details button.computer';
const LOG = '[role=log][aria-label="Conversation transcript"]';

export async function settingsOpens({ check, precondition, ev, open, base, until, key, wait, page }) {
  const look = () => ev(() => {
    const d = document.querySelector('.overlay [role=dialog][aria-label="Grok Bot settings"]');
    const f = document.activeElement;
    return {
      open: !!d,
      current: d?.querySelector('nav[aria-label="Settings sections"] [aria-current=page]')?.textContent.trim() ?? null,
      heading: d?.querySelector('h2')?.textContent.trim() ?? null,
      inDialog: !!d && d.contains(f),
      focus: f && f !== document.body ? `${f.tagName.toLowerCase()} ${f.getAttribute('aria-label') ?? f.className}`.trim() : null,
      card: (() => { const c = document.querySelector('aside.details button.computer'); return c ? { name: c.textContent.replace(/\s+/g, ' ').trim(), picker: c.dataset.picker ?? null } : null; })(),
    };
  });
  const settle = async (want) => { await until(async () => want(await look()), 3000, 'Settings').catch(() => {}); await wait(100); return look(); };
  const focus = (sel) => ev((s) => { const e = document.querySelector(s); e?.focus(); return !!e && document.activeElement === e; }, sel);
  const send = (type, k, modifiers) => page.send('Input.dispatchKeyEvent', { type, modifiers, ...k });
  const cmdComma = async () => { await send('keyDown', CMD, META); await send('rawKeyDown', COMMA, META); await send('keyUp', COMMA, META); await send('keyUp', CMD, 0); await wait(60); };
  const comma = async () => { await send('keyDown', { ...COMMA, text: ',' }, 0); await send('keyUp', COMMA, 0); await wait(60); };

  await open(`${base}/gate/oracle-turn-1040`);
  await until(async () => !!(await look()).card, 15000, 'the oracle scene').catch(() => {});
  const start = await look();
  precondition("the oracle scene is up with the Bot's computer card and no Settings open", !!start.card && !start.open, start);
  check("the Bot's computer card keeps its name and names the overlay it opens", /^Bot's computer\b/.test(start.card?.name ?? '') && start.card?.picker === 'settings-computer', start.card);

  // Control: a comma without Command opens nothing.
  const onLog = await focus(LOG);
  await comma();
  await wait(300);
  const plain = await look();
  check('control: a comma without Command opens no Settings', onLog && !plain.open, plain);

  // An input method's Command+comma opens nothing (CDP cannot set isComposing; built in the page).
  await ev(() => document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: ',', code: 'Comma', metaKey: true, isComposing: true, bubbles: true, cancelable: true })));
  await wait(300);
  const composing = await look();
  check("an input method's Command+comma opens no Settings", !composing.open, composing);

  // Command+comma: Settings on General, focus in it; Escape gives focus back to the transcript.
  await focus(LOG);
  await cmdComma();
  const byKey = await settle((l) => l.open);
  check('Command+comma opens Settings with General current and the focus in it', byKey.open && byKey.current === 'General' && byKey.heading === 'General' && byKey.inDialog, byKey);
  await key('Escape');
  const keyShut = await settle((l) => !l.open);
  check('Escape closes Settings and gives focus back to the transcript', !keyShut.open && keyShut.focus === 'div Conversation transcript', keyShut);

  // A press on the card: Settings on Computer; Command+comma while it is open leaves it there.
  const onCard = await focus(CARD);
  await ev((s) => document.querySelector(s)?.click(), CARD);
  const byCard = await settle((l) => l.open);
  check("a press on Bot's computer opens Settings with Computer current", onCard && byCard.open && byCard.current === 'Computer' && byCard.heading === 'Computer', byCard);
  await cmdComma();
  await wait(300);
  const again = await look();
  check('Command+comma with Settings open leaves it on Computer', again.open && again.current === 'Computer', again);
  await key('Escape');
  const cardShut = await settle((l) => !l.open);
  check("Escape closes Settings and gives focus back to the Bot's computer card", !cardShut.open && /^button computer\b/.test(cardShut.focus ?? ''), cardShut);

  // Close dialog closes it too, focus back to the card.
  await focus(CARD);
  await ev((s) => document.querySelector(s)?.click(), CARD);
  await settle((l) => l.open);
  await ev(() => document.querySelector('.overlay [role=dialog] button[aria-label="Close dialog"]')?.click());
  const closed = await settle((l) => !l.open);
  check("Close dialog closes Settings and gives focus back to the Bot's computer card", !closed.open && /^button computer\b/.test(closed.focus ?? ''), closed);

  // Last opened keeps counting while Settings stays open. The scene's computer was last seen 13
  // minutes ago (read from the line's own props); the page's clock is moved so that is 1 min 58 s.
  const line = () => ev(() => document.querySelector('.overlay .set-device-state')?.textContent.replace(/\s+/g, ' ').trim() ?? null);
  await ev((s) => document.querySelector(s)?.click(), CARD);
  await settle((l) => l.open && l.current === 'Computer');
  await until(async () => !!(await line()), 3000, 'the Last opened line').catch(() => {});
  const first = await ev(() => {
    const e = document.querySelector('.overlay .set-device-state');
    const k = e && Object.keys(e).find((x) => x.startsWith('__reactFiber$'));
    return { text: e?.textContent.replace(/\s+/g, ' ').trim() ?? null, seen: k ? e[k].return?.memoizedProps?.seen ?? null : null };
  });
  precondition('Settings > Computer reads Last opened 13 minutes ago with the time it was drawn from', first.text === 'Computer · Last opened 13 minutes ago' && !!first.seen, first);
  await ev(() => document.querySelector('.overlay [role=dialog] button[aria-label="Close dialog"]')?.click());
  await settle((l) => !l.open);
  await ev((seen) => { const real = Date.now.bind(Date); const off = Date.parse(seen) + 118_000 - real(); Date.now = () => real() + off; }, first.seen);
  await ev((s) => document.querySelector(s)?.click(), CARD);
  await settle((l) => l.open && l.current === 'Computer');
  const early = await line();
  await until(async () => (await line()) === 'Computer · Last opened 2 minutes ago', 5000, 'the line to move on').catch(() => {});
  const later = await line();
  check('Settings > Computer with the computer last seen 1 min 58 s ago reads 1 minute ago, and within 5 s reads 2 minutes ago without a reopen', early === 'Computer · Last opened 1 minute ago' && later === 'Computer · Last opened 2 minutes ago', { early, later });
  await key('Escape');
  await settle((l) => !l.open);
}
