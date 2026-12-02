// The computer status ask (index.tsx, computerOnline every 5 s) pauses while the tab is hidden and
// asks once the moment it is shown, so Unreachable and Last opened are fresh on return. Before this
// a hidden tab asked Barkpark every 5 s for as long as it stayed open.
// Each ask is one read of the stand-in's computer list (stub.hostReads); document.hidden is stubbed.
export async function statusHidden({ check, precondition, ev, open, base, until, wait, stub, host }) {
  const word = () => ev(() => document.querySelector('.computer-state')?.textContent ?? null);
  const setHidden = (h) => ev((h) => {
    window.__hidden = h;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => window.__hidden });
    document.dispatchEvent(new Event('visibilitychange'));
  }, h);
  stub.hosts = host(true); stub.failHosts = false;
  await open(`${base}/`);
  await until(async () => (await word()) === 'Asleep', 30000, 'the live page with its computer').catch(() => {});
  await wait(1000);
  precondition('the live page shows its computer, Asleep', (await word()) === 'Asleep', { word: await word() });
  // Control: a visible page asks about every 5 s.
  const v0 = stub.hostReads; await wait(11000);
  const visible = stub.hostReads - v0;
  await setHidden(true); await wait(300);
  const h0 = stub.hostReads; await wait(12000);
  const hidden = stub.hostReads - h0;
  await setHidden(false);
  const s0 = stub.hostReads; await wait(1000);
  const shown = stub.hostReads - s0;
  check('with document.hidden true for 12 s the stand-in hears no computer status ask; shown again, one ask comes within 1 s (control: a visible page asks about every 5 s)', visible >= 2 && hidden === 0 && shown === 1, { visible, hidden, shown });
}
