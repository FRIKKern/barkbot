// A separate document, draft store, bot and stream even on retry. As in tabs-prefs.mjs,
// dispose the whole context so the runner's page, storage and listeners stay its own.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { leftDialogs } from './left-dialog.mjs';

function install() {
  const mics = [], events = [];
  class Mic {
    start() {
      if (mics.includes(this)) throw Error('reused recognizer');
      mics.push(this);
      this.calls = ['start'];
    }
    stop() { this.calls.push('stop'); }
    abort() { this.calls.push('abort'); }
    end() { this.calls.push('end'); this.onend(); }
  }
  class Utterance {
    constructor(text) { this.text = text; }
  }
  const synth = {
    getVoices: () => [{ name: 'Sample', lang: 'en-US', voiceURI: 'sample' }],
    speak(u) { events.push(u.text); this.speaking = true; },
    cancel() { events.push(null); this.speaking = false; },
    speaking: false, pending: false,
  };
  const one = (selector) => {
    const all = document.querySelectorAll(selector);
    if (all.length !== 1) throw new Error(selector + ': expected one, got ' + all.length);
    return all[0];
  };
  const saved = new Map();
  const restore = () => {
    try {
      for (const m of mics) if (!m.calls.includes('end')) {
        if (m.calls.length === 1) m.abort();
        m.end();
      }
      if (synth.speaking) synth.cancel();
    } finally {
      for (const [key, desc] of saved) {
        if (desc) Object.defineProperty(window, key, desc);
        else delete window[key];
      }
    }
  };
  const probe = { one, mics, events, restore };
  try {
    for (const [key, value] of Object.entries({
      SpeechRecognition: Mic, webkitSpeechRecognition: Mic, speechSynthesis: synth,
      SpeechSynthesisUtterance: Utterance, __voiceProbe: probe,
    })) {
      saved.set(key, Object.getOwnPropertyDescriptor(window, key));
      Object.defineProperty(window, key, { configurable: true, value });
    }
    return window.SpeechRecognition === Mic && window.webkitSpeechRecognition === Mic &&
      window.speechSynthesis === synth && window.SpeechSynthesisUtterance === Utterance && synth.getVoices().length === 1;
  } catch (e) { restore(); throw e; }
}

export async function voicePage({ open, base, until, stub, host, session, rec, check }, name, language, run, attach) {
  const { connect, chromeJson } = open;
  const bot = randomUUID(), sid = randomUUID(), row = 'Sample ' + sid;
  const before = { ...stub }, errors = [];
  const fault = (e) => errors.push(e.stack ?? String(e));
  let browser, browserContextId, page;
  const ev = (fn, ...args) => page.evaluate(fn, ...args);
  const streams = () => stub.streams.filter((r) => r.sid === sid && !r.destroyed && !r.writableEnded);
  try {
    browser = await connect(await chromeJson('version'));
    ({ browserContextId } = await browser.send('Target.createBrowserContext', { disposeOnDetach: true }));
    const { targetId } = await browser.send('Target.createTarget', { browserContextId, url: 'about:blank' });
    let tab;
    await until(async () => (tab = (await chromeJson('list')).find((t) => t.id === targetId)), 20000, 'the voice tab');
    page = await connect(tab);
    await page.send('Page.bringToFront');
    const hosts = host(true), pictures = new Map();
    const rows = [{ seq: 1, role: 'user', source_markdown: row, attachments: attach?.(sid, pictures) }];
    Object.assign(stub, {
      hosts, sessions: [session(sid)], fleet: null, pictures, rowsBy: new Map([[sid, rows]]),
      prefs: new Map([
        ['barkbot.bots', { ids: [bot] }], ['barkbot.bot.' + bot, rec('Sample', hosts[0].id, sid)],
        ['barkbot.voice.' + bot, { language, voice: 'Helix', speed: 1 }], ['barkbot.settings', { notify: false }],
      ]),
      fail: new Map(), failShow: new Map(), idem: new Map(), opened: [], lastIds: [], shown: [],
      fullReads: [], rowReads: [], readKeys: [], writes: [], sent: [], to: [], keyed: [],
      failedSends: [], refused: [], uploads: [], holdSend: false, holdDrop: false, holdTake: false,
    });
    const leave = leftDialogs(page, { owner: () => name, fault });
    const offset = stub.opened.length;
    await leave(() => page.send('Page.navigate', { url: base + '/?bot=' + bot }));
    await until(() => stub.opened.slice(offset).includes(sid) && streams().length === 1 && stub.readKeys.includes('barkbot.voice.' + bot) && ev((bot, row) => {
      const box = document.querySelector('main .prompt');
      return new URLSearchParams(location.search).get('bot') === bot && box?.dataset.bot === bot &&
        box.isContentEditable && box.getClientRects().length && !box.closest('[inert]') && box.textContent === '' &&
        document.querySelector('.transcript')?.dataset.botId === bot &&
        document.querySelector('.transcript .bubble-user .bubble-text')?.textContent === row;
    }, bot, row), 30000, name + ' to open its own stream, stored row and empty Prompt');
    assert.ok(await ev(install), 'recognizer and ready speech stand-ins');
    const [stream] = streams();
    assert.ok(stream);
    await run({ ev, page, stream, sid });
    // A later turn can also open a temporary stream to look for a question from another device.
    assert.ok(streams().includes(stream), 'the original conversation stream is still open');
  } catch (e) { fault(e); }
  finally {
    try { await page?.evaluate(() => window.__voiceProbe?.restore()); } catch (e) { fault(e); }
    try {
      page?.close();
      if (browserContextId) await browser.send('Target.disposeBrowserContext', { browserContextId });
      await until(() => !stub.streams.some((r) => r.sid === sid), 20000, 'the voice tab to release its stream');
    } catch (e) { fault(e); }
    browser?.close();
    Object.assign(stub, before);
    if (!('lastIds' in before)) delete stub.lastIds;
    try { await open.page.send('Page.bringToFront'); } catch (e) { fault(e); }
  }
  check(name, errors.length === 0, { errors });
}
