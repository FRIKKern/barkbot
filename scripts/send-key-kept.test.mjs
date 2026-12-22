// A message whose fate is not known keeps its Idempotency-Key until it is answered for sure (useConversation.ts send).
// A try that stops before the message goes says nothing of the earlier one, so the key stays, and the words go once.
// Node only: the real hook runs with stand-in React.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks, stripTypeScriptTypes} from 'node:module';
import {test} from 'node:test';

const REACT = `
  export const useState = (v) => [v, () => {}], useRef = (v) => ({current: v}), useCallback = (f) => f, useEffect = () => {}
`;
const API = 'export const answerApproval = () => { throw Error("unexpected API call") }; export const answerQuestion = answerApproval, sendMessage = answerApproval, uploadAttachment = answerApproval';
const stubs = {react: REACT, './api': API};
registerHooks({
  resolve(name, context, next) {
    if (Object.hasOwn(stubs, name)) return next('data:text/javascript,' + encodeURIComponent(stubs[name]), context);
    if (context.parentURL?.includes('/app/src/') && name.startsWith('./') && !name.endsWith('.ts')) return next(name + '.ts', context);
    return next(name, context);
  },
  load(url, context, next) {
    if (!url.endsWith('/chat/useConversation.ts')) return next(url, context);
    return {format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(new URL(url), 'utf8').replaceAll('import.meta.env.DEV', 'false'))};
  },
});
const {useConversation, NO_ANSWER_SAFE} = await import('../app/src/chat/useConversation.ts');

test('a try stopped before the message went keeps the key of an earlier, unsure one', async () => {
  const keys = [];
  let answer;
  const transport = {events: () => '/events', send: async (_id, _words, _refs, key) => { keys.push(key); return answer(key); }};
  const {send} = useConversation('session', transport, null);
  const why = 'This message was not sent: Barkpark did not confirm that Claude Opus answers here (Bad Gateway). Send it again.';

  answer = (key) => ({unsure: 'no answer', again: 'safe', key});
  assert.equal(await send('keep these words'), NO_ANSWER_SAFE);
  answer = () => ({failed: why, kept: true});
  const told = [];
  assert.equal(typeof await send('keep these words', [], (w) => told.push(w)), 'string', 'the words go back to the box');
  assert.deepEqual(told, [why], 'and the person is told why');
  answer = (key) => ({accepted: true, key, replay: true});
  assert.equal(await send('keep these words'), null);
  assert.equal(new Set(keys).size, 1, 'one message, one key');

  // Answered for sure, the key is spent: the same words again are a new message. So does a plain refusal end it.
  answer = (key) => ({unsure: 'no answer', again: 'safe', key});
  await send('keep these words');
  answer = () => ({failed: 'rejected'});
  await send('keep these words');
  answer = (key) => ({accepted: true, key});
  await send('keep these words');
  assert.equal(new Set(keys).size, 3);
  assert.equal(keys[3], keys[4]);
});
