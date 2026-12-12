import assert from 'node:assert/strict';
import { read } from './data.mjs';

// These checks use the app's flat colour rules and theme tokens.
export const lightRoot = ":root[data-theme='light']";

export function declarations(css, selector) {
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g);
  const values = {};
  for (const [, selectors, body] of rules) {
    if (!selectors.split(',').some((part) => part.trim() === selector)) continue;
    for (const [, name, value] of body.matchAll(/([\w-]+)\s*:\s*([^;]+)(?:;|$)/g)) values[name] = value.trim();
  }
  return values;
}

export function lightContrast(text, background) {
  const tokens = {
    ...declarations(read('app/src/styles/base.css'), ':root'),
    ...declarations(read('app/src/styles/light.css'), lightRoot),
  };
  const parse = (value) => {
    const token = value?.match(/^var\((--[\w-]+)\)$/)?.[1];
    const source = token ? tokens[token] : value;
    const rgb = source?.match(/^rgb\((\d+) (\d+) (\d+)(?: \/ ([\d.]+))?\)$/);
    assert.ok(rgb, `expected an rgb() colour, got ${source ?? value}`);
    return { channels: rgb.slice(1, 4).map(Number), opacity: Number(rgb[4] ?? 1) };
  };
  const luminance = (rgb) => rgb.map((channel) => {
    const s = channel / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }).reduce((sum, channel, i) => sum + channel * [0.2126, 0.7152, 0.0722][i], 0);

  const bg = parse(background);
  assert.equal(bg.opacity, 1, 'expected an opaque background');
  const fg = parse(text);
  const composite = fg.channels.map((channel, i) => channel * fg.opacity + bg.channels[i] * (1 - fg.opacity));
  const [dark, light] = [luminance(composite), luminance(bg.channels)].sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
}
