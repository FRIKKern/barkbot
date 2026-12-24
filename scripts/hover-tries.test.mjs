// The hover rule of the bot's name (scripts/behaviour.mjs) tries three times at most, and says on which try the hover was read, on a
// pass as well: a run that comes close to failing is seen before it fails. The rule's own code, read from its source; no browser.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { path } from './lib/data.mjs';

const src = readFileSync(path('scripts', 'behaviour.mjs'), 'utf8');
const from = src.indexOf('let hovers = 0;'), to = src.indexOf('\nawait fresh();', from);
assert.ok(from > 0 && to > from, 'the hover rule is where this test reads it');

/** `late`: on how many tries the transition is over before the page can read it. */
async function run(late) {
  const said = [], checks = [];
  let tries = 0;
  const window = {}, READ = { found: true, duration: 120, easing: 'ease', at60: 'rgba(245, 245, 245, 0.0642)' };
  const document = { querySelector: () => ({ addEventListener() { window.__hover = ++tries > late ? READ : { found: false }; } }) };
  const names = { window, document, console: { log: (x) => said.push(x) }, field: [0, 0, 1, 1], mouse: async () => {}, wait: async () => {}, name: async () => ({ bg: 'rgba(245, 245, 245, 0.08)' }),
    ev: async (f) => f(), until: async (ok) => void (await ok()), check: (_, ok) => checks.push(ok) };
  await new Function(...Object.keys(names), `return (async () => { let s;\n${src.slice(from, to)}\n})()`)(...Object.values(names));
  return { said, checks };
}
for (const [late, ok, at] of [[0, true, 1], [2, true, 3], [3, false, 3]]) test(`the hover read too late ${late} times: ${ok ? 'a pass' : 'a red'}, and the log says try ${at} of 3`, async () => {
  assert.deepEqual(await run(late), { said: [`    the hover was read on try ${at} of 3`], checks: [ok] });
});
