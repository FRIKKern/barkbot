// The rail's command-key hints, held to traces/2026-11-09-cmd-hints.json (GrokBot 0.79.3; task-
// 22996e1edb3434d3). While Meta alone is held each bot tile shows its shortcut (⌘1, ⌘2) at the
// recorded box, in the recorded look; on keyup they are gone and the open bot is the same.
// Rail.tsx and rail.css build them from that trace, but until this rule nothing read it, so a hint
// that moved, changed its look or never showed passed every gate.
// The page is the oracle scene (/gate/oracle-turn-1040): the real Shell, two bots, Oracle open.
// The oracle was read on a 2x screen (its traces' viewports say 2), and Chrome snaps a 0.5 px border
// to 1 px on a 1x screen, so behaviour.mjs launches Chrome at 2x (--force-device-scale-factor=2).
// A CDP device-metrics override is not enough: it changes what devicePixelRatio says, but borders
// still snap at the screen's own ratio (#237 review, probe #248). The precondition asks the engine:
// a 0.5 px border on a probe element must read back 0.5px.
const TRACE = {
  hints: [
    { text: '⌘1', box: [41.3, 53, 26.5, 19] },
    { text: '⌘2', box: [41.3, 133.5, 26.5, 19] },
  ],
  look: {
    color: 'rgba(245, 245, 245, 0.66)',
    'font-size': '11px',
    'font-weight': '425',
    'line-height': '16px',
    'letter-spacing': '0.11px',
    'background-color': 'rgb(14, 14, 14)',
    'border-radius': '4px',
    border: '0.5px solid rgba(245, 245, 245, 0.04)',
    'box-shadow': 'rgb(14, 14, 14) 0px 0px 0px 2px',
    padding: '1px 4px',
    opacity: '1',
  },
};
const TOL = 1; // pt per edge, as Gate A

export async function cmdHints({ check, precondition, ev, open, base, wait, until, windowFocus, page }) {
  const meta = async (type) => {
    await page.send('Input.dispatchKeyEvent', type === 'down'
      ? { type: 'rawKeyDown', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 4 }
      : { type: 'keyUp', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 0 });
    await wait(150);
  };
  // Every hint on the page with its box and the trace's look keys, read as the oracle's recorder
  // read them (shorthands from their longhands, top edge for the border).
  const hints = () => ev(() => [...document.querySelectorAll('.rail .rail-hint')].map((h) => {
    const r = h.getBoundingClientRect();
    const cs = getComputedStyle(h);
    return {
      text: h.textContent.trim(),
      box: [r.x, r.y, r.width, r.height].map((n) => Math.round(n * 10) / 10),
      look: {
        color: cs.color,
        'font-size': cs.fontSize,
        'font-weight': cs.fontWeight,
        'line-height': cs.lineHeight,
        'letter-spacing': cs.letterSpacing,
        'background-color': cs.backgroundColor,
        'border-radius': cs.borderTopLeftRadius,
        border: `${cs.borderTopWidth} ${cs.borderTopStyle} ${cs.borderTopColor}`,
        'box-shadow': cs.boxShadow,
        padding: `${cs.paddingTop} ${cs.paddingRight}`,
        opacity: cs.opacity,
      },
    };
  }));
  const active = () => ev(() => document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null);

  // What the engine does with a 0.5 px border here: a probe element, read and removed.
  const halfPx = () => ev(() => {
    const d = document.createElement('div');
    d.style.cssText = 'position:absolute;left:-10px;top:-10px;width:4px;height:4px;border-top:0.5px solid red';
    document.body.append(d);
    const w = getComputedStyle(d).borderTopWidth;
    d.remove();
    return w;
  });
  await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
  await until(async () => (await ev(() => document.querySelectorAll('.rail .rail-tile').length >= 2)), 15000, 'the oracle scene').catch(() => {});
  const probe = await halfPx();
  const was = await active();
  const before = await hints();
  precondition('the engine keeps a 0.5px border (a probe reads back 0.5px), the oracle scene is up, Oracle is open, and no hint shows', probe === '0.5px' && was === 'Oracle' && before.length === 0, { probe, was, before });

  await meta('down');
  const held = await hints();
  const heldActive = await active();
  const scrolled = await ev(() => [document.scrollingElement, ...document.querySelectorAll('body *')].filter((e) => e && e.scrollTop).map((e) => `${e.tagName.toLowerCase()}.${e.classList[0] ?? ''} ${e.scrollTop}`));
  await meta('up');
  const after = await hints();
  const afterActive = await active();

  const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= TOL);
  const boxes = held.length === 2 && TRACE.hints.every((t, i) => held[i]?.text === t.text && near(held[i].box, t.box));
  check('Meta held (cmd-hints trace): the rail shows ⌘1 and ⌘2, each at its recorded box within 1 pt (control: no hint before)',
    boxes, { held: held.map(({ text, box }) => ({ text, box })), want: TRACE.hints, scrolled });
  const off = held.flatMap((h) => Object.entries(TRACE.look).filter(([k, v]) => h.look[k] !== v).map(([k, v]) => `${h.text} ${k}: ${h.look[k]} (trace ${v})`));
  check('Meta held: each hint has the recorded look (colour, font, background, radius, border, ring, padding, opacity)',
    held.length === 2 && off.length === 0, off);
  check('Meta let go: the hints are gone, and Oracle is still the open bot (the trace: the active bot stayed Oracle)',
    after.length === 0 && heldActive === was && afterActive === was, { after, heldActive, afterActive });

  // With a dialog open ⌘ and a digit do nothing (Rail.tsx useCommandDigit), so no hint shows: ⌘
  // held, then ⌘, opens Settings with ⌘ still down, then ⌘ pressed again while Settings is open.
  const settings = () => ev(() => !!document.querySelector('.overlay [role=dialog][aria-label="Grok Bot settings"]'));
  const comma = { key: ',', code: 'Comma', windowsVirtualKeyCode: 188, modifiers: 4 };
  await meta('down');
  const ctl = (await hints()).map((h) => h.text);
  await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...comma });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...comma });
  await until(settings, 3000, 'Settings').catch(() => {});
  await wait(150);
  const opened = { settings: await settings(), hints: (await hints()).length };
  await meta('up');
  await meta('down');
  const again = { settings: await settings(), hints: (await hints()).length };
  await meta('up');
  await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await wait(150);
  check('Command held with Settings open shows no .rail-hint, whether Settings opened under the held key (⌘,) or before it (control: Command held with nothing open shows ⌘1)',
    ctl[0] === '⌘1' && opened.settings && opened.hints === 0 && again.settings && again.hints === 0, { ctl, opened, again });
}

// A live rail with ten bots (behaviour.mjs puts them there): Meta held shows ⌘1 to ⌘9 on the first
// nine tiles and nothing on the tenth; no key presses ⌘10, and it would not fit the 26.5 pt box.
export async function cmdHintsTen({ check, precondition, ev, wait, windowFocus, page }) {
  await windowFocus(true);
  const tiles = await ev(() => document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile').length);
  precondition('the live rail shows ten bots, and no hint shows', tiles === 10, { tiles });
  const texts = () => ev(() => [...document.querySelectorAll('.rail .rail-hint')].map((h) => h.textContent.trim()));
  await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 4 });
  await wait(150);
  const held = await texts();
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 0 });
  await wait(150);
  const want = Array.from({ length: 9 }, (_, i) => `⌘${i + 1}`);
  check('Meta held on a rail of ten bots: nine hints, ⌘1 to ⌘9, and no ⌘10 (control: the first nine tiles each show one)',
    JSON.stringify(held) === JSON.stringify(want), { held, want });
}
