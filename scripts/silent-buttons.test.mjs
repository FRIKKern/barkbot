// No button in the two menus (overlays/Menus.tsx), Settings (Settings.tsx, SettingsPages.tsx, MicTest.tsx) or Get mobile
// (GetMobile.tsx) does nothing in silence, and no switch flips that steers nothing: one with nothing behind it yet says '<its name> is not in BarkBot yet' in a line under it, by pointer and by key. The real components with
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
  ...['Get started', 'Add account', 'Sign out'].map((name) => ['settings', name, 'button']),
  ['settings', 'Accent', 'combobox', 'Choosing an accent'],
  ['settings', 'Language, Follow system', 'button', "Choosing the app's language"],
  ['settings', 'Microphone', 'combobox', 'Choosing a microphone'],
  ['settings', 'Execution on this computer', 'combobox', 'Choosing when to allow execution on this computer', 'Computer'],
  ...['Route traffic through this computer', 'Read texts', 'Send texts'].map((name) => ['settings', name, 'switch', name, 'Computer']),
  ...["Update Bot's computer", "Reset Bot's Computer"].map((name) => ['settings', name, 'button', name, 'Computer']),
  ['settings', 'Approvals', 'combobox', 'Choosing how approvals work', 'Permissions'],
  ...['Add rule to always ask', 'Add rule to allow without asking'].map((name) => ['settings', name, 'button', name, 'Permissions']),
];
for (const [where, name, role, called = name, tab] of SILENT) for (const [by, how] of KEYS) test(`${name} by ${by}: a line under it says it is not in BarkBot yet`, async (t) => {
  const o = await overlays(t), page = await open(o, where);
  if (tab) page.press(page.find(tab, 'button'));
  assert.deepEqual(page.lines(), [], 'no line before the press');
  const button = page.find(name, role);
  assert.ok(button, `${name} is there`);
  if (role !== 'menuitem') assert.ok(button.tag === 'button' && button.props.tabIndex !== -1 && !button.props.disabled, 'Tab comes to it');
  const stood = button.props['aria-checked'];
  page.press(button, how);
  const [line, ...more] = page.lines();
  assert.deepEqual([line?.says, more.length], [NOT_YET(called), 0]);
  assert.ok(line.status, 'a screen reader is told: a polite status');
  const names = (n) => typeof n !== 'string' && (page.label(n) === name || n.children.some(names));
  assert.ok(names(line.over), 'right under the button or its row');
  assert.deepEqual(page.shown, [NOT_YET(called)], 'brought into view');
  assert.equal(page.find(name, role)?.props['aria-checked'], stood, 'the button stays, and a switch as it stood');
  assert.deepEqual(o.acts, [], 'nothing on the clipboard, nothing opened, nothing saved');
});

test('Account on the live page has a field for the name, no e-mail and nothing that copies one; a gate scene keeps the captured row', async (t) => {
  const o = await overlays(t), live = await open(o, 'settings');
  assert.equal(live.find('Your name')?.tag, 'input');
  assert.equal(live.find('Copy email address'), undefined);
  assert.deepEqual(live.all().filter((n) => n.props.className === 'ph').length, 0, 'no grey bar');
  const scene = await o.mount('Settings.tsx', 'Settings', {page: 'General'});
  assert.equal(scene.find('Your name'), undefined);
  assert.ok(scene.find('Change profile photo', 'button') && scene.find('Copy email address', 'button'));
});

// The person's own picture. As the page hands it to Settings (meContext.ts), with a made-up one and what is asked of it written down.
const PICTURE = 'data:image/jpeg;base64,/9j/2Q==';
const mine = (more = '') => ({'meContext.ts': (s) => s.replace("picture: ''", `picture: '${PICTURE}'${more}`)
  .replace('choose: () => {}', 'choose: (f) => void globalThis.__drawing.acts.push(`choose ${f.name}`)').replace('remove: () => {}', "remove: () => void globalThis.__drawing.acts.push('remove')")
  .replace('again: () => {}', 'again: (f) => void globalThis.__drawing.acts.push(`again ${f}`)')});
for (const [by, how] of KEYS) test(`Change profile photo by ${by} asks for the file chooser, and says nothing of not being here yet`, async (t) => {
  const o = await overlays(t), page = await open(o, 'settings');
  page.press(page.find('Change profile photo', 'button'), how);
  assert.deepEqual([o.acts, page.lines()], [['file chooser'], []]);
  assert.equal(page.find('Remove picture'), undefined, 'no picture, nothing to remove');
});

test('the chosen file is taken, and the same one can be chosen again; a chooser closed with nothing in it takes none', async (t) => {
  const o = await overlays(t, mine()), page = await open(o, 'settings');
  const chooser = page.all().find((n) => n.props.type === 'file');
  assert.deepEqual([chooser.props.accept, chooser.props.hidden, chooser.props.multiple], ['image/*', true, undefined]);
  const target = {files: [{name: 'made-up.png'}], value: 'made-up.png'};
  chooser.props.onChange({target});
  assert.deepEqual([o.acts, target.value], [['choose made-up.png'], '']);
  chooser.props.onChange({target: {files: [], value: ''}});
  assert.equal(o.acts.length, 1);
});

for (const [by, how] of KEYS) test(`Remove picture by ${by} takes it away`, async (t) => {
  const o = await overlays(t, mine()), page = await open(o, 'settings');
  page.press(page.find('Remove picture', 'button'), how);
  assert.deepEqual(o.acts, ['remove']);
});

const alerts = (page) => page.all().filter((n) => n.props.role === 'alert').map(page.words);
test('a refused file has a line that is read out and brought into view, with nothing to try again', async (t) => {
  const page = await open(await overlays(t, mine(", refused: 'Made-up words'")), 'settings');
  assert.deepEqual([alerts(page), page.shown, page.find('Try again with your picture')], [['Made-up words'], ['Made-up words'], undefined]);
});

test('a picture that was not saved has a line that is read out and brought into view, with Try again', async (t) => {
  const o = await overlays(t, {'meContext.ts': (s) => mine()['meContext.ts'](s).replace('lines: {}', "lines: {picture: {text: 'Made-up words', again: true}}")}), page = await open(o, 'settings');
  assert.deepEqual([alerts(page), page.shown], [['Made-up words Try again'], ['Made-up words Try again']]);
  page.press(page.find('Try again with your picture', 'button'));
  assert.deepEqual(o.acts, ['again picture']);
});

test('one line at a time in Settings: the next such press moves it, and leaving the page clears it', async (t) => {
  const page = await open(await overlays(t), 'settings');
  for (const tab of ['General', 'Computer', 'Permissions']) {
    page.press(page.find(tab, 'button'));
    const here = SILENT.filter(([where, , , , on = 'General']) => where === 'settings' && on === tab);
    for (const [, name, role, called = name] of here) {
      page.press(page.find(name, role));
      assert.deepEqual(page.lines().map((l) => l.says), [NOT_YET(called)]);
    }
    page.press(page.find('Updates', 'button'));
    page.press(page.find(tab, 'button'));
    assert.deepEqual(page.lines(), []);
  }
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

test('Automatic updates steers something: it flips, is saved, and stands so when its page is opened again', async (t) => {
  const o = await overlays(t), page = await open(o, 'settings');
  const on = () => page.find('Automatic updates', 'switch').props['aria-checked'];
  page.press(page.find('Updates', 'button'));
  assert.equal(on(), true);
  page.press(page.find('Automatic updates', 'switch'));
  page.press(page.find('Computer', 'button'));
  page.press(page.find('Updates', 'button'));
  assert.deepEqual([on(), o.acts, page.lines()], [false, ['pref'], []]);
});

for (const [by, how] of KEYS) test(`Open App Store by ${by}: the dialog's quiet line says it is not in BarkBot yet`, async (t) => {
  const o = await overlays(t), page = await o.mount('GetMobile.tsx', 'GetMobile', {onClose: o.act('close')});
  const line = () => page.all().filter((n) => n.props.className === 'mobile-note').map((n) => [page.words(n), n.props.role]);
  assert.deepEqual(line(), [['Works on iPhone and Android', undefined]]);
  page.press(page.find('Open App Store', 'button'), how);
  assert.deepEqual([line(), o.acts], [[[NOT_YET('Open App Store'), 'status']], []]);
});

test('the Microphone list says so without an account to save to too (a gate scene)', async (t) => {
  const page = await (await overlays(t)).mount('Settings.tsx', 'Settings', {page: 'General'});
  page.press(page.find('Microphone', 'combobox'));
  assert.deepEqual(page.lines().map((l) => l.says), [NOT_YET('Choosing a microphone')]);
});

// ── A new one ──
const PRESSED = new Set(['button', 'menuitem', 'menuitemradio', 'menuitemcheckbox', 'option', 'radio', 'switch', 'checkbox', 'tab', 'link', 'a']);
const pressable = (page, n) => n.tag === 'button' || (n.tag !== 'input' && PRESSED.has(page.role(n)));
/** Already the picked one, or a row whose submenu is open: a press on it has nothing to change. */
const picked = (n) => (n.props.role === 'menuitem' && n.props['aria-expanded'] === true) || n.props['aria-current'] === 'page' || (n.props.role === 'radio' && n.props['aria-checked'] === true) || n.props['aria-selected'] === true;
/** The buttons of `file` that, pressed, change nothing on the page and do nothing outside it, and the switches that flip and do
 *  nothing outside it. Each is pressed on a page of its own. */
async function silent(t, file, edit) {
  const o = await overlays(t, edit), act = o.act, found = [];
  let pressed = 0;
  const settings = {bots: BOTS, prefs: PREFS, onPref: act('pref'), onClose: act('close'), onApps: act('apps')};
  const views = {
    'Menus.tsx': [['ComposerMenu', {onPick: act('close')}], ['AccountMenu', {onPick: act('close'), onSettings: act('settings'), onMobile: act('mobile')}], ['AccountMenu', {onPick: act('close')}, (p) => p.press(p.find('Support', 'menuitem'))]],
    'Settings.tsx': [['Settings', {...settings, page: 'General'}], ['Settings', {...settings, page: 'Vault'}], ['Settings', settings, (p) => p.change(p.find('Search settings', 'combobox'), 'the')]],
    'SettingsPages.tsx': [['Settings', {...settings, page: 'Computer', computerName: 'Studio', computer: 'Unreachable'}], ['Settings', {...settings, page: 'Permissions'}], ['Settings', {...settings, page: 'Updates'}]],
    'MicTest.tsx': [['Settings', {...settings, page: 'General'}]],
    'Account.tsx': [['Settings', {...settings, page: 'General'}]],
    'GetMobile.tsx': [['GetMobile', {onClose: act('close')}], ['GetMobile', {onClose: act('close'), address: 'http://localhost:1'}]],
  }[file];
  for (const [name, props, first] of views) for (let i = 0; ; i++) {
    const page = await o.mount(name === 'Settings' ? 'Settings.tsx' : file, name, props);
    first?.(page);
    const button = page.all().filter((n) => n.file === file && pressable(page, n) && !picked(n))[i];
    if (!button) { assert.ok(i, `${name} has buttons`); break; }
    const was = page.picture(), what = page.label(button);
    o.acts.length = 0;
    page.press(button);
    pressed++;
    const now = page.all().find((n) => n.at === button.at), flips = button.props.role === 'switch' && now?.props['aria-checked'] !== button.props['aria-checked'];
    if ((page.picture() === was || flips) && !o.acts.length) found.push(what);
  }
  return {found: [...new Set(found)], pressed};
}
// Test beside the Microphone works by an effect, which the stand-in React does not run: mic-test-said.test.mjs holds it.
for (const [file, least, elsewhere = []] of [['Menus.tsx', 10], ['Settings.tsx', 10], ['SettingsPages.tsx', 12], ['MicTest.tsx', 2, ['Test']], ['Account.tsx', 3], ['GetMobile.tsx', 6]]) test(`no button in ${file} is silent`, async (t) => {
  const {found, pressed} = await silent(t, file);
  assert.deepEqual(found, elsewhere);
  assert.ok(pressed >= least, `it pressed ${pressed}`);
});

const put = (file, over, button) => ({[file]: (s) => s.replace(over, (x) => button + x)});
for (const [what, file, edit] of [
  ['a menu row with no handler', 'Menus.tsx', put('Menus.tsx', '<Item\n          icon={<Icon d="M10.5', '<Item icon={null} label="New" />')],
  ['a menu row whose handler does nothing', 'Menus.tsx', put('Menus.tsx', '<Item\n          icon={<Icon d="M10.5', '<Item icon={null} label="New" onPick={() => {}} />')],
  ['a button in Settings', 'Settings.tsx', put('Settings.tsx', '<button className="set-cta"', '<button>New</button>')],
  ['a list in Settings that opens nothing', 'Settings.tsx', put('Settings.tsx', '<SettingRow label="Accent">', '<Select label="New" value="One" />')],
  ['a switch that flips and steers nothing', 'SettingsPages.tsx', put('SettingsPages.tsx', '<DescRow label="Read texts"', '<Switch label="New" />')],
]) test(`a new silent one is found: ${what}`, async (t) => {
  assert.deepEqual((await silent(t, file, edit)).found, ['New']);
});
