// Settings > General > Microphone's Test (MicTest.tsx) says whether the microphone is heard or was
// refused. A fake getUserMedia put in before the page loads answers with an oscillator's stream, or
// rejects with NotAllowedError, and keeps every track it hands out.
// Heard: the level bar moves and the line reads BarkBot hears you. Refused: the line names the
// refusal. Closing Settings mid-test stops every track (control: they were live just before).
// Control: a gate scene (/gate/oracle-settings) keeps the captured row, no Test.
// The live page (/) against the stand-in Barkpark; Settings is opened from the account menu.

const fake = (mode) => `(() => {
  window.__mic = { asked: 0, tracks: [] };
  if (!navigator.mediaDevices) Object.defineProperty(navigator, 'mediaDevices', { value: {}, configurable: true });
  navigator.mediaDevices.getUserMedia = async () => {
    window.__mic.asked++;
    if (${JSON.stringify(mode)} === 'refuse') throw new DOMException('Permission denied', 'NotAllowedError');
    const ctx = new AudioContext();
    await ctx.resume().catch(() => {});
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    gain.gain.value = 0.5;
    const out = ctx.createMediaStreamDestination();
    osc.connect(gain).connect(out);
    osc.start();
    window.__mic.tracks.push(...out.stream.getTracks());
    return out.stream;
  };
})()`;

export async function micTest({ check, precondition, ev, open, base, page, click, key, wait, until, stub, host }) {
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
    return !!at;
  };
  const read = () => ev(() => {
    const d = document.querySelector('.overlay [role=dialog]');
    const m = d?.querySelector('[role=meter][aria-label="Microphone level"]');
    return {
      open: !!d,
      mic: !!d?.querySelector('[role=combobox][aria-label="Microphone"]'),
      test: d?.querySelector('button[aria-label="Test microphone"], button[aria-label="Stop microphone test"]')?.getAttribute('aria-label') ?? null,
      level: m ? Number(m.getAttribute('aria-valuenow')) : null,
      line: d?.querySelector('.mic-line')?.textContent ?? null,
      fake: window.__mic ? { asked: window.__mic.asked, tracks: window.__mic.tracks.map((t) => t.readyState) } : null,
    };
  });
  // One page load with the fake in `mode`, Settings open on General, Test pressed.
  const run = async (mode) => {
    const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: fake(mode) });
    stub.hosts = host(true);
    await open(`${base}/`);
    await until(async () => (await ev(() => !!document.querySelector('button[aria-label^="Open account menu"]'))), 30000, 'the live page').catch(() => {});
    await wait(300);
    await clickOn('button[aria-label^="Open account menu"]');
    await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
    await clickOn('.overlay [data-test-settings]');
    const before = await read();
    await clickOn('.overlay button[aria-label="Test microphone"]');
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    return before;
  };

  await page.send('Page.enable');

  // Heard: the bar moves while the test runs, then the line.
  const before = await run('hear');
  precondition('Settings opened on the live page with the Microphone row, its Test button and the fake getUserMedia', before.open && before.mic && before.test === 'Test microphone' && !!before.fake, before);
  const levels = [];
  for (let i = 0; i < 8; i++) { await wait(250); const l = (await read()).level; if (l !== null) levels.push(l); }
  await until(async () => !!(await read()).line, 14000, 'the test to end').catch(() => {});
  const heard = await read();
  check('Test with a microphone that hears an oscillator: the level bar shows sound while it runs, and after ten seconds the line reads BarkBot hears you and the button is Test again', levels.length > 0 && Math.max(...levels) > 5 && heard.line === 'BarkBot hears you' && heard.test === 'Test microphone' && heard.level === null, { levels, heard });
  check('the test that ended stopped every track it was given', heard.fake?.asked === 1 && heard.fake.tracks.length > 0 && heard.fake.tracks.every((t) => t === 'ended'), heard.fake);

  // Refused: the line names the refusal, no bar.
  await run('refuse');
  await until(async () => !!(await read()).line, 5000, 'the refusal line').catch(() => {});
  const refused = await read();
  check('Test with getUserMedia rejected NotAllowedError: the line says the browser was refused the microphone and how to allow it, never that it hears you', refused.fake?.asked === 1 && /^The browser was refused the microphone: allow it/.test(refused.line ?? '') && refused.level === null, refused);

  // Closing Settings mid-test stops every track.
  await run('hear');
  await wait(1000);
  const mid = await read();
  await key('Escape');
  await until(async () => !(await read()).open, 3000, 'Settings to close').catch(() => {});
  await wait(300);
  const shut = await read();
  check('closing Settings during a test stops every track of the stream (control: they were live and the test running just before)', mid.test === 'Stop microphone test' && mid.fake?.tracks.length > 0 && mid.fake.tracks.every((t) => t === 'live') && !shut.open && shut.fake?.tracks.every((t) => t === 'ended'), { mid, shut });

  // Control: a gate scene keeps the captured row.
  await open(`${base}/gate/oracle-settings`);
  await until(async () => (await read()).mic, 15000, 'the oracle Settings scene').catch(() => {});
  const gate = await read();
  check('control: the gate scene oracle-settings keeps the captured Microphone row with no Test button', gate.mic && gate.test === null, gate);
}
