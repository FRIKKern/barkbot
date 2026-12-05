// Settings > General's Microphone Test, the end most people see (MicTest.tsx): left alone, the test
// listens for ten seconds (LISTEN_MS), then says whether BarkBot heard anything and lets every track
// go. mic-test.mjs ends each run with Stop or a refusal; this rule waits the ten seconds out, and
// checks the line a missing microphone gets. getUserMedia is put in by the check: 'tone' answers with
// an oscillator's stream, 'missing' rejects NotFoundError as a Mac with no input does.
const TEST = '.overlay .set-mic-controls > button.set-pill';

const fake = (mode) => {
  window.__mic = window.__mic ?? { asked: 0, streams: [] };
  window.__mic.mode = mode;
  navigator.mediaDevices.getUserMedia = async () => {
    window.__mic.asked++;
    if (window.__mic.mode === 'missing') throw new DOMException('Requested device not found', 'NotFoundError');
    const ctx = new AudioContext();
    ctx.resume().catch(() => {});
    const osc = ctx.createOscillator();
    const out = ctx.createMediaStreamDestination();
    osc.connect(out);
    osc.start();
    window.__mic.streams.push(out.stream);
    return out.stream;
  };
};

export async function micTestEnd({ check, precondition, ev, open, base, click, wait, until, stub, host }) {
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
      head: d?.querySelector('.set-head h2')?.textContent ?? null,
      button: d?.querySelector('.set-mic-controls > button.set-pill')?.textContent.trim() ?? null,
      level: m ? Number(m.getAttribute('aria-valuenow')) : null,
      line: d?.querySelector('.set-mic-line')?.textContent ?? null,
      asked: window.__mic?.asked ?? 0,
      tracks: (window.__mic?.streams ?? []).flatMap((s) => s.getTracks()).map((t) => t.readyState),
    };
  });

  stub.hosts = host(true);
  await open(`${base}/`);
  await until(async () => ev(() => !!document.querySelector('button[aria-label^="Open account menu"]')), 30000, 'the live page').catch(() => {});
  await wait(300);
  await clickOn('button[aria-label^="Open account menu"]');
  await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
  await clickOn('.overlay [data-test-settings]');
  const start = await read();
  precondition('Settings > General is open on the live page with Test beside Microphone and no line yet', start.head === 'General' && start.button === 'Test' && start.line === null, start);

  // Test pressed and left alone. The ten seconds start before the bar shows, so times are counted
  // from the first sight of the bar: at 5 s it must still listen, by 10.5 s it must have ended.
  await ev(fake, 'tone');
  await clickOn(TEST);
  await until(async () => (await read()).level !== null, 5000, 'the level bar').catch(() => {});
  const shown = Date.now();
  await wait(5000 - (Date.now() - shown));
  const half = await read();
  check("control: 5 s into a Test left alone it still reads 'Listening for ten seconds', with the bar, Stop and a live track",
    /^Listening for ten seconds/.test(half.line ?? '') && half.level !== null && half.button === 'Stop' && half.tracks.at(-1) === 'live', half);
  await wait(10500 - (Date.now() - shown));
  const ended = await read();
  check("an oscillator stream left alone: after 10.5 s the line reads 'BarkBot hears you', the bar is gone, every track is stopped and Test is back",
    /^BarkBot hears you( on .+)?$/.test(ended.line ?? '') && ended.level === null && ended.button === 'Test' && ended.tracks.length > 0 && ended.tracks.every((t) => t === 'ended'), ended);

  await ev(fake, 'missing');
  const asked = (await read()).asked;
  await clickOn(TEST);
  await until(async () => /^No microphone/.test((await read()).line ?? ''), 5000, 'the no-microphone line').catch(() => {});
  const missing = await read();
  check("getUserMedia rejecting NotFoundError says 'No microphone was found' and how to connect one, with no bar and Test offered again",
    missing.asked === asked + 1 && /^No microphone was found/.test(missing.line ?? '') && /connect one/.test(missing.line ?? '') && missing.level === null && missing.button === 'Test', missing);
}
