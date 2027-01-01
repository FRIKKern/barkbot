// The real document head on a new visit, and the live page with its loader answer supplied or read by the route itself. One browser's storage, and the real place of each account
// in it (app/src/chat/account.ts): a server signed in as an account sends its mark, in a meta tag that <HeadContent /> brings.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import test from 'node:test';
import {pathToFileURL} from 'node:url';
import {runInNewContext} from 'node:vm';
import {fleetTurns} from '../app/src/chat/fleet-state.ts';
import {ACCOUNT_META, PLACE_SCRIPT} from '../app/src/chat/account.ts';
import {toBox} from '../app/src/components/toFind.ts';
import {pages} from './lib/home-page.mjs';

const ada = {id: 'a', name: 'Ada'}, bea = {id: 'b', name: 'Bea'};
const key = 'barkbot.lastBot'; // of the first account met here
const A = 'aaaaaaaa-0000-4000-8000-000000000001', B = 'bbbbbbbb-0000-4000-8000-000000000002'; // the marks of two accounts
const app = new URL('../app/', import.meta.url);
const {redirect, isRedirect} = createRequire(new URL('package.json', app))('@tanstack/react-router');
const {transformWithOxc} = await import(pathToFileURL(createRequire(new URL('package.json', app)).resolve('vite')).href);
const root = readFileSync(new URL('src/routes/__root.tsx', app), 'utf8');
const {code} = await transformWithOxc(root.replace(/^import .*$/gm, '').replace('export const Route', 'const Route')
  .replaceAll('import.meta.env.DEV', 'false'), '__root.tsx', {jsx: {runtime: 'classic'}});
const headOf = (React, more) => runInNewContext(code + '\nDocument({})', {
  createRootRouteWithContext: () => () => ({}), useEffect() {}, React, Scripts: () => null, ACCOUNT_META, PLACE_SCRIPT,
  THEME_SCRIPT: '', TEXT_SCRIPT: '', COMPOSED_SCRIPT: '', TYPING_SCRIPT: '', HIDDEN_KEY: 'hidden', ...more,
});
const HeadContent = () => null;
const head = headOf({createElement: (type, props, ...children) => ({type, props, children})}, {HeadContent}).children.find((el) => el.type === 'head').children;

// Only the browser's storage survives closing the page. A push or a second replacement fails. The head is read from the top: a script finds
// only the tags that stand before it. `tags`: what the route brings to <HeadContent />. `how`: the browser's own word for this visit.
function visit(storage, path = '/', tags = [], how = 'navigate') {
  const location = new URL(path, 'https://barkbot.invalid');
  const replacements = [], there = [];
  location.replace = (url) => replacements.push(new URL(url, location));
  const win = new EventTarget();
  const document = {querySelector: (q) => there.find((tag) => q === `meta[name=${tag.name}]`) ?? null};
  const context = {location, localStorage: storage, URL, URLSearchParams, window: win, document, performance: {getEntriesByType: () => [{type: how}]},
    addEventListener: win.addEventListener.bind(win), removeEventListener: win.removeEventListener.bind(win)};
  for (const el of head) {
    if (el.type === HeadContent) there.push(...tags);
    if (el.type === 'script') runInNewContext(el.props.dangerouslySetInnerHTML.__html, context);
  }
  assert.ok(replacements.length <= 1);
  assert.equal(there.length, tags.length, 'the head has its tags');
  return {at: replacements[0] ?? location, replaced: replacements.length, win};
}

let documents = 0;
async function page(t, {loadChat, loadSettings = async () => ({})} = {}) {
  let otherAccount, asked, panel;
  const load = (bot = asked) => route.loader({deps: {bot}});
  let route, data, account, place = '', reloads = 0, how = 'navigate';
  const moves = [], redirects = [], button = {};
  const prompt = {focus() { document.activeElement = this; }};
  const p = await pages(t, {
    stood: ['../chat/outbox', '../chat/sent-notes', '../chat/waiting-kept'],
    redirect, toBox,
    useConversation: () => ({bubbles: [], botState: 'idle', turn: () => ({})}),
    draftKept: {load: async () => null, placed() {}},
    outbox: {listen() {}, mark: () => 0, going: () => 0, partHere() {}, retryOf() {}, find() {}, mayHaveGone: () => false},
    createFileRoute: () => (options) => { route = options; return {useLoaderData: () => data}; },
    useRouter: () => ({clearCache() {}, invalidate: () => load()}), useNavigate: () => (move) => moves.push(move),
    useDescribe: () => ({lines: {}}), shownLine: (_, read) => read,
    useFleet: () => () => 'idle', fleetTurns, useUnread: () => [], useKeptUnread: () => [],
    loadChat, loadSettings, loadVoice: async () => ({}), otherAccount: (mark) => otherAccount(mark),
    ACCOUNT_META, place: {toString: () => place},
  });
  window.location = {reload: () => { reloads++; }};
  t.mock.method(performance, 'getEntriesByType', () => [{type: how}]);
  const {kept, draw: home} = await p.mount('routes/index.tsx');
  const {render, reset} = await import('react');
  const draw = (bot, asked = bot.id, extra = {}) => {
    data = {bot: bot.name, botId: bot.id, bots: [ada, bea], host: {id: 'desk'}, sessions: {}, settings: {}, readAt: null, asked, account, ...extra};
    return render(() => {
      const loaded = route.component();
      const ready = loaded.type(loaded.props);
      return ready.type(ready.props);
    });
  };
  /** A new document. `mark`: the account the server is signed in as, or NONE.`visited`: Back brings it from the browser's own copy. */
  const open = async (path, mark = A, visited = 'navigate') => {
    reset();
    account = mark || undefined;
    const tags = route.head({loaderData: {account}}).meta;
    const {at, replaced, win} = visit(window.localStorage, path, tags, visited);
    how = replaced ? 'navigate' : visited;
    window.location.search = at.search;
    panel = null;
    document.activeElement = document.body = {};
    document.querySelector = (q) => tags.find((tag) => q === `meta[name=${tag.name}]`) ??
      (panel && q.split(/,\s*/).includes(panel) ? button : q === '.convo .prompt' && !panel ? prompt : null);
    ({place, otherAccount} = await import(`../app/src/chat/account.ts?last-bot=${++documents}`));
    const search = route.validateSearch(Object.fromEntries(at.searchParams));
    asked = route.loaderDeps({search}).bot;
    return {at, replaced, win, asked};
  };
  await open('/start');
  // Follow one TanStack redirect through the same route. The server answers immediately, even on the second read.
  const press = async (action) => {
    const before = reloads;
    const answer = await Promise.race([action().catch((e) => {
      if (!isRedirect(e)) throw e;
      const {to, replace, hash, search, reloadDocument} = e.options;
      assert.equal(to, '/');
      assert.equal(replace, true);
      assert.equal(hash, true);
      assert.ok(!reloadDocument);
      const next = search({x: 'kept'});
      assert.equal(next.x, 'kept');
      redirects.push(next.bot);
      window.location.search = '?' + new URLSearchParams(next);
      asked = route.loaderDeps({search: route.validateSearch(next)}).bot;
      return load();
    }), new Promise((done) => setImmediate(done))]);
    assert.equal(reloads, before, 'Check again must keep the document');
    assert.ok(answer, 'Check again finished');
    return answer;
  };
  const retry = async (failed, keyboard = false) => {
    data = failed;
    panel = '.load-failed button';
    const failure = render(() => route.component().props.failure);
    const detach = failure.props.panelRef({contains: (el) => el === button});
    if (keyboard) document.activeElement = button;
    const answer = await press(failure.props.onRetry);
    if (!answer.loadFailure) {
      // React detaches the ref before removal. The DOM returns focus to body when its focused node goes.
      detach();
      panel = null;
      if (document.activeElement === button) document.activeElement = document.body;
    }
    return answer;
  };
  const retryEmpty = (empty) => {
    const {all} = home({chat: empty, prefs: empty.settings, voice: empty.voice, described: {notes: {}},
      state: 'idle', waitingBots: [], unread: [], openBox: {current: null}});
    const check = all.find((el) => el.type === 'button' && el.props.className?.split(' ').includes('load-empty-check'));
    assert.equal(check?.props.children, 'Check again');
    panel = '.load-empty-check';
    return press(check.props.onClick);
  };
  return {draw, open, kept, moves, load, retry, retryEmpty, redirects, prompt, reloads: () => reloads};
}
const NONE = ''; // the server sent no mark
const bots = (kept) => [...kept].filter(([k]) => k !== 'barkbot.account');

function chat({data}) {
  const bot = data === bea.id ? bea : ada;
  return {bot: bot.name, botId: bot.id, bots: [ada, bea], host: {id: 'desk'}, sessions: {}, account: A};
}

for (const last of [bea, ada, null]) test(`plain / fails with ${last?.name ?? 'nothing'} kept, Check again opens and keeps ${(last ?? ada).name} without reloading`, async (t) => {
  let reads = 0;
  const {load, draw, open, retry, kept, reloads, redirects} = await page(t, {
    loadChat: async (request) => ++reads === 1 ? {loadFailure: 'unavailable'} : chat(request),
  });
  if (last) draw(last);
  const failed = await load(null);
  assert.equal(failed.loadFailure, 'unavailable');
  assert.equal((await open('/', failed.account ?? NONE)).asked, null);
  const answer = await retry(failed);
  assert.deepEqual(redirects, last === bea ? [bea.id] : []);
  assert.equal(kept.get(key), last?.id);
  draw(answer, answer.asked, answer);
  const expected = last ?? ada;
  assert.equal(answer.bot, expected.name, 'Check again opened Ada instead of Bea');
  assert.equal(kept.get(key), expected.id);
  assert.equal(reloads(), 0);
});

test('keyboard focus moves from Check again to Prompt when Bea was kept and Ada comes first', async (t) => {
  const reads = [];
  const {draw, load, open, retry, prompt, kept} = await page(t, {
    loadChat: async (request) => reads.push(request.data) === 1 ? {loadFailure: 'unavailable'} : chat(request),
  });
  draw(bea);
  const failed = await load(null);
  await open('/', failed.account ?? NONE);
  const answer = await retry(failed, true);
  draw(answer, answer.asked, answer);
  assert.deepEqual(reads, [null, null, bea.id]);
  assert.equal(answer.botId, bea.id);
  assert.equal(kept.get(key), bea.id);
  assert.equal(document.activeElement, prompt);
});

test('Check again on the no-computer page opens the second account’s Bea and leaves the first account’s Ada alone', async (t) => {
  let connected = false;
  const {draw, open, load, retryEmpty, kept, redirects} = await page(t, {
    loadChat: async (request) => connected ? {...chat(request), account: B} : {...chat(request), host: null, account: undefined},
  });
  draw(ada);
  await open('/', B);
  draw(bea);
  await open('/', NONE);
  const empty = await load();
  connected = true;
  const answer = await retryEmpty(empty);
  assert.deepEqual(redirects, [bea.id]);
  assert.equal(answer.botId, bea.id);
  assert.equal(kept.get(key), ada.id);
  assert.equal(kept.get(`barkbot@${B}.lastBot`), bea.id);
});

test('Check again on a marked page leaves the document in place', async (t) => {
  const {retry, reloads, kept} = await page(t, {loadChat: async (request) => chat(request)});
  kept.set(key, bea.id);
  const answer = await retry({loadFailure: 'unavailable'});
  assert.equal(reloads(), 0);
  assert.equal(answer.botId, ada.id);
});

test('a working / without a mark can refresh while someone writes', async (t) => {
  const {load, draw, open, reloads, kept} = await page(t, {loadChat: async (request) => chat(request)});
  kept.set(key, bea.id);
  await open('/', NONE);
  draw(ada, null);
  assert.equal((await load()).botId, ada.id);
  assert.equal(reloads(), 0);
});

test('a Settings failure or an explicit bot still leaves the document in place', async (t) => {
  let settings = false;
  const {open, retry, reloads, kept} = await page(t, {
    loadChat: async (request) => chat(request),
    loadSettings: async () => { if (!settings) throw Error('offline'); return {}; },
  });
  kept.set(key, bea.id);
  const failed = {loadFailure: 'unavailable'};
  await open('/', NONE);
  assert.equal((await retry(failed)).loadFailure, failed.loadFailure);
  settings = true;
  for (const path of ['/?bot=', '/?bot=b']) {
    await open(path, NONE);
    assert.equal((await retry(failed)).botId, path.endsWith('b') ? bea.id : ada.id);
  }
  assert.equal(reloads(), 0);
});

test('Check again still opens Ada if reading the kept bot fails', async (t) => {
  const {open, retry} = await page(t, {loadChat: async (request) => chat(request)});
  await open('/', NONE);
  const real = window.localStorage;
  let blocked = 0;
  window.localStorage = {
    getItem: (name) => {
      if (name === key) { blocked += 1; throw Error('blocked'); }
      return real.getItem(name);
    },
    setItem: (name, value) => real.setItem(name, value),
    removeItem: (name) => real.removeItem(name),
  };
  assert.equal((await retry({loadFailure: 'unavailable'})).botId, ada.id);
  assert.ok(blocked > 0, 'the kept bot was asked for, and the read failed');
});

test('close Bea and open the plain address again: the loader asks for Bea', async (t) => {
  const {draw, open, kept} = await page(t);
  draw(bea);
  const next = await open('/');
  assert.equal(next.asked, bea.id);
  assert.equal(next.replaced, 1);
  assert.deepEqual(bots(kept), [[key, bea.id]]);
});

test('two accounts in one browser: neither is sent to the other\'s bot, and each comes back to its own', async (t) => {
  const {draw, open} = await page(t);
  draw(bea);
  const other = await open('/', B);
  assert.equal(other.asked, null, 'B was sent to the bot A used last');
  assert.equal(other.replaced, 0);
  draw(ada, other.asked);
  for (const [mark, bot] of [[A, bea], [B, ada], [A, bea]]) {
    const back = await open('/', mark);
    assert.equal(back.asked, bot.id, `${mark === A ? 'A' : 'B'} comes back to ${bot.name}`);
    draw(bot);
  }
});

test('an old shared barkbot.lastOpen sends nobody anywhere, and is not told as anyone\'s', async (t) => {
  const {open, kept} = await page(t);
  kept.set('barkbot.lastOpen', bea.id);
  for (const mark of [A, B, NONE, A]) assert.equal((await open('/', mark)).asked, null, 'sent to a bot that nobody is known to have used');
});

test('with no mark from the server nothing is read and nothing is kept: it may be another account than the last one here', async (t) => {
  const {draw, open} = await page(t);
  draw(bea);
  const unknown = await open('/', NONE);
  assert.equal(unknown.asked, null, 'sent to the bot of the account that was here last');
  draw(ada, unknown.asked);
  window.dispatchEvent(new Event('focus'));
  assert.equal((await open('/')).asked, bea.id, 'A still has Bea');
});

test('the account changes in another tab while this page is open: a focus here moves neither account\'s bot', async (t) => {
  const {draw, open, kept} = await page(t);
  await open('/', B);
  draw(ada, null);
  await open('/');
  draw(bea);
  const before = bots(kept);
  kept.set('barkbot.account', JSON.stringify({first: A, now: B}));
  window.dispatchEvent(new Event('focus'));
  assert.deepEqual(bots(kept), before);
  assert.equal((await open('/', B)).asked, ada.id, 'B still has Ada');
  assert.equal((await open('/')).asked, bea.id, 'A still has Bea');
});

test('Back brings A\'s older document while B is signed in: it goes nowhere, keeps nothing, and is loaded anew', async (t) => {
  const {draw, open, kept, reloads} = await page(t);
  draw(bea);
  await open('/', B);
  draw(ada, null);
  const before = bots(kept);
  const old = await open('/', A, 'back_forward');
  assert.equal(old.asked, null, 'B was sent to the bot A used last');
  assert.equal(reloads(), 1);
  draw(bea, null);
  window.dispatchEvent(new Event('focus'));
  assert.deepEqual(bots(kept), before);
  assert.equal((await open('/', B, 'reload')).asked, ada.id, 'B still has Ada');
});

test('control: Back to the same account\'s document still opens on its bot', async (t) => {
  const {draw, open} = await page(t);
  draw(bea);
  assert.equal((await open('/', A, 'back_forward')).asked, bea.id);
});

test('control: in the page as React serves it, the mark stands before the script that reads it', async () => {
  const need = createRequire(new URL('package.json', app)), React = need('react');
  const html = need('react-dom/server').renderToString(headOf(React, {HeadContent: () => React.createElement('meta', {name: ACCOUNT_META, content: A})}));
  const tag = html.indexOf(`content="${A}"`), script = html.indexOf('location.replace(');
  assert.ok(tag > 0 && script > tag, JSON.stringify({tag, script}));
});

test('control: a link wins, including a bot parameter with no value', async (t) => {
  const {draw, open} = await page(t);
  draw(bea);
  for (const id of [ada.id, '']) {
    const next = await open('/?bot=' + id);
    assert.equal(next.asked, id);
    assert.equal(next.replaced, 0);
  }
});

test('control: a gone bot opens the first and repairs the address and the kept id', async (t) => {
  const {draw, open, moves, kept} = await page(t);
  kept.set(key, bea.id);
  const {asked} = await open('/');
  assert.equal(asked, bea.id);
  draw(ada, asked, {bots: [ada]});
  assert.equal(moves.length, 1);
  assert.equal(moves[0].replace, true);
  const search = typeof moves[0].search === 'function' ? moves[0].search({bot: asked}) : moves[0].search;
  assert.equal(search.bot, ada.id);
  draw(ada, search.bot, {bots: [ada]});
  assert.equal(kept.get(key), ada.id);
});

test('control: empty storage leaves the address alone and the first bot is then remembered', async (t) => {
  const {draw, open, kept} = await page(t);
  const next = await open('/');
  assert.equal(next.replaced, 0);
  assert.equal(next.asked, null);
  draw(ada, next.asked);
  assert.equal(kept.get(key), ada.id);
});

test('control: storage that throws on read and write still lets the page open', async (t) => {
  const {draw, open} = await page(t);
  const blocked = () => { throw Error('blocked'); };
  window.localStorage = {getItem: blocked, setItem: blocked};
  assert.equal((await open('/')).replaced, 0);
  draw(ada, null);
  window.dispatchEvent(new Event('focus'));
});

test('control: other paths stay put, other parameters and the hash survive on /', async (t) => {
  const {kept, open} = await page(t);
  kept.set(key, bea.id);
  for (const path of ['/gate/oracle-turn-1040', '/no-such-page']) assert.equal((await open(path)).replaced, 0);
  const {at} = await open('/?x=one&x=two#here');
  assert.deepEqual(at.searchParams.getAll('x'), ['one', 'two']);
  assert.equal(at.hash, '#here');
  assert.equal(at.searchParams.get('bot'), bea.id);
});

test('control: no computer or one unread bot cannot replace Bea, even on focus', async (t) => {
  const {draw, kept, moves} = await page(t);
  kept.set(key, bea.id);
  draw({id: 'no-computer', name: 'BarkBot'}, null, {host: null});
  window.dispatchEvent(new Event('focus'));
  assert.equal(kept.get(key), bea.id);
  draw(ada, bea.id, {requestedUnread: true});
  window.dispatchEvent(new Event('focus'));
  assert.equal(kept.get(key), bea.id);
  assert.deepEqual(moves, []);
});

test('control: a failed refresh showing cached Bea cannot take the choice back from another window', async (t) => {
  const {draw, kept, moves} = await page(t);
  draw(bea);
  kept.set(key, ada.id);
  draw(ada, bea.id, {requestedUnread: true});
  window.dispatchEvent(new Event('focus'));
  assert.equal(kept.get(key), ada.id);
  assert.deepEqual(moves, []);
});

test('control: the window used last wins until it closes', async (t) => {
  const {draw, open, kept} = await page(t);
  draw(bea);
  kept.set(key, ada.id);
  window.dispatchEvent(new Event('focus'));
  assert.equal(kept.get(key), bea.id);
  await open('/');
  kept.set(key, ada.id);
  window.dispatchEvent(new Event('focus'));
  assert.equal(kept.get(key), ada.id);
});

test('control: a press before the page is ready still counts once', async (t) => {
  const {open, kept} = await page(t);
  kept.set(key, bea.id);
  const {win} = await open('/?bot=b');
  const tile = {dataset: {pickBot: ada.id}, hasAttribute: () => false};
  win.closest = () => tile;
  win.dispatchEvent(Object.assign(new Event('click'), {button: 0}));
  assert.equal(win.barkbotTakePick(), ada.id);
  assert.equal(win.barkbotTakePick, undefined);
});
