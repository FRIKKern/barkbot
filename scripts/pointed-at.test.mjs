// What the pointer meets round the conversation and in the panel, as measured in Grok 1.11.1's own films (22 December 2026,
// dark): film-plus, film-close, film-voicerow and film-libtab. Read from the source: no browser.
// On the page: scripts/lib/composer-menu-anchor.mjs, voice-name.mjs, library-top.mjs and panel-holds.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { declarations } from './lib/css-contrast.mjs';
import { read } from './lib/data.mjs';

const css = (f) => read(`app/src/styles/${f}.css`);
const composer = css('composer'), details = css('details');

test('while the + menu is open the message box and the + have the colours they have at rest', () => {
  const rest = declarations(composer, '.round');
  assert.match(composer, /\.composer \{ --ground[^}]*border: var\(--edge\) solid var\(--wash-10\)/, "the box's edge at rest");
  assert.equal(declarations(composer, 'body:has(.composer-menu) .composer:hover:not(:focus-within)')['border-color'], 'var(--wash-10)');
  const plus = declarations(composer, 'body:has(.composer-menu) .round-act:hover');
  assert.deepEqual([plus.background, plus.color], [rest.background, rest.color]);
});

test("Close has the system's own label on what lies inside it, not on the button, whose name says it", () => {
  const button = /<button className="close" aria-label="Close" onClick=\{onClose\}>\s*<span className="close-mark" title="Close" aria-hidden="true">/;
  assert.match(read('app/src/components/Details.tsx'), button);
  assert.equal(declarations(details, '.close-mark')['place-self'], 'stretch', 'it fills the button, so the label comes at its edge too');
});

test("the Voice row has the voice's name as its label, on the word and not on the button", () => {
  const row = /export function VoicePick[\s\S]*?\n\}\n/.exec(read('app/src/components/parts.tsx'))?.[0] ?? '';
  assert.match(row, /<span className="pick-line" id=\{`\$\{ids\}-value`\} title=\{off \? undefined : voice\}>\s*\{off \? '' : voice\}/);
  assert.doesNotMatch(/<button[^>]*>/.exec(row)?.[0] ?? 'title=', /title=/);
});

test("the Library's items lie in a card like Activity's, their names as large as Activity's rows", () => {
  const card = declarations(details, '.card'), own = declarations(details, '.library-card'), list = declarations(details, '.library-items');
  for (const k of ['--ground', 'background', 'border-radius']) assert.equal(own[k], card[k], k);
  // The list in it scrolls, and is wider than the card where a scroll bar is always shown: it draws no ground of its own.
  assert.deepEqual([list.background, list['box-shadow'], own.margin], [undefined, undefined, undefined]);
  assert.match(read('app/src/components/Details.tsx'), /<div className="library-card">\s+<ul ref=\{listRef\} className="library-items"/);
  assert.equal(own['box-shadow'], `inset 0 0 0 var(--line) ${card.border.split(' solid ')[1]}`, "the card's edge, as a shadow");
  assert.equal(list.padding, `calc(${card.padding} + var(--line))`, 'its rows stand as far in');
  // A border of half a px is drawn 1 wide on an ordinary screen; a shadow is not, so it says both.
  assert.match(details, /\.library-card \{ [^}]*--line: 1px;/);
  assert.match(details, /@media \(min-resolution: 2dppx\) \{ \.library-card \{ --line: 0\.5px; \} \}/);
  assert.match(details, /@media \(forced-colors: active\) \{ \.library-card \{ outline: 1px solid CanvasText; outline-offset: -1px; \} \}/, 'forced colours drop both, so it has an edge of its own there');
  const row = declarations(details, '.row'), item = declarations(details, '.library-item');
  for (const k of ['font-size', 'line-height', 'letter-spacing', 'border-radius']) assert.equal(item[k], row[k], k);
});
