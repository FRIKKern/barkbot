// The rules for sending and keeping messages: that what somebody writes is sent once, in order, or kept until it is. Losing
// words is the worst this app can do, and such a fault may show only now and then, so these run three times on every merge
// train (gate-fast.yml) and five times each night (night.yml), and none of them gets behaviour.mjs's second try there: one
// red is a red. Named as behaviour.mjs names its rules. A rule that goes on from the page the one before it left stands
// here with those before it (message-rules.test.mjs holds that, and that each is a rule).
//
// A new rule about sending or keeping somebody's words goes in this list. A round of all took about 10 minutes on GitHub's
// Mac on 23 December 2026, and about 4 to get ready.
export const MESSAGE_RULES = Object.freeze([
  // Words not sent yet: kept through a reload, another bot, an answer that comes late.
  'draft-kept', 'rail-draft', 'rail-draft-waiting', 'words-reload', 'waiting-reload',
  'keep-words', 'keep-words-same', 'keep-words-focus', 'unload-guard',
  // Sending: in order, while a reply is read or on its way, when the connection goes.
  'send-order', 'send-while-reading', 'reconnect-mid-reply', 'drop-mid-answer',
  'tool-words', 'turn-ends', 'send-again', 'send-again-focus',
  // A send that failed or had no answer: the words come back, and go once.
  'inline:a-failed-send-keeps-its-words-the-host-id-s-case',
  'inline:a-first-message-whose-conversation-does-not-open',
  'inline:words-typed-while-a-send-is-on-its-way',
  'inline:a-send-that-is-safe-to-send-again',
  'inline:a-file-refused-after-a-send-had-no-answer',
  'inline:more-than-four-in-the-box-after-a-send-comes',
  'inline:a-marked-paragraph-pasted-while-a-send-is-on',
]);
