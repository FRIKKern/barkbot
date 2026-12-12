// Settings > Computer says whether the computer is reachable now, by the page's own 5 s check (the
// one the conversation's unreachable line follows): "Computer · Online now" on Grok's green dot
// (oracle-settings-computer, 1.3.0: rgb(14, 159, 90)) while it is, and
// "Unreachable · Last opened 3 hours ago" on a grey one, with "Start it with npm run host" and Copy,
// when it is not, while Settings stays open. Before this the live row always said Last opened.
export async function settingsOnline({ check, precondition, ev, open, base, click, wait, until, stub, host }) {
  const onlineLine = 'Computer · Online now';
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
    return !!at;
  };
  const read = () => ev(() => {
    const d = document.querySelector('.overlay [role=dialog]');
    const s = d?.querySelector('.set-device-state');
    const dot = s?.querySelector('.set-dot');
    const h = d?.querySelector('.set-device-hint');
    return {
      head: d?.querySelector('.set-head h2')?.textContent ?? null,
      device: s ? s.textContent.trim() : null,
      title: s?.getAttribute('title') ?? null,
      dot: dot ? getComputedStyle(dot).backgroundColor : null,
      hint: h ? (h.querySelector('span')?.textContent.replace(/\s+/g, ' ').trim() ?? null) : null,
      copy: !!h?.querySelector('button[aria-label="Copy npm run host"]'),
      alert: document.querySelector('.chat-error')?.textContent ?? null,
    };
  });
  const rgb = (c) => (c ?? '').match(/[\d.]+/g)?.map(Number) ?? [];
  const green = (c) => { const [r, g, b] = rgb(c); return g > r + 60 && g > b + 60; };
  const grey = (c) => { const [r, g, b] = rgb(c); return r === g && g === b; };

  stub.hosts = host(true).map((h) => ({ ...h, last_seen_at: new Date().toISOString() }));
  await open(`${base}/`);
  await until(async () => (await ev(() => !!document.querySelector('button[aria-label^="Open account menu"]') && document.querySelector('.computer-state')?.textContent === 'Asleep')), 30000, 'the live page with its computer').catch(() => {});
  await wait(300);
  await clickOn('button[aria-label^="Open account menu"]');
  await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
  await clickOn('.overlay [data-test-settings]');
  await ev(() => [...document.querySelectorAll('.overlay .set-tab')].find((b) => b.textContent.trim() === 'Computer')?.setAttribute('data-test-tab', 'Computer'));
  await clickOn('.overlay [data-test-tab="Computer"]');
  const on = await read();
  precondition('Settings > Computer opened on the live page with the stand-in computer online', on.head === 'Computer', on);
  check("with the stand-in computer online Settings > Computer reads 'Computer · Online now', Grok's words, on Grok's green dot rgb(14, 159, 90), the exact last-opened time on hover, and no start line", on.device === onlineLine && on.dot === 'rgb(14, 159, 90)' && green(on.dot) && /^Last opened /.test(on.title ?? '') && on.hint === null && !on.copy, on);

  // The computer stops, Settings still open: the page's next check (every 5 s) finds it.
  stub.hosts = host(false).map((h) => ({ ...h, last_seen_at: new Date(Date.now() - 3 * 3600_000).toISOString() }));
  const t0 = Date.now();
  await until(async () => /^Unreachable/.test((await read()).device ?? ''), 7000, 'the row to read Unreachable').catch(() => {});
  const took = Date.now() - t0;
  const off = await read();
  check("set offline, within 7 s and without reopening Settings, the row reads 'Unreachable · Last opened 3 hours ago' on a grey dot, with 'Start it with npm run host' and a Copy button; the conversation's unreachable line says so too (control: online it read Computer · Online now)", off.head === 'Computer' && off.device === 'Unreachable · Last opened 3 hours ago' && grey(off.dot) && off.hint === 'Start it with npm run host' && off.copy && took <= 7000 && /npm run host/.test(off.alert ?? '') && on.device === onlineLine, { off, took, on: on.device });

  stub.hosts = host(true);
}
