// Activity's Turns (app/src/chat/turns.ts, components/Turns.tsx) says what is so. Before:
// - It counted tool calls and called them files: one file edited five times read "Edited 5 files".
// - With six turns the last row read "Show 1 more turns".
// The calls go through the page's own conversation (useConversation.ts), as Barkpark sends them. Node only: no browser, no Barkpark.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire, registerHooks} from 'node:module';
import {test} from 'node:test';
import {pathToFileURL} from 'node:url';
import {AT, harness} from './lib/conversation-hook.mjs';

const app = new URL('../app/', import.meta.url);
const load = () => import('../app/src/chat/turns.ts'); // after harness(t), which says how it finds what it imports

// ── Files, not calls ──
/** The open page, its one question drawn, and a turn begun. `tools`: that turn's line of tools, as Turns writes it. */
async function page(t) {
  const h = await harness(t), {turns} = await load();
  assert.deepEqual(h.view().bubbles.map((b) => [b.role, b.text]), [['user', 'Tidy the folder']], 'the question is on the page');
  const tools = () => {
    const {bubbles, tools: heard} = h.view(), {shown} = turns(bubbles, heard);
    assert.equal(shown.length, 1, 'one turn');
    return shown[0].tools;
  };
  assert.equal(tools(), null, 'no tool is heard yet');
  const chat = (f) => h.main().dispatchEvent(new MessageEvent('chat', {data: JSON.stringify(f)}));
  let n = 0;
  return {
    h, tools,
    call: (name, input, id = `call-${++n}`) => h.say('item_started', {native: {params: {item: {type: 'tool_use', id, name, input}}}}),
    chat,
    // claude's own stream says a call twice: as it begins, with no input yet, then whole.
    begins: (id, name) => {
      chat({type: 'stream_event', event: {type: 'content_block_start', content_block: {type: 'tool_use', id, name, input: {}}}});
      const last = h.view().tools.at(-1);
      assert.deepEqual([last?.id, last?.file], [id, undefined], 'the call is heard, its file is not');
    },
    whole: (id, name, input) => chat({type: 'assistant', message: {content: [{type: 'tool_use', id, name, input}]}}),
  };
}
const edit = (file_path) => ({file_path, old_string: 'a', new_string: 'b'});

test('one file edited five times is one file edited', async (t) => {
  const p = await page(t);
  p.h.say('turn_started');
  for (let i = 0; i < 5; i++) p.call('Edit', edit('/work/notes.md'));
  assert.equal(p.h.view().tools.length, 5, 'all five calls were heard');
  assert.equal(p.tools(), 'Edited 1 file');
});

test('one file read in three pieces is one file read, and the edits of it are counted by themselves', async (t) => {
  const p = await page(t);
  p.h.say('turn_started');
  for (const offset of [1, 500, 1000]) p.call('Read', {file_path: '/work/long.md', offset});
  p.call('Write', {file_path: '/work/long.md', content: 'x'}); p.call('MultiEdit', {file_path: '/work/long.md', edits: []});
  assert.equal(p.h.view().tools.length, 5, 'all five calls were heard');
  assert.equal(p.tools(), 'Read 1 file, edited 1 file');
});

test('a notebook changed twice is one file, by the name NotebookEdit gives it', async (t) => {
  const p = await page(t);
  p.h.say('turn_started');
  for (const new_source of ['a', 'b']) p.call('NotebookEdit', {notebook_path: '/work/plot.ipynb', new_source});
  assert.equal(p.h.view().tools.length, 2, 'both calls were heard');
  assert.equal(p.tools(), 'Edited 1 file');
});

test('on claude\'s own stream, where a call is heard before its file, the same: one entry per call, one file', async (t) => {
  const p = await page(t);
  p.chat({type: 'system', subtype: 'init'});
  for (const id of ['e1', 'e2']) { p.begins(id, 'Edit'); p.whole(id, 'Edit', edit('/work/notes.md')); }
  assert.deepEqual(p.h.view().tools.map((x) => [x.id, x.name]), [['e1', 'Edit'], ['e2', 'Edit']]);
  assert.equal(p.tools(), 'Edited 1 file');
});

test('control: different files are counted each, also two of the same name in two folders', async (t) => {
  const p = await page(t);
  p.h.say('turn_started');
  for (const f of ['/work/a/notes.md', '/work/b/notes.md']) p.call('Edit', edit(f)), p.call('Read', {file_path: f});
  assert.equal(p.tools(), 'Edited 2 files, read 2 files');
});

test('control: different files on claude\'s own stream', async (t) => {
  const p = await page(t);
  p.chat({type: 'system', subtype: 'init'});
  for (const id of ['e1', 'e2']) { p.begins(id, 'Edit'); p.whole(id, 'Edit', edit(`/work/${id}.md`)); }
  assert.equal(p.h.view().tools.length, 2);
  assert.equal(p.tools(), 'Edited 2 files');
});

test('control: a call that names no file counts as one', async (t) => {
  const p = await page(t);
  p.h.say('turn_started');
  for (const input of [undefined, {}, {file_path: ''}, {file_path: 7}]) p.call('Read', input);
  assert.equal(p.tools(), 'Read 4 files');
});

test('control: searches, commands, web pages and apps are counted by the call, also with the same input', async (t) => {
  const p = await page(t);
  p.h.say('turn_started');
  const same = {file_path: '/work/a.md', path: '/work', pattern: 'x', command: 'ls', url: 'https://example.com', query: 'x'};
  for (const name of ['Grep', 'Bash', 'WebSearch', 'WebFetch', 'mcp__github__read_file', 'Other']) p.call(name, same), p.call(name, same);
  assert.equal(p.tools(), 'Searched files 2 times, ran 2 commands, searched the web 2 times, read 2 web pages, used GitHub 2 times, used 2 other tools');
});

test('control: one file edited in two turns is one file in each', async (t) => {
  await harness(t);
  const {turns} = await load();
  const asked = [0, 1].map((i) => ({key: `q${i}`, role: 'user', text: 'user', at: AT}));
  const calls = asked.map((q) => ({id: `of-${q.key}`, name: 'Edit', turn: q.key, file: '/work/notes.md'}));
  assert.deepEqual(turns(asked, calls).shown.map((x) => x.tools), ['Edited 1 file', 'Edited 1 file']);
});

// ── The last row ──
/** The card as drawn with `n` turns: how many it shows, and its last row (null: none), with its press. */
async function card(t, n, focus = () => {}) {
  const {transformWithOxc} = await import(pathToFileURL(createRequire(new URL('package.json', app)).resolve('vite')).href);
  const url = new URL('src/components/Turns.tsx', app);
  const {code} = await transformWithOxc(readFileSync(url, 'utf8'), 'Turns.tsx', {jsx: {runtime: 'automatic', development: false}});
  await harness(t);
  const asData = (js) => 'data:text/javascript,' + encodeURIComponent(js);
  const near = {'react/jsx-runtime': 'export const jsx = (type, props) => ({type, props}), jsxs = jsx', './reveal': 'export const reveal = () => {}', './parts': 'export const Section = "section"'};
  let hooks;
  t.after(() => hooks?.deregister());
  hooks = registerHooks({
    resolve(name, context, next) {
      if (context.parentURL !== url.href) return next(name, context);
      return next(name in near ? asData(near[name]) : name.startsWith('.') ? `${name}.ts` : name, context);
    },
    load: (from, context, next) => (from === url.href ? {format: 'module', shortCircuit: true, source: code} : next(from, context)),
  });
  const {Turns} = await import(url.href), {render, reset} = await import('react');
  reset(); // the conversation the harness drew: this card is drawn in its place
  const bubbles = Array.from({length: n}, (_, i) => ({key: `user-${i}`, role: 'user', text: 'user', at: new Date(Date.parse(AT) + i * 1000).toISOString()}));
  const all = (el) => (Array.isArray(el) ? el.flatMap(all) : el?.props ? [el, ...all(el.props.children)] : []);
  const words = (el) => (Array.isArray(el) ? el.map(words).join('') : typeof el === 'string' ? el : words(el?.props?.children ?? ''));
  return () => {
    const buttons = render(() => {
      const rows = all(Turns({bubbles})).filter((x) => x.type === 'button');
      // Attach the button refs before layout effects, in tab order (the first row is 0).
      rows.forEach(({props}, i) => {
        if (props.ref) props.ref.current = {focus: () => focus(i)};
      });
      return rows;
    });
    const more = buttons.find((x) => x.props.className === 'row turns-more');
    return {rows: buttons.filter((x) => x.props.className === 'row turn').length, more: more ? words(more) : null, open: more?.props['aria-expanded'], press: more && ((detail = 0) => more.props.onClick({detail}))};
  };
}

test('six turns: the last row says "Show 1 more turn", and a press shows it', async (t) => {
  const draw = await card(t, 6), {press, ...folded} = draw();
  assert.deepEqual([folded.rows, folded.open], [5, false], 'five are shown, one is folded');
  assert.equal(folded.more, 'Show 1 more turn');
  press();
  const {press: _, ...open} = draw();
  assert.deepEqual(open, {rows: 6, more: 'Show less', open: true});
});

test('control: seven turns say "Show 2 more turns"', async (t) => {
  const seven = (await card(t, 7))();
  assert.deepEqual([seven.rows, seven.more], [5, 'Show 2 more turns']);
});

test('control: five turns have no such row', async (t) => {
  const five = (await card(t, 5))();
  assert.deepEqual([five.rows, five.more], [5, null]);
});

test('opening 995 older turns from the keyboard puts the first newly shown message in reach', async (t) => {
  const focused = [];
  const draw = await card(t, 1000, (i) => focused.push(i));
  const folded = draw();
  assert.equal(folded.more, 'Show 995 more turns');
  assert.deepEqual(focused, []);
  folded.press();
  const open = draw();
  assert.equal(open.rows, 1000);
  assert.deepEqual(focused, [5], 'focus the sixth turn, before the other 994 and Show less');
  draw();
  open.press();
  const again = draw();
  assert.equal(again.rows, 5);
  assert.deepEqual(focused, [5], 'a redraw and folding back take no focus');
  again.press(1);
  assert.equal(draw().rows, 1000);
  assert.deepEqual(focused, [5], 'a pointer press leaves focus alone');
});
