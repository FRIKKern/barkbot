// More > Copy on a bot's answer puts two forms on the clipboard, as Share does: the exact markdown as text/plain, and the
// same words drawn as text/html, so a paste into a mail or a document gets headings, lists, tables, bold and links.
// Before, only the markdown went, and Mail or Word showed ** and |.
// The real menu's own press and choice (app/src/components/MessageActions.tsx), the real chat/copy-text.ts and chat/share.ts,
// with a stand-in React, page and clipboard. A real paste is in scripts/lib/copy-formatted.mjs. Node only: no browser.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

const app = new URL('../app/', import.meta.url), source = new URL('src/', app).href;
const asData = (js) => `data:text/javascript,${encodeURIComponent(js)}`;
const menuFile = new URL('components/MessageActions.tsx', source);
const { transformWithOxc } = await import(pathToFileURL(createRequire(new URL('package.json', app)).resolve('vite')).href);
const { code } = await transformWithOxc(readFileSync(menuFile, 'utf8'), 'MessageActions.tsx', { jsx: { runtime: 'automatic', development: false } });

// React for one component: a ref and a state for each call, in order; an effect runs once.
const REACT = `let slots = [], at = 0, due = [];
const slot = (make) => (at in slots ? slots[at++] : (slots[at] = make(), slots[at++]));
export const useRef = (v) => slot(() => ({current: v}));
export const useState = (v) => { const s = slot(() => { const s = [v, (n) => { s[0] = n; }]; return s; }); return [s[0], s[1]]; };
export const useEffect = (f) => { slot(() => { due.push(f); return true; }); };
export const start = () => { slots = []; };
export const render = (f) => { at = 0; const drawn = f(); due.splice(0).forEach((f) => f()); return drawn; };`;
// share.ts takes blocks, MARK and MD_LINK from the transcript; the patterns as the transcript has them.
const patterns = readFileSync(new URL('components/Transcript.tsx', source), 'utf8').split('\n').filter((line) => /^export const (MD_LINK|MARK) = /.test(line));
assert.equal(patterns.length, 2, 'Transcript.tsx exports MD_LINK and MARK on a line each');
// What the menu draws and says with is stood in for; `said` is what a screen reader is told.
const STOOD = {
  react: REACT,
  'react/jsx-runtime': 'export const jsx = (type, props) => ({type, props}), jsxs = jsx, Fragment = "fragment";',
  '../components/Transcript': `${patterns.join('\n')}\nexport {blocks} from ${JSON.stringify(new URL('components/blocks.ts', source).href)};`,
  './menu-icons': 'export const copyIcon = null, downloadIcon = null;',
  './QuoteSelection': 'export const QUOTE_EVENT = "quote";',
  './said': 'export const say = (text) => { globalThis.__said.push(text); }, sayReady = () => {};',
  './savePicture': 'export const saveName = () => "", savePicture = () => {};',
  './TileMenu': 'export const Menu = () => null;',
  './tips': 'export const Tooltip = () => null;',
};
registerHooks({
  resolve(name, context, next) {
    if (name in STOOD) return next(asData(STOOD[name]), context);
    // The app's own imports leave out .ts, as vite reads them.
    if (context.parentURL?.startsWith(source) && name.startsWith('.') && !/\.[a-z]+$/.test(name)) return next(`${name}.ts`, context);
    return next(name, context);
  },
  load: (url, context, next) => (url === menuFile.href ? { format: 'module', shortCircuit: true, source: code } : next(url, context)),
});
const { MessageMenu } = await import(menuFile.href);
const { shareHtml } = await import('../app/src/chat/share.ts');
const { render, start } = await import(asData(REACT));

const flat = (el) => (!el || typeof el !== 'object' ? [] : Array.isArray(el) ? el.flatMap(flat) : [el, ...flat(el.props?.children)]);
/** More on this message, then `act` in the menu it opens. `forms`: each thing put on the clipboard, by type. `note`: what stands over the
 *  button. `said`: what a screen reader is told. `focus`: how often More got the focus back. */
async function choose(bubble, { act = 'copy', rich = true } = {}) {
  const forms = [];
  let click, focus = 0;
  const keep = ['Element', 'ClipboardItem', 'document', 'window', 'navigator', '__said'].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  const set = (k, value) => Object.defineProperty(globalThis, k, { configurable: true, writable: true, value });
  try {
    set('Element', class { constructor(more) { Object.assign(this, more); } });
    set('ClipboardItem', rich ? class { constructor(parts) { this.parts = parts; } } : undefined);
    set('document', { activeElement: null, addEventListener() {} });
    set('window', { innerWidth: 1000, innerHeight: 700 });
    set('__said', []);
    set('navigator', { clipboard: {
      write: async (items) => { for (const { parts } of items) forms.push(Object.fromEntries(await Promise.all(Object.entries(parts).map(async ([type, blob]) => { assert.equal(blob.type, type); return [type, await blob.text()]; })))); },
      writeText: async (text) => { forms.push({ 'text/plain': text }); },
    } });
    const b = { key: 'seq-7', seq: 7, ...bubble };
    const group = new Element({ dataset: { of: b.key } });
    const more = new Element({ dataset: { act: 'more' }, isConnected: true, closest: (q) => (q === '.msg-action' ? more : q === '.msg-actions' ? group : null),
      getBoundingClientRect: () => ({ left: 0, right: 24, top: 0, bottom: 24 }), setAttribute() {}, removeAttribute() {}, focus() { focus++; } });
    const within = { current: { addEventListener: (_, f) => { click = f; }, removeEventListener() {} } }, bubbles = new Map([[b.key, b]]);
    const draw = () => flat(render(() => MessageMenu({ within, bubbles })));
    start();
    draw();
    click({ target: more });
    const menu = draw().find((x) => x.props?.onAct);
    assert.ok(menu, 'More opens the menu');
    menu.props.onAct(act);
    for (let i = 0; i < 500 && !globalThis.__said.length; i++) await new Promise((ok) => setImmediate(ok));
    const note = draw().find((x) => x.props?.box)?.props.children ?? null;
    return { forms, note, said: globalThis.__said, focus };
  } finally {
    for (const [k, was] of keep) { delete globalThis[k]; if (was) Object.defineProperty(globalThis, k, was); }
  }
}
const answer = (text, more = {}) => ({ role: 'assistant', text, ...more });
/** One copy, both forms, and it says so. */
const both = ({ forms, note, said, focus }, text) => {
  assert.equal(forms.length, 1, 'one copy');
  assert.equal(forms[0]['text/plain'], text, 'text/plain is the exact markdown');
  assert.deepEqual({ note, said, focus }, { note: 'Copied', said: ['Copied'], focus: 1 });
  assert.equal(typeof forms[0]['text/html'], 'string', 'text/html goes beside it');
  return forms[0]['text/html'];
};
/** One copy, the plain text alone, and it says so. */
const plain = ({ forms, note, said, focus }, text) => assert.deepEqual({ forms, note, said, focus }, { forms: [{ 'text/plain': text }], note: 'Copied', said: ['Copied'], focus: 1 });

const MARKED = ['## Tide times', '', 'The **spring** tide, see [the table](https://example.com/tides).', '', '- flood', '- ebb', '', '| Day | High |', '| --- | --- |', '| Monday | **06:12** |', ''].join('\n');

test("an answer's heading, list, table, bold and link go as text/html beside its exact markdown, with no marks and no sender's name", async () => {
  const html = both(await choose(answer(MARKED)), MARKED);
  assert.equal(html, '<h2>Tide times</h2><p>The <strong>spring</strong> tide, see <a href="https://example.com/tides">the table</a>.</p><ul><li>flood</li><li>ebb</li></ul>'
    + '<table><thead><tr><th>Day</th><th>High</th></tr></thead><tbody><tr><td>Monday</td><td><strong>06:12</strong></td></tr></tbody></table>');
  assert.doesNotMatch(html, /\*\*|\||##/);
});

test('a code block keeps its line breaks and spaces', async () => {
  const lines = 'def f(a, b):\n    if a < b:\n        return  a\n\n    return b', text = `Run it:\n\n\`\`\`python\n${lines}\n\`\`\``;
  const html = both(await choose(answer(text)), text);
  assert.equal(html, `<p>Run it:</p><pre><code>${lines.replace('<', '&lt;')}</code></pre>`);
});

test('control: a script tag, other HTML and a javascript: address in an answer come out as Share gives them, as words', async () => {
  const text = 'A <script>alert(1)</script> and <img src=x onerror=alert(2)>\n\n[press](javascript:alert(3)), [**go**](JavaScript:alert(4)), <javascript:alert(5)> and [ok](https://example.com/?a="b"&c)\n\n| <script>x</script> |\n| --- |\n| [y](data:text/html,z) |';
  const html = both(await choose(answer(text)), text);
  assert.equal(`<p><strong>Rex:</strong></p>${html}`, shareHtml([answer(text)], 'Rex'), 'letter for letter what Share gives, without the name');
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<(script|img)\b/i);
  assert.deepEqual([...html.matchAll(/\b(?:href|src)="([^"]*)"/g)].map(([, to]) => to).filter((to) => !to.startsWith('https://example.com/')), [], 'no address but the web one');
});

test('control: a message the person wrote goes as its plain text alone, marks as typed', async () => {
  plain(await choose({ role: 'user', text: MARKED }), MARKED);
});

test('control: with no ClipboardItem in the page the plain text goes, and it says Copied', async () => {
  plain(await choose(answer(MARKED), { rich: false }), MARKED);
});

test("control: an answered question's card, an answer with a picture and no words, and Copy request ID go as plain text alone", async () => {
  plain(await choose(answer('**Which?**', { answered: { question: '**Which?**', letter: 'B', label: 'Cedar' } })), '**Which?**\nB. Cedar');
  plain(await choose(answer('', { images: ['id-1'], imageNames: ['*red*.png'] })), '*red*.png');
  plain(await choose(answer(MARKED), { act: 'id' }), 'seq-7');
});
