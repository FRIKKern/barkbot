// An Allow/Deny ask to change a file shows what it takes out as well as what it puts in
// (useConversation.ts diffOf, Cards.tsx AskDiff): old lines marked - on a red wash, new lines
// marked + on a green wash. It showed the new text alone, so a change was approved unseen.
// Control: a Write ask (a whole new file) still shows its text alone, with no diff lines.
// Runs in behaviour.mjs's 'the bot asks leave' section, after askDetail, with its helpers passed in.

export async function askDiff({ check, until, ev, asks, card }) {
  const rows = () => ev(() => [...document.querySelectorAll('.ask .ask-diff-line')].map((r) => ({
    kind: r.classList.contains('ask-diff-del') ? 'del' : r.classList.contains('ask-diff-add') ? 'add' : null,
    mark: r.querySelector('.ask-diff-mark')?.textContent ?? null,
    text: r.querySelector('.ask-diff-text')?.textContent ?? null,
    wash: getComputedStyle(r).backgroundColor,
  })));
  asks('ask-edit', 'Edit', { file_path: '/x/tide.txt', old_string: 'a', new_string: 'b' });
  await until(async () => /tide\.txt/.test((await card()).what ?? ''), 5000, 'the edit card').catch(() => {});
  const edit = await rows();
  asks('ask-write', 'Write', { file_path: '/x/new.txt', content: 'fresh' });
  await until(async () => /new\.txt/.test((await card()).what ?? ''), 5000, 'the write card').catch(() => {});
  const write = await card(), writeRows = await rows();
  const [del, add] = edit;
  check('an Edit ask with old_string a and new_string b shows one removed line a and one added line b, each with its mark and its own wash; a Write ask still shows its text alone',
    edit.length === 2 && del.kind === 'del' && del.mark === '-' && del.text === 'a' && add.kind === 'add' && add.mark === '+' && add.text === 'b'
      && del.wash !== add.wash && !/rgba\(0, 0, 0, 0\)|transparent/.test(del.wash + add.wash)
      && write.detail === 'fresh' && writeRows.length === 0,
    { edit, write, writeRows });
}
