// A bot's Voice chat picks are kept for that bot. Before, every load showed Helix 1.0x and
// Auto-detect whatever was picked. `first`/`second` are two made bots ({name, id}) with no voice
// kept; `stub` is the stand-in Barkpark (its prefs, writes and failing writes).
// Control first: both cards read Helix 1.0x. Then Eve at 1.5x is picked on the first bot: its
// writes go to its own barkbot.voice.<id> and the account default only, and with the default
// cleared a reload reads Eve 1.5x and the second bot still Helix 1.0x (voice-default.mjs holds the
// default). Last, a pick whose save fails puts the card back to the kept Helix 1.0x, the line names
// both cards, and its Try again saves the same pick once more (chat/voice-again.ts).
export async function voiceKept({ check, precondition, ev, open, base, until, wait, page, stub, first, second }) {
  const keyOf = (b) => `barkbot.voice.${b.id}`;
  const DEFAULT = 'barkbot.voice.default';
  const card = () => ev(() => document.querySelector('button[data-picker="voice-picker"] .pick-line')?.textContent?.trim() ?? null);
  const load = async (b) => {
    await open(`${base}/?bot=${b.id}`);
    await until(async () => (await ev((n) => document.querySelector('.bot-pill [role=heading]')?.textContent === n, b.name)) && !!(await card()), 15000, `${b.name}'s page`).catch(() => {});
    await wait(300);
  };
  const voiceWrites = (from) => stub.writes.slice(from).filter((w) => w.key.startsWith('barkbot.voice.'));
  const openDialog = async () => {
    await ev(() => document.querySelector('button[data-picker="voice-picker"]')?.click());
    await until(() => ev(() => !!document.querySelector('[role=dialog][aria-label=Voice]')), 5000, 'the Voice dialog').catch(() => {});
  };
  const pickEve = () => ev(() => [...document.querySelectorAll('[role=radio]')].find((r) => r.querySelector('.voice-name')?.textContent === 'Eve')?.click());
  const arrowRight = async () => {
    for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
    await wait(60);
  };
  const close = () => page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }).then(() => page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }));

  stub.prefs.delete(keyOf(first)); stub.prefs.delete(keyOf(second)); stub.prefs.delete(DEFAULT);
  await load(second);
  const secondBefore = await card();
  await load(first);
  const firstBefore = await card();
  precondition('control: with nothing kept both bots\' cards read Helix 1.0x', firstBefore === 'Helix 1.0x' && secondBefore === 'Helix 1.0x', { firstBefore, secondBefore });

  const from = stub.writes.length;
  await openDialog();
  await pickEve();
  await wait(200);
  await ev(() => document.querySelector('input[type=range][aria-label=Speed]')?.focus());
  for (let i = 0; i < 5; i++) await arrowRight();
  await close();
  await until(async () => [keyOf(first), DEFAULT].every((k) => stub.prefs.get(k)?.voice === 'Eve' && stub.prefs.get(k)?.speed === 1.5), 5000, 'the voice save').catch(() => {});
  await wait(300);
  const shown = await card();
  const writes = voiceWrites(from);
  check(`picking Eve at 1.5x on ${first.name} shows it at once and writes only ${first.name}'s own voice pref and the account default`, shown === 'Eve 1.5x' && writes.some((w) => w.key === keyOf(first)) && writes.every((w) => (w.key === keyOf(first) || w.key === DEFAULT) && w.method === 'PATCH' && w.body?.op === 'set'), { shown, writes, kept: stub.prefs.get(keyOf(first)) });
  stub.prefs.delete(DEFAULT);

  await load(first);
  const firstAfter = await card();
  await load(second);
  const secondAfter = await card();
  const language = await ev(() => [...document.querySelectorAll('.pick')].find((p) => p.querySelector('.pick-label')?.textContent?.trim() === 'Language')?.querySelector('.pick-value')?.textContent?.trim() ?? null);
  check(`pick Eve at 1.5x for one bot and reload: its card reads Eve 1.5x and the other bot's Helix 1.0x`, firstAfter === 'Eve 1.5x' && secondAfter === 'Helix 1.0x' && language === 'Auto-detect', { firstAfter, secondAfter, language });

  // A kept value the card does not offer reads as the default.
  stub.prefs.set(keyOf(second), { voice: 'Nobody', speed: 9, language: 'Klingon' });
  await load(second);
  const odd = await card();
  check('a kept unknown voice or a speed outside 0.5-2 falls back to Helix 1.0x', odd === 'Helix 1.0x', { odd });
  stub.prefs.delete(keyOf(second));

  stub.fail.set(`PATCH ${keyOf(second)}`, 500);
  await openDialog();
  await pickEve();
  await close();
  await until(() => ev(() => /not saved/.test(document.querySelector('.chat-error')?.textContent ?? '')), 5000, 'the not-kept line').catch(() => {});
  const line = () => ev(() => document.querySelector('.chat-error')?.textContent ?? null);
  const failed = { card: await card(), line: await line(), again: await ev(() => !!document.querySelector('.chat-error button.voice-again')) };
  check("a pick whose save fails puts the card back to Helix 1.0x, and the line says '“Eve 1.0x, Auto-detect” was not saved, so the card is back to Helix 1.0x, Auto-detect' with Try again",
    failed.card === 'Helix 1.0x' && /“Eve 1\.0x, Auto-detect” was not saved, so the card is back to Helix 1\.0x, Auto-detect/.test(failed.line ?? '') && failed.again, failed);
  stub.fail.delete(`PATCH ${keyOf(second)}`);
  // Try again saves the same pick once more: no new pick in the dialog.
  await ev(() => document.querySelector('.chat-error button.voice-again')?.click());
  await until(() => stub.prefs.get(keyOf(second))?.voice === 'Eve', 5000, 'the Try again save').catch(() => {});
  await wait(300);
  const again = { card: await card(), line: await line(), kept: stub.prefs.get(keyOf(second)) };
  check('Try again on that line saves Eve 1.0x for the bot: the card reads it again and the line goes',
    again.card === 'Eve 1.0x' && !/not saved/.test(again.line ?? '') && again.kept?.voice === 'Eve' && again.kept?.speed === 1, again);
  stub.prefs.delete(keyOf(first)); stub.prefs.delete(keyOf(second)); stub.prefs.delete(DEFAULT);
}
