// What Grok Bot 1.11.1 draws otherwise than the 1.3.0 captures in fixtures/states (decision 0014).
// Read from pictures of the real app at 1x, 22 December 2026: about ±1 px, times ±80 ms. The pictures
// are not in git (they show the real app); `picture` is the picture's name in the record of that day.
// Places are in the 1040 x 760 window of oracle-turn-1040, rail from the left and panel from the right.
//
// Built one in BarkBot? Set its `built` to true, in the same pull request, and record the gate again.
//   built: false   not built yet: the case is judged on 1.3.0's look, and counted as waiting
//   built: true    the case is judged on 1.11.1's look, and 1.3.0's no longer passes
// The rules that keep this list honest are in versions.mjs (listProblems) and grok-1.11.1.test.mjs:
// `was` must be what the capture says, `states` must be every state where the case is scored, and a
// difference that is none, or that the app already shows while it is listed as not built, fails.
//
//   edits    [case, was, now, more]   the case's box then and now; more: { states, text, look, into } (into: the dialog it is in now)
//   gone     [case, was, states]      1.11.1 does not draw it
//   inside   { of, by, grow, states } everything in the pop-up whose box is `of` moves by `by`
//   whole    { role, row, names, seen }  a list read whole from our page, also where it is scrolled out of sight: every
//            name, in order, and no other; `seen` says for each state which row must be in sight
//   probes   what Gate A had no case for: { name, kind, area, was, now }, read by place, since the names
//            in 1.11.1 could not be read. A probe is a case only once it is built.
const DATE = '2026-12-22';
const at1040 = ['account-menu', 'composer-menu', 'connect-apps', 'edit-avatar', 'get-mobile', 'language-picker', 'new-bot-dialog', 'picture-viewer', 'picture-viewer-rest', 'settings', 'settings-computer', 'settings-permissions', 'settings-updates', 'turn-1040', 'voice-picker'];
const wide = ['main-1000', 'main-1280', 'main-1600', 'main-2000', 'main-800', 'main-820', 'main-880', 'main-980'];
const sent = ['ask-choice', 'choice-answered', 'file-sent', 'file-waiting', 'pictures-sent', 'pictures-waiting'];
const CARDS = [...at1040, ...wide];                                    // the panel on Activity
const PANEL = [...CARDS, 'library'];                                   // the panel, either tab
const RAIL = [...PANEL, ...sent, 'main-720', 'main-790', 'panel-closed'];   // the rail
const LANGUAGE = ['language-picker'], VOICE = ['voice-picker'];
const NO_PICKER = CARDS.filter((s) => ![...LANGUAGE, ...VOICE].includes(s));
const PICKERS = ['voice-picker', 'voice-picker-start', 'voice-picker-end'];
const LISTS = ['language-picker', 'language-picker-end'];

// Every language, from the two captures joined: language-picker has the first 18, language-picker-end the last 15.
const LANGUAGES = ['Auto-detect', 'English', 'Arabic (Egypt)', 'Arabic (Saudi Arabia)', 'Arabic (United Arab Emirates)', 'Bengali', 'Catalan', 'Chinese (Simplified)', 'Danish', 'Dutch', 'Finnish', 'French', 'German', 'Hindi', 'Hungarian',
  'Indonesian', 'Italian', 'Japanese', 'Korean', 'Polish', 'Portuguese (Brazil)', 'Portuguese (Portugal)', 'Russian', 'Spanish (Mexico)', 'Spanish (Spain)', 'Swedish', 'Thai', 'Turkish', 'Vietnamese'];
// Every voice, from the three captures of its picker joined.
const VOICES = ['Altair', 'Ara', 'Atlas', 'Aurora', 'Carina', 'Castor', 'Celeste', 'Cosmo', 'Eve', 'Helios', 'Helix', 'Iris', 'Kepler', 'Leo', 'Liora', 'Lumen', 'Luna', 'Lux', 'Naksh', 'Orion', 'Perseus', 'Rex', 'Rigel', 'Sal', 'Sirius', 'Ursa', 'Zagan', 'Zenith'];
const VOICE_DIALOG = { label: 'Voice', box: [716.5, 51, 300, 425.5] };

export const DIFFERENCES = [
  {
    id: 'panel-gear', item: 'F3', built: true, picture: 'h-rest', date: DATE,
    says: 'no gear', shows: 'a round gear button at the panel\'s top left, 36 across; its name could not be read',
    probes: [{ name: 'Gear', kind: 'control', side: 'panel', area: [722, 0, 58, 60], was: null, now: { box: [732, 12, 36, 36], fill: [31, 31, 31] }, states: CARDS }],
  },
  {
    // Ours, not a recording: the Library was never open on 1.11.1, and the gear has the place 1.3.0 gave Search.
    // Recorded one day? Then this entry takes what the picture shows.
    id: 'library-search', item: 'A3', built: true, picture: 'h-rest', date: DATE,
    says: 'Search at the Library\'s top left, 12 in', shows: 'the gear in that place on Activity; the Library was not recorded, so Search beside the gear, 8 apart, is our choice',
    edits: [
      ['control:Search', [732, 12, 36, 36], [776, 12, 36, 36], { states: ['library'] }],
      ['box:aside:Conversation details › div#1', [732, 12, 36, 36], [776, 12, 36, 36], { states: ['library'] }],
    ],
  },
  {
    id: 'routine-arrow', item: 'N3', built: true, picture: 'h-rest', date: DATE,
    says: 'an arrow at the right end of Create a routine', shows: 'no arrow',
    // Ours sits 4 to the left of 1.3.0's, which no gate scored; on its way out, it only has to be there (`any`).
    probes: [{ name: 'Create a routine arrow', kind: 'icon', side: 'right', area: [993, 281, 18, 16], was: { box: [997.5, 283.5, 12, 12], any: true }, now: null, states: CARDS }],
  },
  {
    // The first card and what is above it moved by 1 or less, inside Gate A's tolerance: no case here.
    id: 'panel-cards', item: 'F3', built: true, picture: 'h-rest', date: DATE,
    says: 'the cards start at y 267, 362 and 473', shows: 'more air between them: 268, 365 and 478',
    edits: [
      ['span:Computer', [748, 334, 62.5, 18], [748, 336, 62.5, 18], { states: CARDS }],
      ['box:aside:Conversation details › ul#2', [736, 362, 288, 61], [736, 365, 288, 61], { states: CARDS }],
      ["control:Bot's computer", [740.5, 366.5, 279, 52], [740.5, 369.5, 279, 52], { states: [...CARDS, 'hover-bot-s-computer'] }],
      ["bdi:Bot's computer", [748.5, 376.5, 94.7, 15.5], [748.5, 379, 94.7, 15.5], { states: CARDS }],
      ['bdi:Asleep', [748.5, 394, 39.2, 14.5], [748.5, 397, 39.2, 14.5], { states: [...CARDS, 'voice-picker-end'] }],
      ["box:control:Bot's computer › span#1", [947.5, 372.5, 64, 40], [947.5, 375.5, 64, 40], { states: CARDS }],
      ["box:control:Bot's computer › svg#1", [960.7, 373.7, 37.6, 37.6], [960.7, 376.7, 37.6, 37.6], { states: CARDS }],
      ['span:Voice chat', [748, 445, 65.5, 18], [748, 449, 65.5, 18], { states: CARDS }],
      ['box:aside:Conversation details › ul#3', [736, 473, 288, 69], [736, 478, 288, 69], { states: CARDS }],
      ['span:Voice', [748.5, 484.5, 34.7, 15.5], [748.5, 489, 34.7, 15.5], { states: CARDS }],
      ['control:Voice', [935.5, 480.5, 81, 24], [935.5, 485.5, 81, 24], { states: [...CARDS, 'hover-voice'] }],
      ['span:Helix 1.0x', [942.5, 483.5, 55, 18], [942.5, 488.5, 55, 18], { states: CARDS }],
      ['span:Language', [748.5, 514.5, 60.7, 15.5], [748.5, 519.5, 60.7, 15.5], { states: CARDS }],
      ['control:Language', [917.4, 510.5, 99.1, 24], [917.4, 515.5, 99.1, 24], { states: [...CARDS, 'hover-language'] }],
      ['span:Auto-detect', [924.4, 514.5, 73.1, 15.5], [924.4, 519.5, 73.1, 15.5], { states: CARDS }],
    ],
    // The pop-ups hang on their rows, so they go down with them.
    inside: [
      { of: [716.5, 92, 300, 384.5], by: [0, 5], states: PICKERS },
      { of: [785.5, 146.5, 230.9, 360], by: [0, 5], states: LISTS },
    ],
  },
  {
    id: 'voice-row', item: 'N4', built: true, picture: 'h-voicerow-open', date: DATE,
    says: 'two rows: Voice «Helix 1.0x» and Language', shows: 'one row, Voice «Helix»; speed and Language are both inside its picker',
    edits: [
      ['box:aside:Conversation details › ul#3', [736, 473, 288, 69], [736, 473, 288, 39], { states: CARDS }],
      ['control:Voice', [935.5, 480.5, 81, 24], [960.5, 480.5, 56, 24], { states: [...CARDS, 'hover-voice'] }],
      ['span:Helix 1.0x', [942.5, 483.5, 55, 18], [967.5, 483.5, 30, 18], { states: CARDS, text: 'Helix' }],
      // Lit while the picker is open, as h-voicerow-open shows it and as 1.3.0 has it in voice-picker. The language list
      // itself, open, was not recorded on 1.11.1: that the row is lit then too follows from the list being the picker's own.
      ['control:Voice', [935.5, 480.5, 81, 24], [935.5, 480.5, 81, 24], { states: LANGUAGE, look: { 'background-color': 'rgba(245, 245, 245, 0.04)' } }],
      // With the picker open, Language is its last row (the 5 of panel-cards is not in these).
      ['span:Language', [748.5, 514.5, 60.7, 15.5], [730.5, 448.5, 60.7, 15.5], { states: [...VOICE, ...LANGUAGE], into: VOICE_DIALOG }],
      ['control:Language', [917.4, 510.5, 99.1, 24], [908, 444.5, 99.1, 24], { states: [...VOICE, ...LANGUAGE], into: VOICE_DIALOG }],
      ['span:Auto-detect', [924.4, 514.5, 73.1, 15.5], [915, 448.5, 73.1, 15.5], { states: [...VOICE, ...LANGUAGE], into: VOICE_DIALOG }],
    ],
    gone: [
      ['span:Language', [748.5, 514.5, 60.7, 15.5], NO_PICKER],
      ['control:Language', [917.4, 510.5, 99.1, 24], [...NO_PICKER, 'hover-language']],
      ['span:Auto-detect', [924.4, 514.5, 73.1, 15.5], NO_PICKER],
    ],
    // The picker's first and last voices (-start, -end) were not recorded: the same list, the same step.
    inside: [{ of: [716.5, 92, 300, 384.5], by: [0, -41], grow: 41, states: PICKERS }],
    // The language list, open, was not recorded on 1.11.1. Its place there is unknown, so our whole list is read
    // and judged by names, order, number, size and look, not by place, and boxes of ours in `zone` are counted, not failed.
    unplaced: [{ of: [785.5, 146.5, 230.9, 360], zone: [716, 0, 324, 760], states: LISTS }],
    // The move takes the picker's first cards out of the window; and a list in an unknown place can lie partly outside it.
    whole: [
      { role: 'listbox', row: 'option', names: LANGUAGES, seen: { 'language-picker': 'Auto-detect', 'language-picker-end': 'Vietnamese' } },
      { role: 'radiogroup', row: 'radio', names: VOICES, seen: { 'voice-picker': 'Helix', 'voice-picker-start': 'Altair', 'voice-picker-end': 'Zenith' } },
    ],
  },
  {
    id: 'rail-buttons', item: 'F1', built: true, picture: 'h-newbot', date: DATE,
    says: 'New Bot\'s centre at y 644, 34 above Connect apps\'', shows: 'at y 638, 40 above it; Connect apps itself has not moved (678)',
    edits: [
      ['control:New Bot', [29.8, 630, 28, 28], [29.8, 624, 28, 28], { states: [...RAIL, 'hover-new-bot'] }],
      ['div:New Bot', [14, 598, 59.3, 24], [14, 592, 59.3, 24], { states: ['hover-new-bot'] }],
    ],
  },
  {
    id: 'account-button', item: 'F1', built: true, picture: 'h-acct', date: DATE,
    says: 'the account button is 54 square, from y 698', shows: '44 square, from y 704; the square behind it on hover shows its size',
    edits: [['control:Open account menu', [16.8, 698, 54, 54], [21.8, 704, 44, 44], { states: [...RAIL, 'hover-open-account-menu'] }]],
  },
  {
    id: 'main-bot-dot', item: 'F1', built: true, picture: 'h-rest', date: DATE,
    says: 'an orange dot, 12 across, on the main bot', shows: 'no mark of its own; the blue dot on it in the pictures is the ordinary unread dot, 8 across',
    probes: [{ name: 'Main bot dot', kind: 'fill', side: 'left', area: [44, 75, 24, 24], was: { box: [49.8, 81, 12, 12], fill: [246, 148, 18] }, now: null, states: RAIL }],
  },
];

// Seen on 1.11.1 and new since 1.3.0, or never captured on it, with no case in Gate A: [what, where it is seen, why Gate A does not judge it].
// Named here so that none is let through unsaid; each is judged by a person or a behaviour rule, never by this gate.
const HOVER = 'a hover or focus look 1.3.0 has no captured state for: the interaction rules judge it';
const SMALL = 'smaller than the 20 x 20 Gate A scores';
export const SEEN = [
  ['actions beside a message (react, reply, more) on hover', 'h-botmsg, h-ownmsg', HOVER],
  ['a picture tile brightens and has a toolbar of its own on hover', 'h-pic1', HOVER],
  ['a bot\'s face turns upright on hover, in the rail and in the panel', 'h-oracle, h-avatar', HOVER],
  ['the name pill lights up, and with the panel closed widens with a ›', 'h-pill', HOVER],
  ['the gear lights up to 44', 'h-gear', HOVER],
  ['Hide turns white', 'h-hide', HOVER],
  ['the panel\'s edge draws a line', 'h-paneledge', HOVER],
  ['Jump to newest lights up to 44', 'h-jump', HOVER],
  ['tooltips come after about 0.3 s', 'h-newbot, h-avatar', HOVER],
  ['a blue ring on what the keyboard has reached', 't-00 to t-18', HOVER],
  ['the focused message box has a brighter edge', 'h-prompt', HOVER],
  ['the icons of New Bot, Connect apps and Create a routine are 1 to 4 px larger (ours are drawn as large), the first two half a pixel left of their button\'s middle', 'h-rest', `${SMALL}: scripts/lib/frame-1111.mjs holds them`],
  ['the + in the message box is 13.4 across with a line of 2, the microphone 10 x 13 with a filled head, the pencil 12.5 (ours are as large, in drawings of our own)', 'h-rest, h-avatar', `${SMALL}: scripts/lib/frame-1111.mjs holds them`],
  ['the + stands 8 from the message box\'s edge, the microphone and voice chat 8 from the other, where 1.3.0 had its 0.5 border on top', 'h-rest', 'half a pixel, under the 1 px Gate A allows: scripts/lib/frame-1111.mjs holds it'],
  ['a blue dot on the account picture', 'h-rest', 'may be a status (an update was waiting), so it is not taken for the look'],
  ['in New Bot and the avatar editor the 13 shapes are drawn in the picked colour', 'film-newbot, film-avatar', 'art: Gate A scores its box, not its drawing; scripts/lib/shape-grid.mjs holds it'],
  ['the picked shape has a 1 px ring along its outline, 3 out, rgb 78 on 31, as the picked dot has; ours is stronger on purpose (parity F12, N5)', 'film-newbot, film-avatar', 'Gate A scores the 44 square it is cut from, by its place and that it paints, not its look; shape-grid.mjs and contrast.test.mjs hold it'],
  ['faces have eyes, and the open bot\'s picture is a slanted square', 'h-rest', 'art: Gate A scores its box, not its drawing'],
  ['the Voice picker has a line under Speed and over Language, and stops on the slider', 'h-voicerow-open', `${SMALL}: scripts/lib/voice-window.mjs holds them`],
  ['whether the gear shares the Library tab\'s top row, where 1.3.0 has Search in the gear\'s very place', 'h-libtab', 'not recorded: the Library tab was pointed at, not opened; ours keeps both (library-search above)'],
  ['the page behind the gear, on General', 'botpage', 'no 1.3.0 state to start from: scripts/lib/bot-page.mjs judges its places and what it does'],
  ['that page\'s Knowledge tab, what its Share shares, and how it opens and closes', 'botpage', 'not recorded: ours says so or does it at once'],
  ['that page\'s Add a one-line description, and its card about your own connectors', 'botpage', 'ours has neither yet: the line is left out, the card says so'],
];
