// Settings > General's Microphone row names the input BarkBot hears (MicTest.tsx): it reads System
// Default until Test is given the microphone, then System Default (<the track's label>), and the
// result line names it too. Before this the row always read System Default, so 'No sound came in'
// never said which input was silent. getUserMedia is put in by the check, as mic-test.mjs does:
// 'tone' answers with an oscillator's stream whose track is labelled Test Mic, 'refuse' (the
// control) rejects NotAllowedError. enumerateDevices answers nothing, so the name is the track's.
const TEST = '.overlay .set-mic-controls > button.set-pill';

const fake = (mode) => {
  window.__micName = window.__micName ?? { streams: [] };
  window.__micName.mode = mode;
  navigator.mediaDevices.enumerateDevices = async () => [];
  navigator.mediaDevices.getUserMedia = async () => {
    if (window.__micName.mode === 'refuse') throw new DOMException('Permission denied', 'NotAllowedError');
    const ctx = new AudioContext();
    ctx.resume().catch(() => {});
    const osc = ctx.createOscillator();
    const out = ctx.createMediaStreamDestination();
    osc.connect(out);
    osc.start();
    for (const t of out.stream.getAudioTracks()) Object.defineProperty(t, 'label', { value: 'Test Mic' });
    window.__micName.streams.push(out.stream);
    return out.stream;
  };
};

export async function micName({ check, precondition, ev, open, base, click, wait, until, stub, host }) {
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
    return !!at;
  };
  const read = () => ev(() => {
    const d = document.querySelector('.overlay [role=dialog]');
    return {
      head: d?.querySelector('.set-head h2')?.textContent ?? null,
      row: d?.querySelector('[role=combobox][aria-label="Microphone"]')?.textContent.trim() ?? null,
      button: d?.querySelector('.set-mic-controls > button.set-pill')?.textContent.trim() ?? null,
      line: d?.querySelector('.set-mic-line')?.textContent ?? null,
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
  precondition('Settings > General is open on the live page, the Microphone row reads System Default with Test beside it', start.head === 'General' && start.row === 'System Default' && start.button === 'Test', start);

  await ev(fake, 'refuse');
  await clickOn(TEST);
  await until(async () => /refused/.test((await read()).line ?? ''), 5000, 'the refused line').catch(() => {});
  const refused = await read();
  check('control: getUserMedia refused, the row stays System Default and the line names no input',
    refused.row === 'System Default' && /refused the microphone/.test(refused.line ?? '') && !/Test Mic/.test(refused.line ?? ''), refused);

  await ev(fake, 'tone');
  await clickOn(TEST);
  await until(async () => (await read()).button === 'Stop', 5000, 'listening').catch(() => {});
  await wait(500);
  const during = await read();
  await clickOn(TEST);
  const after = await read();
  check("a track labelled Test Mic: after Test the row reads 'System Default (Test Mic)' and the result line names Test Mic",
    during.row === 'System Default (Test Mic)' && after.row === 'System Default (Test Mic)' && after.button === 'Test' && after.line === 'BarkBot hears you on Test Mic', { during, after });
  await ev(() => (window.__micName?.streams ?? []).forEach((s) => s.getTracks().forEach((t) => t.stop())));
  await clickOn('.overlay button[aria-label="Close dialog"]');
}
