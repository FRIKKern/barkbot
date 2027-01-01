// Where words begin (app/src/components/Transcript.tsx): Send again and Listen again have their room on the line of the words before
// them, so that one falling alone on a new line begins at the left edge as Dismiss does; a quote is marked when its own words begin at
// the right, and a table's cells take the direction of theirs. The real component with a stand-in React: no browser. That it looks so:
// scripts/lib/send-again.mjs, stream-listen-again.mjs and text-rtl.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { REACT } from './lib/conversation-hook.mjs';

const app = new URL('../app/', import.meta.url), file = new URL('src/components/Transcript.tsx', app).href;
const asData = (js) => 'data:text/javascript,' + encodeURIComponent(js);
const REACTS = asData((/\bFragment\b/.test(REACT) ? REACT : `${REACT}\nexport const Fragment = 'fragment', createElement = (type, props) => ({type, props})`) + (/\buseId\b/.test(REACT) ? '' : `\nexport const useId = () => 'id'`));
const nothing = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : nothing), apply: () => undefined });

/** Transcript.tsx with all it imports stood in for, but what reads the reply's blocks. */
async function transcript(t) {
  globalThis.HTMLElement ??= class {};
  globalThis.Element ??= class {};
  const was = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { platform: 'MacIntel' } });
  t.after(() => { if (was) Object.defineProperty(globalThis, 'navigator', was); else delete globalThis.navigator; });
  Object.assign(globalThis, {
    window: new EventTarget(),
    document: Object.assign(new EventTarget(), { body: {}, activeElement: null, hidden: false, visibilityState: 'visible', querySelector: () => null, querySelectorAll: () => [] }),
    requestAnimationFrame: (f) => (f(0), 1), cancelAnimationFrame() {},
    MutationObserver: class { observe() {} disconnect() {} takeRecords() { return []; } },
    __given: (n) => (/^[A-Z][a-z]/.test(n) ? Object.assign(() => null, { Provider: 'provider' }) : nothing),
  });
  const { transformWithOxc } = await import(pathToFileURL(createRequire(new URL('package.json', app)).resolve('vite')).href);
  const { code } = await transformWithOxc(readFileSync(new URL(file), 'utf8'), 'Transcript.tsx', { jsx: { runtime: 'automatic' } });
  const asks = new Map([...code.matchAll(/^import \{([^}]*)\} from ['"]([^'"]+)['"]/gm)].map(([, list, from]) => [from, list.split(',').map((x) => x.trim().split(' as ')[0]).filter(Boolean)]));
  const hooks = registerHooks({
    resolve(from, context, next) {
      if (from === 'react') return next(REACTS, context);
      if (from === 'react/jsx-runtime') return next(asData('export const jsx = (type, props, key) => ({type, props, key}); export const jsxs = jsx; export const Fragment = "fragment"'), context);
      if (!context.parentURL?.startsWith(file)) return next(from, context);
      if (from === './OwnText') return next(asData('export const OwnText = () => null, web = (url) => /^https?:[/][/]/i.test(url)'), context);
      if (/\/(blocks|inline-spans|link-address|toFind|scroll-end|status-line)$/.test(from)) return next(`${from}.ts`, context);
      return next(asData((asks.get(from) ?? []).map((n) => `export const ${n} = globalThis.__given('${n}')`).join('\n') + `\n// ${file} ${Math.random()}`), context);
    },
    load: (url, context, next) => (url.startsWith(file) ? { format: 'module', shortCircuit: true, source: code } : next(url, context)),
  });
  t.after(() => hooks.deregister());
  const mod = await import(`${file}?${Math.random()}`), { render, reset } = await import('react');
  t.after(reset);
  return { mod, render, reset };
}
/** Everything in it, outermost first: elements, and the words between them. */
const flat = (el) => (el === null || el === undefined || typeof el === 'boolean' ? [] : typeof el !== 'object' ? [String(el)] : Array.isArray(el) ? el.flatMap(flat) : [el, ...flat(el.props?.children)]);
const words = (el) => flat(el).filter((x) => typeof x === 'string').join('');

test('an empty conversation still opening has no note at 1,999 ms and one status at 2,000 ms', async (t) => {
  const { mod, render, reset } = await transcript(t);
  const place = 'slow-conversation';
  const drawn = render(() => mod.Transcript({ bot: 'Ada', startedAt: null, bubbles: [], working: null, error: null, of: { botId: 'ada', hostId: 'h' }, place, openingSettled: false }));
  const opening = flat(drawn).filter((x) => x.key === place && typeof x.type === 'function');
  assert.equal(opening.length, 1, 'the transcript mounts one opening component for this conversation');
  reset(); // give that child its own hook slots and start the clock at its mount
  const note = () => render(() => opening[0].type(opening[0].props));
  t.mock.timers.enable({ apis: ['setTimeout'] });
  try {
    assert.equal(note(), null);
    t.mock.timers.tick(1999);
    assert.equal(note(), null);
    t.mock.timers.tick(1);
    const notes = flat(note()).filter((x) => x.props?.className === 'chat-note');
    assert.deepEqual(notes.map((x) => [x.props.role, words(x)]), [['status', 'Opening the conversation…']]);
  } finally {
    reset();
    t.mock.timers.reset();
  }
});

const did = () => {};
for (const [what, more, want] of [
  ['Send again alone', { onRetry: did }, [['Send again']]],
  ['Listen again alone', { onListen: did }, [['Listen again']]],
  ['Dismiss alone', { onDismiss: did }, [['Dismiss']]],
  ['Send again and Dismiss', { onRetry: did, onDismiss: did }, [['Send again', 'Dismiss']]],
  ['Send again and Listen again', { onRetry: did, onListen: did }, [['Send again'], ['Listen again']]],
  ['no button', {}, []],
]) test(`${what}: the room before a button is on the line of the words before it`, async (t) => {
  const { mod, render } = await transcript(t);
  const drawn = render(() => mod.Transcript({ bot: 'Ada', startedAt: null, bubbles: [], working: null, error: 'A line.', of: { botId: 'ada', hostId: 'h' }, relistened: 0, ...more }));
  const own = flat(drawn).find((x) => x.props?.className === 'chat-error').props.children, line = flat(own);
  const pieces = line.map((x, i) => [x, line[i - 1]]).filter(([x]) => x.props?.className === 'chat-acts');
  assert.deepEqual(pieces.map(([x]) => flat(x).filter((b) => b.type === 'button').map(words)), want, 'each button is in a piece with no indent of its own');
  assert.equal(line.filter((x) => x.type === 'button').length, want.flat().length, 'and none stands outside one');
  // Two spaces, the first one no line may break at: it stays with the word before it, and the second is not drawn at a line's end.
  for (const [, before] of pieces) assert.equal(before, '\u00a0 ');
  assert.equal(words(own), `A line.${want.map((names) => `\u00a0 ${names.join('')}`).join('')}`);
});
test('a piece\'s first button has no indent', () => {
  const css = readFileSync(new URL('src/styles/transcript.css', app), 'utf8');
  assert.match(css, /\.chat-acts > \.chat-retry:first-child \{ margin-left: 0; \}/);
});

// ── A quote's bar and a table's cells ──
const AR = 'الحديقة خلف المكتبة.', HE = 'הגן מאחורי הספרייה.', EN = 'The garden behind the library.';
/** The reply's elements, those of a quote's own reply too. */
const reply = (mod, text) => { const all = (el) => flat(el).flatMap((x) => (x.type === mod.Rich ? [x, ...all(mod.Rich(x.props))] : [x])); return all(mod.Rich({ text })); };
test('a quote is marked when its own words begin at the right, and only then', async (t) => {
  const { mod } = await transcript(t);
  const marks = (text) => reply(mod, text).filter((x) => x.type === 'blockquote').map((x) => !!x.props['data-rtl']);
  for (const [text, want] of [
    [`> ${AR}`, true], [`> ${HE}`, true], [`> **${AR}**`, true], [`> 12. ${AR}`, true], [`> - [x] ${AR}`, true], [`> - ${AR}`, true], [`> # ${AR}`, true],
    [`> ${AR}\n>\n> ${EN}`, true], [`> [${AR}](https://example.invalid/a)`, true],
    [`> ${EN}`, false], [`> ${EN}\n>\n> ${AR}`, false], [`> - [x] ${EN} ${AR}`, false], ['> 12:30', false], ['> ٣ apples', false], ['> 花園', false],
    // Code and an address do not count, as they do not for the lines in the quote.
    [`> \`npm i\` ${AR}`, true], [`> https://example.invalid/a ${AR}`, true], [`> \`\`\`sh\n> npm i\n> \`\`\`\n> ${AR}`, true],
    [`> \`npm i\` ${EN}`, false], [`> \`${AR}\` ${EN}`, false], ['> `npm i`', false],
  ]) assert.deepEqual(marks(text), [want], text);
  assert.deepEqual(marks(`> ${EN}\n>\n> > ${AR}`), [false, true], 'a quote in a quote has its own');
  assert.deepEqual(marks(`> > - [x] ${AR}`), [true, true]);
  for (const quote of reply(mod, `> ${AR}`).filter((x) => x.type === 'blockquote')) assert.equal(quote.props.dir, undefined, 'no direction, which code and tables in it would take over');
});
test('code and an address have a direction of their own, also in an Arabic line, and an item\'s words begin at its bullet', async (t) => {
  const { mod } = await transcript(t);
  const drawn = (text, type) => flat(mod.Inline({ text })).filter((x) => x.type === type).map((x) => [words(x), x.props.dir]);
  assert.deepEqual(drawn(`${AR} \`./run.sh\` ${AR} \`--help\``, 'code'), [['./run.sh', 'ltr'], ['--help', 'ltr']]);
  assert.deepEqual(drawn(`${EN} \`./run.sh\``, 'code'), [['./run.sh', 'ltr']]);
  assert.deepEqual(drawn(`${AR} <https://example.invalid/a/>`, 'a'), [['https://example.invalid/a/', 'ltr']]);
  // The line round it still asks its own words.
  assert.deepEqual(reply(mod, `\`npm i\` ${AR}`).filter((x) => x.type === 'p').map((x) => x.props.dir), ['auto']);
  assert.match(readFileSync(new URL('src/components/CodeBlock.tsx', app), 'utf8'), /<div className="code-box" dir="ltr"/, 'the whole block, so its bar and its lines');
  assert.match(readFileSync(new URL('src/styles/transcript.css', app), 'utf8'), /^\.bubble-text li \{ text-align: start; \}$/m);
});
test('a named link in a reply opens the web address inside its angle brackets', async (t) => {
  const { mod } = await transcript(t);
  const links = (text) => flat(mod.Inline({ text })).filter((x) => x.type === 'a').map(({ props }) => [props.children.props.text, props.href, props.title]);
  const url = 'https://example.com/Guide_(2027)?a=1&b=2';
  assert.deepEqual(links(`[Guide](${url})`), [['Guide', url, undefined]]);
  assert.deepEqual(links(`[Guide](<${url}> "Read")`), [['Guide', url, 'Read']]);
  assert.deepEqual(links('[Home](<http://example.com/>)'), [['Home', 'http://example.com/', undefined]]);
  for (const text of [`[Guide](<${url})`, '[Guide](<./file>)', '[Guide](<mailto:a@example.com>)', '[Guide](<<https://example.com>>)']) {
    assert.deepEqual(links(text), [], text);
    assert.equal(words(mod.Inline({ text })), text);
  }
});
test('each cell of a table, its head too, takes the direction of its own words; one the reply sets to a side stays there', async (t) => {
  const { mod } = await transcript(t);
  const cells = reply(mod, `| ${AR} | Bed | Row |\n|---|---:|:---:|\n| ${AR} | ${EN} | 3 |`).filter((x) => x.type === 'th' || x.type === 'td');
  assert.equal(cells.length, 6);
  assert.deepEqual(cells.map((x) => x.props.dir), Array(6).fill('auto'));
  assert.deepEqual(cells.map((x) => x.props.style?.textAlign), [undefined, 'right', 'center', undefined, 'right', 'center']);
  const css = readFileSync(new URL('src/styles/transcript.css', app), 'utf8');
  assert.match(css, /\.bubble-text :is\(th, td\) \{[^}]*text-align: start;/, 'from the side its own direction begins on: the left as before, the right for Arabic');
  assert.doesNotMatch(css, /:dir\(|:is\(th, td\)[^{]*\{[^}]*text-align: (?:left|right)/, 'and no other rule sets a side: a built app would ask for the language of the page, which is English');
  assert.match(css, /\.bubble-text blockquote \{[^}]*padding-left: 10px; border-left: 2px solid/, 'a quote read from the left as before');
  assert.match(css, /\.bubble-text blockquote\[data-rtl\] \{ padding: 0 10px 0 0; border-left: 0; border-right: 2px solid/);
});
/** The one row of a table `width` columns wide, each of them set to the right: its cells' words, columns, direction and side. */
const row = (mod, width, line) => reply(mod, `|${' h |'.repeat(width)}\n|${'---:|'.repeat(width)}\n${line}`).filter((x) => x.type === 'td')
  .map(({ props }) => [props.children.props.text, props.colSpan ?? 1, props.dir, props.style?.textAlign]);
const cell = (text, columns = 1) => [text, columns, 'auto', 'right'];
test('control: a row with fewer cells than the header has an empty one under each of the others, and one with more is cut', async (t) => {
  const { mod } = await transcript(t);
  for (const [line, ...cells] of [['| 1 |', '1', '', ''], ['| 1 | 2 |', '1', '2', ''], ['| 1 | 2 | 3 | 4 |', '1', '2', '3'], ['||', '', '', '']]) assert.deepEqual(row(mod, 3, line), cells.map((text) => cell(text)), line);
  assert.deepEqual(row(mod, 33, '| 1 |'), [cell('1'), ...Array(32).fill(cell(''))], 'also 32 of them');
});
test('a row that lacks more than 32 cells has one trailing cell spanning up to 1,000 columns', async (t) => {
  const { mod } = await transcript(t);
  assert.deepEqual(row(mod, 34, '| 1 |'), [cell('1'), cell('', 33)]);
});
