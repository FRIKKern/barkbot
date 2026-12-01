// Whether the running turn is the live cancel check's own (scripts/cancel-live.mjs), before it
// posts an interrupt, which stops the conversation's running turn whoever sent it: a turn started
// since the send and none ended, and the one user row added since the check began is its message.
// starts: turn_started events seen; ended: the turn end seen, or null; users0: user rows before the
// send; users: user rows now, oldest first. Null when the turn is ours, else why it may not be.
export const notOurs = ({ starts, ended, users0, users, message }) => {
  if (starts < 1 || ended) return `${starts} turn_started since the send, ${ended ? 'and a turn already ended' : 'none ended'}`;
  const newest = users.at(-1);
  if (users.length !== users0 + 1 || (newest?.content ?? newest?.source_markdown) !== message) return `${users.length - users0} user message(s) added since the check began, the newest ${newest ? 'not' : 'none'} this check's`;
  return null;
};
