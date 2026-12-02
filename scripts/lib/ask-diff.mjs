// An Allow/Deny ask to change a file shows what the change takes out and puts in: an Edit's
// old_string as removed lines (mark -, red wash) over its new_string as added lines (mark +, green
// wash), in the ask's scrolling box (Cards.tsx AskDiff). It showed new_string alone, so the person
// approved a change without seeing what it replaces. Control: a Write (a whole new file) still
// shows its text alone, with no diff. Runs in behaviour.mjs's 'the bot asks leave' section, after
// askDetail, with its helpers passed in; it ends with a Bash ask for ls -la up again, as askDetail
// did, for askAnsweredCard.

export async function askDiff({ check, until, asks, say, card }) {
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
  await until(async () => !(await card()).shown, 5000, 'the detail section\'s last card to go').catch(() => {});
  asks('ask-diff-edit', 'Edit', { file_path: '/x/one.txt', old_string: 'a', new_string: 'b' });
  await until(async () => /one\.txt/.test((await card()).what ?? ''), 5000, 'the edit card').catch(() => {});
  const edit = await card();
  asks('ask-diff-write', 'Write', { file_path: '/x/two.txt', content: 'fresh' });
  await until(async () => /two\.txt/.test((await card()).what ?? ''), 5000, 'the write card').catch(() => {});
  const write = await card();
  const del = (edit.diff ?? []).filter((l) => l.kind === 'del');
  const ins = (edit.diff ?? []).filter((l) => l.kind === 'ins');
  check('an Edit ask with old_string a and new_string b shows one removed line a and one added line b, each with its mark; a Write ask still shows its text alone',
    /asks to change one\.txt/.test(edit.what ?? '') && edit.diff?.length === 2
      && del.length === 1 && del[0].text === 'a' && del[0].mark === '-'
      && ins.length === 1 && ins[0].text === 'b' && ins[0].mark === '+'
      && edit.diff[0].kind === 'del'
      && /asks to write two\.txt/.test(write.what ?? '') && write.detail === 'fresh' && write.diff === null,
    { edit, write });
  asks('ask-diff-bash', 'Bash', { command: 'ls -la' });
  await until(async () => (await card()).detail === 'ls -la', 5000, 'the Bash card back for the next rule').catch(() => {});
}
