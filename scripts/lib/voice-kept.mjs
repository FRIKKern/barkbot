// A bot's Voice chat picks are kept for that bot. Before, every load showed Helix 1.0x and
// Auto-detect whatever was picked. `first`/`second` are two made bots ({name, id}) with no voice
// kept; a card is the Voice row's name and the speed in its window (voice-card.mjs); `stub` is the stand-in Barkpark (its prefs, writes and failing writes).
// Control first: both cards read Helix 1.0x. Then Eve at 1.5x is picked on the first bot: its
// writes go to its own barkbot.voice.<id>, field by field, and to the account default only, whole in
// one write each (in three, two picks could leave a default nobody picked) and with a mark of its own;
// both end on Eve, 1.5x and Auto-detect, all three (an earlier speed's write does not count). With the default
// cleared a reload reads Eve 1.5x and the second bot still Helix 1.0x (voice-default.mjs holds the
// default). Last, a pick whose save fails keeps its card (a card put back may not be what Barkpark
// holds) and its line offers Try again, which saves the same pick once more (chat/voice-again.ts):
// a first write Barkpark refused wrote nothing, so the line is sure and, for a bot with a record of
// its own (a card read from the account default may move), names the card a reload shows; a write
// with no answer may have landed, so that line says the pick may not have been saved. The line is
// told also when another bot was opened before the answer, and still stands on its own bot's page.
// Oracle deviation, WCAG 3.3.1 / 3.3.3 / 4.1.3: the oracle has no such line (its picks are local);
// the line names what was not kept and how to put it right, and a repeat failure is heard again.
import { voiceCard } from './voice-card.mjs';

export async function voiceKept({ check, precondition, ev, open, base, until, wait, page, stub, first, second }) {
  const keyOf = (b) => `barkbot.voice.${b.id}`;
  const DEFAULT = 'barkbot.voice.default';
  const { row, card } = voiceCard({ ev, until });
  const load = async (b) => {
    await open(`${base}/?bot=${b.id}`);
    await until(async () => (await ev((n) => document.querySelector('.bot-pill [role=heading]')?.textContent === n, b.name)) && !!(await row()), 15000, `${b.name}'s page`).catch(() => {});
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
  const isEnd = (v) => v?.voice === 'Eve' && v.speed === 1.5 && v.language === 'Auto-detect';
  const ended = () => [keyOf(first), DEFAULT].every((k) => isEnd(stub.prefs.get(k)));
  await until(async () => ended(), 5000, `Eve 1.5x, Auto-detect kept for ${first.name} and as the account default`);
  await wait(300);
  const shown = await card();
  const writes = voiceWrites(from);
  const ownWrite = (w) => w.key === keyOf(first) && w.method === 'PATCH' && w.body?.op === 'set';
  const wholeDefault = (w) => w.key === DEFAULT && w.method === 'PUT' && Object.keys(w.body?.value ?? {}).sort().join() === 'language,mark,speed,voice';
  check(`picking Eve at 1.5x on ${first.name} shows it at once and writes only ${first.name}'s own voice pref and the account default, that one whole`, shown === 'Eve 1.5x' && ended() && writes.some(ownWrite) && isEnd(writes.filter(wholeDefault).at(-1)?.body.value) && writes.every((w) => ownWrite(w) || wholeDefault(w)), { shown, writes, kept: stub.prefs.get(keyOf(first)), usual: stub.prefs.get(DEFAULT) });
  stub.prefs.delete(DEFAULT);

  await load(first);
  const firstAfter = await card();
  await load(second);
  const secondAfter = await card();
  const { language } = await voiceCard({ ev, until }).read();
  check(`pick Eve at 1.5x for one bot and reload: its card reads Eve 1.5x and the other bot's Helix 1.0x`, firstAfter === 'Eve 1.5x' && secondAfter === 'Helix 1.0x' && language === 'Auto-detect', { firstAfter, secondAfter, language });

  // A kept value the card does not offer reads as the default.
  stub.prefs.set(keyOf(second), { voice: 'Nobody', speed: 9, language: 'Klingon' });
  await load(second);
  const odd = await card();
  check('a kept unknown voice or a speed outside 0.5-2 falls back to Helix 1.0x', odd === 'Helix 1.0x', { odd });
  // The second bot's own record, read with the page: a reload shows it whatever the default does.
  stub.prefs.set(keyOf(second), { voice: 'Helix', speed: 1, language: 'Auto-detect' });
  await load(second);

  stub.fail.set(`PATCH ${keyOf(second)}`, 500);
  await openDialog();
  await pickEve();
  await close();
  await until(() => ev(() => /not saved/.test(document.querySelector('.chat-error')?.textContent ?? '')), 5000, 'the not-kept line').catch(() => {});
  const line = () => ev(() => document.querySelector('.chat-error')?.textContent ?? null);
  const tryAgain = () => ev(() => !!document.querySelector('.chat-error button.voice-again'));
  const failed = { card: await card(), line: await line(), again: await tryAgain() };
  check("a pick whose first write Barkpark refuses keeps the card on Eve 1.0x, and the line says '“Eve 1.0x, Auto-detect” was not saved, so a reload will show Helix 1.0x, Auto-detect' with Try again",
    failed.card === 'Eve 1.0x' && /“Eve 1\.0x, Auto-detect” was not saved, so a reload will show Helix 1\.0x, Auto-detect: Barkpark refused it before anything was written \(/.test(failed.line ?? '') && failed.again, failed);
  stub.fail.delete(`PATCH ${keyOf(second)}`);
  // Try again saves the same pick once more: no new pick in the dialog.
  await ev(() => document.querySelector('.chat-error button.voice-again')?.click());
  await until(() => stub.prefs.get(keyOf(second))?.voice === 'Eve', 5000, 'the Try again save').catch(() => {});
  await wait(300);
  const again = { card: await card(), line: await line(), kept: stub.prefs.get(keyOf(second)) };
  check('Try again on that line saves Eve 1.0x for the bot: the card still reads it and the line goes',
    again.card === 'Eve 1.0x' && !/saved/.test(again.line ?? '') && again.kept?.voice === 'Eve' && again.kept?.speed === 1, again);

  // Gone on to the first bot before the answer: the write is held, the first bot is picked in the rail, and only then does it
  // fail. Before, the line went with the second bot's page, and its row went on saying the pick (chat/voice-again.ts voiceSavers).
  const where = async () => ({ header: await ev(() => document.querySelector('.bot-pill [role=heading]')?.textContent ?? null), row: await row(), line: await line(), again: await tryAgain() });
  const go = async (b) => {
    await ev((n) => [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].find((x) => x.getAttribute('aria-label')?.split(', ')[0] === n)?.click(), b.name);
    // The header and waiting box already name the pick while the previous page still stands.
    await until(() => ev((id) => document.querySelector('.convo > .composer-wrap:not(.composer-opening) .prompt')?.dataset.bot === id, b.id), 8000, `${b.name}'s page`).catch(() => {});
  };
  const told = async () => { await until(async () => /“Iris /.test((await line()) ?? ''), 5000, 'the line of the pick').catch(() => {}); return where(); };
  const ownPref = JSON.stringify(stub.prefs.get(keyOf(first)));
  stub.failHeld = { key: keyOf(second), field: 'voice' };
  await openDialog();
  await ev(() => [...document.querySelectorAll('[role=radio]')].find((r) => r.querySelector('.voice-name')?.textContent === 'Iris')?.click());
  await close();
  await until(() => !!stub.failHeld.fail, 5000, 'the pick to be held').catch(() => {});
  const left = { held: !!stub.failHeld.fail };
  await go(first);
  left.before = await where(); // the first bot's page, and no answer yet: nothing is said
  stub.failHeld.fail?.(); stub.failHeld = null;
  left.there = await told();
  await go(second);
  left.back = await told();
  await ev(() => { const b = document.querySelector('.chat-error button.voice-again'); b?.focus(); b?.click(); });
  await until(async () => stub.prefs.get(keyOf(second))?.voice === 'Iris' && !(await tryAgain()), 5000, 'the Try again save').catch(() => {});
  left.after = { ...(await where()), kept: stub.prefs.get(keyOf(second))?.voice, firstKept: JSON.stringify(stub.prefs.get(keyOf(first))) === ownPref, box: await ev(() => !!document.activeElement?.matches('.convo > .composer-wrap .prompt')) };
  const said = (x, of) => x.again && (x.line ?? '').startsWith(`“Iris 1.0x, Auto-detect”${of} was not saved, so a reload will show Eve 1.0x, Auto-detect: Barkpark refused it before anything was written (`);
  check(`a pick for ${second.name} that fails after ${first.name} was opened is told there, naming ${second.name}, and stands on ${second.name}'s own page with Try again when that is opened again; Try again saves it, for ${second.name} only, the line goes and the focus is in the message box (control: before the answer ${first.name}'s page said nothing, and its row its own voice)`,
    left.held && left.before.header === first.name && left.before.row === 'Eve' && !/saved/.test(left.before.line ?? '') && left.there.header === first.name && said(left.there, ` for ${second.name}`) && left.there.row === 'Eve' &&
    left.back.header === second.name && left.back.row === 'Iris' && said(left.back, '') && left.after.kept === 'Iris' && left.after.firstKept && !/saved/.test(left.after.line ?? '') && left.after.row === 'Iris' && left.after.box, left);

  // A write Barkpark takes and never answers: past the 10 s bound it may have landed, so the line is
  // not sure, and the card keeps the pick.
  stub.hangPut = keyOf(second);
  await openDialog();
  await ev(() => [...document.querySelectorAll('[role=radio]')].find((r) => r.querySelector('.voice-name')?.textContent === 'Luna')?.click());
  await close();
  await until(() => ev(() => /may not have been saved/.test(document.querySelector('.chat-error')?.textContent ?? '')), 15000, 'the may-not-be-saved line').catch(() => {});
  const slow = { card: await card(), line: await line(), again: await tryAgain() };
  stub.hangPut = null; stub.hung.splice(0).forEach((r) => r.destroy());
  check("a pick whose write has no answer keeps the card on Luna 1.0x, and the line says '“Luna 1.0x, Auto-detect” may not have been saved' with Try again, naming no card a reload shows",
    slow.card === 'Luna 1.0x' && /“Luna 1\.0x, Auto-detect” may not have been saved, so a reload may show other values: /.test(slow.line ?? '') && !/will show/.test(slow.line ?? '') && slow.again, slow);
  stub.prefs.delete(keyOf(first)); stub.prefs.delete(keyOf(second)); stub.prefs.delete(DEFAULT);
}
