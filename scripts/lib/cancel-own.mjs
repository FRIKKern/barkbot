// Whether the conversation's running turn is the one cancel-live sent (scripts/cancel-live.mjs):
// a turn started since the send and none ended, and the newest user row is the check's message,
// the only one added since it began. null when it is ours, else why it may not be.
export function notOurs({ starts, ended, users, users0, message }) {
  const newest = users.at(-1);
  if (starts < 1 || ended) return `${starts} turn_started since the send, ${ended ? 'and a turn already ended' : 'none ended'}`;
  if (users.length !== users0 + 1 || (newest?.content ?? newest?.source_markdown) !== message) return `${users.length - users0} user message(s) added since the check began, the newest ${newest ? 'not' : 'none'} this check's`;
  return null;
}

// No text came in time: stop the running turn only when it is ours (another client's message may
// have started it while the check waited), so the next run does not find the conversation busy.
export async function stopOnTimeout({ seen, ended, users0, userRows, message, interrupt }) {
  const starts = seen.filter((s) => s[1] === 'turn_started').length;
  if (ended) return `the turn already ended (${ended.type}), nothing to interrupt`;
  if (starts < 1) return 'no turn started, nothing to interrupt';
  const why = notOurs({ starts, ended, users: await userRows(), users0, message });
  if (why) return `the running turn may not be ours (${why}), so it was left running`;
  return interrupt().then(() => 'its turn interrupted', (e) => `its turn could not be interrupted: ${e.message}`);
}
