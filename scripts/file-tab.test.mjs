// A file waiting in Prompt opens in a new tab, and that tab can be loaded again as long as the file waits there: its address is kept, one
// for each file, and let go when the file is taken out or sent. Before, it was let go after a minute.
// The real row (app/src/components/Attachments.tsx) with a stand-in React (lib/home-page.mjs), Node's own blob addresses, and a clock the
// test moves. Node only: no browser, so what a tab shows is not tried here. The test says itself when the row and its box leave the page.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {clock, pages} from './lib/home-page.mjs';

const file = (id, name, words) => ({id, name, size: `${words.length}B`, data: btoa(words)});
const NOTE = file('n', 'note.txt', 'a note to check before it goes'), PLAN = file('p', 'plan.txt', 'beans, then marigolds');
/** What a tab loaded at this address now gets, or null if the address no longer opens. */
const load = async (url) => { try { const r = await fetch(url); return {type: r.headers.get('content-type'), words: await r.text()}; } catch { return null; } };
const words = async (tab) => (await load(tab.url))?.words ?? null;

/** Prompt with what waits in it. `made`: how many addresses were made; `pass`: lets so many ms go by. */
async function prompt(t, ...start) {
  const p = await pages(t, {numberSame: (all) => all}), {reset, effectsAgain} = await import('react'), page = await p.mount('components/Attachments.tsx');
  const made = t.mock.method(URL, 'createObjectURL'), pass = clock(t, Date.parse('2026-12-31T10:00:00Z')), tabs = [];
  window.open = (url, target) => { tabs.push({url, target, opener: window}); return tabs.at(-1); };
  let files = [], all = [], gone = null, row = null, composer = {isConnected: true};
  const button = (label) => all.find((x) => x.props?.['aria-label'] === label).props;
  const leaves = () => { row.isConnected = false; row = null; reset(); }; // the row is off the page before its effects are cleaned up, as in React
  /** These wait now, and it is drawn so. With none left the row goes, and the box stays. */
  const holds = (...now) => {
    files = now;
    if (!files.length) return row && leaves();
    ({all} = page.draw({pictures: [], arriving: [], files, onRemovePicture() {}, onRemoveFile: (i) => { files = files.filter((_, j) => j !== i); }, onUndoable: (r) => { gone = r; }}));
    if (row) return;
    const its = composer;
    row = {isConnected: true, closest: (q) => (q === '.composer' ? its : null)};
    all.find((x) => x.props?.className === 'composer-attachments').props.ref.current = row;
    effectsAgain();
  };
  holds(...start);
  return {
    pass, holds, made: () => made.mock.callCount(),
    press: (name) => { button(`Open ${name}`).onClick(); return tabs.at(-1); },
    remove: (name) => { button(`Remove ${name}`).onClick({currentTarget: {}}); holds(...files); },
    undo: () => holds(...files.slice(0, gone.at), gone.file, ...files.slice(gone.at)),
    send: () => holds(),
    /** Another bot is opened: the whole box goes, and one with these comes. */
    visit: (...its) => { composer.isConnected = false; if (row) leaves(); composer = {isConnected: true}; holds(...its); },
  };
}

test('a file opened from Prompt can be loaded again after a minute, and hours later, while it waits there', async (t) => {
  const p = await prompt(t, NOTE), tab = p.press('note.txt');
  assert.equal(await words(tab), atob(NOTE.data), 'at once');
  p.pass(59_000);
  assert.equal(await words(tab), atob(NOTE.data), 'after 59 seconds');
  p.pass(2_000);
  assert.equal(await words(tab), atob(NOTE.data), 'after 61 seconds');
  p.pass(8 * 3_600_000);
  assert.equal(await words(tab), atob(NOTE.data), 'after a long day');
});

test('its name pressed again, also after another file came beside it: the same address, and no new copy', async (t) => {
  const p = await prompt(t, NOTE), first = p.press('note.txt');
  assert.equal(p.press('note.txt').url, first.url);
  p.holds(NOTE, PLAN);
  assert.equal(p.press('note.txt').url, first.url);
  assert.equal(p.made(), 1);
});

test('taken out: its address is let go, the last file or not, and that of the one that still waits is kept', async (t) => {
  const p = await prompt(t, NOTE, PLAN), note = p.press('note.txt'), plan = p.press('plan.txt');
  p.remove('note.txt');
  assert.deepEqual([await words(note), await words(plan)], [null, atob(PLAN.data)]);
  p.remove('plan.txt');
  assert.equal(await words(plan), null);
});

test('sent: the addresses of all that went are let go', async (t) => {
  const p = await prompt(t, NOTE, PLAN), tabs = [p.press('note.txt'), p.press('plan.txt')];
  p.send();
  assert.deepEqual(await Promise.all(tabs.map(words)), [null, null]);
});

test('put back by an Undo, it opens again, and stays as long as any other', async (t) => {
  const p = await prompt(t, NOTE), before = p.press('note.txt');
  p.remove('note.txt');
  assert.equal(await words(before), null);
  p.undo();
  const tab = p.press('note.txt');
  p.pass(61_000);
  assert.equal(await words(tab), atob(NOTE.data));
});

test('another bot is opened, and a file sent there: the one that waits with the first bot keeps its address, and lets it go when it is sent', async (t) => {
  const p = await prompt(t, NOTE), note = p.press('note.txt');
  p.visit(PLAN);
  const plan = p.press('plan.txt');
  p.send();
  assert.deepEqual([await words(note), await words(plan)], [atob(NOTE.data), null]);
  p.pass(61_000);
  p.visit({...NOTE}); // the draft may come back as a copy, under the same id
  assert.equal(await words(note), atob(NOTE.data));
  assert.equal(p.press('note.txt').url, note.url);
  p.send();
  assert.equal(await words(note), null);
});

test('two files have an address each, and each opens its own', async (t) => {
  const p = await prompt(t, NOTE, PLAN), tabs = [p.press('note.txt'), p.press('plan.txt')];
  assert.notEqual(tabs[0].url, tabs[1].url);
  assert.deepEqual(await Promise.all(tabs.map(words)), [atob(NOTE.data), atob(PLAN.data)]);
  assert.equal(p.made(), 2);
});

test('a PDF opens as a PDF, by its name or its bytes, and all else as plain text, never as a page; no tab can reach BarkBot', async (t) => {
  const all = [file('a', 'report.pdf', 'no mark of its own'), file('b', 'invoice', '%PDF-1.4'), NOTE, file('c', 'page.html', '<b>bold</b>')], p = await prompt(t, ...all);
  const tabs = all.map((f) => p.press(f.name)), types = (await Promise.all(tabs.map((x) => load(x.url)))).map((x) => x.type);
  assert.deepEqual(types, ['application/pdf', 'application/pdf', 'text/plain;charset=utf-8', 'text/plain;charset=utf-8']);
  assert.deepEqual(tabs.map((x) => [x.target, x.opener]), all.map(() => ['_blank', null]));
});
