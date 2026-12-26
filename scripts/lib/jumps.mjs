// What still-frames.mjs says of the frames it saw. No browser: scripts/still-frames.test.mjs runs it on made-up frames.
// `read` gives one place (a number) or one word of a frame, or null where it is not there. Frames are counted, never timed.
//   still    it stays where it was first seen
//   up, down it moves that way alone (the numbers of a page grow downwards)
//   one way  it moves one way or the other, and never turns
//   once     it changes at most once, and at once (the name in the pill, on a pick)
// Whatever the way: seen once, it is there on every frame after; `from`: and from that frame on (what was kept already).
// `is`: what it is to be on every frame, the first one too: a thing that stands is not thereby what it should be.
// `meant(before, now, by)`: a movement the rule names, with its reason; it is left out, and counted in no direction.
export const NEAR = 1; // half a point is one pixel at 2x; places are rounded to a tenth

export function jumps(frames, read, way, { from = null, is, meant = () => false, near = NEAR } = {}) {
  const out = [];
  let off = false, was = null, last = null, seen = from !== null, gone = false, changed = 0, dir = way === 'up' ? -1 : way === 'down' ? 1 : 0, far = null;
  for (const f of frames) {
    if (from !== null && f.n < from) continue;
    const at = read(f), wrong = is !== undefined && at !== is;
    if (wrong && !off) out.push({ n: f.n, why: `not ${JSON.stringify(is)}`, from: was, to: at ?? null });
    off = wrong;
    if (at === null || at === undefined || at === '') {
      if (seen && !gone) out.push({ n: f.n, why: was === null ? 'empty, though it was kept' : 'gone', from: was, to: null });
      gone = seen;
      continue;
    }
    if (gone) { out.push({ n: f.n, why: 'back again', from: null, to: at }); gone = false; }
    seen = true;
    if (was !== null && at !== was) {
      const by = typeof at === 'number' ? at - was : null;
      if (!meant(last, f, by)) {
        if (way === 'once') { if (++changed > 1) out.push({ n: f.n, why: 'changed again', from: was, to: at }); }
        else if (by === null) out.push({ n: f.n, why: 'changed', from: was, to: at });
        else if (way === 'still') { if (Math.abs(at - far) > near) { out.push({ n: f.n, why: 'moved', from: was, to: at }); far = at; } }
        else {
          // `far`: the furthest it has come its way; back from there by more than `near` is a turn.
          if (way === 'one way' && !dir && Math.abs(at - far) > near) dir = Math.sign(at - far);
          if (dir && (at - far) * dir < -near) { out.push({ n: f.n, why: 'moved back', from: was, to: at }); far = at; }
          else if (dir && (at - far) * dir > 0) far = at;
        }
      } else far = at;
    }
    if (far === null) far = at;
    was = at; last = f;
  }
  if (!seen || (was === null && !out.length)) out.push({ n: frames.at(-1)?.n ?? 0, why: 'never seen', from: null, to: null });
  return out;
}

/** A jump with the frames about it, one line each. */
export const told = (frames, read, j) => frames.filter((f) => Math.abs(frames.indexOf(f) - frames.findIndex((x) => x.n === j.n)) <= 3).map((f) => `    frame ${f.n}: ${JSON.stringify(read(f) ?? null)}${f.n === j.n ? '  <- ' + j.why : ''}`).join('\n');
