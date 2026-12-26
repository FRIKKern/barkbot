// On a screen whose main pointer cannot hover (a phone, an iPad, a touch-only laptop) a reply's code
// block shows its Copy button at all times (transcript.css, @media (hover: none)), so a tap finds it.
// At 390 px the Copy target sits above the code and has AA contrast in both themes.
// Control: with a mouse and no hover or focus on the block, Copy stays at opacity 0, as on the desktop.
// Contrast and size need no mouse and no finger, so they are measured first on every machine. Only then does a machine with
// no mouse (a rented Linux one says hover: none of its own) stop the rule, still as a red.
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
    const box = b.closest('.code-box');
    const toolbar = b.closest('.code-toolbar');
    const style = getComputedStyle(b);
    const r = b.getBoundingClientRect();
    const pre = box.querySelector('pre');
    const status = box.querySelector('.code-status');
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return {
      none: matchMedia('(hover: none)').matches,
      opacity: style.opacity,
      hovered: box.matches(':hover, :focus-within'),
      width: innerWidth,
      inView: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
      target: [r.width, r.height],
      hit: b.contains(hit),
      above: r.bottom <= pre.getBoundingClientRect().top,
      scrolls: pre.scrollWidth > pre.clientWidth,
      ink: style.color,
      fill: style.backgroundColor,
      border: style.borderTopStyle === 'solid' && parseFloat(style.borderTopWidth) >= 1 ? style.borderTopColor : null,
      ground: toolbar ? getComputedStyle(toolbar).backgroundColor : null,
      statusInk: status ? getComputedStyle(status).color : null,
    };
  });
  // Off the block: the mouse in the far corner and nothing holding focus.
  const away = async () => {
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
    await ev(() => document.activeElement?.blur?.());
    await wait(150);
  };
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'show me' },
    { seq: 2, role: 'assistant', source_markdown: ['Here:', '', '```', `const a = '${'x'.repeat(300)}'`, '```'].join('\n') },
  ];
  try {
    await media(false);
    await open(`${base}/`);
    await until(async () => !!(await read()), 30000, 'the stored reply with a code block').catch(() => {});
    await away();
    const mouse = await read();
    precondition('the live page shows the stored reply with a code block', !!mouse, { mouse });
    // Where this cannot be measured, the preconditions at the end say so.
    if (!mouse.none && !mouse.hovered) check('control: with a mouse and no hover, a code block\'s Copy is at opacity 0', mouse.opacity === '0', { mouse });

    await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 800, deviceScaleFactor: 0, mobile: false });
    await media(true);
    await ev(() => document.querySelector('.code-box')?.scrollIntoView({ block: 'center' }));
    await away();
    const touch = await read();
    check('at 390 px Copy is at least 24 by 24 and stands above the code', !!touch && touch.width === 390 && touch.above && touch.target.every((n) => n >= 24), { touch });

    const before = await ev(() => document.documentElement.getAttribute('data-theme'));
    try {
      for (const theme of ['dark', 'light']) {
        await ev((t) => document.documentElement.setAttribute('data-theme', t), theme);
        const { ink, fill, border, ground, statusInk } = await read() ?? {};
        const ratios = ground && statusInk && border ? copyContrast({ ink, fill, border, ground, statusInk }) : null;
        check(`in ${theme} mode Copy and its feedback reach 4.5:1, and its border reaches 3:1 against the toolbar`,
          !!ratios && ratios.text >= 4.5 && ratios.status >= 4.5 && ratios.border >= 3, ratios);
      }
    } finally {
      await ev((t) => t === null ? document.documentElement.removeAttribute('data-theme') : document.documentElement.setAttribute('data-theme', t), before);
    }

    precondition('hover: none is emulated and nothing hovers the block', !!touch && touch.none && !touch.hovered, { touch });
    check('at 390 px on touch, Copy is visible and hittable above the long code line, which still scrolls sideways',
      touch.width === 390 && touch.opacity === '1' && touch.inView && touch.hit && touch.above && touch.scrolls
        && touch.target.every((n) => n >= 24), { touch });

    precondition('nothing hovers the code block or holds focus in it when the mouse is away (contrast and size are measured above)', !mouse.hovered, { mouse });
    precondition('this machine has no mouse: its browser says hover: none before any touch is emulated, so Copy hidden at rest cannot be seen here. That is the machine, not the app; contrast and size are measured above', !mouse.none, { mouse });
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
    await page.send('Emulation.setEmulatedMedia', { media: '', features: [] });
    await page.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    stub.rows = [];
  }
}

// Computed CSS rgb()/rgba() values. The toolbar ground is opaque; the button fill can be translucent.
function copyContrast({ ink, fill, border, ground, statusInk }) {
  const channels = (value) => value.match(/[\d.]+/g).map(Number);
  const rgb = (value, bg) => {
    const [r, g, b, a = 1] = channels(value);
    return [r, g, b].map((channel, i) => a * channel + (1 - a) * bg[i]);
  };
  const luminance = (color) => color.reduce((sum, channel, i) => {
    const c = channel / 255;
    return sum + [0.2126, 0.7152, 0.0722][i] * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  }, 0);
  const ratio = (a, b) => {
    const [y1, y2] = [luminance(a) + 0.05, luminance(b) + 0.05];
    return Math.max(y1, y2) / Math.min(y1, y2);
  };
  const toolbar = channels(ground).slice(0, 3);
  const button = rgb(fill, toolbar);
  return { text: ratio(rgb(ink, button), button), status: ratio(rgb(statusInk, toolbar), toolbar), border: ratio(rgb(border, button), toolbar) };
}
