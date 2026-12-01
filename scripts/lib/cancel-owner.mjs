// Whose turn cancel-live may stop. The interrupt stops the conversation's running turn, whoever
// sent it, so both of cancel-live's interrupts (the main one, and the one when no text came in
// time) go only after this: a turn started since the send and none ended, and exactly one user
// row was added since the check began, the newest, and it is the check's own message.
// check.mjs drives timeoutStop with stand-in rows and a counting post.

// null: the running turn is ours. Else why it may not be.
export function notOurs({ starts, ended, users0, users, message }) {
  if (starts < 1 || ended) return `${starts} turn_started since the send, ${ended ? 'and a turn already ended' : 'none ended'}`;
  const newest = users.at(-1);
  if (users.length !== users0 + 1 || (newest?.content ?? newest?.source_markdown) !== message) return `${users.length - users0} user message(s) added since the check began, the newest ${newest ? 'not' : 'none'} this check's`;
  return null;
}

// No text came in time: stop the turn only if it is ours. userRows() reads the stored user rows;
// post() sends the interrupt. Returns what happened, for the failure line.
export async function timeoutStop({ seen, ended, users0, userRows, message, post }) {
  if (ended) return `the turn already ended (${ended.type}), nothing to interrupt`;
  const starts = seen.filter((s) => s[1] === 'turn_started').length;
  if (starts < 1) return 'no turn started, nothing to interrupt';
  const why = notOurs({ starts, ended, users0, users: await userRows(), message });
  if (why) return `its turn left running, it may not be ours: ${why}`;
  return post().then(() => 'its turn interrupted', (e) => `its turn could not be interrupted: ${e.message}`);
}
