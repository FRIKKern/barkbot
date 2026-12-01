// Create new Bot opens on looks no bot in the rail has (NewBotDialog.tsx freshLooks), so a new bot is
// told apart at a glance. Before, every fresh open was hex and Blue. Read on the live page with Ada on
// hex Blue and Bea on cloud Red; control: the gate scene still opens on its capture's pick.
export async function newBotFreshLooks({ check, precondition, ev, open, base, until, wait, click, key, stub, first, second }) {
  const keyOf = (id) => `barkbot.bot.${id}`;
  const kept = [stub.prefs.get(keyOf(first)), stub.prefs.get(keyOf(second))];
  stub.prefs.set(keyOf(first), { ...kept[0], shape: 'hex', colour: 'Blue' });
  stub.prefs.set(keyOf(second), { ...kept[1], shape: 'cloud', colour: 'Red' });
  const looks = () => ev(() => ({
    open: !!document.querySelector('.dialog.new-bot'),
    name: document.querySelector('.new-bot-name')?.value ?? null,
    shape: document.querySelector('.dialog.new-bot .shape-btn[aria-pressed="true"]')?.getAttribute('aria-label') ?? null,
    colour: document.querySelector('.dialog.new-bot .swatch[aria-pressed="true"]')?.getAttribute('aria-label') ?? null,
  }));
  await open(`${base}/?bot=${first}`);
  await until(async () => !!(await ev(() => document.querySelector('button[aria-label="New Bot"]'))), 15000, 'the New Bot button').catch(() => {});
  await wait(300);
  const at = await ev(() => { const r = document.querySelector('button[aria-label="New Bot"]')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  if (at) await click(...at);
  await until(async () => (await looks()).open, 5000, 'the New Bot dialog').catch(() => {});
  const fresh = await looks();
  precondition('a fresh Create new Bot is open on the live page, empty, with a shape and a colour pressed', fresh.open && fresh.name === '' && !!fresh.shape && !!fresh.colour, fresh);
  const pair = `${fresh.shape} ${fresh.colour}`;
  check('with the stand-in\'s bots on hex Blue and cloud Red, a fresh Create new Bot opens with neither pair pressed',
    pair !== 'hex character shape Blue character color' && pair !== 'cloud character shape Red character color', fresh);
  await key('Escape'); await wait(200);
  stub.prefs.set(keyOf(first), kept[0]); stub.prefs.set(keyOf(second), kept[1]);

  const want = await ev(async () => (await import('/src/gate/transcripts.ts')).newBots['oracle-new-bot-dialog']);
  await open(`${base}/gate/oracle-new-bot-dialog`);
  await until(async () => (await looks()).open, 15000, 'the gate scene of Create new Bot').catch(() => {});
  await wait(300);
  const gate = await looks();
  check('control: the new-bot-dialog gate scene still opens on its capture\'s shape and colour',
    !!want && gate.shape === `${want.shape} character shape` && gate.colour === `${want.colour} character color`, { want, gate });
  await open(`${base}/?bot=${first}`);
}
