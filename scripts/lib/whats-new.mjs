// What's new: the notes mark beside Version on Settings > Updates opens a list of this build's newest
// changes (__BARKBOT_CHANGES__, app/vite.config.ts: git log -12 --format=%s at build). Its first row
// is the checkout's newest commit subject; Escape closes it, Settings stays open and the focus is back
// on the mark. Before this the mark was a dead icon. Control: the list is not there before the press.
// The page is the oracle scene /gate/oracle-settings-updates (the real Settings, on Updates).
import { execFileSync } from 'node:child_process';

export async function whatsNew({ check, precondition, ev, open, base, click, key, wait, until }) {
  const newest = (() => { try { return execFileSync('git', ['log', '-1', '--format=%s'], { encoding: 'utf8' }).trim(); } catch { return null; } })();
  const look = () => ev(() => {
    const d = document.querySelector('.overlay [role=dialog]');
    const mark = d?.querySelector('button[aria-label="What\'s new"]');
    const r = mark?.getBoundingClientRect();
    const f = document.activeElement;
    return {
      head: d?.querySelector('.set-head h2')?.textContent ?? null,
      at: r ? [r.x + r.width / 2, r.y + r.height / 2] : null,
      expanded: mark?.getAttribute('aria-expanded') ?? null,
      rows: [...(d?.querySelectorAll('ul.whats-new li') ?? [])].map((l) => l.textContent),
      onMark: !!mark && f === mark,
    };
  });

  await open(`${base}/gate/oracle-settings-updates`);
  await until(async () => (await look()).head === 'Updates', 15000, 'the oracle-settings-updates scene').catch(() => {});
  const before = await look();
  precondition('Settings > Updates is open with a What\'s new mark, no list yet, and git names the newest commit', before.head === 'Updates' && !!before.at && before.rows.length === 0 && !!newest, { before, newest });

  await click(...before.at); await wait(200);
  const shown = await look();
  check(`pressing the notes mark opens a What's new list whose first row is the checkout's newest commit ('${newest}'), at most 12 rows`, shown.expanded === 'true' && shown.rows[0] === newest && shown.rows.length <= 12, { shown, newest });

  await key('Escape'); await wait(200);
  const shut = await look();
  check('Escape closes the What\'s new list, Settings stays open on Updates and the focus is back on the mark', shut.rows.length === 0 && shut.expanded === 'false' && shut.head === 'Updates' && shut.onMark, shut);
}
