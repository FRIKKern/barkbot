// A new bot starts on the voice, speed and language last picked on any bot. Before, every bot with
// no pick of its own read Helix 1.0x Auto-detect. Each pick is also set on barkbot.voice.default,
// and a bot's field with no valid pick of its own reads the default's (app/src/chat/voice.ts).
// `first`/`second` are two made bots ({name, id}); the second, with nothing kept, is as a new bot.
// Control first: nothing kept, the second reads Helix 1.0x. Pick Luna at 1.3x on the first: the
// second opens on Luna 1.3x. Pick Eve on the second: it reads Eve 1.3x and the first keeps Luna
// 1.3x, and still does once the default moves. Last, a default holding junk, or one that cannot be
// read, shows Helix 1.0x.
export async function voiceDefault({ check, precondition, ev, open, base, until, wait, page, stub, first, second }) {
  const DEFAULT = 'barkbot.voice.default';
  const keyOf = (b) => `barkbot.voice.${b.id}`;
  const card = () => ev(() => document.querySelector('button[data-picker="voice-picker"] .pick-line')?.textContent?.trim() ?? null);
  const load = async (b) => {
    await open(`${base}/?bot=${b.id}`);
    await until(async () => (await ev((n) => document.querySelector('.bot-pill [role=heading]')?.textContent === n, b.name)) && !!(await card()), 15000, `${b.name}'s page`).catch(() => {});
    await wait(300);
  };
  const openDialog = async () => {
    await ev(() => document.querySelector('button[data-picker="voice-picker"]')?.click());
    await until(() => ev(() => !!document.querySelector('[role=dialog][aria-label=Voice]')), 5000, 'the Voice dialog').catch(() => {});
  };
  const pick = (name) => ev((n) => [...document.querySelectorAll('[role=radio]')].find((r) => r.querySelector('.voice-name')?.textContent === n)?.click(), name);
  const press = async (key, code, windowsVirtualKeyCode) => {
    for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode });
    await wait(60);
  };
  const close = () => press('Escape', 'Escape', 27);

  stub.prefs.delete(keyOf(first)); stub.prefs.delete(keyOf(second)); stub.prefs.delete(DEFAULT);
  await load(second);
  const fresh = await card();
  precondition(`control: with nothing kept ${second.name}'s card reads Helix 1.0x`, fresh === 'Helix 1.0x', { fresh });

  await load(first);
  await openDialog();
  await pick('Luna');
  await wait(200);
  await ev(() => document.querySelector('input[type=range][aria-label=Speed]')?.focus());
  for (let i = 0; i < 3; i++) await press('ArrowRight', 'ArrowRight', 39);
  await close();
  await until(() => stub.prefs.get(DEFAULT)?.voice === 'Luna' && stub.prefs.get(DEFAULT)?.speed === 1.3 && stub.prefs.get(keyOf(first))?.speed === 1.3, 5000, 'the voice saves').catch(() => {});
  await wait(300);
  await load(second);
  const made = { card: await card(), own: stub.prefs.get(keyOf(second)) ?? null, usual: stub.prefs.get(DEFAULT) ?? null };
  check(`pick Luna at 1.3x on ${first.name}: ${second.name}, with no pick of its own, opens with Luna 1.3x on its Voice chat card`, made.card === 'Luna 1.3x' && made.own === null, made);

  await openDialog();
  await pick('Eve');
  await close();
  await until(() => stub.prefs.get(keyOf(second))?.voice === 'Eve', 5000, 'the voice save').catch(() => {});
  await wait(300);
  await load(second);
  const secondAfter = await card();
  await load(first);
  const firstAfter = await card();
  check(`a pick on ${second.name} stays ${second.name}'s (Eve 1.3x) while ${first.name} keeps its own Luna 1.3x`, secondAfter === 'Eve 1.3x' && firstAfter === 'Luna 1.3x', { secondAfter, firstAfter, kept: stub.prefs.get(keyOf(first)) });
  // The pick kept all three as the bot's own: a default moved by a later pick elsewhere (Luna 1.0x) leaves it.
  stub.prefs.set(DEFAULT, { voice: 'Luna', speed: 1, language: 'Auto-detect' });
  await load(second);
  const moved = { card: await card(), own: stub.prefs.get(keyOf(second)) ?? null };
  check(`after a pick on ${second.name}, a default moved to Luna 1.0x leaves its card on Eve 1.3x (its pick kept the speed and language it showed)`, moved.card === 'Eve 1.3x', moved);

  stub.prefs.delete(keyOf(second));
  stub.prefs.set(DEFAULT, { voice: 'Nobody', speed: 9, language: 'Klingon' });
  await load(second);
  const junk = await card();
  stub.prefs.delete(DEFAULT);
  stub.fail.set(`GET ${DEFAULT}`, 500);
  await load(second);
  const unread = await card();
  stub.fail.delete(`GET ${DEFAULT}`);
  check('a default pref holding junk, or one that cannot be read, shows Helix 1.0x', junk === 'Helix 1.0x' && unread === 'Helix 1.0x', { junk, unread });

  stub.prefs.delete(keyOf(first)); stub.prefs.delete(keyOf(second)); stub.prefs.delete(DEFAULT);
}
