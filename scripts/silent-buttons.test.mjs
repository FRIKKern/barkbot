// No button in the two menus (overlays/Menus.tsx) or Settings (overlays/Settings.tsx) does nothing in silence: one with
// nothing behind it yet says '<its name> is not in BarkBot yet' in a line under it, by pointer and by key. The real components with
// a stand-in React (lib/drawn-overlay.mjs): no browser. That the line reads well and where it lies: the browser rules.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {overlays} from './lib/drawn-overlay.mjs';

const PREFS = {sendWithCmdEnter: false, spellCheck: true, notify: true, autoUpdates: true};
const BOTS = [{id: 'm', name: 'Main', main: true}, {id: 'a', name: 'Ada', shape: 'Round', colour: 'Blue'}];
const NOT_YET = (name) => `${name} is not in BarkBot yet`;
const KEYS = [['the pointer', 'pointer'], ['Enter', 'Enter'], ['Space', ' ']];

/** The menu or dialog inside the overlay that hears its keys, as the page draws it. */
const open = async (o, name) => o.mount('index.tsx', 'Overlay', {name, scene: {bots: BOTS, prefs: PREFS, onPref: o.act('pref')}});

const SILENT = [
  ['composer-menu', 'Teach a task', 'menuitem'],
  ...['Get started', 'Change profile photo', 'Copy email address', 'Add account', 'Sign out'].map((name) => ['settings', name, 'button']),
  ['settings', 'Accent', 'combobox', 'Choosing an accent'],
  ['settings', 'Language, Follow system', 'button', "Choosing the app's language"],
];
for (const [where, name, role, called = name] of SILENT) for (const [by, how] of KEYS) test(`${name} by ${by}: a line under it says it is not in BarkBot yet`, async (t) => {
  const o = await overlays(t), page = await open(o, where);
  assert.deepEqual(page.lines(), [], 'no line before the press');
  const button = page.find(name, role);
  assert.ok(button, `${name} is there`);
  if (role !== 'menuitem') assert.ok(button.tag === 'button' && button.props.tabIndex !== -1 && !button.props.disabled, 'Tab comes to it');
  page.press(button, how);
  const [line, ...more] = page.lines();
  assert.deepEqual([line?.says, more.length], [NOT_YET(called), 0]);
  assert.ok(line.status, 'a screen reader is told: a polite status');
  const names = (n) => typeof n !== 'string' && (page.label(n) === name || n.children.some(names));
  assert.ok(names(line.over), 'right under the button or its row');
  assert.deepEqual(page.shown, [NOT_YET(called)], 'brought into view');
  assert.ok(page.find(name, role), 'the button stays');
  assert.deepEqual(o.acts, [], 'nothing on the clipboard, nothing opened, nothing saved');
});

test('one line at a time in Settings: the next such press moves it, and leaving the page clears it', async (t) => {
  const page = await open(await overlays(t), 'settings');
  for (const [, name, role, called = name] of SILENT.slice(1)) {
    page.press(page.find(name, role));
    assert.deepEqual(page.lines().map((l) => l.says), [NOT_YET(called)]);
  }
  page.press(page.find('Updates', 'button'));
  page.press(page.find('General', 'button'));
  assert.deepEqual(page.lines(), []);
});

test('Teach a task leaves the + menu open; Attach files closes it and asks for the file chooser', async (t) => {
  const o = await overlays(t), page = await o.mount('Menus.tsx', 'ComposerMenu', {onPick: o.act('close')});
  page.press(page.find('Teach a task', 'menuitem'));
  assert.deepEqual(o.acts, []);
  page.press(page.find('Attach files', 'menuitem'));
  assert.deepEqual(o.acts, ['close', 'attach']);
});

test("the account menu's own rows say so as before; Support takes the line away", async (t) => {
  const o = await overlays(t), page = await open(o, 'account-menu');
  for (const name of ['Upgrade plan', 'Add account', 'Log out']) {
    page.press(page.find(name, 'menuitem'), 'Enter');
    assert.deepEqual(page.lines().map((l) => [l.says, page.label(l.over)]), [[NOT_YET(name), name]]);
  }
  page.press(page.find('Support', 'menuitem'));
  assert.deepEqual([page.lines(), !!page.find('Copy version', 'menuitem'), o.acts], [[], true, []]);
});

// ── A new one ──
const PRESSED = new Set(['button', 'menuitem', 'menuitemradio', 'menuitemcheckbox', 'option', 'radio', 'switch', 'checkbox', 'tab', 'link', 'a']);
const pressable = (page, n) => n.tag === 'button' || (n.tag !== 'input' && PRESSED.has(page.role(n)));
/** Already the picked one, or a row whose submenu is open: a press on it has nothing to change. */
const picked = (n) => (n.props.role === 'menuitem' && n.props['aria-expanded'] === true) || n.props['aria-current'] === 'page' || (n.props.role === 'radio' && n.props['aria-checked'] === true) || n.props['aria-selected'] === true;
/** The buttons of `file` that, pressed, change nothing on the page and do nothing outside it. Each is pressed on a page of its own. */
async function silent(t, file, edit) {
  const o = await overlays(t, edit), act = o.act, found = [];
  let pressed = 0;
  const settings = {bots: BOTS, prefs: PREFS, onPref: act('pref'), onClose: act('close'), onApps: act('apps')};
  const views = {
    'Menus.tsx': [['ComposerMenu', {onPick: act('close')}], ['AccountMenu', {onPick: act('close'), onSettings: act('settings'), onMobile: act('mobile')}], ['AccountMenu', {onPick: act('close')}, (p) => p.press(p.find('Support', 'menuitem'))]],
    'Settings.tsx': [['Settings', {...settings, page: 'General'}], ['Settings', {...settings, page: 'Vault'}], ['Settings', settings, (p) => p.change(p.find('Search settings', 'combobox'), 'the')]],
  }[file];
  for (const [name, props, first] of views) for (let i = 0; ; i++) {
    const page = await o.mount(file, name, props);
    first?.(page);
    const button = page.all().filter((n) => n.file === file && pressable(page, n) && !picked(n))[i];
    if (!button) { assert.ok(i, `${name} has buttons`); break; }
    const was = page.picture(), what = page.label(button);
    o.acts.length = 0;
    page.press(button);
    pressed++;
    if (page.picture() === was && !o.acts.length) found.push(what);
  }
  return {found: [...new Set(found)], pressed};
}
for (const file of ['Menus.tsx', 'Settings.tsx']) test(`no button in ${file} is silent`, async (t) => {
  const {found, pressed} = await silent(t, file);
  assert.deepEqual(found, []);
  assert.ok(pressed >= 10, `it pressed ${pressed}`);
});

const put = (file, over, button) => ({[file]: (s) => s.replace(over, (x) => button + x)});
for (const [what, file, edit] of [
  ['a menu row with no handler', 'Menus.tsx', put('Menus.tsx', '<Item\n          icon={<Icon d="M10.5', '<Item icon={null} label="New" />')],
  ['a menu row whose handler does nothing', 'Menus.tsx', put('Menus.tsx', '<Item\n          icon={<Icon d="M10.5', '<Item icon={null} label="New" onPick={() => {}} />')],
  ['a button in Settings', 'Settings.tsx', put('Settings.tsx', '<button className="set-cta"', '<button>New</button>')],
  ['a list in Settings that opens nothing', 'Settings.tsx', put('Settings.tsx', '<SettingRow label="Accent">', '<Select label="New" value="One" />')],
]) test(`a new silent one is found: ${what}`, async (t) => {
  assert.deepEqual((await silent(t, file, edit)).found, ['New']);
});
