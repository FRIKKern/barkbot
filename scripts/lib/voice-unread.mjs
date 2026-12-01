// A bot's kept voice that cannot be read is said, not passed off as the person's picks. Before,
// loadVoice answered Helix 1.0x as if it were kept, with no word on the page. `bot` is a made bot
// ({name, id}); `stub` is the stand-in Barkpark (its prefs and failing reads).
// Control first: Aurora at 1.5x kept and read well shows on the card with no line. Then, with the
// read of barkbot.voice.<id> failing, the card reads Helix 1.0x and the page says the defaults are shown.
export async function voiceUnread({ check, precondition, ev, open, base, until, wait, stub, bot }) {
  const key = `barkbot.voice.${bot.id}`;
  const card = () => ev(() => document.querySelector('button[data-picker="voice-picker"] .pick-line')?.textContent?.trim() ?? null);
  const line = () => ev(() => document.querySelector('.chat-error')?.textContent ?? null);
  const load = async () => {
    await open(`${base}/?bot=${bot.id}`);
    await until(async () => (await ev((n) => document.querySelector('.bot-pill [role=heading]')?.textContent === n, bot.name)) && !!(await card()), 15000, `${bot.name}'s page`).catch(() => {});
    await wait(300);
  };

  stub.prefs.set(key, { voice: 'Aurora', speed: 1.5, language: 'Auto-detect' });
  await load();
  const good = { card: await card(), line: await line() };
  precondition('control: a good read shows the kept Aurora 1.5x and no voice-settings-not-read line', good.card === 'Aurora 1.5x' && !/voice settings could not be read/.test(good.line ?? ''), good);

  stub.fail.set(`GET ${key}`, 500);
  await load();
  await until(async () => /voice settings could not be read/.test((await line()) ?? ''), 5000, 'the not-read line').catch(() => {});
  const failed = { card: await card(), line: await line() };
  check(`with the read of ${bot.name}'s voice failing, the page says the defaults are shown and the card reads Helix 1.0x`, failed.card === 'Helix 1.0x' && /Your voice settings could not be read, so the defaults are shown/.test(failed.line ?? ''), failed);
  stub.fail.delete(`GET ${key}`);
  stub.prefs.delete(key);
}
