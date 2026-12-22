// Gate A's fixed speech voices (lib/gate-voices.mjs): which voice cards the Voice dialog dims with them,
// run through the app's own rule (app/src/chat/speak.ts voiceLines, which VoiceDialog.tsx draws), against
// the oracle's captured cards; and that the stub stays out of the app. Node only: no browser.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { join } from 'node:path';
import { test } from 'node:test';
import vm from 'node:vm';
import { path, readState } from './lib/data.mjs';
import { GATE_VOICES_FLAG, fireVoicesChanged, gateVoices, gateVoicesScript } from './lib/gate-voices.mjs';

// speak.ts imports '../components/overlays/data' without its extension, as Vite allows.
const source = new URL('../app/src/', import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.startsWith(source) && specifier.startsWith('.') && !specifier.endsWith('.ts')) return next(`${specifier}.ts`, context);
    return next(specifier, context);
  },
});
// systemVoice falls back to the page's language: the app's <html lang="en"> (routes/__root.tsx).
globalThis.document = { documentElement: { lang: 'en' } };
const { voiceLines } = await import('../app/src/chat/speak.ts');
const { voices } = await import('../app/src/components/overlays/data.ts');
const names = voices.map(([n]) => n);

// The stub as a gate page gets it: its init script run in a window of its own.
function stubWindow() {
  const window = { EventTarget, Event };
  window.window = window;
  vm.runInNewContext(gateVoicesScript, window);
  return window;
}
const dimmed = (lines) => Object.keys(lines).filter((n) => lines[n].like);

// The voice cards a capture holds: each voice name drawn at the name's size (14px), with its colour.
const STATES = readdirSync(path('fixtures', 'states')).filter((f) => /^oracle-voice-picker.*\.json$/.test(f));
const cardsOf = (file) => readState(file).elements.filter((e) => names.includes(e.text) && e.style?.['font-size'] === '14px');

test('the captures: every voice name the oracle draws is in full ink, so none is "alike" there', () => {
  assert.deepEqual(STATES.sort(), ['oracle-voice-picker-end.json', 'oracle-voice-picker-start.json', 'oracle-voice-picker.json']);
  for (const f of STATES) {
    const cards = cardsOf(f);
    assert.ok(cards.length >= 8, `${f}: ${cards.length} voice names`);
    for (const c of cards) assert.equal(c.style.color, 'rgb(245, 245, 245)', `${f}: ${c.text}`);
  }
});

test('the fixed list: one distinct en-US voice per voice name', () => {
  assert.ok(gateVoices.length >= names.length, `${gateVoices.length} voices for ${names.length} names: a new name needs a voice of its own`);
  assert.equal(new Set(gateVoices.map((v) => v.voiceURI)).size, gateVoices.length);
  assert.ok(gateVoices.every((v) => v.lang === 'en-US'));
});

test('with the fixed list every card reads its own voice and none is dimmed, before and after voiceschanged', () => {
  const window = stubWindow();
  assert.equal(window[GATE_VOICES_FLAG], gateVoices.length);
  const s = window.speechSynthesis;
  const mount = voiceLines(s);
  // The dialog reads again on voiceschanged (VoiceDialog.tsx): the gate fires it once before measuring.
  let again;
  s.addEventListener('voiceschanged', () => (again = voiceLines(s)));
  const was = globalThis.window;
  globalThis.window = window;
  try { assert.equal(fireVoicesChanged(GATE_VOICES_FLAG), gateVoices.length); } finally { globalThis.window = was; }
  assert.ok(again, 'voiceschanged reached the listener');
  assert.deepEqual(again, mount);
  assert.deepEqual(Object.keys(mount), names, 'every name has a line');
  assert.deepEqual(dimmed(mount), []);
  assert.equal(new Set(Object.values(mount).map((l) => l.voice)).size, names.length);
  assert.equal(mount.Helix.voice, 'Gate voice 11 · en-US');
  // Every captured card, in each voice-picker state: the expected dimmed set is empty, and so is ours.
  for (const f of STATES) assert.deepEqual(cardsOf(f).filter((c) => mount[c.text]?.like).map((c) => c.text), [], f);
  // A language the list lacks (a bot set to Japanese) falls back to the page's English: the same lines.
  assert.deepEqual(voiceLines(s, 'ja-JP'), mount);
});

test('control: a host list with fewer voices than names, or twins, dims captured cards (the flake this removes)', () => {
  const synth = (list) => ({ getVoices: () => list });
  const few = voiceLines(synth(gateVoices.slice(0, 4)));
  assert.ok(dimmed(few).length > 0);
  const capturedDimmed = cardsOf('oracle-voice-picker.json').filter((c) => few[c.text]?.like);
  assert.ok(capturedDimmed.length > 0, 'a short list dims names the oracle draws in full ink');
  // Twins: two entries with one voiceURI (as a voice listed under two names), the later name sounds like the earlier.
  const twins = gateVoices.map((v, i) => (i === 1 ? { ...gateVoices[0], name: 'Twin' } : v));
  assert.deepEqual(dimmed(voiceLines(synth(twins))), ['Ara']);
});

test('gate only: gate.mjs puts the stub in before it navigates and fires voiceschanged before it measures; the app never carries it', () => {
  const gate = readFileSync(path('scripts', 'gate.mjs'), 'utf8');
  const add = gate.indexOf("'Page.addScriptToEvaluateOnNewDocument', { source: gateVoicesScript }");
  const nav = gate.indexOf("'Page.navigate'");
  const fire = gate.indexOf('page.evaluate(fireVoicesChanged, GATE_VOICES_FLAG)');
  const measured = gate.indexOf('return await page.evaluate(collect, ');
  assert.ok(add > 0 && add < nav, 'the init script is added before the page loads');
  assert.ok(fire > nav && fire < measured, 'voiceschanged fires before the page is measured');
  // Nothing under app/ (its source, routes and config: everything a build reads) names the stub.
  const marks = ['gate-voices', GATE_VOICES_FLAG, 'barkbot-gate-voice', 'Gate voice '];
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.name === 'node_modules' || e.name.startsWith('.') ? [] : e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
  const hits = walk(path('app')).filter((f) => /\.(tsx?|jsx?|mjs|json|html|css)$/.test(f)).filter((f) => marks.some((m) => readFileSync(f, 'utf8').includes(m)));
  assert.deepEqual(hits, []);
});
