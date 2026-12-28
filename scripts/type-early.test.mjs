// The rule type-early (lib/type-early.mjs) holds back scripts with a listener that cannot be taken off again. The rules after it in the
// same run hold requests of their own: once type-early is over, its listener must leave them alone. No browser: a page that keeps what it is sent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { typeEarly } from './lib/type-early.mjs';
import { pages } from './lib/home-page.mjs';

for (const [bot, back, moved] of [['ada', false, false], ['bea', true, false], ['bea', false, true]]) {
  test(`Bea's waiting box as ${bot} opens${back ? ', given back before layout' : ''}: ${moved ? 'moves once' : 'moves nothing'}`, async (t) => {
    const p = await pages(t, { newId: () => 'n' });
    const waiting = { dataset: { bot: 'bea' }, barkbotWait: { focused: false }, childNodes: ['Do'] };
    document.querySelector = (q) => q.endsWith('.prompt') ? waiting : null;
    const box = await p.mount('components/Composer.tsx');
    const v = box.draw({ placeholder: '', historyKey: bot });
    // The second word came after render, before layout. The same node is still there.
    waiting.childNodes.push(' not');
    waiting.firstChild = waiting.childNodes[0];
    if (back) waiting.barkbotTaken = true;
    const el = Object.assign(new EventTarget(), { innerText: '', querySelectorAll: () => [], append(...nodes) { this.innerText += nodes.join(''); this.firstChild = nodes[0]; } });
    v.all.find((x) => x.props?.className === 'prompt').props.ref.current = el;
    const { effectsAgain } = await import('react');
    effectsAgain();
    effectsAgain();
    assert.equal(el.innerText, moved ? 'Do not' : '');
    assert.equal(!!waiting.barkbotTaken, back || moved);
  });
}

/** Runs the rule on a page that has its box and stops it at `stop`, a word of its own checks. Gives back the page. */
async function run({ stop, during = () => {} }) {
  const sent = [], heard = [];
  let paused = 0;
  const pause = (requestId) => heard.forEach((f) => f({ requestId, request: { method: 'GET', url: 'http://127.0.0.1/api/version' } }));
  const page = {
    on: (method, f) => { if (method === 'Fetch.requestPaused') heard.push(f); },
    send: async (method, params = {}) => {
      sent.push({ method, ...params });
      if (method === 'Page.reload') { pause(`script-${++paused}`); during({ pause, sent }); }
      return {};
    },
  };
  const state = { bot: 'a', header: 'Ada', prompt: '', chips: [], said: '', line: null, over: null, srcs: [], drafts: [], bare: true, words: '"Message Ada"', 0: 1, 1: 1 };
  const said = [];
  const say = (what, ok) => { said.push(what); if (what.includes(stop)) throw new Error('stopped here'); return ok; };
  const until = async (f) => { for (let i = 0; i < 3; i++) if (await f()) return; };
  await assert.rejects(typeEarly({
    page, until, base: 'http://127.0.0.1', check: say, precondition: say,
    ev: async (f) => (/__before = true/.test(f) ? undefined : Object.assign(Object.create({ [Symbol.iterator]: function* () { yield 1; yield 1; } }), state)),
    open: async () => {}, reload: async () => {}, wait: async () => {}, key: async () => {}, leave: (f) => f(), windowFocus: async () => {},
    stub: { rowsBy: new Map(), sent: [], heldSends: [] }, first: { name: 'Ada', id: 'a', session: 's' },
  }), /stopped here/);
  return { pause, sent, heard, said };
}
const answers = (sent, id) => sent.filter((m) => m.method.startsWith('Fetch.') && m.requestId === id).map((m) => m.method);

test('once type-early is over, a request that a later rule holds is left to that rule', async () => {
  const { pause, sent, heard } = await run({ stop: 'React does not own it yet' });
  assert.equal(heard.length, 1);
  assert.ok(sent.some((m) => m.method === 'Fetch.enable') && sent.some((m) => m.method === 'Fetch.disable'), 'it has held scripts back, and stopped');
  pause('a later rule');
  await new Promise((ok) => setTimeout(ok, 10));
  assert.deepEqual(answers(sent, 'a later rule'), []);
});

test('also when it stopped before it held anything', async () => {
  const { pause, sent } = await run({ stop: "'s box is empty" });
  pause('a later rule');
  await new Promise((ok) => setTimeout(ok, 10));
  assert.deepEqual(answers(sent, 'a later rule'), []);
});

test('control: a script it holds back itself waits, and is let go once', async () => {
  let early;
  const { sent } = await run({ stop: 'React does not own it yet', during: ({ sent }) => { early = answers(sent, 'script-1'); } });
  assert.deepEqual(early, []);
  assert.deepEqual(answers(sent, 'script-1'), ['Fetch.continueRequest']);
});

test('every listener of the rules on a paused request begins with leaving it alone when its own rule is over', () => {
  const dir = new URL('./', import.meta.url), found = [];
  for (const f of readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.mjs') && !f.endsWith('.test.mjs'))) {
    const source = readFileSync(new URL(f, dir), 'utf8');
    for (const m of source.matchAll(/\.on\(\s*['"`]Fetch\.requestPaused['"`]\s*,([^]{0,300})/g)) found.push({ f, ok: /^[^]*?=>\s*\{\s*if \(!\w+(\.on)?(?: \|\|[^\n]*)?\) return;/.test(m[1]) });
  }
  // One each in behaviour, type-early and press-early, and two in updates-check.
  assert.equal(found.length, 5, 'a new one: see that it stops too, and count it here');
  assert.deepEqual(found.filter((x) => !x.ok), []);
});
