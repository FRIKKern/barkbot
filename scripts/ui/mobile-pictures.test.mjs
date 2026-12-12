import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { mobilePictures } from '../lib/mobile-pictures.mjs';

function node({x, y, width, height, ...state}) {
  return {
    getBoundingClientRect: () => ({ x, y, width, height }),
    checkVisibility: ({ opacityProperty, visibilityProperty } = {}) =>
      !(opacityProperty && state.opacity === 0) && !(visibilityProperty && state.visibility === 'hidden'),
    classList: { contains: (name) => name === 'ca-art' },
    querySelector: () => null,
    querySelectorAll: () => [],
    children: [],
  };
}

async function pictures(markStyle, codeStyle) {
  const body = node({ x: 0, y: 0, width: 320, height: 403 });
  const frame = node({ x: 48, y: 94, width: 224, height: 224 });
  if (markStyle) body.children.push(node({ x: 135, y: 24, width: 50, height: 50, ...markStyle }));
  if (codeStyle) frame.children.push(node({ x: 60, y: 106, width: 200, height: 200, ...codeStyle }));
  const dialog = {
    querySelector: (selector) => ({
      '.mobile-body': body,
      '.mobile-code': frame,
      '.mobile-body h2': node({}),
    })[selector],
    querySelectorAll: (selector) => selector === '.ca-art' ? [...body.children, ...frame.children] : [node({}), node({})],
  };
  const context = {
    document: { querySelector: () => dialog },
    getComputedStyle: () => ({ backgroundColor: 'rgba(0, 0, 0, 0.1)' }),
  };
  const results = [];
  await mobilePictures({
    check: (_label, ok) => results.push(ok),
    precondition: (label, ok) => assert.ok(ok, label),
    ev: async (fn, selector) => runInNewContext(`(${fn})`, context)(selector),
    open: async () => {},
    until: async (ready) => assert.ok(await ready()),
    base: 'http://localhost',
  });
  return results;
}

test('Get mobile rejects hidden or missing stand-ins even when the other square is drawn', async () => {
  assert.deepEqual(await pictures({}, {}), [true, true, true]);
  assert.deepEqual(await pictures({ visibility: 'hidden' }, {}), [false, true, true]);
  assert.deepEqual(await pictures({}, { opacity: 0 }), [true, false, true]);
  assert.deepEqual(await pictures({ visibility: 'hidden' }, { visibility: 'hidden' }), [false, false, true]);
  assert.deepEqual(await pictures(null, {}), [false, true, false]);
  assert.deepEqual(await pictures({}, null), [true, false, false]);
});
