// Settings > Computer names months and years for a computer not heard from in weeks: last_seen_at
// 70 days ago reads "Last opened 2 months ago", in Intl's wording, where it read "70 days ago".
// 362 days ago reads "1 year ago", never "12 months ago". Control: 3 days ago still reads days. The live page (/) against the stand-in Barkpark.
export async function settingsAgo({ check, precondition, ev, open, base, click, wait, until, stub, host }) {
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
    return !!at;
  };
  const page = async (daysAgo) => {
    // The computer is off: an online one reads Online now (settings-online.mjs), not Last opened.
    stub.hosts = host(false).map((h) => ({ ...h, last_seen_at: new Date(Date.now() - daysAgo * 86400_000).toISOString() }));
    await open(`${base}/`);
    await until(async () => (await ev(() => !!document.querySelector('button[aria-label^="Open account menu"]') && document.querySelector('.computer-state')?.textContent === 'Unreachable')), 30000, 'the live page with its computer off').catch(() => {});
    await wait(300);
    await clickOn('button[aria-label^="Open account menu"]');
    await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
    await clickOn('.overlay [data-test-settings]');
    await ev(() => [...document.querySelectorAll('.overlay .set-tab')].find((b) => b.textContent.trim() === 'Computer')?.setAttribute('data-test-tab', 'Computer'));
    await clickOn('.overlay [data-test-tab="Computer"]');
    return ev(() => {
      const d = document.querySelector('.overlay [role=dialog]');
      return { head: d?.querySelector('.set-head h2')?.textContent ?? null, device: d?.querySelector('.set-device-state')?.textContent.trim() ?? null };
    });
  };

  const recent = await page(3);
  precondition('Settings opened on the live page and its Computer tab is up', recent.head === 'Computer', recent);
  const old = await page(70);
  const year = await page(362);
  check("with the stand-in computer last seen 362 days ago, Settings > Computer reads 'Unreachable · Last opened 1 year ago', not 12 months ago", year.device === 'Unreachable · Last opened 1 year ago', { year });
  check("with the stand-in computer last seen 70 days ago, Settings > Computer reads 'Unreachable · Last opened 2 months ago' (control: last seen 3 days ago reads 3 days ago)", old.head === 'Computer' && old.device === 'Unreachable · Last opened 2 months ago' && recent.device === 'Unreachable · Last opened 3 days ago', { old, recent });

  stub.hosts = host(true);
}
