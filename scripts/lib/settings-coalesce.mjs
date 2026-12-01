// Quick flips of one Settings switch while its first save is still being written: only the newest
// waiting flip is written once the first answers (app/src/chat/in-order.ts keeps one waiting slot
// per key). Before this every flip was queued and written in turn, five writes for one kept value.
// The live page (/) against the stand-in Barkpark, whose `slowSet` holds the first set 1.5 s.
const SID = '00000000-0000-4000-8000-0000000005f7';
const SEND = 'Send with ⌘↵';

export async function settingsCoalesce({ check, precondition, ev, open, base, click, wait, until, stub, clearPrompt, host, session, freshStore }) {
  const clickOn = async (sel, pause = 250) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(pause);
    return !!at;
  };
  const openSettings = async () => {
    await clickOn('button[aria-label^="Open account menu"]');
    await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
    await clickOn('.overlay [data-test-settings]');
  };
  const shown = () => ev((l) => document.querySelector(`.overlay [role=switch][aria-label="${l}"]`)?.getAttribute('aria-checked') ?? null, SEND);
  const load = async () => {
    stub.opened = [];
    await open(`${base}/`); await until(() => stub.opened.includes(SID), 15000, 'the conversation to open').catch(() => {}); await wait(800); await clearPrompt();
  };

  stub.hosts = host(true); stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(SID)]; stub.failShow.clear();
  await load();
  await openSettings();
  precondition('a fresh account: Settings > General opens with Send with ⌘↵ off', (await shown()) === 'false', { shown: await shown() });

  const w0 = stub.writes.length;
  const sendWrites = () => stub.writes.slice(w0).filter((w) => w.key === 'barkbot.settings' && w.body?.field === 'sendWithCmdEnter').map((w) => w.body.item);
  stub.slowSet = { key: 'barkbot.settings', field: 'sendWithCmdEnter', ms: 1500 };
  // Five flips: on (held 1.5 s), off, on, off, on. The last one is on.
  for (let i = 0; i < 5; i++) await clickOn(`.overlay [role=switch][aria-label="${SEND}"]`, 60);
  const flipped = { shown: await shown(), taken: !!stub.slowSet.taken, landedYet: !!stub.slowSet.landed, writesYet: sendWrites() };
  precondition('the five flips were made while the first save was still held (taken, not yet landed, one write so far)', flipped.taken && !flipped.landedYet && flipped.writesYet.length === 1, flipped);
  await until(() => !!stub.slowSet.landed && sendWrites().length >= 2, 10000, 'the first save to answer and the last to be written').catch(() => {});
  await wait(1500);
  const quick = { ...flipped, landed: !!stub.slowSet.landed, writes: sendWrites(), kept: stub.prefs.get('barkbot.settings')?.sendWithCmdEnter ?? null };
  stub.slowSet = null;
  await clickOn('.overlay button[aria-label="Close dialog"]');

  await load();
  await openSettings();
  const reloaded = await shown();
  await clickOn('.overlay button[aria-label="Close dialog"]');
  const out = { ...quick, reloaded };
  check("with the first set of a Settings switch held 1.5 s, four more flips make exactly one more write, the stored value is the last flip's, and the switch shows it after a reload", out.shown === 'true' && out.landed && JSON.stringify(out.writes) === JSON.stringify([true, true]) && out.kept === true && out.reloaded === 'true', out);

  await clearPrompt();
  stub.sessions = []; freshStore();
}
