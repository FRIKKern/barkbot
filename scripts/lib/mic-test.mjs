// Settings > General's Microphone Test on the live page (MicTest.tsx): Test asks for the microphone,
// a level bar moves with what comes in, and one line says whether BarkBot hears you or why not.
// Before this the row was a combobox that opened nothing, and a muted microphone could not be told
// from a refused one. getUserMedia is put in by the check: 'tone' answers with an oscillator's
// stream, 'quiet' (the control) with the same stream at gain 0, 'refuse' rejects NotAllowedError.
// The gate scene (/gate/oracle-settings) keeps the captured row with no Test.
const TEST = '.overlay .set-mic-controls > button.set-pill';

const fake = (mode) => {
  window.__mic = window.__mic ?? { asked: 0, streams: [] };
  window.__mic.mode = mode;
  navigator.mediaDevices.getUserMedia = async () => {
    window.__mic.asked++;
    if (window.__mic.mode === 'refuse') throw new DOMException('Permission denied', 'NotAllowedError');
    const ctx = new AudioContext();
    ctx.resume().catch(() => {});
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    gain.gain.value = window.__mic.mode === 'quiet' ? 0 : 1;
    const out = ctx.createMediaStreamDestination();
    osc.connect(gain).connect(out);
    osc.start();
    if (window.__mic.mode === 'mute') {
      const [track] = out.stream.getAudioTracks();
      Object.defineProperty(track, 'label', { value: 'Desk Mic' });
      window.__mic.mute = () => {
        gain.gain.value = 0;
        Object.defineProperty(track, 'muted', { value: true });
        track.dispatchEvent(new Event('mute'));
      };
    }
    window.__mic.streams.push(out.stream);
    return out.stream;
  };
};

export async function micTest({ check, precondition, ev, open, base, click, wait, until, stub, host }) {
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
      head: d?.querySelector('.set-head h2')?.textContent ?? null,
      button: d?.querySelector('.set-mic-controls > button.set-pill')?.textContent.trim() ?? null,
      level: m ? Number(m.getAttribute('aria-valuenow')) : null,
      line: d?.querySelector('.set-mic-line')?.textContent ?? null,
      said: d?.querySelector('.set-mic-said')?.textContent ?? null,
      asked: window.__mic?.asked ?? 0,
      tracks: (window.__mic?.streams ?? []).flatMap((s) => s.getTracks()).map((t) => t.readyState),
    };
  });
  const settings = async () => {
    await clickOn('button[aria-label^="Open account menu"]');
    await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
    await clickOn('.overlay [data-test-settings]');
  };
  // Test pressed, the bar sampled for about 1.5 s (its highest), then Stop.
  const listen = async (mode) => {
    await ev(fake, mode);
    await clickOn(TEST);
    await until(async () => (await read()).level !== null, 5000, 'the level bar').catch(() => {});
    let top = -1;
    const during = await read();
    for (let i = 0; i < 15; i++) { top = Math.max(top, (await read()).level ?? -1); await wait(100); }
    await clickOn(TEST);
    return { during, top, after: await read() };
  };

  stub.hosts = host(true);
  await open(`${base}/`);
  await until(async () => ev(() => !!document.querySelector('button[aria-label^="Open account menu"]')), 30000, 'the live page').catch(() => {});
  await wait(300);
  await settings();
  const start = await read();
  precondition('Settings > General is open on the live page with Test beside Microphone and no line yet', start.head === 'General' && start.button === 'Test' && start.line === null, start);

  const tone = await listen('tone');
  check("an oscillator stream: while listening the bar moves (above 20 of 100) and Stop is offered; after Stop the line reads 'BarkBot hears you', the bar is gone and every track is stopped",
    tone.during.button === 'Stop' && tone.top > 20 && /^BarkBot hears you( on .+)?$/.test(tone.after.line ?? '') && tone.after.level === null && tone.after.button === 'Test' && tone.after.tracks.length > 0 && tone.after.tracks.every((t) => t === 'ended'), tone);

  const quiet = await listen('quiet');
  check("control: the same stream at gain 0 keeps the bar at 0 and ends on 'No sound came in', never hears you",
    quiet.top === 0 && /^No sound came in/.test(quiet.after.line ?? '') && quiet.after.tracks.every((t) => t === 'ended'), quiet);

  await ev(fake, 'mute');
  await clickOn(TEST);
  await until(async () => (await read()).level > 20, 3000, 'sound before mute');
  await ev(() => window.__mic.mute());
  await until(async () => (await read()).level === 0, 3000, 'a quiet meter after mute');
  const muted = await read();
  precondition('the muted track is still live with Stop available', muted.tracks.at(-1) === 'live' && muted.button === 'Stop', muted);
  await clickOn(TEST);
  const stopped = await read();
  check('Stop shows and announces that the microphone is muted even after sound, then releases the track',
    stopped.line === 'Desk Mic is muted. Check the input and press Test again.' && stopped.said === stopped.line &&
    stopped.button === 'Test' && stopped.level === null && stopped.tracks.at(-1) === 'ended', stopped);

  await ev(fake, 'refuse');
  const asked = (await read()).asked;
  await clickOn(TEST);
  await until(async () => /refused/.test((await read()).line ?? ''), 5000, 'the refused line').catch(() => {});
  const refused = await read();
  check('getUserMedia rejected NotAllowedError: the line says the browser was refused the microphone and how to allow it, with no bar and Test offered again',
    refused.asked === asked + 1 && /refused the microphone/.test(refused.line ?? '') && /allow it/.test(refused.line ?? '') && refused.level === null && refused.button === 'Test', refused);

  await ev(fake, 'tone');
  await clickOn(TEST);
  await until(async () => (await read()).level !== null, 5000, 'the level bar').catch(() => {});
  const listening = await read();
  await clickOn('.overlay button[aria-label="Close dialog"]');
  await wait(300);
  const closed = await read();
  check('closing Settings while the test listens stops every track it was given (control: the newest track was live before Close)',
    listening.tracks.at(-1) === 'live' && !closed.open && closed.tracks.length === listening.tracks.length && closed.tracks.every((t) => t === 'ended'), { listening, closed });

  await open(`${base}/gate/oracle-settings`);
  await until(async () => ev(() => !!document.querySelector('[role=combobox][aria-label="Microphone"]')), 15000, 'the gate Settings').catch(() => {});
  const gate = await ev(() => ({ picker: !!document.querySelector('[role=combobox][aria-label="Microphone"]'), test: !!document.querySelector('.set-mic-controls') }));
  check('the gate scene keeps the captured Microphone row: the picker, no Test', gate.picker && !gate.test, gate);
}
