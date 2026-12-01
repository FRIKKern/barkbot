// A reply's deeper headings (app/src/components/Transcript.tsx blocks/Rich): a "#### ", "##### " or "###### "
// line shows as an h4, h5 or h6 without its hash marks; a "####### " line stays text, and so does "####no-space".
// Your own message stays as typed. Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section).
export async function replyDeepHeadings({ check, precondition, ev, open, base, until, stub }) {
  const reply = ['#### Steps', 'Some words.', '##### Detail', '###### Fine print', '####### Too deep', '####no-space'].join('\n');
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: '#### my own line' },
    { seq: 2, role: 'assistant', source_markdown: reply },
  ];
  await open(`${base}/`);
  const read = () => ev(() => {
    const at = (role) => document.querySelector(`.bubble[data-role="${role}"] .bubble-text`);
    const a = at('assistant'), u = at('user');
    const heads = a ? [...a.querySelectorAll('h1, h2, h3, h4, h5, h6')].map((h) => [h.tagName.toLowerCase(), h.textContent]) : [];
    const weight = (h) => (h ? parseInt(getComputedStyle(h).fontWeight, 10) : 0);
    const size = (el) => (el ? parseFloat(getComputedStyle(el).fontSize) : 0);
    return {
      shown: !!a && !!u && heads.length > 0,
      heads,
      weights: ['h4', 'h5', 'h6'].map((t) => weight(a?.querySelector(t))),
      sizes: { h4: size(a?.querySelector('h4')), h5: size(a?.querySelector('h5')), p: size(a?.querySelector('p')) },
      text: a?.textContent ?? '',
      own: u?.textContent ?? '',
      ownMarks: u ? u.querySelectorAll('h1, h2, h3, h4, h5, h6').length : -1,
    };
  });
  await until(async () => (await read()).shown, 30000, 'the stored reply').catch(() => {});
  const r = await read();
  precondition('the live page shows the stored message and reply', r.shown, { r });
  check('a stored reply\'s ####, ##### and ###### lines are h4, h5 and h6 without hash marks, a ####### line stays text, your own #### line stays text',
    JSON.stringify(r.heads) === '[["h4","Steps"],["h5","Detail"],["h6","Fine print"]]'
      && r.weights.every((w) => w >= 600) && r.sizes.h4 === r.sizes.p && r.sizes.h5 < r.sizes.h4
      && r.text.includes('####### Too deep') && r.text.includes('####no-space') && !r.text.includes('#### Steps')
      && r.own === '#### my own line' && r.ownMarks === 0, { r });
  stub.rows = [];
}
