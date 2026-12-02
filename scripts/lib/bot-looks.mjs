// Each bot shows the shape and colour it was made with in Create new Bot. Before, loadChat gave the
// page only {id, name, main}, so every face was the same grey stand-in though the bot's record kept
// its looks. `id`/`name` is a made bot whose record the caller has set to a blue heart; the page is
// loaded fresh on it (a reload), and its rail tile, header pill and details avatar each draw a
// heart filled with Blue's swatch rgb. Control: the Main Bot's tile keeps its own face, and `plain`,
// a bot made with no looks, keeps today's grey tilted square.
const HEART = 'M18 31L6 19a7 7 0 0 1 12-9 7 7 0 0 1 12 9z';
const BLUE = 'rgb(24, 132, 252)';

export async function botLooks({ check, precondition, ev, open, base, until, wait, id, name, mainName, plain }) {
  await open(`${base}/?bot=${id}`);
  await until(async () => (await ev((n) => document.querySelector('.bot-pill [role=heading]')?.textContent === n, name)), 15000, `${name}'s page`).catch(() => {});
  await wait(300);
  const seen = await ev(({ name, mainName, plain }) => {
    const tile = (n) => [...document.querySelectorAll('.rail .rail-tile')].find((t) => t.getAttribute('aria-label').split(', ')[0] === n);
    const looks = (el) => {
      const svg = el?.querySelector('svg.face-looks');
      const path = svg?.querySelector('path');
      return svg ? { shape: svg.getAttribute('data-shape'), d: path?.getAttribute('d') ?? null, fill: path ? getComputedStyle(path).fill : null } : null;
    };
    return {
      header: document.querySelector('.bot-pill [role=heading]')?.textContent ?? null,
      tile: looks(tile(name)),
      pill: looks(document.querySelector('.bot-pill')),
      avatar: looks(document.querySelector('.who-face')),
      main: { looks: looks(tile(mainName)), face: !!tile(mainName)?.querySelector('.face-main') },
      plain: { looks: looks(tile(plain)), face: !!tile(plain)?.querySelector('span.face'), bg: tile(plain)?.querySelector('span.face') ? getComputedStyle(tile(plain).querySelector('span.face')).backgroundColor : null },
    };
  }, { name, mainName, plain });
  precondition(`${name}'s page is open after a reload`, seen.header === name, seen);
  const heart = (x) => x?.shape === 'heart' && x.d === HEART && x.fill === BLUE;
  check(`a bot made as a blue heart shows a blue heart on its tile, pill and avatar after a reload`, heart(seen.tile) && heart(seen.pill) && heart(seen.avatar), seen);
  check(`control: the Main Bot keeps the default face, and ${plain}, made with no looks, keeps today's grey face`, seen.main.looks === null && seen.main.face && seen.plain.looks === null && seen.plain.face && seen.plain.bg === 'rgb(108, 108, 108)', seen);
}
