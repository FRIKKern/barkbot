// Hovering a bot's rail tile shows its chat preview with the bot's own face, as its tile draws it.
// Before, the card's face was always the plain grey square (a square of tips.tsx's own), so every bot's
// card looked the same however it was made. `name` is a made bot whose record the caller has set to
// a blue heart, with its page loaded fresh; its card's face is that heart in Blue, at 16. Control:
// `plain`, made with no looks, shows the plain tilted square its tile and pill draw (parts.tsx FacePicture).
const HEART = 'M18 31L6 19a7 7 0 0 1 12-9 7 7 0 0 1 12 9z';
const BLUE = 'rgb(24, 132, 252)';

export async function previewFace({ check, ev, mouse, wait, until, tileOf, name, plain }) {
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
  const away = async () => { const at = await ev(() => [innerWidth - 40, innerHeight / 2]); await mouse('mouseMoved', ...at); await wait(200); };
  const hoverOn = async (n) => {
    await away();
    const at = await tileOf(n);
    if (!at) return { tile: false };
    await mouse('mouseMoved', ...at);
    await until(async () => (await face())?.name === n, 8000, `${n}'s preview card`).catch(() => {});
    return { tile: true, card: await face() };
  };
  const made = await hoverOn(name);
  const l = made.card?.looks;
  check(`hovering ${name}'s tile, whose record holds a blue heart, shows a preview whose face is the heart shape in Blue at 16`, made.tile && made.card?.name === name && l?.shape === 'heart' && l.d === HEART && l.fill === BLUE && Math.round(l.size) === 16 && !made.card.plain, made);
  const bare = await hoverOn(plain);
  check(`control: ${plain}'s preview, made with no looks, shows the plain face`, bare.tile && bare.card?.name === plain && bare.card.looks === null && bare.card.plain, bare);
  await away();
}
