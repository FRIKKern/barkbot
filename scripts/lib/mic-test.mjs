// Settings > General's Microphone Test (MicTest.tsx) says whether the microphone is heard or refused.
// A fake getUserMedia put in before the page loads answers with an oscillator stream whose loudness
// swings every 300 ms (tone), the same stream at gain 0 (silent), or a NotAllowedError (refused).
// tone: the level bar moves and the line reads "BarkBot hears you"; silent: the line says no sound came
// in (control: the same test, nothing heard); refused: the line names the refusal and no bar shows.
// Closing Settings mid-test stops every track the test was given. The live page only.

const fake = (mode) => `(() => {
  window.__mic = { asked: 0, tracks: [] };
  if (!navigator.mediaDevices) Object.defineProperty(navigator, 'mediaDevices', { value: {} });
  navigator.mediaDevices.getUserMedia = async () => {
    window.__mic.asked++;
    if (${JSON.stringify(mode)} === 'refused') throw new DOMException('Permission denied', 'NotAllowedError');
    const ctx = new AudioContext();
    ctx.resume().catch(() => {});
    const osc = ctx.createOscillator(), gain = ctx.createGain(), dest = ctx.createMediaStreamDestination();
    gain.gain.value = 0;
    if (${JSON.stringify(mode)} === 'tone') { let loud = true; setInterval(() => { gain.gain.value = loud ? 0.5 : 0.05; loud = !loud; }, 300); gain.gain.value = 0.5; }
    osc.connect(gain).connect(dest); osc.start();
    window.__mic.tracks.push(...dest.stream.getTracks());
    return dest.stream;
  };
})()`;

export async function micTest({ check, precondition, ev, open, base, page, click, wait, until, stub, host }) {
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
    return !!at;
  };
  const read = () => ev(() => {
    const d = document.querySelector('.overlay [role=dialog]');
    return {
      open: !!d,
      button: d?.querySelector('.set-mic-button')?.textContent.trim() ?? null,
      level: d?.querySelector('[role=meter][aria-label="Microphone level"]')?.getAttribute('aria-valuenow') ?? null,
      line: d?.querySelector('.set-mic-line')?.textContent.trim() ?? null,
      asked: window.__mic?.asked ?? null,
      tracks: (window.__mic?.tracks ?? []).map((t) => t.readyState),
    };
  });
  // One page load with the fake on `mode`, Settings opened from the account menu (General), Test pressed.
  const run = async (mode, { sample = 0, finish = true } = {}) => {
    const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: fake(mode) });
    stub.hosts = host(true);
    await open(`${base}/`);
    await until(() => ev(() => !!document.querySelector('button[aria-label^="Open account menu"]')), 30000, 'the live page').catch(() => {});
    await wait(300);
    await clickOn('button[aria-label^="Open account menu"]');
    await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
    await clickOn('.overlay [data-test-settings]');
    const before = await read();
    await clickOn('.overlay .set-mic-button');
    const levels = [];
    for (let i = 0; i < sample; i++) { await wait(200); levels.push((await read()).level); }
    if (finish) await until(async () => (await read()).line !== null, 15000, 'the test to end').catch(() => {});
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    return { before, levels, after: await read() };
  };

  await page.send('Page.enable');
  const tone = await run('tone', { sample: 10 });
  precondition('the live page opened Settings on General with a Test button beside Microphone, and Test asked for the microphone once', tone.before.open && tone.before.button === 'Test' && tone.after.asked === 1, tone);
  const levels = tone.levels.filter((l) => l !== null).map(Number);
  check('with getUserMedia answered by an oscillator stream whose loudness swings, the level bar shows and moves (more than one level, one above 0), then the line reads "BarkBot hears you" and every track is stopped', levels.length >= 5 && new Set(levels).size > 1 && Math.max(...levels) > 0 && tone.after.line === 'BarkBot hears you' && tone.after.tracks.length > 0 && tone.after.tracks.every((s) => s === 'ended') && tone.after.button === 'Test', { levels, after: tone.after });

  const silent = await run('silent');
  check('control: the same stream at gain 0 ends on "No sound came in: check the input in System Settings > Sound", not "hears you"', silent.after.asked === 1 && /^No sound came in: check the input in System Settings > Sound/.test(silent.after.line ?? ''), silent.after);

  const refused = await run('refused');
  check('with getUserMedia rejected NotAllowedError the line says the browser was refused the microphone and how to allow it, and no level bar shows', refused.after.asked === 1 && /^The browser was refused the microphone: allow it/.test(refused.after.line ?? '') && refused.after.level === null, refused.after);

  // Settings closed mid-test: every track the test was given ends at once.
  const closed = await run('tone', { sample: 3, finish: false });
  const mid = await read();
  await clickOn('.overlay [role=dialog] button[aria-label="Close dialog"]');
  await wait(300);
  const gone = await read();
  precondition('the test was listening (Stop showing, its tracks live) when Settings was closed', mid.button === 'Stop' && mid.tracks.length > 0 && mid.tracks.every((s) => s === 'live'), { closed: closed.levels, mid });
  check('closing Settings mid-test stops every track of the microphone stream (control: they were live just before)', !gone.open && gone.tracks.length === mid.tracks.length && gone.tracks.every((s) => s === 'ended'), { mid, gone });
}
