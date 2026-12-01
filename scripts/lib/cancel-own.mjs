// Whether the live cancel check (scripts/cancel-live.mjs) may stop the conversation's running turn.
// The interrupt stops whatever turn runs, whoever sent it, so it is posted only when the turn is this
// check's own: a turn started since the send and none ended, and the conversation's newest user row
// is the check's message, the only one added since it began. Both the main path and the no-text
// time-out go through here; check.mjs drives it with a stand-in.
//   starts: turn_started events seen since the send. ended: the turn's end, or null.
//   users0: user rows before the send. users: user rows now, oldest first. message: the check's text.
//   interrupt(): posts the interrupt; called only when the turn is ours.
// Returns { notOurs: why } (nothing posted) or { interrupted: what interrupt() returned }.
export async function interruptIfOurs({ starts, ended, users0, users, message, interrupt }) {
  if (starts < 1 || ended) return { notOurs: `${starts} turn_started since the send, ${ended ? 'and a turn already ended' : 'none ended'}` };
  const newest = users.at(-1);
  if (users.length !== users0 + 1 || (newest?.content ?? newest?.source_markdown) !== message) return { notOurs: `${users.length - users0} user message(s) added since the check began, the newest ${newest ? 'not' : 'none'} this check's` };
  return { interrupted: await interrupt() };
}
