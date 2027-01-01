// Files of one message that share a name are told apart by a number after it, in order: two
// oracle-note.txt read "oracle-note.txt (1)" and "oracle-note.txt (2)", on the card and in its
// "Open ..." name (Grok 1.2.3, oracle-main-1600). A name no other file of the message has stays as
// it is (oracle-file-sent). Every place that lists a message's files numbers here: its cards
// (Transcript.tsx), the Library (Details.tsx) and the files waiting in the composer (Attachments.tsx);
// each still opens and downloads under the name as sent. The live page and the gate scenes both
// number here, so a scene carries the names as sent (scripts/transcript-scenes.mjs) and draws only
// what the live page draws. A number another file of the message already reads is skipped: note.txt,
// note.txt and a file sent as "note.txt (1)" read "note.txt (2)", "note.txt (3)" and "note.txt (1)",
// so no two cards share a label or an Open name.
export function numberSame<T extends {name: string}>(files: T[]): T[] {
  // A separate accent and one built into the letter read alike. Compare in NFC, but keep each spelling on its card.
  const keys = files.map((f) => f.name.normalize('NFC'))
  const count = new Map<string, number>()
  for (const key of keys) count.set(key, (count.get(key) ?? 0) + 1)
  const taken = new Set(keys)
  const seen = new Map<string, number>()
  return files.map((f, i) => {
    const key = keys[i]
    if ((count.get(key) ?? 0) < 2) return f
    let k = (seen.get(key) ?? 0) + 1
    while (taken.has(`${key} (${k})`)) k++
    seen.set(key, k)
    return {...f, name: `${f.name} (${k})`}
  })
}
