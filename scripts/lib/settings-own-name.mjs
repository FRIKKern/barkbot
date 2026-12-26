// Settings > General > Account on the live page: the person writes their own name, and it is there after a reload
// (Account.tsx, chat/useMe.ts; kept under barkbot.me). Escape puts the kept name back and Settings stays open; a save that
// fails says so and keeps the words; Try again saves them; no e-mail is shown. Made-up names. No mouse is needed for any of it.
const SID = '00000000-0000-4000-8000-0000000005ea', KEY = 'barkbot.me';
const FIELD = '.overlay input[aria-label="Your name"]';

export async function settingsOwnName({ check, precondition, ev, open, base, click, key, type, wait, until, stub, host, session, freshStore }) {
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
  };
  const look = () => ev((f) => {
    const i = document.querySelector(f), box = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
    return { open: !!document.querySelector('.overlay .settings'), name: i?.value ?? null, focus: !!i && document.activeElement === i, field: i && box(i), card: i && box(i.closest('.set-card')), dir: i && getComputedStyle(i).direction,
      line: document.querySelector('.overlay .set-me-line')?.textContent ?? null, mail: !!document.querySelector('.overlay [aria-label="Copy email address"], .overlay .set-email') };
  }, FIELD);
  const settings = async () => {
    await open(`${base}/`);
    await until(() => ev(() => !!document.querySelector('button[aria-label^="Open account menu"]')), 30000, 'the live page').catch(() => {});
    await wait(500);
    await clickOn('button[aria-label^="Open account menu"]');
    await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.click());
    await until(async () => (await look()).name !== null, 5000, 'the name field').catch(() => {});
    return look();
  };
  const write = async (text) => { await ev((f) => { const i = document.querySelector(f); i.focus(); i.select(); }, FIELD); await type(text); };
  const saved = (name) => until(() => stub.prefs.get(KEY)?.name === name, 5000, 'the name to be kept').catch(() => {});
  stub.hosts = host(true); stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(SID)]; stub.failShow.clear();
  try {
    const first = await settings();
    precondition('Settings is open on General with an empty name field', first.open && first.name === '', first);
    check('no e-mail is shown, and nothing that copies one', !first.mail, first);

    await write('  Ada Test '); await key('Enter'); await saved('Ada Test'); await wait(150);
    const kept = await look();
    check('Enter keeps the name, trimmed, and the field keeps the focus', stub.prefs.get(KEY)?.name === 'Ada Test' && kept.name === 'Ada Test' && kept.focus && kept.line === null, { kept, stored: stub.prefs.get(KEY) ?? null });

    await write('Half a'); await key('Escape'); await wait(150);
    const back = await look();
    check('Escape puts the kept name back and Settings stays open', back.open && back.name === 'Ada Test' && stub.prefs.get(KEY)?.name === 'Ada Test', back);

    const again = await settings();
    check('the name is there after a reload', again.name === 'Ada Test', again);

    stub.fail.set(`PATCH ${KEY}`, 500);
    await write('سارة تجربة'); await key('Enter');
    await until(async () => !!(await look()).line, 5000, 'the line').catch(() => {});
    const failed = await look();
    check('a save that fails says so and keeps what was written, an Arabic name from the right', /^Your name may not be saved: /.test(failed.line ?? '') && !failed.line.includes('سارة') && failed.name === 'سارة تجربة' && failed.dir === 'rtl' && stub.prefs.get(KEY)?.name === 'Ada Test', { failed, stored: stub.prefs.get(KEY) ?? null });
    stub.fail.delete(`PATCH ${KEY}`);
    await clickOn('.overlay .set-me-again'); await saved('سارة تجربة'); await wait(150);
    const mended = await look();
    check('Try again keeps it, the line goes and the focus is on the name', stub.prefs.get(KEY)?.name === 'سارة تجربة' && mended.line === null && mended.focus, mended);

    await write('x'.repeat(230)); await key('Enter'); await saved('x'.repeat(200)); await wait(150);
    const long = await look();
    check('a name of 230 letters stops at 200, and the field stays inside its card', stub.prefs.get(KEY)?.name?.length === 200 && long.field[0] >= long.card[0] && long.field[2] <= long.card[2] && long.field[3] - long.field[1] >= 24, long);

    await write('   '); await key('Enter'); await saved(''); await wait(150);
    check('only spaces take the name away', stub.prefs.get(KEY)?.name === '' && (await look()).name === '', stub.prefs.get(KEY) ?? null);
  } finally {
    stub.fail.delete(`PATCH ${KEY}`); stub.prefs.delete(KEY);
    await ev(() => document.querySelector('.overlay button[aria-label="Close dialog"]')?.click()).catch(() => {});
  }
}
