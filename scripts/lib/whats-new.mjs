// Settings > Updates' notes mark opens What's new on the live page: what the newest changes to the
// app in this build did, newest first (app/running-build.ts reads them from git; scripts/running-build.test.mjs has which). Before
// this the mark was a dead icon. A second press closes the list, and so does Escape, which leaves
// Settings open and the focus on the mark. Control: the oracle-settings-updates scene keeps the
// plain captured mark, no button.
import { readBuild } from '../../app/running-build.ts';

export async function whatsNew({ check, precondition, ev, open, base, click, key, wait, until, stub, host }) {
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
    return !!at;
  };
  const MARK = '.overlay [role=dialog] button.set-notes';
  const read = () => ev((m) => {
    const d = document.querySelector('.overlay [role=dialog]');
    const b = d?.querySelector(m.replace('.overlay [role=dialog] ', ''));
    const list = d?.querySelector('.set-whatsnew-list');
    return {
      head: d?.querySelector('.set-head h2')?.textContent ?? null,
      mark: !!b,
      expanded: b?.getAttribute('aria-expanded') ?? null,
      rows: list ? [...list.querySelectorAll('li')].map((li) => li.textContent) : null,
      focused: !!b && document.activeElement === b,
    };
  }, MARK);
  const newest = readBuild()?.changes?.[0] ?? '';

  stub.hosts = host(true);
  await open(`${base}/`);
  await until(async () => (await ev(() => !!document.querySelector('button[aria-label^="Open account menu"]') && document.querySelector('.computer-state')?.textContent === 'Asleep')), 30000, 'the live page with its computer').catch(() => {});
  await wait(300);
  await clickOn('button[aria-label^="Open account menu"]');
  await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
  await clickOn('.overlay [data-test-settings]');
  await ev(() => [...document.querySelectorAll('.overlay .set-tab')].find((b) => b.textContent.trim() === 'Updates')?.setAttribute('data-test-tab', 'Updates'));
  await clickOn('.overlay [data-test-tab="Updates"]');
  const shut = await read();
  precondition('Settings > Updates opened on the live page with its notes mark a button, the list closed', shut.head === 'Updates' && shut.mark && shut.rows === null && newest !== '', { shut, newest });

  await clickOn(MARK);
  const opened = await read();
  await key('Escape');
  await wait(200);
  const escaped = await read();
  await clickOn(MARK);
  const again = await read();
  await clickOn(MARK);
  const pressed = await read();
  // How wide and high the press on the mark is: from its middle each way, as long as what is under the pointer there is the mark.
  const press = await ev((m) => {
    const mark = document.querySelector(m), r = mark.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const reach = (dx, dy) => { let n = 0; while (n < 80 && mark.contains(document.elementFromPoint(x + (dx * (n + 1)) / 2, y + (dy * (n + 1)) / 2))) n++; return n / 2; };
    return { drawn: [r.width, r.height], wide: reach(-1, 0) + reach(1, 0), high: reach(0, -1) + reach(0, 1) };
  }, MARK);

  await open(`${base}/gate/oracle-settings-updates`);
  await until(async () => (await read()).head === 'Updates', 15000, 'the oracle-settings-updates scene').catch(() => {});
  const gate = { ...(await read()), plain: await ev(() => !!document.querySelector('.overlay [role=dialog] span.set-notes')) };

  check(`pressing Updates' notes mark opens What's new, newest first: its first row is what the newest change to the app in this checkout did ('${newest}'), at most 12 rows`, opened.expanded === 'true' && opened.rows?.[0] === newest && opened.rows.length <= 12, { opened, newest });
  check("Escape closes What's new, Settings stays open on Updates, and the focus is on the mark", escaped.rows === null && escaped.expanded === 'false' && escaped.head === 'Updates' && escaped.focused, escaped);
  check("a second press on the mark closes What's new (control: the press before it opened it again)", again.rows?.[0] === newest && pressed.rows === null && pressed.expanded === 'false', { again, pressed });
  check('a press on the mark takes 24 or more each way round the 16 drawn (WCAG 2.5.8)', press.drawn.join() === '16,16' && press.wide >= 24 && press.high >= 24, press);
  check('control: the oracle-settings-updates scene keeps the captured notes mark, no button', gate.head === 'Updates' && !gate.mark && gate.plain, gate);
}
