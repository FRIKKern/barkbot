// The rules for sending and keeping messages: that what somebody writes is sent once, to the right bot and in order, or kept
// until it is. Losing words is the worst this app can do, and such a fault may show only now and then, so these run three
// times on every merge train (gate-fast.yml) and five times each night (night.yml), and none of them gets behaviour.mjs's
// second try there: one red is a red. Named as behaviour.mjs names its rules.
//
// Every rule that message-rules.test.mjs can see sending a message or writing in a message box is in one of the two lists
// here, and it is red for one in neither. It reads the rule's own source: what the stand-in Barkpark was sent, or words put
// or pasted in Prompt. It does not see words written by key presses, dictation or quoting, nor a send through a helper under
// another name: a new helper goes in `touches`, and such a rule is put in its list by hand.

/** Whether a rule can be seen, in its source, to send a message or write in a message box. */
export function touches(source) {
  const code = source.replace(/^\s*\/\/.*$/gm, '').replace(/ \/\/ .*$/gm, '');
  const sends = /\bstub\.(sent|heldSends|failSend|holdSend|holdTake|failedSends|dropAnswer|holdDrop|lateWrite|to|keyed|afterTake|uploads|uploadFailures|bodies)\b|\b(typeSend|sendTo|askHere|refusedPick)\(/;
  const writes = /insertText|\btype\(|\bpaste|DataTransfer/;
  return sends.test(code) || (writes.test(code) && /\.prompt\b|Prompt/.test(code));
}

export const MESSAGE_RULES = Object.freeze([
  // Words not sent yet: kept through a reload, another bot, another page, an answer that comes late.
  'pick-early',
  'draft-kept', 'rail-draft', 'rail-draft-waiting', 'words-reload', 'waiting-reload', 'viewer-reload',
  'keep-words', 'keep-words-same', 'keep-words-focus', 'keep-words-back', 'unload-guard', 'prompt-lines', 'paste-long-full', 'bot-page-live', 'type-early', 'bot-address',
  // Sending: once, in order, to the right bot, while a reply is read or on its way, when the connection goes.
  'send-order', 'shown-at-once', 'send-while-reading', 'reconnect-mid-reply', 'drop-mid-answer', 'busy-keeps-words', 'stream-reopen', 'stream-reconnecting', 'own-session', 'picture-viewer',
  'turn-ends', 'send-again', 'send-again-focus', 'cmd-switch', 'conversation-tabs', 'remove-undo', 'attach-focus',
  'voice-chat', // A double click sends once and leaves voice chat alone.
  'viewer-markup',
  // Not sent by an Enter meant for Find, Jump to latest or a new line after Check again.
  'find-enter', 'jump-latest-focus', 'tabs-prefs',
  'inline:picking-the-open-bot-again',
  'inline:a-picture-added-while-another-is-read',
  // Nor by letters and an Enter that were meant for Go to bot.
  'switcher-arrives',
  // The first message to a new bot, or in a new conversation.
  'new-bot-draft', 'create-first', 'bot-templates', 'quiet-stream',
  'inline:create-while-a-first-message-is-opening',
  'inline:a-first-message-whose-conversation-does-not-open',
  'inline:a-new-chat-not-saved-to-its-bot',
  'inline:a-held-pick-and-a-first-conversation-not-saved',
  'inline:an-unsaved-conversation-and-a-taken-back-pick',
  // A send that failed or had no answer: the words come back, and go once.
  'inline:bounded-reads',
  'inline:a-failed-send-keeps-its-words-the-host-id-s-case',
  'inline:words-typed-while-a-send-is-on-its-way',
  'inline:a-send-that-is-safe-to-send-again',
  'inline:a-file-refused-after-a-send-had-no-answer',
  'inline:more-than-four-in-the-box-after-a-send-comes',
  'inline:a-marked-paragraph-pasted-while-a-send-is-on',
  // Not about messages themselves: the rules above go on from the page these leave.
  'create-lost', 'create-once', 'create-computer', 'retry-adopt', 'reader-copy', 'fleet-one-read', 'fleet-cursor', 'tool-words',
]);

/** Rules that send or write as well, but whose question is another: what it is. */
export const OTHER_RULES = Object.freeze({
  // What stands on the page around a message.
  'new-line-read-live': 'where the New line stands',
  'new-line': 'where the New line stands',
  'away-answer-start': 'where the New line and the start of a reply stand on return to the tab',
  'unread-reload': "a bot's unread dot after a reload",
  'status-replied-open': 'what a screen reader hears of a reply',
  'turns-working': 'the Turns card in Activity',
  'quote-key': 'the quote in Prompt, and the row in the Turns card',
  'time-rows': 'the time rows',
  'message-actions': "a message's own buttons and its More menu",
  'long-transcript': 'the speed of a long conversation',
  'one-message': "the messages in Tab's way",
  'light-narrow': 'how the first screens look in light and in narrow windows',
  'light-narrow-trouble': 'how it looks in light and in narrow windows when something goes wrong or a person waits',
  'text-rtl': 'the direction of the text',
  'work-picture': 'the picture on the working line',
  'file-numbers': 'the names on file cards',
  'tile-names': 'the names of picture tiles',
  'long-draft': "the message box's height",
  'phone-height': "Send's place above a phone's keyboard",
  'viewer-1111': 'where the viewer stands',
  'library-seen-reload': 'which files count as new in the Library',
  'library-items': "the Library's rows and what a press on one opens",
  'panel-bottom': 'where the conversation stands',
  'convo-bar': 'the scroll bar beside a long paste notice',
  'line-hides': 'what the lines over the message box hide',
  'narrow-lines': 'where long lines stand in a narrow window',
  // Which key or button sends, and what else a key does.
  'shift-enter': 'Shift+Enter makes a line',
  'settings-apply': 'the setting for which key sends',
  'viewer-box-settings': "the same setting in the viewer's box",
  'viewer-voice': 'the same voice chat switch under a sent picture',
  'prompt-recall': 'Up brings back a message already sent',
  'prompt-history': 'Up and Down through messages already sent',
  'voice-input': 'words heard by the microphone',
  'dictate-join': 'the gap before a dictated mark',
  'escape-fields': 'what Escape closes',
  'avatar-undo': 'Undo after a held bot pick is taken back',
  'switcher-previous': 'the previous bot after a failed opening',
  'bot-switcher': 'finding a bot by name',
  'switcher-words': 'finding a bot by name',
  'rail-phone': 'typing uncovers the message box under the Bots drawer',
  'find-close': 'where the focus goes when Find closes',
  'ask-answer-focus': "where the focus goes when the bot's question or ask is answered",
  'ask-letters': 'held choice keys leave the draft in Prompt intact',
  interactions: 'how controls look when used',
  'buttons-answer': 'how the buttons look when used',
  // Pictures and files on their way into the box.
  'viewer-ends': 'Home and End in the viewer',
  'viewer-zoom-steps': 'zoom in the viewer',
  'markup-full': 'keeping a drawing when the message box cannot take its copy',
  'waiting-viewer': 'a waiting picture opened in the viewer',
  'waiting-file-open': 'a waiting file opened',
  'waiting-rows': 'where Send and the waiting files fit after a paste in a short window',
  'remove-focus': 'the focus after a file is taken out',
  'picture-shrink': 'a picture made smaller',
  'svg-picture': 'a drawing made a picture',
  'drop-anywhere': 'where a file may be dropped',
  'paste-plain': 'a paste as plain words',
  'paste-cells': 'a paste from a sheet',
  'paste-long': 'a long paste made a file',
  'paste-from-anywhere': 'a paste with the focus in no field',
  // What the app and Barkpark say to each other besides.
  'fn-shapes': 'requests the page never makes',
  'upload-shape': 'uploads the page never makes',
  'fleet-frames': "a broken list of the bots' states",
  'fleet-not-events': "a list of the bots' states that never came",
  'hosts-unread': 'the page when Barkpark cannot be read',
  'bot-description': "the line on the bot's page",
  'rename-reach': "a bot's new name",
  'inline:a-rename-and-a-new-chat-at-once': "two changes to one bot's record",
});
