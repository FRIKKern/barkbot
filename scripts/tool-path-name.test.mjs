// The file name a tool call's working line and its ask read from the tool's path. Before:
// - The working line (app/src/chat/useConversation.ts toolLabel) split a Read, Write, Edit or
//   NotebookEdit path without checking it was a string. A tool's input is the model's own JSON, so a
//   file_path of 42 or {} threw "p.split is not a function" in the stream handler: the line kept the
//   last tool's words, and the message's later tool calls were never named. askOf already checked it.
// - The ask (askOf) named the file by the path's last part even when that part was empty, so an empty
//   file_path, or one ending in a slash, read "write " or "change " with no name. The working line read
//   "Reading" for a path ending in a slash. Both now take the last part a trailing slash leaves, as the
//   LS ask always did ("app/src/" names "src"), else "a file".
// Node only: React and the server calls are stand-ins, so no browser and no installed packages.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

const stub = (code) => `data:text/javascript,${encodeURIComponent(code)}`;
const STUBS = {
  react: 'export const useCallback = (f) => f, useEffect = () => {}, useRef = (v) => ({current: v}), useState = (v) => [v, () => {}];',
  './api': 'export const answerApproval = () => {}, answerQuestion = () => {}, sendMessage = () => {}, uploadAttachment = () => {};',
};
registerHooks({
  resolve(specifier, context, next) {
    if (specifier in STUBS) return next(stub(STUBS[specifier]), context);
    // The app's own imports leave out .ts, as vite reads them.
    if (specifier.startsWith('./') && !/\.[a-z]+$/.test(specifier) && context.parentURL?.includes('/app/src/')) return next(`${specifier}.ts`, context);
    return next(specifier, context);
  },
});

const { askOf, toolLabel } = await import('../app/src/chat/useConversation.ts');

test('a path that is not a string reads "a file" on the working line, as no path does, and never throws', () => {
  for (const path of [42, {}, ['a.ts'], true]) {
    assert.equal(toolLabel('Read', { file_path: path }), 'Reading a file', JSON.stringify(path));
    assert.equal(toolLabel('Edit', { file_path: path }), 'Editing a file', JSON.stringify(path));
    assert.equal(toolLabel('NotebookEdit', { notebook_path: path }), 'Editing a file', JSON.stringify(path));
    assert.equal(askOf('a1', 'Write', { file_path: path, content: 'x' }).what, 'write a file', JSON.stringify(path));
  }
});

test('an empty path, or one of only slashes, names "a file" in an ask, not nothing', () => {
  for (const path of ['', '/', '//']) {
    assert.equal(askOf('a2', 'Write', { file_path: path, content: 'x' }).what, 'write a file', JSON.stringify(path));
    assert.equal(askOf('a3', 'Edit', { file_path: path, old_string: 'a', new_string: 'b' }).what, 'change a file', JSON.stringify(path));
    assert.equal(askOf('a4', 'Read', { file_path: path }).what, 'read a file', JSON.stringify(path));
    assert.equal(toolLabel('Read', { file_path: path }), 'Reading a file', JSON.stringify(path));
  }
});

test('a path ending in a slash names its last part, as the LS ask does', () => {
  assert.equal(toolLabel('Read', { file_path: 'app/src/' }), 'Reading src');
  assert.equal(askOf('a5', 'Edit', { file_path: 'app/src/', old_string: 'a', new_string: 'b' }).what, 'change src');
  assert.equal(askOf('a6', 'LS', { path: 'app/src/' }).what, 'list files in src');
  // An ordinary path reads as before.
  assert.equal(toolLabel('Edit', { file_path: '/repo/app/src/chat/turns.ts' }), 'Editing turns.ts');
  assert.equal(askOf('a7', 'NotebookEdit', { notebook_path: 'n/play.ipynb', new_source: 'x' }).what, 'change play.ipynb');
  assert.equal(toolLabel('Read', undefined), 'Reading a file');
});
