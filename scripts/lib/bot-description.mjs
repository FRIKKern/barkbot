// The one-line description on the bot's page (components/BotLine.tsx), on the live page with two bots, `first` (Ada) and
// `second` (Bea), real pointer and key events and the stand-in Barkpark: Enter saves it and it is there after a reload;
// Escape puts back what stood there; Tab, X and a pick of another bot keep what was typed, for the bot it was typed for;
// a save that fails says so, on the page and over the conversation, keeps the words, and Try again saves them; a line
// that is too long is kept and not sent. Every place is read once the thing asked for has happened, never after a guess
// at how long it takes, and nothing here moves.
// Controls: Escape and a field left as it was write nothing; Bea never gets Ada's line.
// BARKBOT_SHOTS=<folder> also saves a picture of each state there (evidence for a person, no check reads it).
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const GEAR = 'aside.details button[aria-label="Bot settings"]';
const PAGE = '.bot-page', FIELD = `${PAGE} .bot-page-line`, NOTE = `${PAGE} .bot-page-line-note`;

export async function botDescription({ check, precondition, ev, open, base, until, wait, click, key, page, stub, first, second }) {
  const KEY = `barkbot.bot.${first.id}`, HERS = `barkbot.bot.${second.id}`;
  const before = structuredClone(stub.prefs.get(KEY)), hers = structuredClone(stub.prefs.get(HERS));
  const kept = () => stub.prefs.get(KEY)?.description;
  const writes = () => stub.writes.filter((w) => w.method === 'PATCH' && w.body?.field === 'description').map((w) => ({ key: w.key, item: w.body.item, failed: !!w.failed }));
  const read = () => ev((p, f, n) => {
    const e = document.querySelector(f);
    return {
      bot: new URLSearchParams(location.search).get('bot'), header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
      page: !!document.querySelector(p), named: document.querySelector(`${p} h1`)?.textContent.trim() ?? null,
      line: e?.value ?? null, hint: e?.placeholder ?? null, on: !!e && document.activeElement === e, bad: e?.getAttribute('aria-invalid') ?? null,
      note: document.querySelector(n)?.textContent.trim() ?? null, over: document.querySelector('.transcript .chat-error')?.textContent.trim() ?? null,
    };
  }, PAGE, FIELD, NOTE);
  const settle = async (want, what = 'the page') => { await until(async () => want(await read()), 5000, what).catch(() => {}); return read(); };
  const press = async (sel) => { const b = await ev((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, sel); if (b) await click(...b); };
  const openBot = async (b) => { await open(`${base}/?bot=${b.id}`); await until(async () => (await read()).header === b.name, 15000, `${b.name}'s page`).catch(() => {}); };
  const openPage = async () => { if (!(await read()).page) await press(GEAR); return settle((s) => s.page); };
  const pick = async (b) => { await ev((n) => [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === n)?.click(), b.name); return settle((s) => s.bot === b.id && s.header === b.name && !s.page); };
  // The field emptied and `text` typed into it.
  const type = async (text) => { await press(FIELD); await until(async () => (await read()).on, 3000, 'the field').catch(() => {}); await ev((f) => document.querySelector(f)?.select(), FIELD); await page.send('Input.insertText', { text }); };
  const keptIs = (text) => until(async () => kept() === text, 5000, `the line ${JSON.stringify(text)}`).catch(() => {});
  const shot = async (name) => { if (!process.env.BARKBOT_SHOTS) return; const { data } = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(process.env.BARKBOT_SHOTS, `${name}.png`), Buffer.from(data, 'base64')); };

  try {
    await openBot(first);
    const start = await openPage();
    precondition(`${first.name}'s page is open with an empty description that says what to do`, start.page && start.named === first.name && start.line === '' && start.hint === 'Add a one-line description' && !start.note, start);
    await shot('1-empty');
    const w0 = writes().length;

    await type('Keeps the notes 🙂');
    await shot('2-typing');
    await key('Enter');
    await keptIs('Keeps the notes 🙂');
    const entered = await read();
    await openBot(first);
    const again = await openPage();
    await shot('3-saved');
    check('a line typed on the bot\'s page and Enter is saved, one write, and is there after a reload', kept() === 'Keeps the notes 🙂' && writes().length === w0 + 1 && !entered.on && entered.line === 'Keeps the notes 🙂' && !entered.note && again.line === 'Keeps the notes 🙂', { entered, again, writes: writes().slice(w0) });

    await type('Something else');
    const typed = await read();
    await key('Escape');
    const escaped = await settle((s) => !s.on);
    await press(FIELD);
    await key('Enter');
    await wait(200);
    check('Escape puts back what stood there and leaves the page open; neither it nor a field left as it was writes anything (control: the other words were in the field)', typed.line === 'Something else' && escaped.page && escaped.line === 'Keeps the notes 🙂' && writes().length === w0 + 1, { typed, escaped, writes: writes().slice(w0) });

    await type('Kept by Tab');
    await key('Tab');
    await keptIs('Kept by Tab');
    const tabbed = await read();
    await type('Kept by X');
    await press(`${PAGE} button[aria-label="Close"]`);
    await keptIs('Kept by X');
    const shut = await settle((s) => !s.page);
    check('Tab keeps what was typed, and so does X', !tabbed.on && tabbed.line === 'Kept by Tab' && !shut.page && kept() === 'Kept by X' && writes().slice(w0).some((w) => w.item === 'Kept by Tab'), { tabbed, shut, writes: writes().slice(w0) });

    // Another bot picked while the words are only in the field, by a click that never leaves it (script: no blur first).
    await openPage();
    await type('Kept by a pick');
    const other = await pick(second);
    await keptIs('Kept by a pick');
    const herPage = await openPage();
    check(`a pick of ${second.name} with words still in ${first.name}'s field saves them to ${first.name}; ${second.name}'s own is empty`, other.bot === second.id && kept() === 'Kept by a pick' && herPage.named === second.name && herPage.line === '' && !('description' in (stub.prefs.get(HERS) ?? {})), { other, herPage, writes: writes().slice(w0) });

    // A save that fails: said, the words kept, also while another bot is open; Try again saves them.
    await pick(first);
    await openPage();
    stub.fail.set(`PATCH ${KEY}`, 500);
    await type('Not saved yet');
    await key('Enter');
    const failed = await settle((s) => !!s.note, 'the note');
    await shot('4-failed');
    await pick(second);
    const clean = await openPage();
    const back = (await pick(first), await openPage());
    await press(`${PAGE} button[aria-label="Close"]`);
    const closed = await settle((s) => !s.page);
    check('a save that fails says so under the field and over the conversation, and keeps the words, after another bot and after X; the other bot says nothing', /may not have been saved/.test(failed.note ?? '') && failed.line === 'Not saved yet' && failed.bad === 'true' && clean.line === '' && !clean.note && back.line === 'Not saved yet' && /may not have been saved/.test(back.note ?? '') && /The description may not have been saved/.test(closed.over ?? '') && kept() === 'Kept by a pick', { failed, clean, back, closed });
    stub.fail.delete(`PATCH ${KEY}`);
    await openPage();
    await press(`${NOTE} .line-again`);
    await keptIs('Not saved yet');
    const saved = await settle((s) => !s.note);
    check('Try again saves the same words; the note goes and the focus is in the field', kept() === 'Not saved yet' && !saved.note && saved.on && saved.line === 'Not saved yet', saved);

    // Too long: 161 of an emoji a person counts as one. Kept, not sent, and said with the numbers.
    const w1 = writes().length, long = '👍🏽'.repeat(161);
    await type(long);
    await key('Enter');
    const over = await settle((s) => !!s.note, 'the note');
    await shot('5-too-long');
    const notSent = writes().length === w1;
    await type('👍🏽'.repeat(160));
    await key('Enter');
    await keptIs('👍🏽'.repeat(160));
    const fits = await settle((s) => !s.note);
    check('161 emoji are not sent and not cut: the note says 161 and 160, the words stay; 160 of them are saved whole', notSent && over.line === long && /161/.test(over.note ?? '') && /160/.test(over.note ?? '') && kept() === '👍🏽'.repeat(160) && !fits.note, { note: over.note, units: over.line?.length, kept: kept()?.length, fits: fits.note });

    await type(' ');
    await key('Enter');
    await keptIs('');
    await openBot(first);
    const none = await openPage();
    check('an emptied line is none: after a reload the field says Add a one-line description again, and the bot is still there', kept() === '' && none.named === first.name && none.line === '' && none.hint === 'Add a one-line description', none);
    if (process.env.BARKBOT_SHOTS) {
      await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 800, deviceScaleFactor: 2, mobile: false });
      await type('Keeps the notes from every meeting, and says what was decided');
      await shot('6-390');
      await key('Escape');
      await page.send('Emulation.clearDeviceMetricsOverride');
    }
  } finally {
    // Nothing left behind for the rules after this one: no failing write, no page, both records as they were.
    stub.fail.delete(`PATCH ${KEY}`);
    // A rule stopped halfway can leave an unsaved line, and the page would ask before it is left: not here.
    await ev(() => window.addEventListener('beforeunload', (e) => e.stopImmediatePropagation(), true)).catch(() => {});
    if (before) stub.prefs.set(KEY, before);
    if (hers) stub.prefs.set(HERS, hers);
  }
}
