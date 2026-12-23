// A sent file's icon in the light theme: the lines on its sheet are as clear against it as in the dark, where they are the
// real app's (styles/cards.css .page-sheet, .page-line; styles/light.css). They stand for no words, and the name is beside
// them, so 3:1 is not asked. Before, the dark's near white lay on the white sheet: 1.0:1.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {declarations, lightRoot} from './lib/css-contrast.mjs';
import {read} from './lib/data.mjs';

const ratio = (line, sheet) => {
  const of = (c) => c.match(/[\d.]+/g).map(Number), [r, g, b, a = 1] = of(line), ground = of(sheet);
  const light = (rgb) => rgb.map((c) => c / 255).map((s) => (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  const [low, high] = [light([r, g, b].map((c, i) => c * a + ground[i] * (1 - a))), light(ground)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};
test('the lines on a file\'s icon are as clear in light as in dark', () => {
  const cards = read('app/src/styles/cards.css'), light = read('app/src/styles/light.css');
  const colour = (css, part) => declarations(css, part)['background-color'];
  const dark = ratio(colour(cards, '.page-line'), colour(cards, '.page-sheet'));
  assert.ok(dark > 2 && dark < 2.1, `control: the real app's, 2.05:1 in the dark, got ${dark}`);
  const here = ratio(colour(light, `${lightRoot} .page-line`) ?? colour(cards, '.page-line'), colour(light, `${lightRoot} .page-sheet`));
  assert.ok(here >= dark, `in light ${here.toFixed(2)}:1, in dark ${dark.toFixed(2)}:1`);
});
