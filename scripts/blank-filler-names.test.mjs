// A bot name of only characters that draw nothing, though they are neither white space nor format
// characters: the Hangul fillers (U+3164, U+115F, U+1160, U+FFA0), the combining grapheme joiner
// (U+034F) and a variation selector alone (U+FE0F). Before, the page's blankName (components/parts.tsx)
// and the server's savableName (server/bots.ts) took out only white space, Cc and Cf, so a name of
// U+3164 alone turned Create on, Rename kept it, and the server saved a bot whose tile, header and
// switcher row showed no name. Both now read one rule (components/blankName.ts), which also takes out
// Unicode's default-ignorable characters, and the server refuses such a name before anything is written.
// Node only: Start is a stand-in and Barkpark's fetch is mocked, so no browser and no account.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { test } from 'node:test';

const source = new URL('../app/src/', import.meta.url).href;
const start = 'export const createServerFn = () => ({validator: validate => ({handler: handle => ({data}) => handle({data: validate(data)})})})';
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '@tanstack/react-start') return next(`data:text/javascript,${encodeURIComponent(start)}`, context);
    if (specifier === '@tanstack/react-start/server-only') return next('data:text/javascript,', context);
    // The app's own imports leave out .ts, as vite reads them.
    if (context.parentURL?.startsWith(source) && specifier.startsWith('.') && !specifier.endsWith('.ts')) return next(`${specifier}.ts`, context);
    return next(specifier, context);
  },
  load(url, context, next) {
    if (!url.startsWith(source) || !url.endsWith('.ts')) return next(url, context);
    return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(new URL(url), 'utf8'), { mode: 'transform' }) };
  },
});
Object.assign(process.env, {
  BARKPARK_URL: 'https://blank-filler-names.invalid',
  BARKPARK_TOKEN: 'fixture',
  BARKPARK_WORKSPACE: 'default',
  BARKPARK_PROJECT: 'default',
  BARKPARK_DATASET: 'production',
  BARKBOT_HOST_NAME: 'Test Host',
});

const { createBot, renameBot } = await import('../app/src/chat/api.ts');
const { NAME_REFUSED } = await import('../app/src/chat/rename-again.ts');

// Barkpark as a counter: any call is counted and refused, so a name that passes the check is seen
// reaching it, and a refused name is seen never to.
function barkpark(t) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (href) => {
    calls.push(String(href));
    return Response.json({ error: { code: 'refused', message: 'the stand-in takes nothing' } }, { status: 400 });
  });
  return calls;
}
const BOT = '7b8c9d0e-1f2a-4b3c-8d4e-5f6a7b8c9d0e';
const FILLERS = ['ㅤ', 'ㅤㅤㅤ', ' ᅟᅠ ', 'ﾠ', '͏', '️', '​ㅤ­'];
// Names with something to see, fillers and all: a Hangul syllable, an emoji with its variation
// selector, a family joined by U+200D, a filler around a word.
const SEEN = ['ㅤNiaㅤ', '가', '❤️', '\u{1f468}‍\u{1f469}‍\u{1f467}', 'Pip͏'];
const said = (s) => JSON.stringify(s);

test('the page takes a name of only fillers as blank, so Create stays off and Bot name puts the old name back', async () => {
  const { blankName } = await import('../app/src/components/blankName.ts');
  for (const name of FILLERS) assert.equal(blankName(name), true, said(name));
  // Control: what was blank before is blank still, and a name with something to see is not blank.
  for (const name of ['', ' ', '​', '⁠­﻿', '‎‏']) assert.equal(blankName(name), true, said(name));
  for (const name of SEEN) assert.equal(blankName(name), false, said(name));
});

test('Rename refuses a name of only fillers before anything is written', async (t) => {
  const calls = barkpark(t);
  for (const name of FILLERS) {
    await assert.rejects(async () => renameBot({ data: { id: BOT, name } }), { message: NAME_REFUSED }, said(name));
  }
  assert.deepEqual(calls, [], 'nothing reached Barkpark');
});

test('Create refuses a name of only fillers before anything is written', async (t) => {
  const calls = barkpark(t);
  for (const name of FILLERS) {
    await assert.rejects(async () => createBot({ data: { name } }), { message: 'a bot name is 1 to 200 characters' }, said(name));
  }
  assert.deepEqual(calls, [], 'nothing reached Barkpark');
});

test('control: a name with something to see, fillers and all, passes the check and goes on to Barkpark', async (t) => {
  for (const name of SEEN) {
    for (const [what, call] of [['rename', () => renameBot({ data: { id: BOT, name } })], ['create', () => createBot({ data: { name } })]]) {
      const calls = barkpark(t);
      await Promise.resolve().then(call).catch(() => {});
      assert.ok(calls.length > 0, `${what} ${said(name)} reached Barkpark`);
      t.mock.restoreAll();
    }
  }
});
