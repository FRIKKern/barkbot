// New Bot has no box for a first message (Grok 1.11.1 has none), and the words that still come with a half-made bot, a Bot
// template's opening words or a First message typed before the box went, are neither lost nor sent: after Create they lie in the
// new bot's own box, and only its person's Enter sends them. The real dialog (NewBotDialog.tsx), the page's Create
// (routes/index.tsx), the box (Composer.tsx) and what keeps unsent words (chat/draft-kept.ts), with no browser and no Barkpark.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire, registerHooks} from 'node:module';
import {test} from 'node:test';
import {pathToFileURL} from 'node:url';
import {tab, close, tick, reset as noTabs, W} from './lib/tabs.mjs';
import {pages} from './lib/home-page.mjs';

const app = new URL('../app/', import.meta.url), src = (f) => new URL(`src/${f}`, app).href;
const {transformWithOxc} = await import(pathToFileURL(createRequire(new URL('package.json', app)).resolve('vite')).href);
const DIALOG = src('components/overlays/NewBotDialog.tsx'), UNSURE = src('chat/create-unsure.ts'), DRAFT = src('chat/new-bot-draft.ts'), NOTES = `${src('chat/sent-notes.ts')}?its`;
const code = {};
// Read here, so that lib/tabs.mjs does not take their storage for a tab's own.
for (const url of [DIALOG, UNSURE, DRAFT, NOTES]) code[url] = (await transformWithOxc(readFileSync(new URL(url), 'utf8'), url.split('/').pop().split('?')[0], {jsx: {runtime: 'automatic'}})).code;
const js = (s) => 'data:text/javascript,' + encodeURIComponent(s);
const FOR_DIALOG = {'../Composer': 'export const Icon = () => null', '../parts': `export {blankName} from '${src('components/blankName.ts')}'; export const fit = () => undefined`};

class Paragraph { lines = []; append(...x) { this.lines.push(...x); } get text() { return this.lines.map((x) => (typeof x === 'string' ? x : x.data ?? '\n')).join(''); } }
class Editor extends EventTarget {
  children = []; focused = 0;
  get firstChild() { return this.children[0]; }
  get innerText() { return this.children.map((p) => p.text).join('\n'); }
  replaceChildren(...x) { this.children = x; }
  querySelectorAll() { return []; }
  focus() { this.focused++; }
}
const LINES = {maybe: 'may have been sent', beside: (x) => x};
const WORDS = 'Help me plan today. Ask what I have on.';
const KEY = 'barkbot.draft.:new-bot';

let loads = 0;
/** One browser with one tab. `dialog`: New Bot, opened on the page as it was last loaded; `load`: the page is loaded again. */
async function browser(t) {
  noTabs();
  const one = await tab('s', {ls: W.disk}), two = await tab('s', {ls: W.disk});
  const made = [], went = [], sent = [];
  let answer = async () => ({id: 'pip'}), keeps, left, unsure;
  const settled = () => ({mount: () => {}, again: () => {}, pick: () => {}, rename: () => {}});
  const p = await pages(t, {
    useConversation: () => ({bubbles: [], ready: true, stopped: false, error: null, ask: null, working: null, picture: () => null, turn: () => ({state: 'idle', runs: false, sentAt: 0, heardAt: 0, endedAt: 0, going: false}), send: async (words) => (sent.push(words), null)}),
    startChat: async () => ({sessionId: 's-1', startedAt: null, kept: true}), besideOthers: (x) => x, plainLine: (x) => x, renamer: settled, voiceSaver: settled, computerOnline: () => new Promise(() => {}),
    createFileRoute: () => () => ({}), useRouter: () => ({}), useNavigate: () => async (to) => void went.push(to.search?.bot), placeholderFor: () => '', refusalReason: (e) => e.message,
    createBot: async ({data}) => (made.push(data), answer()), CreateRetry: function (id) { return new unsure.CreateRetry(id); }, sentList: () => [], newId: () => one.o.newId(), idsOf: () => '',
    draftKept: {...one.d},
  });
  const hooks = registerHooks({
    resolve(name, c, next) {
      if (c.parentURL?.startsWith(DIALOG)) {
        if (FOR_DIALOG[name]) return next(js(FOR_DIALOG[name]), c);
        // The page's one half-made bot, the very module `draft` below reads: passed on, lib/home-page.mjs would give it an address of its own.
        if (/\/new-bot-draft$/.test(name)) return {url: `${DRAFT}${new URL(c.parentURL).search}`, shortCircuit: true};
        if (name.startsWith('.')) return next(`${name}.ts`, c);
      }
      if (c.parentURL?.startsWith(DRAFT) && name === './sent-notes') return {url: NOTES, shortCircuit: true}; // as `putIn` writes to the same storage
      return next(name, c);
    },
    load(url, c, next) { const js = code[url] ?? code[url.split('?')[0]]; return js ? {format: 'module', shortCircuit: true, source: js} : next(url, c); },
  });
  t.after(() => hooks.deregister());
  unsure = await import(UNSURE); // the dialog's own, so that it knows the error the page throws
  document.createElement = () => new Paragraph(); document.hasFocus = () => false; window.matchMedia = () => ({matches: false});
  const {render, reset, effectsAgain} = await import('react');
  const home = async (botId, kept) => {
    reset();
    const page = await p.mount('routes/index.tsx'), none = () => {};
    const first = page.draw({
      chat: {host: {id: 'h', online: true}, botId, sessionId: null, startedAt: null, bots: [{id: 'ada', name: 'Ada'}, {id: 'pip', name: 'Pip'}], bot: 'Ada', sessions: {}}, kept,
      openBox: {current: null}, onReturn: none, described: {notes: {}}, previews: {}, previewTimes: {}, state: null, working: [], waitingBots: [], unread: [], onOpened: none, onPick: none, onKeep: (id, start) => { if (start) keeps = {id, start}; }, onDraft: none, prefs: {}, onPref: none, voice: {}, onVoice: none, onRenamed: none,
    });
    return {part: first.part, later: () => page.draw()};
  };
  const flat = (x) => (Array.isArray(x) ? x.flatMap(flat) : x?.props ? [x, ...flat(x.props.children)] : []);
  let n = ++loads;
  const b = {
    made, went, sent, one, two, disk: window.localStorage,
    answers: (f) => { answer = f; },
    load: () => { n = ++loads; },
    draft: () => import(`${DRAFT}?n=${n}`),
    template: async (x) => (await import(`${DIALOG}?n=${n}`)).startFrom(x),
    dialog: async (more = {}) => {
      const onCreate = (await home('ada')).part('Shell').onCreateBot;
      reset();
      const {NewBotDialog} = await import(`${DIALOG}?n=${n}`);
      let all;
      const see = () => { for (let i = 0; i < 3; i++) all = flat(render(() => NewBotDialog({onCreate, ...more}))); return all; };
      see();
      const name = () => see().find((x) => x.props.id === 'new-bot-name').props;
      return {
        see, get name() { return name().value; }, type: (value) => { name().onChange({target: {value}}); see(); },
        get looks() { const x = see().find((y) => y.type?.name === 'CharacterLooks').props; return `${x.shape} ${x.colour}`; },
        fields: () => see().filter((x) => x.type === 'input' || x.type === 'textarea').map((x) => x.props['aria-label']),
        create: async () => { see().find((x) => x.props.className === 'pill primary').props.onClick(); await tick(); see(); },
        get says() { return see().find((x) => x.props.role === 'alert')?.props.children ?? null; },
        close: () => reset(),
        get button() { const x = see().find((y) => y.props.className === 'pill primary').props; return `${x.children.props.children}${x.disabled ? ', off' : ''}`; },
      };
    },
    /** The new bot's page, and its real box with what the page gives it: first as it opens, then when what the browser kept is read (`looked`). */
    open: async () => {
      const page = await home('pip', keeps?.start), its = page.part('Composer');
      let read = its;
      for (let i = 0; i < 50 && !read.looked; i++) { await tick(); read = page.later().part('Composer'); }
      assert.deepEqual([its.looked, read.looked], [false, true], 'the page reads what was kept, and says so to the box');
      reset();
      const editor = new Editor(), box = await p.mount('components/Composer.tsx'), entered = [];
      let v = box.draw({...its, onDraft: (d) => { left = d; }, onSend: async (text) => (entered.push(text), null)});
      const prompt = () => v.all.find((x) => x.props?.className === 'prompt').props;
      prompt().ref.current = editor; effectsAgain();
      const draw = async () => { for (let i = 0; i < 3; i++) { v = box.draw(); await p.soon(); } };
      await draw(); await tick();
      v = box.draw({looked: read.looked, restored: read.restored}); await draw(); await tick();
      return {
        its, entered, get text() { return editor.innerText; }, get focused() { return editor.focused > 0; },
        enter: async () => { prompt().onKeyDown({key: 'Enter', nativeEvent: {}, preventDefault() {}, currentTarget: editor}); await draw(); await tick(); await draw(); },
        leave: () => { reset(); return left; },
      };
    },
    /** The tab goes, and the page it is loaded as finds this for the new bot. */
    after: async () => { close(one, true); const got = await two.d.load('pip', null, undefined, LINES, () => true); return got?.text ?? null; },
  };
  return b;
}
const old = (d) => JSON.stringify({name: 'Pip', shape: 'star', colour: 'Red', first: WORDS, ...d});

test('New Bot asks for a name and looks only, also with words in the half-made bot', async (t) => {
  const b = await browser(t);
  b.disk.setItem(KEY, old());
  const d = await b.dialog();
  assert.deepEqual(d.fields(), ['Bot name']);
  assert.deepEqual(d.see().filter((x) => /^pill/.test(x.props.className ?? '')).length, 2, 'Cancel and Create');
});

test('a Bot template\'s opening words lie unsent in the new bot\'s box after Create, and Enter sends them once', async (t) => {
  const b = await browser(t);
  await b.template({name: 'Planner', first: WORDS});
  const d = await b.dialog();
  assert.equal(d.name, 'Planner');
  await d.create();
  assert.deepEqual([b.made.map((m) => m.name), b.went], [['Planner'], ['pip']]);
  assert.ok(!JSON.stringify(b.made).includes(WORDS), 'the server function that makes the bot is not given them');
  const box = await b.open();
  assert.ok(!box.its.start.send, 'the box is not told to send');
  assert.deepEqual([box.text, box.focused, box.entered, b.sent], [WORDS, true, [], []]);
  await box.enter();
  assert.deepEqual(box.entered, [WORDS]);
  assert.equal(box.text, '');
});

test('words of a half-made bot kept from before lie unsent in the new bot\'s box, its name and looks as they were', async (t) => {
  const b = await browser(t);
  b.disk.setItem(KEY, old());
  const d = await b.dialog();
  assert.deepEqual([d.name, d.looks], ['Pip', 'star Red']);
  await d.create();
  const box = await b.open();
  assert.ok(!box.its.start.send, 'the box is not told to send');
  assert.deepEqual([box.text, box.entered, b.sent], [WORDS, [], []]);
  assert.equal(box.leave().draft, WORDS, 'the bot left, they are its draft still');
  assert.equal(b.disk.getItem(KEY), null, 'the next New Bot has none of it');
});

test('with no words the new bot\'s box is empty', async (t) => {
  const b = await browser(t);
  const d = await b.dialog();
  d.type('Pip'); await d.create();
  assert.deepEqual(b.went, ['pip']);
  const box = await b.open();
  assert.deepEqual([box.its.start, box.text, b.sent], [undefined, '', []]);
});

for (const [when, opened] of [['before the new bot\'s page is up', false], ['with the words in its box', true]]) test(`a reload ${when}: they are in its box, once`, async (t) => {
  const b = await browser(t);
  b.disk.setItem(KEY, old());
  await (await b.dialog()).create();
  if (opened) await b.open();
  assert.equal(await b.after(), WORDS);
});

test('a reload while Create has no answer: the bot is not offered again, its words are kept, and go with the next one', async (t) => {
  const b = await browser(t);
  b.disk.setItem(KEY, old({shape: 'hex', colour: 'Blue'}));
  b.answers(async () => { throw new TypeError('Failed to fetch'); });
  const d = await b.dialog();
  await d.create();
  assert.match(d.says, /did not say whether the bot was made/);
  b.load(); b.answers(async () => ({id: 'pip'}));
  const next = await b.dialog({looks: [{shape: 'hex', colour: 'Blue'}]});
  assert.equal(next.name, '', 'no name, so Create is off');
  assert.notEqual(next.looks, 'hex Blue', 'looks no bot has');
  next.type('Bo'); await next.create();
  assert.equal((await b.open()).text, WORDS);
  assert.equal(b.disk.getItem(KEY), null);
});

test('a Create that is refused keeps the name, the looks and the words, also through a reload', async (t) => {
  const b = await browser(t);
  b.disk.setItem(KEY, old());
  b.answers(async () => { throw new Error('no room'); });
  const d = await b.dialog();
  await d.create();
  assert.match(d.says, /was not made: no room/);
  b.load();
  assert.deepEqual((await b.draft()).openDraft(true), JSON.parse(old()));
});

// ── New Bot closed while Create is on its way, or after it, and opened again ──
// `dialog` mounts a new one each time, and the one before it is gone, as Escape, Cancel and the cross leave it.
/** An answer the test gives when it will. */
const held = () => { let ok, no; const answer = new Promise((yes, not) => { ok = yes; no = not; }); return {answer: () => answer, ok, no}; };

test('closed while it creates and opened again: it still says Creating…, a press makes no second bot, and it goes as the bot is made', async (t) => {
  const b = await browser(t), its = held();
  b.answers(its.answer);
  const d = await b.dialog();
  d.type('Pip'); await d.create();
  assert.deepEqual([b.made.length, d.button], [1, 'Creating…, off']);
  let closed = 0;
  const again = await b.dialog({onClose: () => closed++});
  assert.deepEqual([again.name, again.button, again.says], ['Pip', 'Creating…, off', null]);
  await again.create();
  assert.equal(b.made.length, 1, 'one Pip');
  its.ok({id: 'pip'}); await tick(); again.see();
  assert.deepEqual([b.made.length, b.went, closed > 0], [1, ['pip'], true]);
  const next = await b.dialog();
  assert.deepEqual([next.name, next.button, next.says], ['', 'Create, off', null], 'the next New Bot is a new one');
  next.type('Bo'); assert.equal(next.button, 'Create');
});

test('closed while it creates, and then not made: New Bot says why, holds the bot as it was, and Create makes it', async (t) => {
  const b = await browser(t), its = held();
  b.disk.setItem(KEY, old());
  b.answers(its.answer);
  await (await b.dialog()).create();
  const none = await b.dialog(); // open as the answer comes
  its.no(new Error('no room')); await tick();
  assert.deepEqual([none.says, none.button], ['The bot was not made: no room', 'Create']);
  const d = await b.dialog(); // and opened after it
  assert.deepEqual([d.says, d.name, d.looks, d.button], ['The bot was not made: no room', 'Pip', 'star Red', 'Create']);
  b.answers(async () => ({id: 'pip'}));
  await d.create();
  assert.deepEqual([b.made.map((m) => `${m.name} ${m.shape} ${m.colour}`), b.went], [['Pip star Red', 'Pip star Red'], ['pip']]);
});

for (const when of ['before it was closed', 'after it was closed']) test(`Barkpark did not say whether the bot was made, ${when}: opened again it says so and does not offer that bot, and another can be made`, async (t) => {
  const b = await browser(t), its = held();
  b.disk.setItem(KEY, old());
  b.answers(its.answer);
  let d = await b.dialog();
  await d.create();
  const lost = async () => { its.no(new TypeError('Failed to fetch')); await tick(); };
  if (when.startsWith('before')) {
    await lost();
    assert.deepEqual([d.name, d.button], ['Pip', 'Create, off'], 'in the same window as before');
    d = await b.dialog();
  } else { d.close(); await lost(); d = await b.dialog(); }
  assert.match(d.says, /did not say whether the bot was made\. Reload to see/);
  assert.deepEqual([d.name, d.button], ['', 'Create, off'], 'no name, so a press makes nothing');
  await d.create();
  assert.equal(b.made.length, 1);
  b.answers(async () => ({id: 'bo'}));
  d.type('Bo'); await d.create();
  assert.deepEqual([b.made.map((m) => m.name), d.says], [['Pip', 'Bo'], null]);
});

for (const when of ['after the answer', 'while it said Creating…']) test(`Barkpark did not say whether the bot was made, and another name was typed ${when}: that name is there when New Bot is opened again, and can be made`, async (t) => {
  const b = await browser(t), its = held();
  b.answers(its.answer);
  const d = await b.dialog();
  d.type('Pip'); await d.create();
  const lost = async () => { its.no(new TypeError('Failed to fetch')); await tick(); };
  if (when.startsWith('after')) { await lost(); d.type('Bo'); } else { d.type('Bo'); await lost(); }
  const again = await b.dialog();
  assert.match(again.says, /did not say whether the bot was made\. Reload to see/);
  assert.deepEqual([again.name, again.button], ['Bo', 'Create'], 'only the name that was sent goes');
  b.answers(async () => ({id: 'bo'}));
  await again.create();
  assert.deepEqual([b.made.map((m) => m.name), again.says], [['Pip', 'Bo'], null]);
});

for (const typed of ['', 'Bo']) for (const reopen of [false, true]) test(`a record may be saved after the name was ${typed ? 'changed to Bo' : 'cleared'}${reopen ? ' and the dialog reopened' : ''}: Create can finish Pip as sent`, async (t) => {
  const b = await browser(t), its = held();
  b.disk.setItem(KEY, old({name: ''}));
  b.answers(its.answer);
  let d = await b.dialog();
  const field = () => d.see().find((x) => x.props.id === 'new-bot-name').props;
  const looks = () => d.see().find((x) => x.type?.name === 'CharacterLooks').props;
  d.type('Pip'); await d.create();
  assert.deepEqual([d.button, field().readOnly, looks().disabled], ['Creating…, off', false, false]);
  d.type(typed);
  looks().onShape('hex'); looks().onColour('Blue');
  if (reopen) { d.close(); d = await b.dialog(); }
  assert.deepEqual([d.name, d.looks, d.button], [typed, 'hex Blue', 'Creating…, off']);
  its.ok({retry: 'an-id'}); await tick();
  assert.match(d.says, /may already be saved/);
  assert.deepEqual([d.name, d.looks, d.button], ['Pip', 'star Red', 'Create']);
  assert.deepEqual([field().readOnly, looks().disabled], [true, true]);
  assert.deepEqual((await b.draft()).openDraft(true), JSON.parse(old()));
  assert.deepEqual(JSON.parse(b.disk.getItem(KEY)), {name: '', shape: 'hex', colour: 'Blue', first: WORDS});
  b.answers(async () => ({id: 'an-id'}));
  await d.create();
  const pip = {name: 'Pip', shape: 'star', colour: 'Red'};
  assert.deepEqual(b.made, [pip, {...pip, retry: 'an-id'}]);
});

test('a plain refusal keeps the name typed during Creating…', async (t) => {
  const b = await browser(t), its = held();
  b.answers(its.answer);
  const d = await b.dialog();
  d.type('Pip'); await d.create(); d.type('Bo');
  its.no(new Error('no room')); await tick();
  assert.deepEqual([d.name, d.button, JSON.parse(b.disk.getItem(KEY)).name], ['Bo', 'Create', 'Bo']);
});

test('an answer asking to finish Pip leaves a Bot template picked since alone', async (t) => {
  const b = await browser(t), its = held();
  b.answers(its.answer);
  const d = await b.dialog();
  d.type('Pip'); await d.create();
  await b.template({name: 'Planner', first: WORDS});
  const next = await b.dialog();
  its.ok({retry: 'an-id'}); await tick();
  assert.deepEqual([(await b.draft()).openDraft(true).name, next.name, next.button, next.says], ['Planner', 'Planner', 'Create', null]);
});

test('closed on a bot that may be saved already: the next Create, in New Bot opened again, finishes that same bot', async (t) => {
  const b = await browser(t);
  b.answers(async () => ({retry: 'an-id'}));
  const d = await b.dialog();
  d.type('Pip'); await d.create();
  const line = d.says;
  assert.match(line, /may already be saved/);
  const again = await b.dialog();
  assert.deepEqual([again.says, again.name, again.button], [line, 'Pip', 'Create']);
  b.answers(async () => ({id: 'an-id'}));
  await again.create();
  assert.deepEqual(b.made.map((m) => m.retry), [undefined, 'an-id']);
});

for (const end of ['made', 'refused']) test(`a Bot template picked while another bot is being made: it can be made too, and stays as it is when that one is ${end}`, async (t) => {
  const b = await browser(t), its = held();
  b.answers(its.answer);
  const d = await b.dialog();
  d.type('Pip'); await d.create();
  await b.template({name: 'Planner', first: WORDS});
  const next = await b.dialog();
  assert.deepEqual([next.name, next.button, next.says], ['Planner', 'Create', null]);
  if (end === 'made') its.ok({id: 'pip'}); else its.no(new Error('no room'));
  await tick();
  assert.deepEqual([(await b.draft()).openDraft(true).name, next.button, next.says], ['Planner', 'Create', null]);
});
