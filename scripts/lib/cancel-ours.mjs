// Whose turn cancel-live may stop (scripts/cancel-live.mjs). The interrupt stops the conversation's
// running turn, whoever sent it, so both the normal path and the no-text timeout ask the same thing:
// a turn started since the send and none ended, and exactly one user row was added since the check
// began, the newest, and it is this check's message. check.mjs drives these with a stand-in.

// Why the running turn may not be ours, or null when it is.
// seen: [[ms, event type]]; ended: the ending event or null; users: the user rows now, oldest first;
// users0: how many there were before the send; message: the text the check sent.
export function notOurs({ seen, ended, users, users0, message }) {
  const starts = seen.filter((x) => x[1] === 'turn_started').length;
  if (starts < 1 || ended) return `the running turn may not be ours: ${starts} turn_started since the send, ${ended ? 'and a turn already ended' : 'none ended'}`;
  const newest = users.at(-1);
  if (users.length !== users0 + 1 || (newest?.content ?? newest?.source_markdown) !== message) return `the running turn may not be ours: ${users.length - users0} user message(s) added since the check began, the newest ${newest ? 'not' : 'none'} this check's`;
  return null;
}

// The timeout branch (no text in time): interrupt only a turn that passes notOurs.
// rows(): reads the user rows; interrupt(): the POST. Returns the line that says what was done.
export async function stopOnTimeout({ seen, ended, rows, users0, message, interrupt }) {
  if (ended) return `the turn already ended (${ended.type}), nothing to interrupt`;
  if (!seen.some((s) => s[1] === 'turn_started')) return 'no turn started, nothing to interrupt';
  const why = notOurs({ seen, ended, users: await rows(), users0, message });
  if (why) return `not interrupted: ${why}`;
  return interrupt().then(() => 'its turn interrupted', (e) => `its turn could not be interrupted: ${e.message}`);
}
