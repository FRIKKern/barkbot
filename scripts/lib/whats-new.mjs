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
  // The press on the mark, the list shut. Check for updates is answered with another build here, so that the line under the mark holds its
  // Reload. A square of 24 must fit somewhere round the mark where its four corners and its middle all meet it; the info mark beside it,
  // the line under it, right below the mark and along its whole width, Reload and Check for updates must each be met, not the mark.
  await until(() => ev(() => !document.querySelector('.set-whatsnew-list')), 3000, 'the list to go').catch(() => {});
  await ev(() => {
    const real = window.fetch;
    window.fetch = (input, init) => (new URL(input?.url ?? input, location.href).pathname === '/api/version' ? Promise.resolve(Response.json({ build: 'another' })) : real(input, init));
    [...document.querySelectorAll('.overlay [role=dialog] button')].find((b) => b.textContent.trim() === 'Check for updates')?.click();
  });
  await until(() => ev(() => !!document.querySelector('.overlay .set-uptodate button.link')), 3000, 'Reload').catch(() => {});
  const press = await ev((m) => {
    const mark = document.querySelector(m), r = mark.getBoundingClientRect(), line = document.querySelector('.overlay .set-uptodate'), under = line.getBoundingClientRect();
    const at = (x, y) => document.elementFromPoint(x, y), meets = (x, y) => !!at(x, y) && mark.contains(at(x, y));
    const square = (left, top) => [[0.25, 0.25], [23.75, 0.25], [0.25, 23.75], [23.75, 23.75], [12, 12]].every(([x, y]) => meets(left + x, top + y));
    let room = false;
    for (let x = r.right - 24; x <= r.left && !room; x++) for (let y = r.bottom - 24; y <= r.top && !room; y++) room = square(x, y);
    const whole = (e) => { if (!e) return null; const b = e.getBoundingClientRect(); return [[b.left + 1, b.top + b.height / 2], [b.right - 1, b.top + b.height / 2], [b.left + b.width / 2, b.top + 1], [b.left + b.width / 2, b.bottom - 1], [b.left + b.width / 2, b.top + b.height / 2]].every(([x, y]) => e.contains(at(x, y))); };
    const spans = []; for (let x = r.left - 12; x <= r.right + 12; x += 2) spans.push(meets(x, under.top + 0.25));
    const update = [...document.querySelectorAll('.overlay [role=dialog] button')].find((b) => b.textContent.trim() === 'Check for updates'), u = update?.getBoundingClientRect();
    return { shut: !document.querySelector('.set-whatsnew-list'), drawn: [r.width, r.height], room, info: whole(mark.closest('.set-label').querySelector('span.set-info')), line: spans.length > 0 && !spans.includes(true),
      reload: whole(line.querySelector('button.link')), update: !!u && update.contains(at(u.left + 1, u.top + u.height / 2)) && update.contains(at(u.left + u.width / 2, u.top + 1)) };
  }, MARK);

  await open(`${base}/gate/oracle-settings-updates`);
  await until(async () => (await read()).head === 'Updates', 15000, 'the oracle-settings-updates scene').catch(() => {});
  const gate = { ...(await read()), plain: await ev(() => !!document.querySelector('.overlay [role=dialog] span.set-notes')) };

  check(`pressing Updates' notes mark opens What's new, newest first: its first row is what the newest change to the app in this checkout did ('${newest}'), at most 12 rows`, opened.expanded === 'true' && opened.rows?.[0] === newest && opened.rows.length <= 12, { opened, newest });
  check("Escape closes What's new, Settings stays open on Updates, and the focus is on the mark", escaped.rows === null && escaped.expanded === 'false' && escaped.head === 'Updates' && escaped.focused, escaped);
  check("a second press on the mark closes What's new (control: the press before it opened it again)", again.rows?.[0] === newest && pressed.rows === null && pressed.expanded === 'false', { again, pressed });
  check('a press on the mark takes a whole square of 24 round the 16 drawn (WCAG 2.5.8), and nothing of the info mark, the line under it, Reload or Check for updates',
    press.shut && press.drawn.join() === '16,16' && press.room && press.info && press.line && press.reload === true && press.update, press);
  check('control: the oracle-settings-updates scene keeps the captured notes mark, no button', gate.head === 'Updates' && !gate.mark && gate.plain, gate);
}
