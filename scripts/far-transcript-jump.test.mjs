// Exercise the wheel setup as it is sent to the page, without starting a browser.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { path } from './lib/data.mjs';
import { QUIET, settled, splitReveal } from './lib/far-transcript-jump.mjs';

// Frames `every` ms apart from t = 0, each at the scroll position and height given.
const frames = (every, ...at) => at.map(([top, height], i) => ({ t: i * every, top, height }));
const still = (n, every = 16) => frames(every, ...Array.from({ length: n }, () => [5953, 8900]));

test('quiet: frames + 1 frames at one position and height, each on time', () => {
  assert.equal(settled(still(QUIET.frames + 1), QUIET.frames, QUIET.gap), true);
  assert.equal(settled(still(QUIET.frames + 5), QUIET.frames, QUIET.gap), true);
});

test('not quiet yet: too few frames to have seen the intervals', () => {
  assert.equal(settled([], QUIET.frames, QUIET.gap), false);
  assert.equal(settled(still(QUIET.frames), QUIET.frames, QUIET.gap), false);
});

test('not quiet: the scroll moved or the content grew within the last frames', () => {
  const moved = frames(16, [5953, 8900], [5953, 8900], [5900, 8900], [5900, 8900]);
  assert.equal(settled(moved, QUIET.frames, QUIET.gap), false);
  const grew = frames(16, [5953, 8900], [5953, 8900], [5953, 9400], [5953, 9400]);
  assert.equal(settled(grew, QUIET.frames, QUIET.gap), false);
  // Older motion is past: only the last frames + 1 count.
  assert.equal(settled([...frames(16, [8353, 8900]), ...still(QUIET.frames + 1).map((m) => ({ ...m, t: m.t + 16 }))], QUIET.frames, QUIET.gap), true);
});

test('not quiet: a slow frame means the page is still busy, even when nothing moved', () => {
  assert.equal(settled(still(QUIET.frames + 1, QUIET.gap + 1), QUIET.frames, QUIET.gap), false);
  const late = still(QUIET.frames + 1);
  late.at(-1).t += 200;
  assert.equal(settled(late, QUIET.frames, QUIET.gap), false);
});

test('the page runs settled from its source alone, as the rule installs it', () => {
  // eslint-disable-next-line no-new-func
  const copy = new Function(`return ${settled}`)();
  for (const marks of [still(QUIET.frames + 1), still(QUIET.frames), still(QUIET.frames + 1, 80)])
    assert.equal(copy(marks, QUIET.frames, QUIET.gap), settled(marks, QUIET.frames, QUIET.gap));
});

test('quiet frames come faster than the pause reveal.ts reads as a stopped scroll', () => {
  const reveal = readFileSync(path('app', 'src', 'components', 'reveal.ts'), 'utf8');
  const pause = Number(reveal.match(/now - lastMove >= (\d+)/)?.[1]);
  assert.ok(pause > 0, 'reveal.ts still has its pause');
  assert.ok(QUIET.gap < pause, `QUIET.gap ${QUIET.gap} ms is under the ${pause} ms pause`);
});

for (const cancels of [true, false]) {
  test(`a reveal with no intermediate frame: the app ${cancels ? 'cancels on the wheel' : 'ignores the wheel'}`, () => {
    // eslint-disable-next-line no-new-func
    const split = new Function(`return ${splitReveal}`)();
    const calls = [], frames = [];
    const win = { requestAnimationFrame: (fn) => frames.push(fn), cancelAnimationFrame: () => assert.fail('unexpected frame') };
    const original = { ...win };
    class Box extends EventTarget {
      scrollTop = 5000;
      scrollTo(options) { calls.push(options); }
    }
    const box = new Box();
    const settle = () => {};
    let frame, ends = 0;
    const jump = split(win, box, () => {
      box.addEventListener('scrollend', () => ends++);
      box.scrollTo({ top: 1000, behavior: 'smooth' });
      frame = win.requestAnimationFrame(settle);
    });
    assert.equal(win.requestAnimationFrame, original.requestAnimationFrame);
    assert.deepEqual(calls, [{ top: 3000, behavior: 'smooth' }]);
    box.scrollTop = 3000;
    box.dispatchEvent(new Event('scrollend'));
    assert.equal(jump.halfway, true);
    assert.equal(ends, 0);
    assert.deepEqual(frames, []);

    const wheel = { eventPhase: 1 };
    jump.resume(wheel);
    assert.deepEqual(calls[1], { top: 1000, behavior: 'smooth' });
    if (cancels) {
      win.cancelAnimationFrame(frame);
      box.scrollTo({ top: box.scrollTop, behavior: 'instant' });
    }
    wheel.eventPhase = 0;
    box.scrollTo({ top: box.scrollTop, behavior: 'instant' }); // a late stop cannot count
    jump.release();
    assert.deepEqual(jump.scrolls, cancels ? [{ from: 3000, top: 3000, behavior: 'instant' }] : []);
    assert.deepEqual(frames, cancels ? [] : [settle]);
    assert.equal(win.cancelAnimationFrame, original.cancelAnimationFrame);
    assert.equal(box.scrollTo, Box.prototype.scrollTo);
    box.dispatchEvent(new Event('scrollend'));
    assert.equal(ends, 1);
  });
}
