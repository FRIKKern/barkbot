// A mouse button held down over the conversation (app/src/components/Transcript.tsx heldDown) is listened for on the window until it is let go.
// A right click may never say that it is: then the next press ends it, or that the conversation goes, and the old box is held by nothing.
// The real component with a stand-in React. Node only: no browser.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pages } from './lib/home-page.mjs';

test('a button held down is listened for till it is let go, till the next press, or till the conversation goes', async (t) => {
  const p = await pages(t, { firstUnseen: () => null, seenSeq: () => null, seenAt: () => null, useLocalDay: () => 'today', keptAt: () => null, keyOf: (b) => b.key, namesOf: () => new Map(), topOf: () => null, laterRow: () => null });
  const asked = [], add = window.addEventListener;
  window.addEventListener = (kind, f, how) => { if (how?.signal) asked.push(how.signal); return add.call(window, kind, f, how); };
  const listens = () => asked.filter((s) => !s.aborted).length;
  const page = await p.mount('components/Transcript.tsx'), el = { scrollTop: 500, scrollHeight: 1000, clientHeight: 500, dataset: {}, querySelector: () => null, querySelectorAll: () => [], getBoundingClientRect: () => ({ top: 0, bottom: 500 }), contains: () => false, closest: () => null, addEventListener() {}, removeEventListener() {} };
  const drawn = () => page.draw({ bot: 'Ada', startedAt: null, bubbles: [], working: null, error: null, of: { botId: 'ada', hostId: 'h' }, place: 's-1' }).all.find((x) => x.props?.className === 'transcript').props;
  drawn().ref.current = el;
  const press = (more) => drawn().onPointerDown({ pointerType: 'mouse', button: 0, ctrlKey: false, currentTarget: el, ...more });

  press({ pointerType: 'touch' });
  assert.equal(listens(), 0, 'a finger has events of its own');
  press();
  const one = listens();
  assert.ok(one > 0);
  window.dispatchEvent(new Event('pointerup'));
  assert.equal(listens(), 0, 'let go');
  press({ button: 2 });
  press({ button: 2 });
  assert.equal(listens(), one, 'the press before it is over');
  (await import('react')).reset(); // the conversation goes: what each effect left behind is taken away
  assert.equal(listens(), 0, 'nothing listens for a conversation that is gone');
});
