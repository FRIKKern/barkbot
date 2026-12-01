// An Allow/Deny ask to change a file shows what the change takes out and what it puts in
// (useConversation.ts diffOf, Cards.tsx AskDiff): the old text's lines marked - on a red wash,
// then the new text's lines marked + on a green one. It showed the new text alone, so a change
// was approved without seeing what it replaces. Control: a Write ask (a whole new file) still
// shows its text alone. Runs in behaviour.mjs's 'the bot asks leave' section, after askDetail.

export async function askDiff({ check, until, asks, say, card }) {
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
  await until(async () => !(await card()).shown, 5000, 'the detail section\'s last card to go').catch(() => {});
  asks('ask-edit', 'Edit', { file_path: '/x/letters.txt', old_string: 'a', new_string: 'b' });
  await until(async () => /letters\.txt/.test((await card()).what ?? ''), 5000, 'the edit card').catch(() => {});
  const edit = await card();
  asks('ask-write', 'Write', { file_path: '/x/fresh.txt', content: 'new file' });
  await until(async () => /fresh\.txt/.test((await card()).what ?? ''), 5000, 'the write card').catch(() => {});
  const write = await card();
  check('an Edit ask with old_string a and new_string b shows one removed line a and one added line b, each with its mark; a Write ask still shows its text alone',
    /asks to change letters\.txt/.test(edit.what ?? '') && edit.diff.join('|') === 'del:-a|add:+b'
      && /asks to write fresh\.txt/.test(write.what ?? '') && write.diff.length === 0 && write.detail === 'new file',
    { edit, write });
}
