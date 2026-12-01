// An Allow/Deny ask to change a file shows what it takes out and what it puts in
// (useConversation.ts diffOf, Cards.tsx AskDiff): the old text's lines marked - on a red wash,
// then the new text's marked + on a green one. It showed only the new text, so a change was
// approved without seeing what it replaced. Control: a Write (a whole new file) still shows its
// text alone. Runs in behaviour.mjs's 'the bot asks leave' section, after askDetail.

export async function askDiff({ check, until, asks, say, card }) {
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
  await until(async () => !(await card()).shown, 5000, 'the detail section\'s last card to go').catch(() => {});
  asks('ask-edit', 'Edit', { file_path: '/bot/home/b.py', old_string: 'a', new_string: 'b' });
  await until(async () => /b\.py/.test((await card()).what ?? '') && (await card()).lines.length > 0, 5000, 'the edit card').catch(() => {});
  const edit = await card();
  asks('ask-write', 'Write', { file_path: '/bot/home/c.txt', content: 'hello' });
  await until(async () => /c\.txt/.test((await card()).what ?? ''), 5000, 'the write card').catch(() => {});
  const write = await card();
  const [del, add] = edit.lines;
  const washed = (l) => !!l && l.wash !== 'rgba(0, 0, 0, 0)' && l.wash !== 'transparent';
  check('an Edit ask with old_string a and new_string b shows one removed line a and one added line b, each with its mark and its own wash; control: a Write ask still shows its text alone',
    /asks to change b\.py/.test(edit.what ?? '') && edit.lines.length === 2
      && del?.del && del.text === '-a' && add?.add && add.text === '+b' && washed(del) && washed(add) && del.wash !== add.wash
      && /asks to write c\.txt/.test(write.what ?? '') && write.detail === 'hello' && write.lines.length === 0,
    { edit, write });
}
