// Create new Bot opens on looks no bot in the rail has yet (NewBotDialog.tsx freshLooks): with Ada's
// record on hex and Blue and Bea's on cloud and Red, a fresh dialog on the live page opens with
// neither pair pressed, on blob and Black (the first free pair in the grid's order). Before, it always
// opened on hex and Blue, so every new bot was a blue hex. Control: the oracle scene
// /gate/oracle-new-bot-dialog still opens on its capture's pick (gate/transcripts.ts newBots:
// sparkle and Blue). The records are put back and the page opened again after, so no draft stays.
const SEL = '.dialog.new-bot';

export async function newBotFreshLooks({ check, precondition, ev, open, base, until, wait, click, key, stub, first, second }) {
  const look = () => ev((s) => {
    const root = document.querySelector(s);
    const label = (b) => b?.getAttribute('aria-label') ?? null;
    const on = (sel) => label([...(root?.querySelectorAll(sel) ?? [])].find((b) => b.getAttribute('aria-pressed') === 'true'));
    return { open: !!root, shapes: root?.querySelectorAll('.shape-btn').length ?? 0, shape: on('.shape-btn'), colour: on('.swatch') };
  }, SEL);
  const kept = [first, second].map((id) => stub.prefs.get(`barkbot.bot.${id}`));
  stub.prefs.set(`barkbot.bot.${first}`, { ...kept[0], shape: 'hex', colour: 'Blue' });
  stub.prefs.set(`barkbot.bot.${second}`, { ...kept[1], shape: 'cloud', colour: 'Red' });
  try {
    await open(`${base}/?bot=${first}`);
    await until(async () => (await ev(() => !!document.querySelector('button[aria-label="New Bot"]'))), 15000, 'the New Bot button').catch(() => {});
    await wait(300);
    const at = await ev(() => { const r = document.querySelector('button[aria-label="New Bot"]')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
    if (at) await click(...at);
    await until(async () => (await look()).shapes === 13, 5000, 'the New Bot dialog').catch(() => {});
    const fresh = await look();
    precondition('Create new Bot is open on the live page with a shape and a colour pressed', fresh.open && !!fresh.shape && !!fresh.colour, fresh);
    const pair = `${fresh.shape} / ${fresh.colour}`;
    check("with the stand-in's bots on hex Blue and cloud Red, a fresh Create new Bot opens with neither pair pressed, on blob and Black",
      pair !== 'hex character shape / Blue character color' && pair !== 'cloud character shape / Red character color'
        && fresh.shape === 'blob character shape' && fresh.colour === 'Black character color', fresh);
    await key('Escape'); await wait(200);
  } finally {
    [first, second].forEach((id, i) => (kept[i] === undefined ? stub.prefs.delete(`barkbot.bot.${id}`) : stub.prefs.set(`barkbot.bot.${id}`, kept[i])));
  }

  await open(`${base}/gate/oracle-new-bot-dialog`);
  const scene = () => ev(() => {
    const root = document.querySelector(".overlay[data-overlay='new-bot-dialog']");
    const label = (b) => b?.getAttribute('aria-label') ?? null;
    const on = (sel) => label([...(root?.querySelectorAll(sel) ?? [])].find((b) => b.getAttribute('aria-pressed') === 'true'));
    return { shapes: root?.querySelectorAll('.shape-btn').length ?? 0, shape: on('.shape-btn'), colour: on('.swatch') };
  });
  await until(async () => (await scene()).shapes === 13, 15000, 'the gate scene').catch(() => {});
  const gate = await scene();
  check("control: the new-bot-dialog gate scene still opens on its capture's sparkle and Blue", gate.shape === 'sparkle character shape' && gate.colour === 'Blue character color', gate);
  await open(`${base}/?bot=${first}`);
}
