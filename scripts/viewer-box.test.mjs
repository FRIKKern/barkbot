// Words typed in the box under an open picture are there after the page is loaded again, by hand or by itself as the code is switched: in the bot's own box,
// just as closing the viewer puts them there. The real routes/index.tsx, Viewer.tsx and Composer.tsx, with no browser (lib/viewer-page.mjs).
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {W, reset, server, sleep} from './lib/tabs.mjs';
import {pace, person} from './lib/viewer-page.mjs';

const Q = 'what is this drawn on', MORE = `${Q}, and by whom`, P = 'north.png north', D = 'to the bot';
const MAY = /may have been sent.*look in the conversation/i, REFUSED = /was not sent/;
const lines = (x) => x.text.split('\n').filter(Boolean).sort();
const used = () => Object.entries(W.disk).reduce((n, [k, v]) => n + k.length + v.length, 0);
/** The storage takes no more than this many letters over what it has now. */
const full = (left) => { const most = used() + left; W.quota = (k, v) => used() - (k in W.disk ? k.length + W.disk[k].length : 0) + k.length + String(v).length > most; };
const outs = () => Object.keys(W.disk).filter((k) => k.startsWith('barkbot.out.'));
const start = async (draft) => { const me = await person(); if (draft) await me.type(draft); return me; };

for (const name of ['Bergen marked.png', '']) for (const action of ['send', 'edit', 'store refused', 'store kept']) {
  test(`a ${name ? 'marked' : 'nameless'} picture in the viewer: ${action}`, async () => {
    reset();
    const id = 'north', edit = action === 'edit', refused = action === 'store refused';
    let me, failures = 0;
    const until = async (ready, what) => {
      const end = Date.now() + 10000;
      while (!ready()) {
        assert.ok(Date.now() < end, what);
        await me.rest(0);
      }
    };
    try {
      me = await start();
      assert.deepEqual([me.viewer, me.box.text, me.pictures, outs(), server.asked, server.ran], [null, '', [], [], [], []]);
      me.t.view({ids: [id], names: [name], at: 0, picture: (x) => `/${x}`});
      await until(() => me.viewer !== null, 'viewer open');
      assert.deepEqual(me.viewer, {text: '', line: null});
      if (refused) W.idbMode = (mode, tab, db) => {
        if (mode !== 'readwrite' || tab !== me.t || db !== 'barkbot-waiting') return 'ok';
        failures++;
        return 'fail';
      };
      await me.ask(Q);
      assert.deepEqual([me.viewer.text, server.asked.length], [Q, 0]);
      if (refused || action === 'store kept') {
        await until(() => outs().length === 1, 'one saved viewer draft');
        const row = JSON.parse(W.disk[outs()[0]]), mine = me.t.o.find(row.id);
        await until(() => !mine.moving, 'the picture store to answer');
        assert.deepEqual([row.text, row.items.map((p) => [p.ref, p.name]), mine.files, failures > 0], [Q, [[id, name]], !refused, refused]);
        assert.deepEqual([me.box.text, me.box.line, me.pictures], ['', null, []]);
        const before = me.t;
        me = await me.again();
        assert.notEqual(me.t, before);
        await until(() => me.box.text === Q, 'the viewer words in the new box');
        assert.deepEqual([me.viewer, server.asked, me.pictures.map((p) => [p.ref, p.name])], [null, [], refused ? [] : [[id, name]]]);
        assert.equal(me.box.line, refused ? `Not kept, so add again: ${name || 'image'}.` : null);
        return;
      }
      if (edit) {
        await me.shut();
        await until(() => me.box.text === Q && me.pictures.length === 1, 'picture waiting with the draft');
        await me.type(MORE);
        assert.deepEqual([me.viewer, me.box.text, me.pictures.map((p) => [p.ref, p.name]), server.asked.length], [null, MORE, [[id, name]], 0]);
        await me.enter();
      } else await me.send();
      await until(() => server.ran.length > 0 && me.viewer === null && !me.box.text && !me.pictures.length, 'one accepted message');
      assert.equal(server.asked.length, 1);
      assert.deepEqual(server.ran.map((r) => [r.content, r.refs]), [[edit ? MORE : Q, [name ? {id, name} : id]]]);
    } finally { me?.gone(); reset(); }
  });
}

test('a restored picture clears just its own name from either list', async () => {
  reset();
  let me;
  try {
    me = await start();
    const {missing, leftThere, addedAgain} = me.t.o;
    for (const [list, title] of [[missing, 'Not kept, so add again'], [leftThere, 'Left in its own conversation']]) {
      assert.equal(list([]), '');
      const line = list(['', 'north.png', '']).trim();
      assert.equal(line, `${title}: image, north.png, image.`);
      const one = addedAgain(line, '');
      assert.equal(one, `${title}: north.png, image.`);
      assert.equal(addedAgain(one, 'north.png'), `${title}: image.`);
      assert.equal(addedAgain(addedAgain(one, ''), 'north.png'), undefined);
    }
  } finally { me?.gone(); reset(); }
});

/** The bot's box holds just these lines, with these pictures. */
const has = (me, words, pictures = [P], line = null) => {
  assert.deepEqual(lines(me.box), [...words].sort());
  assert.deepEqual(me.box.pictures, pictures);
  if (line instanceof RegExp) assert.match(me.box.line ?? '', line); else assert.equal(me.box.line, line);
};
const STORES = {
  'a store of files that works': () => {},
  'a slow one': () => { W.idbMode = (mode) => (mode === 'readwrite' ? {late: 40} : 'ok'); },
  'one that refuses': () => { W.idbMode = (mode) => (mode === 'readwrite' ? 'fail' : 'ok'); },
  'a nearly full storage': () => full(6000),
};
for (const [store, set] of Object.entries(STORES)) {
  const none = store === 'one that refuses', pics = none ? [] : [P], said = none ? /^Not kept, so add again: north\.png\.$/ : null;
  const it = (name, f) => test(`${name}; ${store}`, async () => { reset(); pace.ms = store === 'a slow one' ? 60 : 0; try { await f(); } finally { pace.ms = 0; } });
  for (const killed of [false, true]) it(`typed under a picture, and the page is loaded again${killed ? ' with no moment to say so' : ''}: the bot has the words once, beside its own`, async () => {
    let me = await start(D); set();
    await me.look(['north', 'south']); await me.ask(Q);
    assert.deepEqual([me.box.text, me.box.pictures, me.viewer], [D, [], {text: Q, line: null}], 'the bot\'s own box is as it was');
    await me.rest(60); me = await me.again(killed);
    assert.equal(me.viewer, null); has(me, [D, Q], pics, said);
    me = await me.again(); has(me, [D, Q], pics, said);
  });
  it('sent from the viewer and taken: nothing is left, and nothing comes back', async () => {
    let me = await start(D); set();
    await me.look(['north']); await me.ask(Q); await me.send();
    assert.equal(server.ran.length, 1); assert.deepEqual(outs(), []);
    me = await me.again(); has(me, [D], []);
  });
  it('emptied by hand: it stays empty', async () => {
    let me = await start(D); set();
    await me.look(['north']); await me.ask(Q); await me.ask('');
    assert.deepEqual(outs(), []);
    me = await me.again(); has(me, [D], []);
  });
  it('closed after typing, and loaded again: once, as closed', async () => {
    let me = await start(D); set();
    await me.look(['north']); await me.ask(Q); await me.shut();
    has(me, [D, Q]); await me.rest(60); me = await me.again(); has(me, [D, Q], pics, said);
  });
  it('two pictures after each other: the words are about the one that is open, once', async () => {
    let me = await start(D); set();
    await me.look(['north', 'south']); await me.ask(Q); await me.step(1);
    assert.equal(outs().length, 1); await me.rest(60); me = await me.again();
    has(me, [D, Q], none ? [] : ['south.png south'], none ? /south\.png/ : null);
  });
  it('two bots: each has its own', async () => {
    let me = await start(D); set();
    await me.look(['north']); await me.ask(Q); await me.open('bo'); await me.look(['south']); await me.ask('and this one');
    await me.rest(60); me = await me.again();
    has(me, ['and this one'], none ? [] : ['south.png south'], none ? /south\.png/ : null);
    await me.open('ada'); has(me, [D, Q], pics, said);
  });
  it('two tabs: each one\'s words come to its own', async () => {
    let a = await start(), b = await person(); set();
    await a.look(['north']); await b.look(['south']); await a.ask(Q); await b.ask('and this one');
    await a.rest(60); a = await a.again(); has(a, [Q], pics, said);
    assert.equal(b.viewer.text, 'and this one');
    b = await b.again(); has(b, ['and this one'], none ? [] : ['south.png south'], none ? /south\.png/ : null);
    a = await a.again(); has(a, [Q], pics, said);
  });
  for (const [how, line] of [['refuse', REFUSED], ['lost', MAY]]) {
    const back = async () => { const me = await start(D); set(); await me.look(['north']); await me.ask(Q); server.next = [how]; await me.send(); assert.equal(me.viewer.text, Q, 'it came back'); return me; };
    const says = none ? (how === 'lost' ? MAY : /add again: north\.png/) : line;
    it(`${how === 'lost' ? 'no answer' : 'refused'}, and written on with: the longer words, once, with the line`, async () => {
      let me = await back(); await me.ask(MORE); assert.equal(outs().length, 1);
      await me.rest(60); me = await me.again(); has(me, [D, MORE], pics, says);
    });
    it(`${how === 'lost' ? 'no answer' : 'refused'}, written on with, and shortened to what it was: that, once`, async () => {
      let me = await back(); await me.ask(MORE); await me.ask(Q);
      await me.rest(60); me = await me.again(); has(me, [D, Q], pics, says);
    });
    it(`${how === 'lost' ? 'no answer' : 'refused'}, written on with, and emptied: nothing`, async () => {
      let me = await back(); await me.ask(MORE); await me.ask('');
      me = await me.again(); has(me, [D], []);
    });
    it(`${how === 'lost' ? 'no answer' : 'refused'}, written on with, and closed: as the load gives it`, async () => {
      const me = await back(); await me.ask(MORE); await me.shut(); has(me, [D, MORE], [P], line);
    });
    it(`${how === 'lost' ? 'no answer' : 'refused'}, and emptied at once: nothing`, async () => {
      let me = await back(); await me.ask(''); me = await me.again(); has(me, [D], []);
    });
  }
}
test('Up while the message is on its way: refused, it stands once in the box, also after a reload', async () => {
  reset();
  const text = 'Check Thursday', answer = Promise.withResolvers();
  let me;
  const until = async (ready, what) => {
    const end = Date.now() + 8000;
    while (!ready()) {
      assert.ok(Date.now() < end, `waiting for ${what}`);
      await me.rest(0);
    }
  };
  try {
    me = await start(text);
    assert.equal(server.asked.length, 0);
    server.next = [() => answer.promise];
    await me.enter(false);
    await until(() => server.asked.length > 0, 'the send');
    assert.deepEqual(server.asked.map((s) => JSON.parse(s.body)[0]), [text]);
    // The conversation says why it was refused. The outbox keeps that line even when Prompt gets ''.
    const [row] = me.t.o.messages('ada');
    const {out} = me.t.o.find(row.id);
    assert.deepEqual([out.state, out.text, out.key], ['going', text, server.asked[0].key]);
    assert.deepEqual([me.box.text, me.box.line], ['', null]);
    await me.up();
    assert.deepEqual([me.box.text, me.box.line], [text, null]);
    answer.resolve('refuse');
    await until(() => out.state === 'box' && REFUSED.test(out.line), 'the refusal on this send');
    assert.equal(me.box.text, text);
    me = await me.again();
    await until(() => !!me.box.text, 'the restored draft');
    assert.equal(me.box.text, text);
  } finally {
    answer.resolve('refuse');
    me?.gone();
    reset();
  }
});
test('refused, and there is no room for the longer words: the older ones stay', async () => {
  reset(); let me = await start(); await me.look(['north']); await me.ask(Q); server.next = ['refuse']; await me.send();
  full(60); await me.ask(MORE); W.quota = () => false;
  me = await me.again(); has(me, [Q], [P], REFUSED);
});
test('refused, and the page is killed between the two writes: both, never none', async () => {
  reset(); let me = await start(); const other = await person({bot: 'bo'});
  await me.look(['north']); await me.ask(Q); server.next = ['refuse']; await me.send();
  const {push} = other.t.inbox; let cut = false;
  other.t.inbox.push = function (e) { const o = e.key.startsWith('barkbot.out.') && e.newValue ? JSON.parse(e.newValue) : null; if (o?.text === MORE && o.state === 'box') cut = true, me.gone(true); return push.call(this, e); };
  await me.ask(MORE, true); assert.ok(cut);
  me = await person({ses: me.t.ses}); assert.ok(me.box.text.includes(MORE)); assert.ok(lines(me.box).includes(Q));
});
const viewerUntil = async (me, ready, what) => {
  const end = Date.now() + 10000;
  while (!ready()) {
    assert.ok(Date.now() < end, `waiting for ${what}`);
    await me.rest(0);
  }
};
// Keep the viewer open across both refusals. A fresh viewer would have forgotten the pictures already.
const returnedPictures = (action, load) => test(`two viewer refusals, ${action}, then ${load ? 'reload' : 'Escape'}`, async () => {
  reset();
  let me;
  const until = (ready, what) => viewerUntil(me, ready, what);
  const ids = ['north', 'south', 'lake'], names = ids.map((id) => `${id}.png`);
  const stored = () => me.t.o.messages('ada').map((o) => [o.state, o.text, o.items.map((p) => p.ref)]);
  const at = (i, words) => {
    const current = me.t.root.out.filter((x) => x.props?.className === 'viewer-thumb on');
    assert.deepEqual(current.map((x) => x.props['aria-label']), [`View media ${i + 1} of 3`]);
    assert.equal(me.viewer.text, words);
    has(me, [], []);
  };
  const refuse = async (i, before, words) => {
    at(i, before);
    await me.ask(words);
    at(i, words);
    assert.deepEqual(stored(), [['box', words, [ids[i]]]]);
    assert.deepEqual([server.asked.length, server.next, server.ran], [i, [], []]);
    const answer = Promise.withResolvers(), quota = W.quota;
    server.next = [() => answer.promise];
    try {
      if (action === 'erase each without storage') W.quota = (k) => k.startsWith('barkbot.out.');
      await me.send(false);
      await until(() => server.asked.length > i && me.viewer?.text === '', 'this send to leave the viewer');
      const {key, session, body} = server.asked[i], [text, refs] = JSON.parse(body);
      assert.deepEqual([session, text, refs.map((p) => p.id ?? p)], ['s-ada', words, [ids[i]]]);
      const row = me.t.o.find(key);
      assert.deepEqual([row.out.state, row.out.text, row.out.key], ['going', words, key]);
      assert.deepEqual([row.out.line, server.next, server.asked.length], [undefined, [], i + 1]);
      if (action.startsWith('erase while sending') && i === 1) {
        at(i, '');
        const sent = ['going', words, [ids[i]]];
        assert.deepEqual(stored(), [sent]);
        await me.ask('another idea');
        at(i, 'another idea');
        assert.deepEqual(stored(), [sent, ['box', 'another idea', [ids[i]]]]);
        await me.ask('');
        at(i, '');
        assert.deepEqual(stored(), [sent]);
        assert.equal(me.t.o.find(key), row);
        assert.equal(row.out.state, 'going');
      }
      answer.resolve('refuse');
      await until(() => row.out.state === 'box' && me.viewer?.text === words, 'this refusal back in the viewer');
      assert.match(row.out.line, REFUSED);
      if (action === 'erase each without storage') assert.deepEqual([row.words, me.t.o.storedOne(row.out)], [false, null]);
      assert.deepEqual([row.out.apart, row.held.pictures.map((p) => p.ref), server.asked.length, server.ran], [true, [ids[i]], i + 1, []]);
      return row;
    } finally { W.quota = quota; answer.resolve('refuse'); }
  };
  try {
    me = await start();
    assert.deepEqual([me.viewer, outs(), server.asked], [null, [], []]);
    has(me, [], []);
    me.t.view({ids, names, at: 0, picture: (id) => `/${id}`});
    await until(() => !!me.viewer, 'the viewer to open');
    const erase = action.startsWith('erase each'), changed = action === 'changed session', untouched = action === 'erase while sending without editing again';
    const both = 'North and south', lake = 'Just the lake';
    await refuse(0, '', 'North');
    at(0, 'North');
    if (erase) await me.ask('');
    at(0, erase ? '' : 'North');
    await me.step(1);
    const second = await refuse(1, erase ? '' : 'North', erase ? 'South' : both);
    at(1, erase ? 'South' : both);
    let words = both, pictures = [P, 'south.png south'];
    if (erase || changed) {
      if (changed) {
        // This page always opens s-ada. Give the returned row the session it had before a refresh.
        const {out, held} = second, [picture] = held.pictures;
        assert.deepEqual([out.session, picture.of], ['s-ada', 's-ada']);
        try {
          out.session = picture.of = 's-before';
          me.t.o.save(out);
          assert.equal(me.t.o.storedOne(out).session, 's-before');
          at(1, both);
          await me.ask('');
          assert.equal(me.t.o.storedOne(out), null);
          assert.equal(me.t.o.find(out.id), second, 'the clear leaves another session alone in memory');
        } finally { out.session = picture.of = 's-ada'; }
      } else await me.ask('');
      at(1, '');
      assert.deepEqual(outs(), []);
      await me.step(2);
      at(2, '');
      words = lake;
      pictures = ['lake.png lake'];
    } else if (action === 'restore erased words') {
      const notice = () => me.t.root.out.find((x) => x.in.includes('Viewer') && x.props?.className === 'composer-quiet').props.children;
      assert.equal(notice(), null);
      await me.ask('');
      at(1, '');
      assert.match(notice(), /Undo restores only the text/);
      assert.deepEqual(outs(), []);
      pictures = ['south.png south'];
    } else if (untouched) pictures = ['south.png south'];
    else words = `${both} together`;
    if (!untouched) await me.ask(words);
    at(erase || changed ? 2 : 1, words);
    if (load) {
      const rows = me.t.o.messages('ada');
      assert.equal(rows.length, 1);
      assert.equal(rows[0].text, words);
      const saved = me.t.o.find(rows[0].id);
      await until(() => !saved.moving, 'the last draft picture write');
      assert.ok(saved.files);
      at(erase || changed ? 2 : 1, words);
      const before = me.t;
      me = await me.again();
      assert.notEqual(me.t, before);
    } else {
      let prevented = false;
      me.t.fire('keydown', {key: 'Escape', preventDefault() { prevented = true; }});
      assert.ok(prevented);
    }
    await until(() => me.viewer === null && !!me.box.text, 'the draft in Prompt');
    assert.equal(me.box.text, words);
    assert.deepEqual([...me.box.pictures].sort(), pictures);
    assert.deepEqual([server.asked.length, server.ran], [2, []]);
  } finally { me?.gone(); reset(); }
});
returnedPictures('erase each', false);
returnedPictures('erase each', true);
returnedPictures('erase each without storage', false);
returnedPictures('keep both', false);
returnedPictures('keep both', true);
returnedPictures('restore erased words', false);
returnedPictures('erase while sending without editing again', false);
returnedPictures('erase while sending', false);
returnedPictures('erase while sending', true);
returnedPictures('changed session', true);

test('viewer without locks: after another tab takes the words, a new send cannot claim a former draft', async () => {
  reset();
  let me;
  try {
    W.nolocks = true;
    me = await start();
    const {o, notes} = me.t;
    const draft = (ref) => {
      const rows = o.messages('ada');
      assert.deepEqual(rows.map((x) => [x.state, x.text, x.items.map((p) => p.ref)]), [['box', Q, [ref]]]);
      assert.equal(me.viewer.text, Q);
      has(me, [], []);
      return rows[0].id;
    };
    assert.deepEqual([o.noLocks(), me.viewer, outs(), server.asked], [true, null, [], []]);
    await me.look(['north', 'south']);
    assert.equal(me.viewer.text, '');
    await me.ask(Q);
    const first = draft('north');
    await me.step(1);
    const south = draft('south');
    assert.notEqual(south, first);
    // On return to the page, its shared store says the other tab took just this draft.
    notes.note(south, 's-ada', Q, ['south']);
    notes.took(south);
    assert.ok(notes.tookJust(south, Q, ['south']));
    assert.equal(draft('south'), south);
    me.t.fire('pageshow', {persisted: true});
    await viewerUntil(me, () => me.viewer?.text === '' && !outs().length, 'the other tab to clear this viewer draft');
    assert.deepEqual([me.viewer.text, outs()], ['', []]);
    await me.step(0);
    assert.equal(me.viewer.text, '');
    await me.ask(Q);
    const last = draft('north');
    assert.equal(new Set([first, south, last]).size, 3);
    assert.deepEqual([notes.taken(first), notes.taken(last), server.asked, server.ran], [false, false, [], []]);
    await me.send(false);
    await viewerUntil(me, () => me.viewer === null && notes.taken(last), 'the new viewer send to finish');
    assert.equal(server.asked.length, 1);
    assert.deepEqual(server.ran.map((r) => [r.session, r.content, r.refs.map((p) => p.id ?? p)]), [['s-ada', Q, ['north']]]);
    assert.equal(notes.taken(first), false, 'the first north draft was never sent');
  } finally { me?.gone(); reset(); }
});

test('two that came back about two pictures, and written on with: a load and a close give the same pictures', async () => {
  for (const load of [true, false]) {
    reset(); let me = await start(); await me.look(['north', 'south']); server.next = ['refuse', 'refuse'];
    await me.ask('one of them'); await me.send(); await me.step(1); await me.ask('the other'); await me.send();
    assert.equal(me.viewer.text, 'the other'); await me.ask('the other, and more');
    if (load) me = await me.again(); else await me.shut();
    assert.deepEqual([...me.box.pictures].sort(), [P, 'south.png south']); assert.equal(me.box.text, 'the other, and more');
  }
});
test('one that came back about a picture, written on with at the next one: a load and a close give the picture that is open', async () => {
  for (const load of [true, false]) {
    reset(); let me = await start(); await me.look(['north', 'south']); server.next = ['refuse'];
    await me.ask(Q); await me.send(); await me.step(1); await me.ask(MORE);
    if (load) me = await me.again(); else await me.shut();
    has(me, [MORE], ['south.png south'], REFUSED);
  }
});
test('a nearly full storage, and a message of the bot\'s own box is refused while the viewer has words: it is there after a load', async () => {
  const LONG = `${D} ${'and more of it '.repeat(12)}`.trim();
  for (let left = 0; left < 3000; left += 150) {
    reset(); let me = await start(LONG); await me.look(['north']); let no; server.next = [() => new Promise((ok) => { no = () => ok('refuse'); })];
    await me.enter(); full(left); await me.ask(`${Q} ${'and so on '.repeat(20)}`); no(); await me.rest(20);
    me = await me.again(); assert.ok(me.box.text.includes(LONG), `${left} letters left: ${me.box.text}`);
  }
});
test('Enter with no room for one row more: the message has its row at once, as it is on its way', async () => {
  for (let left = 0; left < 700; left += 50) {
    reset(); let me = await start(); await me.look(['north']); await me.ask(Q);
    full(left); server.ms = 60; await me.send(false);
    assert.equal(outs().length, 1, `${left} letters left`); await me.rest();
    W.quota = () => false; me = await me.again(true); has(me, [Q], [P], MAY);
  }
});
test('a nearly full storage: whatever room there is, the bot\'s own draft is there after a load', async () => {
  for (let left = 0; left < 4800; left += 160) {
    reset(); let me = await start(D); full(left);
    await me.look(['north']); await me.ask(Q); await me.ask(MORE);
    me = await me.again(); assert.ok(lines(me.box).includes(D), `${left} letters left: ${me.box.text}`);
    me = await me.again(); assert.ok(lines(me.box).includes(D), `${left} letters left, once more: ${me.box.text}`);
  }
});
test('a letter more is as few writes as in the bot\'s own box, and none to the store of files', async () => {
  reset(); const me = await start(D); await me.look(['north']); await me.ask(Q); await me.rest(20);
  let writes = 0, files = 0; W.quota = () => (writes++, false); W.log = () => files++;
  await me.ask(`${Q}?`); const viewer = writes; assert.equal(files, 0);
  writes = 0; await me.shut(); await me.rest(20); writes = 0; await me.type(`${me.box.text}?`); W.log = undefined;
  assert.ok(viewer <= writes, `${viewer} there, ${writes} here`);
});
// The line is not asked for here: a page without locks says of every message that waits beside a draft that it was written in another tab, as before this.
test('no locks (plain http from another machine): loaded again, the words are there once', async () => {
  for (const how of [true, 'refused']) { reset(); W.nolocks = how; let me = await start(D); await me.look(['north']); await me.ask(Q); me = await me.again(); has(me, [D, Q], [P], me.box.line); }
});
for (const how of ['refuse', 'lost']) test(`no locks, ${how === 'lost' ? 'no answer' : 'refused'}: written on, only the longer words are there after a load, and no picture is asked for; emptied, nothing is`, async () => {
  for (const locks of [true, 'refused']) for (const now of [MORE, '']) {
    reset(); W.nolocks = locks; let me = await start(D);
    await me.look(['north']); await me.ask(Q); server.next = [how]; await me.send(); await me.ask(now);
    for (let i = 0; i < 2; i++) { me = await me.again(); has(me, now ? [D, MORE] : [D], now ? [P] : [], me.box.line); assert.doesNotMatch(me.box.line ?? '', /add again/); }
    if (now) assert.match(me.box.line ?? '', how === 'lost' ? MAY : REFUSED);
  }
});
test('no locks: the page is left and shown again by the browser\'s back, and then sent, emptied or written on: the older words do not come back', async () => {
  for (const locks of [true, 'refused']) for (const then of ['sent', 'emptied', 'written on']) {
    reset(); W.nolocks = locks; let me = await start(D); await me.look(['north']); await me.ask(Q);
    me.t.fire('pagehide', {persisted: true}); await me.rest(5); me.t.fire('pageshow', {persisted: true}); await me.rest(5);
    if (then === 'sent') { await me.send(); assert.equal(server.ran.length, 1); } else await me.ask(then === 'emptied' ? '' : MORE);
    me = await me.again(); has(me, then === 'written on' ? [D, MORE] : [D], then === 'written on' ? [P] : [], me.box.line);
  }
});
test('no locks: refused while the browser had no room for it, and there is room again as the page goes: the words are there after a load', async () => {
  for (const locks of [true, 'refused']) {
    reset(); W.nolocks = locks; let me = await start(D); await me.look(['north']); await me.ask(Q);
    W.quota = () => true; server.next = ['refuse']; await me.send(); assert.deepEqual(outs(), []); W.quota = () => false;
    me = await me.again(); assert.deepEqual(lines(me.box), [D, Q].sort());
  }
});
