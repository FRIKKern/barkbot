// Hovering a bot's rail tile shows its chat preview with the bot's own face, as its tile draws it.
// Before, the card's face was always the plain grey square (a square of tips.tsx's own), so every bot's
// card looked the same however it was made. `id`/`name` is a made bot whose record the caller has set to
// a blue heart; its card's face is that heart in Blue, at 16. Control: `plain`, made with no looks, shows
// the plain tilted square its tile and pill draw (parts.tsx FacePicture).
// The rule loads the bot's page itself. It used to stand on the page the rule before it left: with bot-looks not
// asked for that was tile-menu-scroll's, fourteen bots and this one's tile below the foot of the window, so the
// pointer never came to it and no card could show. Now a tile the pointer cannot stand on is said as that.
const HEART = 'M18 31L6 19a7 7 0 0 1 12-9 7 7 0 0 1 12 9z';
const BLUE = 'rgb(24, 132, 252)';

export async function previewFace({ check, precondition, ev, open, base, mouse, wait, until, tileOf, id, name, plain }) {
  const face = () => ev(() => {
    const c = document.querySelector('.preview');
    if (!c) return null;
    const svg = c.querySelector('.preview-head svg.face-looks'), path = svg?.querySelector('path'), sq = c.querySelector('.preview-head svg.face-picture:not(.face-looks) rect');
    return {
      name: c.querySelector('.preview-name')?.textContent ?? null,
      looks: svg ? { shape: svg.getAttribute('data-shape'), d: path?.getAttribute('d') ?? null, fill: path ? getComputedStyle(path).fill : null, size: svg.getBoundingClientRect().width } : null,
      plain: !!sq,
    };
  });
  // Whose tile lies at a point, and whether the window has the focus: without either the app shows no card, rightly (tips.tsx).
  const under = (at) => ev((at) => ({ tile: (at && document.elementFromPoint(...at)?.closest('.rail-tile')?.getAttribute('aria-label')?.split(', ')[0]) ?? null, focus: document.hasFocus(), window: [innerWidth, innerHeight] }), at);
  const away = async () => { const at = await ev(() => [innerWidth - 40, innerHeight / 2]); await mouse('mouseMoved', ...at); await wait(200); };
  const hoverOn = async (n) => {
    await away();
    const at = await tileOf(n), seen = await under(at);
    precondition(`the pointer can come to ${n}'s tile, and the window has the focus`, seen.tile === n && seen.focus, { at, ...seen });
    await mouse('mouseMoved', ...at);
    await until(async () => (await face())?.name === n, 8000, `${n}'s preview card`).catch(() => {});
    return { card: await face(), at, ...(await under(at)) };
  };
  await open(`${base}/?bot=${id}`);
  await until(async () => (await ev(() => document.querySelector('.bot-pill [role=heading]')?.textContent)) === name && !!(await tileOf(name)) && !!(await tileOf(plain)), 15000, `${name}'s page with both tiles`).catch(() => {});
  await wait(300);
  const made = await hoverOn(name);
  const l = made.card?.looks;
  check(`hovering ${name}'s tile, whose record holds a blue heart, shows a preview whose face is the heart shape in Blue at 16`, made.card?.name === name && l?.shape === 'heart' && l.d === HEART && l.fill === BLUE && Math.round(l.size) === 16 && !made.card.plain, made);
  const bare = await hoverOn(plain);
  check(`control: ${plain}'s preview, made with no looks, shows the plain face`, bare.card?.name === plain && bare.card.looks === null && bare.card.plain, bare);
  await away();
}
