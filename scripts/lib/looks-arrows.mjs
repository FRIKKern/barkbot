// Arrow keys walk the character shapes and colours (NewBotDialog.tsx CharacterLooks, shared by the
// avatar editor): in Create new Bot with hex picked, Left picks star (the shape before it in reading
// order), moves the focus there, and the preview draws star; Up from star picks flower, the shape a
// row above; in the colour group on Blue, Right picks Violet. Only the picked shape and the picked
// colour are Tab stops. Control: arrows in the name field pick nothing.
// The page is the oracle scene /gate/oracle-new-bot-dialog. It opens on its capture's pick
// (gate/transcripts.ts newBots: sparkle and Blue since the #357 recapture), so hex is clicked first
// and the walk starts from hex and Blue whatever the capture shows.
const SEL = ".overlay[data-overlay='new-bot-dialog']";

export async function looksArrows({ check, precondition, ev, open, base, until, key, wait }) {
  const look = () => ev((s) => {
    const root = document.querySelector(s);
    const f = document.activeElement;
    const label = (b) => b?.getAttribute('aria-label') ?? null;
    const shapes = [...(root?.querySelectorAll('.shape-btn') ?? [])];
    const swatches = [...(root?.querySelectorAll('.swatch') ?? [])];
    const picked = shapes.find((b) => b.getAttribute('aria-pressed') === 'true');
    return {
      shapes: shapes.length,
      swatches: swatches.length,
      shape: label(picked),
      colour: label(swatches.find((b) => b.getAttribute('aria-pressed') === 'true')),
      focus: label(f),
      stops: [...shapes, ...swatches].filter((b) => b.tabIndex === 0).map(label),
      preview: root?.querySelector('.new-bot-preview path')?.getAttribute('d') ?? null,
      pickedPath: picked?.querySelector('path')?.getAttribute('d') ?? null,
    };
  }, SEL);
  const focus = (label) => ev(([s, l]) => document.querySelector(s)?.querySelector(`[aria-label="${l}"]`)?.focus(), [SEL, label]);

  await open(`${base}/gate/oracle-new-bot-dialog`);
  await until(async () => (await look()).shapes === 13, 15000, 'Create new Bot').catch(() => {});
  await wait(300);
  await ev(([s, l]) => document.querySelector(s)?.querySelector(`[aria-label="${l}"]`)?.click(), [SEL, 'hex character shape']);
  await wait(200);
  await focus('hex character shape');
  const start = await look();
  precondition('Create new Bot is up on hex and Blue with the focus on hex', start.shapes === 13 && start.swatches === 11
    && start.shape === 'hex character shape' && start.colour === 'Blue character color' && start.focus === 'hex character shape', start);
  check('only the picked shape and the picked colour are Tab stops', JSON.stringify(start.stops) === JSON.stringify(['hex character shape', 'Blue character color']), start);

  await key('ArrowLeft'); await wait(200);
  const left = await look();
  check('with hex picked, Left picks star, focuses it, and the preview draws star',
    left.shape === 'star character shape' && left.focus === 'star character shape' && !!left.preview && left.preview === left.pickedPath, left);

  await key('ArrowUp'); await wait(200);
  const up = await look();
  check('Up from star picks flower, the shape a row above', up.shape === 'flower character shape' && up.focus === 'flower character shape', up);

  await focus('Blue character color');
  await key('ArrowRight'); await wait(200);
  const right = await look();
  check('in the colour group on Blue, Right picks Violet and focuses it, and the shape stays',
    right.colour === 'Violet character color' && right.focus === 'Violet character color' && right.shape === 'flower character shape', right);

  await focus('Bot name');
  await key('ArrowLeft'); await key('ArrowDown'); await wait(200);
  const name = await look();
  check('control: the name field ignores arrows (the shape and colour stay, the focus stays on the name)',
    name.focus === 'Bot name' && name.shape === 'flower character shape' && name.colour === 'Violet character color', name);
}
