// Settings > General's Microphone Test on the live page (MicTest.tsx): Test asks for the microphone,
// a level bar moves with what comes in, and one line says whether BarkBot hears you or why not.
// Before this the row was a combobox that opened nothing, and a muted microphone could not be told
// from a refused one. getUserMedia is put in by the check: 'tone' answers with an oscillator's
// stream, 'quiet' (the control) with the same stream at gain 0, 'refuse' rejects NotAllowedError.
// The gate scene (/gate/oracle-settings) keeps the captured row with no Test.
const TEST = '.overlay .set-mic-controls > button.set-pill';

// Synthetic events have no default activation. Model both browser paths explicitly:
// Chrome/Safari can skip the Space click after Enter. The reverse control models
// a browser that still activates on Space up. A suppressed pointer click stays absent too.
async function across(selector, by, when, clickAs = 'pointer') {
  const noClick = when === 'next Enter' || when === 'next click' || when === 'next screen reader click';
  const heldTest = when === 'reverse' || noClick;
  const button = document.querySelector(selector);
  const dialog = button.closest('[role=dialog]');
  const label = () => button.textContent.trim();
  const line = () => dialog.querySelector('.set-mic-line')?.textContent;
  const said = () => dialog.querySelector('.set-mic-said > span');
  const meter = () => dialog.querySelector('[role=meter][aria-label="Microphone level"]');
  const assert = (ok, why) => { if (!ok) throw new Error(`${by} ${when} (${clickAs}): ${why}`); };
  assert(label() === 'Test' && !meter(), 'must start idle');
  const media = navigator.mediaDevices;
  const original = Object.getOwnPropertyDescriptor(media, 'getUserMedia');
  const later = window.setTimeout;
  const waitFor = async (ready, what) => {
    if (ready()) return;
    let timer, observer;
    try {
      await new Promise((resolve, reject) => {
        observer = new MutationObserver(() => { if (ready()) resolve(); });
        observer.observe(dialog, { subtree: true, childList: true, characterData: true });
        timer = later(() => reject(new Error(`No ${what} for ${by} ${when}`)), 5000);
      });
    } finally {
      observer?.disconnect();
      clearTimeout(timer);
    }
  };
  const pointer = (type, kind = by === 'pointer' ? 'mouse' : by, id = kind === 'mouse' ? 1 : 7) => new PointerEvent(type, {
    bubbles: true, cancelable: true, isPrimary: true, pointerType: kind, pointerId: id,
    button: 0, buttons: type === 'pointerdown' ? 1 : 0, detail: type === 'click' ? 1 : 0,
  });
  const space = (type, repeat = false) => new KeyboardEvent(type, { bubbles: true, cancelable: true, key: ' ', code: 'Space', repeat });
  let held = false;
  const down = () => {
    held = true;
    assert(button.dispatchEvent(by === 'Space' ? space('keydown') : pointer('pointerdown')), 'first press cancelled');
  };
  const clicks = [];
  const seen = (e) => { clicks.push(e); };
  const plain = (detail) => new MouseEvent('click', { bubbles: true, cancelable: true, detail });
  const click = (expected = by === 'Space' ? 0 : 1, event) => {
    assert(document.querySelector(selector) === button && !button.disabled, 'button replaced or disabled under the press');
    const prior = clicks.length;
    if (event) button.dispatchEvent(event);
    else if (expected === 0) button.click();
    else button.dispatchEvent(pointer('click'));
    assert(clicks.length === prior + 1 && clicks[prior].detail === expected, 'missing single click');
    if (event) assert(clicks[prior] === event, 'wrong click delivered');
  };
  const enter = (event) => {
    const key = (type) => new KeyboardEvent(type, { bubbles: true, cancelable: true, key: 'Enter', code: 'Enter' });
    assert(document.activeElement === button, 'Enter needs focus');
    try {
      assert(button.dispatchEvent(key('keydown')), 'Enter cancelled');
      click(0, event);
    } finally {
      button.dispatchEvent(key('keyup'));
    }
  };
  const release = () => {
    assert(button.dispatchEvent(by === 'Space' ? space('keyup') : pointer('pointerup')), 'release cancelled');
    held = false;
  };
  // Queue behind the release's own zero-delay timer on the same task source.
  const nextTask = () => new Promise((resolve) => later(resolve));
  const before = document.activeElement;
  const ctx = new AudioContext();
  const tracks = [];
  let asked = 0, end, stops = 0, restoreStop;
  try {
    button.focus({ preventScroll: true });
    button.addEventListener('click', seen);
    media.getUserMedia = async () => {
      asked++;
      const { stream } = ctx.createMediaStreamDestination();
      tracks.push(...stream.getTracks());
      // Hold only the deadline scheduled on this grant. Leave the meter and all other delays alone.
      window.setTimeout = (fn, ms, ...args) => {
        if (ms !== 10_000) return later(fn, ms, ...args);
        window.setTimeout = later;
        end = fn;
        return -1;
      };
      return stream;
    };
    down();
    assert(asked === 0, 'Test started on down');
    if (heldTest) enter();
    else {
      release();
      click();
    }
    await waitFor(() => label() === 'Stop' && meter() && /^Listening/.test(line()) && said()?.textContent === line(), 'listening state');
    assert(asked === 1 && tracks.length === 1 && tracks[0].readyState === 'live' && typeof end === 'function', 'need one live grant and its deadline');
    if (!heldTest) {
      down();
      assert(tracks[0].readyState === 'live' && label() === 'Stop', 'stopped before release or timeout');
    }
    let result, announcement;
    const dropped = when === 'cancel' || when === 'outside' || when === 'blur';
    if (dropped) {
      if (when === 'cancel') button.dispatchEvent(pointer('pointercancel'));
      if (when === 'outside') dialog.dispatchEvent(pointer('pointerup'));
      if (when === 'blur') {
        dialog.querySelector('[aria-label="Close dialog"]').focus({ preventScroll: true });
        assert(document.activeElement !== button, 'Space kept focus');
        document.activeElement.dispatchEvent(space('keyup'));
      }
      held = false;
      assert(tracks[0].readyState === 'live', 'dropping the press stopped the test');
    }
    if (when === 'late' || dropped) {
      end();
      await waitFor(() => label() === 'Test' && !meter() && /^No sound came in/.test(line()) && said()?.textContent === line(), 'timeout result');
      assert(asked === 1 && tracks[0].readyState === 'ended', 'timeout did not release the only grant');
      result = line();
      announcement = said();
      if (!dropped && by === 'Space') assert(!button.dispatchEvent(space('keydown', true)), 'held Space repeated');
    }
    assert(asked === 1, 'second request before the click');
    if (dropped) click(); // no preceding down of its own
    else if (noClick) {
      release();
      await nextTask();
      assert(clicks.length === 1 && asked === 1 && label() === 'Stop' && meter() && tracks[0].readyState === 'live', 'expected only Enter before the next activation');
      const track = tracks[0];
      const stop = track.stop;
      const own = Object.getOwnPropertyDescriptor(track, 'stop');
      restoreStop = () => { if (own) Object.defineProperty(track, 'stop', own); else delete track.stop; };
      track.stop = () => { stops++; stop.call(track); };
      if (when === 'next Enter') enter(by === 'touch' ? plain(0) : undefined);
      else if (when === 'next screen reader click') click(0, plain(0));
      else if (by === 'Space') click(0);
      else click(1, pointer('click', 'mouse')); // independent ID, no new down to mask a stale release
    } else {
      release();
      if (by === 'touch' || by === 'pen') await nextTask(); // let the release timer run before the click
      if (clickAs === 'pointer') click();
      else if (clickAs === 'mouse') {
        click(1, pointer('click', 'mouse', 7));
        assert(clicks.at(-1).pointerType === 'mouse' && clicks.at(-1).pointerId === 7, 'need mouse with the touch ID');
      } else {
        assert(clickAs === 'MouseEvent', 'unknown click model');
        click(1, plain(1));
        assert(!('pointerType' in clicks.at(-1)) && !('pointerId' in clicks.at(-1)), 'need a plain MouseEvent');
      }
    }
    // Cross a task boundary after the click. Asking and stopping both act synchronously in micRun.
    await nextTask();
    if (when === 'early' || (noClick && stops)) await waitFor(() => label() === 'Test' && !meter() && /^No sound came in/.test(line()), 'Stop result');
    if (asked > 1) await waitFor(() => label() === 'Stop' && meter() && /^Listening/.test(line()), 'second grant');
    return {
      asked, stops, button: label(), meter: !!meter(), line: line(), tracks: tracks.map((t) => t.readyState),
      kept: !!result && result === line() && announcement === said() && said()?.textContent === result,
    };
  } finally {
    try {
      button.removeEventListener('click', seen);
      restoreStop?.();
      if (held && by === 'Space') button.blur();
      if (held && by !== 'Space') button.dispatchEvent(pointer('pointercancel'));
      if (noClick && by === 'touch') {
        // A standalone activation leaves the unclaimed tap in place. Clear it for the next case.
        button.dispatchEvent(pointer('pointerdown'));
        button.dispatchEvent(pointer('pointercancel'));
      }
      if (label() === 'Stop') button.click();
      await waitFor(() => label() === 'Test' && !meter(), 'idle button after cleanup');
    } finally {
      window.setTimeout = later;
      if (original) Object.defineProperty(media, 'getUserMedia', original);
      else delete media.getUserMedia;
      tracks.forEach((t) => t.stop());
      before?.focus({ preventScroll: true });
      await ctx.close();
    }
  }
}

const fake = (mode) => {
  if (!window.__mic) {
    const original = Object.getOwnPropertyDescriptor(navigator.mediaDevices, 'getUserMedia');
    window.__mic = {
      asked: 0, streams: [], contexts: [],
      async restore() {
        if (original) Object.defineProperty(navigator.mediaDevices, 'getUserMedia', original);
        else delete navigator.mediaDevices.getUserMedia;
        delete window.__mic;
        this.streams.forEach((s) => s.getTracks().forEach((t) => t.stop()));
        await Promise.all(this.contexts.map((ctx) => ctx.close()));
      },
    };
  }
  window.__mic.mode = mode;
  navigator.mediaDevices.getUserMedia = async () => {
    window.__mic.asked++;
    if (window.__mic.mode === 'refuse') throw new DOMException('Permission denied', 'NotAllowedError');
    const ctx = new AudioContext();
    window.__mic.contexts.push(ctx);
    ctx.resume().catch(() => {});
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    gain.gain.value = window.__mic.mode === 'quiet' ? 0 : 1;
    const out = ctx.createMediaStreamDestination();
    osc.connect(gain).connect(out);
    osc.start();
    window.__mic.streams.push(out.stream);
    return out.stream;
  };
};

async function liveTest({ check, precondition, ev, click, wait, until }) {
  const clickOn = async (sel, text = '') => {
    let at;
    await until(async () => {
      at = await ev((s, prefix) => {
        const e = [...document.querySelectorAll(s)].find((r) => r.textContent.trim().startsWith(prefix));
        if (!e) return null;
        e.scrollIntoView({ block: 'nearest' });
        const r = e.getBoundingClientRect();
        const x = r.x + r.width / 2, y = r.y + r.height / 2;
        return e.contains(document.elementFromPoint(x, y)) ? [x, y] : null;
      }, sel, text);
      return !!at;
    }, 5000, `clickable ${text || sel}`);
    await click(...at);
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
      asked: window.__mic?.asked ?? 0,
      tracks: (window.__mic?.streams ?? []).flatMap((s) => s.getTracks()).map((t) => t.readyState),
    };
  });
  const settings = async () => {
    await clickOn('button[aria-label^="Open account menu"]');
    await clickOn('.overlay [role=menuitem]', 'Settings');
    await until(async () => (await read()).button === 'Test', 5000, 'Microphone Test in Settings');
  };
  // Test pressed, the bar sampled for about 1.5 s (its highest), then Stop.
  const listen = async (mode) => {
    await ev(fake, mode);
    await clickOn(TEST);
    await until(async () => (await read()).level !== null, 5000, 'the level bar');
    let top = -1;
    const during = await read();
    for (let i = 0; i < 15; i++) { top = Math.max(top, (await read()).level ?? -1); await wait(100); }
    await clickOn(TEST);
    await until(async () => (await read()).button === 'Test', 5000, 'the result after Stop');
    return { during, top, after: await read() };
  };

  await until(() => ev(() => !!document.querySelector('button[aria-label^="Open account menu"]')), 30000, 'the live page');
  await settings();
  const start = await read();
  precondition('Settings > General is open on the live page with Test beside Microphone and no line yet', start.head === 'General' && start.button === 'Test' && start.line === null, start);

  const stopped = (s) => s.asked === 1 && s.button === 'Test' && !s.meter && /^No sound came in/.test(s.line) && s.tracks.length === 1 && s.tracks[0] === 'ended';
  const checkPress = async (by, name, clickAs = 'pointer') => {
    const early = await ev(across, TEST, by, 'early', clickAs);
    check(`control: ${name} on Stop before the deadline ends the test and releases the microphone`, stopped(early), early);
    const late = await ev(across, TEST, by, 'late', clickAs);
    check(`${name} held on Stop past the deadline keeps the same result and announcement without a second request`, stopped(late) && late.kept, late);
    const reverse = await ev(across, TEST, by, 'reverse', clickAs);
    check(`${name} held on Test never stops a test started by Enter in a browser that clicks on release`,
      reverse.asked === 1 && reverse.button === 'Stop' && reverse.meter && reverse.tracks.length === 1 && reverse.tracks[0] === 'live', reverse);
  };
  for (const by of ['pointer', 'Space', 'touch']) {
    await checkPress(by, by === 'touch' ? 'Chromium: touch' : by);
    for (const drop of by === 'Space' ? ['blur'] : ['cancel', 'outside']) {
      const next = await ev(across, TEST, by, drop);
      check(`${by} dropped by ${drop} leaves the next standalone click free to start a test`,
        next.asked === 2 && next.button === 'Stop' && next.meter && next.tracks.length === 2 && next.tracks[0] === 'ended' && next.tracks[1] === 'live', next);
    }
  }

  const safari = 'iPhone/iPad Safari model from WebKit source and bug 282988, not tried on a phone';
  await checkPress('touch', `${safari} (18.2, 'mouse' with the finger's ID): touch`, 'mouse');
  await checkPress('touch', `${safari} (before 18.2, MouseEvent without pointer type or ID): touch`, 'MouseEvent');
  await checkPress('pen', 'Browser with a delayed pen click: pen');

  for (const when of ['next Enter', 'next screen reader click']) {
    const next = await ev(across, TEST, 'touch', when);
    check(`touch released without a click: ${when} with detail zero and no ID stops listening once`,
      stopped(next) && next.stops === 1, next);
  }
  const byEnter = await ev(across, TEST, 'Space', 'next Enter');
  check('Chrome/Safari: Space held on Test, Enter starts it, Space up gives no click, the next Enter stops it once',
    stopped(byEnter) && byEnter.stops === 1, byEnter);
  for (const by of ['Space', 'pointer', 'touch']) {
    const next = await ev(across, TEST, by, 'next click');
    const browser = by === 'Space' ? 'Chrome/Safari after Enter' : 'a browser that suppresses the click after a drag or long press';
    check(`${browser}: ${by} released over Stop without a click leaves a later standalone click free to stop once`,
      stopped(next) && next.stops === 1, next);
  }

  const tone = await listen('tone');
  check("an oscillator stream: while listening the bar moves (above 20 of 100) and Stop is offered; after Stop the line reads 'BarkBot hears you', the bar is gone and every track is stopped",
    tone.during.button === 'Stop' && tone.top > 20 && /^BarkBot hears you( on .+)?$/.test(tone.after.line ?? '') && tone.after.level === null && tone.after.button === 'Test' && tone.after.tracks.length > 0 && tone.after.tracks.every((t) => t === 'ended'), tone);

  const quiet = await listen('quiet');
  check("control: the same stream at gain 0 keeps the bar at 0 and ends on 'No sound came in', never hears you",
    quiet.top === 0 && /^No sound came in/.test(quiet.after.line ?? '') && quiet.after.tracks.every((t) => t === 'ended'), quiet);

  await ev(fake, 'refuse');
  const asked = (await read()).asked;
  await clickOn(TEST);
  await until(async () => /refused/.test((await read()).line ?? ''), 5000, 'the refused line');
  const refused = await read();
  check('getUserMedia rejected NotAllowedError: the line says the browser was refused the microphone and how to allow it, with no bar and Test offered again',
    refused.asked === asked + 1 && /refused the microphone/.test(refused.line ?? '') && /allow it/.test(refused.line ?? '') && refused.level === null && refused.button === 'Test', refused);

  await ev(fake, 'tone');
  await clickOn(TEST);
  await until(async () => (await read()).level !== null, 5000, 'the level bar');
  const listening = await read();
  await clickOn('.overlay button[aria-label="Close dialog"]');
  await until(async () => { const s = await read(); return !s.open && s.tracks.at(-1) === 'ended'; }, 5000, 'Settings closed and microphone released');
  const closed = await read();
  check('closing Settings while the test listens stops every track it was given (control: the newest track was live before Close)',
    listening.tracks.at(-1) === 'live' && !closed.open && closed.tracks.length === listening.tracks.length && closed.tracks.every((t) => t === 'ended'), { listening, closed });
}

export async function micTest(args) {
  const { check, ev, open, base, until, stub, host } = args;
  const previous = stub.hosts;
  try {
    stub.hosts = host(true);
    await open(`${base}/`);
    try {
      await liveTest(args);
    } finally {
      await ev(() => window.__mic?.restore());
    }
  } finally {
    stub.hosts = previous;
  }
  await open(`${base}/gate/oracle-settings`);
  await until(() => ev(() => !!document.querySelector('[role=combobox][aria-label="Microphone"]')), 15000, 'the gate Settings');
  const gate = await ev(() => ({ picker: !!document.querySelector('[role=combobox][aria-label="Microphone"]'), test: !!document.querySelector('.set-mic-controls') }));
  check('the gate scene keeps the captured Microphone row: the picker, no Test', gate.picker && !gate.test, gate);
}
