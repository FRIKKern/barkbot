// Two edge cases at a boundary the page cannot guard alone. Before:
// - Library's Download all ZIP (app/src/chat/zip.ts dosStamp) wrote the computer's clock as each
//   entry's DOS date, whose year is 7 bits from 1980 (1980 to 2107). A clock reset to 1970 wrote
//   1980 with 1970's month, day and time, and a clock past 2107 ran over the year's bits: 2110-03-04
//   read 1982-03-04. The stamp is now held at the nearest end of the range, whole.
// - A bot name of only invisible characters (U+200B and the like, which trim() keeps) is empty in the
//   page (components/parts.tsx blankName), but Create and Rename on the server took one
//   (server/bots.ts validName), so a tab on an older build, or any other caller, still saved a bot
//   with no visible name. They now refuse it before anything is written (savableName).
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
  BARKPARK_URL: 'https://blank-names.invalid',
  BARKPARK_TOKEN: 'fixture',
  BARKPARK_WORKSPACE: 'default',
  BARKPARK_PROJECT: 'default',
  BARKPARK_DATASET: 'production',
  BARKBOT_HOST_NAME: 'Test Host',
});

const { zip } = await import('../app/src/chat/zip.ts');
const { createBot, renameBot } = await import('../app/src/chat/api.ts');
const { NAME_REFUSED } = await import('../app/src/chat/rename-again.ts');

// Every entry's DOS stamp, from its local header and its central record, as {local, central} of
// 'YYYY-MM-DD hh:mm:ss'.
const said = (time, date) => {
  const two = (n) => String(n).padStart(2, '0');
  return `${1980 + (date >> 9)}-${two((date >> 5) & 15)}-${two(date & 31)} ${two(time >> 11)}:${two((time >> 5) & 63)}:${two((time & 31) * 2)}`;
};
async function stamps(now) {
  const buf = Buffer.from(await zip([{ name: 'a.txt', bytes: new TextEncoder().encode('a') }, { name: 'b.txt', bytes: new Uint8Array(0) }], now).arrayBuffer());
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  let at = buf.readUInt32LE(end + 16);
  const out = [];
  for (let i = 0; i < buf.readUInt16LE(end + 10); i++) {
    const local = buf.readUInt32LE(at + 42);
    out.push({ local: said(buf.readUInt16LE(local + 10), buf.readUInt16LE(local + 12)), central: said(buf.readUInt16LE(at + 12), buf.readUInt16LE(at + 14)) });
    at += 46 + buf.readUInt16LE(at + 28);
  }
  return out;
}
const every = (s) => [{ local: s, central: s }, { local: s, central: s }];

test('a clock before 1980 stamps every entry 1980-01-01 00:00:00, not 1980 with its own month and day', async () => {
  assert.deepEqual(await stamps(new Date(1970, 5, 15, 13, 45, 10)), every('1980-01-01 00:00:00'));
  assert.deepEqual(await stamps(new Date(1979, 11, 31, 23, 59, 59)), every('1980-01-01 00:00:00'));
});

test('a clock past 2107 stamps every entry 2107-12-31 23:59:58, not a year wrapped back near 1980', async () => {
  assert.deepEqual(await stamps(new Date(2110, 2, 4, 10, 20, 30)), every('2107-12-31 23:59:58'));
  assert.deepEqual(await stamps(new Date(2108, 0, 1, 0, 0, 0)), every('2107-12-31 23:59:58'));
});

test('an unreadable time stamps the range\'s first day, not month 0 day 0', async () => {
  assert.deepEqual(await stamps(new Date(NaN)), every('1980-01-01 00:00:00'));
});

test('control: a time inside 1980 to 2107 is stamped as it reads, to the even second', async () => {
  assert.deepEqual(await stamps(new Date(2026, 11, 18, 9, 5, 43)), every('2026-12-18 09:05:42'));
  assert.deepEqual(await stamps(new Date(1980, 0, 1, 0, 0, 0)), every('1980-01-01 00:00:00'));
  assert.deepEqual(await stamps(new Date(2107, 11, 31, 23, 59, 59)), every('2107-12-31 23:59:58'));
});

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
const INVISIBLE = ['​', ' ​​ ', '⁠­﻿', '‎‏'];

test('Rename refuses a name of only invisible characters before anything is written', async (t) => {
  const calls = barkpark(t);
  for (const name of INVISIBLE) {
    await assert.rejects(async () => renameBot({ data: { id: BOT, name } }), { message: NAME_REFUSED }, JSON.stringify(name));
  }
  assert.deepEqual(calls, [], 'nothing reached Barkpark');
});

test('Create refuses a name of only invisible characters before anything is written', async (t) => {
  const calls = barkpark(t);
  for (const name of INVISIBLE) {
    await assert.rejects(async () => createBot({ data: { name } }), { message: 'a bot name is 1 to 200 characters' }, JSON.stringify(name));
  }
  assert.deepEqual(calls, [], 'nothing reached Barkpark');
});

test('control: a name with something to see, invisible characters and all, passes the check and goes on to Barkpark', async (t) => {
  for (const [what, call] of [['rename', () => renameBot({ data: { id: BOT, name: '​Nia' } })], ['create', () => createBot({ data: { name: ' Nia​ ' } })]]) {
    const calls = barkpark(t);
    await Promise.resolve().then(call).catch(() => {});
    assert.ok(calls.length > 0, `${what} reached Barkpark`);
    t.mock.restoreAll();
  }
  // Still refused for its length, as before.
  await assert.rejects(async () => renameBot({ data: { id: BOT, name: 'N'.repeat(201) } }), { message: NAME_REFUSED });
});
