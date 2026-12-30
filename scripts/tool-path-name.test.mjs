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

const pdf = '2026-12-28-monthly-accounting-statement-final-v1.pdf';
const read = (name) => toolLabel('Read', { file_path: `/reports/${name}` });

test('an exact fit stays whole and a description still takes precedence and cuts at 60', () => {
  assert.equal(read(pdf), `Reading ${pdf}`);
  assert.equal(read(`${'a'.repeat(51)}🇳🇴`), `Reading ${'a'.repeat(51)}🇳🇴`);
  const description = `Reading ${pdf}.bak`;
  assert.equal(toolLabel('Read', { file_path: 'other.txt', description }), `Reading ${pdf}`);
  assert.equal(toolLabel('Bash', { description }), `Reading ${pdf}`);
});

test('the working line distinguishes the PDF from its backup and two long names differing at the end', () => {
  const backup = read(`${pdf}.bak`);
  assert.notEqual(backup, read(pdf));
  assert.equal(backup, 'Reading 2026-12-28-monthly-account…tatement-final-v1.pdf.bak');
  assert.equal(read(`${pdf}.bar`), 'Reading 2026-12-28-monthly-account…tatement-final-v1.pdf.bar');
});

test('the version before .pdf.bak distinguishes two backups', () => {
  const v1 = read(`${pdf}.bak`);
  const v2 = read('2026-12-28-monthly-accounting-statement-final-v2.pdf.bak');
  assert.notEqual(v1, v2);
  assert.equal(v1, 'Reading 2026-12-28-monthly-account…tatement-final-v1.pdf.bak');
  assert.equal(v2, 'Reading 2026-12-28-monthly-account…tatement-final-v2.pdf.bak');
});

test('the version before a longer .markdown extension also stays visible', () => {
  const v1 = read('2026-12-28-monthly-accounting-statement-final-v1.markdown');
  const v2 = read('2026-12-28-monthly-accounting-statement-final-v2.markdown');
  assert.notEqual(v1, v2);
  assert.equal(v1, 'Reading 2026-12-28-monthly-account…atement-final-v1.markdown');
  assert.equal(v2, 'Reading 2026-12-28-monthly-account…atement-final-v2.markdown');
});

function checkCut(left, right) {
  const start = `${'a'.repeat(25)}${left}`;
  const end = `${right}${'b'.repeat(20)}.txt`;
  const label = toolLabel('Edit', { file_path: `${start}12${end}` });
  assert.equal(label, `Editing ${start}…${end}`);
  assert.equal([...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(label)].length, 60);
}

test('both sides of the cut keep whole graphemes even one character over the limit', () => {
  checkCut('👩🏽‍💻', 'e\u0301');
  checkCut('e\u0301', '👩🏽‍💻');
});

test('a long extension that fits stays whole and an oversized one keeps its last letter', () => {
  const ending = `.${'x'.repeat(49)}`;
  assert.equal(toolLabel('Write', { file_path: `doc${ending}` }), `Editing d…${ending}`);
  assert.equal(toolLabel('MultiEdit', { file_path: `doc${ending}z` }), `Editing doc.${'x'.repeat(22)}…${'x'.repeat(24)}z`);
  const head = `doc.${'a'.repeat(22)}`;
  const tail = `${'b'.repeat(24)}z`;
  assert.equal(toolLabel('MultiEdit', { file_path: `${head}123${tail}` }), `Editing ${head}…${tail}`);
});

test('a right-to-left name without an extension keeps both ends in reading order', () => {
  const start = 'אב'.repeat(13);
  const end = 'ש'.repeat(25);
  assert.equal(toolLabel('NotebookEdit', { notebook_path: `notes/${start}גד${end}` }), `Editing ${start}…${end}`);
  assert.equal(toolLabel('NotebookEdit', { notebook_path: `notes/${start}גד${end}ת` }), `Editing ${start}…${'ש'.repeat(24)}ת`);
});
