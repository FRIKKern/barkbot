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
  let answer = async () => ({id: 'pip'}), keeps, left;
  const settled = () => ({mount: () => {}, again: () => {}, pick: () => {}, rename: () => {}});
  const p = await pages(t, {
    useConversation: () => ({bubbles: [], ready: true, stopped: false, error: null, ask: null, working: null, picture: () => null, turn: () => ({state: 'idle', runs: false, sentAt: 0, heardAt: 0, endedAt: 0, going: false}), send: async (words) => (sent.push(words), null)}),
    startChat: async () => ({sessionId: 's-1', startedAt: null, kept: true}), besideOthers: (x) => x, plainLine: (x) => x, renamer: settled, voiceSaver: settled, computerOnline: () => new Promise(() => {}),
    createFileRoute: () => () => ({}), useRouter: () => ({}), useNavigate: () => async (to) => void went.push(to.search?.bot), placeholderFor: () => '', refusalReason: (e) => e.message,
    createBot: async ({data}) => (made.push(data), answer()), sentList: () => [], newId: () => one.o.newId(), idsOf: () => '',
    draftKept: {...one.d},
  });
  const hooks = registerHooks({
    resolve(name, c, next) {
      if (c.parentURL?.startsWith(DIALOG)) {
        if (FOR_DIALOG[name]) return next(js(FOR_DIALOG[name]), c);
        if (name.startsWith('.')) return next(`${name}.ts${/new-bot-draft/.test(name) ? new URL(c.parentURL).search : ''}`, c);
      }
      if (c.parentURL?.startsWith(DRAFT) && name === './sent-notes') return {url: NOTES, shortCircuit: true}; // as `putIn` writes to the same storage
      return next(name, c);
    },
    load(url, c, next) { const js = code[url] ?? code[url.split('?')[0]]; return js ? {format: 'module', shortCircuit: true, source: js} : next(url, c); },
  });
  t.after(() => hooks.deregister());
  document.createElement = () => new Paragraph(); document.hasFocus = () => false; window.matchMedia = () => ({matches: false});
  const {render, reset, effectsAgain} = await import('react');
  const home = async (botId, kept) => {
    reset();
    const page = await p.mount('routes/index.tsx'), none = () => {};
    return page.draw({
      chat: {host: {id: 'h', online: true}, botId, sessionId: null, startedAt: null, bots: [{id: 'ada', name: 'Ada'}, {id: 'pip', name: 'Pip'}], bot: 'Ada', sessions: {}}, kept,
      openBox: {current: null}, onReturn: none, described: {notes: {}}, previews: {}, previewTimes: {}, state: null, working: [], waitingBots: [], unread: [], onOpened: none, onPick: none, onKeep: (id, start) => { if (start) keeps = {id, start}; }, onDraft: none, prefs: {}, onPref: none, voice: {}, onVoice: none, onRenamed: none,
    });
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
      };
    },
    /** The new bot's page, and its real box with what the page gives it. */
    open: async () => {
      const its = (await home('pip', keeps?.start)).part('Composer');
      await tick(); reset();
      const editor = new Editor(), box = await p.mount('components/Composer.tsx'), entered = [];
      let v = box.draw({...its, onDraft: (d) => { left = d; }, onSend: async (text) => (entered.push(text), null)});
      const prompt = () => v.all.find((x) => x.props?.className === 'prompt').props;
      prompt().ref.current = editor; effectsAgain();
      const draw = async () => { for (let i = 0; i < 3; i++) { v = box.draw(); await p.soon(); } };
      await draw(); await tick();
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
