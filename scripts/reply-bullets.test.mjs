// A bulleted list in a reply has its bullets. base.css takes the marks off every list, so transcript.css has to give a message
// its own back: a disc, a ring in a list inside another, none beside a task's box. The other lists of the app stay without.
// How they are drawn is read in a browser: scripts/lib/reply-nested-list.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { path, read } from './lib/data.mjs';
import { blocks } from '../app/src/components/blocks.ts';
import { MARKS } from './lib/reply-nested-list.mjs';

const rules = readdirSync(path('app', 'src', 'styles')).filter((f) => f.endsWith('.css')).sort().flatMap((f) =>
  [...read(`app/src/styles/${f}`).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, head, body]) => {
    const mark = /(?:^|[;\s])list-style(?:-type)?:\s*([^;]+)/.exec(body)?.[1].trim();
    return mark ? [[head.trim(), mark]] : [];
  }));
const of = (head) => rules.filter(([h]) => h === head).map(([, mark]) => mark);

test('a message gives its bulleted lists their marks back', () => {
  assert.deepEqual(of('.bubble-text ul'), ['disc']);
  assert.deepEqual(of('.bubble-text :is(ul, ol) ul'), ['circle']);
  assert.deepEqual(of('.bubble-text li.task'), ['none']);
});

test('no other list in the app has marks', () => {
  assert.deepEqual(of('ul'), ['none']);
  assert.deepEqual(rules.filter(([h, mark]) => mark !== 'none' && !h.startsWith('.bubble-text ')), []);
});

test('the reply the browser rule reads holds every kind of list', () => {
  const [, ul, , ol] = blocks(MARKS);
  assert.equal(ul.kind, 'ul');
  assert.deepEqual(ul.items.map((i) => [i.text, i.done, i.lists.map((l) => [l.kind, l.items.length])]), [['Tea', undefined, [['ul', 1]]], ['قفازات', undefined, []], ['Pack', false, []]]);
  assert.equal(ol.kind, 'ol');
  assert.deepEqual(ol.items.map((i) => i.lists.map((l) => l.kind)), [['ul'], []]);
});
