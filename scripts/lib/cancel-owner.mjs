// Whether the turn running in the conversation is cancel-live's own, read right before it stops it.
// The interrupt stops whatever turn runs, whoever sent it, so it posts only when a turn started since
// the send, none ended, and the one user row added since the check began is the check's message.
// Both of cancel-live's interrupts (once text streams, and when no text came in time) go through
// interruptIfOurs; check.mjs drives it with a stand-in.

// Why the running turn may not be ours, or null when it is.
export function notOurs({ starts, ended, users, users0, message }) {
  if (starts < 1 || ended) return `${starts} turn_started since the send, ${ended ? 'and a turn already ended' : 'none ended'}`;
  const newest = users.at(-1);
  if (users.length !== users0 + 1 || (newest?.content ?? newest?.source_markdown) !== message) return `${users.length - users0} user message(s) added since the check began, the newest ${newest ? 'not' : 'none'} this check's`;
  return null;
}

// seen: [ms, event type] since the send; rows(): the user rows now; interrupt(): the POST.
// Returns { why } (not ours: nothing posted) or { interrupted: interrupt()'s answer }.
export async function interruptIfOurs({ seen, ended, users0, message, rows, interrupt }) {
  const starts = seen.filter((x) => x[1] === 'turn_started').length;
  const why = notOurs({ starts, ended, users: await rows(), users0, message });
  if (why) return { why };
  return { interrupted: await interrupt() };
}
