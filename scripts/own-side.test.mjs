// Where words begin (app/src/components/Transcript.tsx): Send again, Listen again, Try again and No thanks have their room on the line of the words before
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

/** Transcript.tsx with all it imports stood in for, but what reads the reply's blocks and what says which rows are drawn. */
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
      if (/\/(blocks|toFind|scroll-end|status-line|rowsFirst)$/.test(from)) return next(`${from}.ts`, context);
      return next(asData((asks.get(from) ?? []).map((n) => `export const ${n} = globalThis.__given('${n}')`).join('\n') + `\n// ${file} ${Math.random()}`), context);
    },
    load: (url, context, next) => (url.startsWith(file) ? { format: 'module', shortCircuit: true, source: code } : next(url, context)),
  });
  t.after(() => hooks.deregister());
  const mod = await import(`${file}?${Math.random()}`), { render, reset } = await import('react');
  t.after(reset);
  return { mod, render };
}
/** Everything in it, outermost first: elements, and the words between them. */
const flat = (el) => (el === null || el === undefined || typeof el === 'boolean' ? [] : typeof el !== 'object' ? [String(el)] : Array.isArray(el) ? el.flatMap(flat) : [el, ...flat(el.props?.children)]);
const words = (el) => flat(el).filter((x) => typeof x === 'string').join('');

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
test('No thanks on the MinMacs line: the same, and a line with nothing to press has no room after it', async (t) => {
  const { mod, render } = await transcript(t);
  for (const [dismiss, want] of [[did, 'A line.\u00a0 No thanks'], [undefined, 'A line.']]) {
    const drawn = render(() => mod.Transcript({ bot: 'Ada', startedAt: null, bubbles: [], working: null, error: null, advisory: { line: 'A line.', dismiss }, of: { botId: 'ada', hostId: 'h' }, relistened: 0 }));
    const own = flat(drawn).find((x) => x.props?.className === 'chat-note').props.children, piece = flat(own).find((x) => x.props?.className === 'chat-acts');
    assert.equal(words(own), want);
    assert.deepEqual(flat(piece).filter((x) => x.type === 'button').map((b) => [words(b), b.props.onClick]), dismiss ? [['No thanks', did]] : []);
  }
});
test('Try again after a voice, a name or a description that was not saved: the same room and the same piece, from Transcript.tsx', () => {
  const page = readFileSync(new URL('src/routes/index.tsx', app), 'utf8');
  assert.match(page, /import \{ROOM, Transcript\} from '\.\.\/components\/Transcript'/);
  for (const name of ['voice-again', 'rename-again', 'line-again']) assert.match(page, new RegExp(`\\{ROOM\\}\\s*<span className="chat-acts">\\s*<button type="button" className="chat-retry ${name}"[^\\n]*>Try again</button>\\s*</span>`), name);
  assert.equal(page.match(/className="chat-retry/g).length, 3, 'and no other button of a line stands in this file');
});
test('a piece\'s first button has no indent', () => {
  const css = readFileSync(new URL('src/styles/transcript.css', app), 'utf8');
  assert.match(css, /\.chat-acts > \.chat-retry:first-child \{ margin-left: 0; \}/);
});

// ── In both themes and at every width ──
/** The rules of a stylesheet that hold everywhere: none in an @media, and no comments. */
const everywhere = (name) => readFileSync(new URL(`src/styles/${name}`, app), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/@[\w-]+[^{;]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
test('a list\'s number and a task\'s box have their room on the side the item\'s words begin, 22 as before', () => {
  const css = everywhere('transcript.css');
  assert.match(css, /\.bubble-text :is\(ul, ol\) \{ margin: 0; padding-left: 0; \}/, 'none on the list itself, which is read from the left');
  assert.match(css, /\.bubble-text :is\(ul, ol\) > li \{ margin-inline-start: 22px; text-align: start; \}/, 'its words too, in Safari as well, which else puts them on the list\'s side: the left');
  assert.match(css, /\.bubble-text \.task-box \{[^}]*\bwidth: 14px;[^}]*\bmargin: 0; margin-inline: -22px 8px;/);
  assert.doesNotMatch(readFileSync(new URL('src/styles/light.css', app), 'utf8'), /\.bubble-text (?:ol|ul|:is\(ul, ol\))|\.task-box \{[^}]*margin/, 'light has none of its own');
});
test('the drop zone\'s words have a ground of their own, clear of its edge', () => {
  assert.match(everywhere('convo.css'), /\.drop-zone > span \{ --ground: var\(--bg-raised\); max-width: calc\(100% - 24px\);[^}]*\bbackground: var\(--bg-raised\);/);
  assert.doesNotMatch(readFileSync(new URL('src/styles/light.css', app), 'utf8'), /\.drop-zone/, 'light has none of its own');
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
  ]) assert.deepEqual(marks(text), [want], text);
  assert.deepEqual(marks(`> ${EN}\n>\n> > ${AR}`), [false, true], 'a quote in a quote has its own');
  assert.deepEqual(marks(`> > - [x] ${AR}`), [true, true]);
  for (const quote of reply(mod, `> ${AR}`).filter((x) => x.type === 'blockquote')) assert.equal(quote.props.dir, undefined, 'no direction, which code and tables in it would take over');
});
/** A reply's list items, outermost first: the first words of each and the room before it, in px (undefined: the sheet's 22). */
const items = (mod, text) => {
  const all = (el) => flat(el).flatMap((x) => (typeof x.type === 'function' && x.type.name === 'ListView' ? [x, ...all(x.type(x.props))] : [x]));
  return all(mod.Rich({ text })).filter((x) => x.type === 'li').map((li) => [flat(li.props.children).find((x) => typeof x.props?.text === 'string').props.text, li.props.style?.marginInlineStart]);
};
test('an item read from the other side than the one around it takes the steps outside it too: each level is 22 further in than the last, on its own side', async (t) => {
  const { mod } = await transcript(t);
  assert.deepEqual(items(mod, `- ${EN}\n  - Bed\n    - Row\n- ${AR}\n  - ${HE}\n    - ${AR}`).map(([, room]) => room), Array(6).fill(undefined), 'one side all the way: as before');
  assert.deepEqual(items(mod, `- ${AR}\n  - Bed\n    - Row\n  - ${HE}\n- Path`), [[AR, undefined], ['Bed', 44], ['Row', undefined], [HE, undefined], ['Path', undefined]]);
  assert.deepEqual(items(mod, `1. Bed\n   - [x] ${HE}\n     - ${AR}\n       - Row`), [['Bed', undefined], [HE, 44], [AR, undefined], ['Row', 66]], 'the last is the fourth level: 88 from the left, 22 of them the first item\'s');
});
test('each cell of a table, its head too, takes the direction of its own words; one the reply sets to a side stays there', async (t) => {
  const { mod } = await transcript(t);
  const cells = reply(mod, `| ${AR} | Bed | Row |\n|---|---:|:---:|\n| ${AR} | ${EN} | 3 |`).filter((x) => x.type === 'th' || x.type === 'td');
  assert.equal(cells.length, 6);
  assert.deepEqual(cells.map((x) => x.props.dir), Array(6).fill('auto'));
  assert.deepEqual(cells.map((x) => x.props.style?.textAlign), [undefined, 'right', 'center', undefined, 'right', 'center']);
  const left = reply(mod, `| ${AR} | ${HE} | ${EN} |\n|:---|---|:-|\n| ${AR} | ${HE} | 3 |`).filter((x) => x.type === 'th' || x.type === 'td');
  assert.deepEqual(left.map((x) => x.props.style?.textAlign), ['left', undefined, 'left', 'left', undefined, 'left'], 'a column marked :-- stands to the left whatever its words are in, a plain one on its words\' own side');
  const css = readFileSync(new URL('src/styles/transcript.css', app), 'utf8');
  assert.match(css, /\.bubble-text :is\(th, td\) \{[^}]*text-align: start;/, 'from the side its own direction begins on: the left as before, the right for Arabic');
  assert.doesNotMatch(css, /:dir\(|:is\(th, td\)[^{]*\{[^}]*text-align: (?:left|right)/, 'and no other rule sets a side: a built app would ask for the language of the page, which is English');
  assert.match(css, /\.bubble-text blockquote \{[^}]*padding-left: 10px; border-left: 2px solid/, 'a quote read from the left as before');
  assert.match(css, /\.bubble-text blockquote\[data-rtl\] \{ padding: 0 10px 0 0; border-left: 0; border-right: 2px solid/);
});
