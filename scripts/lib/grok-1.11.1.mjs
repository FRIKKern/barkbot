// What Grok Bot 1.11.1 draws otherwise than the 1.3.0 captures in fixtures/states (decision 0014).
// Read from pictures of the real app at 1x, 22 December 2026: about ±1 px, times ±80 ms. The pictures
// are not in git (they show the real app); `picture` is the picture's name in the record of that day.
// Places are in the 1040 x 760 window of oracle-turn-1040, rail from the left and panel from the right. The column's
// width was read a day later, in windows 1042 and 1440 wide with the panel open and closed; its places are each state's own.
//
// Built one in BarkBot? Set its `built` to true, in the same pull request, and record the gate again.
//   built: false   not built yet: the case is judged on 1.3.0's look, and counted as waiting
//   built: true    the case is judged on 1.11.1's look, and 1.3.0's no longer passes
// The rules that keep this list honest are in versions.mjs (listProblems) and grok-1.11.1.test.mjs:
// `was` must be what the capture says, `states` must be every state where the case is scored, and a
// difference that is none, or that the app already shows while it is listed as not built, fails.
//
//   edits    [case, was, now, more]   the case's box then and now; more: { states, text, look, ours, into } (into: the dialog it is in now;
//                                     ours: why this look, or these words, are ours on purpose and not 1.11.1's)
//   gone     [case, was, states, why] 1.11.1 does not draw it. That case only: what it holds stays checked, unless it has a line too
//   inside   { of, by, grow, states } everything in the pop-up whose box is `of` moves by `by`
//   added    [what, box, states, case] 1.11.1 draws it and 1.3.0 does not; ours must have it at that place: a word by its case, else a painted box
//   whole    { role, row, names, seen }  a list read whole from our page, also where it is scrolled out of sight: every
//            name, in order, and no other; `seen` says for each state which row must be in sight. `own`: { name, after, why }, a row
//            the captures do not have and we add on purpose; `names` stays what they show
//   column   { widest, at: { state: { was, now } } }  the conversation's column, [x, width]: every row in it goes along, the bot's
//            by its left edge and your own by its right. `at` must hold every state whose column was wider, and no other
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

// New Bot on 1.11.1, from film-newbot: one frame in 0.48 of the window's size, so ±2; what sits in a row is set evenly.
// The size of a control that is not seen (a shape's square, the width a word stands in) is ours; its middle is the picture's.
const NEW_BOT = ['new-bot-dialog'], EDITOR = ['edit-avatar'];
const SHAPES = ['blob', 'cloud', 'square', 'sparkle', 'clover', 'heart', 'flower', 'teardrop', 'tablet', 'wedge', 'house', 'star', 'hex'];
const COLOURS = ['Black', 'Brown', 'Red', 'Orange', 'Yellow', 'Green', 'Cyan', 'Blue', 'Violet', 'Magenta', 'Gray'];
// 1.3.0's rows: 5, 5, 3 shapes of 48, 6 and 5 dots of 32, 8 apart, from the group's own corner.
const shapeWas = (i, x, y) => [x + 56 * (i % 5) + (i > 9 ? 56 : 0), y + 56 * Math.floor(i / 5), 48, 48];
const dotWas = (i, x, y) => [x + 40 * (i % 6) + (i > 5 ? 20 : 0), y + 40 * Math.floor(i / 6), 32, 32];
// 1.11.1's: a clear yellow is the sixth, so Green and the rest move one on. The gate knows a dot by its name, and Yellow is now that one.
const later = (i) => i + (i > 3 ? 1 : 0);
const shapeNow = (i) => [330.5 + 55.17 * (i % 7) + (i > 6 ? 27.58 : 0), 401 + 56 * Math.floor(i / 7), 48, 48];
const dotNow = (i) => [331.5 + 31.42 * later(i), 530, 31.4, 32];
// A control's own case, and the box it draws: a shape's picture round its middle, a dot 24 across in it.
// Create before there is a name: 1.11.1's word is faint too, how faint the film is too coarse to say.
const FAINT = { look: { color: 'rgba(245, 245, 245, 0.54)' }, ours: '1.3.0\'s 30% reads under 3:1; ours reads 4.7:1 (parity N5)' };
const inIt = (b, w) => [b[0] + (b[2] - w) / 2, b[1] + (b[3] - w) / 2, w, w];
const both = (name, inner, w, was, now, states) => [[`control:${name}`, was, now, { states }], [`box:control:${name} › ${inner}#1`, inIt(was, w), inIt(now, w), { states }]];
const NO_PICKER = CARDS.filter((s) => ![...LANGUAGE, ...VOICE].includes(s));
const IN_PICKER = 'the row is inside the Voice picker now: voice-picker and language-picker check it there';
const PICKERS = ['voice-picker', 'voice-picker-start', 'voice-picker-end'];
const LISTS = ['language-picker', 'language-picker-end'];

// Every language, from the two captures joined: language-picker has the first 18, language-picker-end the last 15.
const LANGUAGES = ['Auto-detect', 'English', 'Arabic (Egypt)', 'Arabic (Saudi Arabia)', 'Arabic (United Arab Emirates)', 'Bengali', 'Catalan', 'Chinese (Simplified)', 'Danish', 'Dutch', 'Finnish', 'French', 'German', 'Hindi', 'Hungarian',
  'Indonesian', 'Italian', 'Japanese', 'Korean', 'Polish', 'Portuguese (Brazil)', 'Portuguese (Portugal)', 'Russian', 'Spanish (Mexico)', 'Spanish (Spain)', 'Swedish', 'Thai', 'Turkish', 'Vietnamese'];
// Every voice, from the three captures of its picker joined.
const VOICES = ['Altair', 'Ara', 'Atlas', 'Aurora', 'Carina', 'Castor', 'Celeste', 'Cosmo', 'Eve', 'Helios', 'Helix', 'Iris', 'Kepler', 'Leo', 'Liora', 'Lumen', 'Luna', 'Lux', 'Naksh', 'Orion', 'Perseus', 'Rex', 'Rigel', 'Sal', 'Sirius', 'Ursa', 'Zagan', 'Zenith'];
const VOICE_DIALOG = { label: 'Voice', box: [716.5, 51, 300, 425.5] };

// The conversation and the message box, read on 1.11.1 as [window, panel, from, to]: 1042 closed 181-949, 1440 closed 380-1148,
// 1440 open 220-988, and 1042 open 104-706, which is all the room there is. So: 768 at most, in the middle of the room between
// the rail (88) and the panel or the window's edge. That room, by state: 88-960, 88-1280, 88-1680 and 88-1040.
const COLUMN = {
  'main-1280': { was: [104, 840], now: [140, 768] },      // the middle is 524
  'main-1600': { was: [204, 960], now: [300, 768] },      // 684
  'main-2000': { was: [404, 960], now: [500, 768] },      // 884
  'panel-closed': { was: [104, 920], now: [180, 768] },   // 564
};
// The message box in it. 1.3.0 had its buttons 8.5 in, 1.11.1 has them 8 in (h-rest: 112, 148, 634 and 670 in a box from 104 to 706).
const boxIn = ([x, w], edge) => ({
  'box:page › div#1': [x, 700, w, 44],
  'control:Composer actions': [x + edge, 707.5, 28, 28],
  'control:Prompt': [x + edge + 36, 712, w - 2 * edge - 108, 20],
  'control:Start voice input': [x + w - edge - 64, 707.5, 28, 28],
  'control:Start voice chat': [x + w - edge - 28, 707.5, 28, 28],
});

// The picture viewer, read from two pictures in a window of 1042: a 256 picture from 437,194, its name's middle at 558, the strip from
// 598, the panel from 285,660 to 845,752. Its middle is that of the room right of the rail, so in 1040 all of it but the bar is 1 further left.
const VIEWERS = ['picture-viewer', 'picture-viewer-rest'];
const thumb = (n) => 428 + 56 * (n - 1);
const BARE = { states: VIEWERS, look: { 'background-color': 'rgba(0, 0, 0, 0)', color: 'rgba(245, 245, 245, 0.64)' } };

const OUR_NAME = 'a person is in BarkBot, not in Grok Bot, so our app says its own name wherever they meet it';

export const DIFFERENCES = [
  {
    id: 'new-bot', item: 'N5', built: true, picture: 'film-newbot', date: DATE,
    says: 'one flat card, 579 tall: title at the left, 5, 5 and 3 shapes, 6 and 5 dots, small buttons at the right under a line',
    shows: '524 tall on the page\'s own ground: title in the middle, labels Name and Avatar, a card with 7 and 6 shapes, a line and 12 dots, two buttons that share the width, no line over them',
    edits: [
      ['control:Close dialog', [697.5, 101, 32, 32], [690, 135, 32, 32], { states: NEW_BOT }],
      ['h2:Create new Bot', [316.5, 107, 101.3, 22], [316.5, 140, 407, 22], { states: NEW_BOT, look: { 'font-size': '17px' } }],
      ['box:page › svg#1', [446.4, 135.9, 147.2, 147.2], [455.6, 183.6, 128.8, 128.8], { states: NEW_BOT }],
      ['control:Bot name#2', [316.5, 273.5, 407, 35], [316.5, 315, 407, 38], { states: NEW_BOT, look: { 'background-color': 'rgb(31, 31, 31)', 'border-radius': '12px' } }],
      ...SHAPES.flatMap((s, i) => both(`${s} character shape`, 'svg', 55.2, shapeWas(i, 384, 330.5), shapeNow(i), NEW_BOT)),
      ...COLOURS.flatMap((c, i) => both(`${c} character color`, 'span', 24, dotWas(i, 404, 516.5), dotNow(i), NEW_BOT)),
      ['control:Cancel', [580.9, 625, 70.2, 32], [316.5, 594, 199.5, 32], { states: NEW_BOT }],
      ['span:Cancel', [592.9, 631, 46.2, 20], [393.2, 600, 46.2, 20], { states: NEW_BOT }],
      ...[[NEW_BOT, FAINT], [['new-bot-named'], {}]].flatMap(([states, more]) => [
        ['control:Create', [659.1, 625, 68.4, 32], [524, 594, 199.5, 32], { states, ...more }],
        ['span:Create', [671.1, 631, 44.4, 20], [601.6, 600, 44.4, 20], { states, ...more }],
      ]),
    ],
    // The foot with its line. Cancel and Create, which it holds, are still there (above), so they stay checked.
    gone: [['box:page › div#3', [300.5, 612.5, 439, 56.5], NEW_BOT, 'no line and no ground of its own under the buttons']],
    added: [
      ['the label Name', [316.5, 292, 407, 18], NEW_BOT, 'label:Name'],
      ['the label Avatar', [316.5, 364, 407, 18], NEW_BOT, 'span:Avatar'],
      ['the card under the looks', [316.5, 386, 407, 190], NEW_BOT],
      ['the line over the dots', [330.5, 519, 379, 56], NEW_BOT],
      ['the twelfth dot, orange-yellow, before the clear yellow', [460.9, 534, 24, 24], NEW_BOT],
    ],
  },
  {
    id: 'twelfth-colour', item: 'F12', built: true, picture: 'film-avatar', date: DATE,
    says: '11 dots in the avatar editor, the fifth orange-yellow', shows: '12: a clear yellow is the sixth, and Green and the rest move one on; the same rows of 6 (the film is in 0.9 of the window\'s size)',
    edits: COLOURS.slice(4).flatMap((c, k) => both(`${c} character color`, 'span', 24, dotWas(k + 4, 764, 385), [764 + 40 * (later(k + 4) % 6), 385 + 40 * Math.floor(later(k + 4) / 6), 32, 32], EDITOR)),
    added: [['the twelfth dot, orange-yellow, before the clear yellow', [928, 389, 24, 24], EDITOR]],
  },
  {
    id: 'panel-gear', item: 'F3', built: true, picture: 'h-rest', date: DATE,
    says: 'no gear', shows: 'a round gear button at the panel\'s top left, 36 across; its name could not be read',
    probes: [{ name: 'Gear', kind: 'control', side: 'panel', area: [722, 0, 58, 60], was: null, now: { box: [732, 12, 36, 36], fill: [31, 31, 31] }, states: CARDS }],
  },
  {
    // Ours, not a recording: an empty Library was never seen on 1.11.1, and the gear has the place 1.3.0 gave Search. One
    // with things in it was (film-libtab's last frame, from the tabs down): its field stands under the tabs (Details.tsx).
    // An empty one recorded one day? Then this entry takes what the picture shows.
    id: 'library-search', item: 'A3', built: true, picture: 'h-rest', date: DATE,
    says: 'Search at the Library\'s top left, 12 in', shows: 'the gear in that place on Activity; an empty Library was not recorded, so Search beside the gear, 8 apart, is our choice there',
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
      ['span:Language', [748.5, 514.5, 60.7, 15.5], NO_PICKER, IN_PICKER],
      ['control:Language', [917.4, 510.5, 99.1, 24], [...NO_PICKER, 'hover-language'], IN_PICKER],
      ['span:Auto-detect', [924.4, 514.5, 73.1, 15.5], NO_PICKER, IN_PICKER],
    ],
    // The picker's first and last voices (-start, -end) were not recorded: the same list, the same step.
    inside: [{ of: [716.5, 92, 300, 384.5], by: [0, -41], grow: 41, states: PICKERS }],
    // The language list, open, was not recorded on 1.11.1. Its place there is unknown, so our whole list is read
    // and judged by names, order, number, size and look, not by place, and boxes of ours in `zone` are counted, not failed.
    unplaced: [{ of: [785.5, 146.5, 230.9, 360], zone: [716, 0, 324, 760], states: LISTS }],
    // The move takes the picker's first cards out of the window; and a list in an unknown place can lie partly outside it.
    whole: [
      { role: 'listbox', row: 'option', names: LANGUAGES, seen: { 'language-picker': 'Auto-detect', 'language-picker-end': 'Vietnamese' },
        own: [{ name: 'Norwegian', after: 'Korean', why: 'the real app has none: ours, for those who speak and are read to in Norwegian' }] },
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
  {
    id: 'viewer', item: 'A2', built: true, picture: 'viewer-fitted, viewer-one-press', date: '2026-12-23',
    says: 'near-black, the name in a pill in the middle, three round buttons 44 apart, the message box alone at the foot',
    shows: 'the page\'s own ground with a line under the top, the name at the left after a small mark, three bare buttons 36 apart; the picture 19 higher, its name 46 and the strip 38; a panel round the message box with the bot\'s face, its last words and an arrow',
    edits: [
      ['span:green.png', [529.8, 20, 68.4, 20], [140, 20, 68.4, 20], { states: ['picture-viewer'] }],
      ['span:blue.png', [534.9, 20, 58.2, 20], [140, 20, 58.2, 20], { states: ['picture-viewer-rest'] }],
      ['control:Mark up image', [904, 12, 36, 36], [920, 12, 36, 36], BARE],
      ['control:Download media', [948, 12, 36, 36], [956, 12, 36, 36], BARE],
      ['control:Back to chat', [992, 12, 36, 36], [992, 12, 36, 36], BARE],
      ['span:green.png · 2 / 5', [516.3, 588, 95.4, 32], [516.3, 542, 95.4, 32], { states: ['picture-viewer'] }],
      ['span:blue.png · 3 / 5', [520.6, 588, 86.8, 32], [520.6, 542, 86.8, 32], { states: ['picture-viewer-rest'] }],
      ...[1, 2, 3, 4, 5].flatMap((n) => [
        [`control:View media ${n} of 5`, [thumb(n), 636, 48, 48], [thumb(n), 598, 48, 48], { states: VIEWERS }],
        // The shown one: the picture right up to a line of 1, where 1.3.0 had a line of 2 and 2 of air.
        ...VIEWERS.map((s, i) => [`box:control:View media ${n} of 5 › img#1`, ...(n === i + 2 ? [[thumb(n) + 4, 640, 40, 40], [thumb(n) + 1, 599, 46, 46]] : [[thumb(n) + 0.5, 636.5, 47, 47], [thumb(n) + 0.5, 598.5, 47, 47]]), { states: [s] }]),
      ]),
    ],
    // It takes a press now, so it is a control, whose name could not be read: looked for by its place.
    gone: [['box:page › img#1', [436, 213, 256, 256], VIEWERS, 'the picture is a control, 19 higher: the probe looks for it there']],
    probes: [{ name: 'Picture', kind: 'control', side: 'left', area: [500, 290, 130, 60], was: null, now: { box: [436, 194, 256, 256] }, states: VIEWERS }],
    added: [
      ['the mark before a picture\'s name', [108, 18, 24, 24], VIEWERS],
      ['the panel round the message box', [284, 660, 560, 92], VIEWERS],
      ['the bot\'s face by its last words', [300, 671, 22, 22], VIEWERS],
    ],
  },
  {
    id: 'column', item: 'F10', built: true, picture: 'closed-1440, open-1440, closed-1042', date: '2026-12-23',
    says: 'the conversation and the message box are up to 960 wide', shows: 'up to 768, in the middle of the room between the rail and the panel; where that room is less, all of it but 16 a side, as before',
    column: { widest: 768, at: COLUMN },
    edits: Object.entries(COLUMN).flatMap(([state, { was, now }]) => { const to = boxIn(now, 8); return Object.entries(boxIn(was, 8.5)).map(([key, box]) => [key, box, to[key], { states: [state] }]); }),
  },
  {
    // Not a difference of 1.11.1's: a name of ours, in the three places where the captures read «Grok Bot» as a text. Each is still checked for its
    // place and look, by its new words; the old ones no longer pass. The control round the menu's row takes its name from the row's words.
    id: 'our-name', item: 'F8', built: true, picture: 'none: the name is ours', date: '2026-12-25',
    says: 'the app calls itself Grok Bot', shows: 'BarkBot, as ours is called',
    edits: [
      ['span:Get Grok Bot for mobile', [54, 516.5, 177, 18], [54, 516.5, 177, 18], { states: ['account-menu'], text: 'Get BarkBot for mobile', ours: OUR_NAME }],
      // 5.5 shorter in our font (173.0 and 167.5), and in the middle as before.
      ['h2:Grok Bot on your phone', [434.9, 481.5, 170.1, 20], [437.6, 481.5, 164.6, 20], { states: ['get-mobile'], text: 'BarkBot on your phone', ours: OUR_NAME }],
      // 96 for the words in our font, and the 17.8 a group's title has after it.
      ['h3:Grok Bot updates', [301, 132, 117, 16], [301, 132, 113.8, 16], { states: ['settings-updates'], text: 'BarkBot updates', ours: OUR_NAME }],
    ],
  },
];

// Checks in a record (parity/gate-a) that Gate A no longer makes, for another reason than a line above: [check, states, why].
// A run that misses a recorded check no line explains is refused, also when its count went up (missingChecks in versions.mjs).
export const DROPPED = [];

// Seen on 1.11.1 and new since 1.3.0, or never captured on it, with no case in Gate A: [what, where it is seen, why Gate A does not judge it].
// Named here so that none is let through unsaid; each is judged by a person or a behaviour rule, never by this gate.
const HOVER = 'a hover or focus look 1.3.0 has no captured state for: the interaction rules judge it';
const SMALL = 'smaller than the 20 x 20 Gate A scores';
export const SEEN = [
  ['the picture viewer\'s ground, the line under its top, the bot\'s last words and the arrow by them', 'viewer-fitted', '1.3.0\'s capture does not say what lies behind the viewer, and words are the conversation\'s: scripts/lib/viewer-1111.mjs holds them'],
  ['one press on a picture in the viewer draws it 2.5 times as large, its top cut under the line', 'viewer-one-press', 'no 1.3.0 state to start from: scripts/lib/viewer-1111.mjs judges it'],
  ['what the arrow by the bot\'s last words does, and how the picture moves as it grows', 'viewer-fitted, viewer-one-press', 'not recorded: ours opens the whole message, and draws the picture large at once'],
  ['a sent picture\'s own menu has one row, Download', 'menu-tile', 'no 1.3.0 state to start from: scripts/lib/message-actions.mjs judges ours, which has Copy too'],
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
  ['the bot\'s name in the panel has that ring too, and its picture darkens under a lit pencil', 'films/tabs, Tab 3 and Tab 2', `${HOVER}: scripts/lib/keyboard-ring.mjs and avatar-pencil.mjs`],
  ['a soft shade under a question\'s card and under a file\'s', 'h-rest, t-12', 'Gate A reads a card\'s shadow from the capture itself, which has none: scripts/lib/card-look.mjs and main-view.test.mjs hold ours, on a layer of its own'],
  ['a bot with no look is 119, where 1.3.0 had 108', 'h-rest, h-oracle', 'art: Gate A scores its box, not its drawing; scripts/lib/card-look.mjs holds it'],
  ['the face is cut away 2 round the unread dot, and the line under the main bot is 54 wide', 'h-rest', `${SMALL}: scripts/lib/card-look.mjs holds the dot, main-view.test.mjs both`],
  ['the focused message box has a brighter edge', 'h-prompt', HOVER],
  ['the icons of New Bot, Connect apps and Create a routine are 1 to 4 px larger (ours are drawn as large), the first two half a pixel left of their button\'s middle', 'h-rest', `${SMALL}: scripts/lib/frame-1111.mjs holds them`],
  ['the + in the message box is 13.4 across with a line of 2, the microphone 10 x 13 with a filled head, the pencil 12.5 (ours are as large, in drawings of our own)', 'h-rest, h-avatar', `${SMALL}: scripts/lib/frame-1111.mjs holds them`],
  ['the + stands 8 from the message box\'s edge, the microphone and voice chat 8 from the other, where 1.3.0 had its 0.5 border on top', 'h-rest', 'half a pixel, under the 1 px Gate A allows: scripts/lib/frame-1111.mjs holds it'],
  ['a blue dot on the account picture', 'h-rest', 'may be a status (an update was waiting), so it is not taken for the look'],
  ['in New Bot and the avatar editor the 13 shapes are drawn in the picked colour', 'film-newbot, film-avatar', 'art: Gate A scores its box, not its drawing; scripts/lib/shape-grid.mjs holds it'],
  ['the picked shape has a 1 px ring along its outline, 3 out, rgb 78 on 31, as the picked dot has; ours is stronger on purpose (parity F12, N5)', 'film-newbot, film-avatar', 'Gate A scores the 44 square it is cut from, by its place and that it paints, not its look; shape-grid.mjs and contrast.test.mjs hold it'],
  ['faces have eyes, and the open bot\'s picture is a slanted square', 'h-rest', 'art: Gate A scores its box, not its drawing'],
  ['the Voice picker has a line under Speed and over Language, and stops on the slider', 'h-voicerow-open', `${SMALL}: scripts/lib/voice-window.mjs holds them`],
  ['whether the gear shares the Library tab\'s top row, where 1.3.0 has Search in the gear\'s very place', 'h-libtab', 'not recorded: the one picture of an open Library, with things in it, starts at the tabs and has its search field under them; ours keeps the gear, and an empty Library both (library-search above)'],
  ['the page behind the gear, on General', 'botpage', 'no 1.3.0 state to start from: scripts/lib/bot-page.mjs judges its places and what it does'],
  ['that page\'s Knowledge tab, what its Share shares, and how it opens and closes', 'botpage', 'not recorded: ours says so or does it at once'],
  ['that page\'s description field, open: how it looks and saves', 'botpage', 'not recorded: only the empty line was seen, so ours goes as the Bot name does'],
  ['that page\'s card about your own connectors', 'botpage', 'ours has none yet, and the card says so'],
];
