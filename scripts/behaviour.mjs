// Behaviour: what the frame DOES, rule by rule, as the oracle traces show it. Gate A measures a
// still screen; this drives ours with real CDP mouse, key and focus events and checks each rule.
// Every rule is checked next to a control, which shows the check can fail: the rule's effect is
// absent before the gesture, or a near-miss gesture does not cause it.
//
//   node scripts/behaviour.mjs          start the app and a headless Chrome, run every rule, stop both
//   node scripts/behaviour.mjs --url http://localhost:3170   use an app that is already running
//   --prove-open     run only the two cmd-switch scenes at the draft boundary, once, against the stand-in
//   --page-ms <ms>   deadline for each browser operation (30000 by default)
//   --workers <n>    run the rules in n workers side by side on this machine (lib/behaviour-workers.mjs); also
//                    BEHAVIOUR_WORKERS=<n>. 3 under the gate-fast workflow, else 1; BEHAVIOUR_WORKERS=1 runs them in order
//   --strict         the rules for sending and keeping messages (lib/message-rules.mjs) get no second try: one red is a red
//   --rounds <n>     those rules only, 1 to 3 whole rounds spread over three workers, and strict
//   --repeat <n>     with --only: those rules alone, at most n passes in each of three workers, going on after a red; red if there
//                    was any (lib/behaviour-repeat.mjs). --minutes <m> (45): no pass begins that is not expected to be over by then. For finding a fault that comes now and then, never instead of the rounds
//   --passes <n>, --until <ms>, --tally <file>   for a worker of --repeat: its passes, when they must be over, where it keeps its count
//   --red <file>     on a red, the names of the rules that failed, one per line
//   --stall <file>   for a worker: where it says that Chrome gave no answer before its first section or rule. The run
//                    that started it may then start it once more (lib/behaviour-workers.mjs)
//
// Exits 1 if any rule fails. A precondition that does not hold (then nothing was measured) is a red too: in a rule file
// that rule's own, and the rules after it still run (retry); anywhere else it ends the run.
// The app it starts talks to a stand-in Barkpark (below), never a real one.
// Sources: traces/2026-11-09-rename.json, traces/2026-11-09-unread.json,
// traces/2026-11-09-long-answer.json (all Grok 0.79.3).
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { createServer as httpServer } from 'node:http';
import { mkdirSync, rmSync, writeFileSync, existsSync, openSync, readFileSync, writeSync } from 'node:fs';
import { dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { connect as connectCDP } from './oracle/cdp.mjs';
import { path } from './lib/data.mjs';
import { CHROME, chromeArgs, dropChrome } from './lib/chrome-launch.mjs';
import { gateArgs } from './lib/gate-args.mjs';
import { queueProbe } from './lib/queue-probe.mjs';
import { overlayKeys } from './lib/overlay-keys.mjs';
import { pageStill } from './lib/page-still.mjs';
import { lowWindow } from './lib/low-window.mjs';
import { panelHolds } from './lib/panel-holds.mjs';
import { dialogButtons } from './lib/dialog-buttons.mjs';
import { panelCurve } from './lib/panel-curve.mjs';
import { interactions } from './lib/interactions.mjs';
import { pageFocus } from './lib/page-focus.mjs';
import { edgesLook } from './lib/edges-look.mjs';
import { wordsHeight } from './lib/words-height.mjs';
import { boxAndJump } from './lib/box-and-jump.mjs';
import { messageRing } from './lib/message-ring.mjs';
import { windowFocusHolds } from './lib/window-focus.mjs';
import { computerZzz } from './lib/computer-zzz.mjs';
import { panelStill } from './lib/panel-still.mjs';
import { namePress } from './lib/name-press.mjs';
import { cmdHints, cmdHintsTen } from './lib/cmd-hints.mjs';
import { cmdSwitch } from './lib/cmd-switch.mjs';
import { botSwitcher } from './lib/bot-switcher.mjs';
import { switcherWords } from './lib/switcher-words.mjs';
import { switcherVowels } from './lib/switcher-vowels.mjs';
import { switcherPrevious } from './lib/switcher-previous.mjs';
import { newBotSameName } from './lib/new-bot-same-name.mjs';
import { newBotFreshLooks } from './lib/new-bot-fresh-looks.mjs';
import { railNewTab } from './lib/rail-new-tab.mjs';
import { tileMenu } from './lib/tile-menu.mjs';
import { copyKeepsFocus } from './lib/copy-keeps-focus.mjs';
import { tileMenuScroll } from './lib/tile-menu-scroll.mjs';
import { tileMenuMute } from './lib/tile-menu-mute.mjs';
import { railArrows } from './lib/rail-arrows.mjs';
import { railOrder } from './lib/rail-order.mjs';
import { switcherOrder } from './lib/switcher-order.mjs';
import { switcherArrives } from './lib/switcher-arrives.mjs';
import { previewFocus } from './lib/preview-focus.mjs';
import { panelKept } from './lib/panel-kept.mjs';
import { panelWidth } from './lib/panel-width.mjs';
import { panelEdgeEnds } from './lib/panel-edge-ends.mjs';
import { panelEdgeNarrow } from './lib/panel-edge-narrow.mjs';
import { draftKept } from './lib/draft-kept.mjs';
import { askPicksKept } from './lib/ask-picks-kept.mjs';
import { railDraft } from './lib/rail-draft.mjs';
import { railDraftWaiting } from './lib/rail-draft-waiting.mjs';
import { scrollKept } from './lib/scroll-kept.mjs';
import { scrollKeptBounds } from './lib/scroll-kept-bounds.mjs';
import { findBotSwitch } from './lib/find-bot-switch.mjs';
import { scrollKeptLive } from './lib/scroll-kept-live.mjs';
import { scrollTopReads } from './lib/scroll-top-reads.mjs';
import { wordsReload } from './lib/words-reload.mjs';
import { waitingReload } from './lib/waiting-reload.mjs';
import { keepWords } from './lib/keep-words.mjs';
import { NO_TURN } from '../app/src/chat/run-failure.ts';
import { busyKeepsWords } from './lib/busy-keeps-words.mjs';
import { keepWordsSame } from './lib/keep-words-same.mjs';
import { keepWordsFocus } from './lib/keep-words-focus.mjs';
import { keepWordsBack } from './lib/keep-words-back.mjs';
import { typeEarly } from './lib/type-early.mjs';
import { pasteFromAnywhere } from './lib/paste-from-anywhere.mjs';
import { pickEarly } from './lib/pick-early.mjs';
import { newBotHides } from './lib/new-bot-hides.mjs';
import { modalTab } from './lib/modal-tab.mjs';
import { overlayHold } from './lib/overlay-hold.mjs';
import { blankNames } from './lib/blank-name.mjs';
import { pickerPick } from './lib/picker-pick.mjs';
import { voiceName } from './lib/voice-name.mjs';
import { speedReset } from './lib/speed-reset.mjs';
import { speedTrack } from './lib/speed-track.mjs';
import { languagePage } from './lib/language-page.mjs';
import { voiceArrows } from './lib/voice-arrows.mjs';
import { voiceLetters } from './lib/voice-letters.mjs';
import { avatarPencil } from './lib/avatar-pencil.mjs';
import { avatarTabs } from './lib/avatar-tabs.mjs';
import { avatarTabKeys } from './lib/avatar-tab-keys.mjs';
import { avatarFocus } from './lib/avatar-focus.mjs';
import { looksGroups } from './lib/looks-groups.mjs';
import { looksArrows } from './lib/looks-arrows.mjs';
import { librarySearch } from './lib/library-search.mjs';
import { detailsTabs } from './lib/details-tabs.mjs';
import { panelEscape } from './lib/panel-escape.mjs';
import { panelToggleKey } from './lib/panel-toggle-key.mjs';
import { panelFocus } from './lib/panel-focus.mjs';
import { botPage } from './lib/bot-page.mjs';
import { botPageLive } from './lib/bot-page-live.mjs';
import { botDescription } from './lib/bot-description.mjs';
import { frame1111 } from './lib/frame-1111.mjs';
import { previewKeys } from './lib/preview-keys.mjs';
import { focusTips } from './lib/focus-tips.mjs';
import { hints } from './lib/hints.mjs';
import { railCard } from './lib/rail-card.mjs';
import { panelBottom } from './lib/panel-bottom.mjs';
import { cardLook } from './lib/card-look.mjs';
import { nameWidens } from './lib/name-widens.mjs';
import { leftDialogs } from './lib/left-dialog.mjs';
import { buttonsAnswer } from './lib/buttons-answer.mjs';
import { tipEscape } from './lib/tip-escape.mjs';
import { settingsOpens } from './lib/settings-opens.mjs';
import { shortcutSheet } from './lib/shortcut-sheet.mjs';
import { accountSupport } from './lib/account-support.mjs';
import { settingsOpenApps } from './lib/settings-open-apps.mjs';
import { settingsEmpty } from './lib/settings-empty.mjs';
import { accountRows } from './lib/account-rows.mjs';
import { viewsSmall } from './lib/views-small.mjs';
import { dialogsPhone } from './lib/dialogs-phone.mjs';
import { settingsArrows } from './lib/settings-arrows.mjs';
import { settingsLast } from './lib/settings-last.mjs';
import { forcedColors } from './lib/forced-colors.mjs';
import { connectFilter } from './lib/connect-filter.mjs';
import { connectElsewhere } from './lib/connect-elsewhere.mjs';
import { connectCount } from './lib/connect-count.mjs';
import { connectCategorySearch } from './lib/connect-category-search.mjs';
import { connectWords } from './lib/connect-words.mjs';
import { connectTiles } from './lib/connect-tiles.mjs';
import { connectEscape } from './lib/connect-escape.mjs';
import { connectNotYet } from './lib/connect-not-yet.mjs';
import { connectNotYetMore } from './lib/connect-not-yet-more.mjs';
import { settingsComputerNotYet } from './lib/settings-computer-not-yet.mjs';
import { settingsPictures } from './lib/settings-pictures.mjs';
import { settingsDeviceScene } from './lib/settings-device-scene.mjs';
import { connectCats } from './lib/connect-cats.mjs';
import { connectCatsNarrow } from './lib/connect-cats-narrow.mjs';
import { panelNarrow } from './lib/panel-narrow.mjs';
import { panelPhone } from './lib/panel-phone.mjs';
import { phoneHeight } from './lib/phone-height.mjs';
import { popupOpens } from './lib/popup-opens.mjs';
import { railMain } from './lib/rail-main.mjs';
import { prefsShape } from './lib/prefs-shape.mjs';
import { railMany } from './lib/rail-many.mjs';
import { railPhone } from './lib/rail-phone.mjs';
import { railHide } from './lib/rail-hide.mjs';
import { railHiddenOpen } from './lib/rail-hidden-open.mjs';
import { railUnreadEdge } from './lib/rail-unread-edge.mjs';
import { railWaitingEdge } from './lib/rail-waiting-edge.mjs';
import { pillLongName } from './lib/pill-long-name.mjs';
import { railReads } from './lib/rail-reads.mjs';
import { tabTitle } from './lib/tab-title.mjs';
import { tabTitleWaiting } from './lib/tab-title-waiting.mjs';
import { railWaiting } from './lib/rail-waiting.mjs';
import { railHiddenWaiting } from './lib/rail-hidden-waiting.mjs';
import { botsButtonWaiting } from './lib/bots-button-waiting.mjs';
import { hiddenUnreadDot } from './lib/hidden-unread-dot.mjs';
import { tabIcon } from './lib/tab-icon.mjs';
import { unreadReload } from './lib/unread-reload.mjs';
import { railPreview } from './lib/rail-preview.mjs';
import { previewTable } from './lib/preview-table.mjs';
import { previewTail } from './lib/preview-tail.mjs';
import { previewWhen } from './lib/preview-when.mjs';
import { previewWaiting } from './lib/preview-waiting.mjs';
import { previewCut } from './lib/preview-cut.mjs';
import { previewCutGraphemes } from './lib/preview-cut-graphemes.mjs';
import { otherBotNotify } from './lib/other-bot-notify.mjs';
import { botMute } from './lib/bot-mute.mjs';
import { botAlertsMaster } from './lib/bot-alerts-master.mjs';
import { panelMore, moreStartsOpen } from './lib/panel-more.mjs';
import { awayCard } from './lib/away-card.mjs';
import { awayCardStale } from './lib/away-card-stale.mjs';
import { awayCardReload } from './lib/away-card-reload.mjs';
import { awayAnnounce } from './lib/away-announce.mjs';
import { textRtl } from './lib/text-rtl.mjs';
import { awayDismissFocus } from './lib/away-dismiss-focus.mjs';
import { awayFindOverlap } from './lib/away-find-overlap.mjs';
import { escapeFields } from './lib/escape-fields.mjs';
import { notifySameName } from './lib/notify-same-name.mjs';
import { previewEdge } from './lib/preview-edge.mjs';
import { botLooks } from './lib/bot-looks.mjs';
import { accentColour } from './lib/accent-colour.mjs';
import { previewFace } from './lib/preview-face.mjs';
import { botPictures } from './lib/bot-pictures.mjs';
import { plainFaces } from './lib/plain-faces.mjs';
import { shapeFaces } from './lib/shape-faces.mjs';
import { shapeGrid } from './lib/shape-grid.mjs';
import { newBotLayout } from './lib/new-bot-layout.mjs';
import { avatarSave } from './lib/avatar-save.mjs';
import { avatarLow } from './lib/avatar-low.mjs';
import { avatarUndo } from './lib/avatar-undo.mjs';
import { avatarReset } from './lib/avatar-reset.mjs';
import { tabsBand } from './lib/tabs-band.mjs';
import { workPicture } from './lib/work-picture.mjs';
import { libraryTop } from './lib/library-top.mjs';
import { libraryStill } from './lib/library-still.mjs';
import { ringOwn } from './lib/ring-own.mjs';
import { voiceKept } from './lib/voice-kept.mjs';
import { voiceWindow } from './lib/voice-window.mjs';
import { voiceDefault } from './lib/voice-default.mjs';
import { voiceUnread } from './lib/voice-unread.mjs';
import { voiceShort } from './lib/voice-short.mjs';
import { renameReach } from './lib/rename-reach.mjs';
import { renameCleanup } from './lib/rename-cleanup.mjs';
import { renameEverywhere } from './lib/rename-everywhere.mjs';
import { nameLength } from './lib/name-length.mjs';
import { createOnce, enterCreates } from './lib/create-once.mjs';
import { newBotDraft } from './lib/new-bot-draft.mjs';
import { createFirst } from './lib/create-first.mjs';
import { botTemplates } from './lib/bot-templates.mjs';
import { createLost } from './lib/create-lost.mjs';
import { retryAdopt } from './lib/retry-adopt.mjs';
import { shiftEnter } from './lib/shift-enter.mjs';
import { promptRecall } from './lib/prompt-recall.mjs';
import { typeToPrompt } from './lib/type-to-prompt.mjs';
import { promptHistory } from './lib/prompt-history.mjs';
import { promptLines } from './lib/prompt-lines.mjs';
import { longDraft } from './lib/long-draft.mjs';
import { unloadGuard } from './lib/unload-guard.mjs';
import { voiceInput } from './lib/voice-input.mjs';
import { dictateMarks } from './lib/dictate-marks.mjs';
import { dictateMoreMarks } from './lib/dictate-more-marks.mjs';
import { dictateJoin } from './lib/dictate-join.mjs';
import { voiceErrors } from './lib/voice-errors.mjs';
import { micTest } from './lib/mic-test.mjs';
import { micTestEnd } from './lib/mic-test-end.mjs';
import { micName } from './lib/mic-name.mjs';
import { voicePreview } from './lib/voice-preview.mjs';
import { voicePlaying } from './lib/voice-playing.mjs';
import { speedReplay } from './lib/speed-replay.mjs';
import { voicePreviewVoice } from './lib/voice-preview-voice.mjs';
import { voiceSystemNames } from './lib/voice-system-names.mjs';
import { voicePlayNone } from './lib/voice-play-none.mjs';
import { voiceLanguage } from './lib/voice-language.mjs';
import { dictateKeys } from './lib/dictate-keys.mjs';
import { settingsApply } from './lib/settings-apply.mjs';
import { settingsTheme } from './lib/settings-theme.mjs';
import { textSize } from './lib/text-size.mjs';
import { settingsCoalesce } from './lib/settings-coalesce.mjs';
import { quietStream } from './lib/quiet-stream.mjs';
import { turnEnds } from './lib/turn-ends.mjs';
import { sendAgain } from './lib/send-again.mjs';
import { sendAgainFocus } from './lib/send-again-focus.mjs';
import { workTime } from './lib/work-time.mjs';
import { findQuietWorking } from './lib/find-quiet-working.mjs';
import { toolWords } from './lib/tool-words.mjs';
import { settingsLive } from './lib/settings-live.mjs';
import { settingsSearch } from './lib/settings-search.mjs';
import { settingsSearchCount } from './lib/settings-search-count.mjs';
import { settingsRailBots } from './lib/settings-rail-bots.mjs';
import { settingsDevice } from './lib/settings-device.mjs';
import { updatesCheck } from './lib/updates-check.mjs';
import { settingsOnline } from './lib/settings-online.mjs';
import { copyNoClipboard } from './lib/copy-no-clipboard.mjs';
import { whatsNew } from './lib/whats-new.mjs';
import { whatsNewOutside } from './lib/whats-new-outside.mjs';
import { settingsAgo } from './lib/settings-ago.mjs';
import { PINNED_VERSION } from './lib/pinned-version.mjs';
import { timeRows } from './lib/time-rows.mjs';
import { timeRowsRollover } from './lib/time-rows-rollover.mjs';
import { newLine } from './lib/new-line.mjs';
import { awayAnswerStart } from './lib/away-answer-start.mjs';
import { newLineReadLive } from './lib/new-line-read-live.mjs';
import { statusRepliedOpen } from './lib/status-replied-open.mjs';
import { timeWords } from './lib/time-words.mjs';
import { replyMarkdown } from './lib/reply-markdown.mjs';
import { replyLinkParens } from './lib/reply-link-parens.mjs';
import { replyLinkTitle } from './lib/reply-link-title.mjs';
import { ownMessageLinks } from './lib/own-message-links.mjs';
import { ownCodeBox } from './lib/own-code-box.mjs';
import { replyTable } from './lib/reply-table.mjs';
import { replyTableAlign } from './lib/reply-table-align.mjs';
import { replyTablePipes } from './lib/reply-table-pipes.mjs';
import { replyTableBr } from './lib/reply-table-br.mjs';
import { replyHeadings } from './lib/reply-headings.mjs';
import { replyDeepHeadings } from './lib/reply-deep-headings.mjs';
import { replyQuote } from './lib/reply-quote.mjs';
import { replyQuoteBlocks } from './lib/reply-quote-blocks.mjs';
import { replyQuoteTight } from './lib/reply-quote-tight.mjs';
import { replyEmphasis } from './lib/reply-emphasis.mjs';
import { replyNestedMarks } from './lib/reply-nested-marks.mjs';
import { replyNestedList } from './lib/reply-nested-list.mjs';
import { replyListCode } from './lib/reply-list-code.mjs';
import { replyListPara } from './lib/reply-list-para.mjs';
import { replyTasks } from './lib/reply-tasks.mjs';
import { findBar } from './lib/find-bar.mjs';
import { findClose } from './lib/find-close.mjs';
import { findStay } from './lib/find-stay.mjs';
import { findEnter } from './lib/find-enter.mjs';
import { findReopen } from './lib/find-reopen.mjs';
import { findNextKeys } from './lib/find-next-keys.mjs';
import { findAcross } from './lib/find-across.mjs';
import { findModal } from './lib/find-modal.mjs';
import { messageKeys } from './lib/message-keys.mjs';
import { copyCode } from './lib/copy-code.mjs';
import { codeCopyStatus } from './lib/code-copy-status.mjs';
import { tableKeys } from './lib/table-keys.mjs';
import { codeColours } from './lib/code-colours.mjs';
import { touchCopy } from './lib/touch-copy.mjs';
import { copyNoNames } from './lib/copy-no-names.mjs';
import { quoteSelection } from './lib/quote-selection.mjs';
import { quoteKey } from './lib/quote-key.mjs';
import { messageActions } from './lib/message-actions.mjs';
import { messageCopyFocus } from './lib/message-copy-focus.mjs';
import { copyFormatted } from './lib/copy-formatted.mjs';
import { messageMenuFollow } from './lib/message-menu-follow.mjs';
import { jumpLatest } from './lib/jump-latest.mjs';
import { jumpLatestNew } from './lib/jump-latest-new.mjs';
import { longTranscript } from './lib/long-transcript.mjs';
import { farTranscriptJump } from './lib/far-transcript-jump.mjs';
import { jumpLatestFocus } from './lib/jump-latest-focus.mjs';
import { printAll } from './lib/print-all.mjs';
import { lineHides } from './lib/line-hides.mjs';
import { convoBar } from './lib/convo-bar.mjs';
import { lineOverJump } from './lib/line-over-jump.mjs';
import { lightNarrow } from './lib/light-narrow.mjs';
import { lightNarrowRest } from './lib/light-narrow-rest.mjs';
import { lightNarrowMore } from './lib/light-narrow-more.mjs';
import { lightNarrowTrouble } from './lib/light-narrow-trouble.mjs';
import { fileNumbers } from './lib/file-numbers.mjs';
import { fileNumbersTaken } from './lib/file-numbers-taken.mjs';
import { fileNumbersEverywhere } from './lib/file-numbers-everywhere.mjs';
import { fileNameSafe } from './lib/file-name-safe.mjs';
import { sourceFiles } from './lib/source-files.mjs';
import { waitingRows } from './lib/waiting-rows.mjs';
import { openFiles } from './lib/open-files.mjs';
import { textReader } from './lib/text-reader.mjs';
import { readerLong } from './lib/reader-long.mjs';
import { readerFind } from './lib/reader-find.mjs';
import { keyboardRing } from './lib/keyboard-ring.mjs';
import { ringVoice } from './lib/ring-voice.mjs';
import { ringSurfaces } from './lib/ring-surfaces.mjs';
import { ringReader } from './lib/ring-reader.mjs';
import { readerCopy } from './lib/reader-copy.mjs';
import { ownSessionDoors, ownSessionComposer, ownFleet } from './lib/own-session.mjs';
import { fileBadId } from './lib/file-bad-id.mjs';
import { fleetCursor } from './lib/fleet-cursor.mjs';
import { fnShapes } from './lib/fn-shapes.mjs';
import { unreachableLine } from './lib/unreachable-line.mjs';
import { htmlError } from './lib/html-error.mjs';
import { createShape } from './lib/create-shape.mjs';
import { createComputer } from './lib/create-computer.mjs';
import { uploadShape } from './lib/upload-shape.mjs';
import { hostsUnread } from './lib/hosts-unread.mjs';
import { pictureViewer, pictureHistory, pictureTwice, pictureLongName, pictureNoName, pictureZoom, replayPicture } from './lib/picture-viewer.mjs';
import { viewerChecker } from './lib/viewer-checker.mjs';
import { viewerBroken } from './lib/viewer-broken.mjs';
import { viewer1111 } from './lib/viewer-1111.mjs';
import { viewerCopy } from './lib/viewer-copy.mjs';
import { viewerCopyKey } from './lib/viewer-copy-key.mjs';
import { viewerCopyRefused } from './lib/viewer-copy-refused.mjs';
import { viewerLines } from './lib/viewer-lines.mjs';
import { viewerBoxSettings } from './lib/viewer-box-settings.mjs';
import { viewerVoice } from './lib/viewer-voice.mjs';
import { viewerReload } from './lib/viewer-reload.mjs';
import { viewerPhoneName } from './lib/viewer-phone-name.mjs';
import { zoomMiddle } from './lib/zoom-middle.mjs';
import { viewerDragPan } from './lib/viewer-drag-pan.mjs';
import { viewerKeyPan } from './lib/viewer-key-pan.mjs';
import { viewerZoomSteps } from './lib/viewer-zoom-steps.mjs';
import { viewerZoomSaid } from './lib/viewer-zoom-said.mjs';
import { viewerWheelZoom } from './lib/viewer-wheel-zoom.mjs';
import { pictureName } from './lib/picture-name.mjs';
import { waitingViewer } from './lib/waiting-viewer.mjs';
import { removeFocus } from './lib/remove-focus.mjs';
import { tileNames } from './lib/tile-names.mjs';
import { tileDescription } from './lib/tile-description.mjs';
import { removeUndo } from './lib/remove-undo.mjs';
import { viewerEnds } from './lib/viewer-ends.mjs';
import { viewerMarkup } from './lib/viewer-markup.mjs';
import { markupUndoKeys } from './lib/markup-undo-keys.mjs';
import { markupKept } from './lib/markup-kept.mjs';
import { markupDoneFocus } from './lib/markup-done-focus.mjs';
import { markupNoZoom } from './lib/markup-no-zoom.mjs';
import { markupFull } from './lib/markup-full.mjs';
import { markupOtherBot } from './lib/markup-other-bot.mjs';
import { viewerAnnounce } from './lib/viewer-announce.mjs';
import { waitingFileOpen } from './lib/waiting-file-open.mjs';
import { attachFocus } from './lib/attach-focus.mjs';
import { dropAnywhere } from './lib/drop-anywhere.mjs';
import { sendWhileReading } from './lib/send-while-reading.mjs';
import { pictureShrink } from './lib/picture-shrink.mjs';
import { svgPicture } from './lib/svg-picture.mjs';
import { dropZone } from './lib/drop-zone.mjs';
import { dropZoneCount } from './lib/drop-zone-count.mjs';
import { pastePlain } from './lib/paste-plain.mjs';
import { pasteCells } from './lib/paste-cells.mjs';
import { pasteLong } from './lib/paste-long.mjs';
import { pasteLongFull } from './lib/paste-long-full.mjs';
import { libraryItems } from './lib/library-items.mjs';
import { libraryCount } from './lib/library-count.mjs';
import { librarySeenReload } from './lib/library-seen-reload.mjs';
import { libraryZip } from './lib/library-zip.mjs';
import { libraryZipFilter } from './lib/library-zip-filter.mjs';
import { libraryZipProgress } from './lib/library-zip-progress.mjs';
import { libraryZipFocus } from './lib/library-zip-focus.mjs';
import { libraryArrows } from './lib/library-arrows.mjs';
import { libraryReveal } from './lib/library-reveal.mjs';
import { revealPhone } from './lib/reveal-phone.mjs';
import { libraryLinks } from './lib/library-links.mjs';
import { libraryLinkParens } from './lib/library-link-parens.mjs';
import { libraryLinkMarks } from './lib/library-link-marks.mjs';
import { libraryLinksCode } from './lib/library-links-code.mjs';
import { librarySearchCost } from './lib/library-search-cost.mjs';
import { libraryKinds } from './lib/library-kinds.mjs';
import { libraryElsewhere } from './lib/library-elsewhere.mjs';
import { libraryWhen } from './lib/library-when.mjs';
import { detailsDayTurn } from './lib/details-day-turn.mjs';
import { shareCopy } from './lib/share-copy.mjs';
import { saveMarkdown } from './lib/save-markdown.mjs';
import { mobileCode } from './lib/mobile-code.mjs';
import { mobilePictures } from './lib/mobile-pictures.mjs';
import { shareStatus } from './lib/share-status.mjs';
import { shareRich } from './lib/share-rich.mjs';
import { headerThrough } from './lib/header-through.mjs';
import { shareFallback } from './lib/share-fallback.mjs';
import { shareSheet } from './lib/share-sheet.mjs';
import { openWork } from './lib/open-work.mjs';
import { openWorkRefs } from './lib/open-work-refs.mjs';
import { openWorkOne } from './lib/open-work-one.mjs';
import { openWorkMore } from './lib/open-work-more.mjs';
import { openWorkCommits } from './lib/open-work-commits.mjs';
import { openWorkLinks } from './lib/open-work-links.mjs';
import { openWorkReveal } from './lib/open-work-reveal.mjs';
import { openWorkNumber } from './lib/open-work-number.mjs';
import { activityTurns } from './lib/activity-turns.mjs';
import { activityTurnsMore } from './lib/activity-turns-more.mjs';
import { turnsWhole } from './lib/turns-whole.mjs';
import { turnsToolNames } from './lib/turns-tool-names.mjs';
import { turnsWorking } from './lib/turns-working.mjs';
import { streamReopen } from './lib/stream-reopen.mjs';
import { streamListenAgain } from './lib/stream-listen-again.mjs';
import { streamReconnecting } from './lib/stream-reconnecting.mjs';
import { reconnectMidReply } from './lib/reconnect-mid-reply.mjs';
import { dropMidAnswer } from './lib/drop-mid-answer.mjs';
import { sendOrder } from './lib/send-order.mjs';
import { shownAtOnce } from './lib/shown-at-once.mjs';
import { narrowLines } from './lib/narrow-lines.mjs';
import { stillFrames } from './lib/still-frames.mjs';
import { askGoneAfterDrop } from './lib/ask-gone-after-drop.mjs';
import { streamNotEvents } from './lib/stream-not-events.mjs';
import { streamRetry } from './lib/stream-retry.mjs';
import { computerWorking } from './lib/computer-working.mjs';
import { computerWaiting } from './lib/computer-waiting.mjs';
import { statusHidden } from './lib/status-hidden.mjs';
import { suggestedHide } from './lib/suggested-hide.mjs';
import { pickerAnchor } from './lib/picker-anchor.mjs';
import { composerMenuAnchor } from './lib/composer-menu-anchor.mjs';
import { suggestedRoutine } from './lib/suggested-routine.mjs';
import { suggestedKeys } from './lib/suggested-keys.mjs';
import { replyNotify } from './lib/reply-notify.mjs';
import { settingsNotify } from './lib/settings-notify.mjs';
import { settingsNotifyAsk } from './lib/settings-notify-ask.mjs';
import { settingsNotifyNone } from './lib/settings-notify-none.mjs';
import { askNotifyFocus } from './lib/ask-notify-focus.mjs';
import { askNotifyPlain } from './lib/ask-notify-plain.mjs';
import { notifyCloseFocus } from './lib/notify-close-focus.mjs';
import { voiceChat } from './lib/voice-chat.mjs';
import { voiceChatVoice } from './lib/voice-chat-voice.mjs';
import { speakHush } from './lib/speak-hush.mjs';
import { speakLanguageVoice } from './lib/speak-language-voice.mjs';
import { speakEmoji } from './lib/speak-emoji.mjs';
import { speakAsk } from './lib/speak-ask.mjs';
import { speakFailure } from './lib/speak-failure.mjs';
import { speakTable } from './lib/speak-table.mjs';
import { speakLinks } from './lib/speak-links.mjs';
import { speakScriptMore } from './lib/speak-script-more.mjs';
import { botAddress } from './lib/bot-address.mjs';
import { fleetFrames } from './lib/fleet-frames.mjs';
import { fleetRetry } from './lib/fleet-retry.mjs';
import { fleetNotEvents } from './lib/fleet-not-events.mjs';
import { fleetSameState } from './lib/fleet-same-state.mjs';
import { fleetWake } from './lib/fleet-wake.mjs';
import { fleetDownLine } from './lib/fleet-down-line.mjs';
import { fleetTabs } from './lib/fleet-tabs.mjs';
import { conversationTabs } from './lib/conversation-tabs.mjs';
import { fleetUnlocked } from './lib/fleet-unlocked.mjs';
import { tabsMute } from './lib/tabs-mute.mjs';
import { tabsTheme } from './lib/tabs-theme.mjs';
import { tabsPrefs } from './lib/tabs-prefs.mjs';
import { fleetOneRead } from './lib/fleet-one-read.mjs';
import { askLetters } from './lib/ask-letters.mjs';
import { answerBound } from './lib/answer-bound.mjs';
import { askArrows } from './lib/ask-arrows.mjs';
import { askAnswerFocus } from './lib/ask-answer-focus.mjs';
import { askMissing } from './lib/ask-missing.mjs';
import { askHeader } from './lib/ask-header.mjs';
import { askMarks } from './lib/ask-marks.mjs';
import { askPlan } from './lib/ask-plan.mjs';
import { ringPlan } from './lib/ring-plan.mjs';
import { panelEdgeLook } from './lib/panel-edge-look.mjs';
import { messageLook } from './lib/message-look.mjs';
import { oneMessage } from './lib/one-message.mjs';
import { askDetail } from './lib/ask-detail.mjs';
import { askDiff } from './lib/ask-diff.mjs';
import { askAnsweredCard } from './lib/ask-answered-card.mjs';
import { assertBrowserAllowed } from './lib/no-browser.mjs';
import { startTestApp } from './lib/start-test-app.mjs';
import { workerCount, ruleUnits, planShards, roundShards, loadWeights, runWorkers, noteStall } from './lib/behaviour-workers.mjs';
import { MESSAGE_RULES } from './lib/message-rules.mjs';
import { notRepeatable, repeatRules } from './lib/behaviour-repeat.mjs';
import { hands } from './lib/keep-words.mjs';

const { has, opt } = gateArgs(process.argv.slice(2), {
  name: 'node scripts/behaviour.mjs', flags: ['strict', 'prove-open'], values: ['only', 'url', 'flaky', 'times', 'red', 'stall', 'tally'], numbers: ['page-ms', 'workers', 'rounds', 'repeat', 'minutes', 'passes', 'until'],
});
if (has('prove-open') && process.argv.length !== 3) {
  console.error('Behaviour: --prove-open runs alone');
  process.exit(2);
}
const pageMs = Number(opt('page-ms') ?? 30000);
if (pageMs < 1 || pageMs > 2147483647) {
  console.error('Behaviour: --page-ms must be between 1 and 2147483647');
  process.exit(2);
}
if (opt('rounds') !== null && (Number(opt('rounds')) < 1 || Number(opt('rounds')) > 3 || ['only', 'url', 'workers'].some((k) => opt(k) !== null))) {
  console.error('Behaviour: --rounds takes 1 to 3, and goes with neither --only, --url nor --workers');
  process.exit(2);
}
if (opt('repeat') !== null && (Number(opt('repeat')) < 1 || Number(opt('repeat')) > 50 || !opt('only') || ['url', 'workers', 'rounds', 'passes'].some((k) => opt(k) !== null))) {
  console.error('Behaviour: --repeat takes 1 to 50 and needs --only <rules>, and goes with neither --url, --workers nor --rounds');
  process.exit(2);
}
if (opt('minutes') !== null && (opt('repeat') === null || Number(opt('minutes')) < 1)) { console.error('Behaviour: --minutes is 1 or more, and goes with --repeat'); process.exit(2); }
assertBrowserAllowed();   // never on a machine marked no-browser (the Studio); before anything starts
// --only <ids>: run only these rules, the rest skipped (gate-fast, scripts/gate-fast.mjs, passes the rules a pull
// request's changed files reach). An id is a rule file's name under scripts/lib (print-all) or a section's
// inline:<name> (below, its `if (want(...))`); ids come comma or space separated, or one per line in a file.
// What is not a rule (the stand-in, the setup sections) always runs. Without --only every rule runs, as before.
const only = (() => {
  const v = opt('only');
  if (v === null) return null;
  if (!v) { console.error('Behaviour: --only needs rule ids or a file of them'); process.exit(2); }
  return new Set((existsSync(v) ? readFileSync(v, 'utf8') : v).split(/[\s,]+/).filter(Boolean));
})();
// Side by side (lib/behaviour-workers.mjs): this process only plans the shards, starts a worker per shard (each this
// script with --only) and joins what they report. Not with --url: the workers would share one app and its Barkpark.
{
  let workers;
  try { workers = workerCount(opt('workers')); } catch (e) { console.error(e.message); process.exit(2); }
  const how = { script: process.argv[1], pageMs, flakyFile: opt('flaky') ?? path('.cache', 'behaviour-flaky.json'), redFile: opt('red') };
  if (opt('rounds') !== null) {
    const n = Number(opt('rounds'));
    console.log(`Behaviour: ${n} ${n === 1 ? 'round' : 'rounds'} of the ${MESSAGE_RULES.length} rules for sending and keeping messages, with no second try`);
    process.exit(await runWorkers({ ...how, shards: roundShards({ units: ruleUnits(), ids: MESSAGE_RULES, rounds: n, weights: loadWeights() }), strict: true }));
  }
  if (opt('repeat') !== null) {
    const n = Number(opt('repeat')), ids = ruleUnits().flat().filter((id) => only.has(id)), none = notRepeatable([...only], readFileSync(path('scripts', 'behaviour.mjs'), 'utf8'));
    if (none.length) { console.error(`Behaviour: --repeat takes rules with one call of their own, not ${none.join(', ')}`); process.exit(2); }
    const minutes = Number(opt('minutes') ?? 45), until = Date.now() + minutes * 60000;
    const weights = loadWeights(), seconds = n * ids.reduce((a, id) => a + (weights[id] ?? 30), 0);
    console.log(`Behaviour: at most ${n} passes in ${minutes} min of ${ids.join(', ')} in each of 3 workers, with no second try. This is no round: the other rules do not run`);
    process.exit(await runWorkers({ ...how, shards: [0, 1, 2].map(() => ({ ids, seconds })), strict: true, repeat: n, until }));
  }
  if (workers > 1 && !opt('url') && !has('prove-open')) {
    const { shards } = planShards({ units: ruleUnits(), wanted: only, weights: loadWeights(), k: workers });
    if (shards.length > 1) process.exit(await runWorkers({ ...how, shards, strict: has('strict') }));
    console.log(`Behaviour: ${workers} workers asked for, but the rules picked are too few to split; one run, in order`);
  }
}
const strict = new Set(has('strict') ? MESSAGE_RULES : []); // the rules with no second try
// The rules that failed (--red <file>). A run that ends before its last rule names the one it stopped in as well.
const reds = new Set();
let ended = false;
if (opt('red')) process.on('exit', (code) => {
  if (!code) return;
  if (!ended) reds.add(wanted ?? 'before the first rule');
  mkdirSync(dirname(opt('red')), { recursive: true }); writeFileSync(opt('red'), [...reds].map((id) => `${id}\n`).join(''));
});
const seen = new Set(), skipped = new Set();
let wanted = null; // the current named rule or ungated section
// Each rule's seconds, from its want() to the next want() (--times <file>: the parallel run's balance table).
const ruleSeconds = new Map();
let timing = null;
const stopTiming = () => { if (timing) ruleSeconds.set(timing.id, (ruleSeconds.get(timing.id) ?? 0) + (Date.now() - timing.at) / 1000); timing = null; };
// Whether a rule runs. Under --only each rule that runs says so, so the log shows what ran.
const want = (id) => {
  stopTiming();
  seen.add(id);
  if (only && !only.has(id)) { skipped.add(id); return false; }
  if (only) console.log(`  · ${id}`);
  wanted = id;
  timing = { id, at: Date.now() };
  return true;
};
const freePort = () => new Promise((ok, no) => { const s = createServer().once('error', no).listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });
const APP_PORT = await freePort(), CHROME_PORT = await freePort();
const PROFILE = path('.cache', `behaviour-chrome-${CHROME_PORT}`);
const CHROME_STDERR = `${PROFILE}/behaviour-stderr.log`; // in the profile, so it goes with it
// The ids the app's Create tries first, one per line (app/src/chat/api.ts minter); absent: random.
const MINT = path('.cache', `behaviour-mint-${CHROME_PORT}`);
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function until(fn, ms, what) {
  const end = Date.now() + ms;
  while (Date.now() < end) { try { if (await fn()) return; } catch {} await wait(200); }
  throw new Error(`timed out waiting for ${what}`);
}
// Enter as a person presses it right after another message: that one can still be on its way, and then nothing is sent, the words
// stay and a quiet line says so (chat/bot-busy.ts). Then Enter once more when the line says it can go. Answers what the line said, or null.
async function enterWhenFree(ev, key) {
  const quiet = () => ev(() => document.querySelector('.convo > .composer-wrap .composer-quiet')?.textContent || null);
  await key('Enter');
  const said = await quiet();
  if (said) console.log(`  · Enter was held first: ${said}`);
  if (said?.startsWith('Your last message is on its way')) { await until(async () => [null, 'You can send this now.'].includes(await quiet()), 10000, 'the message before to be over'); await key('Enter'); }
  return said;
}
const kids = [], apart = []; // apart: a rule's own Chrome and its profile
const browserConnections = new Set();
let pageTimedOut = false;
const ownProcessGroup = process.platform !== 'win32';
const start = (command, args, options = {}) => {
  kids.push(spawn(command, args, { stdio: 'ignore', ...options, detached: ownProcessGroup }));
};
process.on('exit', () => {
  for (const connection of browserConnections) {
    try { connection.close(); } catch {}
  }
  // The app launcher and Chrome both spawn children. Stop the entire group we started.
  const signal = pageTimedOut ? 'SIGKILL' : 'SIGTERM';
  for (const child of kids) {
    if (child.exitCode !== null || child.signalCode !== null) continue;
    try {
      if (ownProcessGroup && child.pid) process.kill(-child.pid, signal);
      else child.kill(signal);
    } catch {}
  }
  for (const [child, folder] of apart) dropChrome(child, folder);
  try { rmSync(PROFILE, { recursive: true, force: true }); } catch {}
  try { rmSync(MINT, { force: true }); } catch {}
});
process.on('SIGINT', () => process.exit(130));
// A cancelled CI job or a timeout wrapper sends SIGTERM: exit through the handler above too, so the app,
// headless Chrome and its .cache profile go with it (Ctrl-C alone did before).
process.on('SIGTERM', () => process.exit(143));

// A live CDP socket can leave an operation pending forever, even inside until(). End the
// run through its exit handler so a retry or an optional probe cannot swallow this failure.
async function withPageDeadline(action, run) {
  const where = wanted ? `${wanted} · ${action}` : action, began = Date.now();
  const stalled = (ms, line) => {
    pageTimedOut = true;
    writeSync(2, `Behaviour: ${line} (${where})\n`);
    if (opt('stall') && wanted === null) noteStall(opt('stall'), { action, ms, stderrFile: CHROME_STDERR });
    process.exit(1);
  };
  const timer = setTimeout(() => stalled(pageMs, `page deadline exceeded after ${pageMs} ms`), pageMs);
  try { return await run(); }
  catch (e) {
    // The client has shorter limits of its own (oracle/cdp.mjs). Before anything has run, one of them is the same stall.
    if (opt('stall') && wanted === null && (e.cause?.name === 'TimeoutError' || /^timed out (connecting|waiting) /.test(e.message))) stalled(Date.now() - began, e.message);
    throw e;
  }
  finally { clearTimeout(timer); }
}

// A stand-in Barkpark for the live page (/): it answers what loadChat asks (the computers, the
// sessions, the per-account prefs that hold the bots) and keeps every write, so the rules can count them.
// stub.sessions is every session Barkpark holds; its list answers fewer (below). stub.fail makes one
// pref call fail: 'GET barkbot.bots' → 500; stub.failShow (session id, or '*' for every one → status) makes a session's own read fail. stub.to is the session each message or answer went to.
const stub = { turns: new Map(), tokenId: 'tok-ours', failToken: 0, tokenReads: 0, failHosts: false, holdHosts: null, hostReads: 0, bodies: [], quiet: false, quietOpened: [], quietBytes: new Map(), noFolders: false, unsupported: false, prefs: new Map(), reads: 0, writes: [], opened: [], other: [], hosts: [], sessions: [], answers: [], choices: [], streams: [], rows: [], rowsBy: new Map(), fleet: null, stateBy: new Map(), fleets: [], fleetOpens: 0, refuseFleet: 0, fleetRefused: 0, jsonFleet: 0, fleetJsoned: 0, uploads: [], sent: [], pictures: new Map(), refused: [], noFiles: false, createDelay: 0, holdSend: false, heldSends: [], holdAnswer: false, heldAnswers: [], idem: new Map(), keyed: [], replays: 0, inUse: 0, reuseNext: false, holdTake: false, holdDrop: false, holdUpload: false, heldUploads: [], failUpload: 0, uploadFailures: 0, slowNew: false, slow: new Set(), readDelay: 0, failCreate: false, failSend: false, failedSends: [], dropAnswer: false, failApproval: 0, afterTake: null, deafNew: false, deaf: new Set(), refuseStreams: 0, streamRefusals: 0, holdHeaders: 0, headersHeld: 0, fail: new Map(), failShow: new Map(), hangPut: null, hung: [], readAs: new Map(), slowReads: 0, slowLists: 0, dropPatch: null, failAfterPatch: null, latePatch: null, holdShow: new Set(), heldShows: [], htmlShow: new Map(), shown: [], fullReads: [], rowReads: [], made: [], to: [], readKeys: [] };
// What Barkpark writes as created_by for a session this token makes (`madeBy` names another).
const OURS = `api_token:${stub.tokenId}`;
// The stand-in's side of a conversation's event stream: say an event to every open page.
const say = (kind, more = {}) => stub.streams.forEach((res) => res.write(`event: runtime\ndata: ${JSON.stringify({ kind, ...more })}\n\n`));
// The fleet stream's side: one session's state flips, said to every open fleet stream (Barkpark's `event: state`).
const flip = (sid, state) => { stub.stateBy.set(sid, state); stub.fleets.forEach((res) => res.write(`event: state\ndata: ${JSON.stringify({ session_id: sid, agent_state: state })}\n\n`)); };
// `stub.turns` (a session's id → {ran, without, busy}): a bot whose turns a rule plays itself. A message that comes while one runs
// gets no turn of its own (`without`, said as run-failure.ts NO_TURN), and the turn that runs goes on. `ends(sid)` ends that.
const takesTurn = (sid, words) => {
  const one = stub.turns.get(sid);
  if (!one) return;
  setTimeout(() => {
    if (one.busy) { one.without.push(words); say('error', { native: { kind: 'terminal', terminal_state: 'error', error: { message: NO_TURN } } }); return flip(sid, 'unknown'); }
    one.busy = true; one.ran.push(words);
    flip(sid, 'working'); say('turn_started');
  }, 150);
};
const ends = (sid) => { say('turn_completed'); flip(sid, 'idle'); setTimeout(() => (stub.turns.get(sid).busy = false), 700); };
// Any other bot answers in a moment, with no words: its turn is heard just before the 202, so no rule that acts on the message
// is in the middle of it. Without it the page thinks for half a minute that the bot is about to begin, and Enter sends nothing.
const quickTurn = (sid) => { if (!stub.turns.has(sid)) for (const kind of ['turn_started', 'turn_completed']) stub.streams.forEach((res) => res.sid === sid && res.write(`event: runtime\ndata: ${JSON.stringify({ kind })}\n\n`)); };
// Per-account prefs, as Barkpark's (docs/contracts/user-prefs.md): GET, PUT, and PATCH add/remove on a list.
const PREFS = '/w/default/p/default/v1/prefs/production/';
// The bot store's writes, from stub.writes: a bot key's PUTs, the list's adds, and the legacy key.
const botPuts = () => stub.writes.filter((w) => w.method === 'PUT' && w.key.startsWith('barkbot.bot.'));
// The name a write to a bot's record writes, whole (PUT) or as one field (PATCH set), else undefined.
const nameIn = (w) => (!w.key.startsWith('barkbot.bot.') ? undefined : w.method === 'PUT' ? w.body?.value?.name : w.method === 'PATCH' && w.body?.op === 'set' && w.body?.field === 'name' ? w.body.item : undefined);
const listAdds = () => stub.writes.filter((w) => w.method === 'PATCH' && w.key === 'barkbot.bots' && w.body.op === 'add');
const legacyWrites = () => stub.writes.filter((w) => w.key === 'barkbot.bot');
// As Barkpark's sidebar shape (chat_controller.ex sidebar_json): the list carries no bot_folder.
const listed = () => stub.sessions.filter((x) => !x.archived_at).sort((a, b) => (b.last_active_at ?? b.inserted_at).localeCompare(a.last_active_at ?? a.inserted_at)).slice(0, 50).map(({ archived_at, bot_folder, ...x }) => x);
const freshStore = (legacy = null) => { stub.prefs.clear(); if (legacy) stub.prefs.set('barkbot.bot', legacy); };
const STUB_PORT = await freePort();
let madeN = 0; // every conversation the stand-in makes gets its own id for the whole run, as in Barkpark
// The latest calls that failed, for a check that finds the page gone (name(), below): the page's own and the app's to the
// stand-in. Method, path and status only: no query, no headers, no content. The log is open to all, so a part of a path
// that is not one of these words (an id, a key, a file's name) reads as *.
const failedCalls = [];
const KNOWN = new Set(['', 'api', 'chat', 'events', 'attachments', 'version', 'gate', 'gate-b', 'v1', 'auth', 'token', 'sessions', 'messages', 'answer', 'approval', 'w', 'p', 'default', 'prefs', 'production', '_serverFn']);
const shape = (path) => path.split('?')[0].split('/').slice(0, 10).map((part) => (KNOWN.has(part) ? part : '*')).join('/');
const callFailed = (who, method, path, status) => { failedCalls.push({ at: Date.now(), call: `${who} ${method} ${shape(path)} ${status}` }); if (failedCalls.length > 10) failedCalls.shift(); };
await new Promise((ok) => httpServer((req, res) => {
  res.on('finish', () => { if (res.statusCode >= 400) callFailed('app', req.method, req.url, res.statusCode); });
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    // `slowReads`: every JSON read (GET) answers, after that many ms (a slow but working Barkpark).
    const json = (code, v) => { const go = () => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(v)); }; return stub.slowReads && req.method === 'GET' ? void setTimeout(go, stub.slowReads) : go(); };
    if (req.url.startsWith(PREFS)) {
      const key = decodeURIComponent(req.url.slice(PREFS.length)); const got = () => json(200, { key, dataset: 'production', value: stub.prefs.get(key) ?? null });
      const failing = stub.fail.get(`${req.method} ${key}`);
      // `readAs` (key → how) answers one key's read oddly: 'hang' never answers (BarkBot's 8 s read
      // bound calls it off); 'otherKey' / 'otherDataset' answer 200 value:null for another key or
      // dataset; 'empty' answers 200 {} (no prefs answer at all). Hung reads go to stub.hung.
      const readAs = req.method === 'GET' ? stub.readAs.get(key) : undefined;
      if (readAs) { stub.reads++; stub.readKeys.push(key); }
      if (readAs === 'hang') return void stub.hung.push(res);
      if (readAs === 'otherKey') return json(200, { key: 'barkbot.other', dataset: 'production', value: null });
      if (readAs === 'otherDataset') return json(200, { key, dataset: 'staging', value: null });
      if (readAs === 'empty') return json(200, {});
      if (req.method === 'GET') {
        stub.reads++; stub.readKeys.push(key); const answer = () => (failing ? json(failing, { error: { code: 'internal', message: 'the stand-in fails this read' } }) : got());
        // Fail just the held preference read, after the rule has typed into the mounted page.
        const paused = stub.pauseRead;
        if (paused?.key === key && !paused.release && (!paused.when || paused.when())) {
          paused.pass = answer; // cmd-switch can let this same read succeed after a particular key
          paused.release = () => json(500, { error: { code: 'internal', message: 'the stand-in fails this refresh' } });
          return;
        }
        // `readBarrier` {key, n, ms}: the first n reads of `key` wait for each other, then all answer
        // at once, so n loads each read it before any of them writes it. After `ms` with fewer than
        // n, the waiting ones answer (`timedOut`). Later reads of it answer as usual.
        const r = stub.readBarrier;
        if (r?.key === key && r.held.length < r.n) {
          r.held.push(answer);
          if (r.held.length === r.n) { clearTimeout(r.timer); r.held.forEach((a) => a()); }
          else if (r.held.length === 1) r.timer = setTimeout(() => { r.timedOut = true; r.n = r.held.length; r.held.forEach((a) => a()); }, r.ms);
          return;
        }
        return stub.readDelay ? setTimeout(answer, stub.readDelay) : answer();
      }
      const b = body ? JSON.parse(body) : {}; stub.writes.push({ method: req.method, key, body: b, failed: !!failing, inm: req.headers['if-none-match'] ?? null });
      if (failing) return json(failing, { error: { code: 'internal', message: 'the stand-in fails this write' } });
      // A record write: a whole-record PUT, or a PATCH set of one top-level field (Barkpark's row-locked
      // op, docs/contracts/user-prefs.md: a missing key is created with that one field; item null is 422).
      const isSet = req.method === 'PATCH' && b.op === 'set';
      if (isSet && (typeof b.field !== 'string' || !b.field || b.item === undefined || b.item === null)) return json(422, { error: { code: 'bad_request', message: 'set needs a field and a non-null item' } });
      const record = req.method === 'PUT' || isSet;
      const land = () => { if (req.method === 'PUT') stub.prefs.set(key, b.value); else stub.prefs.set(key, { ...(stub.prefs.get(key) ?? {}), [b.field]: b.item }); };
      // Whether this write changes `field` of the record as it is now.
      const changes = (field) => JSON.stringify(req.method === 'PUT' ? b.value?.[field] : b.field === field ? b.item : stub.prefs.get(key)?.[field]) !== JSON.stringify(stub.prefs.get(key)?.[field]);
      // `holdPut` {key, field, max}: the first record write to `key` that changes `field` waits
      // until another write to `key` has landed (or `max` ms), then lands after it: two writers that
      // each read the record before either wrote.
      // `hangPut`: every record write to that key is taken and never answered, and never lands
      // (a Barkpark that hangs on the write). Released by destroying stub.hung at the end of the rule.
      // `lateWrite` {key, field, ms}: the first record write to `key` that changes `field` is taken and
      // never answered, and Barkpark applies it `ms` later (a commit stuck behind a slow database).
      // `goneBeforeWrite`: the record at that key is removed just before the first record write to it
      // lands (removed after the writer read it).
      if (record && stub.hangPut === key) return void stub.hung.push(res);
      const lw = stub.lateWrite;
      if (record && lw?.key === key && !lw.taken && changes(lw.field)) { lw.taken = true; stub.hung.push(res); return void setTimeout(() => { land(); lw.landed = true; }, lw.ms); }
      // `failHeld` {key, field}: the first record write to `key` that changes `field` is taken and never
      // lands; `failHeld.fail()` then answers it 500 (a write that fails late, after a later one landed).
      const fh = stub.failHeld;
      if (record && fh?.key === key && !fh.fail && changes(fh.field)) { fh.fail = () => json(500, { error: { code: 'internal', message: 'the stand-in fails this held write' } }); return; }
      if (record && stub.goneBeforeWrite === key) { stub.goneBeforeWrite = null; stub.prefs.delete(key); }
      // `madeBeforePut` {key, value}: another writer makes that record just before a PUT to it lands.
      // If-None-Match: * (user-prefs.md): a PUT writes only an unset key, else 412 and nothing written.
      if (req.method === 'PUT' && stub.madeBeforePut?.key === key) { stub.prefs.set(key, stub.madeBeforePut.value); stub.madeBeforePut = null; }
      if (req.method === 'PUT' && req.headers['if-none-match'] === '*' && stub.prefs.has(key)) return json(412, { error: { code: 'precondition_failed', message: 'the key already holds a value; If-None-Match: * creates only an unset key' } });
      // `dropPut` 'after' | 'before': the next bot-record PUT's answer is lost (the socket drops), after it lands or before.
      if (req.method === 'PUT' && stub.dropPut && key.startsWith('barkbot.bot.')) { const when = stub.dropPut; stub.dropPut = null; if (when === 'after') stub.prefs.set(key, b.value); return void req.socket.destroy(); }
      const h = stub.holdPut;
      if (record && h?.key === key) {
        if (!h.pending && !h.done && changes(h.field)) {
          h.pending = () => { h.pending = null; h.done = true; clearTimeout(h.timer); land(); got(); };
          h.timer = setTimeout(() => h.pending?.(), h.max); return;
        }
        land(); got(); h.pending?.(); return;
      }
      // `slowSet` {key, field, ms}: the first set of `field` at `key` lands and is answered `ms` later
      // (a slow first save); a set sent meanwhile, not waiting for it, lands first and is written over.
      const ss = stub.slowSet;
      if (isSet && ss?.key === key && !ss.taken && b.field === ss.field) { ss.taken = true; return void setTimeout(() => { land(); ss.landed = true; got(); }, ss.ms); }
      // A set is held by `createDelay` as a PUT is (both are record writes).
      if (isSet) { land(); return stub.createDelay ? setTimeout(got, stub.createDelay) : got(); }
      if (req.method === 'PUT') { stub.prefs.set(key, b.value); return stub.createDelay ? setTimeout(got, stub.createDelay) : got(); }
      if (req.method === 'DELETE') { stub.prefs.delete(key); return got(); }
      if (req.method === 'PATCH') {
        if (!['add', 'remove'].includes(b.op)) return json(422, { error: { code: 'bad_request', message: 'unknown op' } });
        const apply = () => {
          const v = { ...(stub.prefs.get(key) ?? {}) }; const list = Array.isArray(v[b.field]) ? v[b.field] : [];
          v[b.field] = b.op === 'add' ? (list.includes(b.item) ? list : [...list, b.item]) : list.filter((x) => x !== b.item);
          stub.prefs.set(key, v);
        };
        // `latePatch` {key, ms}: the answer is lost at once (the socket drops), and Barkpark applies
        // the list op `ms` later (a commit that waited on the row lock or a slow database).
        if (stub.latePatch?.key === key) { setTimeout(apply, stub.latePatch.ms); return void req.socket.destroy(); }
        apply();
        // `dropPatch`: Barkpark applies the list op, then the answer is lost (the socket drops).
        // `failAfterPatch` ('GET <key>' → status): from then on that read fails too.
        if (stub.dropPatch === key) { if (stub.failAfterPatch) stub.fail.set(...stub.failAfterPatch); return void req.socket.destroy(); }
        return got();
      }
    }
    // `failHosts`: the list fails (500 for true, or the supplied status); `holdHosts` gates its response.
    // `hostReads` counts the reads. `slowLists`: the computers and the
    // conversations lists each answer that many ms late (every other read answers at once).
    if (req.url.startsWith('/w/default/v1/chat-hosts')) {
      stub.hostReads++;
      const answer = () => {
        if (stub.failHosts) return json(stub.failHosts === true ? 500 : stub.failHosts, { error: { code: 'internal', message: 'the stand-in fails this read' } });
        if (stub.malformedHosts) return json(200, {});
        return stub.slowLists ? void setTimeout(() => json(200, { hosts: stub.hosts }), stub.slowLists) : json(200, { hosts: stub.hosts });
      };
      return stub.holdHosts ? void stub.holdHosts.then(answer) : answer();
    }
    // As Barkpark (studio_chat.ex list_sessions): the list leaves out archived sessions and holds
    // only the 50 most recently active. A session's own read answers any session the admin token
    // can see, archived too, and 404 for an unknown id; it always carries bot_folder, null when none,
    // and created_by (chat_controller.ex full_session_json): ours unless the case names another.
    // Who the token is (auth_controller.ex token): its id is what a session's created_by names,
    // "api_token:<id>" (preview_links.ex actor_ref). `failToken`: that many reads answer 500.
    if (req.url === '/v1/auth/token' && req.method === 'GET') { stub.tokenReads++; if (stub.failToken > 0) { stub.failToken--; return json(500, { error: { code: 'internal', message: 'the stand-in fails this read' } }); } return json(200, { id: stub.tokenId, name: 'stand-in', kind: 'personal', permissions: ['admin'] }); }
    if (req.url === '/v1/chat/sessions' && req.method === 'GET') return stub.slowLists ? void setTimeout(() => json(200, { sessions: listed() }), stub.slowLists) : json(200, { sessions: listed() });
    if (/^\/v1\/chat\/sessions\/[^/?]+(\?.*)?$/.test(req.url) && req.method === 'GET') {
      const id = decodeURIComponent(req.url.split('?')[0].split('/')[4]); stub.shown.push(id); const asked = new URL(req.url, 'http://stand-in').searchParams.get('since'); if (asked === '0') stub.fullReads.push(id); if (asked !== null && asked.length < 16) stub.rowReads.push({ id, since: Number(asked) }); const x = stub.sessions.find((y) => y.id === id);
      // A read of every row (?since=0) goes to stub.fullReads too; any read that asks for rows (a
      // ?since= below NO_MESSAGES: a preview card's last message) goes to stub.rowReads with its since.
      // A rows:<id> fault applies only to a row read, leaving the separate ownership check intact.
      const readKey = asked !== null && asked.length < 16 ? `rows:${id}` : id;
      // `holdShow`: a read of that session that Barkpark never answers (released by destroying it).
      if (stub.holdShow.has(readKey) || stub.holdShow.has(id)) return void stub.heldShows.push(res);
      const failRead = stub.failShow.get(readKey) ?? stub.failShow.get(id) ?? stub.failShow.get('*');
      if (failRead !== undefined) return json(failRead, { error: { code: 'internal', message: 'the stand-in fails this read' } });
      // `htmlShow` (session id → status): a gateway in front of Barkpark answers its own HTML page, not JSON.
      const htmlRead = stub.htmlShow.get(readKey) ?? stub.htmlShow.get(id);
      if (htmlRead !== undefined) { res.writeHead(htmlRead, { 'content-type': 'text/html' }); return res.end(`<html><body><h1>${htmlRead}</h1><p>nginx</p></body></html>`); }
      // Its stored rows after ?since= (rowsBy): none for no since or one past every row (NO_MESSAGES).
      const since = Number(new URL(req.url, 'http://stand-in').searchParams.get('since') ?? NaN);
      return x ? json(200, { archived_at: null, bot_folder: null, created_by: OURS, ...x, messages: (stub.rowsBy.get(id) ?? []).filter((r) => r.seq > since) }) : json(404, { error: { code: 'not_found', message: 'chat session not found' } });
    }
    // The model a message chooses first (server/model.ts), as Barkpark: the whole session, with the choice it now holds.
    if (/^\/v1\/chat\/sessions\/[^/?]+$/.test(req.url) && req.method === 'PATCH') {
      const id = decodeURIComponent(req.url.split('/')[4]), x = stub.sessions.find((s) => s.id === id);
      return json(200, { bot_folder: null, created_by: OURS, ...x, id, model_choice: JSON.parse(body).model_choice, messages: [] });
    }
    // A new conversation on a computer, as Barkpark. `createDelay` holds the answer (Create's Creating…).
    if (req.url === '/v1/chat/sessions' && req.method === 'POST') {
      // `failCreate`: Barkpark cannot make the conversation (after the same hold).
      if (stub.failCreate) {
        const refuse = () => json(500, { error: { code: 'internal_error', message: 'the stand-in could not make it' } });
        return typeof stub.failCreate === 'function' ? stub.failCreate(refuse) : setTimeout(refuse, stub.createDelay);
      }
      const b = JSON.parse(body); const x = { id: `00000000-0000-4000-8000-${String(900000000000 + madeN++)}`, execution_target: b.execution_target, execution_host_id: b.execution_host_id, inserted_at: new Date().toISOString(), status: 'active', created_by: stub.madeBy ?? OURS };
      x.bot_folder = b.bot_folder ?? null; stub.bodies.push({ id: x.id, body: b }); stub.made.push(x.id); stub.sessions.push(x); if (stub.deafNew) stub.deaf.add(x.id); if (stub.slowNew) stub.slow.add(x.id); return setTimeout(() => json(201, stub.malformedCreate ? {} : x), stub.createDelay);
    }
    if (/^\/v1\/chat\/sessions\/[^/]+\/events$/.test(req.url) || req.url === '/v1/chat/events') {
      // `deafNew`: a conversation made meanwhile never opens its stream (Barkpark refuses it).
      if (stub.deaf.has(req.url.split('/')[4])) { res.writeHead(503, { 'content-type': 'text/plain' }); return res.end('unavailable'); }
      // `refuseFleet`: that many fleet connects are answered 404 (the route passes the status on).
      if (req.url === '/v1/chat/events' && stub.refuseFleet > 0) { stub.refuseFleet--; stub.fleetRefused++; return json(404, { error: { code: 'not_found', message: 'the stand-in refused the fleet stream' } }); }
      // `jsonFleet`: that many fleet connects are answered 200 with a JSON body, not an event stream, counted in fleetJsoned.
      if (req.url === '/v1/chat/events' && stub.jsonFleet > 0) { stub.jsonFleet--; stub.fleetJsoned++; return json(200, { error: { code: 'internal', message: 'the stand-in sent JSON for the fleet stream' } }); }
      // `refuseStreams`: that many connects to a conversation's stream are refused (404, or `refuseStatus`), counted in streamRefusals.
      if (req.url !== '/v1/chat/events' && stub.refuseStreams > 0) { stub.refuseStreams--; stub.streamRefusals++; return json(stub.refuseStatus ?? 404, { error: { code: 'not_found', message: 'chat session not found', request_id: 'req-stand-in' } }); }
      // `slowNew`: a conversation made meanwhile opens its stream only when the rule takes its id out of stub.slow.
      const go = () => {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
        // `quiet`: as Barkpark on a conversation with no rows, a session's stream sends its headers and no
        // body: no ': open', no rows. stub.quietBytes counts every body byte written to it until its first message comes.
        const quiet = stub.quiet && req.url !== '/v1/chat/events';
        if (quiet) {
          const sid = req.url.split('/')[4], write = res.write.bind(res);
          res.flushHeaders(); stub.quietOpened.push(sid); stub.quietBytes.set(sid, 0);
          res.write = (chunk, ...rest) => { if (!stub.to.includes(sid)) stub.quietBytes.set(sid, stub.quietBytes.get(sid) + Buffer.byteLength(chunk)); return write(chunk, ...rest); };
        } else res.write(': open\n\n');
        // As Barkpark: the stored rows first (a fresh page asks from 0), and the fleet's snapshot.
        if (req.url === '/v1/chat/events') {
          stub.fleetOpens++; stub.fleets.push(res); res.on('close', () => stub.fleets.splice(stub.fleets.indexOf(res), 1));
          if (stub.fleet) res.write(`event: snapshot\ndata: ${JSON.stringify({ sessions: stub.sessions.map((x) => ({ session_id: x.id, agent_state: stub.stateBy.get(x.id) ?? stub.fleet, ts: null, title: x.title ?? null })) })}\n\n`);
        }
        else if (!quiet && req.headers['last-event-id'] !== undefined) (stub.rowsBy.get(req.url.split('/')[4]) ?? stub.rows).forEach((r) => res.write(`id: ${r.seq}\nevent: message\ndata: ${JSON.stringify(r)}\n\n`));
        if (req.url !== '/v1/chat/events') { stub.opened.push(req.url.split('/')[4]); (stub.lastIds ??= []).push(req.headers['last-event-id'] ?? null); res.sid = req.url.split('/')[4]; stub.streams.push(res); res.on('close', () => stub.streams.splice(stub.streams.indexOf(res), 1)); }
      };
      const sid = req.url.split('/')[4];
      // `holdHeaders`: that many connects to a conversation's stream send their headers only 10 s late, counted in headersHeld.
      if (req.url !== '/v1/chat/events' && stub.holdHeaders > 0) { stub.holdHeaders--; stub.headersHeld++; const t = setTimeout(go, stub.holdMs ?? 10000); res.on('close', () => clearTimeout(t)); return; }
      if (stub.slow.has(sid)) { const t = setInterval(() => { if (!stub.slow.has(sid)) { clearInterval(t); go(); } }, 50); res.on('close', () => clearInterval(t)); return; }
      return go();
    }
    // Pictures and files, as Barkpark: an upload's type is read from its bytes (png, PDF, UTF-8 text;
    // anything else is a 400 and is not stored) and it answers the sha256 of its bytes; a message
    // names an attachment by {id, name} or a picture by id alone. A computer that cannot take files: 422.
    if (/^\/v1\/chat\/sessions\/[^/]+\/attachments$/.test(req.url) && req.method === 'POST') {
      // `holdUpload`: the upload is taken and answered only when the rule lets it (heldUploads).
      const take = () => {
        const { data } = JSON.parse(body); const bytes = Buffer.from(data, 'base64'); const id = createHash('sha256').update(bytes).digest('hex');
        const media_type = bytes[0] === 0x89 && bytes.subarray(1, 4).toString() === 'PNG' ? 'image/png' : bytes.subarray(0, 5).toString() === '%PDF-' ? 'application/pdf' : bytes.length && !bytes.includes(0) && Buffer.from(bytes.toString('utf8'), 'utf8').equals(bytes) ? 'text/plain' : null;
        if (!media_type) { stub.refused.push({ upload: id }); return json(400, { error: { code: 'invalid_request', message: 'attachment must be UTF-8 text, a PDF, or one of: image/png, image/jpeg, image/gif, image/webp' } }); }
        stub.uploads.push(id); stub.pictures.set(`${req.url.split('/')[4]}/${id}`, { data, media_type }); return json(201, { attachment: { id, media_type, byte_size: bytes.length, url: `/v1/chat/sessions/x/attachments/${id}` } });
      };
      // `failUpload`: that many uploads answer a gateway's 502 (counted in uploadFailures), nothing stored.
      if (stub.failUpload > 0) { stub.failUpload--; stub.uploadFailures++; res.writeHead(502, { 'content-type': 'text/plain' }); return void res.end('Bad Gateway'); }
      if (stub.malformedUpload) return json(201, {});
      if (stub.holdUpload) { stub.heldUploads.push(take); return; }
      return take();
    }
    // A read is scoped as Barkpark's (<session>/<sha256>): an id stored in another conversation is a 404.
    // It answers the type sniffed at the upload, as Barkpark does.
    if (/^\/v1\/chat\/sessions\/[^/]+\/attachments\/[0-9a-f]{64}$/.test(req.url) && req.method === 'GET') {
      const [, , , , session, , id] = req.url.split('/');
      const file = stub.pictures.get(`${session}/${id}`);
      if (file?.status) return json(file.status, { error: { code: 'internal_error', message: 'Barkpark failed' } });
      if (!file) return json(404, { error: { code: 'not_found', message: 'chat attachment not found' } });
      const answer = () => json(200, { attachment: { id, media_type: file.media_type, byte_size: Buffer.from(file.data, 'base64').length, data: file.data } });
      return file.wait ? file.wait().then(answer) : answer();
    }
    if (/^\/v1\/chat\/sessions\/[^/]+\/messages(\?.*)?$/.test(req.url) && req.method === 'POST') {
      const m = JSON.parse(body);
      // Idempotency-Key as Barkpark answers it (PR #26689, plugs/idempotency.ex, bind_request: true):
      // one key per path (one token here), bound to the query string and body together (keys sorted).
      // The same request again: the first answer again, `Idempotency-Replay: true`, nothing runs. Another
      // request: 422 idempotency_key_reused, whatever the first's state. While the first is still being
      // answered: 409 idempotency_key_in_use. A 5xx, or no answer at all, is not remembered.
      const ikey = req.headers['idempotency-key'];
      stub.askedAt = Date.now();
      stub.keyed.push({ key: ikey ?? null, content: m.content, to: req.url.split('/')[4] });
      // `tooMany`: Barkpark refuses before it looks at the message's key (429, plugs/rate_limit.ex).
      if (stub.tooMany) { stub.failedSends.push(m); return json(429, { error: { code: 'rate_limited', message: 'Too many requests' } }); }
      let idem = null;
      if (ikey) {
        const canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v);
        const bound = createHash('sha256').update(JSON.stringify(canon({ ...Object.fromEntries(new URLSearchParams(req.url.split('?')[1] ?? '')), ...m }))).digest('hex');
        const k = `${req.url.split('?')[0]}|${ikey}`, was = stub.idem.get(k);
        // `reuseNext`: this key was first used for another request (the stand-in says so once).
        if (stub.reuseNext) { stub.reuseNext = false; stub.idem.set(k, { bound: 'another request', state: 'done', status: 202, body: '{"accepted":true}' }); return json(422, { error: { code: 'idempotency_key_reused', message: 'this Idempotency-Key was used for a different request' } }); }
        if (was && was.bound !== bound) return json(422, { error: { code: 'idempotency_key_reused', message: 'this Idempotency-Key was used for a different request' } });
        if (was?.state === 'pending') { stub.inUse++; return json(409, { error: { code: 'idempotency_key_in_use', message: 'a request with this Idempotency-Key is still being answered' } }); }
        if (was) { stub.replays++; res.writeHead(was.status, { 'content-type': 'application/json', 'idempotency-replay': 'true' }); return res.end(was.body); }
        idem = { bound, state: 'pending' }; stub.idem.set(k, idem);
        const end = res.end.bind(res);
        res.end = (b) => { if (idem.state === 'pending') { if (res.statusCode < 500) Object.assign(idem, { state: 'done', status: res.statusCode, body: b ?? '' }); else stub.idem.delete(k); } return end(b); };
        res.once('close', () => { if (idem.state === 'pending') stub.idem.delete(k); });
      }
      // Barkpark looks at the ids before anything else of a message: one named twice is a 400 (chat_user_turn.ex validate_ids).
      const ids = (m.attachments ?? []).map((a) => (typeof a === 'string' ? a : a.id));
      if (new Set(ids).size < ids.length) { stub.refused.push({ repeated: m }); return json(400, { error: { code: 'invalid_request', message: 'attachments must not repeat an id' } }); }
      // Barkpark's own answer was 202 though the caller never got it (lost on the way, or a gateway's).
      const tookIt = () => idem && Object.assign(idem, { state: 'done', status: 202, body: '{"accepted":true}' });
      // `holdTake`: Barkpark takes the message (its turn goes) and answers 202 only when the rule lets it.
      if (stub.holdTake) { stub.sent.push(m); stub.to.push(req.url.split('/')[4]); stub.heldSends.push(() => (quickTurn(req.url.split('/')[4]), json(202, { accepted: true }))); return; }
      // `holdDrop` (rev63's probe): Barkpark takes it (202, remembered), and the answer is lost when the rule lets go.
      if (stub.holdDrop) { stub.sent.push(m); stub.to.push(req.url.split('/')[4]); tookIt(); stub.heldSends.push(() => req.socket.destroy()); return; }
      // `holdSend`: Barkpark takes the message and does not answer until the rule lets it: 503 then,
      // or, when let go with `true`, it goes (202).
      if (stub.holdSend) { stub.heldSends.push((ok) => (ok ? (quickTurn(req.url.split('/')[4]), stub.sent.push(m), stub.to.push(req.url.split('/')[4]), json(202, { accepted: true })) : json(503, { error: { code: 'unavailable', message: 'the stand-in gave up' } }))); return; }
      // `dropAnswer`: Barkpark takes the message, then the answer is lost (the socket drops).
      if (stub.dropAnswer) { stub.sent.push(m); stub.to.push(req.url.split('/')[4]); tookIt(); return void req.socket.destroy(); }
      // `afterTake` {status, body}: Barkpark takes the message, then answers that (a 500 from storing the
      // user's turn after it went, chat_controller.ex create_message; a gateway's empty 502). `when`: not before that is done.
      if (stub.afterTake) { const { status, body: b, when } = stub.afterTake; if (!b) tookIt(); stub.sent.push(m); stub.to.push(req.url.split('/')[4]); const say = () => { res.writeHead(status, b ? { 'content-type': 'application/json' } : {}); res.end(b ? JSON.stringify(b) : ''); }; return when ? void when.then(say) : say(); }
      // `failSend`: Barkpark refuses before the turn goes (503 runtime_unavailable): nothing is sent.
      if (stub.failSend) { stub.failedSends.push(m); stub.onMessageAnswer?.(); return json(503, { error: { code: 'runtime_unavailable', message: 'the stand-in could not take it' } }); }
      // The same 422 for any unsupported session and for a folder on a host without bot_folders.
      if (stub.unsupported || (stub.noFolders && stub.sessions.find((x) => x.id === req.url.split('/')[4])?.bot_folder)) {
        if (!stub.unsupported && stub.failRefusedFolderRead) stub.failShow.set(req.url.split('/')[4], 503);
        stub.refused.push(stub.unsupported ? { unsupported: m } : { folder: m });
        const answer = () => json(422, { error: { code: 'chat_unsupported', message: "chat is not supported for this session's provider or operation" } });
        return stub.holdUnsupported ? void stub.holdUnsupported.then(answer) : answer();
      }
      if (stub.noFiles && (m.attachments ?? []).some((a) => typeof a === 'object' && !stub.pictures.get(`${req.url.split('/')[4]}/${a.id}`)?.media_type.startsWith('image/'))) { stub.refused.push({ message: m }); return json(422, { error: { code: 'host_cannot_receive_attachments', message: "this session's chat host cannot receive attachments of this type — update barkpark-chat-host, or send the text alone" } }); }
      stub.sent.push(m); stub.to.push(req.url.split('/')[4]); quickTurn(req.url.split('/')[4]); takesTurn(req.url.split('/')[4], m.content); stub.onMessageAnswer?.(); return json(202, { accepted: true });
    }
    if (/^\/v1\/chat\/sessions\/[^/]+\/answer$/.test(req.url) && req.method === 'POST') { stub.choices.push(JSON.parse(body)); stub.to.push(req.url.split('/')[4]); const done = () => { res.writeHead(204); res.end(); }; if (stub.holdAnswer) return void stub.heldAnswers.push(done); return done(); }
    // `failApproval`: the answer to an ask gets that status (502 a gateway's, with no Barkpark envelope).
    if (/^\/v1\/chat\/sessions\/[^/]+\/approval$/.test(req.url) && req.method === 'POST' && stub.failApproval) { const st = stub.failApproval; res.writeHead(st, st < 500 ? { 'content-type': 'application/json' } : {}); return void res.end(st < 500 ? JSON.stringify({ error: { code: 'approval_not_pending', message: 'That ask is no longer waiting' } }) : 'Bad Gateway'); }
    if (/^\/v1\/chat\/sessions\/[^/]+\/approval$/.test(req.url) && req.method === 'POST') { stub.answers.push(JSON.parse(body)); stub.to.push(req.url.split('/')[4]); res.writeHead(204); return res.end(); }
    stub.other.push(`${req.method} ${req.url}`);
    json(404, { error: { code: 'not_found', message: 'not in the stand-in' } });
  });
}).listen(STUB_PORT, '127.0.0.1', ok));

let base = opt('url');
if (!base) {
  base = `http://localhost:${APP_PORT}`;
  const env = { ...process.env, BARKPARK_URL: `http://127.0.0.1:${STUB_PORT}`, BARKPARK_TOKEN: 'stand-in', BARKPARK_WORKSPACE: 'default', BARKPARK_PROJECT: 'default', BARKPARK_DATASET: 'production', BARKBOT_NAME: 'BarkBot', BARKBOT_TEST_MINT_FILE: MINT, BARKBOT_VERSION: PINNED_VERSION, BARKBOT_HOST_NAME: 'BarkBot Mac' };
  kids.push(startTestApp(APP_PORT, { env, barkpark: {}, detached: ownProcessGroup, stdio: 'ignore' }));
  await until(async () => (await fetch(base)).status > 0, 90000, `the app on ${base}`);
}
mkdirSync(PROFILE, { recursive: true });
// At 2x, as the oracle's screen: on a 1x screen Chrome snaps a 0.5 px border to 1 px (cmd-hints.mjs).
start(CHROME, chromeArgs({ port: CHROME_PORT, profile: PROFILE }, '--window-size=1040,760', '--force-device-scale-factor=2', 'about:blank'),
  { stdio: ['ignore', 'ignore', openSync(CHROME_STDERR, 'w')] });
// Let the watchdog report and clean up a startup timeout.
await withPageDeadline('waiting for Chrome', () =>
  until(async () => (await fetch(`http://127.0.0.1:${CHROME_PORT}/json/version`)).ok, Infinity, 'Chrome'));
const chromeJson = (endpoint) => withPageDeadline(`GET /json/${endpoint}`, async () => {
  const response = await fetch(`http://127.0.0.1:${CHROME_PORT}/json/${endpoint}`);
  return response.json();
});
async function connect(target) {
  const connection = await withPageDeadline('connecting to Chrome', () => connectCDP(target, CHROME_PORT));
  browserConnections.add(connection);
  return {
    ...connection,
    send: (method, params) => withPageDeadline(method, () => connection.send(method, params)),
    evaluate: (fn, ...args) => withPageDeadline('Runtime.evaluate', () => connection.evaluate(fn, ...args)),
    close: () => { connection.close(); browserConnections.delete(connection); },
  };
}
const page = await connect();
const ev = (f, ...a) => page.evaluate(f, ...a);
// Only for that error, so no rule waits for it and none fails by it: a connection of its own (text-reader turns Network
// off on `page`), and one that does not come up is named in the error.
let callsSetup = 'pending';
if (!opt('url') && !has('prove-open')) void (async () => {
  const calls = await connectCDP(page.target, CHROME_PORT), asked = new Map();
  browserConnections.add(calls);
  calls.on('Network.requestWillBeSent', ({ requestId, request }) => {
    if (!/^https?:/.test(request.url)) return;
    asked.set(requestId, { method: request.method, path: new URL(request.url).pathname });
    if (asked.size > 500) asked.delete(asked.keys().next().value);
  });
  calls.on('Network.responseReceived', ({ requestId, response }) => { const a = asked.get(requestId); if (a && response.status >= 400) callFailed('page', a.method, a.path, response.status); });
  calls.on('Network.loadingFinished', ({ requestId }) => asked.delete(requestId));
  calls.on('Network.loadingFailed', ({ requestId, errorText, canceled }) => { const a = asked.get(requestId); asked.delete(requestId); if (a && !canceled) callFailed('page', a.method, a.path, errorText); });
  await calls.send('Network.enable');
  stub.openCalls = () => [...asked.values()].map((a) => `${a.method} ${shape(a.path)}`); // begun and not over, streams too
  callsSetup = 'enabled at startup';
})().catch(() => { callsSetup = 'setup failed'; });
// The panel's Notifications, Open work and Turns lie folded under More (Details.tsx): every page starts with it open, for
// the rules that press on them. Only panel-more's starts as a person's first time does.
const moreLine = await moreStartsOpen(page);

let failed = 0, ran = 0;
// A rule file's run is an attempt (retry, below): its failed checks are held until it is known whether a
// second run holds. A precondition that fails inside one ends that attempt, not the whole run.
let attempt = null;
let repeat = null; // under --passes: takes a rule's run instead of running it (below)
class Unmet extends Error {}
const flaky = [];
const check = (rule, ok, detail) => { ran++; if (!ok) { if (attempt) attempt.fails.push(rule); else { failed++; reds.add(wanted); } } console.log(`${ok ? '  ✓' : '  ✗'} ${rule}${ok ? '' : `  ${JSON.stringify(detail)}`}`); };
const precondition = (what, ok, detail) => { if (ok) return; if (attempt) throw new Unmet(`${what} ${JSON.stringify(detail)}`); console.error(`Behaviour: precondition failed, nothing measured: ${what} ${JSON.stringify(detail)}`); process.exit(1); };
// A rule file that loads its own page and fails (a check, a precondition or a throw), then holds when run
// once more in the same run, is FLAKY: said in the log and the job summary, written to the flaky list
// (--flaky <file>, default .cache/behaviour-flaky.json, kept by CI as the behaviour-flaky artifact for a
// task to drain), and not a red. This holds for gate-a on main too. A rule that fails twice, or whose
// second run checks less than its first, is a red: nothing that fails twice passes. Under --strict a rule for sending or
// keeping messages gets no second run: its first red is the red.
async function retry(run) {
  const id = wanted, tries = strict.has(id) ? 1 : 2;
  if (repeat) return repeat(id, run);
  let first = null;
  for (let n = 1; n <= tries; n++) {
    const ran0 = ran;
    attempt = { fails: [] };
    let thrown = null;
    try { await run(); } catch (e) { thrown = e; }
    const { fails } = attempt, checked = ran - ran0;
    attempt = null;
    // A second run holds only if it checked at least as much as the first: one that stops short is no pass.
    if (!thrown && !fails.length && (!first || checked >= first.checked)) {
      if (first) { flaky.push({ rule: id, failed: first }); console.log(`  ~ FLAKY ${id}: failed (${first.join('; ')}), then held on a second run`); }
      return;
    }
    if (n < tries) {
      first = thrown ? [`${thrown instanceof Unmet ? 'precondition' : 'threw'}: ${thrown.message}`.slice(0, 300)] : [...fails];
      first.checked = checked;
      ran = ran0;
      console.log(`  ↻ ${id}: ${first.length} failed; running it once more (${first.join('; ')})`);
      continue;
    }
    reds.add(id);
    if (tries === 1) console.log(`  ! ${id}: no second try for a rule about sending or keeping messages`);
    if (thrown instanceof Unmet) {
      // Its own red, with those it had before it stopped, never a skip: the run fails whatever comes after. A rule file loads
      // its own page, so the next ones can run. It may have stopped before it cleaned up: the window and the media are put
      // back here, and a red right after it may still be its doing.
      console.log(`  ✗ ${id}: precondition failed, nothing measured: ${thrown.message}`);
      ran++;
      failed += fails.length + 1;
      await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
      await page.send('Emulation.setEmulatedMedia', { media: '', features: [] }).catch(() => {});
      return;
    }
    if (thrown) throw thrown;
    if (!fails.length) { console.log(`  ✗ ${id}: its second run checked ${checked} of the first run's ${first.checked}`); failed++; return; }
    failed += fails.length;
  }
}

// Real input, as a person gives it.
if (opt('passes') !== null) {
  const rules = [];
  const one = async (run, id) => {
    wanted = id;
    stub.sawWait = null;
    const ran0 = ran, failed0 = failed, { fails } = (attempt = { fails: [] });
    try { await run(); } catch (e) {
      fails.push(`${e instanceof Unmet ? 'precondition' : 'threw'}: ${e.message}`.slice(0, 300));
      // It may have stopped before it cleaned up.
      stub.holdSend = false; stub.heldSends.splice(0).forEach((answer) => answer(false));
      await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
      await page.send('Emulation.setEmulatedMedia', { media: '', features: [] }).catch(() => {});
    }
    attempt = null;
    // A dialog left in the way is a red of its own, not one of the rule's checks (leftDialogs, below).
    if (failed > failed0) fails.push(`${failed - failed0} red outside its own checks: the ✗ line above says whose`);
    if (fails.length) reds.add(id);
    return { fails, checked: ran - ran0 };
  };
  // At the wait that ran out, or, where the red was another, as the rule left the page.
  const saw = async () => (stub.sawWait ? { atTheWait: stub.sawWait } : { afterTheRule: await hands({ ev, page, stub }).showing() });
  // The rules asked for come one by one, where they stand in the file. With the last of them here, the passes run and the run is over.
  repeat = async (id, run) => {
    rules.push({ id, run });
    if (rules.length < only.size) return;
    const { passes, reds: red } = await repeatRules({ rules, before: failed, passes: Number(opt('passes')), until: Number(opt('until') ?? Infinity), one, saw, write: (t) => { if (opt('tally')) writeFileSync(opt('tally'), JSON.stringify(t)); } });
    console.log(red.length ? `Behaviour: ${red.length} of ${passes * rules.length} rules fail` : `Behaviour: all ${passes * rules.length} rules hold`);
    ended = true;
    process.exit(red.length || !passes ? 1 : 0);
  };
}
const mouse = (type, x, y) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
const click = async (x, y) => { await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y); await wait(60); };
const KEYS = { Escape: [27, ''], Enter: [13, '\r'], Tab: [9, ''], Backspace: [8, ''], End: [35, ''], ArrowLeft: [37, ''], ArrowRight: [39, ''], ArrowDown: [40, ''], ArrowUp: [38, ''], Home: [36, ''] };
const key = async (k) => { const [vk, text] = KEYS[k]; await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: k, windowsVirtualKeyCode: vk, text }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: vk }); if (!has('prove-open')) await wait(30); };
const type = async (t) => { await page.send('Input.insertText', { text: t }); await wait(30); };
// The same, under a name the later text-file block (its own `type`) does not shadow: a rule run above that
// block that passes `type` reads the block's const before it is set (a ReferenceError).
const insertText = type;
// The window's focus, given and taken away (lib/page-focus.mjs): never by CDP alone, which cannot take it away.
const setFocus = pageFocus(page);
const windowFocus = async (on) => { await setFocus(on); await wait(300); };

// Loaded is not live: a cold dev server can take seconds more to hydrate (seen 2026-11-14: 3.4 s
// after load on a first page), and a page read before React owns it fails on what it never ran.
const hydrated = (what, stamp, went) => until(() => ev((stamp) => {
  if (stamp && typeof window[stamp] !== 'string') return false; // still on the page being left
  const a = document.querySelector('.app');
  return document.readyState === 'complete' && !!a && Object.keys(a).some((k) => k.startsWith('__reactFiber$'));
}, stamp), 30000, what).catch(async (e) => { throw new Error(`${e.message}: ${await notLive(stamp, went)}`); });
// What the page was when it was not live in time: what the browser answered the navigation with, which document it is (the stamp),
// how far it came, and the calls that failed. With --url the page may be a person's own: nothing it shows goes in the log.
const notLive = async (stamp, went) => {
  const read = ev((stamp) => {
    const a = document.querySelector('.app'), f = document.querySelector('.load-failed'), s = window[stamp];
    return { stamp: typeof s === 'string' ? s : typeof s, state: document.readyState, app: !!a, react: !!a && Object.keys(a).some((k) => k.startsWith('__reactFiber$')),
      notice: f?.innerText.slice(0, 400) ?? null, title: a || f || document.title === "BarkBot can't show this page right now" ? document.title : 'a page the test does not know' };
  }, stamp ?? '').catch((e) => ({ unread: e.message }));
  const now = await Promise.race([read, wait(5000).then(() => ({ unread: 'no answer in 5 s' }))]);
  const navigate = went ? went.errorText ?? 'no error' : 'not known';
  if (opt('url')) return JSON.stringify({ navigate, ...now, notice: !!now.notice, title: undefined });
  return JSON.stringify({ navigate, ...now, failed: failedCalls.map((c) => `${((Date.now() - c.at) / 1000).toFixed(1)} s before: ${c.call}`) });
};
// Unsent words (barkbot.draft.<bot id>, with their id in barkbot.draftid.<bot id>, and each tab's own in barkbot.own.<bot id>.<tab>), messages not known to have gone (barkbot.out.<bot id>.<id>), notes of those that went (barkbot.went.<id>) and sent words (barkbot.sent.<bot id>) are kept in the
// browser, as are waiting pictures and files (IndexedDB barkbot-waiting) and the Library counts seen (barkbot.librarySeen.<bot id>) and each bot's seen time (barkbot.botSeen.<bot id>), and the away card kept in the tab (sessionStorage barkbot.away): each open starts with none, so one check's words or files never wait in a later check's Prompt. reloadPage() keeps them (words-reload.mjs, waiting-reload.mjs).
// Nor does a scroll carry over. Chrome treats Page.navigate to the address already open as a reload, which
// keeps history.state and with it the router's key for the entry (__TSR_key, @tanstack/history); the router
// (scrollRestoration, router.tsx) then puts back the window and list scrolls it saved for that key on
// pagehide (sessionStorage tsr-scroll-restoration-v1_3). One rule that left the oracle scene 40 pt up (the
// page can scroll that far there, Rail.tsx) left every later open of it 40 pt up, retries too: panel-curve
// pressed Close above the window and cmd-hints read its hints 40 high (train #1008, w1). The state is
// dropped first, so the open is a new entry with a new key and nothing to put back; reloadPage() keeps it.
// It is dropped with History's own replaceState, never window.history.replaceState: @tanstack/history wraps that
// one and tells the router, which then runs the page's loaders once more on the page being left, so every bot
// read and write of the load came twice (train #1008: 100 record reads for 50, 16 in flight for 8, two PUTs).
// Clear in the incoming document, before its app can read a draft. A same-origin open
// needs the outgoing page's pagehide receipt. Never silently accept the reverse order.
// The first open (also after about:blank) has no previous app document to hear from.
let opening = 0;
function clearScene(stamp, origin, needsReceipt) {
  if (window !== top || location.origin !== origin) return;
  try {
    const receipt = sessionStorage.getItem(stamp);
    if (receipt === 'used') { window[stamp] = 'cleared'; return; }
    if (needsReceipt && receipt !== 'hidden') throw new Error('new document ran before pagehide');
    sessionStorage.setItem(stamp, 'used');
    for (const k of Object.keys(localStorage)) {
      if (/^barkbot\.(draft|draftid|own|out|went|waiting|sent|seen|librarySeen|botSeen)\./.test(k)) localStorage.removeItem(k);
    }
    indexedDB.deleteDatabase('barkbot-waiting');
    indexedDB.deleteDatabase('barkbot-tries');
    sessionStorage.removeItem('barkbot.away');
    window[stamp] = 'cleared';
  } catch (error) {
    window[stamp] = error.message;
  }
}
async function open(url, beforeNavigate) {
  const stamp = '__behaviourOpen' + ++opening, origin = new URL(url).origin;
  let identifier, went;
  try {
    const needsReceipt = await ev((stamp, origin) => {
      if (location.origin !== origin) return false;
      History.prototype.replaceState.call(history, null, '');
      window[stamp] = () => sessionStorage.setItem(stamp, 'hidden');
      window.addEventListener('pagehide', window[stamp], { once: true });
      return true;
    }, stamp, origin);
    const source = '(' + clearScene + ')(...' + JSON.stringify([stamp, origin, needsReceipt]) + ')';
    ({ identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source }));
    if (beforeNavigate) await beforeNavigate();
    await leave(() => page.send('Page.navigate', { url }).then((answer) => { went = answer; }));
    await hydrated(url, stamp, went);
    const result = await ev((stamp) => window[stamp], stamp);
    if (result !== 'cleared') throw new Error('open failed to clear the scene: ' + result);
  } finally {
    try {
      if (identifier) await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    } finally {
      await ev((stamp, origin) => {
        if (typeof window[stamp] === 'function') window.removeEventListener('pagehide', window[stamp]);
        delete window[stamp];
        if (location.origin === origin) sessionStorage.removeItem(stamp);
      }, stamp, origin);
    }
  }
  if (!has('prove-open')) await wait(500);
}
// `asks`: a message is on its way, so the page asks first, as it should.
async function reloadPage({ asks = false } = {}) {
  // Chrome answers a reload before the page has asked: the question is waited for till the new page is up.
  await leave(async () => { await page.send('Page.reload', {}); await wait(300); await hydrated('the reload'); }, { asks });
  await wait(500);
}

// A dialog the last rule left in the way is named, a red, and let go, so the rules after it still run (lib/left-dialog.mjs).
let pageOf = null; // the rule whose page this is
const left = leftDialogs(page, { owner: () => pageOf, fault: (words) => { failed++; reds.add(pageOf ?? wanted); console.log(`  ✗ ${words}`); } });
const leave = async (go, o) => { await left(go, o); pageOf = wanted; };

// The same two bots and conversations for the full run and the isolated draft check.
const host = (online) => [{ id: '00000000-0000-4000-8000-000000000001', name: 'BarkBot Mac', online, enrolled: true, revoked: false }];
const HOST_ID = host(true)[0].id;
const session = (id, hostId = HOST_ID) => ({ id, execution_target: 'registered_host', execution_host_id: hostId, inserted_at: '2026-11-15T09:00:00Z', status: 'active' });
const rec = (name, host_id, session_id) => ({ name, host_id, session_id, created_at: '2026-11-15T09:00:00Z' });
const SA = '00000000-0000-4000-8000-0000000000a1', SB = '00000000-0000-4000-8000-0000000000b1';
const ADA = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d', BEA = 'b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e';
function setUpPair() {
  stub.sessions = [session(SA), session(SB)]; stub.rows = []; freshStore(); stub.fleet = 'idle'; stub.stateBy.clear();
  stub.prefs.set('barkbot.bots', { ids: [ADA, BEA] });
  stub.prefs.set(`barkbot.bot.${ADA}`, rec('Ada', HOST_ID, SA));
  stub.prefs.set(`barkbot.bot.${BEA}`, rec('Bea', HOST_ID, SB));
  stub.rowsBy.set(SA, [{ seq: 1, role: 'user', source_markdown: 'apples please' }, { seq: 2, role: 'assistant', source_markdown: 'Here are the apples.' }]);
  stub.rowsBy.set(SB, [{ seq: 1, role: 'user', source_markdown: 'bananas please' }, { seq: 2, role: 'assistant', source_markdown: 'Here are the bananas.' }]);
}
if (has('prove-open')) {
  wanted = 'prove-open';
  // A failed precondition must unwind the holds before the process exits.
  const requireState = (what, ok, detail) => { if (!ok) throw new Error(what + ' ' + JSON.stringify(detail)); };
  const saved = { ...stub };
  try {
    Object.assign(stub, { hosts: host(true), prefs: new Map(), rowsBy: new Map(), stateBy: new Map() });
    setUpPair();
    const { proveOpen } = await import('./lib/cmd-switch.mjs');
    await proveOpen({ check, precondition: requireState, ev, open, base, until, page, key, stub, second: ADA, third: BEA });
  } finally {
    Object.assign(stub, saved);
  }
  process.exit(failed || !ran ? 1 : 0);
}

// ── Rename: the details panel's Bot name field (traces/2026-11-09-rename.json) ──────────────────
// Each case opens the page fresh, so it starts from "Oracle" and one failure cannot leak a
// leftover name into the next. Typing waits until React's own value matches the field's.
wanted = 'rename';
console.log('Behaviour · rename (traces/2026-11-09-rename.json)');
const name = async () => {
  const got = await nameNow();
  if (!got.gone) return got;
  const { path, state, app, notice, words } = got.gone;
  // With --url the page may be a person's own: nothing it shows goes in the log.
  if (opt('url')) throw new Error(`no Bot name field: ${state}, app ${app}, failure notice ${!!notice}`);
  throw new Error(`no Bot name field: ${JSON.stringify({ path: shape(path), state, app, notice, words: words ?? 'a page the test does not know', pageCallsSetup: callsSetup, failed: failedCalls.map((c) => `${((Date.now() - c.at) / 1000).toFixed(1)} s before: ${c.call}`) })}`);
};
const nameNow = () => ev(() => {
  const i = document.querySelector('.who-name'), a = document.activeElement;
  if (!i) return { gone: { path: location.pathname, state: document.readyState, app: !!document.querySelector('.app'), notice: document.querySelector('.load-failed')?.innerText.slice(0, 400) ?? null, words: document.querySelector('.app')?.innerText.slice(0, 400) ?? (document.querySelector('.load-failed') ? '' : document.title === "BarkBot can't show this page right now" ? document.title : null) } };
  const cs = getComputedStyle(i), r = i.getBoundingClientRect();
  const props = i[Object.keys(i).find((k) => k.startsWith('__reactProps$'))];
  return { value: i.value, react: props?.value, header: document.querySelector('.bot-pill [role=heading]')?.textContent, tile: document.querySelectorAll('.rail-tile')[1]?.getAttribute('aria-label'),
    placeholder: document.querySelector('[data-placeholder]')?.getAttribute('data-placeholder'), active: a === document.body ? 'body' : a.getAttribute('aria-label') || a.tagName, activeRole: a.getAttribute('role'),
    sel: a === i ? [i.selectionStart, i.selectionEnd] : null, bg: cs.backgroundColor, transition: cs.transition, rect: [r.x, r.y, r.width, r.height] };
});
const nextFrame = () => ev(() => new Promise((r) => requestAnimationFrame(() => r())));
// Typed text counts once React has rendered it, not after a fixed time.
const typeIn = async (t) => {
  const want = (await name()).value;
  await type(t);
  await until(async () => { const n = await name(); return n.value !== want && n.react === n.value; }, 5000, `React to render the typed "${t}"`);
};
const clear = async () => { await ev(() => document.querySelector('.who-name').select()); await key('Backspace'); await until(async () => { const n = await name(); return n.value === '' && n.react === ''; }, 5000, 'the field to empty'); };
let field;
const fresh = async () => {
  await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
  await mouse('mouseMoved', 400, 740); await wait(300);
  const s = await name();
  precondition('a fresh page: the Bot name field holds "Oracle", header, tile and placeholder agree, nothing focused', s.value === 'Oracle' && s.react === 'Oracle' && s.header === 'Oracle' && s.tile === 'Oracle' && s.placeholder === 'Message Oracle' && s.active === 'body', s);
  field = s.rect;
  return s;
};
const into = async (at = 'middle') => { const [x, y, w, h] = field; await click(at === 'middle' ? x + w / 2 : x + w - 12, y + h / 2); };
let s;

s = await fresh();
check('rest: transparent, border-color and background-color transitions of 0.12 s', s.bg === 'rgba(0, 0, 0, 0)' && /border-color 0\.12s.*background-color 0\.12s/.test(s.transition), s);
// The hover is a real mouse move (a page cannot hover itself), so the page is armed first: the
// background-color transition the hover starts is caught by its own transitionrun, its timing is
// read from it, and its fill at 60 ms is read by seeking it there, not by Node waiting 60 ms.
// A busy machine can tell of the transition when its 120 ms are over: nothing is left to read then, and the mouse goes off and on
// again, three times at most. A fill with no transition tells of none, and is red at once.
let hovers = 0;
do {
  if (hovers++) { await mouse('mouseMoved', 400, 740); await wait(300); }
  await ev(() => {
    const el = document.querySelector('.who-name'); window.__hover = null;
    const seen = (e) => {
      if (e.propertyName !== 'background-color') return;
      el.removeEventListener('transitionrun', seen);
      const a = el.getAnimations().find((x) => x.transitionProperty === 'background-color');
      if (!a) return void (window.__hover = { found: false });
      const { duration, easing } = a.effect.getComputedTiming(); const keyEasing = a.effect.getKeyframes()[0]?.easing;
      a.pause(); a.currentTime = 60; const at60 = getComputedStyle(el).backgroundColor; a.play();
      window.__hover = { found: true, duration, easing, keyEasing, at60 };
    };
    el.addEventListener('transitionrun', seen);
  });
  { const [x, y, w, h] = field; await mouse('mouseMoved', x + w / 2, y + h / 2); }
  await until(() => ev(() => window.__hover !== null), 5000, 'the hover transition').catch(() => {});
} while (hovers < 3 && (await ev(() => window.__hover?.found === false)));
await wait(250); s = await name();
const hover = { ...(await ev(() => window.__hover)), settled: s.bg, hovers };
// 'ease' at half its time is 0.8024 of the way: alpha 0.08 × 0.8024 = 0.0642.
const alpha60 = Number(/rgba\(245, 245, 245, ([\d.]+)\)/.exec(hover.at60 ?? '')?.[1] ?? NaN);
check('hover: fills to rgba(245,245,245,0.08) through a 120 ms ease transition (control: at 60 ms it is part way, alpha 0.0642)', s.bg === 'rgba(245, 245, 245, 0.08)' && hover.found && hover.duration === 120 && (hover.easing === 'ease' || hover.keyEasing === 'ease') && Math.abs(alpha60 - 0.0642) <= 0.004, hover);
console.log(`    the hover was read on try ${hovers} of 3`); // on a pass too: at 3 the rule is close to failing

await fresh();
await into('middle'); const middle = (await name()).sel;
await key('Escape'); await into('right'); const right = (await name()).sel;
check('click: the caret goes where it lands, no select-all (control: a click further right lands further right)', middle && middle[0] === middle[1] && middle[0] > 0 && middle[0] < 6 && right && right[0] === 6 && right[1] === 6, { middle, right });

await fresh();
await into(); await key('End'); await typeIn(' Two'); await wait(3000); const typed = await name();
check('no autosave: 3 s after typing, nothing has saved', typed.value === 'Oracle Two' && typed.header === 'Oracle' && typed.tile === 'Oracle' && typed.placeholder === 'Message Oracle', typed);
await key('Escape'); s = await name();
check('Escape: puts the old name back, focus on body (control: the field held the typed name)', typed.value === 'Oracle Two' && s.value === 'Oracle' && s.react === 'Oracle' && s.active === 'body' && s.header === 'Oracle', s);

// The CI race of PR #28: React's record of the value one step behind the field when Escape
// blurs it. blur() fires the native change event, and React raised onChange from it with the
// typed text after the revert. Forced here by setting React's value tracker back.
await fresh();
await into(); await key('End'); await typeIn(' Two');
await ev(() => document.querySelector('.who-name')._valueTracker.setValue('Oracle'));
await key('Escape'); s = await name();
check('Escape reverts even when React\'s record of the value is behind the field (PR #28 CI race)', s.value === 'Oracle' && s.react === 'Oracle' && s.header === 'Oracle' && s.active === 'body', s);

await fresh();
await into(); await key('End'); await typeIn(' Two'); const before = await name();
await key('Enter'); await nextFrame(); s = await name();
check('Enter: saves, focus on body; header, tile label and placeholder follow in the next frame (control: all old while typing)',
  before.header === 'Oracle' && before.tile === 'Oracle' && before.placeholder === 'Message Oracle' &&
  s.value === 'Oracle Two' && s.active === 'body' && s.header === 'Oracle Two' && s.tile === 'Oracle Two' && s.placeholder === 'Message Oracle Two', { before, after: s });

// An input method's Enter or Escape (isComposing) confirms or drops its word only. The keys are
// built in the page (CDP cannot set isComposing); a plain Enter built the same way is the control.
const keyIn = (k, c) => ev(([k, c]) => document.querySelector('.who-name').dispatchEvent(new KeyboardEvent('keydown', { key: k, code: k, isComposing: c, bubbles: true, cancelable: true })), [k, c]);
await fresh();
await into(); await key('End'); await typeIn(' Two');
await keyIn('Enter', true); await nextFrame(); const imeEnter = await name();
await keyIn('Escape', true); await nextFrame(); const imeEscape = await name();
await keyIn('Enter', false); await nextFrame(); s = await name();
const keptIme = (n) => n.value === 'Oracle Two' && n.react === 'Oracle Two' && n.active === 'Bot name' && n.header === 'Oracle' && n.tile === 'Oracle';
check('an Enter or Escape that ends an input method\'s word (isComposing) neither saves nor reverts the Bot name, focus stays (control: a plain Enter saves)',
  keptIme(imeEnter) && keptIme(imeEscape) && s.value === 'Oracle Two' && s.active === 'body' && s.header === 'Oracle Two', { imeEnter, imeEscape, after: s });

await fresh();
await into(); await clear(); const empty = await name();
await key('Enter'); s = await name();
check('empty + Enter: keeps the old name, focus on body (control: the field was empty)', empty.value === '' && s.value === 'Oracle' && s.react === 'Oracle' && s.header === 'Oracle' && s.active === 'body', s);

await fresh();
await into(); await key('End'); await typeIn('X'); const away = await name();
await click(400, 300); s = await name();
check('click away on the transcript: saves, focus on the transcript log, role=log as on the oracle (control: old name until then)', away.header === 'Oracle' && s.value === 'OracleX' && s.header === 'OracleX' && s.tile === 'OracleX' && s.active === 'Conversation transcript' && s.activeRole === 'log', s);

await fresh();
await click(400, 300); s = await name();
check('control: a click on the transcript alone renames nothing, focus on the transcript log (role=log)', s.header === 'Oracle' && s.value === 'Oracle' && s.active === 'Conversation transcript' && s.activeRole === 'log', s);

await fresh();
await into(); await key('End'); await typeIn('X'); await click(44, 155); s = await name();
check('click away on a rail tile: saves, focus goes to what was clicked', s.header === 'OracleX' && s.active === 'OracleX', s);

// ── Unread dot and the Working label (traces/2026-11-09-unread.json, -long-answer.json) ──────────
wanted = 'unread and working';
console.log('Behaviour · unread and working (traces/2026-11-09-unread.json, -long-answer.json)');
const mountWith = async (overlay) => {
  await open(`${base}/gate/oracle-turn-1040`);
  await ev(async (o) => { const m = await import('/src/gate/behaviour.tsx'); document.body.innerHTML = '<div id="t"></div>'; window.__drive = m.mount(document.getElementById('t'), o); }, overlay);
  await wait(300);
};
const rail = () => ev(async () => { await new Promise((r) => setTimeout(r, 50)); const tiles = [...document.querySelectorAll('.rail-tile:not(.rail-me)')].map((b) => b.getAttribute('aria-label'));
  return { focus: document.hasFocus(), tiles, dot: !!document.querySelector('.unread'), settings: !!document.querySelector('[role=dialog]'), open: document.querySelector('[aria-current=page]')?.getAttribute('aria-label') }; });
const drive = (w) => ev((w) => window.__drive(w), w);
const turn = async () => { await drive(['Oracle']); await wait(50); await drive([]); };
await mountWith(undefined); await windowFocus(true);
s = await rail();
precondition('the window has focus, Oracle is open, no dot', s.focus && s.open === 'Oracle' && !s.dot, s);
await turn(); s = await rail();
check('a reply in a focused window sets no dot', s.focus && !s.dot && s.tiles[1] === 'Oracle', s);
await mountWith('settings'); await windowFocus(false);
const pre = await rail();
precondition('the window has no focus, Settings is up, no dot', !pre.focus && pre.settings && !pre.dot, pre);
await turn(); s = await rail();
check('a reply while the window has no focus sets the dot and ", Unread activity", even on the open bot with Settings up (control: none before)', !s.focus && s.dot && s.tiles[1] === 'Oracle, Unread activity' && s.open?.startsWith('Oracle') && s.settings, s);
await wait(1200); s = await rail();
check('control: while the window stays unfocused the dot stays (1.2 s later)', !s.focus && s.dot, s);
await windowFocus(true); s = await rail();
check('the window getting focus clears the dot at once, Settings still up', s.focus && !s.dot && s.tiles[1] === 'Oracle' && s.settings, s);
await turn(); s = await rail();
check('control: focused again, the next reply sets no dot', s.focus && !s.dot, s);
await drive(['Oracle', 'Grookie']); s = await rail();
check('Working: not on the open bot; still on a bot that is not open (control)', s.tiles[1] === 'Oracle' && s.tiles[0] === 'Grookie, Main Bot, Working', s);
await drive([]);

// ── A window without the focus is one, whatever was pressed or loaded (lib/page-focus.mjs) ──
console.log('Behaviour · a window without the focus says so through presses, loads and reloads');
if (want('window-focus')) await retry(() => windowFocusHolds({ check, precondition, ev, open, reload: reloadPage, base, click, page, windowFocus }));

// ── Bots are known by id: two bots of one name stay two bots (task-e4dc0e4a8fca69b3) ───────
wanted = 'two bots of one name';
console.log('Behaviour · two bots of one name');
await open(`${base}/gate/oracle-turn-1040`);
await ev(async () => { const m = await import('/src/gate/behaviour.tsx'); document.body.innerHTML = '<div id="t"></div>'; window.__drive = m.mount(document.getElementById('t'), undefined, { bots: [{ id: 'grookie', name: 'Grookie', main: true }, { id: 'twin-1', name: 'Twin' }, { id: 'twin-2', name: 'Twin' }], active: 'twin-1', previews: {} }); });
await wait(300);
const twins = () => ev(() => ({ tiles: [...document.querySelectorAll('.rail-list .rail-tile')].map((b) => { const r = b.getBoundingClientRect(); return { label: b.getAttribute('aria-label'), current: b.getAttribute('aria-current'), at: [r.x + r.width / 2, r.y + r.height / 2] }; }), header: document.querySelector('.bot-pill [role=heading]')?.textContent }));
let tw = await twins();
precondition('two pinned bots, both named Twin', tw.tiles.length === 2 && tw.tiles.every((x) => x.label === 'Twin'), tw);
await click(...tw.tiles[1].at); await wait(100);
tw = await twins();
check('picking the second Twin marks only that tile current (control: the first was the open one before)', tw.tiles[0].current === null && tw.tiles[1].current === 'page' && tw.header === 'Twin', tw);
await ev(() => document.querySelector('.who-name').focus()); await clear(); await typeIn('Twin Two'); await key('Enter'); await nextFrame();
tw = await twins();
check('renaming the second Twin leaves the first tile\'s label as it was', tw.tiles[0].label === 'Twin' && tw.tiles[1].label === 'Twin Two' && tw.header === 'Twin Two', tw);

// ── The overlays' keys and focus (traces/2026-11-09-keys.json, task-4d9930cf48ab41fb) ──────────
console.log("Behaviour · the overlays' keys and focus (traces/2026-11-09-keys.json)");
if (want('overlay-keys')) await retry(() => overlayKeys({ check, precondition, ev, open, base, click, wait, until, windowFocus, page }));

// ── The close buttons of Create new Bot and Get mobile, pressed (lib/dialog-buttons.mjs) ──
console.log('Behaviour · Cancel, Done and Close dialog close Create new Bot and Get mobile, the focus back on their opener');
if (want('dialog-buttons')) await retry(() => dialogButtons({ check, precondition, ev, open, base, click, wait, until, windowFocus, page }));

// ── Get mobile draws a plain square where the oracle's mark and code are (lib/mobile-pictures.mjs) ──
console.log('Behaviour · Get mobile: a plain square at the app\'s mark and, in the scene, at the QR code inside its white frame (control: the title and the pills hold no square)');
if (want('mobile-pictures')) await retry(() => mobilePictures({ check, precondition, ev, open, base, until }));

// ── The details panel's close and open curve (traces/2026-11-08-feel-panel.json, task-aa111a74d3a95bb4) ──
console.log("Behaviour · the details panel's close and open curve (traces/2026-11-08-feel-panel.json)");
if (want('panel-curve')) await retry(() => panelCurve({ check, precondition, ev, open, base, click, wait, until, windowFocus, page }));

// ── Under the pointer, held down, by keyboard and as it opens: the recorded real app (lib/interactions.mjs) ──
console.log('Behaviour · hover, press, focus and opening, held to what is recorded of the oracle');
if (want('interactions')) await retry(() => interactions({ check, precondition, ev, open, base, wait, until, windowFocus, page, leave }));

// ── With reduced motion asked for, the panel opens and closes at once (details.css's reduce block) ──
console.log('Behaviour · with reduced motion the details panel opens and closes at once');
if (want('panel-still')) await retry(() => panelStill({ check, precondition, ev, open, base, until, page }));
console.log('Behaviour · in a narrow window a press on the name as the page is drawn opens the panel');
if (want('name-press')) await retry(() => namePress({ check, precondition, ev, open, base, page, wait, windowFocus }));
console.log('Behaviour · with the panel closed the name at the top widens to a › under the pointer');
if (want('name-widens')) await retry(() => nameWidens({ check, precondition, ev, open, base, wait, until, windowFocus, page }));

// ── The Computer card asleep: the face breathes and three z's rise, as the turn traces recorded (lib/computer-zzz.mjs, F4) ──
console.log("Behaviour · the Computer card asleep breathes and its z's rise (traces' sand-12vywve-B and sand-6fenen-B); still under reduced motion");
if (want('computer-zzz')) await retry(() => computerZzz({ check, precondition, ev, open, base, until, wait, page }));

// ── The rail's command-key hints (traces/2026-11-09-cmd-hints.json, task-22996e1edb3434d3) ──
console.log("Behaviour · the rail's command-key hints (traces/2026-11-09-cmd-hints.json)");
if (want('cmd-hints')) await retry(() => cmdHints({ check, precondition, ev, open, base, wait, until, windowFocus, page }));

// ── New Bot hides the rest of the window (traces/2026-11-08-new-bot.json, task-1f469ccf6966e2fb) ──
console.log('Behaviour · New Bot hides the rest of the window (traces/2026-11-08-new-bot.json)');
if (want('new-bot-hides')) await retry(() => newBotHides({ check, precondition, ev, open, base, click, wait, until, windowFocus }));

// ── Tab and Shift+Tab go round inside an open modal (lib/modal-tab.mjs) ──
console.log('Behaviour · Tab and Shift+Tab go round inside an open modal');
if (want('modal-tab')) await retry(() => modalTab({ check, precondition, ev, open, base, click, wait, until, windowFocus, page }));
if (want('overlay-hold')) await retry(() => overlayHold({ check, precondition, ev, open, base, click, key, wait, until, windowFocus, page }));
if (want('blank-name')) await retry(() => blankNames({ check, precondition, ev, open, base, click, key, type, wait, until, windowFocus }));

// ── A pick in the Voice chat card's pickers changes its row (task-d2fde20bf4539af1, item N4) ──
console.log("Behaviour · a picker's pick changes its row");
if (want('picker-pick')) await retry(() => pickerPick({ check, precondition, ev, open, base, click, wait, until, windowFocus, page }));

// ── The Voice row's button is named by its row and its value (lib/voice-name.mjs) ──
console.log("Behaviour · the Voice row's button is named Voice and its value");
if (want('voice-name')) await retry(() => voiceName({ check, precondition, ev, open, base, click, wait, until, windowFocus, page }));

// ── A double-click or 0 on the Voice dialog's Speed slider puts it back to 1.0x (lib/speed-reset.mjs) ──
console.log("Behaviour · a double-click or 0 on the Speed slider puts it back to 1.0x");
if (want('speed-reset')) await retry(() => speedReset({ check, precondition, ev, open, base, click, wait, until, windowFocus, page }));

// ── A press or drag on the Voice dialog's Speed track sets the speed the Voice row shows (lib/speed-track.mjs) ──
console.log("Behaviour · a press or drag on the Speed track sets the speed");
if (want('speed-track')) await retry(() => speedTrack({ check, precondition, ev, open, base, click, wait, until, windowFocus, page }));

// ── Page Up and Page Down move a screenful through the Language list (lib/language-page.mjs) ──
console.log('Behaviour · Page Up and Page Down move a page through the Language list');
if (want('language-page')) await retry(() => languagePage({ check, precondition, ev, open, base, click, wait, until, windowFocus, page }));

// ── Arrow keys walk the Voice dialog's voices and pick one, as a radio group's do (lib/voice-arrows.mjs) ──
console.log("Behaviour · arrows in the Voice dialog move through the voices and pick one");
if (want('voice-arrows')) await retry(() => voiceArrows({ check, precondition, ev, open, base, click, key, wait, until, windowFocus }));

// ── Letters, Home and End in the Voice dialog move to and pick a voice (lib/voice-letters.mjs) ──
console.log("Behaviour · letters, Home and End in the Voice dialog pick a voice");
if (want('voice-letters')) await retry(() => voiceLetters({ check, precondition, ev, open, base, click, key, wait, until, windowFocus, page }));

// ── The avatar pencil stays lit while the avatar editor is open (oracle-edit-avatar) ──
console.log('Behaviour · the avatar pencil follows the open editor (oracle-edit-avatar)');
if (want('avatar-pencil')) await retry(() => avatarPencil({ check, precondition, ev, open, base, click, wait, until, windowFocus, page }));

// ── The band under the panel's tabs fades from the panel's own ground, light and dark (lib/tabs-band.mjs) ──
console.log('Behaviour · the band under the panel\'s tabs is the panel\'s own ground in both themes');
if (want('tabs-band')) await retry(() => tabsBand({ check, precondition, ev, open, base, until }));

// ── The working line shows the picture of the bot that works, in a recorded turn (lib/work-picture.mjs) ──
console.log('Behaviour · the working line shows the bot that works, with the recorded motion');
if (want('work-picture')) await retry(() => workPicture({ check, precondition, ev, open, base, page, click, until, wait, windowFocus }));

// ── A Library with items starts under its tabs; the empty one keeps the captured space (lib/library-top.mjs) ──
console.log('Behaviour · a Library with items starts right under its tabs');
if (want('library-top')) await retry(() => libraryTop({ check, precondition, ev, open, base, until, wait }));

// ── Each avatar editor tab shows its own panel; Bot brings the shapes back (lib/avatar-tabs.mjs) ──
console.log('Behaviour · the avatar editor shows a panel per tab');
if (want('avatar-tabs')) await retry(() => avatarTabs({ check, precondition, ev, open, base, until, wait }));

// ── The avatar editor's tabs answer Left, Right, Home and End and keep one Tab stop (lib/avatar-tab-keys.mjs) ──
console.log('Behaviour · the avatar editor tabs answer the arrow keys');
if (want('avatar-tab-keys')) await retry(() => avatarTabKeys({ check, precondition, ev, open, base, until, wait, key }));

// ── Enter on Edit Bot avatar puts the focus on the editor's picked shape; Escape gives it back (lib/avatar-focus.mjs) ──
console.log("Behaviour · opening the avatar editor from the keyboard focuses the bot's picked shape");
if (want('avatar-focus')) await retry(() => avatarFocus({ check, precondition, ev, open, base, until, key }));
if (want('looks-groups')) await retry(() => looksGroups({ check, precondition, ev, open, base, until }));

// ── Arrow keys walk the character shapes and colours and pick them (lib/looks-arrows.mjs) ──
console.log('Behaviour · arrows in Create new Bot walk the character shapes and colours');
if (want('looks-arrows')) await retry(() => looksArrows({ check, precondition, ev, open, base, until, key, wait }));

// ── Library's header shows Search, Activity's does not (oracle-library 1.3.0) ──
console.log("Behaviour · Library's Search shows on its tab only (oracle-library)");
if (want('library-search')) await retry(() => librarySearch({ check, precondition, ev, open, base, until, click, key, type }));

// ── Left and Right move between the details panel's tabs, as a tab list's keys do (lib/details-tabs.mjs) ──
console.log("Behaviour · Left and Right move between the details panel's Activity and Library tabs");
if (want('details-tabs')) await retry(() => detailsTabs({ check, precondition, ev, open, base, until, key }));

// ── Escape closes the details panel; the pill reopens it (Grok 1.0.3, parity/items/C1.json) ──
console.log('Behaviour · Escape closes the details panel; the pill reopens it');
if (want('panel-escape')) await retry(() => panelEscape({ check, precondition, ev, open, base, until, key, wait }));

// ── Command+\ opens and closes the details panel wherever the focus is (lib/panel-toggle-key.mjs) ──
console.log('Behaviour · Command+\\ opens and closes the details panel');
if (want('panel-toggle-key')) await retry(() => panelToggleKey({ check, precondition, ev, open, base, until, wait, page }));

// ── The rail and the panel at rest stand as in Grok 1.11.1 (lib/frame-1111.mjs) ──
console.log('Behaviour · the rail and the right panel at rest stand as in Grok 1.11.1');
if (want('frame-1111')) await retry(() => frame1111({ check, precondition, ev, open, base, until, page }));

// ── The picture viewer stands and grows its picture as in Grok 1.11.1 (lib/viewer-1111.mjs) ──
console.log('Behaviour · the picture viewer stands and grows its picture as in Grok 1.11.1');
if (want('viewer-1111')) await retry(() => viewer1111({ check, precondition, ev, open, base, until, wait, key, click, windowFocus, page }));

// ── Closing the panel from inside it puts the focus on the name pill (lib/panel-focus.mjs) ──
console.log("Behaviour · closing the details panel from inside it focuses the bot's name pill");
if (want('panel-focus')) await retry(() => panelFocus({ check, precondition, ev, open, base, until, key, wait }));

// ── The panel's gear opens the bot's own page, and X or Escape brings back what was there (lib/bot-page.mjs) ──
console.log("Behaviour · the panel's gear opens the bot's own page");
if (want('bot-page')) await retry(() => botPage({ check, precondition, ev, open, base, until, wait, click, key, page }));

// ── Settings opens from Command+comma and from the Bot's computer card (items F4, F13, F14) ──
console.log("Behaviour · Settings opens from Command+comma and from the Bot's computer card");
if (want('settings-opens')) await retry(() => settingsOpens({ check, precondition, ev, open, base, until, key, wait, page }));

// ── Command+/ opens Keyboard shortcuts; / typed in Prompt stays there (lib/shortcut-sheet.mjs) ──
console.log('Behaviour · Command+/ opens the Keyboard shortcuts sheet');
if (want('shortcut-sheet')) await retry(() => shortcutSheet({ check, precondition, ev, open, base, until, key, wait, page }));

// ── The account menu's Support opens a submenu whose Report a problem files a prefilled issue (lib/account-support.mjs) ──
console.log("Behaviour · Support in the account menu opens Report a problem and Copy version");
if (want('account-support')) await retry(() => accountSupport({ check, precondition, ev, open, base, until, key, wait, page, version: PINNED_VERSION }));

// ── Settings > Permissions' Open apps opens Connect apps (lib/settings-open-apps.mjs) ──
console.log("Behaviour · Settings > Permissions' Open apps opens Connect apps");
if (want('settings-open-apps')) await retry(() => settingsOpenApps({ check, precondition, ev, open, base, until, key, wait, page }));

// ── Settings' Vault and Usage & billing show their own heading and a not-in-BarkBot-yet line ──
console.log("Behaviour · Settings' Vault and Usage & billing show their own heading and a plain line");
if (want('settings-empty')) await retry(() => settingsEmpty({ check, precondition, ev, open, base, until, key, wait, page }));

// ── Settings > Computer's Update and Reset say under their row they are not in BarkBot yet (lib/settings-computer-not-yet.mjs) ──
console.log("Behaviour · a press on Reset or Update in Settings > Computer says under its row it is not in BarkBot yet");
if (want('settings-computer-not-yet')) await retry(() => settingsComputerNotYet({ check, precondition, ev, open, base, until, wait }));

// ── The account menu's Weekly usage, Upgrade plan, Add account and Log out say they are not in BarkBot yet (lib/account-rows.mjs) ──
console.log("Behaviour · Log out and Weekly usage in the account menu say they are not in BarkBot yet, the menu still open");
if (want('account-rows')) await retry(() => accountRows({ check, precondition, ev, open, base, until, key, wait }));

// ── On a window smaller than 900 x 666 Settings, Connect apps and Create new Bot keep inside it, Close reachable (lib/views-small.mjs) ──
console.log('Behaviour · at 640x520 Settings, Connect apps and Create new Bot fit the window with Close inside it');
if (want('views-small')) await retry(() => viewsSmall({ check, precondition, ev, open, base, until, wait, page }));

// ── On a phone Create new Bot and Get mobile fit the screen, Close, Create and Done in reach (lib/dialogs-phone.mjs) ──
console.log('Behaviour · at 375x667 Create new Bot and at 667x375 Get mobile fit the window, Close, Create and Done inside it');
if (want('dialogs-phone')) await retry(() => dialogsPhone({ check, precondition, ev, open, base, until, wait, page }));

// ── Settings' General draws a plain square where each picture is and the promo copy's captured length (lib/settings-pictures.mjs) ──
console.log('Behaviour · Settings\' General: a plain square at the promo\'s art, its four logos and the profile photo, the promo copy as 154 placeholder characters (control: the title keeps its words; Get started holds no square)');
if (want('settings-pictures')) await retry(() => settingsPictures({ check, precondition, ev, open, base, until }));

console.log('Behaviour · Settings > Computer displays the gate fixture’s online status without a last-opened tooltip');
if (want('settings-device-scene')) await retry(() => settingsDeviceScene({ check, precondition, ev, open, base, until }));

// ── Settings' sidebar answers Up, Down, Home and End and keeps one Tab stop (lib/settings-arrows.mjs) ──
console.log("Behaviour · Settings' sidebar sections answer Up, Down, Home and End");
if (want('settings-arrows')) await retry(() => settingsArrows({ check, precondition, ev, open, base, until, key, wait, page }));

// ── Settings reopens on the section it was left on until a reload (lib/settings-last.mjs) ──
console.log('Behaviour · Settings reopens on the section it was left on, until a reload');
if (want('settings-last')) await retry(() => settingsLast({ check, precondition, ev, open, base, until, key, wait, page, leave }));

// ── In forced colours, switches show their state, picks are outlined and bubbles keep an edge (lib/forced-colors.mjs) ──
console.log('Behaviour · switches, picks and the conversation stay visible in forced-colours mode');
if (want('forced-colors')) await retry(() => forcedColors({ check, precondition, ev, open, base, until, wait, page }));

// ── Escape and Command+comma still work while a bot's chat preview is up (tips.tsx Preview) ──
console.log("Behaviour · Escape and Command+comma work while a bot's chat preview is up");
if (want('preview-keys')) await retry(() => previewKeys({ check, precondition, ev, open, base, until, key, wait, page, mouse }));

// ── Tooltips show while the keyboard has their control, not only under the pointer (lib/focus-tips.mjs) ──
console.log('Behaviour · Tab to a rail or composer control shows its tooltip');
if (want('focus-tips')) await retry(() => focusTips({ check, precondition, ev, open, base, click, wait, until, windowFocus, page }));
console.log('Behaviour · a hint waits for a pointer that stays, and a press takes it away');
if (want('hints')) await retry(() => hints({ check, precondition, ev, open, base, wait, until, windowFocus, page }));

// ── On a phone the bot's card follows its tile as the list slides in (lib/rail-card.mjs) ──
console.log('Behaviour · on a phone the bot\'s card stands beside the bot, inside the window');
if (want('rail-card')) await retry(() => railCard({ check, precondition, ev, open, base, page, mouse, key, until, wait, windowFocus }));

// ── The conversation keeps its end, or its message, as the panel and the window change (lib/panel-bottom.mjs) ──
console.log('Behaviour · the conversation stays at its end as the panel closes and opens');
if (want('panel-bottom')) await retry(() => panelBottom({ check, precondition, ev, open, base, page, mouse, until, wait, windowFocus }));

// ── The preview card, the bot under the pointer and the picture under the pencil, as in 1.11.1's pictures (lib/card-look.mjs) ──
console.log('Behaviour · the preview card, a bot under the pointer and the picture under the pencil look as 1.11.1 draws them');
if (want('card-look')) await retry(() => cardLook({ check, precondition, ev, open, base, page, mouse, until, windowFocus }));

// ── Buttons under the pointer: one voice icon, the lit pills, the dialog's fade (lib/buttons-answer.mjs) ──
console.log('Behaviour · every button answers the pointer as 1.11.1 does (control: each goes back when the pointer leaves)');
if (want('buttons-answer')) await retry(() => buttonsAnswer({ check, precondition, ev, open, base, click, wait, until, windowFocus, page }));

if (want('tip-escape')) await retry(() => tipEscape({ check, precondition, ev, open, base, wait, until, key, windowFocus, page }));

// ── The keyboard's ring: whole, blue and readable wherever Tab goes (lib/keyboard-ring.mjs) ──
console.log('Behaviour · what Tab reaches draws one whole blue ring (control: a mouse press draws none)');
if (want('keyboard-ring')) await retry(() => keyboardRing({ check, precondition, ev, open, base, click, wait, until, windowFocus, page }));
if (want('ring-voice')) await retry(() => ringVoice({ check, precondition, ev, open, base, click, wait, until, windowFocus, page }));
if (want('ring-surfaces')) await retry(() => ringSurfaces({ check, precondition, ev, open, base, click, wait, until, windowFocus, page }));

// ── Edges, shades and ink as 1.11.1 draws them, read from the screen (lib/edges-look.mjs) ──
console.log("Behaviour · the bot list's line, the name's edge, the message buttons' ink, the microphone and the message box's height");
if (want('edges-look')) await retry(() => edgesLook({ check, precondition, ev, open, base, until, wait, windowFocus, page }));
console.log("Behaviour · the message box and Jump to latest: their edges, shade and place; the ground of the computer's picture");
if (want('box-and-jump')) await retry(() => boxAndJump({ check, precondition, ev, open, base, until, wait, windowFocus, page }));

// ── The row the words of a message and of a question card stand on, at 1x and 2x (lib/words-height.mjs) ──
console.log("Behaviour · the words of a message stand on 1.11.1's row, on a screen of one pixel to a point and of two");
if (want('words-height')) await retry(() => wordsHeight({ check, precondition, ev, open, base, page, until, freePort, own: (child, folder) => apart.push([child, folder]) }));

// ── The panel's edge as 1.11.1 draws it, read from the screen (lib/panel-edge-look.mjs) ──
console.log("Behaviour · the panel's edge is a line at rest and a lighter one under the pointer");
if (want('panel-edge-look')) await retry(() => panelEdgeLook({ check, precondition, ev, open, base, until, wait, windowFocus, page }));

// ── Connect apps: the search and a category narrow the apps shown (oracle-connect-apps) ──
console.log('Behaviour · Connect apps search and categories narrow the list (oracle-connect-apps)');
if (want('connect-filter')) await retry(() => connectFilter({ check, precondition, ev, open, base, until, key, type }));
console.log('Behaviour · a Connect apps search with nothing in the picked category offers its matches in All: Show 2 in All');
if (want('connect-elsewhere')) await retry(() => connectElsewhere({ check, precondition, ev, open, base, until, type }));
console.log('Behaviour · Connect apps tells a screen reader how many apps are left: 1 app for slack, No apps match for zzz');
if (want('connect-count')) await retry(() => connectCount({ check, precondition, ev, open, base, until, type, wait }));
console.log('Behaviour · Connect apps search also reads an app\'s category: mac lists This Mac\'s apps');
if (want('connect-category-search')) await retry(() => connectCategorySearch({ check, precondition, ev, open, base, until, type }));
console.log('Behaviour · Connect apps search matches each word in any order: cal google lists Google Calendar');
if (want('connect-words')) await retry(() => connectWords({ check, precondition, ev, open, base, until, type }));
console.log('Behaviour · Connect apps\' tiles: a plain square where each logo is, Reminders\' dots, Calendar\'s captured day, Bot templates\' glyph box (control: Messages keeps its glyph)');
if (want('connect-tiles')) await retry(() => connectTiles({ check, precondition, ev, open, base, until }));
console.log('Behaviour · Connect apps categories: one Tab stop, arrows, Home and End walk and press them');
if (want('connect-cats')) await retry(() => connectCats({ check, precondition, ev, open, base, until, key, windowFocus }));
console.log('Behaviour · at 640x520 Connect apps\' category row wraps: every category inside the dialog, no sideways scroll (control: one 28-tall line at 1040x760)');
if (want('connect-cats-narrow')) await retry(() => connectCatsNarrow({ check, precondition, ev, open, base, until, wait, page }));
console.log('Behaviour · Escape in Connect apps search empties it first; a second Escape closes the view');
if (want('connect-escape')) await retry(() => connectEscape({ check, precondition, ev, open, base, click, until, key, type, wait, windowFocus }));
console.log('Behaviour · a press on Connect or Open in Connect apps says in its row that connecting is not in BarkBot yet');
if (want('connect-not-yet')) await retry(() => connectNotYet({ check, precondition, ev, open, base, until }));
console.log('Behaviour · a press on View all, More or Your plugins in Connect apps says on the title row that it is not in BarkBot yet');
if (want('connect-not-yet-more')) await retry(() => connectNotYetMore({ check, precondition, ev, open, base, until }));

// ── Below 800 no panel is drawn; a press still opens it (oracle-main-720, -790, -800 on 1.3.0) ──
console.log('Behaviour · below 800 the panel is not drawn until pressed open (oracle-main-720)');
if (want('panel-narrow')) await retry(() => panelNarrow({ check, precondition, ev, open, base, click, wait, until, page }));
console.log('Behaviour · under 600 the opened panel is a full-width sheet with Close (a phone)');
if (want('panel-phone')) await retry(() => panelPhone({ check, precondition, ev, open, base, click, wait, until, page }));
console.log('Behaviour · on a phone the app is as tall as the visible screen and the composer stays on it');
if (want('phone-height')) await retry(() => phoneHeight({ check, precondition, ev, open, base, until, wait, page }));

// ── A control that says it opens something opens it (aria-haspopup, task-b4c296c9fce46e06) ──
console.log('Behaviour · every aria-haspopup control opens what it names');
if (want('popup-opens')) await retry(() => popupOpens({ check, precondition, ev, open, base, click, key, wait, until, page }));

// ── Rename persists: the live page (/) saves the name to Barkpark (task-c3e0bc88ce28833d) ─────
// Grok keeps a renamed bot's name across a restart. Ours saves it as a Barkpark pref on Enter or
// a click away, and loadChat reads it back. Counted at the stand-in, so a write is a write.
if (opt('url')) console.log('Behaviour · rename persists: not run with --url (it needs the stand-in Barkpark)');
else {
  wanted = 'rename persists';
  console.log('Behaviour · rename persists (the live page, against the stand-in Barkpark)');
  const live = async () => ({ ...(await name()), tiles: await ev(() => [...document.querySelectorAll('.rail-tile[aria-label]')].map((t) => t.getAttribute('aria-label'))) });
  // A name is saved once the page has its answer, a moment after the stand-in has the write: until then leaving asks first, as it is to.
  const nameSaved = () => until(() => ev(() => window.dispatchEvent(new Event('beforeunload', { cancelable: true }))), 5000, 'the page to have the answer to the rename').catch(() => {});
  const reload = async (want) => {
    await open(`${base}/`); await windowFocus(true);
    // Typing before React owns the field would be lost when it hydrates (seen on a cold dev server).
    await until(async () => (await name()).react !== undefined, 30000, 'React to own the Bot name field');
    // A name that never comes back is a failed rule below, not a crash here.
    await until(async () => (await live()).header === want, 10000, `the live page to show "${want}"`).catch(() => {});
    const l = await live(); field = l.rect; return l;
  };
  // A bot is kept as its own record (task-735e6ba3d04f2b2c), and a record names its computer: so
  // these rules run with one enrolled computer. The first load makes the Main Bot's record.
  stub.hosts = host(true); freshStore();
  const reads = stub.reads;
  s = await reload('BarkBot');
  await until(() => botPuts().length > 0, 5000, 'the Main Bot record').catch(() => {});
  const made = botPuts().length;
  precondition('the live page read the store, shows BarkBot, made one Main Bot record and wrote the legacy key zero times',
    stub.reads > reads && made === 1 && legacyWrites().length === 0 && s.value === 'BarkBot' && s.placeholder === 'Message BarkBot' && s.tiles.includes('BarkBot, Main Bot'), { reads: stub.reads, writes: stub.writes, other: stub.other, s });
  // Every write of a name after the Main Bot's record was made: whole or as the one field.
  const named0 = stub.writes.length;
  const renames = () => stub.writes.slice(named0).filter((w) => nameIn(w) !== undefined).map((w) => ({ name: nameIn(w) }));

  await into(); await key('End'); await typeIn(' Two'); await key('Escape'); await wait(300);
  await into(); await clear(); await key('Enter'); await wait(300);
  s = await live();
  check('Escape and an empty name write nothing to Barkpark (control: the next rule\'s rename writes)', renames().length === 0 && s.header === 'BarkBot', { writes: stub.writes, s });

  await into(); await key('End'); await typeIn(' Two'); await key('Enter');
  await until(async () => renames().length > 0, 5000, 'the rename to reach the stand-in').catch(() => {});
  s = await live();
  check('Enter: writes the name once, to the bot\'s own key, and the live composer says "Message BarkBot Two" at once', renames().length === 1 && renames()[0]?.name === 'BarkBot Two' && legacyWrites().length === 0 && s.placeholder === 'Message BarkBot Two' && s.header === 'BarkBot Two', { writes: stub.writes, s });

  await nameSaved(); s = await reload('BarkBot Two');
  check('reload: header, rail tile and placeholder show the saved name (control: "BarkBot" before the rename)', s.value === 'BarkBot Two' && s.tiles.includes('BarkBot Two, Main Bot') && s.placeholder === 'Message BarkBot Two' && renames().length === 1, { writes: stub.writes, s });

  await into(); await key('End'); await typeIn('X'); await click(400, 300);
  await until(async () => renames().length > 1, 5000, 'the click-away rename to reach the stand-in').catch(() => {});
  const byClick = renames().length; // before nameSaved: that takes the focus from the field, which saves too
  await nameSaved(); s = await reload('BarkBot TwoX');
  check('click away: writes too, and a reload keeps it', byClick === 2 && renames().length === 2 && renames()[1]?.name === 'BarkBot TwoX' && s.tiles.includes('BarkBot TwoX, Main Bot') && legacyWrites().length === 0, { writes: stub.writes, s });

  // ── The bot store: today's bot moves in, additively; a record is checked, never trusted ─────
  wanted = 'the bot store';
  console.log('Behaviour · the bot store (the live page, against the stand-in Barkpark)');
  const S1 = '00000000-0000-4000-8000-0000000000c1', S2 = '00000000-0000-4000-8000-0000000000c2', FOREIGN = '00000000-0000-4000-8000-0000000000ff';
  const ids = () => stub.prefs.get('barkbot.bots')?.ids ?? [];
  const botKeys = () => [...stub.prefs.keys()].filter((k) => k.startsWith('barkbot.bot.'));
  // A page that fails to load (a 500) is a failed rule below, not a crash here.
  const showing = async (want) => {
    stub.opened = [];
    try { await open(`${base}/`); } catch {}
    await until(async () => (await live()).header === want, 15000, `the page to show "${want}"`).catch(() => {}); await wait(500);
    return live().catch(() => ({ header: null, tiles: [], rect: null }));
  };
  // Who this server is cannot be read (GET /v1/auth/token answers 500; task-7baccaa5734a64bd): no
  // conversation can be shown as ours, so the move-in takes none. A token read that worked is kept
  // for the life of the server, so the rule says something only if this load asked (the control).
  stub.sessions = [session(S1)]; stub.rows = [];
  freshStore({ name: 'Legacy Name' }); stub.failToken = 1000; const tok0 = stub.tokenReads;
  s = await showing('Legacy Name');
  const noToken = { asked: stub.tokenReads - tok0, record: stub.prefs.get(`barkbot.bot.${ids()[0]}`) ?? null, opened: stub.opened };
  stub.failToken = 0;
  check('who this server is to Barkpark cannot be read: today\'s bot moves in with no conversation, not the newest of its computer (control: this load asked who it is)', noToken.asked > 0 && noToken.record?.session_id === null && !noToken.opened.includes(S1), noToken);
  stub.sessions = [session(S1)]; stub.rows = [];
  freshStore({ name: 'Legacy Name' }); let w0 = stub.writes.length;
  s = await showing('Legacy Name');
  const moved = stub.writes.slice(w0);
  check('today\'s bot moves in: one bot with the legacy name and its conversation; one bot key and one add written, the legacy key never', s.tiles.filter((t) => !t.startsWith('Open account')).length === 1 && s.tiles.includes('Legacy Name, Main Bot') && stub.opened.includes(S1) && moved.filter((w) => w.method === 'PUT' && w.key.startsWith('barkbot.bot.')).length === 1 && moved.filter((w) => w.method === 'PATCH' && w.key === 'barkbot.bots').length === 1 && moved.filter((w) => w.key === 'barkbot.bot').length === 0 && stub.prefs.get('barkbot.bot')?.name === 'Legacy Name', { moved, opened: stub.opened, s });
  // An old saved name with spaces around it moves in trimmed: the record and the rail say 'Ada'.
  stub.sessions = [session(S1)]; stub.rows = [];
  freshStore({ name: '  Ada  ' });
  s = await showing('Ada');
  const padded = { record: stub.prefs.get(`barkbot.bot.${ids()[0]}`) ?? null, legacy: stub.prefs.get('barkbot.bot') ?? null };
  check('a legacy name padded with spaces moves in trimmed: the Main Bot record says "Ada", the rail shows "Ada, Main Bot", the legacy key is kept as it was', padded.record?.name === 'Ada' && s.header === 'Ada' && s.tiles.includes('Ada, Main Bot') && padded.legacy?.name === '  Ada  ', { padded, s });
  // Two first loads at once (two tabs) against an empty store: the same id, so one bot.
  freshStore({ name: 'Legacy Name' });
  await Promise.all([fetch(`${base}/`).then((r) => r.text()), fetch(`${base}/`).then((r) => r.text())]);
  check('two page loads at once against an empty store leave one bot, the same id, not two', ids().length === 1 && botKeys().length === 1 && botKeys()[0] === `barkbot.bot.${ids()[0]}`, { ids: ids(), keys: botKeys() });
  // Two loads at once doing the Main Bot's move-in (two tabs; task-cd587179698fa0d8): the stand-in
  // holds each one's read of its key until both have asked, so both read it as unset and both write
  // it; Barkpark refuses the second (412). That load reads the key again, finds a whole Main Bot of
  // this computer and shows it, with no line. A delay alone was not enough on a loaded runner
  // (run 44427107528: one PUT).
  const mainKey = `barkbot.bot.${ids()[0]}`; // the Main Bot the two loads above made: its id comes from the computer
  freshStore({ name: 'Legacy Name' }); const wPair = stub.writes.length;
  stub.readBarrier = { key: mainKey, n: 2, ms: 5000, held: [], timedOut: false };
  // Fetched from here, not the page: two loadChat calls from one page ran one after the other
  // (run 44374350336: one PUT), likely Chrome holding a second identical GET until the first ends.
  const pair = await Promise.all([fetch(`${base}/`).then((r) => r.text()), fetch(`${base}/`).then((r) => r.text())]);
  const timedOut = stub.readBarrier.timedOut; stub.readBarrier = null;
  const both = { taken: pair.map((h) => /another tab or device/.test(h)), named: pair.map((h) => h.includes('Legacy Name')), ids: ids(), puts: stub.writes.slice(wPair).filter((w) => w.method === 'PUT').map((w) => w.key) };
  // Without two PUTs to that key the race did not happen, and the rule below would say nothing.
  if (both.puts.length < 2 || both.puts.some((k) => k !== mainKey)) check('precondition for the two-loads rule: the race did not happen (both loads must read the Main Bot\'s key before either writes it, so two PUTs to it)', false, { ...both, mainKey, timedOut });
  else check('two loads at once that both move the Main Bot in: one write is refused (412), and both pages show the Main Bot with no line; its id is listed once', both.taken.every((t) => !t) && both.named.every(Boolean) && both.ids.length === 1 && `barkbot.bot.${both.ids[0]}` === mainKey, both);
  // A record is a claim: one naming a session not on its own computer, or a computer not the caller's, is dropped.
  const main = ids()[0]; const B = '7b0e1f2a-3c4d-4e5f-8a6b-7c8d9e0f1a2b', C = '8c1f2a3b-4d5e-4f6a-9b7c-8d9e0f1a2b3c';
  // Barkpark's list holds only the 50 most recently active sessions: 50 newer ones on another
  // computer push S1 and FOREIGN out of it, so each is judged by its own read.
  const OTHER_HOST = '00000000-0000-4000-8000-00000000beef';
  const fillers = Array.from({ length: 50 }, (_, i) => ({ ...session(`00000000-0000-4000-8000-1000000000${String(i).padStart(2, '0')}`, OTHER_HOST), last_active_at: `2026-11-15T10:${String(i).padStart(2, '0')}:00Z` }));
  const MANAGED = '00000000-0000-4000-8000-0000000000ee', D = '9d2a3b4c-5e6f-4a7b-8c8d-9e0f1a2b3c4d';
  stub.sessions = [session(S1), session(FOREIGN, OTHER_HOST), { ...session(MANAGED, null), execution_target: 'managed' }, ...fillers];
  stub.prefs.set('barkbot.bots', { ids: [B, D, C, main] });
  stub.prefs.set(`barkbot.bot.${D}`, rec('Managed', HOST_ID, MANAGED));
  stub.prefs.set(`barkbot.bot.${B}`, rec('Stranger', HOST_ID, FOREIGN));
  stub.prefs.set(`barkbot.bot.${C}`, rec('Elsewhere', OTHER_HOST, null));
  s = await showing('Legacy Name');
  const sentTo = () => [...stub.other, ...stub.to].filter((x) => x.includes(FOREIGN) || x.includes(MANAGED));
  check('a bot key naming a session Barkpark shows on another computer or as managed, or a computer not the caller\'s, is not shown and nothing is sent to that session (control below: a gone session keeps the bot)', !s.tiles.some((t) => /Stranger|Elsewhere|Managed/.test(t)) && s.header === 'Legacy Name' && !stub.opened.includes(FOREIGN) && !stub.opened.includes(MANAGED) && stub.opened.includes(S1) && sentTo().length === 0 && !listed().some((x) => x.id === FOREIGN || x.id === S1 || x.id === MANAGED), { tiles: s.tiles, opened: stub.opened, other: stub.other, to: stub.to });
  stub.sessions = [session(S1), session(S2), session(FOREIGN, OTHER_HOST), { ...session(MANAGED, null), execution_target: 'managed' }, ...fillers];
  stub.prefs.set(`barkbot.bot.${B}`, rec('Stranger', HOST_ID, S2));
  s = await showing('Stranger');
  check('control: the same bot with its own session is shown, first in the rail and open on that session', s.tiles.some((t) => t === 'Stranger') && s.header === 'Stranger' && stub.opened.includes(S2) && !s.tiles.some((t) => /Elsewhere|Managed/.test(t)), { tiles: s.tiles, opened: stub.opened });

  // A good bot is kept whatever Barkpark's list leaves out, and a failed pref read or write never
  // fails the page and never saves a guess (the review of #59: B1, B2, B3).
  const KEY = `barkbot.bot.${main}`;
  const alertLine = () => ev(() => document.querySelector('.chat-error')?.textContent ?? null);
  const since = (n) => stub.writes.slice(n);
  stub.sessions = [session(S1), ...fillers];
  freshStore({ name: 'Legacy Name' }); stub.prefs.set('barkbot.bots', { ids: [main] }); stub.prefs.set(KEY, rec('Renamed Later', HOST_ID, S1));
  w0 = stub.writes.length; stub.shown = [];
  s = await showing('Renamed Later'); field = s.rect;
  check('a bot whose conversation is past Barkpark\'s 50 most recent keeps its name and opens that conversation, read on its own (control: the list leaves it out)', s.header === 'Renamed Later' && stub.opened.includes(S1) && stub.shown.includes(S1) && !listed().some((x) => x.id === S1) && since(w0).length === 0, { header: s.header, opened: stub.opened, shown: stub.shown, writes: since(w0) });
  await into(); await key('End'); await typeIn(' Again'); await key('Enter');
  await until(() => since(w0).length > 0, 5000, 'the rename to reach the stand-in').catch(() => {});
  check('… and a rename of it still saves, to its own key, keeping its conversation', since(w0).length === 1 && since(w0)[0].key === KEY && stub.prefs.get(KEY)?.name === 'Renamed Later Again' && stub.prefs.get(KEY)?.session_id === S1, { writes: since(w0), alert: await alertLine() });
  await nameSaved();
  stub.sessions = [{ ...session(S1), archived_at: '2026-11-15T11:00:00Z' }];
  stub.prefs.set(KEY, rec('Renamed Later', HOST_ID, S1));
  s = await showing('Renamed Later');
  const shut = { header: s.header, opened: [...stub.opened] };
  const shut0 = stub.sent.length;
  await ev(() => document.querySelector('.prompt').focus()); await page.send('Input.insertText', { text: 'hello again' }); await key('Enter');
  await until(() => stub.sent.length > shut0, 10000, 'the message to reach the stand-in');
  const newSid = stub.made.at(-1), madeOn = stub.sessions.find((x) => x.id === newSid)?.execution_host_id;
  check('a bot whose conversation was archived keeps its name and opens none; the next message starts a fresh one on its computer and saves its id in the bot', shut.header === 'Renamed Later' && shut.opened.length === 0 && !!newSid && madeOn === HOST_ID && stub.to.at(-1) === newSid && stub.prefs.get(KEY)?.session_id === newSid && stub.prefs.get(KEY)?.name === 'Renamed Later', { shut, newSid, madeOn, to: stub.to.slice(-1), record: stub.prefs.get(KEY) });
  check('the Main Bot\'s new conversation names no bot folder: it works in the computer\'s shared root, as today\'s bot always has', !!newSid && stub.bodies.findLast((x) => x.id === newSid) && !('bot_folder' in stub.bodies.findLast((x) => x.id === newSid).body), { body: stub.bodies.findLast((x) => x.id === newSid) });
  // The same shared code for the Main Bot, whose conversation has no folder: never the folder line.
  const un0 = stub.sent.length, unRef0 = stub.refused.length, unPost0 = stub.keyed.length, wasUnsupported = stub.unsupported;
  const mainBox = () => ev(() => {
    const p = document.querySelector('.prompt');
    return { bot: p?.dataset.bot, box: p?.innerText.trim(), focused: p === document.activeElement,
      refusedLine: document.querySelector('.composer-refused')?.textContent ?? null, errorLine: document.querySelector('.chat-error')?.textContent ?? null };
  });
  try {
    stub.unsupported = true;
    await ev(() => document.querySelector('.prompt').focus()); await page.send('Input.insertText', { text: 'hello host' });
    const heldFirst = await enterWhenFree(ev, async (k) => {
      const b = await mainBox();
      if (b.bot !== main || !b.focused || b.box !== 'hello host' || b.refusedLine !== null || b.errorLine !== null || stub.keyed.length !== unPost0 || stub.refused.length !== unRef0 || stub.sent.length !== un0) throw new Error('Wrong state before Enter on Main');
      await key(k);
    });
    await until(async () => {
      const b = await mainBox();
      return stub.refused.length > unRef0 && b.bot === main && b.box === 'hello host' && (b.errorLine !== null || b.refusedLine !== null);
    }, 10000, "the Main Bot's refused message to answer");
    const un = { heldFirst, ...await mainBox(), posts: stub.keyed.slice(unPost0), sent: stub.sent.length - un0, refused: stub.refused.length - unRef0 };
    check("the Main Bot refused with Barkpark's shared chat_unsupported: the page says in plain words that it was not sent, never the bot-folder line, and nothing is sent",
      un.refused === 1 && un.sent === 0 && un.posts.length === 1 && un.posts[0].to === newSid && un.posts[0].content === 'hello host' && stub.refused[unRef0].unsupported?.content === 'hello host'
      && !/folder|newer chat host/.test(`${un.refusedLine ?? ''} ${un.errorLine ?? ''}`) && /was not sent: the bot's computer cannot run this conversation/.test(un.errorLine ?? ''), un);
  } finally {
    stub.unsupported = wasUnsupported;
    await ev(() => { const p = document.querySelector('.prompt'); p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); });
  }
  stub.prefs.set(KEY, rec('Renamed Later', HOST_ID, '00000000-0000-4000-8000-0000000000d9'));
  w0 = stub.writes.length; s = await showing('Renamed Later');
  check('a bot whose conversation Barkpark does not know (404) keeps its name, opens none and writes nothing', s.header === 'Renamed Later' && stub.opened.length === 0 && since(w0).length === 0, { header: s.header, opened: stub.opened, writes: since(w0) });

  stub.sessions = [session(S1)];
  freshStore({ name: 'Legacy Name' }); stub.fail.set('GET barkbot.bot', 500);
  w0 = stub.writes.length;
  s = await showing('BarkBot');
  const failedRead = { header: s.header, alert: await alertLine(), writes: since(w0) };
  stub.fail.clear();
  s = await showing('Legacy Name');
  check('one failed read of today\'s name writes nothing and says so; the next load, whose read works, moves the bot in with that name (control: the first load showed BarkBot)', failedRead.header === 'BarkBot' && failedRead.writes.length === 0 && /could not be read/.test(failedRead.alert ?? '') && s.header === 'Legacy Name' && stub.prefs.get(KEY)?.name === 'Legacy Name' && ids().join() === main, { failedRead, header: s.header, record: stub.prefs.get(KEY), ids: ids() });
  // A prefs answer that is not that key's answer is a failed read too: no default saved over the name (prefs-shape.mjs).
  if (want('prefs-shape')) await prefsShape({ check, stub, freshStore, showing, alertLine, since, KEY, ids, main, restore: 'Legacy Name' });
  wanted = 'the bot store';

  stub.fail.set('GET barkbot.bots', 500); w0 = stub.writes.length;
  let status = (await fetch(`${base}/`)).status;
  s = await showing('Legacy Name');
  check('a failed read of the bot list: the page still opens, on today\'s bot from memory, says so in one plain line, and writes nothing', status === 200 && s.header === 'Legacy Name' && /could not be read/.test((await alertLine()) ?? '') && since(w0).length === 0, { status, header: s.header, alert: await alertLine(), writes: since(w0) });
  check('… and, the store being there, it opens no conversation: the newest one on the computer may be another bot\'s', stub.opened.length === 0, { opened: stub.opened });

  stub.fail.clear(); freshStore({ name: 'Legacy Name' }); stub.fail.set(`PUT ${KEY}`, 500); w0 = stub.writes.length;
  status = (await fetch(`${base}/`)).status;
  s = await showing('Legacy Name');
  check('a failed save of the Main Bot: the page still opens with it, says it was not saved, and adds no id for a record that is not there', status === 200 && s.header === 'Legacy Name' && /could not be saved/.test((await alertLine()) ?? '') && ids().length === 0 && !stub.prefs.has(KEY) && since(w0).every((w) => w.method === 'PUT'), { status, header: s.header, alert: await alertLine(), ids: ids(), writes: since(w0) });

  stub.fail.clear(); freshStore({ name: 'Legacy Name' }); stub.fail.set('PATCH barkbot.bots', 500);
  s = await showing('Legacy Name');
  const left = { header: s.header, alert: await alertLine(), record: stub.prefs.get(KEY)?.name, ids: [...ids()] };
  stub.fail.clear();
  stub.prefs.set(KEY, { ...stub.prefs.get(KEY), name: 'Kept Name' }); // as a rename in between would save it
  w0 = stub.writes.length;
  s = await showing('Kept Name');
  check('a save whose list add failed leaves a record with no list entry and says so; the next load adds its id and keeps the record as it is now, never written over', left.header === 'Legacy Name' && /could not be saved/.test(left.alert ?? '') && left.record === 'Legacy Name' && left.ids.length === 0 && ids().join() === main && s.header === 'Kept Name' && stub.prefs.get(KEY)?.name === 'Kept Name' && since(w0).filter((w) => w.method === 'PUT').length === 0, { left, header: s.header, ids: ids(), writes: since(w0) });

  // A made bot listed twice: Rail draws the Main Bot once whatever the list holds, so the twice-listed
  // id must be a made bot's, or the rule would hold without the list's dedupe (rev63, mutant #176 on #171).
  const TWICE = 'b1c2d3e4-5f6a-4b7c-8d9e-0f1a2b3c4d5e';
  // Named as the Main Bot, so the rule also tells the Main Bot by its id, not its name (rev63, mutant #182 on #171).
  stub.prefs.set(`barkbot.bot.${TWICE}`, rec('Kept Name', HOST_ID, null));
  stub.prefs.set('barkbot.bots', { ids: [main, TWICE, TWICE] });
  s = await showing('Kept Name');
  check('an id twice in the list is one bot in the rail: a made bot listed twice, named as the Main Bot, has one plain tile, next to the one Main Bot', s.tiles.filter((t) => t === 'Kept Name').length === 1 && s.tiles.filter((t) => t === 'Kept Name, Main Bot').length === 1, { tiles: s.tiles });
  stub.prefs.delete(`barkbot.bot.${TWICE}`);
  const many = Array.from({ length: 60 }, (_, i) => `a0000000-0000-4000-8000-0000000000${i.toString(16).padStart(2, '0')}`);
  many.forEach((id, i) => stub.prefs.set(`barkbot.bot.${id}`, rec(`Bot ${i}`, HOST_ID, null)));
  stub.prefs.set('barkbot.bots', { ids: [main, ...many] });
  const r0 = stub.readKeys.length; w0 = stub.writes.length;
  s = await showing('Kept Name');
  const recordReads = stub.readKeys.slice(r0).filter((k) => k.startsWith('barkbot.bot.')).length, tiles = s.tiles.filter((t) => t === 'Kept Name, Main Bot' || /^Bot \d+$/.test(t));
  check('one page load reads at most 50 bot records: the first 50 in the list are shown, the rest stay in the list untouched', recordReads === 50 && tiles.length === 50 && tiles.at(-1) === 'Bot 48' && ids().length === 61 && since(w0).length === 0, { recordReads, tiles: tiles.length, last: tiles.at(-1), ids: ids().length, writes: since(w0) });
  // Ten bots on the live rail: Meta held shows hints on the first nine only (cmd-hints.mjs).
  stub.prefs.set('barkbot.bots', { ids: [main, ...many.slice(0, 9)] });
  await showing('Kept Name');
  if (want('cmd-hints')) await cmdHintsTen({ check, precondition, ev, wait, windowFocus, page });
  // Fourteen bots in a 720-tall window: the list scrolls and the foot stays on screen; three draw as captured (rail-many.mjs).
  if (want('rail-many')) await railMany({ check, precondition, ev, wait, until, page, show: async (n) => { stub.prefs.set('barkbot.bots', { ids: [main, ...many.slice(0, n - 1)] }); await showing('Kept Name'); } });
  // The page is no higher or wider than what is seen on it with fourteen bots either (page-still.mjs; the conversation's part is further down).
  if (want('page-still')) await pageStill({ check, precondition, ev, until, wait, windowFocus, page, bots: async (n) => { stub.prefs.set('barkbot.bots', { ids: [main, ...many.slice(0, n - 1)] }); await showing('Kept Name'); } });
  // A 390-wide phone: the rail is a drawer behind the Bots button and the transcript spans the window (rail-phone.mjs).
  if (want('rail-phone')) await railPhone({ check, precondition, ev, wait, until, page, click, show: async (n) => { stub.prefs.set('barkbot.bots', { ids: [main, ...many.slice(0, n - 1)] }); await showing('Kept Name'); } });
  // Show in rail off in Settings > General takes a bot's tile out and ⌘ digits skip it, through a reload (rail-hide.mjs).
  if (want('rail-hide')) await railHide({ check, precondition, ev, wait, until, page, show: async (n) => { stub.prefs.set('barkbot.bots', { ids: [main, ...many.slice(0, n - 1)] }); await showing('Kept Name'); } });
  // A hidden bot opened with ⌘K keeps a tile labelled ', Hidden', current and the Tab stop, until another bot is picked (rail-hidden-open.mjs).
  if (want('rail-hidden-open')) await retry(() => railHiddenOpen({ check, precondition, ev, wait, until, page, show: async (n) => { stub.prefs.set('barkbot.bots', { ids: [main, ...many.slice(0, n - 1)] }); await showing('Kept Name'); } }));
  // A 120-character bot name: the pill stops short of Share and the name ends in an ellipsis (pill-long-name.mjs).
  const mainRecord = stub.prefs.get(KEY);
  stub.prefs.set('barkbot.bots', { ids: [main] });
  if (want('pill-long-name')) await pillLongName({ check, precondition, ev, wait, page, show: async (name) => { stub.prefs.set(KEY, { ...mainRecord, name }); await showing(name); } });
  stub.prefs.set(KEY, mainRecord);
  // Forty bots, every read held 150 ms: their records are read at most 8 at a time, in rail order (rail-reads.mjs).
  if (want('rail-reads')) await railReads({ check, precondition, wait, until, live, stub, ids: [main, ...many], names: (i) => (i === 0 ? 'Kept Name, Main Bot' : `Bot ${i - 1}`), load: async (list) => { stub.prefs.set('barkbot.bots', { ids: list }); await showing('Kept Name'); } });
  stub.sessions = []; freshStore(); stub.fail.clear(); stub.sent = []; stub.to = []; stub.made = []; stub.shown = []; stub.bodies = [];

  // The bot's computer stops and comes back while the page is open (seen live 2026-11-11: a
  // message sent to a stopped computer showed no reply and no reason).
  // ── Create makes a bot (task-b7245cbd7634c631; traces/2026-11-08-create-oracle.json) ──────
  wanted = 'Create makes a bot';
  const createSection = wanted;
  console.log('Behaviour · Create makes a bot (the live page, against the stand-in Barkpark)');
  stub.sessions = [session(S1)]; stub.rows = []; freshStore();
  await showing('BarkBot');
  const pinned = () => ev(() => [...document.querySelectorAll('.rail-list .rail-tile')].map((t) => t.getAttribute('aria-label')));
  // The main slot: Create must leave the Main Bot there (task-b04631fa0d533e9a, rev63 on #171).
  const mainSlot = () => ev(() => [...document.querySelectorAll('.rail-main .rail-tile')].map((t) => t.getAttribute('aria-label')));
  const dialog = () => ev(() => !!document.querySelector('.dialog.new-bot'));
  const openDialog = async () => { const at = await ev(() => { const r = document.querySelector('button[aria-label="New Bot"]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }); await click(...at); await until(dialog, 5000, 'the New Bot dialog'); };
  const press = async (label) => { const at = await ev((l) => { const b = [...document.querySelectorAll('.dialog.new-bot button')].find((x) => x.textContent.trim() === l || x.getAttribute('aria-label') === l); const r = b?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, label); if (at) await click(...at); };
  // A kept draft is selected first, so the typed name replaces it.
  const typeName = async (t) => { await ev(() => { const i = document.querySelector('.new-bot-name'); i.focus(); i.select(); }); await page.send('Input.insertText', { text: t }); await wait(30); };
  const w1 = stub.writes.length, c1 = stub.made.length, railBefore = await pinned();
  await openDialog(); await key('Escape'); await wait(200);
  await openDialog(); await press('Close dialog'); await wait(200);
  await openDialog(); await typeName('Pip'); await press('Cancel'); await wait(200);
  await openDialog(); await typeName('   '); await press('Create'); await key('Enter'); await wait(300);
  const quiet = stub.writes.slice(w1);
  check('Cancel, Close dialog, Escape and Create with only spaces write nothing (control: the next rule\'s Create writes)', quiet.length === 0 && stub.made.length === c1 && JSON.stringify(await pinned()) === JSON.stringify(railBefore), { quiet, created: stub.made.slice(c1), railBefore });
  await key('Escape'); await wait(200);
  // The real Create. Barkpark's answer is held 400 ms, so the label in flight can be seen.
  stub.createDelay = 400;
  await openDialog(); await typeName('Pip');
  // The span is the click on Create to the tile's node in the rail, as the oracle trace measured it
  // (traces/2026-11-08-create-oracle.json: add rail listitem at 1150.9 ms). It is armed inside the
  // page in the same evaluate that clicks, so no CDP round trip from Node sits inside it; the label
  // in flight is seen by the same observer, not read by Node after a wait.
  const w2 = stub.writes.length;
  await ev(() => {
    window.__tileAt = null; window.__creating = false;
    const button = [...document.querySelectorAll('.dialog.new-bot button')].find((b) => b.textContent.trim() === 'Create');
    const t0 = performance.now(); window.__t0 = t0;
    new MutationObserver((_, o) => {
      if ([...document.querySelectorAll('.dialog.new-bot button')].some((b) => b.textContent.trim() === 'Creating…')) window.__creating = true;
      if ([...document.querySelectorAll('.rail-tile')].some((t) => t.getAttribute('aria-label') === 'Pip')) { window.__tileAt = performance.now() - t0; o.disconnect(); }
    }).observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
    button.click();
  });
  await until(() => ev(() => window.__tileAt !== null), 10000, 'the new tile').catch(() => {});
  const label = (await ev(() => window.__creating)) ? 'Creating…' : null;
  // Where the span went: each request in it, from the click (ms in, ms long).
  const tileNet = await ev(() => performance.getEntriesByType('resource').filter((e) => e.startTime >= window.__t0 && e.startTime <= window.__t0 + (window.__tileAt ?? 0)).map((e) => [e.name.replace(location.origin, '').slice(0, 60), Math.round(e.startTime - window.__t0), Math.round(e.duration)]));
  await until(async () => (await live()).header === 'Pip', 10000, 'the new bot to open').catch(() => {});
  await wait(500);
  stub.createDelay = 0;
  const pipId = await ev(() => new URLSearchParams(location.search).get('bot'));
  const made2 = stub.writes.slice(w2);
  const railAfter = await pinned(), mainAfter = await mainSlot(), tileAt = await ev(() => window.__tileAt);
  const empty = await ev(() => document.querySelectorAll('.bubble').length === 0);
  check('Create with a name adds one tile at the end of Pinned Bots, keeps the Main Bot in the main slot, and opens that bot\'s empty conversation', railAfter.length === railBefore.length + 1 && railAfter.at(-1) === 'Pip' && JSON.stringify(mainAfter) === JSON.stringify(['BarkBot, Main Bot']) && (await live()).header === 'Pip' && empty && !(await dialog()), { before: railBefore, after: railAfter, mainAfter, pipId });
  check('control: that Create wrote one bot key and one add, and made no Barkpark conversation (its first message makes it)', made2.filter((w) => w.method === 'PUT' && w.key === `barkbot.bot.${pipId}`).length === 1 && made2.filter((w) => w.method === 'PATCH' && w.key === 'barkbot.bots').length === 1 && made2.length === 2 && stub.made.length === c1 && stub.prefs.get(`barkbot.bot.${pipId}`)?.session_id === null, { made2, made: stub.made.slice(c1) });
  check('Create reads Creating… while the writes are in flight, and the tile lands no later than the oracle\'s 1151 ms', label === 'Creating…' && typeof tileAt === 'number' && tileAt <= 1151, { label, tileAt, tileNet });
  const here = await ev(() => location.href);
  stub.opened = []; await open(here);
  await until(async () => (await live()).header === 'Pip', 15000, 'the reloaded page').catch(() => {}); await wait(500);
  const again = await pinned(), mainAgain = await mainSlot();
  check('a reload shows the tile and the bot, still with no conversation made, and the Main Bot in the main slot', again.at(-1) === 'Pip' && JSON.stringify(mainAgain) === JSON.stringify(['BarkBot, Main Bot']) && (await live()).header === 'Pip' && stub.opened.length === 0 && stub.made.length === c1, { again, mainAgain, opened: stub.opened, here });
  const pipMade0 = stub.made.length, pipSent0 = stub.sent.length;
  await ev(() => document.querySelector('.prompt').focus()); await page.send('Input.insertText', { text: 'hello pip' }); await key('Enter');
  await until(() => stub.sent.length > pipSent0, 10000, 'Pip\'s first message').catch(() => {});
  const pipSession = stub.made.at(-1);
  check('Pip\'s first message makes its one conversation on the computer, saves it in Pip\'s record, and goes there', stub.made.length === pipMade0 + 1 && stub.prefs.get(`barkbot.bot.${pipId}`)?.session_id === pipSession && stub.to.at(-1) === pipSession, { made: stub.made.slice(pipMade0), record: stub.prefs.get(`barkbot.bot.${pipId}`), to: stub.to.slice(-1) });

  const pipBody = stub.bodies.findLast((x) => x.id === pipSession)?.body;
  check('a made bot\'s first conversation asks for its own folder: bot- and the first 8 hex of its id, one segment Barkpark takes', pipBody?.bot_folder === `bot-${pipId.slice(0, 8)}` && /^[a-z0-9][a-z0-9-]{0,39}$/.test(pipBody.bot_folder) && pipBody.provider === 'claude' && pipBody.execution_target === 'registered_host', { pipBody, pipId });
  // A host without bot folders and a provider that is not ready give the same 422.
  const folderAdvice = "The bot's computer cannot run this conversation, so nothing was sent — check its setup (bp on PATH, Claude installed and signed in), restart barkpark-chat-host there, and update it only if it lacks bot folders.";
  const folderRefusal = async (id, draft, kind, whileOpening) => {
    const record = () => stub.prefs.get(`barkbot.bot.${id}`)?.session_id;
    const before = record(), folder = `bot-${id.slice(0, 8)}`;
    const inFolder = (sid) => stub.sessions.some((s) => s.id === sid && s.bot_folder === folder);
    if (kind === 'unsupported' ? !inFolder(before) : before !== null) throw new Error('Wrong starting conversation for ' + draft);
    const box = () => ev(() => {
      const p = document.querySelector('.composer-wrap:not(.composer-opening) .prompt');
      const opening = document.querySelector('.composer-opening');
      return { bot: p?.dataset.bot, words: p?.innerText.trim(), focused: p === document.activeElement,
        opening: opening ? opening.querySelector('.prompt')?.dataset.bot || 'unknown' : null,
        lines: [...document.querySelectorAll('.composer-refused')].map((el) => el.textContent) };
    });
    const saved = { noFolders: stub.noFolders, unsupported: stub.unsupported, slowNew: stub.slowNew, holdUnsupported: stub.holdUnsupported };
    const m = stub.made.length, s = stub.sent.length, r = stub.refused.length, k = stub.keyed.length;
    const untouched = () => stub.keyed.length === k && stub.refused.length === r && stub.sent.length === s;
    let release;
    try {
      await until(async () => { const b = await box(); return b.bot === id && !b.opening && b.words === '' && !b.lines.length; }, 10000, 'an empty box before ' + draft);
      await ev(() => document.querySelector('.prompt').focus());
      await page.send('Input.insertText', { text: draft });
      const start = await box();
      if (start.bot !== id || start.opening || !start.focused || start.words !== draft || start.lines.length || !untouched() || stub.made.length !== m || record() !== before) throw new Error('Wrong state before Enter for ' + draft);
      stub.noFolders = kind === 'folder'; stub.unsupported = kind === 'unsupported'; stub.slowNew = !!whileOpening;
      stub.holdUnsupported = new Promise((resolve) => { release = resolve; });
      await key('Enter');
      let picked = null;
      if (whileOpening) {
        await until(() => stub.made.length === m + 1 && record() === stub.made[m] && stub.slow.has(record()), 10000, 'the new conversation held before its stream opens');
        const waiting = await box();
        if (!untouched() || waiting.bot !== id || waiting.words !== '' || waiting.lines.length || waiting.opening) throw new Error('Expected the first message to be waiting before the pick');
        picked = await whileOpening();
        if (!untouched()) throw new Error('The message went before the stream was released');
        stub.slow.delete(stub.made[m]);
      }
      // See the draft leave before letting this answer put it back, even on a fast machine.
      await until(() => stub.refused.length > r, 15000, 'the request for ' + draft);
      const pending = await box();
      if (pending.bot !== id || pending.words !== '' || pending.lines.length || pending.opening !== picked) throw new Error('Wrong box before the refusal for ' + draft);
      release();
      await until(async () => {
        const b = await box();
        return stub.refused.length > r && !b.opening && b.bot === id && b.words === draft && b.lines.length > 0;
      }, 15000, 'the refusal and returned words for ' + draft);
      const result = await box(), sid = record(), posts = stub.keyed.slice(k), refused = stub.refused.slice(r);
      const made = stub.bodies.filter((x) => stub.made.slice(m).includes(x.id)).map((x) => x.body.bot_folder);
      const same = before ? sid === before && stub.made.length === m : stub.made.length === m + 1 && sid === stub.made[m] && made.length === 1 && made[0] === folder && /^bot-[0-9a-f]{8}$/.test(folder);
      check(draft + ' stays in the box after one refusal in its own folder, with no other attempt',
        same && inFolder(sid) && posts.length === 1 && posts[0].to === sid && posts[0].content === draft && stub.sent.length === s
        && refused.length === 1 && refused[0][kind]?.content === draft && !result.opening && result.bot === id && result.words === draft, { before, sid, made, posts, refused, result });
      check(draft + ' explains why nothing went and asks to check setup, Claude sign-in and folder support', result.lines.length === 1 && result.lines[0] === folderAdvice, result);
      return result;
    } finally {
      release?.();
      Object.assign(stub, saved);
      if (whileOpening) stub.made.slice(m).forEach((sid) => stub.slow.delete(sid));
      await ev((id) => { const p = document.querySelector('.composer-wrap:not(.composer-opening) .prompt'); if (p?.dataset.bot === id) { p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); } }, id);
    }
  };
  if (await dialog() || (await live()).header !== 'Pip') throw new Error('Expected Pip before creating Fern');
  await openDialog(); await typeName('Fern');
  if (!await ev(() => document.querySelector('.new-bot-name')?.value === 'Fern')) throw new Error('Expected Fern before Create');
  await press('Create');
  await until(async () => (await live()).header === 'Fern' && !await dialog(), 10000, 'Fern to open');
  const fernId = await ev(() => new URLSearchParams(location.search).get('bot'));
  if (!fernId || stub.prefs.get(`barkbot.bot.${fernId}`)?.name !== 'Fern') throw new Error('Expected the new Fern record');
  await folderRefusal(fernId, 'hello fern', 'folder');
  await folderRefusal(fernId, 'another message for fern', 'unsupported');

  // What Create refuses, and a Create that fails half-way: nothing is left behind.
  const failLine = () => ev(() => document.querySelector('.new-bot-failed')?.textContent ?? null);
  const tryCreate = async (name) => { const w = stub.writes.length, m = stub.made.length; await openDialog(); await typeName(name); await press('Create'); await until(async () => (await failLine()) !== null || !(await dialog()), 10000, `Create ${name} to answer`).catch(() => {}); await wait(300); const out = { line: await failLine(), open: await dialog(), writes: stub.writes.slice(w), made: stub.made.slice(m), keys: [...stub.prefs].filter(([k, v]) => k.startsWith('barkbot.bot.') && v?.name === name).length }; await key('Escape'); await wait(200); return out; };
  stub.fail.set('PATCH barkbot.bots', 500);
  let tc = await tryCreate('Ghost');
  stub.fail.clear();
  check('a Create whose list add fails says so in the dialog, makes no Barkpark conversation, and leaves no record behind', /not made/.test(tc.line ?? '') && tc.open && tc.made.length === 0 && tc.keys === 0 && tc.writes.some((w) => w.method === 'DELETE'), tc);
  const odd = await ev(async (id) => { const m = await import('/src/chat/api.ts'); const out = []; for (const d of [{ name: 'Odd', shape: '<svg onload=x>' }, { name: 'Odd', colour: 'url(javascript:x)' }]) { try { await m.createBot({ data: d }); out.push('made'); } catch (e) { out.push(String(e?.message ?? e)); } } return out; });
  check('Create refuses a shape or colour that is not one of the dialog\'s own, and writes nothing', odd.length === 2 && odd.every((x) => x !== 'made') && ![...stub.prefs].some(([k, v]) => k.startsWith('barkbot.bot.') && v?.name === 'Odd'), { odd });
  if (want('create-lost')) await createLost({ check, ev, stub, ids, live, until, wait, key, openDialog, typeName, press, failLine, dialog });
  const once = want('create-once');
  if (once) await enterCreates({ check, ev, stub, ids, until, wait, key, openDialog, typeName, dialog });
  // Create new Bot names its computer, and says when it is unreachable now (create-computer.mjs).
  if (want('create-computer')) await createComputer({ check, precondition, ev, stub, host, ids, until, wait, key, openDialog, typeName, press, dialog });
  // It begins after a made bot. Without create-once, Ghost above is still half-made, and the dialog rightly opens holding it: make it now.
  if (want('new-bot-draft') && !once) await tryCreate('Ghost');
  if (want('new-bot-draft')) await newBotDraft({ check, precondition, ev, stub, until, wait, key, openDialog, typeName, press, dialog });
  if (want('create-first')) await createFirst({ check, precondition, ev, stub, page, live, until, wait, key, openDialog, typeName, press, dialog, reload: reloadPage });
  // Connect apps' Bot templates: a pick fills Create new Bot, and its opening words lie unsent in the new bot's Prompt (bot-templates.mjs).
  if (want('bot-templates')) await retry(() => botTemplates({ check, precondition, ev, stub, page, open, base, live, click, until, wait, key, press, dialog }));
  if (want('quiet-stream')) await quietStream({ check, stub, ev, page, live, until, wait, key, openDialog, typeName, press });
  wanted = createSection;
  // A made bot's folder comes from its id: an id that gives none makes no conversation (never the
  // shared root in its place); upper-case hex is read as lower.
  const folderMade0 = stub.made.length;
  const folderTry = await ev(async ([hostId, upper]) => { const m = await import('/src/chat/api.ts'); const out = []; for (const botId of ['not-a-bot-id', upper]) { try { await m.startChat({ data: { hostId, botId } }); out.push('made'); } catch (e) { out.push(String(e?.message ?? e)); } } return out; }, [stub.hosts[0].id, pipId.toUpperCase()]);
  const folderBodies = stub.made.slice(folderMade0).map((id) => stub.bodies.findLast((x) => x.id === id)?.body.bot_folder ?? null);
  check("a made bot whose id gives no folder makes no conversation and says so plainly; an upper-case id is read as lower and gets the bot's own folder", /no folder/.test(folderTry[0]) && folderTry[1] === 'made' && JSON.stringify(folderBodies) === JSON.stringify([`bot-${pipId.slice(0, 8)}`]), { folderTry, folderBodies });
  // 50 bots that each show: a listed id with no record is no bot (task-c95974b430641fe6).
  const full = [...ids()]; for (let i = full.length; i < 50; i++) { const id = crypto.randomUUID(); full.push(id); stub.prefs.set(`barkbot.bot.${id}`, rec(`Full ${i}`, HOST_ID, null)); }
  stub.prefs.set('barkbot.bots', { ids: full });
  tc = await tryCreate('Over');
  check('with 50 bots listed (the most one load shows), Create refuses in one plain line and writes nothing, makes no conversation', /50 bots/.test(tc.line ?? '') && tc.open && tc.writes.length === 0 && tc.made.length === 0, tc);
  stub.hosts = []; stub.opened = []; await open(`${base}/`); await until(async () => (await live()).header === 'BarkBot', 15000, 'the page with no computer').catch(() => {}); await wait(300);
  const lone = await ev(() => ({ main: [...document.querySelectorAll('.rail-main .rail-tile')].map((t) => t.getAttribute('aria-label')), pinned: [...document.querySelectorAll('.rail-list .rail-tile')].map((t) => t.getAttribute('aria-label')) }));
  check("with no computer enrolled, today's bot sits alone in the main slot: its tile reads 'BarkBot, Main Bot' and Pinned Bots is empty", JSON.stringify(lone.main) === JSON.stringify(['BarkBot, Main Bot']) && lone.pinned.length === 0, lone);
  const mainPrompt = '.convo > .composer-wrap .prompt[aria-label="Prompt"]';
  const tryPrompt = async (text) => {
    const focused = await ev((q) => { const p = document.querySelector(q); p.focus(); return document.activeElement === p; }, mainPrompt);
    await page.send('Input.insertText', { text }); await wait(300);
    return ev((q, text, focused) => {
      const p = document.querySelector(q), box = p.closest('.composer-wrap');
      const saved = Object.keys(localStorage).some((k) => /^barkbot\.(draft|own)\./.test(k) && localStorage.getItem(k)?.includes(text));
      return { focused, stillFocused: document.activeElement === p, inert: box.inert, visible: p.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
        editable: p.isContentEditable, empty: !p.textContent.trim(), typed: p.textContent === text, saved };
    }, mainPrompt, text, focused);
  };
  const enroll = await ev(() => document.querySelector('.load-empty-check')?.closest('.chat-note')?.innerText);
  const sentBeforeEnroll = stub.sent.length, madeBeforeEnroll = stub.made.length;
  const closed = await tryPrompt('before enrollment');
  check('without a computer the enrollment steps show and Prompt cannot take focus, keep a draft or send',
    /none named BarkBot Mac is enrolled.*npm run host:enroll.*then npm run host.*Check again/s.test(enroll) &&
    closed.inert && !closed.visible && !closed.focused && !closed.stillFocused && closed.empty && !closed.saved &&
    stub.sent.length === sentBeforeEnroll && stub.made.length === madeBeforeEnroll, closed);
  tc = await tryCreate('Lonely');
  stub.hosts = host(true);
  check('with no computer enrolled, Create refuses in one plain line (a bot works on a computer) and writes nothing', /no(ne)? .*enrolled|npm run host:enroll/.test(tc.line ?? '') && tc.open && tc.writes.length === 0 && tc.made.length === 0, tc);
  await ev(() => document.querySelector('.load-empty-check').click());
  await until(() => ev((id) => document.querySelector('[data-transcript]')?.dataset.hostId === id, HOST_ID), 15000, 'the named computer after Check again');
  const enrolled = await tryPrompt('after enrollment');
  check('Check again on the same page restores a visible, editable Prompt for the enrolled computer',
    !enrolled.inert && enrolled.visible && enrolled.editable && enrolled.focused && enrolled.stillFocused && enrolled.typed &&
    stub.sent.length === sentBeforeEnroll, enrolled);
  await ev((q) => { const p = document.querySelector(q); p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); }, mainPrompt);
  // Only another computer enrolled: "none is enrolled" would be false, so the line names the one Create needs.
  stub.hosts = [{ id: '00000000-0000-4000-8000-0000000000b2', name: 'Other Mac', online: true, enrolled: true, revoked: false }]; stub.opened = [];
  await open(`${base}/`); await until(async () => (await live()).header === 'BarkBot', 15000, 'the page with only another computer').catch(() => {}); await wait(300);
  tc = await tryCreate('Elsewhere');
  stub.hosts = host(true);
  check('with only another computer enrolled, Create refuses in one plain line naming BarkBot Mac and writes nothing', /BarkBot Mac/.test(tc.line ?? '') && !/none is enrolled/.test(tc.line ?? '') && tc.open && tc.writes.length === 0 && tc.made.length === 0, tc);

  // ── Two bots never share a folder (task-c7929f26e51c447a) ──────────────────────────────────
  // A folder is bot- and the first 8 hex of the bot's id, so Create's new id must not share them
  // with a bot already listed. MINT seeds the ids Create tries first; Create takes up to 8.
  {
    const A = 'abcdef12-1111-4111-8111-111111111111', clash = (n) => `abcdef12-${String(n).padStart(4, '0')}-4222-8222-222222222222`, C = '0badc0de-3333-4333-8333-333333333333';
    const folder = (id) => `bot-${id.slice(0, 8)}`;
    const make = async (lines, seed = () => {}) => {
      writeFileSync(MINT, lines.join('\n'));
      freshStore(); stub.prefs.set('barkbot.bots', { ids: [A] }); stub.prefs.set(`barkbot.bot.${A}`, rec('Ada', HOST_ID, null)); seed(); const w = stub.writes.length;
      const out = await ev(async () => { const m = await import('/src/chat/api.ts'); try { return { id: (await m.createBot({ data: { name: 'Twin' } })).id }; } catch (e) { return { refused: String(e?.message ?? e) }; } });
      return { ...out, ids: ids(), writes: stub.writes.slice(w).map((x) => `${x.method} ${x.key}`) };
    };
    let t = await make([C]);
    check('control: Create takes the first id it is given when its folder is free', t.id === C && t.ids.join() === [A, C].join(), t);
    t = await make([clash(1), C]);
    check("Create's first id shares its folder with a listed bot's: Create takes the next id, and the two bots work in two folders", t.id === C && folder(t.id) !== folder(A) && t.ids.join() === [A, C].join() && !stub.prefs.has(`barkbot.bot.${clash(1)}`), t);
    t = await make(Array.from({ length: 8 }, (_, i) => clash(i + 1)));
    check('every id Create tries shares a listed bot\'s folder: Create refuses in one plain line and writes nothing', /folder/.test(t.refused ?? '') && t.ids.join() === A && t.writes.length === 0, t);
    // A new id is a lower-case v4 UUID, whatever gives it: a v5, a v1 or an upper-case one is passed over.
    t = await make(['12345678-aaaa-5aaa-8aaa-aaaaaaaaaaaa', '23456789-bbbb-1bbb-8bbb-bbbbbbbbbbbb', 'ABCDEF99-CCCC-4CCC-8CCC-CCCCCCCCCCCC', C]);
    check('Create passes over an id that is not a lower-case v4 UUID (v5, v1, upper case) and takes the next', t.id === C && t.ids.join() === [A, C].join(), t);
    // The seeded ids never overwrite a record, even one off the list.
    const O = 'fedcba98-7777-4777-8777-777777777777', orphan = rec('Orphan', HOST_ID, '00000000-0000-4000-8000-0000000000aa');
    t = await make([O, C], () => stub.prefs.set(`barkbot.bot.${O}`, orphan));
    check('a seeded id whose record is there, off the list, is passed over: Create takes the next, and that record is untouched', t.id === C && JSON.stringify(stub.prefs.get(`barkbot.bot.${O}`)) === JSON.stringify(orphan) && !t.writes.includes(`PUT barkbot.bot.${O}`), { ...t, orphan: stub.prefs.get(`barkbot.bot.${O}`) });
    rmSync(MINT, { force: true }); freshStore();
  }
  if (want('retry-adopt')) await retryAdopt({ check, stub, ev, ids, freshStore, rec, HOST_ID });
  if (want('create-once')) await createOnce({ check, ev, stub, freshStore, showing, alertLine, rec, session, ids, botPuts, HOST_ID, S1, KEY, MINT });
  wanted = createSection;
  // A bot already listed when today's bot has not moved in yet: today's bot still moves in.
  const OTHER = '9d2a3b4c-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
  freshStore({ name: 'Legacy Name' }); stub.sessions = [session(S1)];
  stub.prefs.set('barkbot.bots', { ids: [OTHER] }); stub.prefs.set(`barkbot.bot.${OTHER}`, rec('Other', HOST_ID, null));
  w0 = stub.writes.length; s = await showing('Other');
  const moved2 = stub.writes.slice(w0);
  check('one other bot already listed and a computer enrolled: today\'s bot still moves in, with its name and its conversation; the legacy key is never written', s.tiles.includes('Other') && s.tiles.includes('Legacy Name, Main Bot') && stub.prefs.get(KEY)?.name === 'Legacy Name' && stub.prefs.get(KEY)?.session_id === S1 && ids().join() === [OTHER, main].join() && moved2.filter((w) => w.key === 'barkbot.bot').length === 0, { tiles: s.tiles, record: stub.prefs.get(KEY), ids: ids(), moved2 });
  // Today's bot moving in late takes today's conversation only when it is surely no other bot's
  // (task-b910d6ee3d466fd1): a record that is dropped, or one beyond what a load reads, may name it.
  const S_NEW = '00000000-0000-4000-8000-0000000000e1', S_OLD = '00000000-0000-4000-8000-0000000000e0';
  const DROPPED = '6e1f2a3b-4c5d-4e6f-8a7b-9c0d1e2f3a4b';
  freshStore({ name: 'Legacy Name' }); stub.sessions = [{ ...session(S_OLD), inserted_at: '2026-11-15T08:00:00Z' }, { ...session(S_NEW), inserted_at: '2026-11-15T10:00:00Z' }];
  stub.prefs.set('barkbot.bots', { ids: [DROPPED] }); stub.prefs.set(`barkbot.bot.${DROPPED}`, { name: '', host_id: HOST_ID, session_id: S_NEW, created_at: '2026-11-15T10:00:00Z' });
  w0 = stub.writes.length; s = await showing('Legacy Name');
  check('a dropped record naming the newest conversation on the computer: today\'s bot moves in with no conversation, and opens none', stub.prefs.has(KEY) && stub.prefs.get(KEY)?.session_id === null && !stub.opened.includes(S_NEW) && stub.writes.slice(w0).filter((w) => w.key === 'barkbot.bot').length === 0, { record: stub.prefs.get(KEY), opened: stub.opened });
  const BEYOND = '7f2a3b4c-5d6e-4f7a-8b9c-0d1e2f3a4b5c', fifty = Array.from({ length: 50 }, () => crypto.randomUUID());
  freshStore({ name: 'Legacy Name' });
  stub.prefs.set('barkbot.bots', { ids: [...fifty, BEYOND] }); stub.prefs.set(`barkbot.bot.${BEYOND}`, rec('Beyond', HOST_ID, S_NEW));
  w0 = stub.writes.length; s = await showing('Legacy Name');
  check('a bot beyond the 50 a load reads, naming the newest conversation: today\'s bot is not saved with it, the list does not grow past 50, nothing is opened', !(stub.prefs.get(KEY)?.session_id === S_NEW) && ids().length === 51 && !stub.opened.includes(S_NEW) && stub.writes.slice(w0).length === 0, { record: stub.prefs.get(KEY) ?? null, ids: ids().length, opened: stub.opened, writes: stub.writes.slice(w0) });
  // A made bot's conversation asks for its folder (bot_folder); one whose record never saved it
  // names no bot. The Main Bot works in the shared root, so its move-in never takes a session with
  // a folder, newest or not. Barkpark's list does not carry bot_folder: only a session's own read does.
  const S_FOLD = '00000000-0000-4000-8000-0000000000f1', PIP = 'a1b2c3d4-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
  const foldered = { ...session(S_FOLD), inserted_at: '2026-11-15T10:00:00Z', bot_folder: `bot-${PIP.slice(0, 8)}` };
  freshStore({ name: 'Legacy Name' }); stub.sessions = [foldered];
  stub.prefs.set('barkbot.bots', { ids: [PIP] }); stub.prefs.set(`barkbot.bot.${PIP}`, rec('Pip', HOST_ID, null));
  s = await showing('Pip');
  check('a made bot\'s conversation with its folder, that no record saved, is the newest on the computer: today\'s bot moves in without it and never opens it', stub.prefs.has(KEY) && stub.prefs.get(KEY)?.session_id === null && !stub.opened.includes(S_FOLD) && ids().join() === [PIP, main].join(), { record: stub.prefs.get(KEY) ?? null, ids: ids(), opened: stub.opened });
  freshStore({ name: 'Legacy Name' }); stub.sessions = [{ ...session(S_OLD), inserted_at: '2026-11-15T08:00:00Z' }, foldered];
  stub.prefs.set('barkbot.bots', { ids: [PIP] }); stub.prefs.set(`barkbot.bot.${PIP}`, rec('Pip', HOST_ID, null));
  s = await showing('Pip');
  check('the same, with an older conversation with no folder: today\'s bot moves in with the older one, never the folder\'s', stub.prefs.get(KEY)?.session_id === S_OLD && !stub.opened.includes(S_FOLD), { record: stub.prefs.get(KEY) ?? null, opened: stub.opened });
  const S_PLAIN = '00000000-0000-4000-8000-0000000000f2';
  freshStore({ name: 'Legacy Name' }); stub.sessions = [{ ...foldered, id: S_PLAIN, bot_folder: null }];
  stub.prefs.set('barkbot.bots', { ids: [PIP] }); stub.prefs.set(`barkbot.bot.${PIP}`, rec('Pip', HOST_ID, null));
  s = await showing('Pip');
  check('control: the same newest conversation with no folder is today\'s bot\'s, as before', stub.prefs.get(KEY)?.session_id === S_PLAIN, { record: stub.prefs.get(KEY) ?? null });
  // Who made it (created_by; task-7baccaa5734a64bd): the move-in takes only a conversation this
  // server's token made. A workspace-mate's, newest on our computer and with no folder, is passed
  // over for an older one of ours (the control above is ours); one a person made, or one with no
  // maker (made before Barkpark kept one, #28693), is passed over too.
  const S_MATE = '00000000-0000-4000-8000-0000000000f3';
  freshStore({ name: 'Legacy Name' }); stub.sessions = [{ ...session(S_OLD), inserted_at: '2026-11-15T08:00:00Z' }, { ...session(S_MATE), inserted_at: '2026-11-15T10:00:00Z', created_by: 'api_token:tok-mate' }];
  stub.prefs.set('barkbot.bots', { ids: [PIP] }); stub.prefs.set(`barkbot.bot.${PIP}`, rec('Pip', HOST_ID, null));
  s = await showing('Pip');
  check('a workspace-mate\'s token made the newest conversation on our computer, with no folder: today\'s bot moves in with an older one of ours, never the mate\'s', stub.prefs.get(KEY)?.session_id === S_OLD && !stub.opened.includes(S_MATE), { record: stub.prefs.get(KEY) ?? null, opened: stub.opened });
  for (const [by, what, id] of [[null, 'no maker', '00000000-0000-4000-8000-0000000000f7'], ['user:5f0c2d1e-0000-4000-8000-000000000001', 'a person', '00000000-0000-4000-8000-0000000000f8']]) {
    freshStore({ name: 'Legacy Name' }); stub.sessions = [{ ...session(id), inserted_at: '2026-11-15T10:00:00Z', created_by: by }];
    stub.prefs.set('barkbot.bots', { ids: [PIP] }); stub.prefs.set(`barkbot.bot.${PIP}`, rec('Pip', HOST_ID, null));
    stub.shown = []; s = await showing('Pip');
    check(`the only conversation on our computer has ${what} (created_by ${by}): today's bot moves in with no conversation (control: it was read)`, stub.prefs.has(KEY) && stub.prefs.get(KEY)?.session_id === null && stub.shown.includes(id) && !stub.opened.includes(id), { record: stub.prefs.get(KEY) ?? null, shown: stub.shown, opened: stub.opened });
  }
  // A read that fails is not "no folder": the newest conversation's own read answers 500, then 503,
  // and today's bot moves in with no conversation, never that one (it may be a made bot's).
  for (const code of [500, 503]) {
    // A session never read before: a read that worked is kept (app/src/chat/api.ts shownOnce).
    const unread = { ...foldered, id: code === 500 ? '00000000-0000-4000-8000-0000000000f5' : '00000000-0000-4000-8000-0000000000f6' };
    freshStore({ name: 'Legacy Name' }); stub.sessions = [{ ...session(S_OLD), inserted_at: '2026-11-15T08:00:00Z' }, unread]; stub.failShow.set(unread.id, code);
    stub.prefs.set('barkbot.bots', { ids: [PIP] }); stub.prefs.set(`barkbot.bot.${PIP}`, rec('Pip', HOST_ID, null));
    stub.shown = []; s = await showing('Pip');
    check(`the newest conversation has a folder and its own read answers ${code}: today's bot moves in with no conversation, not that one and not an older one`, stub.prefs.has(KEY) && stub.prefs.get(KEY)?.session_id === null && stub.shown.includes(unread.id) && !stub.opened.includes(unread.id), { record: stub.prefs.get(KEY) ?? null, shown: stub.shown, opened: stub.opened });
  }
  stub.failShow.clear();
  stub.sessions = []; freshStore(); stub.fail.clear(); stub.sent = []; stub.to = []; stub.made = []; stub.refused = []; stub.bodies = [];

  // ── Picking a bot shows its own conversation (task-92087f34f4eeeb43) ──────────────────────
  // Two bots on one computer, each with its own session and its own rows. One fleet stream tells
  // the page every bot's state; a tile says Working and Unread activity for its own bot only.
  wanted = 'picking a bot';
  const pickSection = wanted;
  console.log('Behaviour · picking a bot (the live page, against the stand-in Barkpark)');
  setUpPair();
  await windowFocus(true);
  const fleets0 = stub.fleetOpens;
  const words = () => ev(() => document.querySelector('.transcript')?.textContent ?? '');
  // Every bot's tile, top to bottom: today's bot moves in after Ada and Bea (#60), but as the Main Bot it
  // is drawn alone in the main slot, above Pinned Bots (task-b04631fa0d533e9a).
  const labels = () => ev(() => [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].map((t) => t.getAttribute('aria-label')));
  const tileOf = (n) => ev((n) => { const t = [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === n); const r = t?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, n);
  const pickTile = async (n, want) => { const at = await tileOf(n); if (at) await click(...at); await until(async () => (await live()).header === n && want.test(await words()), 10000, `${n}'s conversation`).catch(() => {}); await wait(500); return { header: (await live()).header, t: await words(), url: await ev(() => location.search) }; };
  await showing('Ada');
  await until(async () => /apples/.test(await words()), 10000, "Ada's rows").catch(() => {});
  precondition("the live page opens on Ada with Ada's rows, and Bea's tile is there", /apples please/.test(await words()) && (await labels()).includes('Bea'), { labels: await labels(), words: await words(), other: stub.other });
  let p = await pickTile('Bea', /bananas/);
  check("picking Bea shows Bea's conversation and none of Ada's (control: Ada's rows before)", p.header === 'Bea' && /bananas please/.test(p.t) && /Here are the bananas/.test(p.t) && !/apples/.test(p.t) && stub.opened.includes(SB), { p, opened: stub.opened });
  p = await pickTile('Ada', /apples/);
  check("picking Ada again shows Ada's conversation and none of Bea's", p.header === 'Ada' && /apples please/.test(p.t) && /Here are the apples/.test(p.t) && !/bananas/.test(p.t), p);
  check('two bots and two picks, one fleet stream', stub.fleetOpens - fleets0 === 1 && stub.fleets.length === 1, { opens: stub.fleetOpens - fleets0, open: stub.fleets.length });
  // A tile is labelled by its bot's name, so a bot named New Bot read as the rail's New Bot control
  // and its pick opened the dialog. Its pick opens only its conversation; the list is put back after.
  const NB = 'e5f6a7b8-c9d0-4e1f-8a2b-3c4d5e6f7a81', listKept = stub.prefs.get('barkbot.bots');
  stub.prefs.set(`barkbot.bot.${NB}`, rec('New Bot', HOST_ID, null)); stub.prefs.set('barkbot.bots', { ids: [...ids(), NB] });
  await open(`${base}/?bot=${ADA}`); await until(async () => (await live()).header === 'Ada' && !!(await tileOf('New Bot')), 15000, "Ada's page with the New Bot tile").catch(() => {}); await wait(300);
  const nbAt = await tileOf('New Bot'); if (nbAt) await click(...nbAt);
  await until(async () => (await live()).header === 'New Bot', 10000, "the New Bot bot's page").catch(() => {}); await wait(500);
  const nb = { tile: !!nbAt, header: (await live()).header, bot: await ev(() => new URLSearchParams(location.search).get('bot')), dialog: await dialog(), overlay: await ev(() => !!document.querySelector('[role=dialog]:not(.preview), [role=menu]')) };
  const realAt = await ev(() => { const r = document.querySelector('button[aria-label="New Bot"]:not(.rail-tile)')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  if (realAt) await click(...realAt); await until(dialog, 5000, 'the New Bot dialog').catch(() => {});
  nb.control = await dialog();
  check("picking a bot named New Bot shows its own conversation and opens no dialog or overlay (control: the rail's real New Bot button opens the dialog)", nb.tile && nb.header === 'New Bot' && nb.bot === NB && !nb.dialog && !nb.overlay && nb.control, nb);
  await key('Escape'); stub.prefs.delete(`barkbot.bot.${NB}`); stub.prefs.set('barkbot.bots', listKept);
  // Ada is open, loaded again. Bea works, then replies while the window has no focus.
  await open(`${base}/?bot=${ADA}`); await until(async () => (await live()).header === 'Ada', 15000, "Ada's page").catch(() => {});
  await windowFocus(false);
  precondition("Ada's page is open and the window has no focus", (await live()).header === 'Ada' && !(await ev(() => document.hasFocus())), { header: (await live()).header });
  flip(SB, 'working'); await until(async () => (await labels()).includes('Bea, Working'), 5000, "Bea's Working").catch(() => {});
  const during = await labels();
  flip(SB, 'idle'); await until(async () => (await labels()).some((l) => l.startsWith('Bea, Unread')), 5000, "Bea's dot").catch(() => {});
  await wait(300);
  const after = await labels();
  check("Bea works while Ada is open: only Bea's tile says Working, then, with no focus, only Bea's says Unread activity", JSON.stringify(during) === JSON.stringify(['BarkBot, Main Bot', 'Ada', 'Bea, Working']) && JSON.stringify(after) === JSON.stringify(['BarkBot, Main Bot', 'Ada', 'Bea, Unread activity']) && (await live()).header === 'Ada', { during, after });
  await windowFocus(true);
  check('control: the window getting focus clears the dot', JSON.stringify(await labels()) === JSON.stringify(['BarkBot, Main Bot', 'Ada', 'Bea']), await labels());
  if (want('rail-main')) await retry(() => railMain({ check, ev, mainName: 'BarkBot', pinned: ['Ada', 'Bea'], open: 'Ada' }));
  // Ada: send, a reply heard live, its rows stored; Bea and back: no New line. Control: a reply stored while on Bea gets it (new-line-read-live.mjs).
  if (want('new-line-read-live')) await retry(() => newLineReadLive({ check, precondition, ev, open, base, click, key, page, say, until, wait, live, stub, first: { name: 'Ada', id: ADA, session: SA }, second: { name: 'Bea', text: 'bananas' } }));
  // Ada opened on her stored reply: the conversation's status says nothing; control: a reply heard live says Ada is working, then Ada replied; Bea and back: nothing (status-replied-open.mjs).
  if (want('status-replied-open')) await retry(() => statusRepliedOpen({ check, precondition, ev, open, base, click, key, page, say, until, wait, live, stub, first: { name: 'Ada', id: ADA, session: SA }, second: { name: 'Bea', text: 'bananas' } }));
  // The tab names the open bot and counts the others with unread replies (tab-title.mjs).
  if (want('tab-title')) await retry(() => tabTitle({ check, precondition, ev, open, base, until, wait, windowFocus, flip, live, first: { name: 'Ada', id: ADA }, second: { name: 'Bea', id: BEA, session: SB } }));
  // Bea's fleet flips to blocked while Ada is open: the tab reads '(1) Ada · BarkBot', idle takes it back; no count before (tab-title-waiting.mjs).
  if (want('tab-title-waiting')) await retry(() => tabTitleWaiting({ check, precondition, ev, open, base, until, wait, flip, live, first: { name: 'Ada', id: ADA }, second: { name: 'Bea', id: BEA, session: SB } }));
  // Bea's fleet flips to blocked while Ada is open: her tile reads 'Bea, Waiting for you', one alert with no focus, idle clears it; Ada blocked on her own page adds nothing (rail-waiting.mjs).
  if (want('rail-waiting')) await retry(() => railWaiting({ check, precondition, ev, open, base, until, wait, live, flip, first: { name: 'Ada', id: ADA, session: SA }, second: { name: 'Bea', id: BEA, session: SB } }));
  // Bea hidden from the rail and blocked: the account button shows the waiting mark, 'Waiting for you in a hidden bot', idle takes it away; Bea shown marks her own tile instead (rail-hidden-waiting.mjs).
  if (want('rail-hidden-waiting')) await retry(() => railHiddenWaiting({ check, precondition, ev, open, base, until, wait, live, flip, page, first: { name: 'Ada', id: ADA }, second: { name: 'Bea', id: BEA, session: SB } }));
  // On a phone, Bea blocked while Ada is open: the Bots button reads 'Bots, Waiting for you' with a ringed mark, on the bot's page too; idle or working, 'Bots'; unread alone, its dot as before (bots-button-waiting.mjs).
  if (want('bots-button-waiting')) await retry(() => botsButtonWaiting({ check, precondition, ev, open, base, until, click, windowFocus, flip, page, first: { name: 'Ada', id: ADA, session: SA }, second: { name: 'Bea', id: BEA, session: SB } }));
  // Bea hidden from the rail works then goes idle with no focus: the account button's dot, 'Unread activity in a hidden bot'; opening her with ⌘K takes it away; Bea shown marks her own tile instead (hidden-unread-dot.mjs).
  if (want('hidden-unread-dot')) await retry(() => hiddenUnreadDot({ check, precondition, ev, open, base, until, wait, windowFocus, live, flip, first: { name: 'Ada', id: ADA }, second: { name: 'Bea', id: BEA, session: SB } }));
  // The tab's icon is BarkBot's own, and gains a dot while another bot has a reply not yet read (tab-icon.mjs).
  if (want('tab-icon')) await retry(() => tabIcon({ check, precondition, ev, open, base, until, wait, windowFocus, flip, live, first: { name: 'Ada', id: ADA }, second: { name: 'Bea', id: BEA, session: SB } }));
  // Ada, then Bea, opened; a later reply row for Ada: a reload on Bea shows Ada's dot and '(1) Bea · BarkBot', opening Ada clears it; no new row, no dot (unread-reload.mjs).
  if (want('unread-reload')) await retry(() => unreadReload({ check, precondition, ev, open, reload: reloadPage, base, until, wait, windowFocus, live, stub, first: { name: 'Ada', id: ADA, session: SA }, second: { name: 'Bea', id: BEA, session: SB } }));
  // Twenty bots, Bea the last: her reply while the window has no focus raises Unread below at the list's foot, and a press brings her tile into view (rail-unread-edge.mjs).
  const edgeKept = stub.prefs.get('barkbot.bots'), crowd = many.slice(0, 17);
  crowd.forEach((id, i) => stub.prefs.set(`barkbot.bot.${id}`, rec(`Bot ${i}`, HOST_ID, null)));
  if (want('rail-unread-edge')) await retry(() => railUnreadEdge({ check, precondition, ev, until, wait, windowFocus, flip, page, first: { name: 'Ada' }, last: { name: 'Bea', session: SB },
    load: async (more) => {
      stub.prefs.set('barkbot.bots', { ids: more ? [ADA, ...crowd, BEA, ...edgeKept.ids.filter((x) => x !== ADA && x !== BEA)] : edgeKept.ids });
      await open(`${base}/?bot=${ADA}`);
      await until(async () => { const l = await live(); return l.header === 'Ada' && l.tiles.some((t) => t.startsWith('Bea')); }, 15000, "Ada's page with Bea's tile").catch(() => {});
      await wait(300);
    } }));
  crowd.forEach((id) => stub.prefs.delete(`barkbot.bot.${id}`)); stub.prefs.set('barkbot.bots', edgeKept);
  // Fourteen bots, Bea the last, flipped to blocked: Waiting below at the list's foot, a press brings her tile into view; idle, no pill (rail-waiting-edge.mjs).
  if (want('rail-waiting-edge')) await retry(() => railWaitingEdge({ check, precondition, ev, open, base, until, wait, live, flip, page, stub, rec, host: HOST_ID, crowd: many.slice(0, 11), first: { name: 'Ada', id: ADA }, last: { name: 'Bea', id: BEA, session: SB } }));
  // Fourteen bots: Ada's tile menu closes when a wheel of 120 scrolls the list under it; reopened, r moves to Rename; no scroll, it stays and x moves nothing (tile-menu-scroll.mjs).
  if (want('tile-menu-scroll')) await retry(() => tileMenuScroll({ check, precondition, ev, open, base, until, wait, live, key, page, stub, rec, host: HOST_ID, crowd: many.slice(0, 11), first: { name: 'Ada', id: ADA }, last: { name: 'Bea', id: BEA } }));
  // Bea's record holds the looks Create stores (a blue heart): her tile, pill and avatar draw them after a reload; Ada has none (bot-looks.mjs).
  const beaRec = stub.prefs.get(`barkbot.bot.${BEA}`);
  stub.prefs.set(`barkbot.bot.${BEA}`, { ...beaRec, shape: 'heart', colour: 'Blue' });
  if (want('bot-looks')) await retry(() => botLooks({ check, precondition, ev, open, base, until, wait, id: BEA, name: 'Bea', mainName: 'BarkBot', plain: 'Ada' }));
  // Hovering Bea's tile shows her preview with the blue heart for a face; Ada's keeps the plain face (preview-face.mjs).
  if (want('preview-face')) await previewFace({ check, ev, mouse, wait, until, tileOf, name: 'Bea', plain: 'Ada' });
  stub.prefs.set(`barkbot.bot.${BEA}`, beaRec);
  // The Main Bot is the Labrador in every place, or its chosen look in every place; a tilted picture turns upright under the pointer (bot-pictures.mjs).
  if (want('bot-pictures')) await retry(() => botPictures({ check, precondition, ev, open, base, page, mouse, until, wait, live, flip, stub, tileOf, session, mainId: ids().find((id) => id !== ADA && id !== BEA), mainName: 'BarkBot', plain: { name: 'Ada', id: ADA } }));
  // A bot with no look has eyes in every place, closed on the sleeping card, and the account with no photo is a person (plain-faces.mjs).
  if (want('plain-faces')) await retry(() => plainFaces({ check, precondition, ev, open, base, page, mouse, until, live, stub, tileOf, id: ADA, name: 'Ada' }));
  // A bot with a chosen shape has eyes on it, all 13, in the rail, the New Bot dialog and on an open bot's page (shape-faces.mjs).
  if (want('shape-faces')) await retry(() => shapeFaces({ check, precondition, ev, open, base, page, mouse, click, until, live, stub, tileOf }));
  // The grid of 13 takes the picked colour, and the picked shape a ring along its outline (shape-grid.mjs).
  if (want('shape-grid')) await retry(() => shapeGrid({ check, precondition, ev, open, base, until, live, key, mouse, stub, id: ADA, name: 'Ada' }));
  // The New Bot dialog's rows, labels, targets and Tab order, at 1040 px, on a phone and in a short window (new-bot-layout.mjs).
  if (want('new-bot-layout')) await retry(() => newBotLayout({ check, precondition, ev, open, base, until, wait, live, key, click, page, id: ADA, name: 'Ada' }));
  // With Bea's record holding Red, Settings on her page draws its on switches red; Ada, with no colour, keeps the blue (accent-colour.mjs).
  const keptPrefs = stub.prefs.get('barkbot.settings');
  stub.prefs.set(`barkbot.bot.${BEA}`, { ...beaRec, colour: 'Red' }); stub.prefs.set('barkbot.settings', { ...(keptPrefs ?? {}), sendWithCmdEnter: true });
  if (want('accent-colour')) await retry(() => accentColour({ check, precondition, ev, open, base, until, wait, click, key, id: BEA, name: 'Bea', plainId: ADA, plain: 'Ada' }));
  if (keptPrefs === undefined) stub.prefs.delete('barkbot.settings'); else stub.prefs.set('barkbot.settings', keptPrefs);
  stub.prefs.set(`barkbot.bot.${BEA}`, beaRec);
  // Picking Blue in Bea's avatar editor writes one PATCH set colour, and a reload opens it on Blue; opening and closing it writes nothing; a failed save keeps the pick and offers Try again (avatar-save.mjs).
  if (want('avatar-low')) await retry(() => avatarLow({ check, precondition, ev, open, base, until, wait, click, writes: () => stub.writes, id: BEA, name: 'Bea', stub, page }));
  if (want('avatar-save')) await retry(() => avatarSave({ check, precondition, ev, open, base, until, wait, click, writes: () => stub.writes, id: BEA, name: 'Bea', stub }));
  stub.prefs.set(`barkbot.bot.${BEA}`, beaRec);
  // Reset clears a bot's looks: Bea is plain again and the Main Bot the Labrador, also after a reload; Undo brings the look back; no other bot is written (avatar-reset.mjs).
  if (want('avatar-reset')) await retry(() => avatarReset({ check, precondition, ev, open, base, until, wait, click, stub, made: { id: BEA, name: 'Bea' }, main: { id: ids().find((id) => id !== ADA && id !== BEA), name: 'BarkBot' }, other: ADA }));
  // Bea as an orange heart: pick Star then Red, Undo twice puts the orange heart back and saves it; Command+Z undoes Reset in one step (avatar-undo.mjs).
  stub.prefs.set(`barkbot.bot.${BEA}`, { ...beaRec, shape: 'heart', colour: 'Orange' });
  if (want('avatar-undo')) await retry(() => avatarUndo({ check, precondition, ev, open, base, until, wait, click, key, page, stub, ada: ADA, writes: () => stub.writes, id: BEA, name: 'Bea' }));
  wanted = pickSection;
  stub.prefs.set(`barkbot.bot.${BEA}`, beaRec);
  // Hovering Bea's tile shows her stored last reply in plain words; the Main Bot has no conversation, so no line; a turn Bea ends in the background shows its new reply, and a pick reads no preview again (rail-preview.mjs).
  const beaRows = stub.rowsBy.get(SB), marked = '**Here** are the `bananas`.';
  stub.rowsBy.set(SB, [beaRows[0], { ...beaRows[1], source_markdown: marked }]);
  await open(`${base}/?bot=${ADA}`); await until(async () => (await live()).header === 'Ada', 15000, "Ada's page").catch(() => {});
  if (want('rail-preview')) await railPreview({ check, precondition, ev, mouse, click, wait, until, tileOf, live, flip, stub, second: { name: 'Bea', id: BEA, session: SB, line: 'Here are the bananas.', stored: marked }, none: 'BarkBot' });
  // Bea's last row written 5 min ago, Ada open: her card says 5 min ago after her name; working, it reads Working...; idle again, her line (preview-when.mjs).
  if (want('preview-when')) await retry(() => previewWhen({ check, precondition, ev, open, base, mouse, wait, until, tileOf, live, flip, stub, first: { name: 'Ada', id: ADA }, second: { name: 'Bea', session: SB, line: 'Here are the bananas.' } }));
  // Bea's fleet flips to blocked while Ada is open: her card reads Waiting for you in place of her line; idle (and before), her line (preview-waiting.mjs).
  if (want('preview-waiting')) await retry(() => previewWaiting({ check, precondition, ev, open, base, mouse, wait, until, tileOf, live, flip, first: { name: 'Ada', id: ADA }, second: { name: 'Bea', session: SB, line: 'Here are the bananas.' } }));
  // A repeat preview of a 60-row conversation asks only for its newest rows (preview-tail.mjs).
  if (want('preview-tail')) await previewTail({ check, precondition, ev, stub, session: SB });
  // A 20,000-character last reply answers a preview line of 200 characters and an ellipsis, an emoji at the cut whole; a 150-character one comes back whole (preview-cut.mjs).
  if (want('preview-cut')) await previewCut({ check, precondition, ev, stub, session: SB });
  // 199 letters, then a flag or a family emoji, then 500 more: the preview ends in the whole of it or none before the ellipsis; a 200-character line comes back whole (preview-cut-graphemes.mjs).
  if (want('preview-cut-graphemes')) await previewCutGraphemes({ check, precondition, ev, stub, session: SB });
  stub.rowsBy.set(SB, beaRows);
  // Tab to Ada after opening her long reply: her tile keeps the same short description and age (tile-description.mjs).
  if (want('tile-description')) await retry(() => tileDescription({ check, precondition, ev, open, base, until, live, stub, pickTile, key, first: { name: 'Ada', session: SA }, second: { name: 'Bea', id: BEA, session: SB }, none: 'BarkBot' }));
  stub.rowsBy.set(SB, beaRows);
  // Bea's last reply a table, then a task list: her card shows their plain words, no | --- or [x] (preview-table.mjs).
  if (want('preview-table')) await retry(() => previewTable({ check, precondition, ev, open, base, mouse, wait, until, tileOf, live, stub, first: { name: 'Ada', id: ADA }, second: { name: 'Bea', session: SB } }));
  stub.rowsBy.set(SB, beaRows);
  // Ada's English rows, Bea's English preview and English in Prompt read ltr; Bea's rows in Arabic: her reply, your message, her preview line and Arabic typed into Prompt read rtl (text-rtl.mjs).
  if (want('text-rtl')) await retry(() => textRtl({ check, precondition, ev, open, base, mouse, wait, until, tileOf, live, stub, page, first: { name: 'Ada', id: ADA }, second: { name: 'Bea', id: BEA, session: SB, line: 'Here are the bananas.' } }));
  // Ada open, Bea ends a turn in the background: with the window focused no notification; without focus one, titled Bea over her new reply; a click opens Bea (other-bot-notify.mjs).
  if (want('other-bot-notify')) await retry(() => otherBotNotify({ check, precondition, ev, open, base, until, wait, live, flip, stub, first: { name: 'Ada', id: ADA }, second: { name: 'Bea', id: BEA, session: SB } }));
  // Bea's desktop alerts switched off in her Activity tab, BarkBot open without focus: her turn end raises none while Ada's raises one; control: alerts on, hers raises one (bot-mute.mjs).
  if (want('bot-mute')) await retry(() => botMute({ check, precondition, ev, open, base, until, wait, live, flip, stub, click, tileOf, main: 'BarkBot', first: { name: 'Ada', id: ADA, session: SA }, second: { name: 'Bea', id: BEA, session: SB } }));
  // With Settings' Desktop notifications off Ada's Desktop alerts for this bot reads off, cannot be pressed and says Off for every bot in Settings; control: turned back on in Settings, it reads on with no line (bot-alerts-master.mjs).
  if (want('bot-alerts-master')) await retry(() => botAlertsMaster({ check, precondition, ev, open, base, until, wait, live, stub, click, bot: { name: 'Ada', id: ADA } }));
  // Under Voice chat one line, More, closed the first time: a press opens Notifications, Open work and Turns, and it stays as left over a reload; closed, it says Notifications off for a bot whose alerts are (panel-more.mjs).
  if (want('panel-more')) await retry(() => panelMore({ check, precondition, ev, open, reload: reloadPage, base, until, wait, live, click, key, page, moreLine, bot: { name: 'Ada', id: ADA } }));
  // Bea renamed Ada, BarkBot open without focus: both Adas end a turn, two notifications with different tags; a second reply from one replaces its first; a click on each opens its own bot (notify-same-name.mjs).
  if (want('notify-same-name')) await retry(() => notifySameName({ check, precondition, ev, open, base, until, wait, live, flip, stub, click, tileOf, main: 'BarkBot', first: { name: 'Ada', id: ADA, session: SA }, second: { name: 'Bea', id: BEA, session: SB } }));
  // Ada open, Bea ends a turn: focused, or away one minute, no card; away 2 min (clock advanced), While you were away names Bea as replied, and its button opens her (away-card.mjs).
  if (want('away-card')) await retry(() => awayCard({ check, precondition, ev, open, base, until, wait, live, flip, stub, first: { name: 'Ada', id: ADA }, second: { name: 'Bea', id: BEA, session: SB } }));
  // Away one minute: silence. Two longer absences: Bea replied, then Bea is waiting for you (away-announce.mjs).
  if (want('away-announce')) await retry(() => awayAnnounce({ check, precondition, ev, open, base, until, live, flip, stub, first: { name: 'Ada', id: ADA }, second: { name: 'Bea', session: SB } }));
  // Bea replies while away, opened from the rail, then Ada: the card no longer lists her; BarkBot opened keeps her on it; Bea blocked then idle stops reading waiting (away-card-stale.mjs).
  if (want('away-card-stale')) await retry(() => awayCardStale({ check, precondition, ev, open, base, until, wait, live, flip, say, page, stub, main: { name: 'BarkBot' }, first: { name: 'Ada', id: ADA }, second: { name: 'Bea', id: BEA, session: SB } }));
  // Bea replies while away, reload: the card still names her; Dismiss, reload: no card; control: opened from the rail, she stays off it over a reload (away-card-reload.mjs).
  if (want('away-card-reload')) await retry(() => awayCardReload({ check, precondition, ev, open, reload: reloadPage, base, until, wait, live, flip, stub, first: { name: 'Ada', id: ADA }, second: { name: 'Bea', id: BEA, session: SB } }));
  // Bea replies while away, Tab to Dismiss and Enter, then the same with Escape: the card goes and the focus is in Prompt (away-dismiss-focus.mjs).
  if (want('away-dismiss-focus')) await retry(() => awayDismissFocus({ check, precondition, ev, open, base, until, wait, live, flip, page, key, first: { name: 'Ada', id: ADA }, second: { name: 'Bea', session: SB } }));
  // Bea replies while away, at 1100 x 760 with the panel open: Command+F puts the find bar clear of the card and its field takes typed text; control: at 1600 they never met and the card stays at 60 (away-find-overlap.mjs).
  if (want('away-find-overlap')) await retry(() => awayFindOverlap({ check, precondition, ev, open, base, until, wait, live, flip, page, first: { name: 'Ada', id: ADA }, second: { name: 'Bea', session: SB } }));
  // Bea replies while away: Escape in the Library search closes only the search, the card stays; with the find bar open it keeps the bar; Dismiss, the find field and Prompt still close them (escape-fields.mjs).
  if (want('escape-fields')) await retry(() => escapeFields({ check, precondition, ev, open, base, until, wait, live, flip, page, key, first: { name: 'Ada', id: ADA }, second: { name: 'Bea', session: SB } }));
  wanted = pickSection;
  // Eight bots, Bea last, at 1040x560: her card stays 8 inside the window's bottom; Ada's, on the second tile, is centred on it (preview-edge.mjs).
  const pairKept = stub.prefs.get('barkbot.bots'), PLAIN = [1, 2, 3, 4, 5].map((i) => `c0000000-0000-4000-8000-00000000000${i}`);
  PLAIN.forEach((id, i) => stub.prefs.set(`barkbot.bot.${id}`, rec(`Plain ${i + 1}`, HOST_ID, null)));
  stub.prefs.set('barkbot.bots', { ids: [ADA, ...PLAIN, BEA] });
  await open(`${base}/?bot=${ADA}`); await until(async () => (await live()).header === 'Ada' && !!(await tileOf('Bea')), 15000, "Ada's page with eight bots").catch(() => {}); await wait(300);
  if (want('preview-edge')) await previewEdge({ check, precondition, ev, mouse, wait, until, page, second: 'Ada', last: 'Bea' });
  PLAIN.forEach((id) => stub.prefs.delete(`barkbot.bot.${id}`)); stub.prefs.set('barkbot.bots', pairKept);
  // Typing ada in Create new Bot with Ada in the rail says she is there already, and Create stays on; Ada2 clears it (new-bot-same-name.mjs).
  if (want('new-bot-same-name')) await retry(() => newBotSameName({ check, precondition, ev, open, base, until, wait, click, key, page, id: BEA }));
  // Ada a hex in Blue, Bea a cloud in Red: a fresh Create new Bot presses neither pair; the oracle scene keeps its captured pick (new-bot-fresh-looks.mjs).
  if (want('new-bot-fresh-looks')) await retry(() => newBotFreshLooks({ check, precondition, ev, open, base, until, wait, click, key, stub, first: { name: 'Ada', id: ADA }, second: { name: 'Bea', id: BEA } }));
  // ⌘2 opens the second bot (Ada) from Bea's page; ⌘5 and a bare 2 change nothing (cmd-switch.mjs).
  if (want('cmd-switch')) await retry(() => cmdSwitch({ check, precondition, ev, open, reload: reloadPage, base, until, wait, page, key, stub, second: ADA, third: BEA, adaSession: SA, beaSession: SB }));
  // ⌘K opens Go to bot listing BarkBot, Ada and Bea; typing be leaves Bea, and Enter opens her; a bare k and Escape open nothing (bot-switcher.mjs).
  if (want('bot-switcher')) await retry(() => botSwitcher({ check, precondition, ev, open, base, until, wait, page, mainName: 'BarkBot', first: { name: 'Ada', id: ADA }, second: { name: 'Bea', id: BEA } }));
  // ⌘K and मोना list मोना before मीना. Down and Up follow the rows and Enter opens मोना (switcher-vowels.mjs).
  if (want('switcher-vowels')) await retry(() => switcherVowels({ check, precondition, ev, open, base, until, page, key, stub, main, first: ADA, second: BEA }));
  // Bea named Zoë Review: ⌘K and zoe lists her alone, review zo too, and Enter opens her; control: zzz lists no bot (switcher-words.mjs).
  stub.prefs.set(`barkbot.bot.${BEA}`, { ...beaRec, name: 'Zoë Review' });
  if (want('switcher-words')) await retry(() => switcherWords({ check, precondition, ev, open, base, until, wait, page, first: { name: 'Ada', id: ADA }, second: { name: 'Zoë Review', id: BEA } }));
  stub.prefs.set(`barkbot.bot.${BEA}`, beaRec);
  // Load on Ada: ⌘K highlights BarkBot; a press on Bea's tile, then ⌘K highlights Ada and Enter opens her; one more ⌘K highlights Bea (switcher-previous.mjs).
  if (want('switcher-previous')) await retry(() => switcherPrevious({ check, precondition, ev, open, base, until, wait, page, stub, mainName: 'BarkBot', first: { name: 'Ada', id: ADA }, second: { name: 'Bea', id: BEA } }));
  // A Command-click, a Ctrl-click or a middle click on Bea's tile from Ada's page opens one new tab for her ?bot=, and Ada stays here; a plain click picks Bea (rail-new-tab.mjs).
  if (want('rail-new-tab')) await retry(() => railNewTab({ check, precondition, ev, open, base, until, wait, page, first: { name: 'Ada', id: ADA }, second: { name: 'Bea', id: BEA } }));
  // A right-click on Bea's tile opens her menu (Open, Open in new tab, Copy link to this bot, Rename); Copy link copies her ?bot= address, Rename opens her with Bot name focused, Escape gives the tile back; not on the transcript (tile-menu.mjs).
  if (want('tile-menu')) await retry(() => tileMenu({ check, precondition, ev, open, base, until, wait, page, key, first: { name: 'Ada', id: ADA }, second: { name: 'Bea', id: BEA } }));
  // No clipboard API: Enter on a code block's Copy in Ada's reply keeps the focus there reading Copied, Could not copy when the copy command refuses; Bea's tile menu's Copy link leaves the focus on her tile; control: the clipboard API copies both (copy-keeps-focus.mjs).
  if (want('copy-keeps-focus')) await retry(() => copyKeepsFocus({ check, precondition, ev, open, base, until, wait, page, key, stub, first: { name: 'Ada', id: ADA, session: SA }, second: { name: 'Bea', id: BEA } }));
  // Turn off desktop alerts in Bea's tile menu keeps her id in barkbot.mutedBots, ends her label ', Alerts off' and marks her tile over a reload, Ada's unmarked; Turn on takes it away (tile-menu-mute.mjs).
  if (want('tile-menu-mute')) await retry(() => tileMenuMute({ check, precondition, ev, open, base, until, wait, page, key, first: { name: 'Ada', id: ADA }, second: { name: 'Bea', id: BEA } }));
  // Down from Ada's tile focuses Bea's, Up Ada's, Home the Main Bot's; one Tab stop; the arrows open nothing (rail-arrows.mjs).
  if (want('rail-arrows')) await retry(() => railArrows({ check, precondition, ev, open, base, until, wait, key, first: { name: 'Ada', id: ADA }, second: { name: 'Bea', id: BEA } }));
  // With Bea's tile focused, Option+Up gives BarkBot, Bea, Ada; ⌘2 opens Bea and a reload keeps the order; Up alone only moves the focus (rail-order.mjs).
  if (want('rail-order')) await retry(() => railOrder({ check, precondition, ev, open, reload: reloadPage, base, until, wait, key, page, mainName: 'BarkBot', first: { name: 'Ada', id: ADA }, second: { name: 'Bea', id: BEA } }));
  // After Option+Up gives BarkBot, Bea, Ada, ⌘K's rows read the same; Tab and Shift+Tab stay in the box; before the move both read record order (switcher-order.mjs).
  if (want('switcher-order')) await retry(() => switcherOrder({ check, precondition, ev, open, base, until, wait, page, mainName: 'BarkBot', first: { name: 'Ada', id: ADA }, second: { name: 'Bea', id: BEA } }));
  // ⌘K and a while Bea's page is held: it comes, and Go to bot still has a, its row and the focus; da and Enter open Ada and send nothing. Escape, ⌘K once more, a press outside, a failed load and a reload leave it shut. At 390 wide too it keeps the focus (switcher-arrives.mjs).
  if (want('switcher-arrives')) await retry(() => switcherArrives({ check, precondition, ev, open, reload: reloadPage, base, until, page, key, click, stub, first: { name: 'Ada', id: ADA }, second: { name: 'Bea', id: BEA } }));
  // Settings from the Bot's computer card, on General: Bots in the rail reads Bea, Ada (the kept order); 'Ada' in Search settings lists Ada · General and Enter focuses her switch; control: the account menu's Settings shows the same (settings-rail-bots.mjs).
  if (want('settings-rail-bots')) await retry(() => settingsRailBots({ check, precondition, ev, open, base, click, key, type: insertText, wait, until, stub, host, first: { name: 'Ada', id: ADA }, second: { name: 'Bea', id: BEA } }));
  // Tab into the rail and Down to Bea shows her chat preview with her last line; Escape hides it, the focus and the panel stay; a click brings none (preview-focus.mjs).
  if (want('preview-focus')) await retry(() => previewFocus({ check, precondition, ev, open, base, until, wait, key, click, mouse, page, first: { name: 'Ada', id: ADA }, second: { name: 'Bea', id: BEA, line: 'Here are the bananas.' } }));
  // Escape on Ada's page keeps the panel closed on Bea's; opened, it stays open back on Ada's; a reload starts open (panel-kept.mjs).
  if (want('panel-kept')) await retry(() => panelKept({ check, precondition, ev, open, reload: reloadPage, base, until, wait, key, click, first: { name: 'Ada', id: ADA }, second: { name: 'Bea', id: BEA } }));
  // At 1280 the panel is 320; its edge dragged 100 left makes it 420, still 420 after a reload; a double-click gives 320, Left 336; a drag on the transcript changes nothing (panel-width.mjs).
  if (want('panel-width')) await retry(() => panelWidth({ check, precondition, ev, open, reload: reloadPage, base, until, wait, key, page, bot: { name: 'Ada', id: ADA } }));
  // The focused edge: End makes the panel 560 (aria-valuenow 560), Home 280, and a reload keeps 280; control: Left still steps 16 (panel-edge-ends.mjs).
  if (want('panel-edge-ends')) await retry(() => panelEdgeEnds({ check, precondition, ev, open, reload: reloadPage, base, until, wait, key, page, bot: { name: 'Ada', id: ADA } }));
  // At 900 a panel kept at 520 is drawn 388: its edge says 388, a drag and the keys go on from there, and the window alone leaves 520 kept; under 792 no edge (panel-edge-narrow.mjs).
  if (want('panel-edge-narrow')) await retry(() => panelEdgeNarrow({ check, precondition, ev, open, base, until, key, page, bot: { name: 'Ada', id: ADA } }));
  // Words typed for Ada wait in her box while Bea is open; a sent message is not kept (draft-kept.mjs).
  if (want('draft-kept')) await retry(() => draftKept({ check, precondition, ev, open, base, until, wait, page, key, click, stub, first: { name: 'Ada', id: ADA }, second: { name: 'Bea', id: BEA } }));
  // Identical asks in Ada and Bea: each keeps its own picks. Another ask in Ada starts blank (ask-picks-kept.mjs).
  if (want('ask-picks-kept')) await retry(() => askPicksKept({ check, precondition, ev, open, reload: reloadPage, base, until, wait, click, stub, first: { name: 'Ada', id: ADA, session: SA }, second: { name: 'Bea', id: BEA, session: SB } }));
  // Words typed in Ada's Prompt, then Bea picked: Ada's tile reads Ada, Draft with a pencil mark, Bea's does not; sent, the mark goes (rail-draft.mjs).
  if (want('rail-draft')) await retry(() => railDraft({ check, precondition, ev, open, base, until, wait, page, key, click, stub, first: { name: 'Ada', id: ADA }, second: { name: 'Bea', id: BEA } }));
  // A PNG dropped on Ada's box with no words, then Bea picked: Ada's tile reads Ada, Draft; removed, the mark goes; Bea never reads Draft (rail-draft-waiting.mjs).
  if (want('rail-draft-waiting')) await retry(() => railDraftWaiting({ check, precondition, ev, open, base, until, wait, click, stub, first: { name: 'Ada', id: ADA }, second: { name: 'Bea', id: BEA } }));
  // Ada's forty rows scrolled to the 10th, Bea picked and Ada again: the 10th is at the same top; left at its end, Ada opens at its end (scroll-kept.mjs).
  if (want('scroll-kept')) await retry(() => scrollKept({ check, precondition, ev, open, base, until, wait, click, stub, first: { name: 'Ada', id: ADA, session: SA }, second: { name: 'Bea', id: BEA } }));
  if (want('scroll-kept-bounds')) await retry(() => scrollKeptBounds({ check, precondition, ev, open, base, until, wait, stub, first: { name: 'Ada', id: ADA, session: SA }, second: { name: 'Bea', id: BEA } }));
  // A live reply on Ada scrolled 40 px into, Bea picked and Ada again: the same top, and a reply landing while scrolled up lights the dot; control: stored rows only (scroll-kept-live.mjs).
  if (want('scroll-kept-live')) await retry(() => scrollKeptLive({ check, precondition, ev, open, base, until, wait, click, stub, say, first: { name: 'Ada', id: ADA, session: SA }, second: { name: 'Bea', id: BEA } }));
  // Ada's 1,000 rows scrolled so row 900 is at the top: one scroll event reads at most 40 rects; control: Bea and Ada again, row 900 at the same top (scroll-top-reads.mjs).
  if (want('scroll-top-reads')) await retry(() => scrollTopReads({ check, precondition, ev, open, base, until, wait, click, stub, first: { name: 'Ada', id: ADA, session: SA }, second: { name: 'Bea', id: BEA } }));
  // Ada oak twice, Bea once: Command+F oak reads 1 of 2; Bea picked, within 2 s 1 of 1 with one mark in her transcript; control: typing more on Ada recounts (find-bot-switch.mjs).
  if (want('find-bot-switch')) await retry(() => findBotSwitch({ check, precondition, ev, open, base, until, wait, page, click, stub, first: { name: 'Ada', id: ADA, session: SA }, second: { name: 'Bea', id: BEA, session: SB } }));
  // Ada scrolled to 400 with half a message: the gear's page, closed by X or Escape, leaves both as they were; from the page, Bea's tile opens Bea (bot-page-live.mjs).
  if (want('bot-page-live')) await retry(() => botPageLive({ check, precondition, ev, open, base, until, wait, click, key, page, stub, first: { name: 'Ada', id: ADA, session: SA }, second: { name: 'Bea', id: BEA } }));
  // Ada's one-line description, typed on her page: kept by Enter, Tab, X and a pick, there after a reload, never Bea's; a failed save says so and keeps the words (bot-description.mjs).
  if (want('bot-description')) await retry(() => botDescription({ check, precondition, ev, open, base, until, wait, click, key, page, stub, first: { name: 'Ada', id: ADA }, second: { name: 'Bea', id: BEA } }));
  // Words typed for Ada and not sent are in her Prompt after a reload; sent, a reload shows it empty (words-reload.mjs).
  if (want('words-reload')) await retry(() => wordsReload({ check, precondition, ev, open, reload: reloadPage, base, until, wait, page, key, stub, bot: { name: 'Ada', id: ADA } }));
  // A picture and a note.txt waiting in Ada's box are both back after a reload; sent, a reload shows none (waiting-reload.mjs).
  if (want('waiting-reload')) await retry(() => waitingReload({ check, precondition, ev, open, reload: reloadPage, base, until, wait, key, stub, bot: { name: 'Ada', id: ADA } }));
  // Words, a picture and a file on their way when another bot is picked or the page is reloaded are sent once, or back in their own bot's box (keep-words.mjs).
  if (want('keep-words')) await retry(() => keepWords({ check, precondition, ev, open, reload: reloadPage, base, until, wait, key, page, stub, rec, hostId: HOST_ID, first: { name: 'Ada', id: ADA, session: SA }, second: { name: 'Bea', id: BEA, session: SB }, connect, chromeJson }));
  // Enter while the bot works sends nothing and keeps the words, with a line; after it, the bot is given them once (busy-keeps-words.mjs).
  if (want('busy-keeps-words')) await retry(() => busyKeepsWords({ check, precondition, ev, open, reload: reloadPage, base, until, wait, key, page, stub, rec, say, flip, ends, first: { name: 'Ada', id: ADA, session: SA } }));
  // Two messages that look the same are two: pictures all called image.png, short words twice, two tabs; and the browser's storage late or full (keep-words-same.mjs).
  if (want('keep-words-same')) await retry(() => keepWordsSame({ check, precondition, ev, open, reload: reloadPage, base, until, wait, key, page, stub, rec, hostId: HOST_ID, first: { name: 'Ada', id: ADA, session: SA }, second: { name: 'Bea', id: BEA, session: SB }, connect, chromeJson }));
  // Words that come back take the focus only from the page itself, with nothing done since, and never on a phone (keep-words-focus.mjs).
  if (want('keep-words-focus')) await retry(() => keepWordsFocus({ check, precondition, ev, open, reload: reloadPage, base, until, wait, key, page, windowFocus, stub, rec, hostId: HOST_ID, first: { name: 'Ada', id: ADA, session: SA }, second: { name: 'Bea', id: BEA, session: SB }, connect, chromeJson }));
  // After a reload: the order and the line breaks, the focus, and a picture of another conversation (keep-words-back.mjs).
  if (want('keep-words-back')) await retry(() => keepWordsBack({ check, precondition, ev, open, reload: reloadPage, base, until, wait, key, page, windowFocus, stub, rec, hostId: HOST_ID, first: { name: 'Ada', id: ADA, session: SA }, second: { name: 'Bea', id: BEA, session: SB }, connect, chromeJson }));
  // What is written in the box before the page is live stays there: in an empty box, after a kept draft, with Enter, with a paste, and when the page is drawn anew (type-early.mjs).
  if (want('type-early')) await retry(() => typeEarly({ check, precondition, ev, open, reload: reloadPage, base, until, wait, key, page, leave, windowFocus, stub, first: { name: 'Ada', id: ADA, session: SA } }));
  // Pasted with the focus in no field: words, a picture and a long text go to Prompt; with Find open they do not.
  if (want('paste-from-anywhere')) await retry(() => pasteFromAnywhere({ check, precondition, ev, open, reload: reloadPage, base, until, wait, page, windowFocus, stub, first: { name: 'Ada', id: ADA, session: SA } }));
  if (want('pick-early')) await retry(() => pickEarly({ check, precondition, ev, open, base, until, key, page, leave, stub, ada: ADA, bea: BEA }));
  // Eve at 1.5x picked for Ada is read back after a reload; with the default cleared Bea still reads Helix 1.0x; a failed save says so (voice-kept.mjs).
  if (want('voice-kept')) await retry(() => voiceKept({ check, precondition, ev, open, base, until, wait, page, stub, first: { name: 'Ada', id: ADA }, second: { name: 'Bea', id: BEA } }));
  // Voice in one row and one window: speed, voices and language, kept after a reload; Escape and the focus (voice-window.mjs).
  if (want('voice-window')) await retry(() => voiceWindow({ check, precondition, ev, open, base, click, key, wait, until, windowFocus, page, stub, bot: { name: 'Ada', id: ADA } }));
  // Luna at 1.3x picked on Ada: Bea, with no pick of her own, opens on Luna 1.3x; a pick on Bea stays hers; a junk default shows Helix 1.0x (voice-default.mjs).
  if (want('voice-default')) await retry(() => voiceDefault({ check, precondition, ev, open, base, until, wait, page, stub, first: { name: 'Ada', id: ADA }, second: { name: 'Bea', id: BEA } }));
  // A failed read of Ada's voice shows Helix 1.0x and says the defaults are shown; a good read shows Aurora 1.5x and no line (voice-unread.mjs).
  if (want('voice-unread')) await retry(() => voiceUnread({ check, precondition, ev, open, base, until, wait, stub, bot: { name: 'Ada', id: ADA } }));
  // At 1040x420 the Voice dialog ends inside the window and its grid scrolls to Zenith; at 1040x760 the grid is 322 and the foot 4 above its row (voice-short.mjs).
  if (want('voice-short')) await retry(() => voiceShort({ check, precondition, ev, open, base, wait, until, page, click }));
  // A ?bot= naming no listed bot opens Ada, the rail's first, and the address becomes Ada's ?bot=, in place (bot-address.mjs).
  if (want('bot-address')) await retry(() => botAddress({ check, precondition, ev, open, base, until, wait, live, stub, page, key, first: { name: 'Ada', id: ADA, session: SA }, other: { name: 'Bea', id: BEA, session: SB } }));
  wanted = pickSection;
  // The fleet stream refused on its first connect (404): EventSource gives up for good on a non-200,
  // so the page opens it again after a delay, and a later flip still marks the tile, with no reload.
  stub.refuseFleet = 1; const refused0 = stub.fleetRefused, opens0 = stub.fleetOpens;
  await open(`${base}/?bot=${ADA}`); await until(async () => (await live()).header === 'Ada', 15000, "Ada's page").catch(() => {});
  await until(() => stub.fleetRefused > refused0 && stub.fleetOpens > opens0, 10000, 'the fleet stream to open again').catch(() => {}); await wait(300);
  const reFleet = { refused: stub.fleetRefused - refused0, opens: stub.fleetOpens - opens0 };
  flip(SB, 'working'); await until(async () => (await labels()).includes('Bea, Working'), 5000, "Bea's Working after a refused connect").catch(() => {});
  const reWorking = await labels();
  check("the fleet stream refused (404) on its first connect: it opens again, and a later flip marks Bea's tile Working with no reload", reFleet.refused === 1 && reFleet.opens === 1 && reWorking.includes('Bea, Working'), { ...reFleet, labels: reWorking });
  stub.refuseFleet = 0; flip(SB, 'idle'); await until(async () => !(await labels()).includes('Bea, Working'), 5000, "Bea's Working to go").catch(() => {});
  // Refused three times, the fleet stream down says so in one line above the composer, gone with the snapshot (fleet-down-line.mjs).
  if (want('fleet-down-line')) await retry(() => fleetDownLine({ check, stub, ev, open, base, until, wait, live, bot: { name: 'Ada', id: ADA } }));
  // A fleet frame that does not parse, or lacks session_id or agent_state, is skipped; the next good one applies (fleet-frames.mjs).
  if (want('fleet-frames')) await retry(() => fleetFrames({ check, stub, ev, open, base, until, wait, page, key, live, labels, flip, bot: { name: 'Ada', id: ADA }, other: { name: 'Bea', sid: SB } }));
  // A dropped fleet stream connects again within about 1 s ('retry: 1000' first) and its next snapshot reaches the rail (fleet-retry.mjs).
  if (want('fleet-retry')) await retry(() => fleetRetry({ check, stub, open, base, until, wait, live, labels, bot: { name: 'Ada', id: ADA }, other: { name: 'Bea', sid: SB } }));
  // A fleet connect answered 200 with JSON reaches the browser as 502; the next connect brings a snapshot (fleet-not-events.mjs).
  if (want('fleet-not-events')) await retry(() => fleetNotEvents({ check, stub, ev, open, base, until, wait, page, key, live, labels, flip, bot: { name: 'Ada', id: ADA }, other: { name: 'Bea', sid: SB } }));
  // With a 300-reply conversation open, fleet frames repeating a bot's state cause no React commit; a flip still does (fleet-same-state.mjs).
  if (want('fleet-same-state')) await retry(() => fleetSameState({ check, precondition, stub, ev, open, base, until, wait, page, live, labels, flip, bot: { name: 'Ada', id: ADA, sid: SA }, other: { name: 'Bea', sid: SB } }));
  // Three tabs share one fleet stream; closing the tab that holds it hands it on within 2 s (fleet-tabs.mjs).
  if (want('fleet-tabs')) await retry(() => fleetTabs({ check, precondition, stub, connect, chromeJson, page, leave, ev, open, base, until, wait, flip, bot: { name: 'Ada', id: ADA }, other: { name: 'Bea', sid: SB } }));
  if (want('conversation-tabs')) await retry(() => conversationTabs({ check, precondition, stub, connect, chromeJson, page, ev, open, base, until, flip, insertText, key, ADA, BEA, SA, SB }));
  if (want('speak-failure')) await retry(() => speakFailure({ check, precondition, stub, connect, chromeJson, page, open, base, until, flip, ADA, BEA, SA, SB }));
  // With site data blocked (a Chrome of its own) the locks are refused: each tab has its own fleet stream, and Bea's Working shows (fleet-unlocked.mjs).
  if (want('fleet-unlocked')) await retry(() => fleetUnlocked({ check, precondition, stub, open, base, until, wait, flip, freePort, own: (child, folder) => apart.push([child, folder]), bot: { name: 'Ada', id: ADA }, other: { name: 'Bea', sid: SB } }));
  // Ada's desktop alerts switched off in one tab are off in a second open tab without a reload; control: on there before (tabs-mute.mjs).
  if (want('tabs-mute')) await retry(() => tabsMute({ check, precondition, connect, chromeJson, ev, open, base, until, wait, bot: { name: 'Ada', id: ADA } }));
  // A Theme picked in one tab applies in a second open tab without a reload; control: not light there before (tabs-theme.mjs).
  if (want('tabs-theme')) await retry(() => tabsTheme({ check, precondition, connect, chromeJson, ev, open, base, click, until, wait, stub, host }));
  wanted = pickSection;
  // A first message still opening its conversation, then a pick (task-f954370021fb60fb): the
  // message goes once, to the bot it was written to, and never to the bot picked.
  const CLEO = 'c3d4e5f6-a7b8-4c9d-8e0f-1a2b3c4d5e6f';
  stub.prefs.set(`barkbot.bot.${CLEO}`, rec('Cleo', HOST_ID, null)); stub.prefs.set('barkbot.bots', { ids: [...ids(), CLEO] });
  await open(`${base}/?bot=${CLEO}`); await until(async () => (await live()).header === 'Cleo', 15000, "Cleo's page").catch(() => {}); await wait(500);
  const cleoSent0 = stub.sent.length, cleoTo0 = stub.to.length, cleoMade0 = stub.made.length;
  stub.createDelay = 700; // Barkpark holds the new conversation's answer: the pick lands while it opens
  await ev(() => document.querySelector('.prompt').focus()); await page.send('Input.insertText', { text: 'hello cleo' }); await key('Enter');
  await wait(150);
  const beaAt = await tileOf('Bea'); if (beaAt) await click(...beaAt);
  await until(async () => (await live()).header === 'Bea' && /bananas/.test(await words()), 15000, "Bea's page after the pick").catch(() => {});
  await until(() => stub.sent.length > cleoSent0, 5000, "Cleo's message").catch(() => {}); await wait(800);
  stub.createDelay = 0;
  const cleoSession = stub.made.slice(cleoMade0)[0];
  const cleo = { header: (await live()).header, sent: stub.sent.slice(cleoSent0).map((m) => m.content), to: stub.to.slice(cleoTo0), made: stub.made.slice(cleoMade0), saved: stub.prefs.get(`barkbot.bot.${CLEO}`)?.session_id ?? null };
  check('a pick while a new bot\'s first message is still opening: the message is sent once, to that bot\'s new conversation, never to the bot picked, and the pick still lands', cleo.header === 'Bea' && cleo.made.length === 1 && JSON.stringify(cleo.sent) === JSON.stringify(['hello cleo']) && JSON.stringify(cleo.to) === JSON.stringify([cleoSession]) && cleo.saved === cleoSession && !cleo.to.includes(SB), cleo);
  // The same, when the new conversation's stream never opens: the pick still lands, after its hold.
  const DOT = 'd4e5f6a7-b8c9-4d0e-8f1a-2b3c4d5e6f70';
  stub.prefs.set(`barkbot.bot.${DOT}`, rec('Dot', HOST_ID, null)); stub.prefs.set('barkbot.bots', { ids: [...ids(), DOT] });
  await open(`${base}/?bot=${DOT}`); await until(async () => (await live()).header === 'Dot', 15000, "Dot's page").catch(() => {}); await wait(500);
  const dotSent0 = stub.sent.length;
  stub.deafNew = true;
  await ev(() => document.querySelector('.prompt').focus()); await page.send('Input.insertText', { text: 'hello dot' }); await key('Enter');
  await until(() => stub.deaf.size > 0, 5000, "Dot's conversation").catch(() => {}); await wait(300);
  const beaAgain = await tileOf('Bea'); const pickedAt = Date.now(); if (beaAgain) await click(...beaAgain);
  await until(async () => (await live()).header === 'Bea' && /bananas/.test(await words()), 20000, "Bea's page after the held pick").catch(() => {});
  const dot = { header: (await live()).header, ms: Date.now() - pickedAt, beasRows: /bananas/.test(await words()), sent: stub.sent.slice(dotSent0).map((m) => m.content) };
  check("a pick while a new bot's first message waits on a stream that never opens: the pick still lands, after its hold, and nothing is sent", dot.header === 'Bea' && dot.beasRows && dot.ms >= 5000 && dot.ms < 20000 && dot.sent.length === 0, dot);
  const onBot = () => ev(() => new URLSearchParams(location.search).get('bot'));
  const promptText = () => ev(() => document.querySelector('.prompt')?.innerText.trim() ?? '');
  const refusedLine = () => ev(() => document.querySelector('.composer-refused')?.textContent ?? null);
  const clearPrompt = () => ev(() => { const p = document.querySelector('.prompt'); p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); });
  const typeSend = async (t) => { await ev(() => document.querySelector('.prompt').focus()); await page.send('Input.insertText', { text: t }); await key('Enter'); };
  // With many bots the rail scrolls to the open one: the tile is scrolled into view first.
  const clickTile = async (n) => { await ev((n) => [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === n)?.scrollIntoView({ block: 'nearest' }), n); await wait(100); const at = await tileOf(n); if (at) await click(...at); };
  // … and back on Dot: the words given up on wait in its box, with a line that they were not sent.
  await clickTile('Dot');
  await until(async () => (await onBot()) === DOT && (await promptText()) !== '', 15000, "Dot's page with its words").catch(() => {}); await wait(1000);
  const dotBack = { bot: await onBot(), prompt: await promptText(), line: await refusedLine(), sent: stub.sent.slice(dotSent0).map((m) => m.content) };
  stub.deafNew = false; stub.deaf.clear();
  check("… back on that bot, its unsent words wait in the box with one plain line that they were not sent, and they are not sent on their own", dotBack.bot === DOT && dotBack.prompt === 'hello dot' && /not sent/.test(dotBack.line ?? '') && dotBack.sent.length === 0, dotBack);
  await clearPrompt();
  const newBot = async (n, id) => { stub.prefs.set(`barkbot.bot.${id}`, rec(n, HOST_ID, null)); stub.prefs.set('barkbot.bots', { ids: [...ids(), id] }); await open(`${base}/?bot=${id}`); await until(async () => (await live()).header === n, 15000, `${n}'s page`); await wait(500); };
  // Pick Bea while Eve's first message is held, then Eve again: the pick is taken back, the last pick wins.
  const EVE = 'e5f6a7b8-c9d0-4e1f-8a2b-3c4d5e6f7081';
  await newBot('Eve', EVE);
  const eveSent0 = stub.sent.length, eveMade0 = stub.made.length;
  stub.createDelay = 700;
  await typeSend('hello eve'); await wait(150); await clickTile('Bea'); await wait(150); await clickTile('Eve');
  await until(() => stub.sent.length > eveSent0, 8000, "Eve's message").catch(() => {}); await wait(1500);
  stub.createDelay = 0;
  const eve = { bot: await onBot(), header: (await live()).header, sent: stub.sent.slice(eveSent0).map((m) => m.content), to: stub.to.slice(eveSent0), made: stub.made.slice(eveMade0), shown: /hello eve/.test(await words()) };
  check("a held pick taken back by picking the first bot again: the page stays on it, its message goes once, to it, and shows", eve.bot === EVE && eve.header === 'Eve' && JSON.stringify(eve.sent) === JSON.stringify(['hello eve']) && JSON.stringify(eve.to) === JSON.stringify(eve.made) && eve.made.length === 1 && eve.shown, eve);
  // A held pick when the conversation cannot be made: the pick is taken back; the page says why, with the words.
  const FAY = 'f6a7b8c9-d0e1-4f2a-8b3c-4d5e6f708192';
  await newBot('Fay', FAY);
  const fayMade0 = stub.made.length;
  stub.createDelay = 700; stub.failCreate = true;
  await typeSend('hello fay'); await wait(150); await clickTile('Bea');
  await until(async () => (await refusedLine()) !== null, 8000, "Fay's line").catch(() => {}); await wait(1500);
  stub.createDelay = 0; stub.failCreate = false;
  const fay = { bot: await onBot(), header: (await live()).header, prompt: await promptText(), line: await refusedLine(), made: stub.made.slice(fayMade0) };
  check("a held pick when the first message's conversation cannot be made: the pick is taken back, the page stays, says why, and keeps the words", fay.bot === FAY && fay.header === 'Fay' && fay.prompt === 'hello fay' && /^This message was not sent: .*could not make it/.test(fay.line ?? '') && fay.made.length === 0, fay);
  await clearPrompt();
  // A held pick when the first message itself fails: the same.
  const GUS = 'a7b8c9d0-e1f2-4a3b-8c4d-5e6f708192a3';
  await newBot('Gus', GUS);
  const gusSent0 = stub.sent.length, gusRef0 = stub.failedSends.length;
  stub.createDelay = 700; stub.failSend = true;
  await typeSend('hello gus'); await wait(150); await clickTile('Bea');
  await until(() => stub.failedSends.length > gusRef0, 8000, "Gus's message to fail").catch(() => {}); await wait(1500);
  stub.createDelay = 0; stub.failSend = false;
  const gus = { bot: await onBot(), header: (await live()).header, prompt: await promptText(), line: await refusedLine(), sent: stub.sent.slice(gusSent0).length, failed: stub.failedSends.slice(gusRef0).length };
  check("a held pick when the first message fails to send: the pick is taken back, the page stays, says why, and keeps the words", gus.bot === GUS && gus.header === 'Gus' && gus.prompt === 'hello gus' && !!gus.line && gus.sent === 0 && gus.failed === 1, gus);
  await clearPrompt();
  // A held pick when the made bot's computer refuses its folder (Barkpark's 422 chat_unsupported): the same, with the folder line.
  const HAL = 'b8c9d0e1-f2a3-4b4c-8d5e-6f708192a3b4';
  await newBot('Hal', HAL);
  const hal = await folderRefusal(HAL, 'hello hal', 'folder', async () => {
    if (await onBot() !== HAL || (await live()).header !== 'Hal' || !await tileOf('Bea')) throw new Error('Expected Hal with Bea available before the pick');
    await clickTile('Bea');
    await until(() => ev((id) => document.querySelector('.composer-opening .prompt')?.dataset.bot === id, BEA), 5000, "Bea's pick to be held");
    return BEA;
  });
  check("a held pick when Hal's message is refused is taken back with the folder advice and the words intact",
    await onBot() === HAL && (await live()).header === 'Hal' && hal.words === 'hello hal' && hal.lines[0] === folderAdvice, hal);
  // A held pick whose first message is on its way and gets no answer: the 6 s cap holds; back on the bot, the box is empty
  // and a line says it is still on its way; its try fails, and the words are back, with a line that they may have been sent.
  const IAN = 'c9d0e1f2-a3b4-4c5d-8e6f-708192a3b4c5';
  await newBot('Ian', IAN);
  const ianHeld0 = stub.heldSends.length;
  stub.holdSend = true;
  await typeSend('hello ian');
  await until(() => stub.heldSends.length > ianHeld0, 8000, "Ian's message on its way").catch(() => {}); await wait(200);
  const ianAt = Date.now(); await clickTile('Bea');
  await until(async () => (await onBot()) === BEA && /bananas/.test(await words()), 20000, "Bea's page after the hung send").catch(() => {});
  const ianMs = Date.now() - ianAt;
  await clickTile('Ian');
  const stillOut = () => ev(() => /still on its way.*words come back to the box/.test(document.querySelector('.chat-error')?.textContent ?? ''));
  await until(async () => (await onBot()) === IAN && (await stillOut()), 15000, "Ian's page with its line").catch(() => {}); await wait(500);
  const ianOut = { bot: await onBot(), prompt: await promptText(), says: await stillOut() };
  stub.holdSend = false; stub.heldSends.splice(0).forEach((answer) => answer());
  await until(async () => (await promptText()) !== '', 8000, "Ian's words back").catch(() => {}); await wait(300);
  const ian = { ms: ianMs, out: ianOut, prompt: await promptText(), line: await refusedLine(), says: await stillOut() };
  const ianSent0 = stub.sent.length;
  await key('Enter'); await until(() => stub.sent.length > ianSent0, 8000, "Ian's words sent").catch(() => {}); await wait(800);
  Object.assign(ian, { sent: stub.sent.slice(ianSent0).map((m) => m.content), after: await promptText() });
  check("a held pick whose first message is on its way with no answer: the pick still lands after its hold; back on the bot, the box is empty and a line says it is still on its way; its try fails, and the words are back with a line that they may have been sent, and Enter sends them once", ian.ms >= 5000 && ian.ms < 20000 && ianOut.bot === IAN && ianOut.prompt === '' && ianOut.says && ian.prompt === 'hello ian' && /may have been sent/.test(ian.line ?? '') && !ian.says && JSON.stringify(ian.sent) === '["hello ian"]' && ian.after === '', ian);
  await clearPrompt();
  // A first message that fails with no pick held: the line says so until the next send, which clears it.
  const JO = 'd0e1f2a3-b4c5-4d6e-8f70-8192a3b4c5d6';
  await newBot('Jo', JO);
  const joF0 = stub.failedSends.length, joSent0 = stub.sent.length;
  stub.failSend = true;
  await typeSend('hello jo');
  await until(() => stub.failedSends.length > joF0, 8000, "Jo's message to fail").catch(() => {}); await wait(800);
  const joLine1 = await ev(() => document.querySelector('.chat-error')?.textContent ?? null);
  stub.failSend = false;
  await clearPrompt(); await typeSend('again jo');
  await until(() => stub.sent.length > joSent0, 8000, "Jo's second message").catch(() => {}); await wait(800);
  const jo = { line1: joLine1, line2: await ev(() => document.querySelector('.chat-error')?.textContent ?? null), sent: stub.sent.slice(joSent0).map((m) => m.content) };
  check('a failed first message (no pick held) says why, and the next send that goes clears the line', /could not take it/.test(jo.line1 ?? '') && !/could not take it/.test(jo.line2 ?? '') && JSON.stringify(jo.sent) === JSON.stringify(['again jo']), jo);
  // A held pick given up on whose stream opens late, while the page is still leaving: the message must not go then.
  const KIM = 'e1f2a3b4-c5d6-4e7f-8081-92a3b4c5d6e7';
  await newBot('Kim', KIM);
  const kimSent0 = stub.sent.length;
  stub.slowNew = true;
  await typeSend('hello kim');
  await until(() => stub.slow.size > 0, 8000, "Kim's conversation").catch(() => {}); await wait(300);
  // The give-up comes 6 s after the pick; the stream opens at 7.5 s; reads held 4 s keep Kim's page up past it.
  const kimAt = Date.now(); await clickTile('Bea'); stub.readDelay = 4000;
  const kimTrace = [];
  while (Date.now() - kimAt < 7500) { kimTrace.push([Date.now() - kimAt, (await onBot()) === KIM ? 'kim' : 'other', (await words()).trim() === '' ? 'blank' : 'rows', stub.sent.length - kimSent0, stub.readKeys.length]); await wait(500); }
  // Still leaving: Kim's page is up with its rows hidden, Bea's rows not yet shown (the URL moves at once).
  const kimEarly = { leaving: (await words()).trim() === '', sent: stub.sent.slice(kimSent0).length, held: kimTrace.some(([, , t]) => t === 'blank') };
  stub.slow.clear(); stub.slowNew = false; // Kim's stream opens now, while Kim's page is still up
  await wait(1000); stub.readDelay = 0;
  await until(async () => (await onBot()) === BEA && /bananas/.test(await words()), 20000, "Bea's page after the give-up").catch(() => {}); await wait(1000);
  const kimLeft = stub.sent.slice(kimSent0).map((m) => m.content);
  await clickTile('Kim');
  await until(async () => (await onBot()) === KIM && (await promptText()) !== '', 15000, "Kim's page with its words").catch(() => {}); await wait(1000);
  const kim = { trace: kimTrace, early: kimEarly, left: kimLeft, bot: await onBot(), prompt: await promptText(), line: await refusedLine(), sent: stub.sent.slice(kimSent0).map((m) => m.content) };
  check("a given-up message whose stream opens late, while the page is leaving: it is never sent then or after; back on the bot, the words wait with the not-sent line", kim.early.leaving && kim.early.sent === 0 && kim.early.held && kim.left.length === 0 && kim.sent.length === 0 && kim.bot === KIM && kim.prompt === 'hello kim' && /not sent/.test(kim.line ?? ''), kim);
  await clearPrompt();
  stub.sessions = []; stub.rowsBy.clear(); stub.stateBy.clear(); stub.fleet = null; freshStore(); stub.sent = []; stub.to = []; stub.made = []; stub.refused = [];

  if (want('inline:picking-the-open-bot-again')) {
  console.log('Behaviour · picking the open bot again (the live page, against the stand-in Barkpark)');
  // task-4a719948e5ff5b80: pick Bea with nothing held, then Ada (the open bot) again while Bea's page
  // is still loading (its reads held): the last click wins, and the rail and the page agree.
  stub.sessions = [session(SA), session(SB)]; stub.rows = []; freshStore(); stub.fleet = 'idle'; stub.stateBy.clear();
  stub.prefs.set('barkbot.bots', { ids: [ADA, BEA] });
  stub.prefs.set(`barkbot.bot.${ADA}`, rec('Ada', HOST_ID, SA));
  stub.prefs.set(`barkbot.bot.${BEA}`, rec('Bea', HOST_ID, SB));
  stub.rowsBy.set(SA, [{ seq: 1, role: 'user', source_markdown: 'apples please' }, { seq: 2, role: 'assistant', source_markdown: 'Here are the apples.' }]);
  stub.rowsBy.set(SB, [{ seq: 1, role: 'user', source_markdown: 'bananas please' }, { seq: 2, role: 'assistant', source_markdown: 'Here are the bananas.' }]);
  await open(`${base}/?bot=${ADA}`);
  await until(async () => (await live()).header === 'Ada' && /apples/.test(await words()), 15000, "Ada's page").catch(() => {}); await wait(500);
  const railOn = () => ev(() => document.querySelector('.rail-list .rail-tile[aria-current="page"]')?.getAttribute('aria-label').split(', ')[0] ?? null);
  precondition("the page opens on Ada with Ada's rows, and the rail shows Ada open", /apples please/.test(await words()) && (await railOn()) === 'Ada', { words: await words(), rail: await railOn() });
  const backKeys0 = stub.readKeys.length;
  stub.readDelay = 3000;
  await clickTile('Bea');
  await until(() => stub.readKeys.length > backKeys0, 5000, "Bea's page to start loading").catch(() => {}); await wait(300);
  const backMid = { rail: await railOn(), url: await onBot() };
  await clickTile('Ada');
  await wait(1000); stub.readDelay = 0;
  await wait(6000);
  const back = { mid: backMid, url: await onBot(), header: (await live()).header, rail: await railOn(), t: await words() };
  check("picking the open bot again while another bot's page is still loading: the last click wins, the page shows the open bot's rows, and the rail agrees", back.mid.rail === 'Bea' && back.url === ADA && back.header === 'Ada' && back.rail === 'Ada' && /apples please/.test(back.t) && !/bananas/.test(back.t), back);
  // The same when the pick was held for a new bot's first message and goes once that message went.
  const LYN = 'f2a3b4c5-d6e7-4f80-8192-a3b4c5d6e7f8';
  await newBot('Lyn', LYN);
  const lynSent0 = stub.sent.length, lynTo0 = stub.to.length, lynMade0 = stub.made.length;
  stub.createDelay = 700;
  await typeSend('hello lyn'); await wait(150); await clickTile('Bea'); stub.readDelay = 3000;
  await until(() => stub.sent.length > lynSent0, 15000, "Lyn's message").catch(() => {}); await wait(300);
  const lynMid = { rail: await railOn(), sent: stub.sent.length - lynSent0 };
  await clickTile('Lyn');
  await wait(1000); stub.readDelay = 0; stub.createDelay = 0;
  await wait(6000);
  const lyn = { mid: lynMid, url: await onBot(), header: (await live()).header, rail: await railOn(), shown: /hello lyn/.test(await words()), bea: /bananas/.test(await words()), sent: stub.sent.slice(lynSent0).map((m) => m.content), to: stub.to.slice(lynTo0), made: stub.made.slice(lynMade0) };
  check("a held pick that goes once the first message went, then the open bot picked again while that page loads: the page and the rail end on the open bot, and the message went once, to it", lyn.mid.rail === 'Bea' && lyn.mid.sent === 1 && lyn.url === LYN && lyn.header === 'Lyn' && lyn.rail === 'Lyn' && lyn.shown && !lyn.bea && JSON.stringify(lyn.sent) === JSON.stringify(['hello lyn']) && JSON.stringify(lyn.to) === JSON.stringify(lyn.made) && lyn.made.length === 1, lyn);
  stub.sessions = []; stub.rowsBy.clear(); stub.stateBy.clear(); stub.fleet = null; freshStore(); stub.sent = []; stub.to = []; stub.made = []; stub.refused = [];
  } // inline:picking-the-open-bot-again

  if (want('updates-check')) await retry(() => updatesCheck({ check, precondition, ev, open, base, click, wait, until, stub, host, page }));

  if (want('inline:the-computer-goes-away')) {
  console.log('Behaviour · the computer goes away (the live page, against the stand-in Barkpark)');
  const computer = () => ev(() => ({ state: document.querySelector('.computer-state')?.textContent ?? null, alert: document.querySelector('.chat-error')?.textContent ?? null, tile: !!document.querySelector('.computer .thumb'), screen: !!document.querySelector('.computer .thumb .face') }));
  stub.hosts = host(true);
  await open(`${base}/`);
  await until(async () => (await computer()).state === 'Asleep', 30000, 'the live page with a computer that is on').catch(() => {});
  let c = await computer();
  precondition('the live page shows a reachable computer and no alert', c.state === 'Asleep' && c.alert === null, c);
  check('control: while the computer is Asleep the Computer row draws its tile with the screen in it', c.tile && c.screen, c);
  stub.hosts = host(false);
  await until(async () => (await computer()).alert !== null, 10000, 'the page to notice').catch(() => {});
  c = await computer();
  check('the computer stops: within 10 s the card says Unreachable and the conversation says why (control: neither, while it was on)', c.state === 'Unreachable' && /unreachable/.test(c.alert ?? '') && /npm run host/.test(c.alert ?? ''), c);
  check('while the computer is Unreachable the Computer row keeps its tile but draws no screen in it (Grok 1.3.0, oracle-edit-avatar)', c.state === 'Unreachable' && c.tile && !c.screen, c);
  stub.hosts = host(true);
  await until(async () => (await computer()).alert === null, 10000, 'the page to notice').catch(() => {});
  c = await computer();
  check('the computer comes back: the alert goes and the card is as before, its screen drawn again', c.state === 'Asleep' && c.alert === null && c.screen, c);
  // A status read can outlast the 5 s between asks: a slow ask that answers offline lands after a later
  // ask that answered online. The card keeps the newer answer the whole time (no Unreachable, no alert).
  // The page's own ask is held in the browser, at its answer (DevTools Fetch, response stage): the app
  // server and the stand-in answer it at once, so no server read bound (READ_MS, 8 s) races the hold.
  // A hold at the stand-in did: on a slow runner the held ask failed instead of landing late. The held
  // ask is the first whose answer carries OFF_AT (the stand-in's offline answer); every later status
  // answer passes, and the held one lands 500 ms after the first of them, or after 20 s at most.
  const OFF_AT = '2026-01-02T03:04:05.000Z', isAsk = (t) => t.length < 2000 && t.includes('lastSeenAt') && t.includes('online');
  const heldAsk = { on: true, held: null, offline: 0, after: 0 };
  const pass = (requestId) => page.send('Fetch.continueResponse', { requestId }).catch(() => {});
  page.on('Fetch.requestPaused', async ({ requestId, request, responseHeaders = [] }) => {
    if (!heldAsk.on) return; // this rule is over: a later one's requests are not its own
    if (request.method !== 'GET' || responseHeaders.some((h) => /^content-type$/i.test(h.name) && /event-stream/.test(h.value))) return pass(requestId);
    const r = await page.send('Fetch.getResponseBody', { requestId }).catch(() => null);
    const t = r ? (r.base64Encoded ? Buffer.from(r.body, 'base64').toString() : r.body) : '';
    if (!isAsk(t)) return pass(requestId);
    if (heldAsk.held === null && t.includes(OFF_AT)) { heldAsk.held = requestId; heldAsk.offline++; stub.hosts = host(true); return void setTimeout(() => { if (heldAsk.held === requestId && !heldAsk.after) pass(requestId); }, 20000); }
    if (heldAsk.held !== null && !heldAsk.after) { heldAsk.after++; const held = heldAsk.held; await pass(requestId); return void setTimeout(() => pass(held), 500); }
    pass(requestId);
  });
  await page.send('Page.bringToFront'); await page.send('Page.setWebLifecycleState', { state: 'active' }); await windowFocus(true);
  await page.send('Fetch.enable', { patterns: [{ urlPattern: '*', resourceType: 'Fetch', requestStage: 'Response' }] });
  stub.hosts = [{ ...host(false)[0], last_seen_at: OFF_AT }];
  await until(() => heldAsk.held !== null, 15000, 'the slow status ask').catch(() => {});
  const seenSlow = new Set();
  for (const end = Date.now() + 14000; Date.now() < end; await wait(200)) { const x = await computer(); seenSlow.add(`${x.state}|${x.alert === null ? 'no alert' : 'alert'}`); }
  heldAsk.on = false; await page.send('Fetch.disable').catch(() => {}); stub.hosts = host(true);
  precondition('the page asked again while its slow offline status ask was held (a newer online ask overtook it)', heldAsk.held !== null && heldAsk.after === 1, { held: heldAsk.offline, after: heldAsk.after, seen: [...seenSlow], visible: await ev(() => [document.visibilityState, document.hasFocus()]) });
  check('a slow status ask answering offline lands after a newer one that answered online: the card stays Asleep with no alert throughout', seenSlow.size === 1 && seenSlow.has('Asleep|no alert'), { held: heldAsk.offline, after: heldAsk.after, seen: [...seenSlow] });
  } // inline:the-computer-goes-away

  console.log('Behaviour · the Computer card says Working while the bot works (the live page, against the stand-in Barkpark)');
  if (want('computer-working')) await retry(() => computerWorking({ check, precondition, ev, open, base, until, wait, stub, flip, host, session, freshStore }));

  console.log('Behaviour · the Computer card says Waiting for you while the bot waits on the person (the live page, against the stand-in Barkpark)');
  if (want('computer-waiting')) await retry(() => computerWaiting({ check, precondition, ev, open, base, until, wait, stub, flip, host, session, freshStore }));

  console.log('Behaviour · the computer status ask pauses while the tab is hidden (the live page, against the stand-in Barkpark)');
  if (want('status-hidden')) await retry(() => statusHidden({ check, precondition, ev, open, base, until, wait, stub, host }));

  // The bot asks leave before it acts (Barkpark's approval_requested, seen live 2026-11-13: plan
  // mode asks for its plan, then for each step). Nothing may be answered until the person presses.
  console.log("Behaviour · Settings shows the live page's own computer and build (the live page, against the stand-in Barkpark)");
  if (want('settings-live')) await retry(() => settingsLive({ check, precondition, ev, open, base, click, wait, until, stub, host }));

  console.log("Behaviour · Settings' Search settings finds a row on any page and opens it focused (the live page, against the stand-in Barkpark)");
  if (want('settings-search')) await retry(() => settingsSearch({ check, precondition, ev, open, base, click, key, type: insertText, wait, until, stub, host, page }));
  console.log('Behaviour · Search settings tells a screen reader how many settings match: 1 setting for spell, No settings match for zzz');
  if (want('settings-search-count')) await retry(() => settingsSearchCount({ check, precondition, ev, open, base, click, type: insertText, wait, until, stub, host }));

  console.log('Behaviour · Settings > Computer names months for a computer not heard from in weeks (the live page, against the stand-in Barkpark)');
  if (want('settings-ago')) await retry(() => settingsAgo({ check, precondition, ev, open, base, click, wait, until, stub, host }));

  console.log("Behaviour · Settings > Computer names the bot's computer (the live page, against the stand-in Barkpark)");
  if (want('settings-device')) await retry(() => settingsDevice({ check, precondition, ev, open, base, click, wait, until, stub, host }));

  console.log("Behaviour · Settings > Computer says Computer · Online now on Grok's green dot, or Unreachable with how to start it (the live page, against the stand-in Barkpark)");
  if (want('settings-online')) await retry(() => settingsOnline({ check, precondition, ev, open, base, click, wait, until, stub, host }));

  console.log('Behaviour · Copy link, Copy version and Copy npm run host copy without the clipboard API, or say Could not copy (the live page, against the stand-in Barkpark)');
  if (want('copy-no-clipboard')) await retry(() => copyNoClipboard({ check, precondition, ev, open, base, click, wait, until, key, stub, host, version: PINNED_VERSION }));

  console.log("Behaviour · Settings > Updates' notes mark opens What's new, this build's newest changes (the live page, against the stand-in Barkpark)");
  if (want('whats-new')) await retry(() => whatsNew({ check, precondition, ev, open, base, click, key, wait, until, stub, host }));

  console.log("Behaviour · a click anywhere else in Settings closes What's new, Settings stays open (the live page, against the stand-in Barkpark)");
  if (want('whats-new-outside')) await retry(() => whatsNewOutside({ check, precondition, ev, open, base, click, wait, until, stub, host }));

  wanted = 'the bot asks leave';
  console.log('Behaviour · the bot asks leave (the live page, against the stand-in Barkpark)');
  const SESSION = '00000000-0000-4000-8000-0000000000aa';
  stub.sessions = [{ id: SESSION, execution_target: 'registered_host', execution_host_id: host(true)[0].id, inserted_at: '2026-11-13T10:00:00Z', status: 'active' }];
  freshStore(); // the Main Bot is made again from this session, as today's bot moves in
  const card = () => ev(() => { const c = document.querySelector('.ask'); const r = (q) => { const b = c?.querySelector(q)?.getBoundingClientRect(); return b ? [b.x + b.width / 2, b.y + b.height / 2] : null; };
    return { shown: !!c, what: c?.querySelector('.ask-what')?.textContent ?? null, detail: c?.querySelector('.ask-detail')?.textContent ?? null, allow: r('.ask-allow'), deny: r('.ask-deny'), locked: !!c?.querySelector('.ask-allow')?.disabled }; });
  const asks = (id, tool, input) => say('approval_requested', { approval_id: id, native: { kind: 'approval_requested', approval_id: id, tool_name: tool, input } });
  await open(`${base}/`);
  await until(() => stub.streams.length > 0, 30000, 'the live page to open its conversation stream').catch(() => {});
  let k = await card();
  precondition('the live page has a conversation open and shows no card', stub.streams.length > 0 && !k.shown && stub.answers.length === 0, { streams: stub.streams.length, k, other: stub.other, page: await ev(() => ({ state: document.querySelector('.computer-state')?.textContent, note: document.querySelector('.chat-note')?.textContent ?? null, err: document.querySelector('.chat-error')?.textContent ?? null })) });
  say('turn_started');
  // Claude's NotebookEdit names its file notebook_path and its new text new_source; MultiEdit sends
  // its new text inside edits[]. Each is over before the next: a second ask waits behind the first.
  asks('ask-nb', 'NotebookEdit', { notebook_path: '/bot/home/plot.ipynb', new_source: 'plot(x)' });
  await until(async () => /plot\.ipynb/.test((await card()).what ?? ''), 5000, 'the notebook card').catch(() => {});
  const kNb = await card();
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
  asks('ask-me', 'MultiEdit', { file_path: '/bot/home/a.py', edits: [{ old_string: 'a', new_string: 'one' }, { old_string: 'b', new_string: 'two' }] });
  await until(async () => /a\.py/.test((await card()).what ?? ''), 5000, 'the multi-edit card').catch(() => {});
  const kMe = await card();
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
  asks('ask-1', 'Write', { file_path: '/bot/home/notes.txt', content: 'hi' });
  await until(async () => /notes\.txt/.test((await card()).what ?? ''), 5000, 'the card').catch(() => {});
  await wait(600);
  k = await card();
  check('the bot asks: a card says what for and what with, and nothing is answered (control: no card before the ask); a notebook edit names its notebook and shows its new source, a multi-edit shows each edit, old text out then new text in, in turn', k.shown && /asks to write notes\.txt/.test(k.what ?? '') && k.detail === 'hi' && /asks to change plot\.ipynb/.test(kNb.what ?? '') && kNb.detail === 'plot(x)' && /asks to change a\.py/.test(kMe.what ?? '') && kMe.detail === '-a+one-b+two' && stub.answers.length === 0, { k, kNb, kMe, answers: stub.answers });
  if (k.allow) { await click(...k.allow); await until(() => stub.answers.length > 0, 5000, 'the answer to reach the stand-in').catch(() => {}); await click(...k.allow); await wait(300); }
  k = await card();
  check('Allow: answers that ask once, with allow; a second press sends nothing; the card stays until the bot\'s computer has it', stub.answers.length === 1 && stub.answers[0].request_id === 'ask-1' && stub.answers[0].decision === 'allow' && k.shown && k.locked, { k, answers: stub.answers });
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
  await until(async () => !(await card()).shown, 5000, 'the card to go').catch(() => {});
  k = await card();
  check('the answer is confirmed: the card goes', !k.shown, k);
  asks('ask-2', 'Bash', { command: 'ls' });
  await until(async () => (await card()).shown, 5000, 'the second card').catch(() => {});
  k = await card();
  if (k.deny) { await click(...k.deny); await until(() => stub.answers.length > 1, 5000, 'the answer to reach the stand-in').catch(() => {}); }
  check('Deny: answers the new ask with deny', /asks to run a command/.test(k.what ?? '') && stub.answers.length === 2 && stub.answers[1].request_id === 'ask-2' && stub.answers[1].decision === 'deny', { k, answers: stub.answers });
  if (want('ask-plan')) await askPlan({ check, ev, until, asks, say, card });
  if (want('ring-plan')) await ringPlan({ check, ev, until, wait, asks, say, card, page });
  if (want('ask-diff')) await askDiff({ check, ev, until, asks, say, card });
  if (want('ask-detail')) await askDetail({ check, until, asks, say, card });
  if (want('ask-answered-card')) await askAnsweredCard({ check, precondition, ev, until, wait, click, stub, asks, say, card });
  wanted = 'the bot asks leave';
  // An answer that gets no sure reply: a gateway's 502 may come after Barkpark passed it on; only a 4xx is a sure no.
  const errorLine = () => ev(() => document.querySelector('.chat-error')?.textContent ?? null);
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
  await until(async () => !(await card()).shown, 5000, 'the deny card to go').catch(() => {});
  asks('ask-3', 'Bash', { command: 'pwd' });
  await until(async () => (await card()).shown, 5000, 'the third card').catch(() => {});
  stub.failApproval = 502; k = await card();
  if (k.allow) { await click(...k.allow); await until(async () => /reach/.test((await errorLine()) ?? ''), 5000, 'a line on the lost answer').catch(() => {}); }
  const on502 = await errorLine(), k502 = await card();
  stub.failApproval = 403;
  if (k502.allow) { await click(...k502.allow); await until(async () => /did not reach/.test((await errorLine()) ?? ''), 5000, 'a line on the refused answer').catch(() => {}); }
  const on403 = await errorLine();
  stub.failApproval = 0;
  check('an Allow whose answer gets a 502 says it may have reached the bot and to wait for the card to go; a 4xx still says it did not reach the bot', /may have reached the bot/.test(on502 ?? '') && /Wait for the card to go/.test(on502 ?? '') && !/did not reach/.test(on502 ?? '') && k502.shown && !k502.locked && /did not reach the bot/.test(on403 ?? '') && stub.answers.length === 2, { on502, on403, k502, answers: stub.answers.length });
  // Only a run failure's line goes when the next turn starts: a line about the person's own answer stays.
  say('turn_started'); await wait(400);
  const keptLine = await errorLine();
  say('turn_completed');
  check('a turn that starts after a line on a refused answer leaves that line as it is (control for the failure line that goes)', keptLine === on403 && /did not reach the bot/.test(keptLine ?? ''), { keptLine, on403 });

  // The bot asks the person to choose (claude's AskUserQuestion, seen live 2026-11-13).
  wanted = 'the bot asks a question';
  console.log('Behaviour · the bot asks a question (the live page, against the stand-in Barkpark)');
  const choices = () => ev(() => [...document.querySelectorAll('.ask-choice')].map((b) => { const r = b.getBoundingClientRect(); return { letter: b.querySelector('.ask-letter')?.textContent, label: b.querySelector('.ask-label')?.textContent, at: [r.x + r.width / 2, r.y + r.height / 2], pressed: b.getAttribute('aria-pressed') }; }));
  const sendAt = () => ev(() => { const b = document.querySelector('.ask .ask-allow'); const r = b?.getBoundingClientRect(); return b ? { at: [r.x + r.width / 2, r.y + r.height / 2], disabled: b.disabled } : null; });
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
  await until(async () => !(await card()).shown, 5000, 'the last card to go').catch(() => {});
  const posted = stub.answers.length;
  asks('q-1', 'AskUserQuestion', { questions: [{ question: 'Which fruit?', header: 'Fruit', multiSelect: false, options: [{ label: 'apple', description: 'red' }, { label: 'pear' }, { label: 'plum' }] }] });
  await until(async () => (await choices()).length === 3, 5000, 'the question card').catch(() => {});
  await wait(600);
  let c2 = await choices();
  check('a question: its choices are lettered A, B, C, and nothing is answered (control: the approval card has no choices)', c2.map((x) => x.letter + x.label).join() === 'Aapple,Bpear,Cplum' && stub.choices.length === 0 && !(await sendAt()), { c2, choices: stub.choices });
  if (c2[1]) { await click(...c2[1].at); await until(() => stub.choices.length > 0, 5000, 'the choice to reach the stand-in').catch(() => {}); await click(...c2[1].at); await wait(300); }
  check('pressing B answers that question once with "pear", as a choice and not as leave', stub.choices.length === 1 && stub.choices[0].request_id === 'q-1' && JSON.stringify(stub.choices[0].answers) === '{"Which fruit?":"pear"}' && stub.answers.length === posted, { choices: stub.choices, answers: stub.answers.length - posted });
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
  await until(async () => (await choices()).length === 0, 5000, 'the question card to go').catch(() => {});
  const kept = () => ev(() => [...document.querySelectorAll('.turn-card [aria-label="Your answer"]')].map((g) => ({ q: g.closest('.qcard')?.querySelector('.qcard-q')?.textContent, letter: g.querySelector('.ask-letter')?.textContent, label: g.querySelector('.ask-label')?.textContent, rows: g.querySelectorAll('.qcard-row').length })));
  await until(async () => (await kept()).length > 0, 3000, 'the answered card').catch(() => {});
  const k1 = await kept();
  check('once the bot has the answer, the card stays in the conversation answered: the question and only B pear (control: no choices left to press)', k1.length === 1 && k1[0].q === 'Which fruit?' && k1[0].letter === 'B' && k1[0].label === 'pear' && k1[0].rows === 1 && (await choices()).length === 0, { k1 });
  // The bot confirms a choice over the stream before the answer's 204 comes back: the card still
  // stays answered, its chosen row alone (useConversation.ts records it before transport.choose returns).
  asks('q-1b', 'AskUserQuestion', { questions: [{ question: 'Which colour?', multiSelect: false, options: ['red', 'green'] }] });
  await until(async () => (await choices()).length === 2, 5000, 'the colour question card').catch(() => {});
  const cb = await choices(), chb0 = stub.choices.length;
  stub.holdAnswer = true;
  if (cb[1]) { await click(...cb[1].at); await until(() => stub.heldAnswers.length > 0, 5000, 'the choice to reach the stand-in').catch(() => {}); }
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
  await until(async () => (await choices()).length === 0, 5000, 'the colour card to go').catch(() => {});
  const heldB = stub.heldAnswers.length;
  stub.holdAnswer = false; stub.heldAnswers.splice(0).forEach((done) => done());
  await until(async () => (await kept()).length > 1, 3000, 'the answered colour card').catch(() => {}); await wait(300);
  const kb = await kept();
  check('the bot confirms a choice before its answer comes back: the card still stays answered, the question and only B green (control: the answer was held when the bot confirmed)', heldB === 1 && stub.choices.length === chb0 + 1 && JSON.stringify(stub.choices.at(-1)?.answers) === '{"Which colour?":"green"}' && kb.length === 2 && kb[1].q === 'Which colour?' && kb[1].letter === 'B' && kb[1].label === 'green' && kb[1].rows === 1 && (await choices()).length === 0, { heldB, kb, choices: stub.choices.slice(chb0) });
  if (want('ask-letters')) await askLetters({ check, precondition, ev, page, wait, until, stub, choices, asks, say, clearPrompt });
  if (want('answer-bound')) await answerBound({ check, precondition, ev, wait, until, click, stub, choices, asks, say });
  if (want('ask-arrows')) await askArrows({ check, precondition, ev, wait, until, key, stub, choices, asks, say });
  if (want('ask-answer-focus')) await askAnswerFocus({ check, precondition, ev, page, wait, until, key, stub, choices, asks, say });
  if (want('ask-missing')) await askMissing({ check, precondition, ev, wait, until, click, stub, choices, asks, say });
  if (want('ask-header')) await askHeader({ check, precondition, ev, wait, until, click, stub, choices, asks, say });
  if (want('ask-marks')) await askMarks({ check, precondition, ev, wait, until, click, stub, choices, asks, say });
  wanted = 'the bot asks a question';
  asks('q-2', 'AskUserQuestion', { questions: [{ question: 'Which days?', multiSelect: true, options: ['Mon', 'Tue', 'Wed'] }, { question: 'Morning or evening?', multiSelect: false, options: ['Morning', 'Evening'] }] });
  await until(async () => (await choices()).length === 5, 5000, 'the second question card').catch(() => {});
  c2 = await choices();
  const before = (await sendAt())?.disabled, ch2 = stub.choices.length;
  if (c2.length === 5) { await click(...c2[0].at); await click(...c2[2].at); await click(...c2[4].at); await wait(200); }
  const ready = await sendAt();
  if (ready && !ready.disabled) { await click(...ready.at); await until(() => stub.choices.length > ch2, 5000, 'the choices to reach the stand-in').catch(() => {}); }
  check('two questions, one pick-several: Send waits until each has a choice, then answers both', before === true && stub.choices.length === ch2 + 1 && JSON.stringify(stub.choices.at(-1)?.answers) === '{"Which days?":["Mon","Wed"],"Morning or evening?":"Evening"}', { before, ready, choices: stub.choices.slice(ch2) });

  // A reload in the middle of an ask: Barkpark's stored row brings the card back, but only while
  // the bot is waiting on the person (a stopped turn leaves its row "pending" for ever).
  wanted = 'an ask after a reload';
  console.log('Behaviour · an ask after a reload (the live page, against the stand-in Barkpark)');
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'please', metadata: {} }, { seq: 2, role: 'approval', source_markdown: 'Write', metadata: { request_id: 'ask-9', tool_name: 'Write', input: { file_path: '/bot/home/a.txt', content: 'x' }, approval_status: 'pending' } }];
  stub.fleet = 'idle';
  await open(`${base}/`);
  await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) === 1, 15000, 'the stored conversation').catch(() => {});
  await wait(800);
  k = await card();
  const idleShown = k.shown;
  stub.fleet = 'blocked';
  await open(`${base}/`);
  await until(async () => (await card()).shown, 10000, 'the card after the reload').catch(() => {});
  k = await card();
  const n = stub.answers.length;
  if (k.allow) { await click(...k.allow); await until(() => stub.answers.length > n, 5000, 'the answer').catch(() => {}); }
  check('a reload while the bot waits: the card is back and Allow answers that ask (control: no card when the bot is idle and the row is stale)', !idleShown && k.shown && /asks to write a\.txt/.test(k.what ?? '') && stub.answers.at(-1)?.request_id === 'ask-9' && stub.answers.length === n + 1, { idleShown, k, answers: stub.answers.slice(n) });
  // An answered question after a reload (task-189078c39ac04e2d): Barkpark's stored question row
  // keeps the chosen answers (metadata.answers, Barkpark #28852), so the card is back answered, in
  // its place between the message and the reply, its chosen row alone. The pick-several question has
  // its own card under it, a row for each choice; Barkpark stores those as one string, joined with
  // ', ' in the order pressed, and the card has the question's order. When the stream opens again its rows come again: still one card each.
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'pick a fruit', metadata: {} },
    { seq: 2, role: 'question', source_markdown: 'AskUserQuestion', metadata: { request_id: 'q-9', tool_name: 'AskUserQuestion', approval_status: 'allowed', input: { questions: [{ question: 'Which fruit?', multiSelect: false, options: [{ label: 'apple' }, { label: 'pear' }, { label: 'plum' }] }, { question: 'Which days?', multiSelect: true, options: ['Mon', 'Tue', 'Wed'] }] }, answers: { 'Which fruit?': 'plum', 'Which days?': 'Wed, Mon' } } },
    { seq: 3, role: 'assistant', source_markdown: 'Plum it is.', metadata: {} }];
  stub.fleet = 'idle';
  await open(`${base}/`);
  await until(async () => (await kept()).length > 0, 10000, 'the answered card after the reload').catch(() => {}); await wait(500);
  const placed = () => ev(() => { const all = [...document.querySelectorAll('.bubble, .turn-card [aria-label="Your answer"]')]; const at = (f) => all.findIndex(f); return [at((e) => e.textContent.includes('pick a fruit')), at((e) => e.matches('[aria-label="Your answer"]')), at((e) => e.textContent.includes('Plum it is.'))]; });
  const k9 = await kept(), p9 = await placed();
  const d9 = await ev(() => [...([...document.querySelectorAll('.turn-card [aria-label="Your answer"]')][1]?.querySelectorAll('.qcard-row') ?? [])].map((r) => `${r.querySelector('.ask-letter')?.textContent} ${r.querySelector('.ask-label')?.textContent}`).join('|'));
  stub.streams.forEach((r) => r.destroy());
  await until(() => stub.streams.length > 0, 10000, 'the stream to open again').catch(() => {}); await wait(1500);
  const again9 = await kept();
  check('a reload after a question was answered: its card is back answered, C plum alone, between the message and the reply; the pick-several one is back under it, A Mon and C Wed; the stream opening again adds no further card (control: no choices to press)', k9.length === 2 && k9[0].q === 'Which fruit?' && k9[0].letter === 'C' && k9[0].label === 'plum' && k9[0].rows === 1 && k9[1].q === 'Which days?' && k9[1].rows === 2 && d9 === 'A Mon|C Wed' && p9[0] >= 0 && p9[0] < p9[1] && p9[1] < p9[2] && again9.length === 2 && (await choices()).length === 0, { k9, d9, p9, again9 });

  // A refused conversation stream opens again (lib/stream-reopen.mjs).
  if (want('stream-reopen')) await retry(() => streamReopen({ check, stub, ev, open, base, until, wait, page, key }));
  // A stream that gave up opens again from its line's Listen again, no reload (lib/stream-listen-again.mjs).
  if (want('stream-listen-again')) await retry(() => streamListenAgain({ check, stub, ev, open, base, until, wait, key }));
  // A stream down longer than 2 s says Reconnecting, and the line goes on the next open (lib/stream-reconnecting.mjs).
  if (want('stream-reconnecting')) await retry(() => streamReconnecting({ check, stub, ev, open, base, wait, until, page, key }));
  // A conversation stream answered 200 with JSON reaches the browser as 502 and opens again (lib/stream-not-events.mjs).
  if (want('stream-not-events')) await retry(() => streamNotEvents({ check, stub, ev, open, base, until, wait }));
  // A dropped conversation stream opens again within about a second (lib/stream-retry.mjs).
  if (want('stream-retry')) await retry(() => streamRetry({ check, stub, ev, open, base, until, wait }));
  // A closed fleet stream opens again at once on an online event or the tab shown (lib/fleet-wake.mjs).
  if (want('fleet-wake')) await retry(() => fleetWake({ check, stub, ev, open, base, until, wait }));

  // A picture goes with a message (store its bytes, then send its id and name).
  wanted = 'a picture with a message';
  console.log('Behaviour · a picture with a message (the live page, against the stand-in Barkpark)');
  // A 1x1 png, written for this run: the chooser is given a real file, as a person's pick is.
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const pngPath = path('.cache', `behaviour-picture-${CHROME_PORT}.png`);
  const pngId = createHash('sha256').update(PNG).digest('hex');
  // Earlier rules (waiting-reload.mjs) store pictures and files too; this section counts from none.
  stub.rows = []; stub.fleet = 'idle'; stub.uploads = [];
  const pictureStreams = new Set(stub.streams);
  await open(`${base}/`);
  await until(() => stub.streams.some((s) => s.sid === SESSION && !pictureStreams.has(s)), 30000, 'the new conversation stream');
  await page.send('DOM.enable');
  const { root } = await page.send('DOM.getDocument');
  const { nodeId } = await page.send('DOM.querySelector', { nodeId: root.nodeId, selector: '.composer-wrap input[type=file]' });
  precondition('the composer has a file chooser, and nothing has been stored or sent', !!nodeId && stub.uploads.length === 0 && stub.sent.length === 0, { nodeId, uploads: stub.uploads, sent: stub.sent });
  const waiting = () => ev(() => ({ chips: [...document.querySelectorAll('.composer-attachments [role=listitem]:not([data-read=reading])')].map((x) => x.getAttribute('aria-label')), send: document.querySelector('.composer .round.voice')?.getAttribute('aria-label') }));
  precondition('no earlier chip or bubble before the pick', await ev(() => !document.querySelector('.composer-attachments, .bubble') && !document.querySelector('.prompt').innerText.trim()), await waiting());
  writeFileSync(pngPath, PNG);
  try {
    await page.send('DOM.setFileInputFiles', { nodeId, files: [pngPath] });
    await until(async () => (await waiting()).chips.length === 1, 10000, 'the chip');
  } finally { rmSync(pngPath, { force: true }); }
  let w = await waiting();
  check('a picked picture waits as a thumbnail in the box, the round button says Send message, and nothing is stored or sent yet', w.chips.length === 1 && /behaviour-picture/.test(w.chips[0]) && w.send === 'Send message' && stub.uploads.length === 0 && stub.sent.length === 0, { w, uploads: stub.uploads.length, sent: stub.sent.length });
  await ev(() => document.querySelector('.prompt').focus());
  await page.send('Input.insertText', { text: 'look' });
  precondition('only the picked picture waits with look', (await waiting()).chips.join() === pngPath.split('/').pop() && !stub.sent.length && !stub.uploads.length && await ev(() => document.activeElement.matches('.prompt') && document.activeElement.innerText.trim() === 'look' && !document.querySelector('.picture-tiles')), w);
  await key('Enter');
  await until(() => stub.sent.length > 0, 15000, 'the message to reach the stand-in');
  await until(async () => (await ev(() => document.querySelector('.picture-tiles img')?.naturalWidth ?? 0)) > 0, 15000, 'the picture to show above the bubble');
  w = await waiting();
  const shown = await ev(() => ({ imgs: [...document.querySelectorAll('.turn-attached .picture-tiles img')].map((i) => [i.getAttribute('src'), i.naturalWidth]), text: [...document.querySelectorAll('.bubble-user .bubble-text')].at(-1)?.textContent }));
  check('Enter: the picture is stored once, the message names it by id and name, the chip is gone, and the picture shows as a tile above the message\'s words, from the box\'s own copy (oracle 1.0.3: its own row above the bubble)', stub.uploads.length === 1 && stub.uploads[0] === pngId && stub.sent.length === 1 && stub.sent[0].content === 'look' && JSON.stringify(stub.sent[0].attachments) === JSON.stringify([{ id: pngId, name: pngPath.split('/').pop() }]) && w.chips.length === 0 && shown.imgs.length === 1 && shown.imgs[0][0] === `data:image/png;base64,${PNG.toString('base64')}` && shown.imgs[0][1] === 1 && shown.text === 'look', { uploads: stub.uploads, sent: stub.sent, w, shown });
  await ev(() => document.querySelector('.prompt').focus());
  await page.send('Input.insertText', { text: 'words only' });
  const wordsReady = () => ev(() => document.activeElement.matches('.prompt') && document.activeElement.innerText.trim() === 'words only' &&
    document.querySelector('.bubble-user:not([data-sending]) .bubble-text')?.textContent === 'look' && !document.querySelector('.composer-attachments'));
  await until(wordsReady, 15000, 'the first message taken and the next ready');
  precondition('the second message has no picture', stub.sent.length === 1 && !(await waiting()).chips.length, { sent: stub.sent });
  await key('Enter');
  const heldWords = () => ev(() => document.querySelector('.convo > .composer-wrap .composer-quiet')?.textContent ?? '');
  if ((await heldWords()).startsWith('Your last message is on its way')) {
    await until(async () => ['', 'You can send this now.'].includes(await heldWords()), 15000, 'the first send to release the words');
    precondition('the same words still wait alone', stub.sent.length === 1 && await wordsReady(), { sent: stub.sent });
    await key('Enter');
  }
  await until(() => stub.sent.length > 1, 15000, 'the second message');
  await until(() => ev(() => [...document.querySelectorAll('.bubble-user:not([data-sending]) .bubble-text')].map((e) => e.textContent).join('|') === 'look|words only'), 15000, 'both messages accepted in order');
  check('a message without a picture names none (control)', stub.sent.length === 2 && stub.sent[1].content === 'words only' && !('attachments' in stub.sent[1]) && stub.uploads.length === 1, { sent: stub.sent });
  // A press on the tile opens it in our viewer, by our route, under the name it was sent with; never
  // a new tab (task-a58919378f43975d; the viewer's own rules: lib/picture-viewer.mjs). Escape closes it.
  const tile = await ev(() => { const r = document.querySelector('.turn-attached .picture-tiles .tile-open')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  precondition('one tile and no viewer before opening the picture just sent', !!tile && await ev(() => document.querySelectorAll('.tile-open').length === 1 && !document.querySelector('.viewer')), { tile });
  const url = `/api/chat/${stub.to.at(-1)}/attachments/${pngId}`; // the conversation both messages went to; the tile itself keeps the box's copy till a reload
  let viewed;
  try {
    await ev(() => { window.__pictureOpen = window.open; window.__pictureTabs = []; window.open = (...a) => { window.__pictureTabs.push(a); return null; }; });
    await click(...tile);
    await until(() => ev(() => !!document.querySelector('[role=dialog].viewer')), 10000, 'the viewer');
    viewed = await ev(() => ({ opened: window.__pictureTabs, img: document.querySelector('.viewer-stage img')?.getAttribute('src'), pill: document.querySelector('#viewer-name')?.textContent }));
  } finally {
    await ev(() => { if (window.__pictureOpen) window.open = window.__pictureOpen; delete window.__pictureOpen; delete window.__pictureTabs; });
  }
  check('a press on a picture just sent opens it in our viewer at our route, under the name it was sent with, and no new tab (a new tab before)', !!tile && viewed.opened.length === 0 && viewed.img === url && viewed.pill === `behaviour-picture-${CHROME_PORT}.png`, { tile, viewed, url });
  await key('Escape');
  // What the viewer's picture gets: the picture as itself, never sniffed; the same id named under another
  // conversation is refused (Barkpark's 404, passed on), and no bytes come back.
  const OTHER_SESSION = '00000000-0000-4000-8000-0000000000ee';
  const got = await ev(async (u, other) => { const f = async (x) => { const r = await fetch(x); const b = await r.arrayBuffer(); return [r.status, r.headers.get('content-type'), r.headers.get('x-content-type-options'), b.byteLength, new TextDecoder().decode(b.slice(0, 40))]; }; return [await f(u), await f(u.replace(/chat\/[^/]+\//, `chat/${other}/`))]; }, url, OTHER_SESSION);
  check('the viewer\'s picture comes as image/png with nosniff; the same id under another conversation is a 404 with no picture in it, only the not-ours line (server/own-session.ts)', got[0][0] === 200 && got[0][1] === 'image/png' && got[0][2] === 'nosniff' && got[0][3] === PNG.length && got[1][0] === 404 && !/^image\//.test(got[1][1] ?? '') && got[1][4].startsWith('This conversation could not be checked') && got[1][3] < 200, { got });
  if (want('picture-viewer')) await replayPicture({ check, stub, ev, reload: reloadPage, until, page }, stub.sent[0], stub.to.at(-1), pngPath.split('/').pop());

  // A text file goes with a message as a picture does, named by its id and its name; the sent
  // message shows it as a file card (oracle 1.0.3, oracle-file-sent), also after a reload.
  wanted = 'a text file with a message';
  console.log('Behaviour · a text file with a message (the live page, against the stand-in Barkpark)');
  const NOTE = Buffer.from('The code is K7-PLUM-42.\n'); const noteId = createHash('sha256').update(NOTE).digest('hex');
  const notePath = path('.cache', `note-${CHROME_PORT}.txt`); writeFileSync(notePath, NOTE);
  const mdPath = path('.cache', `plan-${CHROME_PORT}.md`); writeFileSync(mdPath, NOTE);
  const zipPath = path('.cache', `bundle-${CHROME_PORT}.zip`); writeFileSync(zipPath, Buffer.from('504b0304140000000000', 'hex'));
  const binPath = path('.cache', `blob-${CHROME_PORT}`); /* no extension: the browser gives it no type, so Barkpark judges it */ writeFileSync(binPath, Buffer.from([0, 1, 2, 3, 0xff, 0]));
  const pick = async (file) => { const { root: r } = await page.send('DOM.getDocument'); const { nodeId: n } = await page.send('DOM.querySelector', { nodeId: r.nodeId, selector: '.composer-wrap input[type=file]' }); await page.send('DOM.setFileInputFiles', { nodeId: n, files: [file] }); };
  const box = () => ev(() => ({ chips: [...document.querySelectorAll('.composer-attachments [role=listitem]:not([data-read=reading])')].map((x) => x.getAttribute('aria-label')), size: document.querySelector('.composer-attachments .file-size')?.textContent ?? null, words: document.querySelector('.prompt')?.innerText.trim() ?? '', line: document.querySelector('.composer-refused')?.textContent ?? null, cards: [...document.querySelectorAll('.turn-attached .file-card')].map((x) => [x.getAttribute('aria-label'), x.querySelector('.file-size')?.textContent]), bubbles: document.querySelectorAll('.bubble-user').length }));
  const type = async (text) => { await ev(() => document.querySelector('.prompt').focus()); await page.send('Input.insertText', { text }); };
  const sent0 = stub.sent.length; const up0 = stub.uploads.length;
  await pick(zipPath);
  await until(async () => (await box()).line !== null, 5000, 'the refusal line').catch(() => {});
  let f = await box();
  check('a zip is refused in a plain line, and nothing is stored or sent', /bundle-\d+\.zip is not a picture, a text file or a PDF/.test(f.line ?? '') && f.chips.length === 0 && stub.uploads.length === up0 && stub.sent.length === sent0 && stub.refused.length === 0, { f, uploads: stub.uploads.length - up0, sent: stub.sent.length - sent0 });
  // A dropped HEIC is a picture of a kind BarkBot cannot send, never "not a picture" (that line before).
  const heicName = `photo-${CHROME_PORT}.heic`;
  await ev((n) => { const dt = new DataTransfer(); dt.items.add(new File([new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112])], n, { type: 'image/heic' })); document.querySelector('.composer').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); }, heicName);
  await until(async () => (await box()).line?.includes(heicName), 5000, 'the picture-kind line').catch(() => {});
  f = await box();
  check('a dropped HEIC is refused as a picture BarkBot cannot send (PNG, JPEG, GIF or WebP only), not as "not a picture", with no chip, and nothing is stored or sent', (f.line ?? '').includes(`${heicName} is a picture BarkBot cannot send: PNG, JPEG, GIF or WebP only`) && !(f.line ?? '').includes(`${heicName} is not a picture`) && f.chips.length === 0 && stub.uploads.length === up0 && stub.sent.length === sent0 && stub.refused.length === 0, { f, uploads: stub.uploads.length - up0, sent: stub.sent.length - sent0 });
  // A name with a zero-width joiner (U+200D, a format character) is refused here, and the line says why that fits.
  const zwjName = `joined\u200Dname-${CHROME_PORT}.txt`; const zwjPath = path('.cache', zwjName); writeFileSync(zwjPath, NOTE);
  await pick(zwjPath);
  await until(async () => (await box()).line?.includes(zwjName), 5000, 'the refused-name line').catch(() => {});
  f = await box();
  rmSync(zwjPath, { force: true });
  check('a file named with a zero-width joiner is refused in a line naming it and invisible format characters, and nothing is stored or sent (no format characters before)', (f.line ?? '').includes(`${zwjName} has a name that cannot be sent`) && /invisible format characters/.test(f.line ?? '') && f.chips.length === 0 && stub.uploads.length === up0 && stub.sent.length === sent0 && stub.refused.length === 0, { f, uploads: stub.uploads.length - up0, sent: stub.sent.length - sent0 });
  // A file's kind carries a fit only on its exact text: ".txt" (measured on the oracle), and no other.
  const kindSpacing = () => ev(() => { const e = document.querySelector('.composer-attachments .file-ext'); return e ? [e.textContent, getComputedStyle(e).letterSpacing] : null; });
  await pick(mdPath);
  await until(async () => (await box()).chips.length === 1, 5000, 'the .md chip').catch(() => {});
  const mdKind = await kindSpacing();
  await ev(() => document.querySelector('.attach-file-remove')?.click());
  await until(async () => (await box()).chips.length === 0, 5000, 'the .md chip to go').catch(() => {});
  await pick(notePath);
  await until(async () => (await box()).chips.length === 1, 5000, 'the file chip').catch(() => {});
  const txtKind = await kindSpacing();
  check('a file\'s kind is fitted on its exact text only: ".md" draws at the name\'s 0.14px, ".txt" at its own -0.2px', mdKind?.[0] === '.md' && mdKind[1] === '0.14px' && txtKind?.[0] === '.txt' && txtKind[1] === '-0.2px', { mdKind, txtKind });
  f = await box();
  check('a picked text file waits in the box by name and size, and nothing is stored or sent yet', f.chips.length === 1 && /^note-\d+\.txt$/.test(f.chips[0]) && f.size === `${NOTE.length}B` && f.line === null && stub.uploads.length === up0 && stub.sent.length === sent0, { f });
  await type('read it'); await key('Enter');
  await until(() => stub.sent.length > sent0, 8000, 'the message to reach the stand-in').catch(() => {});
  await until(async () => (await box()).cards.length > 0, 8000, 'the file card').catch(() => {});
  f = await box();
  const named = stub.sent[sent0]?.attachments;
  check('Enter: the file is stored once, the message names it by id and name, and the sent message shows it as a file card above its words', stub.uploads.length === up0 + 1 && stub.uploads.at(-1) === noteId && stub.sent.length === sent0 + 1 && stub.sent[sent0].content === 'read it' && JSON.stringify(named) === JSON.stringify([{ id: noteId, name: notePath.split('/').pop() }]) && f.chips.length === 0 && f.cards.length === 1 && f.cards[0][0] === `Open ${notePath.split('/').pop()}` && f.cards[0][1] === `${NOTE.length}B`, { uploads: stub.uploads.slice(up0), named, f });
  // Barkpark refuses what is not text, a PDF or a picture: the line says so and nothing is sent.
  await pick(binPath);
  await until(async () => (await box()).chips.length === 1, 5000, 'the unknown file chip').catch(() => {});
  await type('and this'); await key('Enter');
  await until(() => stub.refused.length > 0, 8000, 'the upload to be refused').catch(() => {});
  await until(async () => (await box()).line !== null, 5000, 'the refusal line').catch(() => {});
  f = await box();
  check('a file Barkpark refuses: the line says it was not taken, nothing is sent, and the words and the file stay in the box', stub.refused.length === 1 && stub.refused[0].upload && stub.sent.length === sent0 + 1 && /blob-\d+ was not taken/.test(f.line ?? '') && f.words === 'and this' && f.chips.length === 1, { refused: stub.refused, sent: stub.sent.length - sent0, f });
  // The same draft again, its upload answered by a gateway's 502: the line names the file and says nothing was sent.
  stub.failUpload = 1; const uf0 = stub.uploadFailures;
  await ev(() => document.querySelector('.prompt').focus()); await key('Enter');
  await until(() => stub.uploadFailures > uf0, 8000, 'the upload to fail').catch(() => {});
  await until(async () => /could not be stored/.test((await box()).line ?? ''), 5000, 'the failed-upload line').catch(() => {});
  f = await box();
  check('an upload that fails with a 502: the line names the file and says nothing was sent, nothing is sent, and the words and the file stay in the box', stub.uploadFailures === uf0 + 1 && stub.sent.length === sent0 + 1 && /blob-\d+ could not be stored, so nothing was sent/.test(f.line ?? '') && f.words === 'and this' && f.chips.length === 1, { failures: stub.uploadFailures - uf0, sent: stub.sent.length - sent0, f });
  stub.failUpload = 0;
  const badUpload = `${binPath.split('/').pop()} could not be stored, so nothing was sent: Bad Gateway`;
  const uploadSend0 = stub.keyed.length;
  stub.malformedUpload = true;
  await ev(() => document.querySelector('.prompt').focus()); await key('Enter');
  await until(async () => (await box()).line === badUpload, 5000, 'the malformed-upload refusal').catch(() => {});
  stub.malformedUpload = false;
  f = await box();
  check('a malformed upload reply uses the existing refusal, keeps the words and file, and sends nothing', f.line === badUpload && f.words === 'and this' && f.chips.length === 1 && stub.keyed.length === uploadSend0, { f, sends: stub.keyed.slice(uploadSend0) });
  await ev(() => document.querySelector('.attach-file-remove')?.click());
  await ev(() => { const p = document.querySelector('.prompt'); p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); });
  // A computer that cannot take files (Barkpark's 422): a plain line, the draft kept; once it can, the same draft goes.
  const b0 = (await box()).bubbles;
  stub.noFiles = true;
  await pick(notePath);
  await until(async () => (await box()).chips.length === 1, 5000, 'the file chip').catch(() => {});
  await type('try again'); await key('Enter');
  await until(() => stub.refused.length > 1, 8000, 'the message to be refused').catch(() => {});
  await until(async () => (await box()).line !== null, 5000, 'the refusal line').catch(() => {});
  f = await box();
  check("a computer that cannot take files: a plain line says so, nothing is sent, and the words and the file stay in the box", stub.refused.length === 2 && stub.refused[1].message?.content === 'try again' && stub.sent.length === sent0 + 1 && /cannot take this file/.test(f.line ?? '') && f.words === 'try again' && f.chips.length === 1 && f.bubbles === b0, { refused: stub.refused, b0, f });
  stub.noFiles = false;
  await ev(() => document.querySelector('.prompt').focus()); await key('Enter');
  await until(() => stub.sent.length > sent0 + 1, 8000, 'the kept draft to go').catch(() => {});
  await wait(300);
  f = await box();
  check('the kept draft is a real one: Enter sends those words and that file (control)', stub.sent.length === sent0 + 2 && stub.sent.at(-1).content === 'try again' && JSON.stringify(stub.sent.at(-1).attachments) === JSON.stringify([{ id: noteId, name: notePath.split('/').pop() }]) && f.line === null && f.chips.length === 0 && f.bubbles === b0 + 1, { sent: stub.sent.slice(sent0), f });
  // After a reload the card comes from the stored row: Barkpark's attachments[] carries the file's name.
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'read it', attachments: [{ id: noteId, media_type: 'text/plain', byte_size: NOTE.length, url: `/v1/chat/sessions/${SESSION}/attachments/${noteId}`, name: 'note.txt' }] }, { seq: 2, role: 'user', source_markdown: 'words only' }];
  await open(`${base}/`);
  await until(async () => (await box()).bubbles >= 2, 30000, 'the stored rows').catch(() => {});
  f = await box();
  check('a reload: the stored row shows its file card by name and size, once (control: the row with no attachments shows none)', f.bubbles === 2 && f.cards.length === 1 && f.cards[0][0] === 'Open note.txt' && f.cards[0][1] === `${NOTE.length}B`, { f });
  stub.rows = [];
  if (want('open-files')) await retry(() => openFiles({ check, precondition, ev, open, base, until, stub, page, click, session: SESSION, note: NOTE, noteId }));
  if (want('text-reader')) await retry(() => textReader({ check, precondition, ev, open, base, until, stub, page, key, click, session: SESSION }));
  if (want('reader-long')) await retry(() => readerLong({ check, precondition, ev, open, base, until, stub, page, click, session: SESSION }));
  // Command+F in the reader finds needle on line 40000 of 50,000 lines, draws and marks it, 1 of 1 (reader-find.mjs).
  if (want('reader-find')) await retry(() => readerFind({ check, precondition, ev, open, base, until, stub, page, click, session: SESSION }));
  if (want('ring-reader')) await retry(() => ringReader({ check, precondition, ev, open, base, until, wait, windowFocus, stub, page, click, session: SESSION }));
  if (want('reader-copy')) await retry(() => readerCopy({ check, precondition, ev, open, base, until, wait, stub, click, session: SESSION }));
  if (want('own-session')) await ownSessionDoors({ check, precondition, ev, base, stub, session: SESSION, hostId: HOST_ID, otherHost: OTHER_HOST, note: NOTE, noteId, rec });
  if (want('file-bad-id')) await fileBadId({ check, base, session: SESSION, noteId });
  if (want('fn-shapes')) await fnShapes({ check, precondition, ev, stub, session: SESSION, hostId: HOST_ID });
  if (want('unreachable-line')) await unreachableLine({ check, precondition, ev, stub, session: SESSION });
  if (want('html-error')) await htmlError({ check, precondition, ev, stub, session: SESSION });
  if (want('create-shape')) await createShape({ check, precondition, ev, stub });
  if (want('upload-shape')) await uploadShape({ check, precondition, ev, stub, session: SESSION });
  if (want('own-session')) await retry(() => ownSessionComposer({ check, precondition, ev, open, base, until, key, page, wait, stub, hostId: HOST_ID }));
  // Every fleet stream shares one judge (server/fleet.ts): fleetOneRead first, on a judge left
  // stale; fleetCursor next, on a fresh good read; ownFleet last, and its last read (our computer
  // revoked) is let go stale before the pages after it open fleet streams of their own.
  if (want('fleet-one-read')) await fleetOneRead({ check, precondition, base, stub, session: SESSION });
  if (want('fleet-cursor')) await fleetCursor({ check, precondition, base, stub, session: SESSION });
  if (want('own-session')) await ownFleet({ check, precondition, base, stub, session: SESSION, hostId: HOST_ID });
  if (want('inline:server-chat-resilience')) await retry(() => {
    const cases = [
      'fleet delivers proven snapshot',
      'fleet reconnects before a replacement state',
      'archived conversations lose cached ownership',
      'fleet keeps unrelated updates flowing during a stalled proven session detail read',
      'fleet keeps detail slots free while eight unproven rows await a preference refresh',
      'fleet queue overflow delivers a blocked bot outside the reconnect snapshot',
      'Create reports the HTTP error reason or Bad Gateway for malformed host-list replies',
      'Main Bot move-in only tries',
    ];
    const run = spawnSync(process.execPath, ['--test', `--test-name-pattern=${cases.join('|')}`, path('scripts', 'server-chat-resilience.test.mjs')], { encoding: 'utf8', timeout: 15000 });
    const passed = run.stdout?.match(/^ok \d+ - /gm)?.length ?? 0;
    check('fleet updates and replay during stalled reads, archived session rejection, Main Bot archive metadata, and New Bot refusal copy', run.status === 0 && passed === cases.length, { status: run.status, stdout: run.stdout, stderr: run.stderr, error: run.error?.message });
  }); // inline:server-chat-resilience
  if (want('inline:fleet-partial-snapshot')) await retry(() => {
    const run = spawnSync(process.execPath, ['--test', '--test-name-pattern=fleet partial snapshot', path('scripts', 'server-chat-resilience.test.mjs')], { encoding: 'utf8', timeout: 15000 });
    const passed = run.stdout?.match(/^ok \d+ - /gm)?.length ?? 0;
    check('partial fleet snapshots keep pending bots and refresh previews only on a confirmed idle state', run.status === 0 && passed === 2, { status: run.status, stdout: run.stdout, stderr: run.stderr, error: run.error?.message });
  }); // inline:fleet-partial-snapshot
  await wait(10500);
  if (want('hosts-unread')) await retry(() => hostsUnread({ check, ev, open, base, until, stub, page, leave }));
  if (want('picture-viewer')) await retry(() => pictureTwice({ check, precondition, ev, open, base, until, key, stub, click, session: SESSION, page }));
  if (want('picture-viewer')) await retry(() => pictureViewer({ check, precondition, ev, open, reload: reloadPage, base, until, key, stub, click, session: SESSION, page }));
  if (want('picture-viewer')) await retry(() => pictureHistory({ check, precondition, ev, open, base, until, key, stub, click, page, setUpPair, tileOf, ADA, BEA, SA, SB }));
  if (want('viewer-announce')) await retry(() => viewerAnnounce({ check, precondition, ev, open, base, until, key, stub, click, session: SESSION }));
  if (want('viewer-ends')) await retry(() => viewerEnds({ check, precondition, ev, open, base, until, key, stub, click, session: SESSION, page }));
  if (want('viewer-markup')) await retry(() => viewerMarkup({ check, precondition, ev, open, base, until, key, stub, click, session: SESSION, page }));
  if (want('markup-undo-keys')) await retry(() => markupUndoKeys({ check, precondition, ev, open, base, until, key, stub, click, session: SESSION, page }));
  if (want('markup-kept')) await retry(() => markupKept({ check, precondition, ev, open, base, until, key, stub, click, session: SESSION, page }));
  if (want('markup-done-focus')) await retry(() => markupDoneFocus({ check, precondition, ev, open, base, until, stub, click, session: SESSION, page }));
  if (want('markup-no-zoom')) await retry(() => markupNoZoom({ check, precondition, ev, open, base, until, key, stub, click, session: SESSION, page }));
  if (want('markup-full')) await retry(() => markupFull({ check, precondition, ev, open, base, until, stub, click, page }));
  if (want('markup-other-bot')) await retry(() => markupOtherBot({ check, precondition, ev, open, base, until, stub, click, page, rec, session, tileOf, host: HOST_ID, ada: ADA, bo: BEA, sa: SA, sb: SB }));
  if (want('viewer-broken')) await retry(() => viewerBroken({ check, precondition, ev, open, base, until, wait, key, stub, click, session: SESSION, page }));
  if (want('viewer-copy')) await retry(() => viewerCopy({ check, precondition, ev, open, base, until, key, stub, click, session: SESSION, page }));
  if (want('viewer-phone-name')) await retry(() => viewerPhoneName({ check, precondition, ev, open, base, until, key, stub, click, session: SESSION, page }));
  if (want('viewer-copy-refused')) await retry(() => viewerCopyRefused({ check, precondition, ev, open, base, until, wait, stub, click, session: SESSION, page }));
  if (want('viewer-copy-key')) await retry(() => viewerCopyKey({ check, precondition, ev, open, base, until, key, stub, click, session: SESSION }));
  if (want('viewer-lines')) await retry(() => viewerLines({ check, precondition, ev, open, base, until, wait, key, stub, click, session: SESSION, page }));
  if (want('viewer-box-settings')) await retry(() => viewerBoxSettings({ check, precondition, ev, open, base, until, key, stub, click, session: SESSION, page }));
  if (want('viewer-reload')) await retry(() => viewerReload({ check, precondition, ev, open, reload: reloadPage, base, until, wait, stub, click, session: SESSION, page }));
  if (want('picture-viewer')) await retry(() => pictureLongName({ check, precondition, ev, open, base, until, key, stub, click, session: SESSION }));
  if (want('picture-viewer')) await retry(() => pictureNoName({ check, precondition, ev, open, base, until, key, stub, click, session: SESSION }));
  if (want('tile-names')) await retry(() => tileNames({ check, precondition, ev, open, base, until, stub, session: SESSION, page }));
  if (want('picture-name')) await pictureName({ check, base, stub, session: SESSION });
  if (want('picture-viewer')) await retry(() => pictureZoom({ check, precondition, ev, open, base, until, key, stub, click, session: SESSION, page }));
  if (want('viewer-checker')) await retry(() => viewerChecker({ check, precondition, ev, open, base, until, key, stub, click, session: SESSION, page }));
  if (want('zoom-middle')) await retry(() => zoomMiddle({ check, precondition, ev, open, base, until, key, stub, click, session: SESSION }));
  if (want('viewer-drag-pan')) await retry(() => viewerDragPan({ check, precondition, ev, open, base, until, key, stub, click, session: SESSION, page }));
  if (want('viewer-key-pan')) await retry(() => viewerKeyPan({ check, precondition, ev, open, base, until, key, stub, click, session: SESSION, page }));
  if (want('viewer-zoom-steps')) await retry(() => viewerZoomSteps({ check, precondition, ev, open, base, until, key, stub, click, session: SESSION, page }));
  if (want('viewer-zoom-said')) await retry(() => viewerZoomSaid({ check, precondition, ev, open, base, until, key, stub, click, session: SESSION, page }));
  if (want('viewer-wheel-zoom')) await retry(() => viewerWheelZoom({ check, precondition, ev, open, base, until, key, stub, click, session: SESSION, page }));
  if (want('waiting-viewer')) await retry(() => waitingViewer({ check, precondition, ev, open, base, until, key, stub, click }));
  if (want('remove-focus')) await retry(() => removeFocus({ check, precondition, ev, open, base, until, key, stub, page }));
  if (want('remove-undo')) await retry(() => removeUndo({ check, precondition, ev, open, base, until, wait, stub }));
  // Attach files from the + menu, a pick, and Enter sends (lib/attach-focus.mjs).
  if (want('attach-focus')) await retry(() => attachFocus({ check, precondition, ev, open, base, until, wait, stub, key, click, page }));
  if (want('waiting-file-open')) await retry(() => waitingFileOpen({ check, precondition, ev, open, base, until, wait, stub, click, page }));
  if (want('drop-anywhere')) await retry(() => dropAnywhere({ check, precondition, ev, open, base, until, stub }));
  if (want('picture-shrink')) await retry(() => pictureShrink({ check, precondition, ev, open, base, until, key, page, stub }));
  if (want('svg-picture')) await retry(() => svgPicture({ check, precondition, ev, open, base, until, key, page, stub }));
  if (want('drop-zone')) await retry(() => dropZone({ check, precondition, ev, open, base, until, stub, page }));
  if (want('drop-zone-count')) await retry(() => dropZoneCount({ check, precondition, ev, open, base, until, stub }));
  if (want('paste-plain')) await retry(() => pastePlain({ check, precondition, ev, open, base, until, stub }));
  if (want('paste-cells')) await retry(() => pasteCells({ check, precondition, ev, open, base, until, stub }));
  if (want('paste-long')) await retry(() => pasteLong({ check, precondition, ev, open, base, until, stub }));
  if (want('paste-long-full')) await retry(() => pasteLongFull({ check, precondition, ev, open, base, until, stub }));
  if (want('source-files')) await retry(() => sourceFiles({ check, precondition, ev, open, base, until, stub }));
  if (want('waiting-rows')) await retry(() => waitingRows({ check, precondition, ev, open, base, until, stub, page, wait }));
  if (want('library-items')) await retry(() => libraryItems({ check, precondition, ev, open, base, until, stub, click, page, session: SESSION }));
  if (want('library-count')) await retry(() => libraryCount({ check, precondition, ev, open, base, until, stub, session: SESSION }));
  if (want('library-seen-reload')) await retry(() => librarySeenReload({ check, precondition, ev, open, reload: reloadPage, base, until, stub, session: SESSION }));
  if (want('library-zip')) await retry(() => libraryZip({ check, precondition, ev, open, base, until, stub, session: SESSION }));
  if (want('library-zip-filter')) await retry(() => libraryZipFilter({ check, precondition, ev, open, base, until, stub, session: SESSION }));
  if (want('library-zip-progress')) await retry(() => libraryZipProgress({ check, precondition, ev, open, base, until, stub, session: SESSION }));
  if (want('library-zip-focus')) await retry(() => libraryZipFocus({ check, precondition, ev, open, base, until, wait, key, stub, session: SESSION }));
  if (want('library-arrows')) await retry(() => libraryArrows({ check, precondition, ev, open, base, until, stub, click, key, page, session: SESSION }));
  if (want('library-reveal')) await retry(() => libraryReveal({ check, precondition, ev, open, base, until, stub, page, session: SESSION }));
  if (want('reveal-phone')) await retry(() => revealPhone({ check, precondition, ev, open, base, until, stub, page, session: SESSION }));
  if (want('library-links')) await retry(() => libraryLinks({ check, precondition, ev, open, base, until, stub, click, page }));
  if (want('library-link-parens')) await retry(() => libraryLinkParens({ check, precondition, ev, open, base, until, stub }));
  if (want('library-link-marks')) await retry(() => libraryLinkMarks({ check, precondition, ev, open, base, until, stub }));
  if (want('library-links-code')) await retry(() => libraryLinksCode({ check, precondition, ev, open, base, until, stub }));
  if (want('library-search-cost')) await retry(() => librarySearchCost({ check, precondition, ev, open, base, until, stub, click, page }));
  // The Library never says it is empty before that is known, and stands still: late, long and refused rows (library-still.mjs).
  if (want('library-still')) await retry(() => libraryStill({ check, precondition, ev, open, base, until, wait, stub, say, page, session: SESSION }));
  // Your own message's link, Copy and wide code ring at 3:1 or more; control: the reply's keep the page's blue (ring-own.mjs).
  if (want('ring-own')) await retry(() => ringOwn({ check, precondition, ev, open, base, until, wait, windowFocus, stub, page }));
  if (want('library-kinds')) await retry(() => libraryKinds({ check, precondition, ev, open, base, until, stub, click, key, page, session: SESSION }));
  if (want('library-elsewhere')) await retry(() => libraryElsewhere({ check, precondition, ev, open, base, until, stub, click, page, session: SESSION }));
  if (want('library-when')) await retry(() => libraryWhen({ check, precondition, ev, page, open, base, until, stub, session: SESSION }));
  // The page's clock 20 s before its midnight: the panel's Turns row of 11:58 PM reads Today, then Yesterday with nothing pressed, and so does what a screen reader hears of the Library's (details-day-turn.mjs).
  if (want('details-day-turn')) await retry(() => detailsDayTurn({ check, precondition, ev, open, base, until, page, stub, session: SESSION }));
  if (want('share-copy')) await retry(() => shareCopy({ check, precondition, ev, open, base, until, stub, session: SESSION }));
  if (want('save-markdown')) await retry(() => saveMarkdown({ check, precondition, ev, open, base, until, stub, page, flip }));
  if (want('mobile-code')) await retry(() => mobileCode({ check, precondition, ev, open, base, until }));
  if (want('print-all')) await retry(() => printAll({ check, precondition, ev, open, base, until, wait, stub, page }));
  if (want('share-status')) await retry(() => shareStatus({ check, precondition, ev, open, base, until, stub }));
  if (want('share-rich')) await retry(() => shareRich({ check, precondition, ev, open, base, until, stub }));
  if (want('header-through')) await retry(() => headerThrough({ check, precondition, ev, open, base, until, stub }));
  if (want('share-fallback')) await retry(() => shareFallback({ check, precondition, ev, open, base, until, stub }));
  if (want('share-sheet')) await retry(() => shareSheet({ check, precondition, ev, open, base, until, stub, page }));
  if (want('file-numbers')) await retry(() => fileNumbers({ check, precondition, ev, open, base, until, key, stub, page, click, path, port: CHROME_PORT, session: SESSION }));
  if (want('file-numbers-taken')) await retry(() => fileNumbersTaken({ check, precondition, ev, open, base, until, stub, session: SESSION }));
  if (want('file-numbers-everywhere')) await retry(() => fileNumbersEverywhere({ check, precondition, ev, open, base, until, stub, session: SESSION }));
  if (want('file-name-safe')) await fileNameSafe({ check, base, stub, session: SESSION });
  if (want('time-rows')) await retry(() => timeRows({ check, precondition, ev, open, base, until, wait, stub, page }));
  // A row stored now reads Today; the page's Date past local midnight and visibilitychange: Yesterday (time-rows-rollover.mjs).
  if (want('time-rows-rollover')) await retry(() => timeRowsRollover({ check, precondition, ev, open, base, until, wait, stub }));
  // Seen seq 2 kept, rows 1..4: one New separator right above row 3, gone after a send; seen 4: none; tall new replies open with it at the top (new-line.mjs).
  if (want('new-line')) await retry(() => newLine({ check, precondition, ev, open, reload: reloadPage, base, until, wait, stub, page, session: SESSION }));
  // A long answer that lands while the tab is hidden: New over its first reply, and the page at its top; short, scrolled up, two pieces, a send (away-answer-start.mjs).
  if (want('away-answer-start')) await retry(() => awayAnswerStart({ check, precondition, ev, open, base, until, wait, stub, say, page }));
  if (want('time-words')) await retry(() => timeWords({ check, precondition, ev, open, base, until, stub }));
  if (want('reply-markdown')) await retry(() => replyMarkdown({ check, precondition, ev, open, base, until, stub }));
  if (want('reply-link-parens')) await retry(() => replyLinkParens({ check, precondition, ev, open, base, until, stub }));
  if (want('reply-link-title')) await retry(() => replyLinkTitle({ check, precondition, ev, open, base, until, stub }));
  if (want('own-message-links')) await retry(() => ownMessageLinks({ check, precondition, ev, open, base, until, stub }));
  // Your own ```ts fence: a reply's code box (caption, colours, Copy code that copies only the code, named Copied after a press) (own-code-box.mjs).
  if (want('own-code-box')) await retry(() => ownCodeBox({ check, precondition, ev, open, base, until, stub, page }));
  if (want('reply-table')) await retry(() => replyTable({ check, precondition, ev, open, base, until, stub }));
  if (want('reply-table-align')) await retry(() => replyTableAlign({ check, precondition, ev, open, base, until, stub }));
  if (want('reply-table-pipes')) await retry(() => replyTablePipes({ check, precondition, ev, open, base, until, stub }));
  if (want('reply-table-br')) await retry(() => replyTableBr({ check, precondition, ev, open, base, until, stub }));
  if (want('reply-headings')) await retry(() => replyHeadings({ check, precondition, ev, open, base, until, stub }));
  if (want('reply-deep-headings')) await retry(() => replyDeepHeadings({ check, precondition, ev, open, base, until, stub }));
  if (want('reply-quote')) await retry(() => replyQuote({ check, precondition, ev, open, base, until, stub }));
  if (want('reply-quote-blocks')) await retry(() => replyQuoteBlocks({ check, precondition, ev, open, base, until, stub }));
  if (want('reply-quote-tight')) await retry(() => replyQuoteTight({ check, precondition, ev, open, base, until, stub }));
  if (want('reply-emphasis')) await retry(() => replyEmphasis({ check, precondition, ev, open, base, until, stub }));
  if (want('reply-nested-marks')) await retry(() => replyNestedMarks({ check, precondition, ev, open, base, until, stub }));
  if (want('reply-nested-list')) await retry(() => replyNestedList({ check, precondition, ev, open, base, until, wait, stub, page }));
  // "1. Install:", an indented ```sh fence, "2. Run": one ol of 2, the code box in the first li, Copy gives npm i (reply-list-code.mjs).
  if (want('reply-list-code')) await retry(() => replyListCode({ check, precondition, ev, open, base, until, stub }));
  // "1. Step", blank, "   More about it", blank, "2. Next": one ol of 2, the paragraph in the first li without its indent (reply-list-para.mjs).
  if (want('reply-list-para')) await retry(() => replyListPara({ check, precondition, ev, open, base, until, stub }));
  if (want('reply-tasks')) await retry(() => replyTasks({ check, precondition, ev, open, base, until, stub }));
  if (want('find-bar')) await retry(() => findBar({ check, precondition, ev, open, base, until, stub, key, page }));
  // Half a message in the box and Find open: Enter sends nothing, after Jump, a press on a message or a word typed there (find-enter.mjs).
  if (want('find-enter')) await retry(() => findEnter({ check, precondition, ev, open, base, until, wait, stub, page, key, click }));
  if (want('find-close')) await retry(() => findClose({ check, precondition, ev, open, base, until, wait, stub, page, click }));
  if (want('find-stay')) await retry(() => findStay({ check, precondition, ev, open, base, until, stub, page, key, say }));
  // Search oak, Escape, Command+F: oak back, selected, 1 of 2 and its marks; a reload opens empty (find-reopen.mjs).
  if (want('find-reopen')) await retry(() => findReopen({ check, precondition, ev, open, base, until, stub, page, reloadPage }));
  // Command+F, oak, a click into the transcript, Command+G twice: 3 of 3; Shift+Command+G: 2 of 3; no bar, none (find-next-keys.mjs).
  if (want('find-next-keys')) await retry(() => findNextKeys({ check, precondition, ev, open, base, until, stub, page }));
  // **Oak** floor and a ts fence's const a: each found whole across its formatting, 1 of 1 (find-across.mjs).
  if (want('find-across')) await retry(() => findAcross({ check, precondition, ev, open, base, until, stub, key, page }));
  // Command+F over the open text reader: the reader's own find, no bar behind it (find-modal.mjs).
  if (want('find-modal')) await retry(() => findModal({ check, precondition, ev, open, base, until, stub, page, click, session: SESSION }));
  if (want('message-keys')) await retry(() => messageKeys({ check, precondition, ev, open, base, until, stub, page }));
  if (want('copy-code')) await retry(() => copyCode({ check, precondition, ev, open, base, until, stub, key, page, mouse, click }));
  if (want('code-copy-status')) await retry(() => codeCopyStatus({ check, precondition, ev, open, base, until, stub }));
  // A wide reply table: Tab reaches its box and ArrowRight scrolls it; a narrow one stays out of the tab order (table-keys.mjs).
  if (want('table-keys')) await retry(() => tableKeys({ check, precondition, ev, open, base, until, wait, key, stub, page }));
  if (want('code-colours')) await retry(() => codeColours({ check, precondition, ev, open, base, until, stub }));
  if (want('touch-copy')) await retry(() => touchCopy({ check, precondition, ev, open, base, until, wait, stub, page }));
  if (want('copy-no-names')) await retry(() => copyNoNames({ check, precondition, ev, open, base, until, stub }));
  if (want('quote-selection')) await retry(() => quoteSelection({ check, precondition, ev, open, base, until, wait, click, stub, page }));
  // ⌘⇧. with words selected in a reply quotes them into Prompt; nothing selected, or your own words, leaves it empty (quote-key.mjs).
  if (want('quote-key')) await retry(() => quoteKey({ check, precondition, ev, open, base, until, wait, page, stub }));
  if (want('panel-holds')) await retry(() => panelHolds({ check, precondition, ev, open, base, until, wait, windowFocus, stub, page, click }));
  if (want('low-window')) await retry(() => lowWindow({ check, precondition, ev, open, base, until, wait, windowFocus, stub, page, click, session: SESSION }));
  if (want('page-still')) await retry(() => pageStill({ check, precondition, ev, open, base, until, wait, windowFocus, stub, page }));
  if (want('message-actions')) await retry(() => messageActions({ check, precondition, ev, open, base, until, wait, key, stub, page, windowFocus, session: SESSION }));
  if (want('message-copy-focus')) await retry(() => messageCopyFocus({ check, precondition, ev, open, base, until, wait, key, stub, windowFocus }));
  // More > Copy on a bot's answer pastes as headings, lists, tables, bold and links, and as its exact markdown in a plain field (copy-formatted.mjs).
  if (want('copy-formatted')) await retry(() => copyFormatted({ check, precondition, ev, open, base, until, key, stub, page, windowFocus }));
  // When following a reply shuts a message's menu, focus returns to its More. Typing still goes to Prompt (message-menu-follow.mjs).
  if (want('message-menu-follow')) await retry(() => messageMenuFollow({ check, precondition, ev, open, base, until, key, stub, page, windowFocus, session: SESSION }));
  if (want('reply-notify')) await retry(() => replyNotify({ check, precondition, ev, open, base, until, wait, stub, say, page }));
  if (want('settings-notify')) await retry(() => settingsNotify({ check, precondition, ev, open, base, until, wait, stub, say, click }));
  // Switching Desktop notifications on asks the browser at once; the row says not allowed yet until it allows (settings-notify-ask.mjs).
  if (want('settings-notify-ask')) await retry(() => settingsNotifyAsk({ check, precondition, ev, open, base, until, wait, stub, click }));
  // With no Notification, or one whose constructor throws a TypeError, Settings and the bot's own row say this browser cannot show any; another error leaves both switches (settings-notify-none.mjs).
  if (want('settings-notify-none')) await retry(() => settingsNotifyNone({ check, precondition, ev, open, base, until, stub, say, click, page }));
  if (want('notify-close-focus')) await retry(() => notifyCloseFocus({ check, precondition, ev, open, base, until, wait, stub, say, page }));
  if (want('ask-notify-focus')) await retry(() => askNotifyFocus({ check, precondition, ev, open, base, until, wait, stub, say, page }));
  // An ask's question in a desktop notification: plain words, no stars or backtick marks (ask-notify-plain.mjs).
  if (want('ask-notify-plain')) await retry(() => askNotifyPlain({ check, precondition, ev, open, base, until, wait, stub, say, page }));
  if (want('voice-chat')) await retry(() => voiceChat({ check, precondition, ev, open, base, until, wait, stub, say, page, click, windowFocus }));
  // Escape or Start voice input stops a reply read aloud and leaves voice chat on (speak-hush.mjs).
  if (want('speak-hush')) await retry(() => speakHush({ check, precondition, ev, open, base, until, wait, stub, say, key }));
  if (want('voice-chat-voice')) await retry(() => voiceChatVoice({ check, precondition, ev, open, base, until, wait, stub, say }));
  if (want('speak-language-voice')) await retry(() => speakLanguageVoice({ check, precondition, ev, open, base, until, wait, stub, say }));
  // Auto-detect reads a Greek reply as el-GR and a Hebrew one as he-IL (speak-script-more.mjs).
  if (want('speak-script-more')) await retry(() => speakScriptMore({ check, precondition, ev, open, base, until, wait, stub, say }));
  if (want('speak-table')) await retry(() => speakTable({ check, precondition, ev, open, base, until, wait, stub, say }));
  if (want('speak-links')) await retry(() => speakLinks({ check, precondition, ev, open, base, until, wait, stub, say }));
  if (want('speak-emoji')) await retry(() => speakEmoji({ check, precondition, ev, open, base, until, wait, stub, say }));
  if (want('speak-ask')) await retry(() => speakAsk({ check, precondition, ev, open, base, until, wait, stub, say }));
  if (want('open-work')) await retry(() => openWork({ check, precondition, ev, open, base, until, stub }));
  if (want('open-work-refs')) await retry(() => openWorkRefs({ check, precondition, ev, open, base, until, stub }));
  if (want('open-work-one')) await retry(() => openWorkOne({ check, precondition, ev, open, base, until, stub }));
  if (want('open-work-more')) await retry(() => openWorkMore({ check, precondition, ev, open, base, until, stub }));
  if (want('activity-turns')) await retry(() => activityTurns({ check, precondition, ev, open, base, until, stub }));
  if (want('activity-turns-more')) await retry(() => activityTurnsMore({ check, precondition, ev, open, base, until, stub, key }));
  if (want('turns-whole')) await retry(() => turnsWhole({ check, precondition, ev, open, base, until, stub }));
  if (want('turns-tool-names')) await retry(() => turnsToolNames({ check, precondition, ev, open, base, until, wait, stub, say }));
  if (want('turns-working')) await retry(() => turnsWorking({ check, precondition, ev, open, base, page, key, until, wait, stub, say }));
  if (want('open-work-commits')) await retry(() => openWorkCommits({ check, precondition, ev, open, base, until, stub }));
  if (want('open-work-links')) await retry(() => openWorkLinks({ check, precondition, ev, open, base, until, wait, stub, page }));
  // Show in conversation on an Open work row reveals the reply that linked it last (lib/open-work-reveal.mjs).
  if (want('open-work-reveal')) await retry(() => openWorkReveal({ check, precondition, ev, open, base, until, stub, page }));
  // A long repository gives way with dots and the number stands whole; the whole name on resting, there and in Library (lib/open-work-number.mjs).
  if (want('open-work-number')) await retry(() => openWorkNumber({ check, precondition, ev, open, base, until, stub, page, session: SESSION }));
  [notePath, zipPath, binPath].forEach((x) => rmSync(x, { force: true }));

  // A stream that drops in the middle of a reply and opens again: the reply lands once and whole (lib/reconnect-mid-reply.mjs).
  console.log('Behaviour · a reply whose stream dropped part way lands once and whole (the live page, against the stand-in Barkpark)');
  if (want('reconnect-mid-reply')) await retry(() => reconnectMidReply({ check, ev, open, base, say, until, wait, stub }));

  // The bot finishes while the stream is down: the working line stays until its answer is there (lib/drop-mid-answer.mjs).
  console.log('Behaviour · a drop in which the bot finishes: the line stays, then the answer (the live page, against the stand-in Barkpark)');
  if (want('drop-mid-answer')) await retry(() => dropMidAnswer({ check, precondition, ev, open, base, say, flip, until, wait, stub }));

  // A long working line and the red line above the message box at 390 (lib/narrow-lines.mjs).
  console.log('Behaviour · long lines stay inside a narrow window (the live page, against the stand-in Barkpark)');
  if (want('narrow-lines')) await retry(() => narrowLines({ check, precondition, ev, open, base, page, key, say, flip, until, wait, stub }));

  // Your message stands there from Enter, or in the box, on every frame (lib/shown-at-once.mjs).
  console.log('Behaviour · your message shows at once, and a slow send its sign (the live page, against the stand-in Barkpark)');
  if (want('shown-at-once')) await retry(() => shownAtOnce({ check, precondition, ev, open, base, page, key, click, until, wait, stub }));

  // Your message stays above the reply when the send's 202 comes after the reply (lib/send-order.mjs).
  console.log("Behaviour · your message sits above the bot's reply whenever the send is answered (the live page, against the stand-in Barkpark)");
  if (want('send-order')) await retry(() => sendOrder({ check, precondition, ev, open, base, page, key, say, until, wait, stub }));

  // An ask answered elsewhere while the stream was down goes once it opens again (lib/ask-gone-after-drop.mjs).
  console.log('Behaviour · an ask answered while the stream was down goes when it opens again (the live page, against the stand-in Barkpark)');
  if (want('ask-gone-after-drop')) await retry(() => askGoneAfterDrop({ check, ev, open, base, say, until, wait, stub }));

  // A reload in the middle of a reply: the fresh page hears only the rest of the turn (Barkpark
  // replays stored rows, not a running turn's events; seen live 2026-11-13). The tail is not a
  // message; the stored row that follows the turn's end is the whole reply.
  wanted = 'a page that opens mid-reply';
  console.log('Behaviour · a page that opens mid-reply (the live page, against the stand-in Barkpark)');
  const replies = () => ev(() => [...document.querySelectorAll('.bubble[data-role="assistant"] .bubble-text')].map((x) => x.textContent));
  const textItem = { native: { params: { item: { type: 'text' } } } };
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'tell me about tides' }];
  await open(`${base}/`);
  await until(() => stub.streams.length > 0, 30000, 'the fresh page to open its stream').catch(() => {});
  await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) === 1, 8000, 'the stored message').catch(() => {});
  say('text_delta', { native: { delta: 'and that is why the sea' } }); say('text_delta', { native: { delta: ' comes back.' } });
  say('item_completed', textItem);
  await wait(600);
  const tailOnly = await replies();
  // As Barkpark: the row is stored at the turn's end and not sent to the streams already open.
  stub.rows.push({ seq: 2, role: 'assistant', source_markdown: 'The moon pulls, and that is why the sea comes back.' });
  say('turn_completed');
  await until(async () => (await replies()).length > 0, 5000, 'the stored reply').catch(() => {});
  const wholeReply = await replies();
  check('a page opened mid-reply shows no half reply; when the turn ends it asks for the stored rows and the whole reply lands once, our own message not doubled', tailOnly.length === 0 && wholeReply.length === 1 && wholeReply[0] === 'The moon pulls, and that is why the sea comes back.' && (await ev(() => document.querySelectorAll('.bubble[data-role="user"]').length)) === 1, { tailOnly, wholeReply });
  say('turn_started'); say('item_started', textItem); say('text_delta', { native: { delta: 'Twice a day.' } }); say('item_completed', textItem); say('turn_completed');
  await until(async () => (await replies()).length > 1, 5000, 'the next turn\'s reply').catch(() => {});
  const next = await replies();
  check('the next turn, heard from its start, lands live as before (control)', next.length === 2 && next[1] === 'Twice a day.', { next });
  // A run that fails part way: the words it wrote land as a bubble, and the error line shows too.
  say('turn_started'); say('item_started', textItem); say('text_delta', { native: { delta: 'half an answer' } }); say('error', { error: 'The run failed on purpose' });
  await until(async () => (await replies()).length > 2, 5000, 'the cut-short reply').catch(() => {});
  const cutShort = { replies: await replies(), line: await ev(() => document.querySelector('.chat-error')?.textContent ?? null) };
  check('text then an error: the words land as a bubble and the error line shows (control: the line alone was all before)', cutShort.replies.length === 3 && cutShort.replies[2] === 'half an answer' && /failed on purpose/.test(cutShort.line ?? ''), cutShort);
  // The failure line goes once the bot starts its next turn (a send from another tab, a retry that works).
  say('turn_started'); say('item_started', textItem); say('text_delta', { native: { delta: 'It works now.' } }); say('item_completed', textItem); say('turn_completed');
  await until(async () => (await replies()).length > 3, 5000, 'the next turn\'s reply').catch(() => {});
  const recovered = { replies: await replies(), line: await ev(() => document.querySelector('.chat-error')?.textContent ?? null) };
  check('an error event then a turn_started and a reply leave no failure line (control: the line showed before, and a refused answer\'s line stays)', /failed on purpose/.test(cutShort.line ?? '') && recovered.replies.length === 4 && recovered.replies[3] === 'It works now.' && recovered.line === null, recovered);

  // The bot's own summary of the turn (Barkpark #26296: event runtime, kind status, once a turn
  // after turn_started and before the first text): the working line says it, as plain words.
  wanted = 'the working line says the bot\'s summary';
  console.log('Behaviour · the working line says the bot\'s summary (the live page, against the stand-in Barkpark)');
  const line = () => ev(() => { const r = document.querySelector('.working:not(.leaving)'); return r ? (r.querySelector('.work-label')?.textContent ?? '') : null; });
  stub.rows = []; stub.fleet = 'working';
  await open(`${base}/`);
  await until(() => stub.streams.length > 0, 30000, 'the fresh page to open its stream').catch(() => {});
  await wait(300);
  say('turn_started');
  await until(async () => (await line()) !== null, 5000, 'the working line').catch(() => {});
  await wait(400);
  const bare = await line();
  say('status', { native: { kind: 'status', label: 'Explaining <b>ocean</b> tides' } });
  await until(async () => (await line()) === 'Explaining <b>ocean</b> tides', 3000, 'the label').catch(() => {});
  const said = await line();
  const html = await ev(() => !!document.querySelector('.work-label b'));
  check('a status event shows its words on the working line, as text and not markup (control: before it the line has none)', bare === '' && said === 'Explaining <b>ocean</b> tides' && !html, { bare, said, html });
  // 59 letters then an emoji (two UTF-16 units): a cut at 60 units would leave a lone surrogate.
  const longer = 'a'.repeat(59) + '\u{1F30A}';
  say('status', { native: { kind: 'status', label: longer + ' and more' } });
  await until(async () => (await line()) !== said, 3000, 'the longer label').catch(() => {});
  const cut = await line();
  const half = typeof cut === 'string' && (/\uFFFD/.test(cut) || /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(cut));
  check('a status of 59 letters and an emoji shows the emoji whole: the line stops at 60 characters, no half emoji and no replacement box', cut === longer && !half, { cut, half });
  say('item_started', textItem); say('text_delta', { native: { delta: 'The moon pulls.' } });
  await until(async () => (await line()) === 'Typing…', 3000, 'Typing…').catch(() => {});
  say('status', { native: { kind: 'status', label: 'Too late' } });
  await wait(400);
  const late = await line();
  check('once its text streams the line says Typing…, and a status after that is ignored', late === 'Typing…', { late });
  say('item_completed', textItem); say('turn_completed');
  // A turn can end twice (result then exit): the stray leave timer must not hide the next turn's line.
  await until(async () => !(await ev(() => !!document.querySelector('.working'))), 3000, 'the line to go').catch(() => {});
  say('turn_completed'); say('turn_completed'); say('turn_started'); say('item_started', textItem);
  await wait(400);
  const twiceEnded = await ev(() => { const r = document.querySelector('.working'); return r ? (r.classList.contains('leaving') ? 'leaving' : 'shown') : 'gone'; });
  check('a turn that ends twice, then a new turn: 400 ms on its working line is still shown, not leaving', twiceEnded === 'shown', { twiceEnded });
  say('turn_completed');
  // A tool's own description is cut as the summary is: one line, 60 characters, inside the transcript.
  await until(async () => !(await ev(() => !!document.querySelector('.working'))), 3000, 'the line to go').catch(() => {});
  const LONG = ('List every file under the project folder\nand count ' + 'the lines in each one '.repeat(10)).slice(0, 200);
  say('turn_started'); say('item_started', { native: { params: { item: { type: 'tool', name: 'Bash', input: { description: LONG, command: 'ls' } } } } });
  await until(async () => ((await line()) ?? '').startsWith('List every'), 3000, 'the tool label').catch(() => {});
  const tool = await ev(() => { const l = document.querySelector('.working:not(.leaving) .work-label'), t = document.querySelector('.transcript'); if (!l || !t) return null; const a = l.getBoundingClientRect(), b = t.getBoundingClientRect(); return { text: l.textContent, right: a.right, edge: b.right }; });
  check('a Bash description of 200 characters with a line break shows as one line of at most 60, ending inside the transcript (control: the input was 200)',
    LONG.length === 200 && !!tool && tool.text.length > 0 && tool.text.length <= 60 && !/\n/.test(tool.text) && tool.right <= tool.edge, { tool });
  say('turn_completed');
  // NotebookEdit names its file notebook_path, not file_path: the line says the notebook's name.
  await until(async () => !(await ev(() => !!document.querySelector('.working'))), 3000, 'the line to go').catch(() => {});
  say('turn_started'); say('item_started', { native: { params: { item: { type: 'tool', name: 'NotebookEdit', input: { notebook_path: '/x/plot.ipynb', new_source: 'plot(x)' } } } } });
  await until(async () => ((await line()) ?? '').startsWith('Editing'), 3000, 'the notebook label').catch(() => {});
  const nbLine = await line();
  check('an item_started NotebookEdit with notebook_path /x/plot.ipynb shows Editing plot.ipynb on the working line', nbLine === 'Editing plot.ipynb', { nbLine });
  say('turn_completed');
  if (want('tool-words')) await toolWords({ check, ev, say, until, wait, line });
  if (want('turn-ends')) await turnEnds({ check, ev, say, until, wait, line, replies });
  if (want('send-again')) await sendAgain({ check, precondition, ev, say, until, wait, stub, page, key });
  if (want('send-again-focus')) await sendAgainFocus({ check, precondition, ev, say, until, wait, stub, page, key });
  if (want('work-time')) await workTime({ check, ev, say, until, wait, line });
  // Find bar open on oak over 300 replies: 20 working-line steps search nothing again; a reply with oak makes it 1 of 2 (find-quiet-working.mjs).
  if (want('find-quiet-working')) await retry(() => findQuietWorking({ check, precondition, ev, open, base, until, wait, stub, page, say }));

  stub.fleet = null; // no bot works from here on: Enter sends nothing while one does (chat/bot-busy.ts)

  // Scroll while a reply lands (QUALITY.md's budget row): the oracle stays 0 pt from the bottom for
  // every frame of a long reply. Ours pins in Transcript.tsx's layout effect; a reader scrolled up stays put.
  if (want('inline:the-transcript-stays-pinned-to-its-end-while-a')) {
  console.log('Behaviour · the transcript stays pinned to its end while a reply lands (the live page, against the stand-in Barkpark)');
    const PIN_ROWS = Array.from({ length: 30 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Stored row ${i + 1}: words enough to wrap the column at least once, so thirty of them overflow the transcript by far.` }));
    const scroll = () => ev(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => { const el = document.querySelector('.transcript'); ok(el ? { gap: el.scrollHeight - el.scrollTop - el.clientHeight, top: el.scrollTop, height: el.scrollHeight, client: el.clientHeight } : null); }))));
    // Says a long reply as text blocks in deltas (a block lands as its bubble when it ends); after
    // each one lands, reads where the transcript sits.
    const land = async (tag) => {
      const seen = [];
      say('turn_started');
      for (let i = 1; i <= 8; i++) {
        say('item_started', textItem);
        say('text_delta', { native: { delta: `${tag} part ${i}: a long reply goes on, ` } });
        say('text_delta', { native: { delta: 'a sentence long enough to wrap the column more than once as it lands.' } });
        say('item_completed', textItem);
        await until(async () => (await replies()).some((t) => t.includes(`${tag} part ${i}:`)), 3000, `${tag} part ${i}`).catch(() => {});
        seen.push(await scroll());
      }
      return seen;
    };
    const fresh = async () => { stub.fleet = null; stub.rows = PIN_ROWS.map((r) => ({ ...r })); await open(`${base}/`); await until(() => stub.streams.length > 0, 30000, 'the fresh page to open its stream').catch(() => {}); await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) >= 30, 8000, 'the stored rows').catch(() => {}); await wait(300); };
    const end = () => say('turn_completed');
    await fresh();
    const before = await scroll();
    precondition('the stored rows overflow the transcript, pinned to its end', !!before && before.height - before.client > 400 && before.gap < 1, before);
    const pinnedSeen = await land('Pinned');
    end();
    check('a long reply, said in text deltas, lands block by block: after each landing the transcript sits under 1 pt from its end, and it grew', pinnedSeen.length === 8 && pinnedSeen.every((s) => s && s.gap < 1) && pinnedSeen.at(-1).height - before.height > 200, { before, pinnedSeen });
    // Control: scrolled up first, the same reply does not pull the reader down.
    await wait(800); await fresh();
    await ev(() => { document.querySelector('.transcript').scrollTop = 0; }); await wait(300);
    const up = await scroll();
    const upSeen = await land('Up');
    end();
    check('scrolled up first, the same reply leaves the reader where they were (control)', !!up && up.top < 1 && upSeen.length === 8 && upSeen.every((s) => s && s.top < 1) && upSeen.at(-1).gap - up.gap > 200, { up, upSeen });
    await wait(800); stub.rows = [];
  }
  if (want('still-frames')) await retry(() => stillFrames({ check, precondition, ev, open, base, until, stub, say, flip, session: SESSION }));
  if (want('message-look')) await retry(() => messageLook({ check, precondition, ev, open, base, until, wait, windowFocus, stub, page, session: SESSION }));
  if (want('message-ring')) await retry(() => messageRing({ check, precondition, ev, open, base, until, windowFocus, stub, page, session: SESSION }));
  if (want('one-message')) await retry(() => oneMessage({ check, precondition, ev, open, base, until, wait, windowFocus, click, stub, say, page }));
  if (want('jump-latest')) await retry(() => jumpLatest({ check, precondition, ev, open, base, until, wait, stub, page, click }));
  if (want('jump-latest-new')) await retry(() => jumpLatestNew({ check, precondition, ev, open, base, until, wait, stub, say }));
  if (want('long-transcript')) await retry(() => longTranscript({ check, precondition, ev, open, base, until, wait, stub, page, key }));
  if (want('far-transcript-jump')) await retry(() => farTranscriptJump({ check, precondition, ev, open, base, until, wait, stub, page }));
  if (want('jump-latest-focus')) await retry(() => jumpLatestFocus({ check, precondition, ev, page, open, base, until, wait, stub, key, click }));
  if (want('line-over-jump')) await retry(() => lineOverJump({ check, precondition, ev, open, base, until, wait, stub, page }));
  if (want('line-hides')) await retry(() => lineHides({ check, precondition, ev, open, base, until, wait, stub, page, host }));
  if (want('convo-bar')) await retry(() => convoBar({ check, precondition, ev, open, base, until, wait, stub, page }));
  if (want('light-narrow')) await retry(() => lightNarrow({ check, ev, open, base, until, wait, click, key, stub, page, session: SESSION, host }));
  if (want('light-narrow-rest')) await retry(() => lightNarrowRest({ check, ev, open, base, until, wait, click, key, stub, page, session: SESSION, host, say, flip, windowFocus }));
  if (want('light-narrow-more')) await retry(() => lightNarrowMore({ check, ev, open, base, until, wait, click, key, stub, page, session: SESSION, host, windowFocus }));
  if (want('light-narrow-trouble')) await retry(() => lightNarrowTrouble({ check, ev, open, base, until, wait, key, stub, page, session: SESSION, host, say, windowFocus, leave }));

  // ── A send that fails keeps its words; the Main Bot is the Main Bot whatever the host id's case
  // (task-2f356974eb9722b6) ──────────────────────────────────────────────────────────────────────
  if (want('inline:a-failed-send-keeps-its-words-the-host-id-s-case')) {
  console.log('Behaviour · a failed send keeps its words; the host id\'s case (the live page, against the stand-in Barkpark)');
    const errLine = () => ev(() => document.querySelector('.chat-error')?.textContent ?? null);
    const SF = '00000000-0000-4000-8000-0000000000d7';
    stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(SF)]; stub.failShow.clear();
    const screen = () => ev(() => ({
      state: document.querySelector('.computer-state')?.textContent,
      retry: !!document.querySelector('.chat-error .chat-retry'),
      mine: [...document.querySelectorAll('.transcript .bubble-user .bubble-text')].map((b) => b.textContent),
    }));
    stub.hosts = host(false);
    stub.opened = []; await open(`${base}/`);
    await until(() => stub.opened.includes(SF), 15000, "the Main Bot's conversation to open").catch(() => {}); await wait(800);
    const offline = { ...await screen(), line: await errLine() };
    precondition('the enrolled computer is off and its conversation is open', stub.opened.includes(SF) && offline.state === 'Unreachable' && /unreachable/.test(offline.line ?? ''), offline);
    check('only accepted messages are said to wait for the computer', /Only accepted messages wait/.test(offline.line ?? ''), offline);
    const k0 = stub.keyed.length;
    // A conversation that is open: Barkpark refuses the send before it goes (503 runtime_unavailable).
    let f0 = stub.failedSends.length, s0 = stub.sent.length;
    stub.failSend = true; await typeSend('keep these words');
    await until(() => stub.failedSends.length > f0, 8000, 'the send to fail').catch(() => {}); await wait(800);
    const kept1 = { prompt: await promptText(), line: await errLine(), refused: await refusedLine(), sent: stub.sent.slice(s0).length };
    stub.failSend = false;
    check('a send that Barkpark refuses, in an open conversation: the words stay in the box and one plain line says why, never that it may have been sent; nothing is sent', kept1.prompt === 'keep these words' && /could not take it/.test(kept1.line ?? '') && kept1.refused === null && kept1.sent === 0 && !/may have been sent/.test(`${kept1.line} ${kept1.refused}`), kept1);
    stub.hosts = host(true);
    await until(async () => (await screen()).state === 'Asleep', 10000, 'the same computer to come back');
    const reads = stub.hostReads;
    await until(() => stub.hostReads > reads, 10000, 'one more computer status read'); await wait(300);
    const back = { ...await screen(), prompt: await promptText(), line: await errLine(), posts: stub.keyed.length - k0, sent: stub.sent.length - s0 };
    check('the computer comes back without resending a refused draft or offering to repeat a previous turn',
      back.state === 'Asleep' && back.prompt === 'keep these words' && back.line === kept1.line && /was not sent.*Send it again when the computer is reachable/.test(back.line ?? '') &&
      !back.retry && !back.mine.length && back.posts === 1 && back.sent === 0 && stub.failedSends.length === f0 + 1, back);
    await ev(() => document.querySelector('.prompt').focus()); await key('Enter');
    await until(async () => (await screen()).mine.length === 1, 8000, 'the retained words to land'); await wait(500);
    const resumed = { ...await screen(), prompt: await promptText(), line: await errLine(), refused: await refusedLine(), posts: stub.keyed.slice(k0), sent: stub.sent.slice(s0) };
    check('one Enter on the retained draft sends it once to the original conversation and clears the line',
      resumed.posts.length === 2 && resumed.posts.every((p) => p.to === SF && p.content === 'keep these words') &&
      resumed.sent.length === 1 && resumed.sent[0].content === 'keep these words' && resumed.mine.length === 1 && resumed.mine[0] === 'keep these words' &&
      resumed.prompt === '' && resumed.line === null && resumed.refused === null, resumed);
    await clearPrompt(); s0 = stub.sent.length; await typeSend('now it goes');
    await until(() => stub.sent.length > s0, 8000, 'the next send').catch(() => {}); await wait(500);
    const went = { prompt: await promptText(), sent: stub.sent.slice(s0).map((m) => m.content) };
    check('control: the next send goes, and the box is empty after it', went.prompt === '' && JSON.stringify(went.sent) === JSON.stringify(['now it goes']), went);
    // A made bot's first message: refused 422 chat_unsupported, and the read that asks whether it
    // has a folder fails too (review F5), so the send throws.
    const FEN = 'f6a7b8c9-d0e1-4f2a-8b3c-4d5e6f708193';
    await newBot('Fen', FEN);
    const r0 = stub.refused.length; s0 = stub.sent.length;
    stub.noFolders = true; stub.failRefusedFolderRead = true; await typeSend('hello fen');
    await until(() => stub.refused.length > r0, 8000, "Fen's message to be refused").catch(() => {}); await wait(1000);
    const kept2 = { prompt: await promptText(), line: await errLine(), refused: await refusedLine(), sent: stub.sent.slice(s0).length, shown: stub.refused.slice(r0).length };
    stub.noFolders = false; stub.failRefusedFolderRead = false; stub.failShow.clear();
    check("a made bot's first message refused as chat_unsupported, whose folder read fails too: the words stay in the box and one plain line says that it was not sent, never that it may have been; nothing is sent", kept2.prompt === 'hello fen' && /was not sent: the bot's computer cannot run this conversation/.test(kept2.line ?? '') && kept2.refused === null && kept2.sent === 0 && kept2.shown === 1 && !/may have been sent/.test(`${kept2.line} ${kept2.refused}`), kept2);
    await clearPrompt();
    // Barkpark takes a message and its answer is lost (the socket drops): it may have gone. The words
    // stay, and the one line says so, so one Enter does not send it twice without a word.
    const lost = async (words, how = () => (stub.dropAnswer = true)) => {
      const at = stub.sent.length; await how(); await typeSend(words);
      await until(() => stub.sent.length > at, 8000, 'the message to reach the stand-in').catch(() => {}); await wait(1500);
      stub.dropAnswer = false; stub.afterTake = null; await ev(() => (window.__lose = null));
      return { prompt: await promptText(), refused: await refusedLine(), line: await errLine(), sent: stub.sent.slice(at).map((m) => m.content) };
    };
    stub.opened = []; await open(`${base}/`);
    await until(() => stub.opened.includes(SF), 15000, "the Main Bot's conversation to open again").catch(() => {}); await wait(800);
    const lost1 = await lost('did this go');
    check('in an open conversation, a message Barkpark took whose answer was lost: the words stay and one line says it may have been sent, and that sending it again is safe (its key is kept)', lost1.prompt === 'did this go' && /may have been sent/.test(lost1.refused ?? '') && /sending it again is safe/.test(lost1.refused ?? '') && lost1.line === null && JSON.stringify(lost1.sent) === JSON.stringify(['did this go']), lost1);
    await clearPrompt();
    // The same "may have gone" for every answer that can come after the turn went: Barkpark's 500
    // (it stores the user's turn after it sends it on), a gateway's empty 502, and the page's own
    // call lost on its way back after the stand-in took the message.
    const mayHaveGone = (x, words) => x.prompt === words && /may have been sent/.test(x.refused ?? '') && x.line === null && JSON.stringify(x.sent) === JSON.stringify([words]);
    const crash = await lost('crash after take', () => (stub.afterTake = { status: 500, body: { error: { code: 'internal_error', message: 'Internal server error (DBConnection.ConnectionError)' } } }));
    check('a 500 from Barkpark after it took the message: the words stay and one line says it may have been sent, to look before sending again: Barkpark does not remember a key it answered 5xx', mayHaveGone(crash, 'crash after take') && /look in the conversation/.test(crash.refused ?? ''), crash);
    await clearPrompt();
    const gate = await lost('gateway gave up', () => (stub.afterTake = { status: 502, body: null }));
    check("a gateway's empty 502 after the message was taken: the words stay and one line says it may have been sent, and that sending it again is safe (the gateway's, not Barkpark's)", mayHaveGone(gate, 'gateway gave up') && /sending it again is safe/.test(gate.refused ?? ''), gate);
    await clearPrompt();
    // The page's own call to its server is lost after the stand-in took the message (fetch rejects).
    await ev(() => { if (window.__loseOn) return; window.__loseOn = true; const real = window.fetch; window.fetch = async (u, init) => { const r = await real(u, init); if (window.__lose && typeof init?.body === 'string' && init.body.includes(window.__lose)) { window.__lose = null; throw new TypeError('Failed to fetch'); } return r; }; });
    const own = await lost('lost on the way back', () => ev(() => (window.__lose = 'lost on the way back')));
    check("the page's own call is lost after the message was taken: the words stay and one line says it may have been sent, to look before sending again: nobody heard what became of it", mayHaveGone(own, 'lost on the way back') && /look in the conversation/.test(own.refused ?? '') && !/again is safe/.test(own.refused ?? ''), own);
    await clearPrompt();
    const GIL = 'a7b8c9d0-e1f2-4a3b-8c4d-5e6f70819203';
    await newBot('Gil', GIL);
    const lost2 = await lost('hello gil');
    check("a new bot's first message Barkpark took whose answer was lost: the words stay and one line says it may have been sent, and that sending it again is safe", lost2.prompt === 'hello gil' && /may have been sent/.test(lost2.refused ?? '') && /sending it again is safe/.test(lost2.refused ?? '') && lost2.line === null && JSON.stringify(lost2.sent) === JSON.stringify(['hello gil']), lost2);
    await clearPrompt();
    // The Main Bot's id comes from its computer's id, whatever its case: a host id in upper case
    // still names the Main Bot, so its conversation asks for no folder, and no second Main Bot appears.
    const LETTERS = 'abcdef00-0000-4000-8000-0000000000ab';
    stub.hosts = [{ ...host(true)[0], id: LETTERS }]; stub.sessions = []; freshStore({ name: 'Legacy Name' });
    s = await showing('Legacy Name');
    const mainL = ids()[0], m0 = stub.made.length;
    const upper = await ev(async ([hostId, botId]) => { const m = await import('/src/chat/api.ts'); try { await m.startChat({ data: { hostId, botId } }); return 'made'; } catch (e) { return String(e?.message ?? e); } }, [LETTERS.toUpperCase(), mainL]);
    const upBody = stub.made.length > m0 ? stub.bodies.findLast((x) => x.id === stub.made.at(-1))?.body : null;
    check("a host id that differs only in case still names the Main Bot: its conversation asks for no folder", upper === 'made' && !!upBody && !('bot_folder' in upBody), { upper, upBody, mainL });
    s = await showing('Legacy Name');
    check('control: the Main Bot made from the lower-case host id is still the one Main Bot after a reload (no second one)', ids().join() === mainL && s.tiles.filter((t) => !t.startsWith('Open account')).length === 1 && botKeys().length === 1, { ids: ids(), tiles: s.tiles, keys: botKeys() });
    stub.hosts = host(true); freshStore();
  }

  // ── A Barkpark read is bounded; the move-in does not ask again what it knows (task-b7cd665a7b162544) ──
  if (want('inline:bounded-reads')) {
  console.log('Behaviour · bounded reads (the live page, against the stand-in Barkpark)');
    const at = (iso, x) => ({ ...x, inserted_at: iso });
    // A read held open costs the page one bound (8 s, app/src/server/barkpark.ts READ_MS), then it is
    // a failed read: the move-in takes no conversation, not that one and not an older one.
    // Each load has its own sessions: a read that worked is kept (app/src/chat/api.ts shownOnce).
    const HOLD = '00000000-0000-4000-8000-0000000001b1', OLDER = '00000000-0000-4000-8000-0000000001b0';
    const CTL_NEW = '00000000-0000-4000-8000-0000000001b3', CTL_OLD = '00000000-0000-4000-8000-0000000001b2';
    const twoOnHost = (newer, older) => [at('2026-11-15T08:00:00Z', session(older)), at('2026-11-15T10:00:00Z', session(newer))];
    freshStore({ name: 'Legacy Name' }); stub.sessions = twoOnHost(CTL_NEW, CTL_OLD);
    let t0 = Date.now(); s = await showing('Legacy Name'); const baseMs = Date.now() - t0;
    const ctl = { header: s.header, session: stub.prefs.get(KEY)?.session_id ?? null, ms: baseMs };
    check('control: with every read answered, the move-in takes the newest conversation', ctl.header === 'Legacy Name' && ctl.session === CTL_NEW, ctl);
    freshStore({ name: 'Legacy Name' }); stub.sessions = twoOnHost(HOLD, OLDER); stub.holdShow.add(HOLD);
    // At most 20 s here: a page with no bound waits out Node's own 300 s, so this rule fails in 20 s.
    t0 = Date.now(); const shown = await Promise.race([showing('Legacy Name'), wait(20000).then(() => null)]); const heldMs = Date.now() - t0;
    const held = { header: shown?.header ?? null, record: stub.prefs.get(KEY) ?? null, ms: heldMs, baseMs };
    stub.holdShow.clear(); stub.heldShows.splice(0).forEach((r) => r.destroy()); await wait(1000);
    check('a session read Barkpark never answers holds the page about 8 s, not forever; then the move-in takes no conversation, not that one and not an older one', held.header === 'Legacy Name' && held.ms >= 7500 && held.ms - baseMs < 12000 && !!held.record && held.record.session_id === null, held);
    // With no bot list and the Main Bot's save failing, each load picks its conversation again, and
    // opens none: the pick is not saved, so no bot record names it and this server did not make it
    // (app/src/server/own-session.ts; task-26a1a137b955ef3b). What a read showed (a folder or none)
    // is known: not asked again. The next message starts a conversation (startChat), which opens.
    const F = (n) => `00000000-0000-4000-8000-0000000001c${n}`;
    const folderOf = (n) => ({ ...at(`2026-11-15T1${n}:00:00Z`, session(F(n))), bot_folder: `bot-0000000${n}` });
    stub.sessions = [at('2026-11-15T08:00:00Z', session(F(1))), folderOf(2), folderOf(3), folderOf(4)];
    freshStore(); stub.fail.set(`PUT ${KEY}`, 500);
    const reads = () => stub.shown.filter((id) => /-0000000001c\d$/.test(id)).length;
    stub.shown = []; stub.opened = []; s = await showing('BarkBot'); const first = { reads: reads(), opened: [...stub.opened] };
    stub.shown = []; stub.opened = []; s = await showing('BarkBot'); const second = { reads: reads(), opened: [...stub.opened] };
    const m0 = stub.made.length, t0n = stub.to.length;
    await typeSend('a first word'); await until(() => stub.to.length > t0n, 8000, 'the first message').catch(() => {}); await wait(500);
    const next = { made: stub.made.slice(m0), to: stub.to.slice(t0n), opened: [...stub.opened], record: stub.prefs.get(KEY) ?? null };
    check("the second load with no bot list and the Main Bot's save failing asks Barkpark nothing it already knows, and neither load opens the picked conversation, which no bot record names; the next message starts one, which opens and takes it (control: the first load read all four)", first.reads === 4 && second.reads === 0 && !first.opened.includes(F(1)) && !second.opened.includes(F(1)) && next.made.length === 1 && next.to.length === 1 && next.to[0] === next.made[0] && next.opened.includes(next.made[0]) && !next.to.includes(F(1)), { first, second, next });
    // A read that failed is never remembered: the next load asks again, and never takes that one.
    stub.sessions = [at('2026-11-15T08:00:00Z', session(F(5))), folderOf(6)]; stub.failShow.set(F(6), 500);
    freshStore();
    stub.shown = []; stub.opened = []; s = await showing('BarkBot'); const failedLoad = { opened: [...stub.opened], record: stub.prefs.get(KEY) ?? null };
    stub.failShow.clear(); stub.fail.delete(`PUT ${KEY}`);
    stub.shown = []; stub.opened = []; s = await showing('BarkBot'); const nextLoad = { opened: [...stub.opened], asked: stub.shown.includes(F(6)), record: stub.prefs.get(KEY) ?? null };
    check('control: a read that failed is not remembered: that load opens nothing and saves nothing, the next asks again and takes the conversation with no folder, saved in the Main Bot, never the one with a folder', !failedLoad.opened.includes(F(5)) && !failedLoad.opened.includes(F(6)) && failedLoad.record === null && nextLoad.asked && nextLoad.record?.session_id === F(5) && nextLoad.opened.includes(F(5)) && !nextLoad.opened.includes(F(6)), { failedLoad, nextLoad });
    stub.fail.clear(); freshStore();
    // A 503 storage_unavailable after Barkpark took the message (its turn went before it was stored):
    // the words stay, and one line says it may have been sent (the 500 case is #69's rule).
    const SX = '00000000-0000-4000-8000-0000000001d1';
    stub.sessions = [session(SX)]; stub.opened = []; await open(`${base}/`);
    await until(() => stub.opened.includes(SX), 15000, "the Main Bot's conversation to open").catch(() => {}); await wait(800);
    const s0 = stub.sent.length;
    stub.afterTake = { status: 503, body: { error: { code: 'storage_unavailable', message: 'storage is unavailable' } } };
    await typeSend('stored or not');
    await until(() => stub.sent.length > s0, 8000, 'the message to reach the stand-in').catch(() => {}); await wait(1500);
    stub.afterTake = null;
    const st = { prompt: await promptText(), refused: await refusedLine(), line: await ev(() => document.querySelector('.chat-error')?.textContent ?? null), sent: stub.sent.slice(s0).map((m) => m.content) };
    check('a 503 storage_unavailable after Barkpark took the message: the words stay and one line says it may have been sent', st.prompt === 'stored or not' && /may have been sent/.test(st.refused ?? '') && st.line === null && JSON.stringify(st.sent) === JSON.stringify(['stored or not']), st);
    await clearPrompt(); stub.sessions = []; freshStore();
  }

  // ── The online dot is the open bot's own computer (task-658f2a8b5536d7ec) ──
  if (want('inline:the-open-bot-s-own-computer')) {
  console.log("Behaviour · the open bot's own computer (the live page, against the stand-in Barkpark)");
    // Two of the owner's computers. The open bot lives on the one NOT named BARKBOT_HOST_NAME.
    const NAMED = '00000000-0000-4000-8000-000000000001', OTHER = '00000000-0000-4000-8000-0000000000a2', GONE = '00000000-0000-4000-8000-0000000000a3';
    const OLA = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
    const two = (named, other) => [
      { id: NAMED, name: 'BarkBot Mac', online: named, enrolled: true, revoked: false },
      { id: OTHER, name: 'Other Mac', online: other, enrolled: true, revoked: false },
      { id: GONE, name: 'Old Mac', online: true, enrolled: true, revoked: true },
    ];
    const machine = () => ev(() => ({ state: document.querySelector('.computer-state')?.textContent ?? null, alert: document.querySelector('.chat-error')?.textContent ?? null }));
    stub.sessions = []; freshStore(); stub.prefs.set('barkbot.bots', { ids: [OLA] }); stub.prefs.set(`barkbot.bot.${OLA}`, rec('Ola', OTHER, null));
    stub.hosts = two(true, true);
    await open(`${base}/?bot=${OLA}`); await until(async () => (await live()).header === 'Ola' && (await machine()).state === 'Asleep', 20000, "Ola's page").catch(() => {});
    const on = { header: (await live()).header, ...(await machine()) };
    precondition("Ola's page is open, its computer reachable, no alert", on.header === 'Ola' && on.state === 'Asleep' && on.alert === null, on);
    stub.hosts = two(true, false);
    await until(async () => (await machine()).state === 'Unreachable', 10000, 'the page to notice').catch(() => {});
    const otherOff = await machine();
    check("Ola's own computer stops (the named one is on): within 10 s the card says Unreachable and the conversation says why", otherOff.state === 'Unreachable' && /unreachable/.test(otherOff.alert ?? ''), otherOff);
    stub.hosts = two(true, true);
    await until(async () => (await machine()).state === 'Asleep', 10000, 'the page to notice').catch(() => {});
    const back = await machine();
    stub.hosts = two(false, true); await wait(11000);
    const namedOff = { ...(await machine()), before: back };
    check("control: the computer named BARKBOT_HOST_NAME stops, Ola's does not: from Asleep with no alert, after 11 s still Asleep and no alert", back.state === 'Asleep' && back.alert === null && namedOff.state === 'Asleep' && namedOff.alert === null, namedOff);
    // The answer is only ever about one of the caller's own enrolled, unrevoked computers.
    stub.hosts = two(true, true);
    const asked = await ev(async ([ids]) => { const m = await import('/src/chat/api.ts'); const out = []; for (const hostId of ids) { try { out.push((await m.computerOnline({ data: { hostId } })).online); } catch (e) { out.push('threw: ' + e.message); } } return out; }, [[OTHER, GONE, '00000000-0000-4000-8000-0000000000ff']]);
    check('asked about a revoked computer that is on, or one not the caller\'s, the answer is "not reachable" (control: the open bot\'s own computer is reachable)', JSON.stringify(asked) === JSON.stringify([true, false, false]), { asked });
    // A pick across computers: while the picked bot loads, the panel already shows its name, so it must
    // not show the state of the computer it is leaving. The page records every name and state pair it
    // shows, from before the click until the picked bot's own state is up.
    stub.hosts = two(false, true);
    await open(`${base}/?bot=${OLA}`); await until(async () => (await live()).header === 'Ola' && (await machine()).state === 'Asleep', 20000, "Ola's page").catch(() => {});
    const watch = () => ev(() => {
      const seen = window.__pairs = [];
      const note = () => { const n = document.querySelector('.who-name'); const p = { name: n ? n.value : null, state: document.querySelector('.computer-state')?.textContent ?? null }; const last = seen.at(-1); if (!last || last.name !== p.name || last.state !== p.state) seen.push(p); };
      note(); window.__pairsStop?.(); const o = new MutationObserver(note); o.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true }); window.__pairsStop = () => o.disconnect();
    });
    const across = async (bot, own) => {
      await watch(); stub.readDelay = 3000; await clickTile(bot);
      await until(async () => (await live()).header === bot && (await machine()).state === own, 15000, `${bot}'s own state`).catch(() => {});
      stub.readDelay = 0;
      return ev(() => { window.__pairsStop(); return window.__pairs; });
    };
    const toMain = await across('BarkBot', 'Unreachable');
    await wait(1000);
    const toOla = await across('Ola', 'Asleep');
    const mixed = [...toMain.filter((p) => p.name === 'BarkBot' && p.state === 'Asleep'), ...toOla.filter((p) => p.name === 'Ola' && p.state === 'Unreachable')];
    check("a slow pick across computers never shows one bot's name with the other computer's state, and each shows its own after the load (Ola's on, the Main Bot's off)", mixed.length === 0 && toMain.at(-1)?.name === 'BarkBot' && toMain.at(-1)?.state === 'Unreachable' && toOla.at(-1)?.name === 'Ola' && toOla.at(-1)?.state === 'Asleep', { mixed, toMain, toOla });
    stub.hosts = host(true); freshStore();
  }

  // ── A new chat that is not saved to its bot says so (task-2f10df6041bfdf8e) ──
  if (want('inline:a-new-chat-not-saved-to-its-bot')) {
  console.log('Behaviour · a new chat not saved to its bot (the live page, against the stand-in Barkpark)');
  const restore = { prefs: stub.prefs, sessions: stub.sessions, hosts: stub.hosts, fail: stub.fail, opened: stub.opened };
  try {
    stub.prefs = new Map(); stub.fail = new Map(); stub.opened = [];
    const PIA = '1b2c3d4e-5f6a-4b7c-8d9e-0f1a2b3c4d5e', OTHER_TAB = '00000000-0000-4000-8000-0000000002a1';
    const KEYP = `barkbot.bot.${PIA}`, NOT_KEPT = /not saved to the bot/;
    const line = () => ev(() => document.querySelector('.chat-error')?.textContent ?? null);
    // Pia's page opens with no conversation; then `meanwhile` changes her record; then her first message.
    // `main`: the Main Bot's key and record as the first case's load made them. Each later case
    // starts with them listed, so its load writes no Main Bot: a load that moves the Main Bot in
    // (app/src/chat/api.ts, the putBot after readBot(main.id)) can meet another load doing the same,
    // and the one refused then shows MAIN_TAKEN before Pia's first message (task-eb43419486f89a63).
    let main = null;
    const answered = () => ev(() => window.dispatchEvent(new Event('beforeunload', { cancelable: true })));
    const typeForPia = async (draft) => {
      await ev(() => document.querySelector('.prompt').focus());
      await page.send('Input.insertText', { text: draft });
      if (await promptText() !== draft) throw new Error('Pia must have these words before Enter');
    };
    const openPia = async () => {
      stub.sessions = []; freshStore(); stub.prefs.set('barkbot.bots', { ids: main ? [PIA, main[0].slice('barkbot.bot.'.length)] : [PIA] }); stub.prefs.set(KEYP, rec('Pia', HOST_ID, null));
      if (main) stub.prefs.set(...main);
      await open(`${base}/?bot=${PIA}`);
      await until(async () => (await live()).header === 'Pia' && await ev((id) => document.querySelector('.prompt')?.dataset.bot === id, PIA), 15000, "Pia's page");
    };
    const firstMessage = async (words, meanwhile) => {
      await openPia();
      const before = await line();
      await typeForPia(words);
      if (await refusedLine()) throw new Error('Pia already has a refusal before Enter');
      meanwhile(); const m0 = stub.made.length, t0 = stub.to.length;
      await key('Enter');
      await until(async () => (stub.to.length > t0 || await refusedLine()) && await answered(), 15000, 'the first send to be answered');
      const refusal = await refusedLine();
      if (stub.to.length <= t0 || refusal) throw new Error(`Pia could not send "${words}": ${refusal}`);
      return { before, line: await line(), made: stub.made.slice(m0), to: stub.to.slice(t0), record: stub.prefs.get(KEYP) ?? null };
    };
    const nextMessage = async (draft) => {
      await typeForPia(draft);
      const t = stub.to.length, k = stub.keyed.length, m = stub.made.length;
      await key('Enter');
      // The stream can report the previous turn's end after the send was answered.
      await until(async () => stub.to.length > t || (await promptText() === draft && await ev(() => document.querySelector('.composer-quiet')?.textContent === 'You can send this now.')), 15000, 'the next send or the previous turn to finish');
      if (stub.to.length === t) await key('Enter');
      await until(() => stub.to.length > t && answered(), 15000, 'the next send to be answered');
      const posts = stub.keyed.slice(k);
      if (posts.length !== 1 || posts[0].content !== draft || stub.made.length !== m) throw new Error('Expected just the next message and no new conversation');
      return stub.to.slice(t);
    };
    const ok = await firstMessage('hello pia', () => {});
    main = [...stub.prefs].find(([k]) => k.startsWith('barkbot.bot.') && k !== KEYP) ?? null;
    check("control: the first case's load made the Main Bot's record and listed it (the later cases start with it)", !!main && (stub.prefs.get('barkbot.bots')?.ids ?? []).includes(main[0].slice('barkbot.bot.'.length)), { main });
    check("control: Pia's first message makes a conversation that is saved to her record, and no line", ok.before === null && ok.made.length === 1 && ok.record?.session_id === ok.made[0] && ok.to.length === 1 && ok.to[0] === ok.made[0] && ok.line === null, ok);
    // Only after this page loads does the other place save a conversation. Hold the read
    // until there are newer words in the box. Count requests as well as accepted messages.
    const fixture = { prefs: new Map(), sessions: [], rowsBy: new Map(), pictures: new Map(), pauseRead: null };
    const previous = Object.fromEntries(Object.keys(fixture).map((k) => [k, stub[k]]));
    const read = { key: KEYP };
    const note = () => ev(() => document.querySelectorAll('.composer .attach-file[aria-label="note.txt"]:not([data-read])').length);
    try {
      Object.assign(stub, fixture);
      const w = stub.writes.length;
      await openPia();
      const before = await line(), reply = 'Here is the first answer.';
      if (before || await refusedLine() || await promptText() || (await words()).includes(reply)) throw new Error('Pia must start with an empty box and no answer or warning');
      stub.sessions.push(session(OTHER_TAB));
      stub.prefs.set(KEYP, rec('Pia', HOST_ID, OTHER_TAB));
      stub.rowsBy.set(OTHER_TAB, [{ seq: 1, role: 'user', source_markdown: 'first place' }, { seq: 2, role: 'assistant', source_markdown: reply }]);
      await ev(() => {
        window.dispatchEvent(new CustomEvent('barkbot:quote', { detail: 'hello again' }));
        const files = new DataTransfer();
        files.items.add(new File(['for Pia'], 'note.txt', { type: 'text/plain' }));
        document.querySelector('.prompt').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: files }));
      });
      await until(async () => await note() === 1 && await promptText() === '> hello again', 8000, 'the quote and the finished file');
      await ev(() => document.querySelector('.prompt').focus());
      const m = stub.made.length, s = stub.sent.length, k = stub.keyed.length, u = stub.uploads.length, o = stub.opened.length;
      stub.pauseRead = read;
      await key('Enter');
      await until(async () => !!read.pass && !await promptText() && !await note() && !await answered(), 8000, 'the first message waiting outside the box');
      await page.send('Input.insertText', { text: 'still writing' });
      if (await promptText() !== 'still writing' || await refusedLine()) throw new Error('The edit must precede the answer');
      stub.pauseRead = null;
      read.pass();
      await until(async () => (stub.keyed.length > k || (stub.opened.slice(o).includes(OTHER_TAB) && (await words()).includes(reply) && !!await refusedLine() && await note() === 1)) && await answered(), 15000, 'the saved answer with the returned draft or a premature send');
      const taken = { before, writes: stub.writes.slice(w), record: stub.prefs.get(KEYP), opened: stub.opened.slice(o), history: await words(), draft: await promptText(), files: await note(), why: await refusedLine(), warning: await line(), made: stub.made.slice(m), requests: stub.keyed.slice(k), uploads: stub.uploads.length - u, sent: stub.sent.length - s };
      const review = taken.before === null && !taken.writes.length && taken.record?.session_id === OTHER_TAB && taken.opened.includes(OTHER_TAB) && taken.history.includes(reply)
        && /^> hello again\n+still writing$/.test(taken.draft) && taken.files === 1 && taken.why === 'This conversation started elsewhere, so your message was not sent.' && !taken.warning
        && !taken.made.length && !taken.requests.length && !taken.uploads && !taken.sent;
      check('another place started the conversation: show its reply, explain once and return the quote and file before the newer words without creating, uploading or sending', review, taken);
      if (review) {
        await ev(() => document.querySelector('.prompt').focus());
        if (stub.sent.length !== s || stub.keyed.length !== k || stub.uploads.length !== u) throw new Error('The draft left before the second Enter');
        await key('Enter');
        await until(() => stub.sent.length > s && answered(), 15000, 'the confirmed message to be answered');
        const posts = stub.keyed.slice(k), sent = stub.sent.slice(s), files = sent[0]?.attachments;
        check('only another Enter sends the reviewed words and file once to the saved conversation',
          posts.length === 1 && posts[0].to === OTHER_TAB && sent.length === 1 && sent[0].content === taken.draft && files?.length === 1 && files[0].name === 'note.txt'
          && stub.uploads.length === u + 1 && files[0].id === stub.uploads[u] && stub.made.length === m && !await note() && !await promptText() && !await refusedLine(), { posts, sent });
      }
    } finally {
      if (stub.pauseRead === read) read.pass?.();
      Object.assign(stub, previous);
      await ev(() => document.querySelector('.attach-file-remove')?.click());
      await clearPrompt();
    }
    // A rename that saves clears only its own line: the not-saved line stays (Home keeps the two apart).
    {
      try {
        await firstMessage('save this one', () => stub.fail.set(`PATCH ${KEYP}`, 500));
        await until(async () => NOT_KEPT.test(await line()), 5000, 'the failed save warning before renaming');
      } finally {
        stub.fail.delete(`PATCH ${KEYP}`);
      }
      const at = await ev(() => { const r = document.querySelector('.who-name').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
      await click(...at); await ev(() => document.querySelector('.who-name').select()); await key('Backspace'); await page.send('Input.insertText', { text: 'Pia Two' });
      await until(async () => (await name()).react === 'Pia Two', 5000, 'the edited name');
      const w0 = stub.writes.length;
      await key('Enter');
      await until(() => stub.writes.slice(w0).some((x) => x.key === KEYP && nameIn(x) === 'Pia Two') && answered(), 5000, 'the rename to be answered');
      const d = { renamed: stub.writes.slice(w0).filter((x) => nameIn(x) !== undefined).map((x) => [x.key, nameIn(x)]), name: stub.prefs.get(KEYP)?.name ?? null, header: (await live()).header, line: await line() };
      check("a rename of Pia that saves, after the page said this conversation was not saved to the bot: the name is written and the not-saved line stays", d.renamed.length === 1 && d.renamed[0][0] === KEYP && d.name === 'Pia Two' && d.header === 'Pia Two' && NOT_KEPT.test(d.line ?? ''), d);
    }
    const gone = await firstMessage('hello there', () => stub.prefs.delete(KEYP));
    check("Pia's record is gone meanwhile: nothing is written for her, and the page says in one line that this conversation was not saved to the bot", gone.before === null && gone.made.length === 1 && gone.record === null && NOT_KEPT.test(gone.line ?? ''), gone);
    const H2 = '00000000-0000-4000-8000-0000000000b2', S_UNS = '00000000-0000-4000-8000-0000000002b9';
    // An unreadable record or conversation is not an empty one. A real Barkpark 404
    // on the next press, unlike the gateway's HTML 404, lets a new conversation start.
    for (const what of ['unsure', 'gateway 404 page', 'read fails', 'timed-out read', 'read fails after creation']) {
      const faults = { ...fixture, prefs: new Map(), fail: new Map(), failShow: new Map(), htmlShow: new Map(), readAs: new Map(), hung: [] };
      const was = Object.fromEntries(Object.keys(faults).map((k) => [k, stub[k]]));
      const detail = what === 'unsure' || what === 'gateway 404 page', late = what === 'read fails after creation', slow = what === 'timed-out read';
      try {
        Object.assign(stub, faults);
        await openPia();
        const draft = 'first ' + what;
        if (await refusedLine() || await promptText()) throw new Error('Pia must start with an empty box');
        await typeForPia(draft);
        if (detail) {
          stub.prefs.set(KEYP, rec('Pia', HOST_ID, S_UNS));
          if (what === 'unsure') stub.failShow.set(S_UNS, 503);
          else stub.htmlShow.set(S_UNS, 404);
        } else if (slow) stub.readAs.set(KEYP, 'hang');
        else if (!late) stub.fail.set(`GET ${KEYP}`, 500);
        const m = stub.made.length, k = stub.keyed.length, s = stub.sent.length, t = stub.to.length, w = stub.writes.length;
        const r = stub.readKeys.length, a = stub.shown.length;
        if (late) stub.pauseRead = { key: KEYP, when: () => stub.made.length > m };
        await key('Enter');
        if (late) {
          await until(() => !!stub.pauseRead.release, 8000, 'the check after creation');
          stub.pauseRead.release();
          stub.pauseRead = null;
        }
        await until(async () => (stub.keyed.length > k || (!!await refusedLine() && await promptText() === draft)) && await answered(), 18000, 'the returned draft or a premature send');
        const stopped = { reads: stub.readKeys.slice(r), shown: stub.shown.slice(a), draft: await promptText(), why: await refusedLine(), made: stub.made.slice(m), requests: stub.keyed.slice(k), writes: stub.writes.slice(w), record: stub.prefs.get(KEYP) };
        const measured = stopped.reads.includes(KEYP) && (!detail || stopped.shown.includes(S_UNS)) && (!slow || stub.hung.length > 0);
        const refused = 'BarkBot could not check for a conversation, so nothing was sent. Send it again.';
        const pageFirst = slow && stopped.why === 'This message was not sent: its conversation did not open in time. Send it again.';
        const safe = measured && stopped.draft === draft && (stopped.why === refused || pageFirst)
          && stopped.made.length === Number(late) && !stopped.requests.length && !stopped.writes.length && stub.sent.length === s && stopped.record?.session_id === (detail ? S_UNS : null);
        check(what + ': the check failed, the draft is back with the reason, no send or write', safe, stopped);
        if (!safe) continue;
        stub.readAs.clear(); stub.fail.clear(); stub.failShow.clear(); stub.htmlShow.clear();
        await ev(() => document.querySelector('.prompt').focus());
        if (stub.sent.length !== s || stub.keyed.length !== k || stub.to.length !== t) throw new Error('The draft left before the retry');
        await key('Enter');
        // The page can give the draft back while its server call is still pending. An Enter
        // then joins that same call. Its refusal must return the draft a second time.
        if (pageFirst) {
          await until(async () => stub.keyed.length > k || (await refusedLine() === refused && await promptText() === draft && await answered()), 15000, 'the retry or the pending check to finish');
          if (stub.keyed.length === k) await key('Enter');
        }
        await until(() => stub.sent.length > s && answered(), 15000, 'the explicit retry after recovery');
        const made = stub.made.slice(m), to = stub.to.slice(t), sent = stub.sent.slice(s);
        check(what + ': after recovery another Enter sends the draft once, with only one create in all',
          made.length === 1 && to.length === 1 && to[0] === made[0] && stub.prefs.get(KEYP)?.session_id === made[0] && stub.keyed.length === k + 1
          && sent.length === 1 && sent[0].content === draft && !await promptText() && !await refusedLine(), { made, to, sent });
        const next = await nextMessage('next ' + what);
        check(what + ': the following message goes to that same conversation', next.length === 1 && next[0] === made[0], { made, next });
      } finally {
        stub.pauseRead?.pass?.();
        faults.hung.forEach((res) => res.destroy());
        Object.assign(stub, was);
        await clearPrompt();
      }
    }
    // A failed write or a record that cannot be used still gives the unsaved warning.
    const foreign = '00000000-0000-4000-8000-000000bbff02';
    let shown, opened, written;
    const cases = [
      ['conversation on another computer', () => {
        stub.sessions.push(session(foreign, H2));
        stub.prefs.set(KEYP, rec('Pia', HOST_ID, foreign));
        shown = stub.shown.length; opened = stub.opened.length; written = stub.writes.length;
      }, (r) => r?.session_id === foreign && stub.shown.slice(shown).includes(foreign)
        && !stub.opened.slice(opened).includes(foreign) && !stub.writes.slice(written).some((w) => w.key === KEYP)],
      ['write fails', () => { stub.fail.set(`PATCH ${KEYP}`, 500); }, (r) => r?.session_id === null],
      ['other computer', () => { stub.hosts = [...host(true), { id: H2, name: 'Other Mac', online: true, enrolled: true, revoked: false }]; stub.prefs.set(KEYP, rec('Pia', H2, null)); }, (r) => r?.host_id === H2 && r?.session_id === null],
      ['not own (bad record)', () => { stub.prefs.set(KEYP, { name: '', host_id: HOST_ID }); }, (r) => r?.name === ''],
    ];
    for (const [what, meanwhile, recOk] of cases) {
      let r;
      try {
        r = await firstMessage(`first ${what}`, meanwhile);
      } finally {
        stub.fail.delete(`PATCH ${KEYP}`); stub.hosts = restore.hosts;
      }
      const lineNow = await line();
      const firstTo = r.to; const sentFirst = stub.sent.slice(-1)[0]?.content ?? null; const box1 = await promptText();
      const m1 = stub.made.length, nextTo = await nextMessage(`next ${what}`), newMade = stub.made.length - m1;
      const d = { ...r, lineNow, firstTo, sentFirst, box1, nextTo, newMade, recNow: stub.prefs.get(KEYP) ?? null };
      check(`not saved (${what}): one line says so; the first message goes once to the new conversation; the next send goes there too, no second create; the record is not written`, NOT_KEPT.test(lineNow ?? '') && r.made.length === 1 && JSON.stringify(firstTo) === JSON.stringify([r.made[0]]) && sentFirst === `first ${what}` && box1 === '' && JSON.stringify(nextTo) === JSON.stringify([r.made[0]]) && newMade === 0 && recOk(stub.prefs.get(KEYP)), d);
      await clearPrompt();
    }
    // The 'hello pia' case above is the control: a valid create answer saves the session to Pia.
    const refused = 'This message was not sent: Barkpark did not make its conversation (Bad Gateway). Send it again.';
    const badStarts = [
      ['a create reply naming another maker', 'madeBy', 'api_token:tok-mate', 1],
      ['a malformed create reply', 'malformedCreate', true, 1],
      ['a malformed host preflight reply', 'malformedHosts', true, 0],
      ['a malformed selected host', 'hosts', host(true).map((h) => ({ ...h, name: undefined })), 0],
      ['the selected host removed since page load', 'hosts', [], 0],
    ];
    for (const [what, flag, value, creates] of badStarts) {
      await openPia();
      const m0 = stub.made.length, s0 = stub.keyed.length, w0 = stub.writes.length;
      const draft = `first with ${what}`;
      const before = stub[flag];
      stub[flag] = value;
      try {
        await typeSend(draft);
        await until(async () => stub.keyed.length > s0 || (await refusedLine()) !== null, 12000, 'the create refusal or a send');
      } finally {
        if (before === undefined) delete stub[flag];
        else stub[flag] = before;
      }
      const d = { made: stub.made.slice(m0), refused: await refusedLine(), draft: await promptText(), sends: stub.keyed.slice(s0), writes: stub.writes.slice(w0), record: stub.prefs.get(KEYP) };
      check(`${what}: the existing refusal shows, the draft stays, and there is no send or record write`, d.made.length === creates && d.refused === refused && d.draft === draft && d.sends.length === 0 && d.writes.length === 0 && d.record?.session_id === null, d);
      await clearPrompt();
    }
    // Control (task-7baccaa5734a64bd): strict is for adopting and making only, never for what is
    // already ours. A conversation a bot record already names, with no maker (created_by null, as
    // every one made before Barkpark #28693), still opens, takes a message, and opens on a reload.
    {
      const S_NULL = '00000000-0000-4000-8000-0000000002c1';
      stub.sessions = [{ ...session(S_NULL), created_by: null }]; freshStore(); stub.prefs.set('barkbot.bots', { ids: main ? [PIA, main[0].slice('barkbot.bot.'.length)] : [PIA] }); stub.prefs.set(KEYP, rec('Pia', HOST_ID, S_NULL));
      if (main) stub.prefs.set(...main);
      stub.opened = []; const m0 = stub.made.length, t0 = stub.to.length;
      await open(`${base}/?bot=${PIA}`); await until(() => stub.opened.includes(S_NULL), 15000, "Pia's conversation to open");
      const first = stub.opened.includes(S_NULL);
      await typeSend('hello from before'); await until(() => stub.to.length > t0 && answered(), 12000, 'the message');
      const to = stub.to.slice(t0);
      stub.opened = []; await open(`${base}/?bot=${PIA}`); await until(() => stub.opened.includes(S_NULL), 15000, "Pia's conversation to open again");
      const d = { first, to, again: stub.opened.includes(S_NULL), made: stub.made.length - m0, rec: stub.prefs.get(KEYP)?.session_id ?? null };
      check("control: a conversation a bot record already names, with no maker (created_by null), opens, takes a message and opens again on a reload; no conversation is made", d.first && JSON.stringify(d.to) === JSON.stringify([S_NULL]) && d.again && d.made === 0 && d.rec === S_NULL, d);
      await clearPrompt();
    }
  } finally {
    Object.assign(stub, restore);
    await clearPrompt();
  }
  }

  // ── A rename and a new conversation at the same moment both stay (task-815065d27591f624) ──
  if (want('inline:a-rename-and-a-new-chat-at-once')) {
  console.log('Behaviour · a rename and a new chat at once (the live page, against the stand-in Barkpark)');
    const RIA = '2c3d4e5f-6a7b-4c8d-9e0f-1a2b3c4d5e6f', KEYR = `barkbot.bot.${RIA}`;
    const atOnce = async (first, held) => {
      stub.hosts = host(true); stub.sessions = []; freshStore(); stub.prefs.set('barkbot.bots', { ids: [RIA] }); stub.prefs.set(KEYR, rec('Ria', HOST_ID, null));
      await open(`${base}/?bot=${RIA}`); await until(async () => (await live()).header === 'Ria', 15000, "Ria's page").catch(() => {}); await wait(500);
      const m0 = stub.made.length, w0 = stub.writes.length;
      stub.holdPut = { key: KEYR, field: held, max: 4000 };
      await ev(() => { window.__call = (which, botId, hostId) => import('/src/chat/api.ts').then((m) => (which === 'start' ? m.startChat({ data: { hostId, botId } }) : m.renameBot({ data: { id: botId, name: 'Ria Two' } }))).then((v) => ({ v }), (e) => ({ e: String(e?.message ?? e) })); });
      // The first call reads the record and its write is held; then the second runs to its end.
      await ev(([w, id, h]) => { window.__first = window.__call(w, id, h); }, [first, RIA, HOST_ID]);
      await until(() => !!stub.holdPut.pending, 8000, 'the first write to be held').catch(() => {});
      const heldSeen = !!stub.holdPut.pending;
      const second = await ev(([w, id, h]) => window.__call(w, id, h), [first === 'start' ? 'rename' : 'start', RIA, HOST_ID]);
      const firstOut = await ev(() => window.__first);
      const ops = stub.writes.slice(w0).filter((x) => x.key === KEYR).map((x) => (x.method === 'PATCH' ? `${x.body?.op} ${x.body?.field}` : x.method)).sort();
      const out = { heldSeen, ops, first: firstOut, second, made: stub.made.slice(m0), record: stub.prefs.get(KEYR) ?? null };
      stub.holdPut = null; return out;
    };
    const a = await atOnce('start', 'session_id');
    const twoSets = (x) => JSON.stringify(x.ops) === JSON.stringify(['set name', 'set session_id']);
    check("a new chat's record write is held until a rename of the same bot has been written: two set ops, one per field, and the record ends with the new name and the new conversation", a.heldSeen && twoSets(a) && a.made.length === 1 && a.record?.name === 'Ria Two' && a.record?.session_id === a.made[0], a);
    const b = await atOnce('rename', 'name');
    check("a rename's record write is held until a new chat of the same bot has been written: two set ops, one per field, and the record ends with the new name and the new conversation", b.heldSeen && twoSets(b) && b.made.length === 1 && b.record?.name === 'Ria Two' && b.record?.session_id === b.made[0], b);
    // A new chat's write for Ria that Barkpark never answers holds her queue for at most 10 s
    // (app/src/server/bots.ts WRITE_MS): a new chat for another bot is never held by it, and a rename
    // of Ria (a set of its own field, not queued) is not held by it either. A queued change that waits
    // past its own 15 s (WAIT_MS) is given up, with nothing written later.
    const ZED = '3d4e5f6a-7b8c-4d9e-8f0a-1b2c3d4e5f6a', KEYZ = `barkbot.bot.${ZED}`;
    const hungStart = async () => {
      stub.hosts = host(true); stub.sessions = []; freshStore(); stub.prefs.set('barkbot.bots', { ids: [RIA, ZED] });
      stub.prefs.set(KEYR, rec('Ria', HOST_ID, null)); stub.prefs.set(KEYZ, rec('Zed', HOST_ID, null));
      await open(`${base}/?bot=${RIA}`); await until(async () => (await live()).header === 'Ria', 15000, "Ria's page").catch(() => {}); await wait(500);
      await ev(() => { window.__call = (which, botId, hostId, name) => { const t0 = performance.now(); return import('/src/chat/api.ts').then((m) => (which === 'start' ? m.startChat({ data: { hostId, botId } }) : m.renameBot({ data: { id: botId, name } }))).then((v) => ({ v, ms: Math.round(performance.now() - t0) }), (e) => ({ e: String(e?.message ?? e), ms: Math.round(performance.now() - t0) })); }; });
      stub.hangPut = KEYR; const w0 = stub.writes.length;
      await ev(([id, h]) => { window.__hung = window.__call('start', id, h); }, [RIA, HOST_ID]);
      await until(() => stub.hung.length > 0, 8000, "Ria's write to hang").catch(() => {});
      return w0;
    };
    const release = () => { stub.hangPut = null; stub.hung.splice(0).forEach((r) => r.destroy()); };
    let w0 = await hungStart();
    const zed = await Promise.race([ev(([id, h]) => window.__call('start', id, h), [ZED, HOST_ID]), wait(30000).then(() => 'still waiting after 30 s')]);
    const zedRec = stub.prefs.get(KEYZ) ?? null;
    stub.hangPut = null; // Ria's next write is answered
    const ria = await Promise.race([ev(([id, h]) => window.__call('rename', id, h, 'Ria Two'), [RIA, HOST_ID]), wait(30000).then(() => 'still waiting after 30 s')]);
    // The hung change answers at its own bound (10 s from its write), not held by the rename.
    const first = await Promise.race([ev(() => window.__hung), wait(15000).then(() => 'still waiting')]);
    const one = { hung: stub.hung.length, first, zed, zedRec, ria, record: stub.prefs.get(KEYR) ?? null };
    release();
    check("a new chat's write for Ria that Barkpark never answers: a new chat for Zed is not held by it, a rename of Ria is not held by it and is saved, and the hung change itself says it was not saved", one.hung === 1
      && typeof zed === 'object' && zed.v?.kept === true && zed.ms < 5000 && zedRec?.session_id === zed.v.sessionId
      && typeof ria === 'object' && ria.v?.name === 'Ria Two' && ria.ms < 5000 && one.record?.name === 'Ria Two'
      && typeof first === 'object' && first.v?.kept === false, one);
    // Two of Ria's new-chat writes hang in a row: a third new chat gives up at its own bound
    // (not kept) and never writes.
    w0 = await hungStart();
    await ev(([id, h]) => { window.__second = window.__call('start', id, h); }, [RIA, HOST_ID]);
    const third = await Promise.race([ev(([id, h]) => window.__call('start', id, h), [RIA, HOST_ID]), wait(30000).then(() => 'still waiting after 30 s')]);
    await wait(12000); // past the second change's bound: the third, given up, still writes nothing
    const two = { third, writes: stub.writes.slice(w0).filter((x) => x.key === KEYR).length, record: stub.prefs.get(KEYR) ?? null };
    release();
    check("a new chat for Ria that waits behind two hung writes gives up at its own bound, not kept, and is never written after (control: the two hung writes reached Barkpark)", typeof third === 'object' && third.v?.kept === false && third.ms >= 14000 && third.ms < 18000
      && two.writes === 2 && two.record?.name === 'Ria' && two.record?.session_id === null, two);
    // A rename that Barkpark takes and does not answer is called off at 10 s; Barkpark applies it at
    // 12 s. A new chat saved meanwhile keeps its conversation: the late write changes the name only.
    w0 = await hungStart(); release();
    stub.lateWrite = { key: KEYR, field: 'name', ms: 12000 };
    await ev(([id, h]) => { window.__late = window.__call('rename', id, h, 'Ria Late'); }, [RIA, HOST_ID]);
    await until(() => stub.lateWrite.taken, 8000, 'the rename to be taken').catch(() => {});
    const started = await Promise.race([ev(([id, h]) => window.__call('start', id, h), [RIA, HOST_ID]), wait(20000).then(() => 'still waiting after 20 s')]);
    const calledOff = await Promise.race([ev(() => window.__late), wait(15000).then(() => 'still waiting')]);
    await until(() => !!stub.lateWrite.landed, 15000, 'the late rename to land').catch(() => {}); await wait(300);
    const late = { taken: stub.lateWrite.taken, landed: !!stub.lateWrite.landed, started, calledOff, record: stub.prefs.get(KEYR) ?? null };
    stub.lateWrite = null; release();
    check("a rename called off at its bound that Barkpark applies late changes only the name: a new conversation saved after it stays", late.taken && late.landed && typeof calledOff === 'object' && !!calledOff.e
      && typeof started === 'object' && started.v?.kept === true && late.record?.name === 'Ria Late' && late.record?.session_id === started.v.sessionId, late);
    // The record is removed after a rename read it: the rename is not kept, and no record of the name
    // alone is left behind (control: the name in it before was the whole record's).
    await hungStart(); release();
    stub.goneBeforeWrite = KEYR;
    const gone = await ev(([id, h]) => window.__call('rename', id, h, 'Ria Gone'), [RIA, HOST_ID]);
    const after = { gone, record: stub.prefs.has(KEYR) ? stub.prefs.get(KEYR) : 'no key' };
    stub.goneBeforeWrite = null;
    check("a rename whose record is removed after the rename read it: the page is told the name is not kept, and no half record is left", typeof gone === 'object' && /not kept/.test(gone.e ?? '') && after.record === 'no key', after);
    stub.sessions = []; freshStore();
  }

  // ── A first conversation not saved while a pick is held keeps its line (task-97a57c9b49a06691) ──
  if (want('inline:a-held-pick-and-a-first-conversation-not-saved')) {
  console.log('Behaviour · a held pick and a first conversation not saved (the live page, against the stand-in Barkpark)');
    const KAI = '4e5f6a7b-8c9d-4e0f-9a1b-2c3d4e5f6a7b', LOU = '5f6a7b8c-9d0e-4f1a-8b2c-3d4e5f6a7b8c';
    const KEYK = `barkbot.bot.${KAI}`;
    const errLine = () => ev(() => document.querySelector('.chat-error')?.textContent ?? null);
    // Kai's first message; while its conversation opens (Barkpark holds the answer 700 ms), Lou is picked.
    const heldPick = async (words, saveFails) => {
      stub.hosts = host(true); stub.sessions = []; freshStore(); stub.prefs.set('barkbot.bots', { ids: [KAI, LOU] });
      stub.prefs.set(KEYK, rec('Kai', HOST_ID, null)); stub.prefs.set(`barkbot.bot.${LOU}`, rec('Lou', HOST_ID, null));
      await open(`${base}/?bot=${KAI}`); await until(async () => (await live()).header === 'Kai', 15000, "Kai's page").catch(() => {}); await wait(500);
      if (saveFails) stub.fail.set(`PATCH ${KEYK}`, 500);
      const s0 = stub.sent.length, t0 = stub.to.length, m0 = stub.made.length;
      stub.createDelay = 700;
      await typeSend(words); await wait(150); await clickTile('Lou');
      await until(() => stub.sent.length > s0, 8000, "Kai's message").catch(() => {}); await wait(2500);
      stub.createDelay = 0; stub.fail.clear();
      return { header: (await live()).header, bot: await onBot(), line: await errLine(), sent: stub.sent.slice(s0).map((m) => m.content), to: stub.to.slice(t0), made: stub.made.slice(m0), box: await promptText() };
    };
    const NOT_KEPT = /not saved to the bot/;
    const ok = await heldPick('hello kai', false);
    check("control: Kai's first conversation is saved while Lou's pick is held: the message goes once to it, then the pick goes to Lou", ok.header === 'Lou' && ok.bot === LOU && ok.made.length === 1 && JSON.stringify(ok.sent) === JSON.stringify(['hello kai']) && JSON.stringify(ok.to) === JSON.stringify(ok.made), ok);
    const lost = await heldPick('hello again kai', true);
    check("Kai's first conversation cannot be saved while Lou's pick is held: the pick is taken back, Kai's page shows the not-saved line, and the message went once to the new conversation", lost.header === 'Kai' && lost.bot === KAI && NOT_KEPT.test(lost.line ?? '') && lost.made.length === 1 && JSON.stringify(lost.sent) === JSON.stringify(['hello again kai']) && JSON.stringify(lost.to) === JSON.stringify(lost.made) && lost.box === '', lost);
    stub.sessions = []; freshStore();
  }

  // ── Create while a first message is opening (task-37b324b9e0b5b768) ──
  if (want('inline:create-while-a-first-message-is-opening')) {
  console.log('Behaviour · Create while a first message is opening (the live page, against the stand-in Barkpark)');
    const CLEO = '8c9d0e1f-2a3b-4c4d-8e5f-6a7b8c9d0e1f', DEX = '9d0e1f2a-3b4c-4d5e-9f6a-7b8c9d0e1f2a';
    // A bot with no conversation yet; its first message is typed, then Create makes another bot.
    const firstThenCreate = async (id, n, words, made) => {
      stub.hosts = host(true); stub.sessions = []; freshStore(); stub.prefs.set('barkbot.bots', { ids: [id] }); stub.prefs.set(`barkbot.bot.${id}`, rec(n, HOST_ID, null));
      await open(`${base}/?bot=${id}`); await until(async () => (await live()).header === n, 15000, `${n}'s page`).catch(() => {}); await wait(500);
      const s0 = stub.sent.length, h0 = stub.heldSends.length;
      await typeSend(words);
      await until(() => stub.slow.size > 0 || stub.heldSends.length > h0, 8000, `${n}'s message to park`).catch(() => {}); await wait(300);
      await openDialog(); await typeName(made); await press('Create');
      await until(async () => (await live()).header === made, 15000, `${made}'s page`).catch(() => {}); await wait(500);
      // Whatever was holding the first message lets go now, while the page is on the new bot.
      stub.slow.clear(); stub.slowNew = false; stub.holdSend = false; stub.heldSends.splice(0).forEach((answer) => answer());
      await wait(3000);
      const away = { header: (await live()).header, sent: stub.sent.slice(s0).map((m) => m.content) };
      await clickTile(n);
      await until(async () => (await onBot()) === id && (await promptText()) !== '', 15000, `${n}'s page with its words`).catch(() => {}); await wait(1000);
      const back = { away, bot: await onBot(), prompt: await promptText(), line: await refusedLine(), sent: stub.sent.slice(s0).map((m) => m.content) };
      await clearPrompt();
      return back;
    };
    // Its conversation is made but its stream never opens before Create: the message was never sent.
    stub.slowNew = true;
    const opening = await firstThenCreate(CLEO, 'Cleo', 'hello cleo', 'Newt');
    check("Create while a first message's conversation is still opening: the new bot opens, the message is never sent, and back on its bot the words wait with the not-sent line", opening.away.header === 'Newt' && opening.sent.length === 0 && opening.bot === CLEO && opening.prompt === 'hello cleo' && /was not sent/.test(opening.line ?? ''), opening);
    // Its stream is open and the message is on its way with no answer yet: it may have gone.
    stub.holdSend = true;
    const onItsWay = await firstThenCreate(DEX, 'Dex', 'hello dex', 'Nell');
    check("Create while a first message is on its way with no answer: the new bot opens, and back on its bot the words wait with the line that it may have been sent", onItsWay.away.header === 'Nell' && onItsWay.bot === DEX && onItsWay.prompt === 'hello dex' && /may have been sent/.test(onItsWay.line ?? ''), onItsWay);
    stub.sessions = []; freshStore(); stub.sent = []; stub.to = []; stub.made = []; stub.refused = [];
  }

  // ── Neither a name nor a voice is written while a pick loads ──
  if (want('inline:renaming-while-a-pick-loads')) {
  console.log('Behaviour · renaming while a pick loads (the live page, against the stand-in Barkpark)');
    const RIA = '6a7b8c9d-0e1f-4a2b-8c3d-4e5f6a7b8c9d', SAM = '7b8c9d0e-1f2a-4b3c-9d4e-5f6a7b8c9d0e';
    const nameOf = (id) => stub.prefs.get(`barkbot.bot.${id}`)?.name;
    // Every write of the typed name, to any bot's record: "<id> <name>".
    const zeds = (w0) => stub.writes.slice(w0).filter((w) => nameIn(w) === 'Zed').map((w) => `${w.key.slice('barkbot.bot.'.length)} Zed`);
    const field = () => ev(() => document.querySelector('.who-name')?.value ?? null);
    const typeZed = async () => {
      const at = await ev(() => { const r = document.querySelector('.who-name').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
      await click(...at); await ev(() => document.querySelector('.who-name').select()); await key('Backspace'); await page.send('Input.insertText', { text: 'Zed' }); await wait(100); await key('Enter');
    };
    const riaVoice = `barkbot.voice.${RIA}`, samVoice = `barkbot.voice.${SAM}`, usual = 'barkbot.voice.default';
    const openOn = async (id, want) => {
      stub.hosts = host(true); stub.sessions = []; freshStore(); stub.prefs.set('barkbot.bots', { ids: [RIA, SAM] });
      stub.prefs.set(`barkbot.bot.${RIA}`, rec('Ria', HOST_ID, null)); stub.prefs.set(`barkbot.bot.${SAM}`, rec('Sam', HOST_ID, null));
      stub.prefs.set(riaVoice, { voice: 'Eve', speed: 1.5, language: 'Norwegian' });
      stub.prefs.set(samVoice, { voice: 'Luna', speed: 1, language: 'English' });
      stub.prefs.set(usual, { voice: 'Helix', speed: 1, language: 'Auto-detect' });
      await open(`${base}/?bot=${id}`); await windowFocus(true); await until(async () => (await live()).header === want, 15000, `${want}'s page`).catch(() => {}); await wait(500);
    };
    // Find the button by its place even when there is no data-picker. Measure the card before the press.
    const row = () => ev(() => {
      const button = document.querySelector('aside.details .pick-value[aria-haspopup=dialog]');
      return { voice: button?.querySelector('.pick-line')?.textContent, height: button?.closest('ul')?.getBoundingClientRect().height };
    });
    const pressVoice = async (move) => {
      await ev(() => document.querySelector('aside.details .pick-value[aria-haspopup=dialog]')?.click());
      await nextFrame(); await nextFrame();
      const shown = await ev(() => {
        const dialog = document.querySelector('[role=dialog][aria-label=Voice]');
        return dialog && { speed: dialog.querySelector('.speed-value')?.textContent, language: dialog.querySelector('[role=combobox]')?.textContent.trim() };
      });
      if (shown) {
        if (move) {
          await ev(() => document.querySelector('input[type=range][aria-label=Speed]')?.focus());
          await key('ArrowRight');
        }
        await key('Escape');
      }
      return shown;
    };
    // Ria open, Sam picked with every read held 3 s: the panel already shows Sam's name.
    await openOn(RIA, 'Ria');
    const before = await row();
    let w0 = stub.writes.length;
    stub.readDelay = 3000; await clickTile('Sam'); await wait(400);
    const mid = { header: (await live()).header, field: await field() };
    await typeZed(); await wait(300);
    const typed = await field();
    const waiting = await row(), opened = await pressVoice(true);
    await wait(5000); stub.readDelay = 0; await wait(1500);
    const during = { mid, typed, zeds: zeds(w0), ria: nameOf(RIA), sam: nameOf(SAM), header: (await live()).header, field: await field() };
    check("a name typed into the panel while a pick loads is written to no bot: both records keep their names, and after the load the picked bot shows its own (control: the field showed the picked bot's name)", mid.field === 'Sam' && during.zeds.length === 0 && during.ria === 'Ria' && during.sam === 'Sam' && during.header === 'Sam' && during.field === 'Sam', during);
    const writes = stub.writes.slice(w0).filter((w) => w.key.startsWith('barkbot.voice.'));
    check("while Sam opens, the Voice card stays in place and a press opens nothing and writes no voice, even to the account default",
      mid.field === 'Sam' && before.voice === 'Eve' && before.height > 0 && waiting.height === before.height && waiting.voice === '' && !opened && !writes.length,
      { before, waiting, opened, writes });
    await until(async () => (await row()).voice === 'Luna', 10000, "Sam's own voice").catch(() => {});
    const ready = await row(), sam = await pressVoice(true);
    const kept = (k) => { const v = stub.prefs.get(k); return v?.voice === 'Luna' && v.speed === 1.1 && v.language === 'English'; };
    await until(() => kept(samVoice) && kept(usual), 5000, "Sam's speed and the default").catch(() => {});
    await reloadPage();
    const after = await row(), again = await pressVoice(false);
    check("once Sam opens, the same press opens Voice and changing Speed keeps Luna and English after a reload",
      ready.height === before.height && ready.voice === 'Luna' && sam?.speed === '1.0x' && sam.language === 'English' &&
      kept(samVoice) && kept(usual) && stub.prefs.get(riaVoice)?.speed === 1.5 && after.voice === 'Luna' && again?.speed === '1.1x' && again.language === 'English',
      { ready, sam, after, again, saved: stub.prefs.get(samVoice), usual: stub.prefs.get(usual) });
    // The same window, the change made by a script rather than typed (as an extension or a tool would:
    // focus, React's value setter and an input event, blur). The field being read-only does not stop
    // that, so the save path itself must write to no bot (review of #77, P2b).
    await openOn(RIA, 'Ria');
    w0 = stub.writes.length;
    const progs = () => stub.writes.slice(w0).filter((w) => nameIn(w) === 'Prog').map((w) => w.key.slice('barkbot.bot.'.length));
    stub.readDelay = 4000; await clickTile('Sam'); await wait(300);
    const progMid = { header: (await live()).header, field: await field(), readOnly: await ev(() => document.querySelector('.who-name')?.readOnly ?? null) };
    await ev(() => { const f = document.querySelector('.who-name'); f.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(f, 'Prog'); f.dispatchEvent(new Event('input', { bubbles: true })); f.blur(); });
    await wait(5000); stub.readDelay = 0; await wait(1500);
    const prog = { mid: progMid, progs: progs(), ria: nameOf(RIA), sam: nameOf(SAM), header: (await live()).header };
    check("a change made by a script on the panel's name field while a pick loads is written to no bot either: both records keep their names (control: the field showed the picked bot, read-only)", progMid.field === 'Sam' && progMid.readOnly === true && prog.progs.length === 0 && prog.ria === 'Ria' && prog.sam === 'Sam' && prog.header === 'Sam', prog);
    // Control: with nothing loading, the same typing renames the open bot, once.
    await openOn(SAM, 'Sam');
    w0 = stub.writes.length;
    await typeZed(); await until(() => zeds(w0).length > 0, 5000, 'the rename').catch(() => {}); await wait(300);
    const plain = { zeds: zeds(w0), ria: nameOf(RIA), sam: nameOf(SAM), header: (await live()).header };
    check('control: with nothing loading, a name typed into the panel is written once, to the open bot', JSON.stringify(plain.zeds) === JSON.stringify([`${SAM} Zed`]) && plain.ria === 'Ria' && plain.sam === 'Zed' && plain.header === 'Zed', plain);
  }

  console.log("Behaviour · Home's own rename save, reached past the panel (the live page, task-42a9dd8ec9408de2)");
  if (want('rename-reach')) await retry(() => renameReach({ check, ev, open, live, until, wait, stub, base, nameIn, freshStore, host, rec, HOST_ID, click, key, page, leave }));

  console.log("Behaviour · a rename reaches Settings' Bots in the rail and Create new Bot at once");
  if (want('rename-everywhere')) await retry(() => renameEverywhere({ check, precondition, ev, open, live, until, wait, stub, base, nameIn, freshStore, host, rec, HOST_ID, click, key, page }));

  console.log('Behaviour · a rename whose half-made record cannot be removed still says the name is not kept');
  if (want('rename-cleanup')) await retry(() => renameCleanup({ check, ev, open, live, until, wait, stub, base, freshStore, host, rec, HOST_ID }));

  console.log("Behaviour · a bot name's 200-character limit, counted trimmed (Create, Rename, both fields)");
  if (want('name-length')) await retry(() => nameLength({ check, ev, open, live, until, wait, stub, base, freshStore, host, rec, HOST_ID, openDialog, press }));

  // ── Create's two writes end in step whatever answer is lost (task-4338079c878d4cc7) ──
  if (want('inline:create-s-list-add-with-a-lost-answer')) {
  console.log("Behaviour · Create's list add with a lost answer (the live page, against the stand-in Barkpark)");
    const create = (name) => ev(async (n) => { const m = await import('/src/chat/api.ts'); return m.createBot({ data: { name: n } }).then((v) => ({ v }), (e) => ({ e: String(e?.message ?? e) })); }, name);
    const listed = () => stub.prefs.get('barkbot.bots')?.ids ?? [];
    const dangling = () => listed().filter((id) => !stub.prefs.has(`barkbot.bot.${id}`));
    const fresh = async () => { stub.hosts = host(true); stub.sessions = []; freshStore(); await open(`${base}/`); await until(async () => (await live()).header === 'BarkBot', 15000, 'the page').catch(() => {}); await wait(500); };
    // Control: Barkpark refuses the add (500): the record is removed, the list is as it was, Create says no.
    await fresh(); let ids0 = [...listed()];
    stub.fail.set('PATCH barkbot.bots', 500); const refused = await create('Ula'); stub.fail.clear();
    const no = { refused, listed: listed(), dangling: dangling(), botKeys: [...stub.prefs.keys()].filter((k) => k.startsWith('barkbot.bot.')).length, before: ids0 };
    check('control: Barkpark refuses Create\'s list add: Create says it was not made, the list is as it was, and no id is left without a record', !!refused.e && JSON.stringify(no.listed) === JSON.stringify(ids0) && no.dangling.length === 0, no);
    // Barkpark applies the add, then the answer is lost: the bot is made (its id is in the list), with its record.
    await fresh(); ids0 = [...listed()];
    stub.dropPatch = 'barkbot.bots'; const lost = await create('Vic'); stub.dropPatch = null;
    const made = { lost, listed: listed(), dangling: dangling(), before: ids0 };
    const id = lost.v?.id;
    check("Create's list add is applied and its answer lost: no id is left without a record, and the bot is made with its record (Create answers its id)", made.dangling.length === 0 && !!id && made.listed.includes(id) && stub.prefs.get(`barkbot.bot.${id}`)?.name === 'Vic', made);
    // Through the dialog: Create's line, its Create button, and the store after it.
    const UNSURE = 'Barkpark did not say whether the bot was made. Reload to see if it is there before you make it again.';
    const viaDialog = async (name) => {
      await openDialog(); await typeName(name); await press('Create');
      await until(async () => (await failLine()) !== null || !(await dialog()), 15000, `Create ${name} to answer`).catch(() => {});
      const out = { line: await failLine(), open: await dialog(), createOff: await ev(() => [...document.querySelectorAll('.dialog.new-bot button')].find((x) => x.textContent.trim() === 'Create')?.disabled ?? null) };
      if (out.open) await press('Cancel');
      return out;
    };
    // The add's answer is lost and the list cannot be read after it: nothing proves the id is not
    // listed, so the record is kept; the dialog says so in a true line, never "not made", and its
    // Create is off, so no second bot is made blind.
    await fresh(); ids0 = [...listed()];
    stub.dropPatch = 'barkbot.bots'; stub.failAfterPatch = ['GET barkbot.bots', 500];
    const blind = await viaDialog('Wyn'); stub.dropPatch = null; stub.failAfterPatch = null; stub.fail.clear();
    const kept = { blind, listed: listed(), dangling: dangling(), before: ids0 };
    check("Create's list add answer is lost and the list cannot be read after it: no record is deleted (no id is left without a record), and the dialog says Barkpark did not say whether the bot was made, never \"not made\", with Create off", kept.dangling.length === 0 && blind.line === UNSURE && blind.createOff === true, kept);
    // The add's answer is lost before Barkpark has applied it, and it lands after Create's re-read:
    // the re-read shows no id, but a lost answer is no answer, so the record is kept and the dialog says so.
    await fresh(); ids0 = [...listed()];
    stub.latePatch = { key: 'barkbot.bots', ms: 1500 };
    const late = await viaDialog('Xan'); await wait(2000); stub.latePatch = null;
    const landed = { late, listed: listed(), dangling: dangling(), before: ids0 };
    check("Create's list add answer is lost and the add lands after Create's re-read: no id is left without a record, and the dialog says Barkpark did not say whether the bot was made, with Create off", landed.dangling.length === 0 && landed.listed.length === ids0.length + 1 && late.line === UNSURE && late.createOff === true, landed);
    // A gateway answers the add 502: Barkpark may still be applying it, so it is read as no answer.
    // The record is kept (the control above, a 500, drops it), and the dialog says so with Create off.
    await fresh(); ids0 = [...listed()]; const keys0 = [...stub.prefs.keys()].filter((k) => k.startsWith('barkbot.bot.'));
    stub.fail.set('PATCH barkbot.bots', 502); const gate = await viaDialog('Yra'); stub.fail.clear();
    const kept502 = { gate, listed: listed(), dangling: dangling(), records: [...stub.prefs.keys()].filter((k) => k.startsWith('barkbot.bot.') && !keys0.includes(k)).map((k) => stub.prefs.get(k)?.name), before: ids0 };
    check("a gateway answers Create's list add 502: the record is kept, no id is left without a record, and the dialog says Barkpark did not say whether the bot was made, never \"not made\", with Create off", JSON.stringify(kept502.records) === JSON.stringify(['Yra']) && kept502.dangling.length === 0 && JSON.stringify(kept502.listed) === JSON.stringify(ids0) && gate.line === UNSURE && gate.createOff === true, kept502);
    // The page's own call to its server is lost after the stand-in made the bot (fetch rejects): the
    // bot may well be made, so the dialog says so, never "not made", and its Create is off.
    await fresh(); ids0 = [...listed()];
    await ev(() => { const real = window.fetch; window.fetch = async (u, init) => { const r = await real(u, init); if (window.__lose && typeof init?.body === 'string' && init.body.includes(window.__lose)) { window.__lose = null; throw new TypeError('Failed to fetch'); } return r; }; window.__lose = 'Zia'; });
    const own = await viaDialog('Zia');
    const ownMade = { own, listed: listed(), dangling: dangling(), records: [...stub.prefs].filter(([k, v]) => k.startsWith('barkbot.bot.') && v?.name === 'Zia').length, before: ids0 };
    check("the page's own call to Create is lost after the stand-in made the bot: the dialog says Barkpark did not say whether the bot was made, never \"not made\", with Create off", ownMade.records === 1 && ownMade.listed.length === ids0.length + 1 && ownMade.dangling.length === 0 && own.line === UNSURE && own.createOff === true, ownMade);
  }

  // ── A slow but working Barkpark: a rename is saved (task-80e76dcfeebc7a1a) ──
  if (want('inline:a-rename-on-a-slow-barkpark')) {
  console.log('Behaviour · a rename on a slow Barkpark (the live page, against the stand-in Barkpark)');
    // A rename reads the record, the computers and the conversation, then writes. Each read is bounded
    // on its own (8 s); only the write has the queue's 10 s bound (app/src/server/bots.ts WRITE_MS).
    const PAX = '8c9d0e1f-2a3b-4c4d-9e5f-6a7b8c9d0e1f', KEYX = `barkbot.bot.${PAX}`, SPAX = '00000000-0000-4000-8000-0000000002c1';
    const renameAt = async (ms, to) => {
      stub.hosts = host(true); stub.sessions = [session(SPAX)]; freshStore(); stub.prefs.set('barkbot.bots', { ids: [PAX] }); stub.prefs.set(KEYX, rec('Pax', HOST_ID, SPAX));
      await open(`${base}/?bot=${PAX}`); await until(async () => (await live()).header === 'Pax', 15000, "Pax's page").catch(() => {}); await wait(500);
      stub.slowReads = ms;
      const out = await Promise.race([ev(async ([id, name]) => { const t0 = performance.now(); const m = await import('/src/chat/api.ts'); return m.renameBot({ data: { id, name } }).then((v) => ({ v, ms: Math.round(performance.now() - t0) }), (e) => ({ e: String(e?.message ?? e), ms: Math.round(performance.now() - t0) })); }, [PAX, to]), wait(40000).then(() => 'still waiting after 40 s')]);
      stub.slowReads = 0;
      return { out, record: stub.prefs.get(KEYX) ?? null };
    };
    const quick = await renameAt(2000, 'Pax Two');
    check('control: every Barkpark read answers in 2 s: a rename of a bot with a conversation is saved', quick.out?.v?.name === 'Pax Two' && quick.record?.name === 'Pax Two' && quick.record?.session_id === SPAX, quick);
    const slow = await renameAt(3500, 'Pax Three');
    check('every Barkpark read answers in 3.5 s: a rename of a bot with a conversation is still saved, with no "did not answer" line', slow.out?.v?.name === 'Pax Three' && slow.record?.name === 'Pax Three' && slow.record?.session_id === SPAX, slow);
    // A page load reads the computers and the conversations at once, not one after the other.
    stub.hosts = host(true); stub.sessions = [session(SPAX)]; freshStore(); stub.prefs.set('barkbot.bots', { ids: [PAX] }); stub.prefs.set(KEYX, rec('Pax', HOST_ID, SPAX));
    stub.slowLists = 2000;
    const load = await Promise.race([ev(async (id) => { const t0 = performance.now(); const m = await import('/src/chat/api.ts'); return m.loadChat({ data: id }).then((v) => ({ bot: v.bot, host: v.host?.id ?? null, sessionId: v.sessionId, ms: Math.round(performance.now() - t0) }), (e) => ({ e: String(e?.message ?? e), ms: Math.round(performance.now() - t0) })); }, PAX), wait(20000).then(() => 'still waiting after 20 s')]);
    stub.slowLists = 0;
    check('with the stand-in holding the computers and the conversations reads 2 s each, the page loads in under 3.5 s', load?.bot === 'Pax' && load.host === HOST_ID && load.sessionId === SPAX && load.ms < 3500, load);
    stub.sessions = []; freshStore();
  }

  // ── The 50-bot cap counts bots that show (task-c95974b430641fe6) ──
  if (want('inline:the-50-bot-cap-and-ids-that-show-no-bot')) {
  console.log('Behaviour · the 50-bot cap and ids that show no bot (the live page, against the stand-in Barkpark)');
    const create = (name) => ev(async (n) => { const m = await import('/src/chat/api.ts'); return m.createBot({ data: { name: n } }).then((v) => ({ v }), (e) => ({ e: String(e?.message ?? e) })); }, name);
    const listed = () => stub.prefs.get('barkbot.bots')?.ids ?? [];
    const dangling = () => listed().filter((id) => !stub.prefs.has(`barkbot.bot.${id}`));
    const GONE_HOST = '00000000-0000-4000-8000-0000000000ff';
    stub.hosts = host(true); stub.sessions = []; freshStore(); await open(`${base}/`); await until(async () => (await live()).header === 'BarkBot', 15000, 'the page').catch(() => {}); await wait(500);
    // 45 bots that show, then 5 listed ids of `kind`: 'none' (no record), 'gone' (a record on a computer no longer enrolled), 'shown' (5 more that show).
    const fill = (kind) => {
      freshStore(); const all = [], extra = [];
      for (let i = 0; i < 45; i++) { const id = crypto.randomUUID(); all.push(id); stub.prefs.set(`barkbot.bot.${id}`, rec(`Shown ${i}`, HOST_ID, null)); }
      for (let i = 0; i < 5; i++) { const id = crypto.randomUUID(); all.push(id); extra.push(id); if (kind === 'gone') stub.prefs.set(`barkbot.bot.${id}`, rec(`Old ${i}`, GONE_HOST, null)); if (kind === 'shown') stub.prefs.set(`barkbot.bot.${id}`, rec(`More ${i}`, HOST_ID, null)); }
      stub.prefs.set('barkbot.bots', { ids: all }); return { all, extra };
    };
    // 45 that show and 5 ids with no record: the 5 are proven gone (their read answered "unset"), so they leave the list and the bot is made.
    let f = fill('none'); let w0 = stub.writes.length; let out = await create('Ada');
    const none = { out, listed: listed().length, dangling: dangling().length, kept45: f.all.slice(0, 45).every((id) => listed().includes(id)), removed: stub.writes.slice(w0).filter((w) => w.method === 'PATCH' && w.body.op === 'remove').map((w) => w.body.item) };
    check('45 bots that show and 5 listed ids with no record: Create makes the bot, the 5 ids leave the list (their reads answered "unset"), and the 45 stay', !!none.out.v?.id && listed().includes(none.out.v.id) && none.dangling === 0 && none.kept45 && none.listed === 46, none);
    // 45 that show and 5 records on a computer no longer enrolled: not proven gone, so nothing is removed; Create says plainly why it is not made, never "you have 50 bots".
    f = fill('gone'); w0 = stub.writes.length; out = await create('Bea');
    const gone = { out, writes: stub.writes.slice(w0).map((w) => `${w.method} ${w.key}`), same: JSON.stringify(listed()) === JSON.stringify(f.all) };
    check('45 bots that show and 5 listed bots on a computer no longer enrolled: nothing is written or removed, and Create says 45 show, never "you have 50 bots"', !!gone.out.e && !/you have 50 bots/.test(gone.out.e) && /\b45\b/.test(gone.out.e) && gone.writes.length === 0 && gone.same, gone);
    // 45 that show and 5 ids with no record whose reads fail: a failed read proves nothing, so nothing is removed, and Create says the bots could not all be read.
    f = fill('none'); for (const id of f.extra) stub.fail.set(`GET barkbot.bot.${id}`, 500);
    w0 = stub.writes.length; out = await create('Cy'); stub.fail.clear();
    const blind = { out, writes: stub.writes.slice(w0).map((w) => `${w.method} ${w.key}`), same: JSON.stringify(listed()) === JSON.stringify(f.all) };
    check('45 bots that show and 5 listed ids whose reads fail: nothing is removed or written, and Create says they could not be read, never "you have 50 bots"', !!blind.out.e && !/you have 50 bots/.test(blind.out.e) && /could not be read/.test(blind.out.e) && blind.writes.length === 0 && blind.same, blind);
    // Present records whose reads time out (8 s): a read that did not answer proves nothing, so no
    // id is removed and Create says they could not be read. (Mutant: a timeout counted as gone.)
    f = fill('shown'); for (const id of f.extra) stub.readAs.set(`barkbot.bot.${id}`, 'hang');
    w0 = stub.writes.length; out = await create('Dee'); stub.readAs.clear(); stub.hung.splice(0).forEach((r) => r.destroy());
    const hung = { out, writes: stub.writes.slice(w0).map((w) => `${w.method} ${w.key}`), same: JSON.stringify(listed()) === JSON.stringify(f.all) };
    check('45 bots that show and 5 present records whose reads time out: nothing is removed or written, and Create says they could not be read', !!hung.out.e && /could not be read/.test(hung.out.e) && hung.writes.length === 0 && hung.same, hung);
    // An answer counts as "unset" only for the key and dataset it was asked for: value:null under
    // another key or another dataset says nothing about this record, and a 200 {} is no answer.
    f = fill('shown'); f.extra.forEach((id, n) => stub.readAs.set(`barkbot.bot.${id}`, ['otherKey', 'otherKey', 'otherDataset', 'otherDataset', 'empty'][n]));
    w0 = stub.writes.length; out = await create('Eli'); stub.readAs.clear();
    const odd = { out, writes: stub.writes.slice(w0).map((w) => `${w.method} ${w.key}`), same: JSON.stringify(listed()) === JSON.stringify(f.all) };
    check('45 bots that show and 5 present records whose reads answer value:null for another key or dataset, or {}: nothing is removed or written, and Create says they could not be read', !!odd.out.e && /could not be read/.test(odd.out.e) && odd.writes.length === 0 && odd.same, odd);
    // 50 bots that all show: Create refuses with "you have 50 bots", reading each record once.
    f = fill('shown'); let r0 = stub.readKeys.length; out = await create('Fay');
    const reads = stub.readKeys.slice(r0).filter((k) => k.startsWith('barkbot.bot.'));
    check('50 bots that all show: Create says "you have 50 bots", and reads each record once (50 record reads, not 100)', /you have 50 bots/.test(out.e ?? '') && reads.length === 50 && new Set(reads).size === 50, { out, reads: reads.length });
    // 51 listed (two Creates at once at 49) and the first 50 all show: the line is "you have 50 bots", never that bots are hidden.
    f = fill('shown'); { const id = crypto.randomUUID(); stub.prefs.set(`barkbot.bot.${id}`, rec('One more', HOST_ID, null)); stub.prefs.set('barkbot.bots', { ids: [...f.all, id] }); }
    out = await create('Gus');
    check('51 listed and the first 50 all show: Create says "you have 50 bots", never that some do not show', /you have 50 bots/.test(out.e ?? '') && !/show:|do not show|only/.test(out.e ?? ''), { out });
    // A malformed record (no name) is not on a gone computer: the line says what is true of it.
    f = fill('shown'); for (const id of f.extra) stub.prefs.set(`barkbot.bot.${id}`, { host_id: HOST_ID, session_id: null, created_at: '2026-11-15T09:00:00Z' });
    w0 = stub.writes.length; out = await create('Hal');
    check('45 bots that show and 5 records that are not well formed: nothing is removed, and the line says 5 are not well formed, never that their computer is gone', !!out.e && /not well formed/.test(out.e) && !/no longer enrolled/.test(out.e) && stub.writes.length === w0, { out });
    stub.sessions = []; freshStore();
  }

  // ── An unsaved first conversation stays reachable; a taken-back pick's hold is over (task-f54c1a937d06f629) ──
  if (want('inline:an-unsaved-conversation-and-a-taken-back-pick')) {
  console.log('Behaviour · an unsaved conversation and a taken-back pick (the live page, against the stand-in Barkpark)');
    const NIA = '6a7b8c9d-0e1f-4a2b-9c3d-4e5f6a7b8c9d', OMI = '7b8c9d0e-1f2a-4b3c-8d4e-5f6a7b8c9d0e';
    const KEYN = `barkbot.bot.${NIA}`;
    // A failed voice read lasts through the first send. Change the other alert twice without
    // replacing the reload warning or its text, then visit a saved conversation and come back.
    const voiceKey = `barkbot.voice.${NIA}`, savedId = '00000000-0000-4000-8000-0000000007c3';
    const fixture = {
      hosts: host(true), sessions: [session(savedId)], rows: [], rowsBy: new Map(), fleet: 'idle', stateBy: new Map(),
      prefs: new Map([['barkbot.bots', { ids: [NIA, OMI] }], [KEYN, rec('Nia', HOST_ID, null)], [`barkbot.bot.${OMI}`, rec('Omi', HOST_ID, savedId)]]),
      fail: new Map([[`GET ${voiceKey}`, 502], [`PATCH ${KEYN}`, 500]]), afterTake: { status: 202, body: { accepted: true } },
      made: [], to: [], sent: [], keyed: [], idem: new Map(), opened: [], writes: [], bodies: [], readKeys: [],
      reads: 0, hostReads: 0, tokenReads: 0, fleetOpens: 0, shown: [], fullReads: [], rowReads: [], lastIds: [],
    };
    const prior = Object.fromEntries(Object.keys(fixture).map((k) => [k, stub[k]]));
    try {
      Object.assign(stub, fixture);
      const words = 'Nia with two notices', failure = 'This turn stopped early';
      const notices = (remember = false) => ev((remember, failure) => {
        const log = document.querySelector('.transcript'), box = document.querySelector('.convo .prompt');
        const alerts = [...log.querySelectorAll('.chat-error[role=alert]')].filter((p) => p.getClientRects().length && getComputedStyle(p).visibility === 'visible');
        const warning = 'This conversation was not saved to the bot, so a reload may not open it again.';
        const reload = alerts.filter((p) => p.textContent === warning);
        if (remember) window.__niaWarning = { line: reload[0], text: reload[0]?.firstChild };
        return {
          bot: log.dataset.botId, box: box?.dataset.bot, draft: box?.innerText.trim(), focused: box === document.activeElement,
          messages: [...log.querySelectorAll('.bubble-user:not([data-sending]) .bubble-text')].map((b) => b.textContent),
          voice: alerts.filter((p) => p.textContent.startsWith('Your voice settings could not be read, so the defaults are shown')).length,
          failed: alerts.some((p) => p.textContent.includes(failure)), reload: log.textContent.split(warning).length - 1,
          separate: reload.length === 1,
          same: reload.length === 1 && reload[0] === window.__niaWarning?.line && reload[0].firstChild === window.__niaWarning.text,
        };
      }, remember, failure);
      const here = (s, id) => s.bot === id && s.box === id;
      await open(`${base}/?bot=${NIA}`);
      await until(async () => here(await notices(), NIA) && stub.readKeys.includes(voiceKey), 15000, 'Nia with her voice read attempted');
      const initial = await notices();
      if (initial.voice !== 1 || initial.reload || initial.failed || initial.draft !== '' || initial.messages.length)
        throw new Error('Expected the voice warning alone on an empty Nia page');
      await ev(() => document.querySelector('.convo .prompt').focus());
      await page.send('Input.insertText', { text: words });
      const ready = await notices();
      if (!here(ready, NIA) || !ready.focused || ready.draft !== words || ready.voice !== 1 || ready.reload || ready.failed || ready.messages.length ||
          stub.prefs.get(KEYN)?.session_id !== null || stub.made.length || stub.to.length || stub.sent.length || stub.keyed.length || stub.writes.some((w) => w.key === KEYN))
        throw new Error('Nia must still have only the voice warning and the unsent draft before Enter');
      await key('Enter');
      await until(async () => stub.sent.length && (await notices()).messages.includes(words), 15000, 'the accepted message to Nia');
      const sid = stub.made[0], both = await notices(true);
      if (!sid || stub.made.length !== 1 || stub.to.length !== 1 || stub.to[0] !== sid || stub.sent.length !== 1 || stub.sent[0].content !== words ||
          !stub.writes.some((w) => w.key === KEYN && w.method === 'PATCH' && w.body.field === 'session_id' && w.body.item === sid && w.failed) ||
          stub.prefs.get(KEYN)?.session_id !== null || !here(both, NIA) || both.failed || both.voice !== 1)
        throw new Error('Expected one accepted message, a failed record update and the original voice warning');
      check('Nia shows one reload warning beside the voice warning before leaving', both.reload === 1 && both.separate, both);
      say('turn_started'); say('turn_failed', { error: failure });
      await until(async () => (await notices()).failed, 15000, 'the new turn failure');
      const stopped = await notices();
      check('the failure replaces only the voice line, leaving the very same reload warning', stopped.failed && !stopped.voice && stopped.reload === 1 && stopped.same, stopped);
      say('turn_started'); say('turn_completed');
      await until(async () => { const s = await notices(); return !s.failed && s.voice === 1; }, 15000, 'the voice line back after the failure');
      const resumed = await notices();
      check('the reload warning stays in place when the voice line comes back', resumed.reload === 1 && resumed.same, resumed);
      const visit = async (from, name, id, session) => {
        const before = await notices(), at = stub.opened.length;
        if (!here(before, from) || await onBot() !== from || !await tileOf(name) || before.failed ||
            (from === NIA ? before.voice !== 1 : before.voice || before.reload)) throw new Error('Wrong page before picking ' + name);
        await clickTile(name);
        await until(async () => stub.opened.slice(at).includes(session) && await onBot() === id && here(await notices(), id), 15000, name + ' with the expected conversation');
        return notices();
      };
      const saved = await visit(NIA, 'Omi', OMI, savedId);
      check('control: Omi opens her saved conversation without either of Nia’s warnings', !saved.reload && !saved.voice, saved);
      const returned = await visit(OMI, 'Nia', NIA, sid);
      check('back on Nia both warnings belong to her unsaved conversation', returned.reload === 1 && returned.separate && returned.voice === 1, returned);
    } finally {
      try {
        await ev(() => { delete window.__niaWarning; });
        await open(`${base}/gate/oracle-turn-1040`);
      } finally { Object.assign(stub, prior); }
    }
    const twoBots = async () => {
      stub.hosts = host(true); stub.sessions = []; freshStore(); stub.prefs.set('barkbot.bots', { ids: [NIA, OMI] });
      stub.prefs.set(KEYN, rec('Nia', HOST_ID, null)); stub.prefs.set(`barkbot.bot.${OMI}`, rec('Omi', HOST_ID, null));
      await open(`${base}/?bot=${NIA}`); await until(async () => (await live()).header === 'Nia', 15000, "Nia's page").catch(() => {}); await wait(500);
    };
    const onPage = (n) => until(async () => (await live()).header === n, 15000, `${n}'s page`).catch(() => {});
    // Nia's first conversation cannot be saved to her record; the person goes to Omi and back.
    await twoBots(); stub.fail.set(`PATCH ${KEYN}`, 500);
    const m0 = stub.made.length, t0 = stub.to.length;
    await typeSend('hello nia');
    await until(() => stub.to.length > t0, 8000, "Nia's message").catch(() => {}); await wait(800);
    stub.fail.clear();
    const made = stub.made.slice(m0);
    const lineThen = await ev(() => document.querySelector('.chat-error')?.textContent ?? null);
    await clickTile('Omi'); await onPage('Omi'); await wait(500);
    stub.opened = []; await clickTile('Nia'); await onPage('Nia'); await wait(1500);
    const reopened = [...stub.opened];
    const m1 = stub.made.length, t1 = stub.to.length;
    await typeSend('back again');
    await until(() => stub.to.length > t1, 8000, "Nia's next message").catch(() => {}); await wait(800);
    const back = { made, lineThen, reopened, header: (await live()).header, nextTo: stub.to.slice(t1), newMade: stub.made.length - m1, record: stub.prefs.get(KEYN) ?? null };
    check("a first conversation not saved to Nia, then Omi picked and Nia again: her page opens that conversation, and the next message goes there with no new one (the line said only that a reload may not open it)", made.length === 1 && /reload may not open it/.test(back.lineThen ?? '') && back.header === 'Nia' && back.reopened.includes(made[0]) && JSON.stringify(back.nextTo) === JSON.stringify(made) && back.newMade === 0 && back.record?.session_id === null, back);
    await clearPrompt();
    // A held pick taken back stops its hold: picking Omi again later waits a fresh 6 s (PICK_HOLD_MS).
    // The header shows the picked name at once while a pick is held; the pick has gone when ?bot= is Omi's.
    await twoBots(); stub.deafNew = true; const s2 = stub.sent.length, m2 = stub.made.length;
    await typeSend('hello again nia');
    await until(() => stub.deaf.size > 0, 8000, "Nia's conversation").catch(() => {}); await wait(300);
    await clickTile('Omi'); await wait(800);
    const heldFirst = { bot: await onBot(), made: stub.made.length - m2, sent: stub.sent.slice(s2).map((m) => m.content) };
    await wait(1600);
    await clickTile('Nia'); await wait(300);
    const stayed = { header: (await live()).header, bot: await onBot() };
    const repickAt = Date.now(); await clickTile('Omi');
    await until(async () => (await onBot()) === OMI, 15000, "Omi's page after the re-pick").catch(() => {});
    const hold = { heldFirst, stayed, bot: await onBot(), ms: Date.now() - repickAt };
    stub.deafNew = false; stub.deaf.clear();
    check('a held pick taken back, then the same bot picked again: the new pick waits a fresh hold of about 6 s, not what was left of the first (control: the first pick was held, and taking it back kept the page)', hold.heldFirst.bot === NIA && hold.heldFirst.made === 1 && hold.heldFirst.sent.length === 0 && hold.stayed.header === 'Nia' && hold.stayed.bot === NIA && hold.bot === OMI && hold.ms >= 5500 && hold.ms < 9000, hold);
    // Only the bot's own unsaved conversation reopens, never another bot's, and a conversation
    // another tab saved to the record wins over it (from the review of #76, its probes P1 and P2).
    const PAX = '8c9d0e1f-2a3b-4c4d-9e5f-6a7b8c9d0e1f', SPAX = '00000000-0000-4000-8000-0000000007a1', S2 = '00000000-0000-4000-8000-0000000007b2';
    const NM = { [NIA]: 'Nia', [OMI]: 'Omi', [PAX]: 'Pax' };
    const threeBots = async () => {
      stub.hosts = host(true); stub.sessions = [session(SPAX)]; freshStore(); stub.prefs.set('barkbot.bots', { ids: [NIA, OMI, PAX] });
      stub.prefs.set(KEYN, rec('Nia', HOST_ID, null)); stub.prefs.set(`barkbot.bot.${OMI}`, rec('Omi', HOST_ID, null)); stub.prefs.set(`barkbot.bot.${PAX}`, rec('Pax', HOST_ID, SPAX));
      await open(`${base}/?bot=${NIA}`); await onPage('Nia'); await wait(600);
    };
    const go = async (n) => { stub.opened = []; await clickTile(n); await until(async () => (await live()).header === n && NM[await onBot()] === n, 15000, `${n}'s page`).catch(() => {}); await wait(1500); return { bot: NM[await onBot()], opened: [...stub.opened] }; };
    const sendTo = async (w) => { const t = stub.to.length, m = stub.made.length; await typeSend(w); await until(() => stub.to.length > t, 9000, w).catch(() => {}); await wait(700); return { to: stub.to.slice(t), made: stub.made.slice(m) }; };
    await threeBots();
    stub.fail.set(`PATCH ${KEYN}`, 500); const n1 = await sendTo('n1 hello'); stub.fail.clear();
    const omiEmpty = await go('Omi');
    stub.fail.set(`PATCH barkbot.bot.${OMI}`, 500); const o1 = await sendTo('o1 hello'); stub.fail.clear();
    const pax = await go('Pax');
    const niaBack = await go('Nia'); const n2 = await sendTo('n2 again');
    const omiBack = await go('Omi'); const o2 = await sendTo('o2 again');
    const own = { n1, omiEmpty, o1, pax, niaBack, n2, omiBack, o2 };
    const one = (x) => x.made.length === 1;
    check("each bot reopens only its own unsaved conversation: Omi's page opens none of Nia's; Pax opens its saved one; back on Nia and on Omi, each next message goes to its own", one(n1) && one(o1) && n1.made[0] !== o1.made[0]
      && !omiEmpty.opened.includes(n1.made[0]) && pax.opened.includes(SPAX) && !pax.opened.includes(n1.made[0]) && !pax.opened.includes(o1.made[0])
      && niaBack.opened.includes(n1.made[0]) && JSON.stringify(n2.to) === JSON.stringify(n1.made) && n2.made.length === 0
      && omiBack.opened.includes(o1.made[0]) && JSON.stringify(o2.to) === JSON.stringify(o1.made) && o2.made.length === 0, own);
    await clearPrompt();
    await threeBots();
    stub.fail.set(`PATCH ${KEYN}`, 500); const s1 = await sendTo('p2 first'); stub.fail.clear();
    stub.sessions.push(session(S2)); stub.prefs.set(KEYN, rec('Nia', HOST_ID, S2)); // another tab saved S2 to Nia
    await go('Omi'); const niaAgain = await go('Nia'); const toS2 = await sendTo('p2 to the saved one');
    const theirs = { s1: s1.made, niaAgain, toS2 };
    check("another tab saved a conversation to Nia after her unsaved one: back on Nia, the saved one is open and the next message goes to it, not to the unsaved one", one(s1) && niaAgain.opened.at(-1) === S2 && JSON.stringify(toS2.to) === JSON.stringify([S2]) && toS2.made.length === 0, theirs);
    await clearPrompt();
    // A held pick taken back because the first conversation could not be saved (#75) stops its hold too.
    await twoBots(); stub.deafNew = true; stub.fail.set(`PATCH ${KEYN}`, 500); stub.createDelay = 700;
    await typeSend('kept or not'); await wait(150);
    const firstAt = Date.now(); await clickTile('Omi');
    await until(() => stub.made.length > 0 && stub.deaf.size > 0, 8000, "Nia's conversation").catch(() => {}); await wait(800);
    stub.createDelay = 0; stub.fail.clear();
    const back2 = { bot: await onBot(), line: await ev(() => document.querySelector('.chat-error')?.textContent ?? null) };
    await wait(Math.max(0, 2500 - (Date.now() - firstAt)));
    const againAt = Date.now(); await clickTile('Omi');
    await until(async () => (await onBot()) === OMI, 15000, "Omi's page after the re-pick").catch(() => {});
    const kept2 = { back2, bot: await onBot(), ms: Date.now() - againAt };
    stub.deafNew = false; stub.deaf.clear();
    check("a held pick taken back because the first conversation could not be saved, then Omi picked again: the new pick waits a fresh hold of about 6 s (control: the pick was taken back, with the line)", kept2.back2.bot === NIA && /not saved to the bot/.test(kept2.back2.line ?? '') && kept2.bot === OMI && kept2.ms >= 5500 && kept2.ms < 9000, kept2);
    await clearPrompt(); stub.sessions = []; freshStore();

    // The first visit gives back the words. The next visit reads an empty record.
    // Hold the opening at the browser so no server write deadline races the three picks.
    for (const pending of [true, false]) {
      const draft = pending ? 'hello while opening' : 'hello after saving';
      const fixture = { hosts: host(true), sessions: [], prefs: new Map(), rows: [], rowsBy: new Map(), fleet: 'idle',
        made: [], bodies: [], sent: [], to: [], keyed: [], opened: [], writes: [], idem: new Map() };
      const before = Object.fromEntries(Object.keys(fixture).map((k) => [k, stub[k]]));
      const here = (id) => ev((id) => new URLSearchParams(location.search).get('bot') === id
        && document.querySelector('.transcript')?.dataset.botId === id && document.querySelector('.convo .prompt')?.dataset.bot === id, id);
      const bubbles = () => ev(() => [...document.querySelectorAll('.transcript .bubble-user .bubble-text')].map((x) => x.textContent.trim()));
      const pick = async (from, to, name = NM[to]) => {
        if (from === to || !await here(from) || !await ev((id) => !!document.querySelector(`.rail-list [data-bot="${id}"] .rail-tile`), to)) throw new Error('Missing starting page or tile for ' + name);
        await ev((id) => document.querySelector(`.rail-list [data-bot="${id}"] .rail-tile`).click(), to);
        await until(async () => await here(to) && (await live()).header === name, 15000, name + ' with its own transcript and box');
      };
      const enter = async (text = draft, prior = 0) => {
        await ev(() => document.querySelector('.convo .prompt').focus());
        if (!await here(NIA) || await promptText() !== text || (await bubbles()).length || stub.keyed.length !== prior || stub.sent.length !== prior || stub.to.length !== prior
          || !await ev(() => document.activeElement === document.querySelector('.convo .prompt'))) throw new Error('Nia needs just the unsent draft before Enter');
        await key('Enter');
      };
      try {
        Object.assign(stub, fixture);
        stub.prefs.set('barkbot.bots', { ids: [NIA, OMI, PAX] });
        for (const id of [NIA, OMI, PAX]) stub.prefs.set(`barkbot.bot.${id}`, rec(NM[id], HOST_ID, null));
        await open(`${base}/?bot=${NIA}`);
        await until(() => here(NIA), 15000, 'Nia before the first message');
        if (await promptText() || await refusedLine() || stub.made.length || stub.opened.length) throw new Error('Nia must start empty');
        await ev(() => document.querySelector('.convo .prompt').focus());
        await insertText(draft);
        await ev(([bot, host]) => {
          const real = { fetch, setTimeout, clearTimeout };
          const gate = window.__firstVisit = { real, calls: 0, answered: false };
          const ready = new Promise((resolve) => { gate.release = resolve; });
          // Advance just the held pick. Clearing the first opening's deadline tells us
          // its answer ran in Home, even on the old page where no stream then opens.
          window.setTimeout = (fn, ms, ...args) => {
            const timer = real.setTimeout.call(window, fn, ms === 6000 ? 0 : ms, ...args);
            if (ms === 30000 && !gate.calls) gate.timer = timer;
            return timer;
          };
          window.clearTimeout = (timer) => {
            if (gate.timer !== undefined && timer === gate.timer) gate.answered = true;
            real.clearTimeout.call(window, timer);
          };
          window.fetch = async (url, init) => {
            if (typeof init?.body === 'string' && init.body.includes(bot) && init.body.includes(host)) {
              gate.calls++;
              await ready;
            }
            return real.fetch.call(window, url, init);
          };
        }, [NIA, HOST_ID]);
        await enter();
        await until(async () => await ev(() => window.__firstVisit.calls === 1 && !!window.__firstVisit.timer) && !await promptText() && (await bubbles())[0] === draft, 10000, 'the parked first message');
        await pick(NIA, OMI);
        if (await promptText() || (await bubbles()).length) throw new Error('Nia’s words reached Omi');
        await pick(OMI, PAX);
        if (await promptText() || (await bubbles()).length) throw new Error('Nia’s words reached Pax');
        // A new name proves the refresh, beyond any cached page, has already landed.
        stub.prefs.get(KEYN).name = 'Nia Back';
        await pick(PAX, NIA, 'Nia Back');
        await until(async () => await promptText() === draft && /not sent/.test(await refusedLine()), 10000, 'the first words back with their reason');
        if (stub.prefs.get(KEYN).session_id !== null || stub.made.length || stub.opened.length || await ev(() => window.__firstVisit.answered)) throw new Error('The opening must still be held');
        check('control: the first message is back on Nia alone before the save and before retry',
          !stub.keyed.length && !stub.sent.length && !stub.to.length && !(await bubbles()).length && await promptText() === draft, { draft, posts: stub.keyed });
        if (pending) {
          await enter();
          await until(async () => !await promptText() && (await bubbles())[0] === draft, 8000, 'the retry parked before release');
        }
        await ev(() => window.__firstVisit.release());
        await until(() => !!stub.prefs.get(KEYN).session_id && ev(() => window.__firstVisit.answered), 15000, 'the first save and its answer on the page');
        const saved = stub.prefs.get(KEYN).session_id;
        if (!pending) {
          if (stub.made.length !== 1 || stub.made[0] !== saved || !await refusedLine()) throw new Error('Expected one save and the returned words before retry');
          await enter();
        }
        await until(() => stub.sent.length > 0 && ev(() => window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
          && !!document.querySelector('.transcript .bubble-user:not([data-sending])')), 15000, 'the retry accepted and answered');
        const warning = /not saved to the bot/.test(await words());
        // Replay only what the stand-in actually received, in the conversation it went to.
        stub.rowsBy.set(stub.to[0], [{ seq: 1, role: 'user', source_markdown: stub.sent[0].content }]);
        await pick(NIA, OMI);
        if ((await bubbles()).length || await promptText()) throw new Error('Omi must have neither the message nor its draft');
        const streams = stub.opened.length;
        stub.prefs.get(KEYN).name = 'Nia Again';
        await pick(OMI, NIA, 'Nia Again');
        await until(async () => stub.opened.slice(streams).includes(saved) && (stub.to[0] !== saved || (await bubbles()).includes(draft)), 15000, 'the saved stream and its posted words');
        const seen = await bubbles(), post = stub.keyed[0];
        check((pending ? 'control: retry during opening' : 'retry after the late save') + ' uses one conversation and the message is still there on return',
          stub.made.length === 1 && stub.made[0] === saved && stub.prefs.get(KEYN).session_id === saved && stub.keyed.length === 1 && post.to === saved && post.content === draft
          && stub.sent.length === 1 && stub.to.length === 1 && stub.to[0] === saved && stub.sent[0].content === draft && !warning && seen.length === 1 && seen[0] === draft && !await promptText(),
          { saved, made: stub.made, posts: stub.keyed, warning, seen });
        if (pending) {
          // A later read can also say there is no longer a conversation.
          await pick(NIA, OMI);
          stub.sessions.find((s) => s.id === saved).archived_at = new Date().toISOString();
          stub.prefs.get(KEYN).name = 'Nia Fresh';
          await pick(OMI, NIA, 'Nia Fresh');
          await until(async () => !(await bubbles()).length && !await promptText(), 10000, 'the archived conversation to leave');
          if (stub.made.length !== 1 || await refusedLine()) throw new Error('Expected a clean box before starting again');
          await ev(() => document.querySelector('.convo .prompt').focus());
          await insertText('a new conversation');
          await enter('a new conversation', 1);
          await until(() => stub.sent.length > 1 && ev(() => window.dispatchEvent(new Event('beforeunload', { cancelable: true }))), 15000, 'a new message after archiving');
          const fresh = stub.prefs.get(KEYN).session_id;
          check('control: after a later read sees the archive, Enter starts and saves a fresh conversation',
            !!fresh && fresh !== saved && stub.made.length === 2 && stub.made[1] === fresh && stub.keyed.length === 2 && stub.to.length === 2
            && stub.to[1] === fresh && stub.sent.length === 2 && stub.sent[1].content === 'a new conversation', { saved, fresh, posts: stub.keyed });
        }
      } finally {
        try {
          await ev(() => {
            const gate = window.__firstVisit;
            if (gate) { Object.assign(window, gate.real); gate.release(); delete window.__firstVisit; }
          });
        } finally { Object.assign(stub, before); }
      }
    }
  }

  // ── A first message whose conversation does not open, with no pick (task-252c44a41576121a) ──
  if (want('inline:a-first-message-whose-conversation-does-not-open')) {
  console.log('Behaviour · a first message whose conversation does not open (the live page, against the stand-in Barkpark)');
    const DOT = 'ad0e1f2a-3b4c-4d5e-8f6a-7b8c9d0e1f3b', EVE = 'be1f2a3b-4c5d-4e6f-9a7b-8c9d0e1f2a4c';
    const fresh = async (id, n) => {
      stub.hosts = host(true); stub.sessions = []; freshStore(); stub.prefs.set('barkbot.bots', { ids: [id] }); stub.prefs.set(`barkbot.bot.${id}`, rec(n, HOST_ID, null));
      await open(`${base}/?bot=${id}`); await until(async () => (await live()).header === n, 15000, `${n}'s page`).catch(() => {}); await wait(500);
    };
    const enter = async () => { await ev(() => document.querySelector('.prompt').focus()); await key('Enter'); };
    // Its conversation is made but its stream never opens (Barkpark refuses it).
    await fresh(DOT, 'Dot');
    stub.deafNew = true; let s0 = stub.sent.length; let t0 = Date.now();
    await typeSend('hello dot');
    await until(async () => (await promptText()) === 'hello dot', 18000, "Dot's words back").catch(() => {});
    const dot = { after: Date.now() - t0, prompt: await promptText(), line: await refusedLine() };
    await wait(3000);
    dot.sent = stub.sent.slice(s0).map((m) => m.content);
    stub.deafNew = false; stub.deaf.clear(); await clearPrompt();
    check("a first message whose conversation never opens, with no pick: within 12 s its words are back in the box with the not-sent line, and it is not sent later", dot.prompt === 'hello dot' && /was not sent/.test(dot.line ?? '') && dot.after <= 12000 && dot.sent.length === 0, dot);
    // Barkpark does not answer the request that opens the conversation (held 20 s): it is given up
    // on, so the next Enter opens a conversation and sends the words once.
    await fresh(EVE, 'Eve');
    stub.createDelay = 20000; s0 = stub.sent.length; t0 = Date.now();
    await typeSend('hello eve');
    await until(async () => (await promptText()) === 'hello eve', 18000, "Eve's words back").catch(() => {});
    const eve = { after: Date.now() - t0, prompt: await promptText(), line: await refusedLine() };
    stub.createDelay = 0;
    await enter();
    await until(() => stub.sent.length > s0, 8000, "Eve's message").catch(() => {}); await wait(500);
    eve.sent = stub.sent.slice(s0).map((m) => m.content); eve.at = Date.now() - t0;
    await clearPrompt();
    check("a first message whose conversation Barkpark does not open: its words come back with the not-sent line, and Enter then sends them once", eve.prompt === 'hello eve' && /not sent/.test(eve.line ?? '') && eve.after <= 12000 && JSON.stringify(eve.sent) === JSON.stringify(['hello eve']) && eve.at < 20000, eve);
    // Barkpark answers the request in time (7 s) but saving the conversation to the bot is slow (its
    // reads and writes held): the wait is still bounded from Enter, not from when that is done.
    const FAY = 'cf2a3b4c-5d6e-4f7a-8b8c-9d0e1f2a3b5d';
    await fresh(FAY, 'Fay');
    stub.createDelay = 7000; s0 = stub.sent.length; t0 = Date.now();
    await typeSend('hello fay'); stub.readDelay = 5000;
    await until(async () => (await promptText()) === 'hello fay', 25000, "Fay's words back").catch(() => {});
    const fay = { after: Date.now() - t0, prompt: await promptText(), line: await refusedLine() };
    stub.createDelay = 0; stub.readDelay = 0; await wait(8000);
    fay.sent = stub.sent.slice(s0).map((m) => m.content);
    await clearPrompt();
    check("a first message whose conversation is slow to be saved to the bot: within 12.5 s of Enter its words are back with the not-sent line, and it is not sent later", fay.prompt === 'hello fay' && /was not sent/.test(fay.line ?? '') && fay.after <= 12500 && fay.sent.length === 0, fay);
    // The same slow save (request 6 s, the save's reads held 2.5 s and its write 6 s): the words come
    // back at 10 s while it is still out, and Enter at once sends them, once, to the conversation
    // that then opens; the box is not dead while it opens.
    const GUS = 'd03b4c5d-6e7f-4a8b-9c9d-0e1f2a3b4c6e';
    await fresh(GUS, 'Gus');
    stub.createDelay = 6000; s0 = stub.sent.length; const g0 = stub.to.length, gm0 = stub.made.length; t0 = Date.now();
    await typeSend('hello gus'); stub.readDelay = 2500;
    await until(async () => (await promptText()) === 'hello gus', 14000, "Gus's words back").catch(() => {});
    const gus = { back: Date.now() - t0, line: await refusedLine() };
    await enter();
    await until(() => stub.sent.length > s0, 15000, "Gus's message").catch(() => {});
    gus.at = Date.now() - t0; stub.createDelay = 0; stub.readDelay = 0; await wait(3000);
    Object.assign(gus, { sent: stub.sent.slice(s0).map((m) => m.content), to: stub.to.slice(g0), made: stub.made.slice(gm0), prompt: await promptText() });
    await clearPrompt();
    check("a slow save still out when the words come back: Enter at once sends them once, to the conversation that opens", gus.back <= 12000 && /not sent/.test(gus.line ?? '') && JSON.stringify(gus.sent) === JSON.stringify(['hello gus']) && gus.made.length === 1 && JSON.stringify(gus.to) === JSON.stringify(gus.made) && gus.prompt === '', gus);
    stub.sessions = []; freshStore(); stub.sent = []; stub.to = []; stub.made = []; stub.refused = [];
  }

  // ── A send with no answer keeps its words, even when more was typed meanwhile (task-9fd77d2bc8f276e9) ──
  if (want('inline:words-typed-while-a-send-is-on-its-way')) {
  console.log('Behaviour · words typed while a send is on its way (the live page, against the stand-in Barkpark)');
    const SQ = '00000000-0000-4000-8000-0000000002d1';
    // The Main Bot's open conversation; Barkpark takes the message and gives no answer until let go (503).
    const heldThenUnsure = async (words, typedMeanwhile) => {
      stub.hosts = host(true); stub.sessions = [session(SQ)]; freshStore(); stub.opened = [];
      await open(`${base}/`); await until(() => stub.opened.includes(SQ), 15000, "the Main Bot's conversation to open").catch(() => {}); await wait(800);
      await clearPrompt();
      const h0 = stub.heldSends.length; stub.holdSend = true;
      await typeSend(words);
      await until(() => stub.heldSends.length > h0, 8000, 'the message on its way').catch(() => {}); await wait(200);
      if (typedMeanwhile) { await ev(() => document.querySelector('.prompt').focus()); await page.send('Input.insertText', { text: typedMeanwhile }); await wait(200); }
      stub.holdSend = false; stub.heldSends.splice(0).forEach((answer) => answer());
      await until(async () => !!(await refusedLine()), 8000, 'the line').catch(() => {}); await wait(500);
      const out = { prompt: await ev(() => document.querySelector('.prompt')?.innerText ?? ''), line: await refusedLine() };
      await clearPrompt(); return out;
    };
    const lines = (t) => t.split('\n').map((x) => x.trim()).filter(Boolean);
    const alone = await heldThenUnsure('first words', null);
    check('control: a send with no answer and nothing typed meanwhile: the box holds its words and the line says it may have been sent', JSON.stringify(lines(alone.prompt)) === JSON.stringify(['first words']) && /may have been sent/.test(alone.line ?? ''), alone);
    const both = await heldThenUnsure('first words', 'second');
    check('a send with no answer while more was typed: the box holds its words first, then what was typed meanwhile, and the line says it may have been sent', JSON.stringify(lines(both.prompt)) === JSON.stringify(['first words', 'second']) && /may have been sent/.test(both.line ?? ''), both);
    // A send that goes while more was typed: only the typing stays in the box, with no line.
    {
      stub.hosts = host(true); stub.sessions = [session(SQ)]; freshStore(); stub.opened = [];
      await open(`${base}/`); await until(() => stub.opened.includes(SQ), 15000, "the Main Bot's conversation to open").catch(() => {}); await wait(800);
      await clearPrompt();
      const h0 = stub.heldSends.length, s0 = stub.sent.length; stub.holdSend = true;
      await typeSend('it goes'); await until(() => stub.heldSends.length > h0, 8000, 'the message on its way').catch(() => {}); await wait(200);
      await ev(() => document.querySelector('.prompt').focus()); await page.send('Input.insertText', { text: 'still typing' }); await wait(200);
      stub.holdSend = false; stub.heldSends.splice(h0).forEach((answer) => answer(true));
      await until(() => stub.sent.length > s0, 8000, 'the message to go').catch(() => {}); await wait(1000);
      const went = { prompt: lines(await ev(() => document.querySelector('.prompt')?.innerText ?? '')), line: await refusedLine(), sent: stub.sent.slice(s0).map((m) => m.content) };
      await clearPrompt();
      check('a send that goes while more was typed: the box holds only what was typed meanwhile, and no line', JSON.stringify(went.sent) === JSON.stringify(['it goes']) && JSON.stringify(went.prompt) === JSON.stringify(['still typing']) && went.line === null, went);
    }
    // A picture attached while a send with a picture is on its way: both come back unsent, the sent
    // one first, each once, with the words.
    {
      const names = [`unsent-a-${CHROME_PORT}.png`, `unsent-b-${CHROME_PORT}.png`], words = 'with a picture';
      const [picA, picB] = names.map((name) => path('.cache', name));
      const pickPic = async (file) => { await page.send('DOM.enable'); const { root: r } = await page.send('DOM.getDocument'); const { nodeId: n } = await page.send('DOM.querySelector', { nodeId: r.nodeId, selector: '.composer-wrap input[type=file]' }); await page.send('DOM.setFileInputFiles', { nodeId: n, files: [file] }); };
      const chips = () => ev(() => [...document.querySelectorAll('.composer-attachments [role=listitem]:not([data-read=reading])')].map((x) => x.getAttribute('aria-label')));
      const bubbles = () => ev((text) => [...document.querySelectorAll('.bubble-user')].filter((b) => b.querySelector('.bubble-text')?.textContent.trim() === text).map((b) => ({
        sending: b.hasAttribute('data-sending'),
        tiles: b.closest('.turn')?.previousElementSibling?.querySelectorAll('.picture-tiles .tile').length,
      })), words);
      const oneChip = async (name) => JSON.stringify(await chips()) === JSON.stringify([name]);
      const h0 = stub.heldSends.length, holding = stub.holdSend;
      const release = () => { stub.holdSend = holding; stub.heldSends.splice(h0).forEach((answer) => answer()); };
      stub.hosts = host(true); stub.sessions = [session(SQ)]; freshStore(); stub.opened = [];
      try {
        writeFileSync(picA, PNG); writeFileSync(picB, PNG);
        await open(`${base}/`); await until(() => stub.opened.includes(SQ), 15000, "the Main Bot's conversation to open");
        await clearPrompt();
        if (holding || h0 || (await chips()).length || (await bubbles()).length || await refusedLine() || await promptText()) throw new Error('expected an empty box and no earlier send');
        await pickPic(picA); await until(() => oneChip(names[0]), 5000, 'the first chip');
        stub.holdSend = true;
        await ev(() => document.querySelector('.prompt').focus()); await page.send('Input.insertText', { text: words });
        if (await promptText() !== words || !await oneChip(names[0]) || stub.heldSends.length !== h0 || (await bubbles()).length) throw new Error('expected the words and the first picture before Enter');
        await key('Enter');
        await until(async () => stub.heldSends.length === h0 + 1 && !(await chips()).length && !(await promptText()) && (await bubbles())[0]?.sending, 8000, 'the first message on its way and the box empty');
        const between = await chips();
        await pickPic(picB); await until(() => oneChip(names[1]), 5000, 'only the second chip');
        if (await refusedLine() || stub.heldSends.length !== h0 + 1) throw new Error('expected the first send still held, with no refusal');
        release();
        await until(async () => !!(await refusedLine()) && (await chips()).length === 2 && !(await bubbles()).length, 8000, 'the first bubble gone and both pictures back with the line');
        const pics = { between, chips: await chips(), prompt: lines(await ev(() => document.querySelector('.prompt')?.innerText ?? '')) };
        const back = pics.between.length === 0 && JSON.stringify(pics.chips) === JSON.stringify(names) && JSON.stringify(pics.prompt) === JSON.stringify([words]);
        check('a picture attached while a send with a picture is on its way, both unsent: the box holds the sent picture, then the new one, each once, and the words', back, pics);
        // The two are the same bytes, so one id to Barkpark, which refuses a message that names an id twice.
        await ev(() => document.querySelector('.prompt').focus());
        if (!back || stub.heldSends.length !== h0 || (await bubbles()).length || !await ev(() => !document.querySelector('.bubble-user[data-sending]'))) throw new Error('expected both pictures back and no earlier bubble before Enter');
        const s1 = stub.sent.length, r1 = stub.refused.length;
        await key('Enter');
        await until(() => stub.sent.length > s1 || stub.refused.length > r1, 15000, 'Barkpark to be given the message');
        await until(async () => {
          if (stub.refused.length > r1) return true; // Report the refusal below.
          const now = await bubbles();
          return now.length === 1 && !now[0].sending && now[0].tiles === 1 && await ev(() => !document.querySelector('.bubble-user[data-sending]'));
        }, 15000, 'one new finished bubble with the words and one picture');
        const alike = { sent: stub.sent.slice(s1).map((m) => [m.content, m.attachments]), refused: stub.refused.slice(r1) };
        check('a message that holds one picture twice, as two came back together, goes with that picture once (Barkpark refused it at every try before)', JSON.stringify(alike) === JSON.stringify({ sent: [[words, [{ id: createHash('sha256').update(PNG).digest('hex'), name: names[0] }]]], refused: [] }), alike);
      } finally {
        release();
        rmSync(picA, { force: true }); rmSync(picB, { force: true });
        stub.sessions = []; freshStore();
        await clearPrompt();
      }
    }
  }

  // ── A send carries an Idempotency-Key kept with its words (task-188ff036d1c39132) ──
  if (want('inline:a-send-that-is-safe-to-send-again')) {
  console.log('Behaviour · a send that is safe to send again (the live page, against the stand-in Barkpark)');
    const enter = async () => { await ev(() => document.querySelector('.prompt').focus()); await key('Enter'); };
    const userBubbles = (t) => ev((t) => [...document.querySelectorAll('.bubble-user .bubble-text')].filter((b) => b.textContent.trim() === t).length, t);
    const openOn = async (sid) => {
      stub.hosts = host(true); stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(sid)]; stub.failShow.clear(); stub.opened = [];
      await open(`${base}/`); await until(() => stub.opened.includes(sid), 15000, 'the conversation to open').catch(() => {}); await wait(800);
    };
    // Sent, its answer lost (the socket drops after Barkpark took it), then the words come back.
    const lostOnce = async (words) => {
      const s0 = stub.sent.length; stub.dropAnswer = true; await typeSend(words);
      await until(() => stub.sent.length > s0, 8000, 'the message to reach the stand-in').catch(() => {});
      await until(async () => (await promptText()) !== '', 5000, 'the words back').catch(() => {}); await wait(500);
      stub.dropAnswer = false;
      return { prompt: await promptText(), line: await refusedLine() };
    };
    const SAFE = /may have been sent, but sending it again is safe/;
    const LOOK = /may have been sent: look in the conversation/;

    // 1. The answer is lost; Enter again with the words unchanged: the same key, one turn, shown once.
    await openOn('00000000-0000-4000-8000-0000000002a1');
    let k0 = stub.keyed.length, s0 = stub.sent.length, r0 = stub.replays;
    const a1 = await lostOnce('did it go');
    await enter();
    await until(() => stub.keyed.length > k0 + 1, 8000, 'the second send').catch(() => {}); await wait(1500);
    const again = { first: a1, keys: stub.keyed.slice(k0).map((x) => x.key), turns: stub.sent.slice(s0).map((m) => m.content), replays: stub.replays - r0, prompt: await promptText(), line: await refusedLine(), shown: await userBubbles('did it go') };
    check('a send whose answer was lost and is sent again unchanged carries the same Idempotency-Key: the stand-in runs one turn, the message shows once, the box is empty and says nothing', a1.prompt === 'did it go' && SAFE.test(a1.line ?? '') && again.keys.length === 2 && typeof again.keys[0] === 'string' && again.keys[0] === again.keys[1] && JSON.stringify(again.turns) === '["did it go"]' && again.replays === 1 && again.prompt === '' && again.line === null && again.shown === 1, again);
    await clearPrompt();

    // 2. The answer is lost; the words are edited, then sent: a new key, and the new words go.
    k0 = stub.keyed.length; s0 = stub.sent.length;
    const b1 = await lostOnce('first try');
    await clearPrompt(); await typeSend('first try, edited');
    await until(() => stub.keyed.length > k0 + 1, 8000, 'the edited send').catch(() => {}); await wait(1000);
    const edited = { first: b1, keys: stub.keyed.slice(k0).map((x) => x.key), turns: stub.sent.slice(s0).map((m) => m.content), prompt: await promptText(), line: await refusedLine() };
    check('words edited before the resend carry a new Idempotency-Key: both go, each under its own key', edited.keys.length === 2 && edited.keys.every((k) => typeof k === 'string' && k.length >= 16) && edited.keys[0] !== edited.keys[1] && JSON.stringify(edited.turns) === '["first try","first try, edited"]' && edited.prompt === '' && edited.line === null, edited);
    await clearPrompt();

    // 3. Barkpark says the key was first used for another request (422 idempotency_key_reused, which runs
    // nothing): the words go once more under a new key, once.
    k0 = stub.keyed.length; s0 = stub.sent.length; stub.reuseNext = true;
    await typeSend('a reused key');
    await until(() => stub.sent.length > s0, 8000, 'the message to go').catch(() => {}); await wait(1000);
    stub.reuseNext = false;
    const reused = { keys: stub.keyed.slice(k0).map((x) => x.key), turns: stub.sent.slice(s0).map((m) => m.content), prompt: await promptText(), line: await refusedLine(), shown: await userBubbles('a reused key') };
    check('a 422 idempotency_key_reused: the words go once more under a new key, one turn, shown once, no line', reused.keys.length === 2 && reused.keys.every((k) => typeof k === 'string') && reused.keys[0] !== reused.keys[1] && JSON.stringify(reused.turns) === '["a reused key"]' && reused.prompt === '' && reused.line === null && reused.shown === 1, reused);
    await clearPrompt();

    // 4. A picture with it: sent again unchanged, the same key and the same stored id; stored once.
    const { root } = await page.send('DOM.getDocument');
    const { nodeId } = await page.send('DOM.querySelector', { nodeId: root.nodeId, selector: '.composer-wrap input[type=file]' });
    // Its own file: the picture rules above remove theirs (pngPath) when they are done.
    const keyPic = path('.cache', `key-picture-${CHROME_PORT}.png`); writeFileSync(keyPic, PNG);
    await page.send('DOM.setFileInputFiles', { nodeId, files: [keyPic] });
    const chipCount = () => ev(() => document.querySelectorAll('.composer-attachments [role=listitem]:not([data-read=reading])').length);
    // The chip shows once the picture is read; Enter before that sends the words alone.
    await until(async () => (await chipCount()) === 1, 10000, 'the picture chip').catch(() => {});
    const chipsBefore = await chipCount();
    k0 = stub.keyed.length; s0 = stub.sent.length; const u0 = stub.uploads.length;
    const c1 = await lostOnce('with a picture');
    const chips = await chipCount();
    await enter();
    await until(() => stub.keyed.length > k0 + 1, 8000, 'the second send').catch(() => {}); await wait(1500);
    rmSync(keyPic, { force: true });
    const pic = { first: c1, chipsBefore, chips, keys: stub.keyed.slice(k0).map((x) => x.key), turns: stub.sent.slice(s0).map((m) => JSON.stringify(m)), uploads: stub.uploads.length - u0, prompt: await promptText(), line: await refusedLine() };
    check('a message with a picture whose answer was lost, sent again unchanged: the same key, the picture stored once and named by the same id, one turn', chipsBefore === 1 && SAFE.test(c1.line ?? '') && chips === 1 && pic.keys.length === 2 && typeof pic.keys[0] === 'string' && pic.keys[0] === pic.keys[1] && pic.turns.length === 1 && pic.turns[0].includes(pngId) && pic.uploads === 1 && pic.prompt === '' && pic.line === null, pic);
    await clearPrompt();

    // 4b. The answer is lost; picture A is taken out and picture B put in, of the same name and the same
    // byte length: another message, so a new key and a new upload (the resend's sig keeps a hash).
    const swapPic = path('.cache', `swap-picture-${CHROME_PORT}.png`); writeFileSync(swapPic, PNG);
    const PNG_B = Buffer.from(PNG); PNG_B[PNG_B.length - 20] ^= 0xff;
    const pngIdB = createHash('sha256').update(PNG_B).digest('hex');
    const fileInput = async () => { const { root: r } = await page.send('DOM.getDocument'); return (await page.send('DOM.querySelector', { nodeId: r.nodeId, selector: '.composer-wrap input[type=file]' })).nodeId; };
    await page.send('DOM.setFileInputFiles', { nodeId: await fileInput(), files: [swapPic] });
    await until(async () => (await chipCount()) === 1, 10000, 'picture A').catch(() => {});
    k0 = stub.keyed.length; s0 = stub.sent.length; const su0 = stub.uploads.length;
    const d1 = await lostOnce('a swapped picture');
    const swapChipsBack = await chipCount();
    await ev(() => document.querySelector('.attach-pic-remove')?.click()); await wait(500);
    const swapChipsOut = await chipCount();
    writeFileSync(swapPic, PNG_B);
    await page.send('DOM.setFileInputFiles', { nodeId: await fileInput(), files: [swapPic] });
    await until(async () => (await chipCount()) === 1, 10000, 'picture B').catch(() => {});
    await enter();
    await until(() => stub.keyed.length > k0 + 1, 8000, 'the second send').catch(() => {}); await wait(1500);
    rmSync(swapPic, { force: true });
    const swap = { first: d1, swapChipsBack, swapChipsOut, sameSize: PNG_B.length === PNG.length, keys: stub.keyed.slice(k0).map((x) => x.key), turns: stub.sent.slice(s0).map((m) => JSON.stringify(m)), uploads: stub.uploads.slice(su0), prompt: await promptText(), line: await refusedLine() };
    check('a lost send resent with another picture of the same name and byte length: a new Idempotency-Key and a new upload, each turn naming its own picture', swap.sameSize && SAFE.test(d1.line ?? '') && swapChipsBack === 1 && swapChipsOut === 0 && swap.keys.length === 2 && swap.keys.every((k) => typeof k === 'string') && swap.keys[0] !== swap.keys[1] && JSON.stringify(swap.uploads) === JSON.stringify([pngId, pngIdB]) && swap.turns.length === 2 && swap.turns[0].includes(pngId) && swap.turns[1].includes(pngIdB) && swap.prompt === '' && swap.line === null, swap);
    await clearPrompt();

    // 4c. A picture-only message goes, then another picture-only message's answer is lost and Enter
    // gets the replay: no words on either, so the last bubble is not it (its pictures differ); drawn.
    const tilesShown = () => ev(() => document.querySelectorAll('.turn-user.turn-attached .tile-open').length);
    const onlyPic = path('.cache', `only-picture-${CHROME_PORT}.png`);
    const tiles0 = await tilesShown();
    k0 = stub.keyed.length; s0 = stub.sent.length;
    writeFileSync(onlyPic, Buffer.concat([PNG, Buffer.from('only one')]));
    await page.send('DOM.setFileInputFiles', { nodeId: await fileInput(), files: [onlyPic] });
    await until(async () => (await chipCount()) === 1, 10000, 'the first picture alone').catch(() => {});
    await enter(); await until(() => stub.sent.length > s0, 8000, 'the first picture-only send').catch(() => {});
    await until(async () => (await tilesShown()) > tiles0, 5000, 'its tile').catch(() => {});
    const tiles1 = await tilesShown();
    writeFileSync(onlyPic, Buffer.concat([PNG, Buffer.from('only two')]));
    await page.send('DOM.setFileInputFiles', { nodeId: await fileInput(), files: [onlyPic] });
    await until(async () => (await chipCount()) === 1, 10000, 'the second picture alone').catch(() => {});
    stub.dropAnswer = true; await enter();
    await until(() => stub.sent.length > s0 + 1, 8000, 'the second picture-only send').catch(() => {});
    await until(async () => (await chipCount()) === 1, 5000, 'the picture back').catch(() => {}); await wait(500);
    stub.dropAnswer = false;
    const lostLine = await refusedLine(), r4c = stub.replays;
    await enter();
    await until(() => stub.replays > r4c, 8000, 'the replay').catch(() => {}); await wait(1500);
    rmSync(onlyPic, { force: true });
    const alone = { tiles0, tiles1, tiles: await tilesShown(), lostLine, replays: stub.replays - r4c, turns: stub.sent.slice(s0).length, chips: await chipCount(), line: await refusedLine() };
    check('a picture-only message whose answer was lost, sent again after another picture-only message and answered as a replay: drawn as its own tile, one turn (the empty words matched the earlier bubble before)', tiles1 === tiles0 + 1 && SAFE.test(lostLine ?? '') && alone.replays === 1 && alone.turns === 2 && alone.tiles === tiles0 + 2 && alone.chips === 0 && alone.line === null, alone);
    await clearPrompt();

    // 4d. No history rows arrive. A replay must keep the new file even if the previous one has its name.
    const fileBox = (name) => ev((name) => {
      const box = document.querySelector('.convo > .composer-wrap');
      const chips = box.querySelectorAll('.composer-attachments [role=listitem]');
      return box.querySelector('.prompt').textContent === '' && !document.querySelector('.turn-user .on-its-way') &&
        (name ? chips.length === 1 && chips[0].matches('.attach-file:not([data-read=reading])') &&
          chips[0].getAttribute('aria-label') === name && !!box.querySelector('[aria-label="Send message"]') : !chips.length);
    }, name);
    const sendReport = async (name, text, lose) => {
      const before = stub.sent.length, replies = stub.replays;
      precondition('no words, files or history before picking ' + name, await fileBox(null) && !stub.rows.length);
      await ev(([name, text]) => {
        const input = document.querySelector('.convo > .composer-wrap input[type=file]');
        const dt = new DataTransfer();
        dt.items.add(new File([text], name, { type: 'text/plain' }));
        input.files = dt.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }, [name, text]);
      await until(() => fileBox(name), 10000, name + ' ready alone');
      const drop = stub.dropAnswer;
      try {
        stub.dropAnswer = lose;
        await enter();
        await until(() => stub.sent.length === before + 1, 8000, name + ' accepted');
        if (lose) await until(async () => SAFE.test(await refusedLine()) && await fileBox(name), 8000, name + ' back for retry');
      } finally { stub.dropAnswer = drop; }
      if (lose) {
        await enter();
        await until(() => stub.replays === replies + 1, 8000, name + ' replayed');
      }
      await until(async () => await fileBox(null) && await refusedLine() === null, 8000, name + ' finished');
      const m = stub.sent[before], id = createHash('sha256').update(text).digest('hex');
      return stub.sent.length === before + 1 && stub.replays === replies + Number(lose) && !stub.rows.length &&
        m.content === '' && m.attachments?.length === 1 && m.attachments[0].name === name && m.attachments[0].id === id;
    };
    const cardsFor = (name) => '.turn-user.turn-attached .file-card[aria-label="Open ' + name + '"]';
    const countCards = (name) => ev((q) => document.querySelectorAll(q).length, cardsFor(name));
    const single = await sendReport('single.txt', 'one file', true);
    const singles = await countCards('single.txt');
    check('one file sent again after a lost answer has one card', single && singles === 1, { single, singles });

    s0 = stub.sent.length; r0 = stub.replays;
    const first = await sendReport('report.txt', 'first report', false);
    precondition('the first report has its own card', first && await countCards('report.txt') === 1);
    const second = await sendReport('report.txt', 'other report', true);
    const turns = stub.sent.slice(s0), replays = stub.replays - r0, cards = await countCards('report.txt');
    check('two file-only sends of one name, one replay, empty box and two cards before history',
      second && turns.length === 2 && replays === 1 && await fileBox(null) && cards === 2, { turns, replays, cards });
    const read = [];
    for (let i = 0; i < cards; i++) {
      await ev(([q, i]) => {
        const card = document.querySelectorAll(q)[i];
        if (!card || card.hasAttribute('aria-disabled') || document.querySelector('.text-reader')) throw new Error('Expected an openable report card');
        card.click();
      }, [cardsFor('report.txt'), i]);
      await until(() => ev(() => !!document.querySelector('.text-reader .reader-code')), 8000, 'the report text');
      read.push(await ev(() => document.querySelector('.text-reader .reader-code').textContent));
      await key('Escape');
      await until(() => ev(() => !document.querySelector('.text-reader')), 5000, 'the reader closed');
    }
    check('each report.txt opens its own text in order', read.length === 2 && read[0] === 'first report' && read[1] === 'other report', { read });

    // 5. The same words in another conversation: never the same key.
    const XA = 'e14c5d6e-7f8a-4b9c-8d0e-1f2a3b4c5d7f', XB = 'f25d6e7f-8a9b-4c0d-9e1f-2a3b4c5d6e80', SA = '00000000-0000-4000-8000-0000000002a2', SB = '00000000-0000-4000-8000-0000000002a3';
    stub.hosts = host(true); freshStore(); stub.sessions = [session(SA), session(SB)];
    stub.prefs.set('barkbot.bots', { ids: [XA, XB] }); stub.prefs.set(`barkbot.bot.${XA}`, rec('Xan', HOST_ID, SA)); stub.prefs.set(`barkbot.bot.${XB}`, rec('Xia', HOST_ID, SB));
    stub.opened = []; await open(`${base}/?bot=${XA}`); await until(() => stub.opened.includes(SA), 15000, "Xan's conversation").catch(() => {}); await wait(800);
    k0 = stub.keyed.length;
    await lostOnce('same words'); await clearPrompt();
    await clickTile('Xia'); await until(() => stub.opened.includes(SB), 15000, "Xia's conversation").catch(() => {}); await wait(800);
    await typeSend('same words');
    await until(() => stub.keyed.length > k0 + 1, 8000, "Xia's send").catch(() => {}); await wait(800);
    const two = stub.keyed.slice(k0).map((x) => ({ key: x.key, to: x.to }));
    check('the same words sent to another conversation never carry the first one\'s key', two.length === 2 && two[0].to === SA && two[1].to === SB && two.every((x) => typeof x.key === 'string') && two[0].key !== two[1].key, two);
    await clearPrompt();

    // 6. A new bot's first message, on its way with no answer while a pick is held: the pick goes after
    // its hold, and back on the bot the box is empty and a line says it is still on its way. The page is
    // reloaded: nobody hears that answer now, and its words wait with the line to look first. Enter
    // while Barkpark is still answering the first (409 idempotency_key_in_use, asked again each second):
    // once the first is answered, the resend gets that answer again. One turn, shown once.
    const YA = '0a6e7f8a-9b0c-4d1e-8f2a-3b4c5d6e7f91', YB = '1b7f8a9b-0c1d-4e2f-9a3b-4c5d6e7f8aa2';
    stub.hosts = host(true); stub.sessions = []; freshStore();
    stub.prefs.set('barkbot.bots', { ids: [YA, YB] }); stub.prefs.set(`barkbot.bot.${YA}`, rec('Yul', HOST_ID, null)); stub.prefs.set(`barkbot.bot.${YB}`, rec('Yve', HOST_ID, null));
    await open(`${base}/?bot=${YA}`); await until(async () => (await live()).header === 'Yul', 15000, "Yul's page").catch(() => {}); await wait(500);
    k0 = stub.keyed.length; s0 = stub.sent.length; const h0 = stub.heldSends.length, i0 = stub.inUse, m0 = stub.made.length, rp0 = stub.replays;
    stub.holdTake = true;
    await typeSend('hello yul');
    await until(() => stub.heldSends.length > h0, 10000, "Yul's message on its way").catch(() => {}); await wait(200);
    stub.holdTake = false;
    await clickTile('Yve');
    await until(async () => (await onBot()) === YB, 20000, "Yve's page after the hold").catch(() => {}); await wait(800);
    await clickTile('Yul');
    const outOn = async (bot) => { await until(async () => (await onBot()) === bot && (await stillOut()), 15000, 'the page with its line').catch(() => {}); await wait(300); return { bot: await onBot(), prompt: await promptText(), says: await stillOut() }; };
    const reloadedWith = async (bot, words) => { await reloadPage({ asks: true }); // the message is still on its way
       await until(async () => (await onBot()) === bot && (await promptText()) === words, 15000, 'the words after the reload').catch(() => {}); await wait(800); return { prompt: await promptText(), line: await refusedLine() }; };
    const yulOut = await outOn(YA);
    const back = await reloadedWith(YA, 'hello yul');
    await enter(); await wait(2500);
    const busy = stub.inUse - i0;
    stub.heldSends.splice(0).forEach((answer) => answer());
    await until(() => stub.replays > rp0, 12000, 'the resend to be answered').catch(() => {}); await wait(1500);
    const yul = { out: yulOut, back, busy, keys: [...new Set(stub.keyed.slice(k0).map((x) => x.key))], turns: stub.sent.slice(s0).map((m) => m.content), made: stub.made.length - m0, prompt: await promptText(), line: await refusedLine(), shown: await userBubbles('hello yul') };
    check("a new bot's first message still on its way when its bot is opened again: the box is empty and a line says so; the page reloaded, its words are back, and sent again while Barkpark still answers the first: the line says to look first; the resend waits out the 409 under the same key and gets the first answer; one turn, one conversation, shown once", yulOut.bot === YA && yulOut.prompt === '' && yulOut.says && back.prompt === 'hello yul' && LOOK.test(back.line ?? '') && !SAFE.test(back.line ?? '') && busy >= 1 && yul.keys.length === 1 && typeof yul.keys[0] === 'string' && JSON.stringify(yul.turns) === '["hello yul"]' && yul.made === 1 && yul.prompt === '' && yul.line === null && yul.shown === 1, yul);
    await clearPrompt();

    // 7. The same, but Barkpark answers the first (202) while another bot is open: it went, so back on its bot the box is
    // empty with no line, and the message stands once in the conversation. One turn, asked for once.
    const ZA = '2c8a9b0c-1d2e-4f3a-8b4c-5d6e7f8a9bb3', ZB = '3d9b0c1d-2e3f-4a4b-9c5d-6e7f8a9b0cc4';
    stub.hosts = host(true); stub.sessions = []; freshStore();
    stub.prefs.set('barkbot.bots', { ids: [ZA, ZB] }); stub.prefs.set(`barkbot.bot.${ZA}`, rec('Zed', HOST_ID, null)); stub.prefs.set(`barkbot.bot.${ZB}`, rec('Zoe', HOST_ID, null));
    await open(`${base}/?bot=${ZA}`); await until(async () => (await live()).header === 'Zed', 15000, "Zed's page").catch(() => {}); await wait(500);
    k0 = stub.keyed.length; s0 = stub.sent.length; const zh0 = stub.heldSends.length, zr0 = stub.replays, zm0 = stub.made.length;
    stub.holdTake = true;
    await typeSend('hello zed');
    await until(() => stub.heldSends.length > zh0, 10000, "Zed's message on its way").catch(() => {}); await wait(200);
    stub.holdTake = false;
    await clickTile('Zoe');
    await until(async () => (await onBot()) === ZB, 20000, "Zoe's page after the hold").catch(() => {}); await wait(800);
    stub.heldSends.splice(0).forEach((answer) => answer()); await wait(1000);
    // Barkpark stored the turn: Zed's page shows it from the conversation's history.
    const zsid = stub.made.at(-1); stub.rowsBy.set(zsid, [{ seq: 1, role: 'user', source_markdown: 'hello zed' }]);
    await clickTile('Zed');
    await until(async () => (await onBot()) === ZA && (await userBubbles('hello zed')) > 0, 15000, "Zed's page with its message").catch(() => {}); await wait(1500);
    const zed = { bot: await onBot(), says: await stillOut(), keys: [...new Set(stub.keyed.slice(k0).map((x) => x.key))], requests: stub.keyed.length - k0, replays: stub.replays - zr0, turns: stub.sent.slice(s0).map((m) => m.content), made: stub.made.length - zm0, prompt: await promptText(), line: await refusedLine(), shown: await userBubbles('hello zed') };
    check("a new bot's first message on its way when another bot is picked, and taken (202) while that one is open: back on its bot the box is empty with no line, and the message stands once in the conversation; one turn, asked for once", zed.bot === ZA && !zed.says && zed.keys.length === 1 && typeof zed.keys[0] === 'string' && zed.requests === 1 && zed.replays === 0 && JSON.stringify(zed.turns) === '["hello zed"]' && zed.made === 1 && zed.prompt === '' && zed.line === null && zed.shown === 1, zed);
    await clearPrompt(); stub.rowsBy.delete(zsid);

    // 8. (rev63's probe) The first is on its way, the page is reloaded and its words sent again: the resend gives up on 409
    // with the line to look first while the first is still on its way; the first is then taken (202). Enter once more: the same key, a replay, no second turn.
    const QA = '4e0c1d2e-3f4a-4b5c-8d6e-7f8a9b0c1dd5', QB = '5f1d2e3f-4a5b-4c6d-9e7f-8a9b0c1d2ee6';
    stub.hosts = host(true); stub.sessions = []; freshStore();
    stub.prefs.set('barkbot.bots', { ids: [QA, QB] }); stub.prefs.set(`barkbot.bot.${QA}`, rec('Qua', HOST_ID, null)); stub.prefs.set(`barkbot.bot.${QB}`, rec('Qin', HOST_ID, null));
    await open(`${base}/?bot=${QA}`); await until(async () => (await live()).header === 'Qua', 15000, "Qua's page").catch(() => {}); await wait(500);
    k0 = stub.keyed.length; s0 = stub.sent.length; const qh0 = stub.heldSends.length, qi0 = stub.inUse, qr0 = stub.replays;
    stub.holdTake = true;
    await typeSend('hello qua');
    await until(() => stub.heldSends.length > qh0, 10000, "Qua's message on its way").catch(() => {}); await wait(200);
    stub.holdTake = false;
    await clickTile('Qin'); await until(async () => (await onBot()) === QB, 20000, "Qin's page after the hold").catch(() => {}); await wait(800);
    await clickTile('Qua');
    const quaOut = await outOn(QA), quaBack = await reloadedWith(QA, 'hello qua');
    await enter();
    await until(() => stub.inUse - qi0 >= 8, 25000, 'the resend to give up on 409').catch(() => {});
    await until(async () => (await promptText()) === 'hello qua', 5000, 'the words back').catch(() => {}); await wait(500);
    const gaveUp = { line: await refusedLine(), prompt: await promptText(), busy: stub.inUse - qi0 };
    stub.heldSends.splice(0).forEach((answer) => answer()); await wait(2000);
    await enter();
    await until(() => stub.replays > qr0, 8000, 'the replay').catch(() => {}); await wait(1500);
    const qua = { out: quaOut, back: quaBack, gaveUp, keys: [...new Set(stub.keyed.slice(k0).map((x) => x.key))], turns: stub.sent.slice(s0).map((m) => m.content), replays: stub.replays - qr0, prompt: await promptText(), line: await refusedLine(), shown: await userBubbles('hello qua') };
    check('a resend, after a reload, that gave up on 409 says to look first; the first is then taken; Enter again carries the same key, is answered by a replay, and runs no second turn', quaOut.prompt === '' && quaOut.says && quaBack.prompt === 'hello qua' && LOOK.test(quaBack.line ?? '') && LOOK.test(gaveUp.line ?? '') && !SAFE.test(gaveUp.line ?? '') && gaveUp.prompt === 'hello qua' && gaveUp.busy >= 8 && qua.keys.length === 1 && typeof qua.keys[0] === 'string' && JSON.stringify(qua.turns) === '["hello qua"]' && qua.replays === 1 && qua.prompt === '' && qua.line === null && qua.shown === 1, qua);
    await clearPrompt();

    // 9. (rev63's probe) Taken, its answer lost, while more was typed: the box holds both, and Enter sends
    // other words under another key, so the line must not say it is safe.
    const lines = (t) => t.split('\n').map((x) => x.trim()).filter(Boolean);
    const SP = '00000000-0000-4000-8000-0000000002e1';
    await openOn(SP); await clearPrompt();
    k0 = stub.keyed.length; s0 = stub.sent.length; let ph0 = stub.heldSends.length; stub.holdDrop = true;
    await typeSend('first words'); await until(() => stub.heldSends.length > ph0, 8000, 'on its way').catch(() => {}); await wait(200);
    await ev(() => document.querySelector('.prompt').focus()); await page.send('Input.insertText', { text: 'more' }); await wait(200);
    stub.holdDrop = false; stub.heldSends.splice(ph0).forEach((drop) => drop());
    await until(async () => !!(await refusedLine()), 10000, 'the line').catch(() => {}); await wait(500);
    const typed = { prompt: lines(await ev(() => document.querySelector('.prompt')?.innerText ?? '')), line: await refusedLine() };
    check('a lost answer while more was typed: the box holds its words, then what was typed, and the line says to look before sending again, never that it is safe', JSON.stringify(typed.prompt) === '["first words","more"]' && !SAFE.test(typed.line ?? '') && /look in the conversation/.test(typed.line ?? ''), typed);
    await clearPrompt();

    // 11. The safe line, then the words are edited: Enter would send other words under another key, so
    // the line turns to look first.
    const e1 = await lostOnce('edit me');
    await ev(() => { const p = document.querySelector('.prompt'); p.focus(); const r = document.createRange(); r.selectNodeContents(p); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); });
    await page.send('Input.insertText', { text: ' now' }); await wait(300);
    const edit = { first: e1, prompt: await promptText(), line: await refusedLine() };
    check('the safe line, then the words are edited: the line turns to look before sending again', SAFE.test(e1.line ?? '') && edit.prompt === 'edit me now' && !SAFE.test(edit.line ?? '') && /look in the conversation/.test(edit.line ?? ''), edit);
    await clearPrompt();

    // 13. A new bot's first message with a picture, another bot opened while the picture is still
    // uploading (a pick held 6 s): the picture is then stored and the message taken. Back on the bot,
    // the box is empty with no line: one upload, one turn, asked for once.
    const WA = '6a2e3f4a-5b6c-4d7e-8f8a-9b0c1d2e3ff7', WB = '7b3f4a5b-6c7d-4e8f-9a9b-0c1d2e3f4a08';
    stub.hosts = host(true); stub.sessions = []; freshStore();
    stub.prefs.set('barkbot.bots', { ids: [WA, WB] }); stub.prefs.set(`barkbot.bot.${WA}`, rec('Wes', HOST_ID, null)); stub.prefs.set(`barkbot.bot.${WB}`, rec('Wyn', HOST_ID, null));
    await open(`${base}/?bot=${WA}`); await until(async () => (await live()).header === 'Wes', 15000, "Wes's page").catch(() => {}); await wait(500);
    const wesPic = path('.cache', `wes-picture-${CHROME_PORT}.png`); writeFileSync(wesPic, PNG);
    const { root: wr } = await page.send('DOM.getDocument');
    const { nodeId: wn } = await page.send('DOM.querySelector', { nodeId: wr.nodeId, selector: '.composer-wrap input[type=file]' });
    await page.send('DOM.setFileInputFiles', { nodeId: wn, files: [wesPic] });
    await until(async () => (await chipCount()) === 1, 10000, "Wes's picture chip").catch(() => {});
    const wChips = await chipCount();
    k0 = stub.keyed.length; s0 = stub.sent.length; const wu0 = stub.uploads.length, wr0 = stub.replays, wm0 = stub.made.length;
    stub.holdUpload = true;
    await typeSend('hello wes');
    await until(() => stub.heldUploads.length > 0, 15000, "Wes's picture uploading").catch(() => {});
    stub.holdUpload = false;
    const wHeld = stub.heldUploads.length;
    await clickTile('Wyn'); await until(async () => (await onBot()) === WB, 20000, "Wyn's page after the hold").catch(() => {}); await wait(800);
    stub.heldUploads.splice(0).forEach((take) => take());
    await until(() => stub.sent.length > s0, 8000, "Wes's message to be taken").catch(() => {}); await wait(1000);
    await clickTile('Wes'); await until(async () => (await onBot()) === WA && (await live()).header === 'Wes', 15000, "Wes's page").catch(() => {}); await wait(2500);
    rmSync(wesPic, { force: true });
    const wes = { chipsBefore: wChips, held: wHeld, bot: await onBot(), says: await stillOut(), chips: await chipCount(), requests: stub.keyed.length - k0, keys: [...new Set(stub.keyed.slice(k0).map((x) => x.key))], turns: stub.sent.slice(s0).map((m) => m.content), uploads: stub.uploads.length - wu0, replays: stub.replays - wr0, made: stub.made.length - wm0, prompt: await promptText(), line: await refusedLine() };
    check("a new bot's first message with a picture, another bot opened while the picture uploads, and then taken: back on the bot the box is empty, words and picture, with no line; one upload, one turn, asked for once, with its picture", wChips === 1 && wHeld === 1 && wes.bot === WA && !wes.says && wes.chips === 0 && wes.requests === 1 && stub.sent.at(-1)?.attachments?.length === 1 && wes.keys.length === 1 && typeof wes.keys[0] === 'string' && JSON.stringify(wes.turns) === '["hello wes"]' && wes.uploads === 1 && wes.replays === 0 && wes.made === 1 && wes.prompt === '' && wes.line === null, wes);
    await clearPrompt();

    // 14. (rev63's probe) The safe line over words with a picture, then the picture is taken out: Enter
    // would send the words alone under another key, so the line turns to look first.
    const SP5 = '00000000-0000-4000-8000-0000000002e5';
    await openOn(SP5); await clearPrompt();
    const p5 = path('.cache', `p5-picture-${CHROME_PORT}.png`); writeFileSync(p5, PNG);
    const { root: r5 } = await page.send('DOM.getDocument');
    const { nodeId: n5 } = await page.send('DOM.querySelector', { nodeId: r5.nodeId, selector: '.composer-wrap input[type=file]' });
    await page.send('DOM.setFileInputFiles', { nodeId: n5, files: [p5] });
    await until(async () => (await chipCount()) === 1, 10000, 'the chip').catch(() => {});
    const lostP = await lostOnce('with p');
    const chipsBack = await chipCount();
    await ev(() => document.querySelector('.attach-pic-remove')?.click()); await wait(500);
    const removed = { lostP, chipsBack, chips: await chipCount(), line: await refusedLine() };
    rmSync(p5, { force: true });
    check('the safe line over words with a picture, then the picture is taken out: the line turns to look before sending again', SAFE.test(lostP.line ?? '') && chipsBack === 1 && removed.chips === 0 && !SAFE.test(removed.line ?? '') && /look in the conversation/.test(removed.line ?? ''), removed);
    await clearPrompt();

    // 15. The safe line, then a picture is added: Enter would send the words with it, under another key,
    // so the line turns to look first. Taken out again it stays so: a changed message is a new one, with a
    // key of its own, also when it reads as before.
    k0 = stub.keyed.length;
    const lostA = await lostOnce('add to me');
    const p6 = path('.cache', `p6-picture-${CHROME_PORT}.png`); writeFileSync(p6, PNG);
    const { root: r6 } = await page.send('DOM.getDocument');
    const { nodeId: n6 } = await page.send('DOM.querySelector', { nodeId: r6.nodeId, selector: '.composer-wrap input[type=file]' });
    await page.send('DOM.setFileInputFiles', { nodeId: n6, files: [p6] });
    await until(async () => (await chipCount()) === 1, 10000, 'the chip').catch(() => {}); await wait(300);
    const added = { lostA, chips: await chipCount(), line: await refusedLine() };
    await ev(() => document.querySelector('.attach-pic-remove')?.click()); await wait(500);
    Object.assign(added, { chipsAfter: await chipCount(), lineAfter: await refusedLine(), prompt: await promptText() });
    await enter(); await until(() => stub.keyed.length > k0 + 1, 8000, 'the changed message').catch(() => {}); await wait(800);
    added.keys = stub.keyed.slice(k0).map((x) => x.key);
    rmSync(p6, { force: true });
    check('the safe line, then a picture is added: the line turns to look before sending again; taken out again it still says so, never safe, and goes under a key of its own', SAFE.test(lostA.line ?? '') && added.chips === 1 && !SAFE.test(added.line ?? '') && /look in the conversation/.test(added.line ?? '') && added.chipsAfter === 0 && added.prompt === 'add to me' && !SAFE.test(added.lineAfter ?? '') && /look in the conversation/.test(added.lineAfter ?? '') && added.keys.length === 2 && added.keys[0] !== added.keys[1], added);
    await clearPrompt();

    // 12. Taken for sure, the key goes: the same words sent again on purpose run again, under a new key.
    k0 = stub.keyed.length; s0 = stub.sent.length;
    await typeSend('twice on purpose'); await until(() => stub.sent.length > s0, 8000, 'the first').catch(() => {}); await wait(800);
    await typeSend('twice on purpose'); await until(() => stub.sent.length > s0 + 1, 8000, 'the second').catch(() => {}); await wait(800);
    const twice = { keys: stub.keyed.slice(k0).map((x) => x.key), turns: stub.sent.slice(s0).map((m) => m.content), shown: await userBubbles('twice on purpose') };
    check('a message taken for sure lets its key go: the same words sent again on purpose go again, under a new key, and show twice', twice.keys.length === 2 && twice.keys.every((k) => typeof k === 'string') && twice.keys[0] !== twice.keys[1] && JSON.stringify(twice.turns) === '["twice on purpose","twice on purpose"]' && twice.shown === 2, twice);
    await clearPrompt();
    stub.sessions = []; freshStore(); stub.sent = []; stub.to = []; stub.made = []; stub.refused = [];
  }

  // ── A picture that already went out never comes back into the box (task-9b801b838c6f4078) ──
  if (want('inline:a-picture-added-while-another-is-read')) {
  console.log('Behaviour · a picture added while another is read (the live page, against the stand-in Barkpark)');
    const SR = '00000000-0000-4000-8000-0000000003a1';
    stub.hosts = host(true); stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(SR)]; stub.failShow.clear(); stub.opened = [];
    await open(`${base}/`); await until(() => stub.opened.includes(SR), 15000, 'the conversation to open').catch(() => {}); await wait(800); await clearPrompt();
    const chipNames = () => ev(() => [...document.querySelectorAll('.composer-attachments [role=listitem]:not([data-read=reading])')].map((x) => x.getAttribute('aria-label')));
    const pickFile = async (file) => { const { root } = await page.send('DOM.getDocument'); const { nodeId } = await page.send('DOM.querySelector', { nodeId: root.nodeId, selector: '.composer-wrap input[type=file]' }); await page.send('DOM.setFileInputFiles', { nodeId, files: [file] }); };
    // Two pictures, different bytes (so different stored ids). The browser reads "slow-…" 1.5 s late.
    const fastPic = path('.cache', `fast-${CHROME_PORT}.png`), slowPic = path('.cache', `slow-${CHROME_PORT}.png`);
    const slowBytes = Buffer.concat([PNG, Buffer.from('slow')]);
    writeFileSync(fastPic, PNG); writeFileSync(slowPic, slowBytes);
    const fastId = createHash('sha256').update(PNG).digest('hex'), slowId = createHash('sha256').update(slowBytes).digest('hex');
    await ev(() => { if (window.__slowRead) return; window.__slowRead = true; const real = FileReader.prototype.readAsDataURL; FileReader.prototype.readAsDataURL = function (f) { if (f?.name?.startsWith('slow-')) setTimeout(() => real.call(this, f), 1500); else real.call(this, f); }; });
    const s0 = stub.sent.length, u0 = stub.uploads.length;
    await pickFile(fastPic);
    await until(async () => (await chipNames()).length === 1, 10000, 'the first chip').catch(() => {});
    const before = await chipNames();
    // Hold this read until the first thumbnail has opened. Later picks keep their usual delay.
    await ev(() => {
      const read = FileReader.prototype.readAsDataURL;
      FileReader.prototype.readAsDataURL = function (file) {
        if (!file.name?.startsWith('slow-')) return read.call(this, file);
        window.__releasePicture = () => read.call(this, file);
      };
      window.__restoreRead = () => { FileReader.prototype.readAsDataURL = read; };
    });
    try {
      await pickFile(slowPic); await typeSend('both pictures');
      await until(() => ev(() => !!window.__releasePicture), 5000, 'the second picture held');
      await ev(() => document.querySelector('.attach-pic:not([data-read=reading]) .attach-pic-open')?.click());
      await until(() => ev(() => document.querySelector('#viewer-name')?.textContent.startsWith('fast-')), 5000, 'the first picture open');
      precondition('Enter waits for the second read', stub.sent.length === s0, { before });
    } finally {
      await ev(() => { window.__restoreRead(); window.__releasePicture?.(); });
    }
    await until(() => stub.sent.length > s0, 8000, 'the message').catch(() => {});
    const preview = await ev(() => document.querySelector('#viewer-name')?.textContent);
    await ev(() => document.querySelector('.viewer [aria-label="Back to chat"]')?.click());
    await wait(2500); // a picture left behind would land by now
    const box = { before, after: await chipNames() };
    const ups = stub.uploads.slice(u0);
    const named = stub.sent.slice(s0).map((m) => (m.attachments ?? []).map((a) => (typeof a === 'string' ? a : a.id)));
    const out = { box, preview, captions: stub.sent.slice(s0).map((m) => m.content), ups: { fast: ups.filter((x) => x === fastId).length, slow: ups.filter((x) => x === slowId).length, all: ups.length }, named, chipsEnd: await chipNames() };
    console.log('  Deferred send', { preview, captions: out.captions, attachments: named });
    rmSync(fastPic, { force: true }); rmSync(slowPic, { force: true });
    check('Enter while reading, then preview the first picture: one message carries both pictures and the caption, each stored once', preview === before[0] && out.captions[0] === 'both pictures' && before.length === 1 && box.after.length === 0 && out.ups.fast === 1 && out.ups.slow === 1 && out.ups.all === 2 && JSON.stringify(named) === JSON.stringify([[fastId, slowId]]) && out.chipsEnd.length === 0, out);
    await clearPrompt();
    // Three wait in the box; two more are picked at once and both read late: the limit is counted
    // when each lands, so the box holds four, and the line says why the fifth was not taken.
    const three = [0, 1, 2].map((i) => { const f = path('.cache', `three-${i}-${CHROME_PORT}.png`); writeFileSync(f, Buffer.concat([PNG, Buffer.from(`t${i}`)])); return f; });
    const late = ['a', 'b'].map((x) => { const f = path('.cache', `slow-${x}-${CHROME_PORT}.png`); writeFileSync(f, Buffer.concat([PNG, Buffer.from(`l${x}`)])); return f; });
    for (const f of three) { const n = (await chipNames()).length; await pickFile(f); await until(async () => (await chipNames()).length > n, 10000, 'a chip').catch(() => {}); }
    const had = (await chipNames()).length;
    await pickFile(late[0]); await pickFile(late[1]);
    await wait(3000); // both reads are done
    const four = { had, chips: await chipNames(), line: await ev(() => document.querySelector('.composer-refused')?.textContent ?? null) };
    [...three, ...late].forEach((f) => rmSync(f, { force: true }));
    check('three pictures wait, and two more are read at once: the box holds four, and the line says a message takes four at most', had === 3 && four.chips.length === 4 && four.chips.filter((c) => /slow-/.test(c)).length === 1 && /four pictures and files at most/.test(four.line ?? ''), four);
    await clearPrompt(); await ev(async () => { for (let i = 0; i < 6; i++) { const b = document.querySelector('.attach-pic-remove'); if (!b) break; b.click(); await new Promise((r) => setTimeout(r, 50)); } });
    stub.sessions = []; freshStore();
  }
  // Enter while a dropped file is still read waits and sends words and file as one message (send-while-reading.mjs).
  if (want('send-while-reading')) await retry(() => sendWhileReading({ check, precondition, ev, open, base, until, wait, page, key, stub, session, host, freshStore }));

  // ── A file that cannot be read is named, and the rest of its pick is still added (task-f50dffe109dfda73) ──
  if (want('inline:a-file-in-a-pick-that-cannot-be-read')) {
  console.log('Behaviour · a file in a pick that cannot be read (the live page, against the stand-in Barkpark)');
    const SB = '00000000-0000-4000-8000-0000000003b1';
    stub.hosts = host(true); stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(SB)]; stub.failShow.clear(); stub.opened = [];
    await open(`${base}/`); await until(() => stub.opened.includes(SB), 15000, 'the conversation to open').catch(() => {}); await wait(800); await clearPrompt();
    const chipNames = () => ev(() => [...document.querySelectorAll('.composer-attachments [role=listitem]:not([data-read=reading])')].map((x) => x.getAttribute('aria-label')));
    // The browser fails to read any file named "broken-…", as it does for a file gone from disk.
    await ev(() => {
      window.__unhandled = 0;
      if (window.__brokenRead) return; window.__brokenRead = true;
      window.addEventListener('unhandledrejection', () => { window.__unhandled++; });
      const real = FileReader.prototype.readAsDataURL;
      FileReader.prototype.readAsDataURL = function (f) { if (f?.name?.startsWith('broken-')) setTimeout(() => this.onerror?.(new ProgressEvent('error')), 50); else real.call(this, f); };
    });
    const files = ['broken-a', 'good-b', 'good-c'].map((x) => { const f = path('.cache', `${x}-${CHROME_PORT}.png`); writeFileSync(f, Buffer.concat([PNG, Buffer.from(x)])); return f; });
    // One pick of three, the unreadable one first.
    { const { root } = await page.send('DOM.getDocument'); const { nodeId } = await page.send('DOM.querySelector', { nodeId: root.nodeId, selector: '.composer-wrap input[type=file]' }); await page.send('DOM.setFileInputFiles', { nodeId, files }); }
    await until(async () => (await chipNames()).length >= 2, 8000, 'the readable two').catch(() => {}); await wait(500);
    const out = { chips: await chipNames(), line: await ev(() => document.querySelector('.composer-refused')?.textContent ?? null), unhandled: await ev(() => window.__unhandled) };
    files.forEach((f) => rmSync(f, { force: true }));
    check('a pick of three whose first file cannot be read: the line names that file, the other two wait in the box, and nothing is left unhandled', out.chips.length === 2 && out.chips.every((c) => /good-/.test(c)) && new RegExp(`broken-a-${CHROME_PORT}\\.png`).test(out.line ?? '') && out.unhandled === 0, out);
    await clearPrompt(); await ev(async () => { for (let i = 0; i < 6; i++) { const b = document.querySelector('.attach-pic-remove'); if (!b) break; b.click(); await new Promise((r) => setTimeout(r, 50)); } });
    // Two of one pick cannot be read: the line names both, once.
    const two = ['broken-x', 'good-y', 'broken-z'].map((x) => { const f = path('.cache', `${x}-${CHROME_PORT}.png`); writeFileSync(f, Buffer.concat([PNG, Buffer.from(x)])); return f; });
    await ev(() => (window.__unhandled = 0));
    { const { root } = await page.send('DOM.getDocument'); const { nodeId } = await page.send('DOM.querySelector', { nodeId: root.nodeId, selector: '.composer-wrap input[type=file]' }); await page.send('DOM.setFileInputFiles', { nodeId, files: two }); }
    await until(async () => (await chipNames()).length >= 1, 8000, 'the readable one').catch(() => {}); await wait(800);
    const both = { chips: await chipNames(), line: await ev(() => document.querySelector('.composer-refused')?.textContent ?? null), unhandled: await ev(() => window.__unhandled) };
    two.forEach((f) => rmSync(f, { force: true }));
    check('a pick of three whose first and last files cannot be read: the line names both, the readable one waits in the box, and nothing is left unhandled', JSON.stringify(both.chips) === JSON.stringify([`good-y-${CHROME_PORT}.png`]) && both.line === `broken-x-${CHROME_PORT}.png and broken-z-${CHROME_PORT}.png could not be read` && both.unhandled === 0, both);
    await clearPrompt(); await ev(async () => { for (let i = 0; i < 6; i++) { const b = document.querySelector('.attach-pic-remove'); if (!b) break; b.click(); await new Promise((r) => setTimeout(r, 50)); } });
    // A picture over 3 MB between two that cannot be read: each reason is said once, naming all its files (task-e1fc137f265fbe22).
    const mix = [['broken-x', PNG], ['big-y', Buffer.concat([PNG, Buffer.alloc(3 * 1024 * 1024 + 1)])], ['broken-z', PNG]].map(([x, b]) => { const f = path('.cache', `${x}-${CHROME_PORT}.png`); writeFileSync(f, b); return f; });
    await ev(() => (window.__unhandled = 0));
    { const { root } = await page.send('DOM.getDocument'); const { nodeId } = await page.send('DOM.querySelector', { nodeId: root.nodeId, selector: '.composer-wrap input[type=file]' }); await page.send('DOM.setFileInputFiles', { nodeId, files: mix }); }
    await wait(1500); // both failed reads have landed
    const mixed = { chips: await chipNames(), line: await ev(() => document.querySelector('.composer-refused')?.textContent ?? null), unhandled: await ev(() => window.__unhandled) };
    mix.forEach((f) => rmSync(f, { force: true }));
    check('a pick of an unreadable file, a picture over 3 MB, and another unreadable file: the line names both unreadable ones and the big one, each once, and nothing waits', mixed.line === `broken-x-${CHROME_PORT}.png and broken-z-${CHROME_PORT}.png could not be read. big-y-${CHROME_PORT}.png is over 3 MB` && mixed.chips.length === 0 && mixed.unhandled === 0, mixed);
    await clearPrompt(); await ev(async () => { for (let i = 0; i < 6; i++) { const b = document.querySelector('.attach-pic-remove'); if (!b) break; b.click(); await new Promise((r) => setTimeout(r, 50)); } });
    stub.sessions = []; freshStore();
  }

  // ── A pick's refusal is said beside a send's may-have-been-sent line, never in its place (task-e1fc137f265fbe22) ──
  if (want('inline:a-file-refused-after-a-send-had-no-answer')) {
  console.log('Behaviour · a file refused after a send had no answer (the live page, against the stand-in Barkpark)');
    const SN = '00000000-0000-4000-8000-0000000003d1';
    const chipNames = () => ev(() => [...document.querySelectorAll('.composer-attachments [role=listitem]:not([data-read=reading])')].map((x) => x.getAttribute('aria-label')));
    const pick = async (files) => { const { root } = await page.send('DOM.getDocument'); const { nodeId } = await page.send('DOM.querySelector', { nodeId: root.nodeId, selector: '.composer-wrap input[type=file]' }); await page.send('DOM.setFileInputFiles', { nodeId, files }); };
    const SAFE = /may have been sent, but sending it again is safe/;
    // Sent, its answer lost after Barkpark took it: the words (and pictures) come back with the safe line.
    const lost = async (words) => {
      const s0 = stub.sent.length; stub.dropAnswer = true; await typeSend(words);
      await until(() => stub.sent.length > s0, 8000, 'the message to reach the stand-in').catch(() => {});
      await until(async () => SAFE.test((await refusedLine()) ?? ''), 8000, 'the safe line').catch(() => {}); await wait(500);
      stub.dropAnswer = false;
      return refusedLine();
    };
    const openOn = async () => {
      stub.hosts = host(true); stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(SN)]; stub.failShow.clear(); stub.opened = [];
      await open(`${base}/`); await until(() => stub.opened.includes(SN), 15000, 'the conversation to open').catch(() => {}); await wait(800); await clearPrompt();
    };
    // 1. Words alone come back unsure; a picture over 3 MB is picked.
    await openOn();
    const zip = path('.cache', `refused-${CHROME_PORT}.png`); writeFileSync(zip, Buffer.concat([PNG, Buffer.alloc(3 * 1024 * 1024 + 1)]));
    const before = await lost('did it go');
    await pick([zip]); await wait(1000);
    const kind = { before, line: await refusedLine(), prompt: await promptText(), chips: await chipNames() };
    rmSync(zip, { force: true });
    check('a send with no answer, then a picture over 3 MB is picked: the line says why the picture was not taken, and still says the message may have been sent and sending it again is safe', SAFE.test(kind.before ?? '') && /refused-\d+\.png is over 3 MB/.test(kind.line ?? '') && SAFE.test(kind.line ?? '') && kind.prompt === 'did it go' && kind.chips.length === 0, kind);
    await clearPrompt();
    // 2. Four pictures with words come back unsure; a fifth is picked.
    await openOn();
    const four = [0, 1, 2, 3].map((i) => { const f = path('.cache', `note-${i}-${CHROME_PORT}.png`); writeFileSync(f, Buffer.concat([PNG, Buffer.from(`n${i}`)])); return f; });
    const fifth = path('.cache', `note-5-${CHROME_PORT}.png`); writeFileSync(fifth, Buffer.concat([PNG, Buffer.from('n5')]));
    await pick(four); await until(async () => (await chipNames()).length === 4, 10000, 'four chips').catch(() => {});
    const before4 = await lost('four of them');
    await until(async () => (await chipNames()).length === 4, 8000, 'the four back').catch(() => {});
    await pick([fifth]); await wait(1000);
    const five = { before: before4, line: await refusedLine(), chips: await chipNames() };
    [...four, fifth].forEach((f) => rmSync(f, { force: true }));
    check('four pictures sent with no answer come back, then a fifth is picked: the line says a message takes four at most, and still says the message may have been sent and sending it again is safe', SAFE.test(five.before ?? '') && /four pictures and files at most/.test(five.line ?? '') && SAFE.test(five.line ?? '') && five.chips.length === 4, five);
    await clearPrompt(); await ev(async () => { for (let i = 0; i < 6; i++) { const b = document.querySelector('.attach-pic-remove'); if (!b) break; b.click(); await new Promise((r) => setTimeout(r, 50)); } });
    // 3. One pick refused for two reasons, two files for one of them: every refused file is named, once.
    await openOn();
    const mixed = [['big-x', Buffer.concat([PNG, Buffer.alloc(3 * 1024 * 1024 + 1)])], ['good-y', PNG], ['big-z', Buffer.concat([PNG, Buffer.alloc(3 * 1024 * 1024 + 2)])], ['empty-w', Buffer.alloc(0)]].map(([x, b]) => { const f = path('.cache', `${x}-${CHROME_PORT}.png`); writeFileSync(f, b); return f; });
    await pick(mixed); await until(async () => (await chipNames()).length >= 1, 8000, 'the one taken').catch(() => {}); await wait(800);
    const all = { line: await refusedLine(), chips: await chipNames() };
    mixed.forEach((f) => rmSync(f, { force: true }));
    const P = CHROME_PORT;
    check('one pick with two pictures over 3 MB, one empty and one fine: the line names both big ones and the empty one, and the fine one waits', all.line === `big-x-${P}.png and big-z-${P}.png are over 3 MB. empty-w-${P}.png is empty` && JSON.stringify(all.chips) === JSON.stringify([`good-y-${P}.png`]), all);
    await clearPrompt(); await ev(async () => { for (let i = 0; i < 6; i++) { const b = document.querySelector('.attach-pic-remove'); if (!b) break; b.click(); await new Promise((r) => setTimeout(r, 50)); } });
    // 4. A pick's refusal goes when the next send goes.
    await openOn();
    const big = path('.cache', `gone-${CHROME_PORT}.png`); writeFileSync(big, Buffer.concat([PNG, Buffer.alloc(3 * 1024 * 1024 + 1)]));
    await pick([big]); await wait(800);
    const named = await refusedLine();
    const s1 = stub.sent.length;
    await typeSend('words alone');
    await until(() => stub.sent.length > s1, 8000, 'the words to go').catch(() => {}); await wait(800);
    const after = { named, sent: stub.sent.slice(s1).map((m) => m.content), line: await refusedLine(), shown: await ev(() => !!document.querySelector('.composer-refused')) };
    rmSync(big, { force: true });
    check('control: a picture over 3 MB is picked: the line names it', new RegExp(`gone-${CHROME_PORT}\\.png is over 3 MB`).test(named ?? ''), after);
    check('then words are sent and go: the line about the refused picture is gone', JSON.stringify(after.sent) === '["words alone"]' && after.line === null && after.shown === false, after);
    await clearPrompt();
    // 5. Two picks at once: the first still reading (its file fails late) when the second is refused.
    await openOn();
    await ev(() => { const real = FileReader.prototype.readAsDataURL; FileReader.prototype.readAsDataURL = function (f) { if (f?.name?.startsWith('lateb-')) setTimeout(() => this.onerror?.(new ProgressEvent('error')), 1500); else real.call(this, f); }; });
    const lateA = path('.cache', `lateb-a-${CHROME_PORT}.png`), bigB = path('.cache', `big-b-${CHROME_PORT}.png`);
    writeFileSync(lateA, PNG); writeFileSync(bigB, Buffer.concat([PNG, Buffer.alloc(3 * 1024 * 1024 + 1)]));
    await pick([lateA]); await wait(200); await pick([bigB]); await wait(2500); // the first pick's read has failed
    const overlap = { line: await refusedLine(), chips: await chipNames() };
    rmSync(lateA, { force: true }); rmSync(bigB, { force: true });
    check('a pick still being read when a second pick is refused: when the first one\'s file fails, the line names both, the second\'s refusal is not lost', overlap.line === `big-b-${CHROME_PORT}.png is over 3 MB. lateb-a-${CHROME_PORT}.png could not be read` && overlap.chips.length === 0, overlap);
    await clearPrompt();
    // 6. The other order: the first pick refuses one file at once and is still reading another when the
    // second pick starts and is refused; the first refusal is kept.
    const bigA = path('.cache', `big-a-${CHROME_PORT}.png`), lateA2 = path('.cache', `lateb-a2-${CHROME_PORT}.png`), bigB2 = path('.cache', `big-b2-${CHROME_PORT}.png`);
    writeFileSync(bigA, Buffer.concat([PNG, Buffer.alloc(3 * 1024 * 1024 + 1)])); writeFileSync(lateA2, PNG); writeFileSync(bigB2, Buffer.concat([PNG, Buffer.alloc(3 * 1024 * 1024 + 2)]));
    await pick([bigA, lateA2]); await wait(300);
    const firstSaid = await refusedLine();
    await pick([bigB2]); await wait(300);
    const bothBig = await refusedLine();
    await wait(2000); // the first pick's late read has failed
    const order = { firstSaid, bothBig, line: await refusedLine(), chips: await chipNames() };
    [bigA, lateA2, bigB2].forEach((f) => rmSync(f, { force: true }));
    const Q = CHROME_PORT;
    check('a pick refuses a file and is still reading another when a second pick starts and is refused: the line names both refused pictures, then the late unreadable one too', order.firstSaid === `big-a-${Q}.png is over 3 MB` && order.bothBig === `big-a-${Q}.png and big-b2-${Q}.png are over 3 MB` && order.line === `big-a-${Q}.png and big-b2-${Q}.png are over 3 MB. lateb-a2-${Q}.png could not be read` && order.chips.length === 0, order);
    await clearPrompt();
    // 8. The same file picked again while its first pick is still read: named once (task-efe912c50389b7a0).
    const again = path('.cache', `lateb-again-${CHROME_PORT}.png`); writeFileSync(again, PNG);
    await pick([again]); await wait(200); await pick([again]); await wait(2500); // both reads have failed
    const repick = { line: await refusedLine(), chips: await chipNames() };
    rmSync(again, { force: true });
    check('the same unreadable file picked twice while the first pick is still read: the line names it once', repick.line === `lateb-again-${CHROME_PORT}.png could not be read` && repick.chips.length === 0, repick);
    await clearPrompt();
    stub.sessions = []; freshStore();
  }

  // ── A send that comes back unsent beside four added meanwhile: eight wait, none goes (task-724aa2a5a9b5e5cf) ──
  if (want('inline:more-than-four-in-the-box-after-a-send-comes')) {
  console.log('Behaviour · more than four in the box after a send comes back (the live page, against the stand-in Barkpark)');
    const SF = '00000000-0000-4000-8000-0000000003c1';
    stub.hosts = host(true); stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(SF)]; stub.failShow.clear(); stub.opened = [];
    await open(`${base}/`); await until(() => stub.opened.includes(SF), 15000, 'the conversation to open').catch(() => {}); await wait(800); await clearPrompt();
    const chipNames = () => ev(() => [...document.querySelectorAll('.composer-attachments [role=listitem]:not([data-read=reading])')].map((x) => x.getAttribute('aria-label')));
    const pick = async (files) => { const { root } = await page.send('DOM.getDocument'); const { nodeId } = await page.send('DOM.querySelector', { nodeId: root.nodeId, selector: '.composer-wrap input[type=file]' }); await page.send('DOM.setFileInputFiles', { nodeId, files }); };
    const make = (tag) => [0, 1, 2, 3].map((i) => { const f = path('.cache', `${tag}-${i}-${CHROME_PORT}.png`); writeFileSync(f, Buffer.concat([PNG, Buffer.from(`${tag}${i}`)])); return f; });
    const first = make('first'), more = make('more');
    const firstNames = first.map((f) => f.split('/').pop()), moreNames = more.map((f) => f.split('/').pop());
    await pick(first); await until(async () => (await chipNames()).length === 4, 10000, 'four chips').catch(() => {});
    // Four go with words; Barkpark takes the message and gives no answer until let go (503: unsure).
    const h0 = stub.heldSends.length; stub.holdSend = true;
    await typeSend('four pictures');
    await until(() => stub.heldSends.length > h0, 10000, 'the message on its way').catch(() => {}); await wait(200);
    const between = await chipNames();
    await pick(more); await until(async () => (await chipNames()).length === 4, 10000, 'four more chips').catch(() => {});
    stub.holdSend = false; stub.heldSends.splice(h0).forEach((answer) => answer());
    await until(async () => (await chipNames()).length > 4, 8000, 'the first four back').catch(() => {}); await wait(800);
    const back = { between, chips: await chipNames(), line: await refusedLine() };
    // Enter with eight: nothing goes, nothing is dropped.
    const s0 = stub.sent.length, k0 = stub.keyed.length, u0 = stub.uploads.length, h1 = stub.heldSends.length;
    await ev(() => document.querySelector('.prompt').focus()); await key('Enter'); await wait(2000);
    const eight = { sent: stub.sent.length - s0, keyed: stub.keyed.length - k0, uploads: stub.uploads.length - u0, held: stub.heldSends.length - h1, chips: await chipNames(), line: await refusedLine(), prompt: await promptText() };
    // The four added meanwhile taken out: Enter sends the first four with their words.
    await ev(async (names) => { for (const n of names) { document.querySelector(`.attach-pic-remove[aria-label="Remove ${n}"]`)?.click(); await new Promise((r) => setTimeout(r, 80)); } }, moreNames);
    await wait(300);
    const four = { chips: await chipNames(), line: await refusedLine() };
    await ev(() => document.querySelector('.prompt').focus()); await key('Enter');
    await until(() => stub.sent.length > s0, 8000, 'the first four to go').catch(() => {}); await wait(800);
    const went = stub.sent.slice(s0).map((m) => ({ content: m.content, n: (m.attachments ?? []).length }));
    const out = { back, eight, four, went, chipsEnd: await chipNames() };
    [...first, ...more].forEach((f) => rmSync(f, { force: true }));
    check('four sent, four added while it is on its way, the first comes back unsure: the box holds all eight, the line says a message takes four at most and that the first may have been sent, and Enter sends nothing', between.length === 0 && JSON.stringify(back.chips) === JSON.stringify([...firstNames, ...moreNames]) && /four pictures and files at most/.test(back.line ?? '') && /may have been sent/.test(back.line ?? '') && eight.sent === 0 && eight.keyed === 0 && eight.uploads === 0 && eight.held === 0 && eight.chips.length === 8 && eight.prompt === 'four pictures' && /four pictures and files at most/.test(eight.line ?? ''), out);
    check('then the four added meanwhile are taken out: the limit line goes, and Enter sends the first four with their words', JSON.stringify(four.chips) === JSON.stringify(firstNames) && !/four pictures and files at most/.test(four.line ?? '') && /may have been sent/.test(four.line ?? '') && JSON.stringify(went) === JSON.stringify([{ content: 'four pictures', n: 4 }]) && out.chipsEnd.length === 0, out);
    await clearPrompt(); await ev(async () => { for (let i = 0; i < 10; i++) { const b = document.querySelector('.attach-pic-remove'); if (!b) break; b.click(); await new Promise((r) => setTimeout(r, 50)); } });
    stub.sessions = []; freshStore();
  }

  // ── A paste carrying an old send's mark does not move where unsent words come back (task-fad2c995507a70a3) ──
  if (want('inline:a-marked-paragraph-pasted-while-a-send-is-on')) {
  console.log('Behaviour · a marked paragraph pasted while a send is on its way (the live page, against the stand-in Barkpark)');
    const SM = '00000000-0000-4000-8000-0000000003e1';
    stub.hosts = host(true); stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(SM)]; stub.failShow.clear(); stub.opened = [];
    await open(`${base}/`); await until(() => stub.opened.includes(SM), 15000, 'the conversation to open').catch(() => {}); await wait(800); await clearPrompt();
    const lines = (t) => t.split('\n').map((x) => x.trim()).filter(Boolean);
    const h0 = stub.heldSends.length; stub.holdSend = true;
    await typeSend('first words');
    await until(() => stub.heldSends.length > h0, 8000, 'the message on its way').catch(() => {}); await wait(200);
    // A rich paste, as Chrome does it: the paragraph keeps the data-unsent its copy carried.
    await ev(() => { document.querySelector('.prompt').focus(); document.execCommand('insertHTML', false, '<p data-unsent="0">pasted words</p>'); });
    await wait(300);
    const marked = await ev(() => document.querySelectorAll('.prompt [data-unsent]').length);
    stub.holdSend = false; stub.heldSends.splice(h0).forEach((answer) => answer());
    await until(async () => !!(await refusedLine()), 8000, 'the line').catch(() => {}); await wait(500);
    const out = { marked, prompt: lines(await ev(() => document.querySelector('.prompt')?.innerText ?? '')), line: await refusedLine() };
    check('control: the pasted paragraph carries a data-unsent mark into the box', out.marked >= 1, out);
    check('a paragraph carrying data-unsent pasted while a send is on its way, the send comes back unsent: its words come back first, before the pasted words', JSON.stringify(out.prompt) === JSON.stringify(['first words', 'pasted words']) && /may have been sent/.test(out.line ?? ''), out);
    await clearPrompt();
    stub.sessions = []; freshStore();
  }

  // ── Shift+Enter in Prompt (traces/2026-11-08-feel-shift.json, task-d0b878e32a2cd243, item T4) ──
  console.log('Behaviour · Shift+Enter in Prompt (traces/2026-11-08-feel-shift.json, the live page)');
  if (want('shift-enter')) await retry(() => shiftEnter({ check, precondition, ev, open, base, page, wait, until, stub, key, clearPrompt, host, session, freshStore }));

  console.log('Behaviour · Up in an empty Prompt brings back the last sent message (the live page)');
  if (want('prompt-recall')) await retry(() => promptRecall({ check, precondition, ev, open, base, page, wait, until, stub, key, clearPrompt, host, session, freshStore }));

  console.log('Behaviour · A letter typed with no field focused starts writing in Prompt (the live page)');
  if (want('type-to-prompt')) await retry(() => typeToPrompt({ check, precondition, ev, open, base, page, wait, until, stub, clearPrompt, host, session, freshStore }));

  console.log('Behaviour · Up and Down in an empty Prompt walk the sent messages, kept after a reload (the live page)');
  if (want('prompt-history')) await retry(() => promptHistory({ check, precondition, ev, open, reload: reloadPage, base, page, wait, until, stub, key, clearPrompt, host, session, freshStore }));

  console.log('Behaviour · Words with a line break keep it when Up recalls them and after a reload (the live page)');
  if (want('prompt-lines')) await retry(() => promptLines({ check, precondition, ev, open, reload: reloadPage, base, page, wait, until, stub, key, clearPrompt, host, session, freshStore }));

  console.log('Behaviour · A long draft grows the composer up to a limit, then Prompt scrolls (the live page)');
  if (want('long-draft')) await retry(() => longDraft({ check, precondition, ev, open, base, page, wait, until, stub, clearPrompt, host, session, freshStore }));

  console.log('Behaviour · Leaving while a message is on its way asks first; idle, it does not (the live page)');
  if (want('unload-guard')) await retry(() => unloadGuard({ check, precondition, ev, open, base, page, wait, until, stub, key, clearPrompt, host, session, freshStore }));

  // ── Start voice input dictates into Prompt (a fake recognizer put in before the page loads) ──
  console.log('Behaviour · Start voice input types what is heard into Prompt (the live page)');
  if (want('voice-input')) await retry(() => voiceInput({ check, precondition, ev, open, base, page, wait, until, stub, click, windowFocus, key, clearPrompt, host, session, freshStore }));

  console.log('Behaviour · Saying comma, period or new line in English dictation puts the mark or the line break in Prompt (a fake recognizer, the live page)');
  if (want('dictate-marks')) await retry(() => dictateMarks({ check, precondition, ev, open, base, page, wait, until, stub, click, clearPrompt, host, session, freshStore }));

  console.log('Behaviour · Saying colon, open quote, close quote or new paragraph in English dictation puts the mark or an empty line in Prompt (a fake recognizer, the live page)');
  if (want('dictate-more-marks')) await retry(() => dictateMoreMarks({ check, precondition, ev, open, base, page, wait, until, stub, click, clearPrompt, host, session, freshStore }));

  console.log('Behaviour · English dictation joins a leading mark to the words already in Prompt');
  if (want('dictate-join')) await retry(() => dictateJoin({ check, open: { connect, chromeJson, page }, base, until, stub, host, session, rec }));

  console.log('Behaviour · A sent picture and the conversation share one voice chat switch');
  if (want('viewer-voice')) await retry(() => viewerVoice({ check, open: { connect, chromeJson, page }, base, until, stub, host, session, rec }));

  console.log('Behaviour · Dictation that ends on a network, no-speech or language error says why (a fake recognizer, the live page)');
  if (want('voice-errors')) await retry(() => voiceErrors({ check, precondition, ev, open, base, page, wait, until, stub, click, clearPrompt, host, session, freshStore }));

  console.log('Behaviour · Settings > General\'s Microphone Test shows a moving bar and says if the microphone is heard or refused (a stand-in getUserMedia, the live page)');
  if (want('mic-test')) await retry(() => micTest({ check, precondition, ev, open, base, click, wait, until, stub, host }));

  console.log('Behaviour · Settings > General\'s Microphone Test left alone ends by itself after ten seconds, and a missing microphone is named (a stand-in getUserMedia, the live page)');
  if (want('mic-test-end')) await retry(() => micTestEnd({ check, precondition, ev, open, base, click, wait, until, stub, host }));

  console.log('Behaviour · Settings > General\'s Microphone row names the input Test heard, System Default (<name>), and stays System Default when refused (a stand-in getUserMedia, the live page)');
  if (want('mic-name')) await retry(() => micName({ check, precondition, ev, open, base, click, wait, until, stub, host }));

  console.log('Behaviour · Start voice input listens in the Voice chat card\'s language (a fake recognizer, the live page)');
  if (want('voice-language')) await retry(() => voiceLanguage({ check, precondition, ev, open, base, page, wait, until, stub, click, clearPrompt, host, session, freshStore }));

  console.log('Behaviour · Play on a voice in the Voice dialog speaks a sample at its Speed (a stub speechSynthesis, the live page)');
  if (want('voice-preview')) await retry(() => voicePreview({ check, precondition, ev, open, base, page, wait, until, stub, host, session, freshStore }));

  console.log('Behaviour · A voice preview that is playing shows its Play button pressed, with a stop mark (a stub speechSynthesis, the live page)');
  if (want('voice-playing')) await retry(() => voicePlaying({ check, precondition, ev, open, base, page, wait, until, stub, host, session, freshStore }));

  console.log('Behaviour · Moving Speed while a voice preview plays says it again at the new speed (a stub speechSynthesis, the live page)');
  if (want('speed-replay')) await retry(() => speedReplay({ check, precondition, ev, open, base, page, wait, until, stub, host, session, freshStore }));

  console.log('Behaviour · The first voice preview after a load speaks in the voice later ones use (a stub speechSynthesis with no voices until voiceschanged, the live page)');
  if (want('voice-preview-voice')) await retry(() => voicePreviewVoice({ check, precondition, ev, open, base, page, wait, until, stub, host, session, freshStore }));

  console.log('Behaviour · Each voice card names the system voice its name is spoken with here, and one that sounds like an earlier name says so (a stub speechSynthesis with four voices, the live page)');
  if (want('voice-system-names')) await retry(() => voiceSystemNames({ check, precondition, ev, open, base, page, wait, until, stub, host, session, freshStore }));

  console.log('Behaviour · In a browser that cannot speak, each Play in the Voice dialog is off and says reading aloud is not available (no speechSynthesis, the live page)');
  if (want('voice-play-none')) await retry(() => voicePlayNone({ check, precondition, ev, open, base, page, wait, until, stub, host, session, freshStore }));

  console.log('Behaviour · Command+D starts and stops voice input, and held it listens until let go (a fake recognizer, the live page)');
  if (want('dictate-keys')) await retry(() => dictateKeys({ check, precondition, ev, open, base, page, wait, until, stub, clearPrompt, host, session, freshStore }));

  console.log('Behaviour · Send with Command+Enter and spell check act on Prompt and are kept (Settings > General, the live page)');
  if (want('settings-apply')) await retry(() => settingsApply({ check, precondition, ev, open, base, page, click, wait, until, stub, key, clearPrompt, host, session, freshStore }));

  console.log('Behaviour · two tabs: turning Send with Command+Enter on in A makes Enter in B\'s Prompt add a line instead of sending; control: before the flip Enter in B sends (the live page)');
  if (want('tabs-prefs')) await retry(() => tabsPrefs({ check, precondition, connect, chromeJson, ev, open, base, click, until, wait, stub, host, session, freshStore, leftDialogs }));

  console.log('Behaviour · Settings > General\'s Theme opens Dark, Light and Follow system; Light turns the app light and a reload keeps it before the first paint (the live page)');
  if (want('settings-theme')) await retry(() => settingsTheme({ check, precondition, ev, open, base, page, click, wait, until, key, stub, host }));

  console.log('Behaviour · Settings > General\'s Text size: Large makes a reply 18px and Prompt 17px, a reload keeps it, Default puts 15px back, and the rail tile never changes (the live page)');
  if (want('text-size')) await retry(() => textSize({ check, precondition, ev, open, base, page, click, wait, until, key, stub, host, session, freshStore }));

  console.log('Behaviour · quick flips of a Settings switch write the first and the last, and keep the last (Settings > General, the live page)');
  if (want('settings-coalesce')) await retry(() => settingsCoalesce({ check, precondition, ev, open, base, click, wait, until, stub, clearPrompt, host, session, freshStore }));

  console.log('Behaviour · Hide on the Suggested card hides it for the account (Activity, the live page)');
  if (want('suggested-hide')) await retry(() => suggestedHide({ check, precondition, ev, open, base, click, wait, until, stub, host, freshStore }));

  console.log('Behaviour · Create a routine says it is not in BarkBot yet, and Hide by keyboard keeps the focus on the Activity tab (Activity, the live page)');
  if (want('suggested-routine')) await retry(() => suggestedRoutine({ check, precondition, ev, open, base, page, click, key, wait, until, stub, host, freshStore }));
  if (want('suggested-keys')) await retry(() => suggestedKeys({ check, precondition, ev, open, base, page, key, wait, until, windowFocus, stub, host, freshStore }));

  console.log('Behaviour · the Voice window and the Language list in it open 4 above their rows, also after Hide on Suggested (the oracle scene, then the live page)');
  if (want('picker-anchor')) await retry(() => pickerAnchor({ check, precondition, ev, open, base, click, key, wait, until, stub, host, freshStore }));

  console.log('Behaviour · the composer\'s + menu opens over the + pressed: at 1600 x 900 and in the picture viewer (gate scenes; control: the held capture)');
  if (want('composer-menu-anchor')) await retry(() => composerMenuAnchor({ check, precondition, ev, open, base, click, key, wait, until, page }));
}

console.log('Behaviour · the bot-record queue on its own (the app\'s bots.ts in this Node process, task-2ad4f1be48ff7f4d)');
if (want('queue-probe')) await queueProbe({ check, path });

// Rules that held only on a second run: the flaky list, and a warning on the CI run.
if (flaky.length) {
  const file = opt('flaky') ?? path('.cache', 'behaviour-flaky.json');
  mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, `${JSON.stringify(flaky, null, 2)}\n`);
  console.log(`Behaviour: ${flaky.length} FLAKY (failed, then held): ${flaky.map((f) => f.rule).join(', ')}; listed in ${file}`);
  if (process.env.GITHUB_ACTIONS) for (const f of flaky) console.log(`::warning title=Behaviour FLAKY::${f.rule} failed, then held on a second run: ${f.failed.join('; ').replace(/[\r\n]+/g, ' ')}`);
  if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, `## Behaviour FLAKY\n\nFailed, then held on a second run (not a red):\n\n${flaky.map((f) => `- ${f.rule}: ${f.failed.join('; ').replace(/[\r\n]+/g, ' ')}`).join('\n')}\n`, { flag: 'a' });
}
stopTiming();
if (opt('times')) { const f = opt('times'); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, `${JSON.stringify(Object.fromEntries([...ruleSeconds].map(([id, sec]) => [id, Math.round(sec * 10) / 10])))}\n`); }
// Under --only: what ran, and any id asked for that names no rule here (a typo, or a rule not wired): a red.
if (only) { const none = [...only].filter((id) => !seen.has(id)); console.log(`Behaviour (--only): ${seen.size - skipped.size} of ${seen.size} rules run${none.length ? `; no such rule: ${none.join(', ')}` : ''}`); if (none.length) { failed++; none.forEach((id) => reds.add(id)); } }
if (opt('passes') !== null) { failed++; console.error('Behaviour: --passes came to the end without all its rules, so none was repeated'); }
console.log(failed ? `Behaviour: ${failed} of ${ran} rules fail` : `Behaviour: all ${ran} rules hold`);
ended = true;
process.exit(failed ? 1 : 0);
