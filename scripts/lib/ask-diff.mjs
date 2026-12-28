// An Allow/Deny ask to change a file shows what it takes out as well as what it puts in
// (useConversation.ts diffOf, Cards.tsx AskDiff): the old text's lines marked - (diff-del), then
// the new text's lines marked + (diff-add). It showed only the new text, so a change was approved
// without seeing what it replaced. Control: a Write ask (a whole new file) still shows its text
// alone, no diff lines. Runs in behaviour.mjs's 'the bot asks leave' section, after askPlan and
// before askDetail (which clears the card first), with its helpers passed in.

const lines = (ev) => ev(() => [...document.querySelectorAll('.ask .diff-line')].map((l) => ({ kind: l.classList.contains('diff-del') ? 'del' : l.classList.contains('diff-add') ? 'add' : null, mark: l.querySelector('.diff-mark')?.textContent ?? null, text: l.textContent?.slice(l.querySelector('.diff-mark')?.textContent?.length ?? 0) ?? null, wash: getComputedStyle(l).backgroundColor })));

export async function askDiff({ check, ev, until, asks, say, card }) {
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
  await until(async () => !(await card()).shown, 5000, 'the plan section\'s last card to go').catch(() => {});
  asks('ask-edit', 'Edit', { file_path: '/bot/home/b.txt', old_string: 'a', new_string: 'b' });
  await until(async () => /b\.txt/.test((await card()).what ?? ''), 5000, 'the edit card').catch(() => {});
  const edit = await lines(ev);
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } }); // the last one is over: a second ask waits behind the first
  asks('ask-write', 'Write', { file_path: '/bot/home/c.txt', content: 'whole' });
  await until(async () => /c\.txt/.test((await card()).what ?? ''), 5000, 'the write card').catch(() => {});
  const write = { card: await card(), lines: await lines(ev) };
  const [del, add] = edit;
  check('an Edit ask with old_string a and new_string b shows one removed line a and one added line b, each with its mark and a wash of its own; a Write ask still shows its text alone',
    edit.length === 2 && del.kind === 'del' && del.mark === '-' && del.text === 'a' && add.kind === 'add' && add.mark === '+' && add.text === 'b'
      && del.wash !== add.wash && !/rgba\(0, 0, 0, 0\)|transparent/.test(del.wash + add.wash)
      && write.card.detail === 'whole' && write.lines.length === 0,
    { edit, write });
}
