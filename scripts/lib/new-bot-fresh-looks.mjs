// Create new Bot opens on looks no bot in the rail has (app/src/components/overlays/NewBotDialog.tsx
// freshLooks): with Ada a hex in Blue and Bea a cloud in Red, a fresh open presses neither pair.
// Before, every fresh open was hex and Blue, so a rail of bots made in a hurry was a column of
// identical tiles. Control: the oracle scene /gate/oracle-new-bot-dialog still opens on its capture's
// pick (gate/transcripts.ts newBots), whatever the rail holds. The records are put back after.
export async function newBotFreshLooks({ check, precondition, ev, open, base, until, wait, click, key, stub, first, second }) {
  const pressed = () => ev(() => ({
    open: !!document.querySelector('.dialog.new-bot'),
    name: document.querySelector('.new-bot-name')?.value ?? null,
    shape: document.querySelector('.dialog.new-bot .shape-btn[aria-pressed="true"]')?.getAttribute('aria-label') ?? null,
    colour: document.querySelector('.dialog.new-bot .swatch[aria-pressed="true"]')?.getAttribute('aria-label') ?? null,
  }));
  const tiles = () => ev(() => Object.fromEntries([...document.querySelectorAll('.rail .rail-tile')].map((t) => [t.getAttribute('aria-label').split(', ')[0], t.querySelector('svg.face-looks')?.getAttribute('data-shape') ?? null])));
  const kept = [first, second].map((b) => stub.prefs.get(`barkbot.bot.${b.id}`));
  stub.prefs.set(`barkbot.bot.${first.id}`, { ...kept[0], shape: 'hex', colour: 'Blue' });
  stub.prefs.set(`barkbot.bot.${second.id}`, { ...kept[1], shape: 'cloud', colour: 'Red' });

  await open(`${base}/?bot=${second.id}`);
  await until(async () => { const t = await tiles(); return t[first.name] === 'hex' && t[second.name] === 'cloud'; }, 15000, 'the rail with a hex and a cloud').catch(() => {});
  await until(async () => (await ev(() => !!document.querySelector('button[aria-label="New Bot"]'))), 15000, 'the New Bot button').catch(() => {});
  await wait(300);
  const rail = await tiles();
  const at = await ev(() => { const r = document.querySelector('button[aria-label="New Bot"]')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  if (at) await click(...at);
  await until(async () => (await pressed()).open, 5000, 'the New Bot dialog').catch(() => {});
  const fresh = await pressed();
  precondition(`the rail draws ${first.name} as a hex and ${second.name} as a cloud, and a fresh Create new Bot is open with no name`, rail[first.name] === 'hex' && rail[second.name] === 'cloud' && fresh.open && fresh.name === '', { rail, fresh });
  const pair = `${fresh.shape} ${fresh.colour}`;
  check(`with ${first.name} on hex Blue and ${second.name} on cloud Red, a fresh Create new Bot opens with a shape and a colour pressed, and neither pair`,
    !!fresh.shape && !!fresh.colour && pair !== 'hex character shape Blue character color' && pair !== 'cloud character shape Red character color', { fresh, rail });
  await key('Escape'); await wait(200);

  await open(`${base}/gate/oracle-new-bot-dialog`);
  await until(async () => (await ev(() => document.querySelectorAll('.dialog.new-bot .shape-btn').length)) === 13, 15000, 'the oracle Create new Bot').catch(() => {});
  await wait(300);
  const gate = await pressed();
  check('control: the oracle scene new-bot-dialog still opens on its capture\'s pick, sparkle and Blue',
    gate.open && gate.shape === 'sparkle character shape' && gate.colour === 'Blue character color', gate);

  [first, second].forEach((b, i) => stub.prefs.set(`barkbot.bot.${b.id}`, kept[i]));
  await open(`${base}/?bot=${second.id}`);
}
