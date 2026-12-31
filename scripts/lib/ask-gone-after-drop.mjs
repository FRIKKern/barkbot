// An ask answered in another tab while this tab's stream was down: the control_completed that would
// clear it is lost in the drop. Before, the reopen's replayed rows cleared a live ask only for a
// stored one, and an answered question row never, so Allow/Deny or the question's choices stayed up
// for an ask already answered. Now a replayed allowed or denied row for the open ask clears it, and
// its answered card shows. Control: a drop with no stored answer leaves the ask up.
// Uses stub.rows, stub.streams (destroyed for a drop; a runtime event said while none is open is lost)
// and stub.opened.
export async function askGoneAfterDrop({ check, ev, open, base, say, until, wait, stub }) {
  const card = () => ev(() => { const c = document.querySelector('.ask'); return { shown: !!c, detail: c?.querySelector('.ask-detail')?.textContent ?? null, choices: c ? c.querySelectorAll('.ask-choice').length : 0 }; });
  const decided = () => ev(() => [...document.querySelectorAll('.turn-card .decided .decided-what')].map((x) => x.textContent));
  const kept = () => ev(() => [...document.querySelectorAll('.turn-card [aria-label="Your answer"] .ask-label')].map((x) => x.textContent));
  const asks = (id, tool, input) => say('approval_requested', { approval_id: id, native: { kind: 'approval_requested', approval_id: id, tool_name: tool, input } });
  // A drop: every conversation stream is cut, the answer is stored meanwhile and its
  // control_completed said while none is open (lost), and the page opens one again.
  const drop = async (stored) => {
    await until(() => stub.streams.length === 1, 6000, 'one stream open').catch(() => {});
    const o = stub.opened.length;
    stub.streams.forEach((r) => r.destroy());
    await until(() => stub.streams.length === 0, 3000, 'the streams to close').catch(() => {});
    stub.rows.push(stored);
    say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
    await until(() => stub.opened.length > o && stub.streams.length > 0, 10000, 'the stream to open again').catch(() => {});
    await wait(800);
  };
  const BASH = { command: 'ls -la' };
  const QUESTION = { questions: [{ question: 'Which fruit?', multiSelect: false, options: ['apple', 'pear'] }] };
  // This page hears the whole turn. No answer is sent here, and the stream
  // says only that the bot has one. The chosen fruit exists only in history.
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'Pick fruit', metadata: {} }];
  const opened = stub.opened.length;
  await open(`${base}/`);
  await until(() => stub.opened.length > opened && stub.streams.length === 1, 30000, 'the uninterrupted stream');
  await until(() => ev(() => document.querySelector('.bubble-user .bubble-text')?.textContent === 'Pick fruit'), 8000, 'the fruit request');
  const original = stub.streams[0], before = stub.opened.length, sent = stub.choices.length;
  say('turn_started');
  await until(() => stub.opened.length === before + 1, 8000, 'the opening question lookup');
  asks('live-q', 'AskUserQuestion', QUESTION);
  await until(async () => (await card()).choices === 2, 5000, 'the live fruit question');
  say('control_completed', { native: { operation: 'answer_approval' } });
  await until(async () => !(await card()).shown, 5000, 'the unanswered card to leave');
  const quiet = !(await kept()).length && stub.opened.length === before + 1;
  stub.rows.push({ seq: 2, role: 'question', source_markdown: 'AskUserQuestion', metadata: { request_id: 'live-q', tool_name: 'AskUserQuestion', input: QUESTION, approval_status: 'allowed', answers: { 'Which fruit?': 'pear' } } });
  say('text_delta', { native: { delta: 'Fruit chosen.' } });
  say('turn_completed');
  await until(async () => (await kept()).length > 0, 5000, 'the stored choice').catch(() => {});
  await wait(300);
  const order = await ev(() => [...document.querySelectorAll('.turn-card [aria-label="Your answer"] .ask-label, .bubble-assistant .bubble-text')].map((x) => x.textContent.trim()));
  const same = stub.streams.includes(original);
  check('a choice on another device appears once above the live reply without reopening the conversation',
    quiet && same && stub.opened.length === before + 2 && stub.choices.length === sent && JSON.stringify(order) === '["pear","Fruit chosen."]' && !(await card()).shown,
    { quiet, same, reads: stub.opened.length - before, sent: stub.choices.length - sent, order });

  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'tidy up', metadata: {} }];
  await open(`${base}/`);
  await until(() => stub.streams.length > 0, 30000, 'the fresh page to open its stream').catch(() => {});
  await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) === 1, 8000, 'the stored message').catch(() => {});
  say('turn_started');

  asks('gone-1', 'Bash', BASH);
  await until(async () => (await card()).detail === 'ls -la', 5000, 'the Allow/Deny card').catch(() => {});
  const up = await card();
  await drop({ seq: 2, role: 'approval', source_markdown: 'Bash', metadata: { request_id: 'gone-1', tool_name: 'Bash', input: BASH, approval_status: 'allowed' } });
  const approval = { card: await card(), decided: await decided() };
  check('an Allow/Deny card up, the stream drops, the ask is stored as allowed meanwhile and the stream opens again: the card is gone and You allowed run a command shows',
    up.shown && !approval.card.shown && approval.decided.includes('You allowed: run a command'), { up, approval });

  asks('gone-q', 'AskUserQuestion', QUESTION);
  await until(async () => (await card()).choices === 2, 5000, 'the question card').catch(() => {});
  const upQ = await card();
  await drop({ seq: 3, role: 'question', source_markdown: 'AskUserQuestion', metadata: { request_id: 'gone-q', tool_name: 'AskUserQuestion', input: QUESTION, approval_status: 'allowed', answers: { 'Which fruit?': 'pear' } } });
  const question = { card: await card(), kept: await kept() };
  check('a question card up, the stream drops, its answer pear is stored meanwhile and the stream opens again: the choices are gone and the answered card shows pear',
    upQ.choices === 2 && !question.card.shown && question.kept.includes('pear'), { upQ, question });

  // Control: the ask's row is stored still pending (no answer anywhere): the card stays after the reopen.
  asks('gone-c', 'Bash', { command: 'pwd' });
  await until(async () => (await card()).detail === 'pwd', 5000, 'the control card').catch(() => {});
  await drop({ seq: 4, role: 'approval', source_markdown: 'Bash', metadata: { request_id: 'gone-c', tool_name: 'Bash', input: { command: 'pwd' }, approval_status: 'pending' } });
  const control = await card();
  check('control: an ask with no stored answer keeps its Allow/Deny card after the stream drops and opens again', control.shown && control.detail === 'pwd', { control });
  say('turn_completed');
  await wait(300);
}
