// While a bot works, the working line shows that bot's own picture. Before, it was a grey square whoever worked. A
// recorded turn (traces/2026-11-09-long-answer.json, its line up for 8 s) is played on Gate B's stage, in turn for a
// made bot with no look, for the same bot given an orange heart, and for the Main Bot. Another bot picked while the line
// is up does not change it: the turn is still the first bot's. The motion is the same for all three and as it was
// (transcript.css, traces/2026-11-08-mark.json), in the same 20 px box, and the picture adds none of its own.
// The box is offsetWidth and the motion is read from the style, so the squash and the lean, always running, move neither.
const TRACE = '2026-11-09-long-answer';
const ORANGE = 'rgb(249, 103, 14)';
const MOTION = { mark: 'mark-in 0.34s cubic-bezier(0.34, 1.56, 0.64, 1) 0s 1', squash: 'squash 3.8s cubic-bezier(0.22, 1, 0.36, 1) 0.67s infinite', tilt: 'tilt 3.8s cubic-bezier(0.65, 0, 0.35, 1) 0.67s infinite' };

export async function workPicture({ check, precondition, ev, open, base, page, click, until, wait, windowFocus }) {
  const press = (sel) => ev((sel) => { const b = document.querySelector(sel); b?.click(); return !!b; }, sel);
  const middle = (sel) => ev((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
  const line = () => ev(() => {
    const tilt = document.querySelector('.working:not(.leaving) .work-tilt');
    if (!tilt) return null;
    const shape = tilt.querySelector('svg.face-looks'), dog = tilt.querySelector('.face-main svg.mark'), at = shape ?? dog;
    const motion = (sel) => { const s = getComputedStyle(document.querySelector(`.working ${sel}`)); return [s.animationName, s.animationDuration, s.animationTimingFunction, s.animationDelay, s.animationIterationCount].join(' '); };
    return {
      draws: shape ? `${shape.getAttribute('data-shape')} ${getComputedStyle(shape.querySelector('path')).fill}` : dog ? 'labrador' : 'square',
      eyes: getComputedStyle(tilt, '::before').content !== 'none' ? [getComputedStyle(tilt, '::before').width, getComputedStyle(tilt, '::before').height].join(' ') : null,
      ground: getComputedStyle(tilt).backgroundColor, face: getComputedStyle(document.documentElement).getPropertyValue('--face').trim(),
      box: [tilt.offsetWidth, tilt.offsetHeight], picture: at ? [Number(at.getAttribute('width')), Number(at.getAttribute('height'))] : null,
      motion: { mark: motion('.work-mark'), squash: motion('.work-squash'), tilt: motion('.work-tilt') },
      own: [...tilt.querySelectorAll('*')].filter((e) => getComputedStyle(e).animationName !== 'none' || getComputedStyle(e).transform !== 'none').length,
      header: document.querySelector('.bot-pill [role=heading]')?.textContent ?? null,
    };
  });
  const stage = async (main) => {
    await open(`${base}/gate-b/${TRACE}${main ? '?bot=main' : ''}`);
    await until(() => ev(() => document.querySelector('[data-gate-b]')?.dataset.gateB === 'ready'), 30000, 'the stage').catch(() => {});
    precondition(`the recorded turn's stage is ready${main ? ' in the Main Bot\'s conversation' : ''}`, await ev(() => document.querySelector('[data-gate-b]')?.dataset.gateB === 'ready'), { main });
  };
  const send = async () => {
    await ev(() => { const p = document.querySelector('[role=textbox][aria-label=Prompt]'); p.focus(); document.execCommand('insertText', false, 'a made-up line'); p.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true })); });
    await until(async () => !!(await line()), 15000, 'the working line').catch(() => {});
    return line();
  };
  const same = (l) => !!l && JSON.stringify(l.box) === '[20,20]' && JSON.stringify(l.motion) === JSON.stringify(MOTION) && l.own === 0 && (l.picture === null || JSON.stringify(l.picture) === '[20,20]');
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] }); // the motion is judged as recorded, whatever the machine asks for
  try {
    await windowFocus(true);
    await stage(false);
    const plain = await send();
    check('control: a made bot with no look works as the plain square with its eyes, in a 20 px box with the recorded motion', plain?.draws === 'square' && plain.eyes === '2px 4px' && plain.ground === 'rgb(108, 108, 108)' && same(plain), plain);

    await stage(false);
    await click(...(await middle('.who-face')));
    await until(() => ev(() => !!document.querySelector('.avatar-editor')), 5000, 'the editor').catch(() => {});
    const picked = [await press('.avatar-editor [aria-label="heart character shape"]'), await press('.avatar-editor [aria-label="Orange character color"]')];
    await click(...(await middle('.who-face'))); await wait(200);
    const heart = await send();
    check('given an orange heart, the bot works as that heart, with the same box and motion', picked.every(Boolean) && heart?.draws === `heart ${ORANGE}` && heart.eyes === null && heart.ground === 'rgba(0, 0, 0, 0)' && same(heart), { picked, heart });
    await press('.rail-main .rail-tile'); await wait(200);
    const other = await line();
    check('another bot picked while the line is up does not take it over: it is still the heart (control: the header shows the picked bot)', other?.draws === `heart ${ORANGE}` && !!heart && other.header !== heart.header, { heart: heart?.header, other });

    await stage(true);
    const main = await send();
    check('the Main Bot works as the Labrador, with the same box and motion', main?.draws === 'labrador' && main.ground === 'rgba(0, 0, 0, 0)' && same(main), main);
  } finally {
    await page.send('Emulation.setEmulatedMedia', { features: [] }).catch(() => {});
    await open(`${base}/gate/oracle-turn-1040`).catch(() => {}); // away from the stage: its streams end with the page
  }
}
