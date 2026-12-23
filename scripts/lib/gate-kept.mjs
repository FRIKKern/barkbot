// Every check Gate A reports as a ✗ today, and why a person would accept it. A ✗ with no line here fails the gate, and
// so does a line whose ✗ is gone, is no longer made, or says something else than `off`: then it is mended (take the
// line out) or it is another difference (look at it anew). The checks themselves are as strict as before.
//
//   kind   'on purpose'     we could draw it as the real app does and do not: readable or honest before alike
//          'our scene'      what the test shows differs (placeholder words, our own version), not how the app draws it
//          'old recording'  the capture is older than the real app is now, or does not show enough to build from
//   off    what the ✗ says; a place may differ by 1 pt (another machine's text), anything else is held word for word, also
//          where one ✗ says both. One line explains one ✗ in each of its states, never two under one name
//
// The measure is Grok Bot 1.11.1 where it was recorded (grok-1.11.1.mjs). Settings, the account menu, Connect apps and
// what a picture does under Mark up were not, so there it is 1.3.0; the six states that send something are 1.2.3's.
import { readFileSync } from 'node:fs';

const SENT = ['ask-choice', 'choice-answered', 'file-sent', 'file-waiting', 'pictures-sent', 'pictures-waiting'];
const FONT = 'the font is ours (decision 0013): the same words, 2 to 4 pt wider. A spacing fitted to one captured time would miss the next one';
const SWITCH = 'an off switch must be seen, and seen as a switch: the real 4% reads 1.1:1 on the card, 35% is the least that reads 3:1 (settings.css, WCAG 1.4.11)';
const TRACK = 'background-color rgba(245, 245, 245, 0.35) ≠ rgba(245, 245, 245, 0.04)';
const USAGE = 'the figure is placeholder words of the captured length, never real usage; in our font they are 12 narrower, and the label beside them takes the room';
const CARD = '1.3.0\'s card is 50 taller than ours and has no button at its right; what fills the 50 lies below the capture\'s foot, unseen. Ours stays 1.2.3\'s until it is recorded scrolled down, rather than guessed';
const VERSION = 'the page shows BarkBot\'s own version, which the gate sets to 0000000, not Grok\'s 1.3.0';
const TOP = 'the file card is scrolled out over the window\'s top but for its last pixel, and ours lies up to 1 pt from the capture\'s there';

export const KEPT = [
  { states: ['settings'], check: 'control:Send with ⌘↵', kind: 'on purpose', off: TRACK, why: SWITCH },
  { states: ['settings-computer'], check: 'control:Read texts', kind: 'on purpose', off: TRACK, why: SWITCH },
  { states: ['settings-computer'], check: 'control:Send texts', kind: 'on purpose', off: TRACK, why: SWITCH },
  { states: ['file-sent', 'pictures-sent'], check: 'time', kind: 'on purpose', off: 'x off by -2.1; width off by 4.1', why: FONT },
  { states: ['pictures-waiting'], check: 'time', kind: 'on purpose', off: 'x off by -1.2; width off by 2.3', why: FONT },
  { states: ['connect-apps'], check: 'span:27', kind: 'on purpose', off: 'box off by 1.6,0,-3.2,0', why: 'the day in the calendar\'s icon, in our font: its digits are narrower, and the number changes every day (decision 0013\'s reason)' },
  { states: ['pictures-waiting'], check: 'box:extra › alert@254,574,300,28', kind: 'on purpose', off: 'extra: the oracle draws no box here', why: 'five pictures wait and a message takes four (Barkpark\'s limit): ours says so in a line, the real app has no such limit to tell' },
  { states: ['file-waiting'], check: 'p:What does this file say?', kind: 'on purpose', off: 'missing', why: 'words put in the box by the app stand in a div, not a p: a browser reads a blank line round each p, so messages that came back together would be sent with empty lines nobody wrote. A p in the box has no margin, so the look is the same' },

  { states: ['account-menu'], check: 'span:Weekly usage', kind: 'our scene', off: 'box off by 0,0,12.3,0', why: USAGE },
  { states: ['account-menu'], check: 'box:control:Weekly usage › span#1', kind: 'our scene', off: 'box off by 12.3,0,-12.3,0', why: USAGE },
  { states: ['settings-updates'], check: 'span:Version', kind: 'our scene', off: 'box off by 0,0,30.2,0', why: VERSION },
  { states: ['settings-updates'], check: 'bdi:1.3.0', kind: 'our scene', off: 'missing', why: VERSION },
  { states: ['settings-updates'], check: "span:You're up to date", kind: 'our scene', off: 'missing', why: 'ours says it only when a check has answered, and the scene has made none' },
  { states: ['main-720'], check: 'card#1 parts', kind: 'our scene', off: 'text(3) 0 ≠ 1', why: `${TOP}: the file's size has half a pixel left in the capture and none in ours` },
  { states: ['main-720'], check: 'card#1 text(3)#1', kind: 'our scene', off: 'missing', why: `${TOP}: the file's size has half a pixel left in the capture and none in ours` },
  { states: ['choice-answered'], check: 'card#1 parts', kind: 'our scene', off: 'box 2 ≠ 1', why: `${TOP}: a last pixel of the page mark shows in ours. The capture's list stood half a point short of its end` },

  { states: SENT, check: 'box:extra › header@88,0,632,60', kind: 'old recording', off: 'extra: the oracle draws no box here', why: 'the fade behind the name at the top. These six are 1.2.3\'s, which has the same fade in the same place, but its recordings do not say which boxes lie over others (position), so the check cannot see it there. In 1.3.0\'s states it is seen, and passes' },
  { states: ['settings-computer'], check: "span:Update Bot's computer", kind: 'old recording', off: 'box off by 0,-1.5,0,-0.5', why: CARD },
  { states: ['settings-computer'], check: 'box:page › div#6', kind: 'old recording', off: 'box off by 0,0,0,-50', why: CARD },
  { states: ['settings-computer'], check: 'box:page › span#3', kind: 'old recording', off: 'box off by 0,-2,-89.7,0', why: CARD },
];
export const KINDS = ['on purpose', 'our scene', 'old recording'];

/** What `Unscored` means, printed once: a capture that does not say what lies behind a box cannot say its colour. */
export const UNSCORED = 'the capture does not say what lies behind these boxes, so what they look like cannot be compared; they are counted, neither passed nor failed';

const place = /^(box|x|width) off by [-\d.,]+$/, number = /-?\d+(?:\.\d+)?/g;
/** Whether a ✗ still says what its line says, part by part ("a; b"): a place within 1 pt on every number, anything else word for word. */
export function sameOff(want, got) {
  if (typeof got !== 'string') return false;
  const a = want.split('; '), b = got.split('; ');
  return a.length === b.length && a.every((w, i) => {
    if (w === b[i]) return true;
    if (!place.test(w) || !place.test(b[i]) || w.replace(number, '#') !== b[i].replace(number, '#')) return false;
    const n = b[i].match(number);
    return w.match(number).every((v, k) => Math.abs(v - n[k]) <= 1);
  });
}
const lineOf = (id, key, kept = KEPT) => kept.find((k) => k.check === key && k.states.some((s) => `oracle-${s}` === id));
/** Why a state's ✗ stands, for its line in the log; null with no reason. */
export const reason = (id, c, kept = KEPT) => { const k = lineOf(id, c.key, kept); return k && sameOff(k.off, c.why) ? `${k.kind}: ${k.why}` : null; };

const HERE = 'scripts/lib/gate-kept.mjs';
// Where each line of the list stands in this file: they are written one to a line, in order.
const lines = readFileSync(new URL(import.meta.url), 'utf8').split('\n').flatMap((l, i) => (/^  \{ states: /.test(l) ? [i + 1] : []));
const at = (k, kept) => (kept === KEPT ? `${HERE}:${lines[KEPT.indexOf(k)]}` : HERE);
const quote = (s) => (s.includes("'") ? JSON.stringify(s) : `'${s}'`);
const without = (k, name) => (k.states.length === 1 ? 'take the line out' : `take '${name}' out of its states`);

/** Lines that name a state nobody captured (renamed, or gone), which no run would ever come by. */
export const strayStates = (ids, kept = KEPT) => kept.flatMap((k) => k.states.filter((n) => !ids.includes(`oracle-${n}`)).map((n) => `oracle-${n} is no captured state. ${at(k, kept)}: ${without(k, n)}, or give it its new name`));

/** What is wrong with the list for the states measured, [{ id, results: [{ key, pass, why }] }], and what to do about it:
 *  the file and the line, what to take out or what to write. [] when each ✗ has its reason. */
export function keptProblems(states, kept = KEPT) {
  const out = [];
  for (const s of states) for (const c of s.results) {
    const name = s.id.replace(/^oracle-/, ''), k = lineOf(s.id, c.key, kept);
    const twins = c.pass ? 0 : s.results.filter((x) => !x.pass && x.key === c.key).length;
    if (twins > 1) out.push(`${s.id} ${c.key}: ${twins} ✗ under one name, and one line cannot explain two. Give each its own name in the check`);
    if (c.pass && k) out.push(`${s.id} ${c.key}: passes now. ${at(k, kept)}: ${without(k, name)}`);
    else if (!c.pass && !k) out.push(`${s.id} ${c.key}: "${c.why}" has no reason. Mend it, or add to KEPT in ${HERE}:\n      { states: ['${name}'], check: ${quote(c.key)}, kind: '${KINDS.join("' or '")}', off: ${quote(c.why)}, why: '…' },`);
    else if (!c.pass && !sameOff(k.off, c.why)) out.push(`${s.id} ${c.key}: says "${c.why}", its line says "${k.off}". Mend it, or, if the reason is true of this too, ${at(k, kept)}: ${k.states.length === 1 ? '' : `${without(k, name)} and give it a line of its own with `}off: ${quote(c.why)}`);
  }
  for (const k of kept) for (const name of k.states) {
    const s = states.find((x) => x.id === `oracle-${name}`);
    if (s && !s.results.some((c) => c.key === k.check)) out.push(`${s.id} ${k.check}: no longer checked, so its line explains nothing. ${at(k, kept)}: ${without(k, name)}`);
  }
  return out;
}
