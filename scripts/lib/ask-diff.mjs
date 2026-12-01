// An Allow/Deny ask to change a file shows what it takes out and what it puts in (Cards.tsx AskDiff,
// useConversation.ts askOf's diff): an Edit with old_string a and new_string b shows one removed
// line a marked - and one added line b marked +. It showed only the new text, so a change was
// approved without seeing what it replaced. Control: a Write (a whole new file) still shows its
// text alone, with no diff lines. Runs in behaviour.mjs's 'the bot asks leave' section, after
// askDetail, with its helpers passed in.

export async function askDiff({ check, ev, until, asks, say, card }) {
  const lines = () => ev(() => [...document.querySelectorAll('.ask .ask-diff-line')].map((l) => ({
    kind: l.classList.contains('ask-diff-del') ? 'del' : l.classList.contains('ask-diff-add') ? 'add' : '?',
    mark: l.querySelector('.ask-diff-mark')?.textContent ?? null,
    text: l.querySelector('.ask-diff-text')?.textContent ?? null,
    wash: getComputedStyle(l).backgroundColor,
  })));
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
  await until(async () => !(await card()).shown, 5000, 'the detail section\'s last card to go').catch(() => {});
  asks('ask-edit', 'Edit', { file_path: '/x/app.py', old_string: 'a', new_string: 'b' });
  await until(async () => /app\.py/.test((await card()).what ?? ''), 5000, 'the edit card').catch(() => {});
  const edit = await lines(), editCard = await card();
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
  await until(async () => !(await card()).shown, 5000, 'the edit card to go').catch(() => {});
  asks('ask-write', 'Write', { file_path: '/x/new.txt', content: 'hello' });
  await until(async () => /new\.txt/.test((await card()).what ?? ''), 5000, 'the write card').catch(() => {});
  const write = await lines(), writeCard = await card();
  check('an Edit ask with old_string a and new_string b shows one removed line a and one added line b, each with its mark and a wash of its own; control: a Write ask still shows its text alone',
    /asks to change app\.py/.test(editCard.what ?? '') && edit.length === 2
      && edit[0].kind === 'del' && edit[0].mark === '-' && edit[0].text === 'a'
      && edit[1].kind === 'add' && edit[1].mark === '+' && edit[1].text === 'b'
      && edit[0].wash !== edit[1].wash && !/rgba\(0, 0, 0, 0\)|transparent/.test(edit[0].wash + edit[1].wash)
      && /asks to write new\.txt/.test(writeCard.what ?? '') && write.length === 0 && writeCard.detail === 'hello',
    { editCard, edit, writeCard, write });
}
