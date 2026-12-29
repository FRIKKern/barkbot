// The real pick and WaitBox, then a new page reading the real draft store. No unload dialog and
// no unmount on close. The live handover (including focus and composition) is in lib/cmd-switch.mjs.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {W, close, reset, server, writer} from './lib/tabs.mjs';
import {person} from './lib/viewer-page.mjs';

const waiting = (name, run) => test(name, async () => {
  reset();
  try {
    await run();
  } finally {
    for (const t of W.tabs) if (t.open) close(t, true);
    reset();
  }
});

// Take the pick but never draw the answer. Window capture runs before the page's other listeners.
function pick({t}) {
  const navigate = t.pick, listen = t.win.addEventListener, asked = [];
  try {
    t.pick = (id) => asked.push(id);
    t.win.addEventListener = (k, f, capture) => k === 'pagehide' && capture === true ? t.listens.unshift([k, f]) : listen(k, f);
    t.pickBot('bo');
  } finally {
    t.pick = navigate;
    t.win.addEventListener = listen;
  }
  assert.deepEqual(asked, ['bo']);
  const prompts = t.root.out.filter((x) => x.props?.className === 'prompt');
  assert.deepEqual(prompts.map((x) => x.props['data-bot']), ['bo', 'ada']);
  const box = prompts[0].node;
  return (text, input = true) => {
    box.innerText = text;
    if (input) box.dispatchEvent(new Event('input', {bubbles: true}));
    assert.equal(box.innerText, text);
  };
}

for (const end of ['sent', 'erased']) waiting(`killed mid-pick, then ${end} by hand after recovery: once and only at Bo`, async () => {
  const me = await person();
  await me.type('Ada alone');
  const write = pick(me);
  write('one'); write('one\ntwo');
  me.gone(true);
  const next = await writer('bo');
  assert.equal(next.m.box.text, 'one\ntwo');
  assert.deepEqual(server.asked, []);
  if (end === 'sent') await next.send('ok');
  else next.write('');
  close(next);
  const again = await writer('ada');
  assert.equal(again.m.box.text, 'Ada alone');
  await again.show('bo');
  assert.equal(again.m.box.text, '');
  assert.deepEqual(server.asked.map((x) => x.session), end === 'sent' ? ['s-bo'] : []);
  assert.deepEqual(server.ran.map((x) => x.content), end === 'sent' ? ['one\ntwo'] : []);
});

waiting('another tab sees no waiting words while their page is open, then both drafts survive its close', async () => {
  const me = await person({bot: 'bo'});
  await me.type('before');
  await me.open('ada');
  const write = pick(me);
  write('after');
  const other = await writer('bo');
  assert.equal(other.m.box.text, 'before');
  close(other);
  me.gone();
  const back = await writer('bo');
  assert.equal(back.m.box.text, 'before\nafter');
  close(back);
  assert.equal((await writer('bo')).m.box.text, 'before\nafter');
  assert.deepEqual(server.asked, []);
});

waiting('emptying the waiting box leaves the previous draft alone, even without pagehide', async () => {
  const me = await person({bot: 'bo'});
  await me.type('before');
  await me.open('ada');
  const write = pick(me);
  write('to be removed');
  assert.ok(Object.values(W.disk).some((v) => v.includes('to be removed')), 'the words were kept before the erasure');
  write('');
  me.gone(true);
  assert.equal((await writer('bo')).m.box.text, 'before');
  assert.deepEqual(server.asked, []);
});

waiting('no locks and a full store while typing: pagehide can keep even a final edit with no input event', async () => {
  W.nolocks = true;
  const me = await person(), write = pick(me);
  const quota = W.quota;
  try {
    W.quota = () => true;
    write('first'); write('first edit');
    assert.ok(!Object.values(W.disk).some((v) => v.includes('first edit')));
  } finally {
    W.quota = quota;
  }
  write('last edit', false);
  me.gone();
  assert.equal((await writer('bo')).m.box.text, 'last edit');
  assert.deepEqual(server.asked, []);
});
