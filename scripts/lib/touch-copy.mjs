// On a screen whose main pointer cannot hover (a phone, an iPad, a touch-only laptop) a reply's code
// block shows its Copy button at all times (transcript.css, @media (hover: none)), so a tap finds it.
// Control: with a mouse and no hover or focus on the block, Copy stays at opacity 0, as on the desktop.
// Run inside the stand-in's open conversation (behaviour.mjs, after copyCode).
export async function touchCopy({ check, precondition, ev, open, base, until, wait, stub, page }) {
  // setEmulatedMedia does not take hover or pointer (matchMedia('(hover: none)') stayed false with
  // them set); touch emulation is what makes the page's main pointer coarse with no hover.
  const media = async (touch) => {
    await page.send('Emulation.setEmulatedMedia', { media: '', features: [] });
    await page.send('Emulation.setTouchEmulationEnabled', touch ? { enabled: true, maxTouchPoints: 1 } : { enabled: false });
  };
  const read = () => ev(() => {
    const b = document.querySelector('.bubble[data-role="assistant"] button[aria-label="Copy code"]');
    if (!b) return null;
    return { none: matchMedia('(hover: none)').matches, opacity: getComputedStyle(b).opacity, hovered: !!b.closest('.code-box')?.matches(':hover, :focus-within') };
  });
  // Off the block: the mouse in the far corner and nothing holding focus.
  const away = async () => {
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
    await ev(() => document.activeElement?.blur?.());
    await wait(150);
  };
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'show me' },
    { seq: 2, role: 'assistant', source_markdown: ['Here:', '', '```', 'const a = 1', '```'].join('\n') },
  ];
  try {
    await media(false);
    await open(`${base}/`);
    await until(async () => !!(await read()), 30000, 'the stored reply with a code block').catch(() => {});
    await away();
    const mouse = await read();
    precondition('the live page shows the stored reply with a code block, nothing hovering it', !!mouse && !mouse.hovered && !mouse.none, { mouse });
    check('control: with a mouse and no hover, a code block\'s Copy is at opacity 0', mouse?.opacity === '0', { mouse });

    await media(true);
    await away();
    const touch = await read();
    precondition('hover: none is emulated and nothing hovers the block', !!touch && touch.none && !touch.hovered, { touch });
    check('emulating hover: none and pointer: coarse, a stored reply\'s code block shows Copy at opacity 1 without hover', touch?.opacity === '1', { touch });
  } finally {
    await page.send('Emulation.setEmulatedMedia', { media: '', features: [] });
    await page.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    stub.rows = [];
  }
}
