// Whether the conversation's running turn is cancel-live's own to interrupt (the interrupt stops
// whatever turn runs, whoever sent it). Ours: a turn started since the send and none ended, and the
// newest user row is this check's message, the only one added since it began. null when ours, else
// the reason it may not be. Both of cancel-live's interrupts ask this first (npm run check holds it).
export function notOurs({ starts, ended, users, users0, message }) {
  if (starts < 1 || ended) return `${starts} turn_started since the send, ${ended ? 'and a turn already ended' : 'none ended'}`;
  const newest = users.at(-1);
  if (users.length !== users0 + 1 || (newest?.content ?? newest?.source_markdown) !== message) return `${users.length - users0} user message(s) added since the check began, the newest ${newest ? 'not' : 'none'} this check's`;
  return null;
}
