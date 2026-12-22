// The 13 shapes in the New Bot dialog and the avatar editor are drawn in the picked colour (Grok 1.11.1: violet with
// Violet picked, grey with Gray), with the eyes that go on it. Before, they were white whatever was picked. The picked
// shape has a thin ring that follows its outline, 3 px out, no ground of its own; before, a whole square was lit.
// Control: the dot that is picked, and the large preview, say the same colour. The ring's contrast: contrast.test.mjs.
const DIALOG = '.dialog.new-bot', EDITOR = '.avatar-editor';
const RED = 'rgb(252, 44, 62)', VIOLET = 'rgb(144, 90, 251)', GREY = 'rgb(119, 119, 119)';

export async function shapeGrid({ check, precondition, ev, open, base, until, live, key, mouse, stub, id, name }) {
  const pref = `barkbot.bot.${id}`, kept = stub.prefs.get(pref);
  const { shapes } = await import('../../app/src/components/overlays/data.ts');
  const look = (root) => ev((q) => {
    const el = document.querySelector(q);
    if (!el) return null;
    const svgs = [...el.querySelectorAll('.shape-btn svg.shape')], on = el.querySelector('.shape-on'), picked = el.querySelector('.shape-btn[aria-pressed=true]');
    const mask = on ? getComputedStyle(on).maskImage : '';
    return {
      n: svgs.length, fills: [...new Set(svgs.map((s) => getComputedStyle(s.querySelector('path')).fill))], eyes: [...new Set(svgs.map((s) => getComputedStyle(s.querySelector('.eyes')).fill))],
      dot: el.querySelector('.swatch[aria-pressed=true]')?.getAttribute('aria-label').split(' ')[0] ?? null, large: el.querySelector('.new-bot-preview svg.shape path') ? getComputedStyle(el.querySelector('.new-bot-preview svg.shape path')).fill : null,
      shape: picked?.getAttribute('aria-label').split(' ')[0] ?? null, rings: el.querySelectorAll('.shape-on').length, ring: on ? { mask: decodeURIComponent(mask), inPicked: picked?.contains(on) ?? false, box: [on.offsetWidth, on.offsetHeight], ground: getComputedStyle(on).backgroundColor } : null,
    };
  }, root);
  const pick = async (root, label) => {
    await ev(([q, l]) => document.querySelector(`${q} [aria-label="${l}"]`).click(), [root, label]);
    await until(() => ev(([q, l]) => document.querySelector(`${q} [aria-label="${l}"]`)?.getAttribute('aria-pressed') === 'true', [root, label]), 3000, label).catch(() => {});
    return look(root);
  };
  const all = (l, fill) => !!l && l.n === 13 && JSON.stringify(l.fills) === JSON.stringify([fill]) && l.eyes.length === 1;
  const ringed = (l) => !!l?.ring && l.rings === 1 && l.ring.inPicked && l.ring.mask.includes(shapes[l.shape]) && l.ring.box.join() === (['sparkle', 'star'].includes(l.shape) ? '48,48' : '44,44');
  const dialog = async () => {
    await ev(() => document.querySelector('button[aria-label="New Bot"]:not(.rail-tile)').click());
    await until(async () => (await look(DIALOG))?.n === 13, 5000, 'the New Bot dialog').catch(() => {});
    return look(DIALOG);
  };
  try {
    stub.prefs.set(pref, { ...kept, shape: 'square', colour: 'Gray' });
    await open(`${base}/?bot=${id}`);
    await until(async () => (await live()).header === name, 15000, `${name}'s page`).catch(() => {});
    precondition(`${name}'s page is open`, (await live()).header === name, await live());

    const first = await dialog();
    precondition('the New Bot dialog shows its 13 shapes', first?.n === 13, first);
    const red = await pick(DIALOG, 'Red character color'), violet = await pick(DIALOG, 'Violet character color');
    check('New Bot: with Red picked all 13 shapes are red, then with Violet violet, as the picked dot and the large preview', all(red, RED) && red.dot === 'Red' && red.large === RED && all(violet, VIOLET) && violet.dot === 'Violet' && violet.large === VIOLET, { red, violet });
    const black = await pick(DIALOG, 'Black character color');
    check('Black turns the eyes on all 13 with it (control: on Violet they are dark)', all(black, black.large) && black.eyes[0] !== black.fills[0] && all(violet, VIOLET) && violet.eyes[0] === 'rgb(8, 8, 8)', { black, violet });
    // The two yellows, by the names a screen reader hears; the first keeps the word saved bots hold.
    const amber = await pick(DIALOG, 'Amber character color'), yellow = await pick(DIALOG, 'Yellow character color');
    check('Amber is the orange-yellow it always was, and Yellow the clear one of 1.11.1', all(amber, 'rgb(246, 148, 18)') && all(yellow, 'rgb(255, 212, 0)'), { amber, yellow });
    const star = await pick(DIALOG, 'star character shape'), heart = await pick(DIALOG, 'heart character shape');
    check('the picked shape alone has a ring, and it follows that shape\'s own outline', ringed(star) && star.shape === 'star' && ringed(heart) && heart.shape === 'heart' && star.ring.mask !== heart.ring.mask, { star: star.ring, heart: heart.ring });
    await pick(DIALOG, 'Red character color');
    await key('Escape');
    await until(async () => !(await look(DIALOG)), 3000, 'the dialog to close').catch(() => {});
    const closed = await look(DIALOG), again = await dialog();
    check('closed and opened again, the grid is in the colour whose dot is picked', closed === null && again?.dot === 'Red' && all(again, RED) && again.shape === 'heart' && ringed(again), { closed, again });
    await key('Escape');
    await until(async () => !(await look(DIALOG)), 3000, 'the dialog to close').catch(() => {});

    await ev(() => document.querySelector('.who-face').click());
    await until(async () => (await look(EDITOR))?.n === 13, 5000, 'the avatar editor').catch(() => {});
    const grey = await look(EDITOR), then = await pick(EDITOR, 'Violet character color');
    check(`the avatar editor of a grey bot shows 13 grey shapes, and violet ones with Violet picked`, all(grey, GREY) && grey.dot === 'Gray' && ringed(grey) && grey.shape === 'square' && all(then, VIOLET) && then.dot === 'Violet', { grey, then });
    await until(() => stub.prefs.get(pref)?.colour === 'Violet', 5000, 'the pick to be saved').catch(() => {}); // so that it does not land after the record is put back
  } finally {
    if (await look(EDITOR).catch(() => null)) await key('Escape').catch(() => {}); // the avatar editor, still open
    if (kept === undefined) stub.prefs.delete(pref); else stub.prefs.set(pref, kept);
    await mouse('mouseMoved', 1, 1).catch(() => {});
  }
}
