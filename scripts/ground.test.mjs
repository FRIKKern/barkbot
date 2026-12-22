// Every surface with controls says what they stand on: --ground beside its background. The keyboard's ring (base.css)
// takes it for the rim that keeps the ring clear of whatever is behind; a surface without it inherits its parent's, and
// the rim shows there as a faint halo. So each rule in the stylesheets that sets a background also sets --ground, or
// its selector is below with the reason. Read from the source: no browser.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';

const DIR = new URL('../app/src/styles/', import.meta.url);
const NO_GROUND = {
  'a control itself, or a state of one: its ring lies outside it, on what it stands on': `
    .bot-page-share, .bot-page-close | .reader-button | .attach-pic-remove | .round | .round.voice | .bot-pill | .share | .away-dismiss | .close | .rail-toggle
    .tab[aria-selected='true'] | .library-kind[aria-checked='true'] | .mobile-pill | .mobile-pill.primary | .pill | .pill.primary:disabled | .pill.primary:enabled
    .rail-tile[aria-current='page'] | .rail-edge | .rail-edge-waiting | .set-tab[aria-current='page'] | .set-hit[aria-selected='true'] | .set-cta | .set-switch
    .set-switch[aria-checked='false'] | .set-device-hint button | .set-danger | .set-add | .set-sizes .pill[aria-checked='true'] | .bubble-text pre | .bubble-text .code-copy
    .ask-deny | .ask-allow | .jump-latest | .quote-selection | .viewer-round | .viewer-retry | .ca-templates | .ca-cat | .ca-cat[aria-pressed='true'] | .ca-connect
    .avatar-tab[aria-selected='true'] | .switcher-row[aria-selected='true'] | .slider-thumb | .slider-thumb input | [data-accent='Black'] .set-switch[aria-checked='true'] > span, [data-accent='Black'] .slider-thumb
    .overlay[data-accent='Lemon'] .set-switch[aria-checked='true'] > span, .overlay[data-accent='Lemon'] .slider-thumb | .voice-card[aria-checked='true'] | .play | .play[aria-pressed='true']`,
  'a mark, a picture or a word inside something: it holds no control': `
    .tip-key | .preview-face | .bot-page-plug | .qcard-tag | .ask-letter | .ask-letter.picked | .page-sheet | .page-line | .tile-more | .find-mark | .find-mark.find-current | .thumb
    .library-thumb | .mobile-code | .ca-art.mobile-mark | .ca-art.mobile-code-art | .shape-on | .shortcuts kbd | .bots-dot | .face | .rail-rule | .me | .unread | .rail-draft
    .rail-hint | .rail-waiting | .rail-muted | .ca-art.set-art | .ca-art.set-logo | .set-avatar | .ca-art.set-photo-art | .set-switch > span | .set-mic-meter | .set-mic-meter > span
    .set-dot | .set-dot.on | .bubble-text .task-box[data-done] | .bubble-text code | .work-tilt | .work-label | .diff-del | .diff-add | .jump-dot | .viewer-pill | .viewer-zoom
    .viewer-stage img, .viewer-thumb img | .ph | .ca-stack > span | .ca-stack > span > span | .ca-art | .ca-art-dark | .ca-tile | .ca-rem > span > span:last-child
    .slider-wash | .slider-fill | .slider-stop | .slider-stop[data-past] | .file-box`,
  'a hint or a preview: the pointer only': '.tip | .preview',
  'a field: it shows its focus itself': '.set-search | .ca-search | .new-bot .new-bot-name | .new-bot .new-bot-first',
  'behind what has the controls, never under one': '.scrim | .switcher-scrim | .app[data-rail-open] .rail-scrim | .drop-zone | .bot-page-band | .viewer-media',
  "the page: --ground's own start, on :root": 'html, body',
};
const listed = new Map(Object.entries(NO_GROUND).flatMap(([why, list]) => list.split(/\n|\|/).map((s) => s.trim()).filter(Boolean).map((s) => [s, why])));

const rules = readdirSync(DIR).filter((f) => f.endsWith('.css')).flatMap((file) => {
  const css = readFileSync(new URL(file, DIR), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/@media print \{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '').replace(/@keyframes [\w-]+ \{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ file, selector: m[1].trim().replace(/\s+/g, ' ').replace(/^:root\[data-theme='light'\] /, ''), body: m[2] }));
});
const background = (body) => /(?:^|;)\s*background(?:-color)?\s*:\s*([^;]+)/.exec(body)?.[1].trim();
// Under the pointer, a pseudo-element: no surface.
const painted = rules.filter((r) => { const b = background(r.body); return b && !/^(none|transparent|inherit)\b/.test(b) && !/:hover|:focus|::/.test(r.selector); });
const grounded = new Set(rules.filter((r) => /--ground\s*:/.test(r.body)).map((r) => r.selector));

test('every surface that paints a background says what its controls stand on, or is listed with the reason', () => {
  assert.ok(painted.length > 100, `read ${painted.length} backgrounds`);
  const missing = painted.filter((r) => !grounded.has(r.selector) && !listed.has(r.selector));
  assert.deepEqual(missing.map((r) => `${r.file}: ${r.selector} paints ${background(r.body)} and sets no --ground`), []);
});

test('the list names only what is there and needs it', () => {
  assert.deepEqual([...listed.keys()].filter((s) => !painted.some((r) => r.selector === s)), [], 'no such background');
  assert.deepEqual([...listed.keys()].filter((s) => grounded.has(s)), [], 'sets --ground: take it off the list');
});

test('a surface in the page\'s own tokens has the same token as its --ground', () => {
  const wrong = rules.filter((r) => /^var\(--bg[\w-]*\)$/.test(background(r.body) ?? '') && /--ground\s*:/.test(r.body) && r.selector !== '.viewer')
    .filter((r) => /--ground\s*:\s*([^;]+)/.exec(r.body)[1].trim() !== background(r.body));
  assert.deepEqual(wrong.map((r) => `${r.file}: ${r.selector}`), []);
});
