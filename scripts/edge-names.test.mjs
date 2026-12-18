// Two names the page builds from a reply's own text. Before:
// - A connected app's server named "constructor" (a tool mcp__constructor__build) was read from the app
//   name table through Object's built-in, so the working line said "Using function Object() { [native
//   code] }: build" and Activity's Turns row "Used function Object() { [native code] } once"
//   (chat/useConversation.ts appOf). It now reads the table by own keys only, as codeName.ts does.
// - Library listed a reply's [words](url "title") link by its host and path, not its words: the title
//   kept the [words](url) form from matching, so only the bare address was found (chat/links.ts). The
//   transcript already takes the title (components/Transcript.tsx MD_LINK; reply-link-title).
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

const { appOf, toolLabel } = await import('../app/src/chat/useConversation.ts');
const { toolWordsOf } = await import('../app/src/chat/turns.ts');
const { linksIn } = await import('../app/src/chat/links.ts');

const BUILT_IN = ['constructor', 'Constructor', '__proto__', 'tostring', 'hasownproperty', 'valueof'];

test('a connected app whose server is named like a built-in property is named by its own words', () => {
  for (const app of BUILT_IN) {
    const name = `mcp__${app}__build_it`;
    const said = appOf(name);
    assert.equal(typeof said, 'string', app);
    assert.doesNotMatch(said, /function|native code|\[object/, app);
    assert.equal(said.toLowerCase(), app.replace(/_+/g, ' ').trim().toLowerCase(), app);
    assert.doesNotMatch(toolLabel(name, undefined), /function|native code/, app);
    assert.doesNotMatch(toolWordsOf([name]), /function|native code/, app);
  }
  assert.equal(appOf('mcp__constructor__build_it'), 'Constructor');
  assert.equal(toolLabel('mcp__constructor__build_it', undefined), 'Using Constructor: build it');
  assert.equal(toolWordsOf(['mcp__constructor__build_it', 'mcp__constructor__x']), 'Used Constructor 2 times');
});

test('control: a known app keeps its name, any other app reads as its words, a plain tool is no app', () => {
  assert.equal(appOf('mcp__github__create_issue'), 'GitHub');
  assert.equal(appOf('mcp__GitLab__merge'), 'GitLab');
  assert.equal(appOf('mcp__my-notes__add'), 'My notes');
  assert.equal(appOf('Read'), null);
  assert.equal(toolLabel('mcp__github__create_issue', undefined), 'Using GitHub: create issue');
  assert.equal(toolWordsOf(['mcp__github__create_issue', 'mcp__github__x', 'TodoWrite']), 'Used GitHub 2 times, updated the to-do list');
});

test('a [words](url "title") link is listed in Library by its words', () => {
  assert.deepEqual(linksIn('See [the docs](https://example.com/docs "Docs") now.'), [{ key: 'https://example.com/docs', name: 'the docs', href: 'https://example.com/docs' }]);
  assert.deepEqual(linksIn('[a](https://x.com/wiki/A_(b) "Title (x)")'), [{ key: 'https://x.com/wiki/A_(b)', name: 'a', href: 'https://x.com/wiki/A_(b)' }]);
  assert.deepEqual(linksIn('[**bold**](https://x.com/b  "T")'), [{ key: 'https://x.com/b', name: 'bold', href: 'https://x.com/b' }]);
});

test('control: links without a title read as before', () => {
  assert.deepEqual(linksIn('[the docs](https://example.com/docs) and https://example.org/a.'), [
    { key: 'https://example.com/docs', name: 'the docs', href: 'https://example.com/docs' },
    { key: 'https://example.org/a', name: 'example.org/a', href: 'https://example.org/a' },
  ]);
  // A titled link inside a code span is code, not a link.
  assert.deepEqual(linksIn('`[x](https://x.com "T")` is code'), []);
});
