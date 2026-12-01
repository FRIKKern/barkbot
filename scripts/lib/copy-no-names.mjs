// Each bubble carries its speaker ('You' or the bot's name) in a .sr-only span for screen readers
// (app/src/components/Transcript.tsx). The span is unselectable (styles/transcript.css), so a selection
// from a stored message to the end of the reply under it reads both texts with no names glued on.
// Control: the bubbles still hold their names. Run inside the stand-in's open conversation (behaviour.mjs, after copyCode).
export async function copyNoNames({ check, precondition, ev, open, base, until, stub }) {
  const asked = 'why are there tides';
  const reply = 'The moon pulls the sea.';
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: asked },
    { seq: 2, role: 'assistant', source_markdown: reply },
  ];
  await open(`${base}/`);
  const shown = () => ev(() => !!document.querySelector('.bubble[data-role="user"]') && !!document.querySelector('.bubble[data-role="assistant"] .bubble-text p'));
  await until(shown, 30000, 'the stored message and its reply').catch(() => {});
  precondition('the live page shows the stored message and its reply', await shown(), {});
  const got = await ev(() => {
    const u = document.querySelector('.bubble[data-role="user"]');
    const a = document.querySelector('.bubble[data-role="assistant"]');
    const names = [u, a].map((b) => b.querySelector('.sr-only')?.textContent ?? null);
    const range = document.createRange();
    range.setStart(u, 0);
    const end = a.querySelector('.bubble-text');
    range.setEnd(end, end.childNodes.length);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    const text = sel.toString();
    sel.removeAllRanges();
    return { names, text };
  });
  const [you, bot] = got.names;
  check("a selection from a stored message to the end of the reply under it reads both texts with no 'You' and no bot name",
    got.text.includes(asked) && got.text.includes(reply) && !!bot && !got.text.includes('You') && !got.text.includes(bot), { got });
  check('control: each bubble still holds its screen-reader name', you === 'You' && !!bot && bot !== 'You', { got });
  stub.rows = [];
}
