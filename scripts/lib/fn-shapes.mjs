// A body a page never sends is refused before Barkpark (app/src/chat/api.ts MALFORMED). A number for a
// bot id once reached botFolder's toLowerCase and answered a bare 500; content that is not words, an
// attachment or an answer of another shape went on to Barkpark as given. Run inside the stand-in's open
// conversation (behaviour.mjs, after ownSessionDoors): `session` is our own, so only the shape stops it.

const MALFORMED = /not in the shape BarkBot sends/;

export async function fnShapes({ check, precondition, ev, stub, session, hostId }) {
  const call = (cases) => ev(async (c) => {
    const m = await import('/src/chat/api.ts'); const out = {};
    for (const [k, [fn, data]] of Object.entries(c)) { try { out[k] = await m[fn]({ data }); } catch (e) { out[k] = { threw: String(e?.message ?? e) }; } }
    return out;
  }, cases);
  const reached = () => ({ to: stub.to.length, sent: stub.sent.length, made: stub.made.length, answers: stub.answers.length, choices: stub.choices.length });

  // Control: a well-formed send to a conversation that is not ours gets past the shape check and is
  // refused by the next one, so the refusals below are the shape's own.
  const r0 = reached();
  const ok = await call({ stranger: ['sendMessage', { id: '00000000-0000-4000-8000-000000000881', content: 'well formed' }] });
  precondition('a well-formed send to a stranger\'s conversation is refused, not for its shape, and reaches nothing', !!ok.stranger?.threw && !MALFORMED.test(ok.stranger.threw) && JSON.stringify(reached()) === JSON.stringify(r0), { ok, r0, now: reached() });

  const bad = await call({
    content: ['sendMessage', { id: session, content: 42 }],
    id: ['sendMessage', { id: 7, content: 'words' }],
    attachment: ['sendMessage', { id: session, content: 'words', attachments: [{ id: 5 }] }],
    key: ['sendMessage', { id: session, content: 'words', key: 9 }],
    botId: ['startChat', { hostId, botId: 7 }],
    answers: ['answerQuestion', { id: session, requestId: 'r1', answers: { q: 3 } }],
    requestId: ['answerApproval', { id: session, requestId: {}, decision: 'allow' }],
  });
  const all = Object.values(bad).every((x) => MALFORMED.test(x?.threw ?? ''));
  check('a send with a non-string content is refused with a plain error and reaches no stand-in route (and a numeric id, an attachment, key, bot id, answer or request id of another shape)', all && JSON.stringify(reached()) === JSON.stringify(r0), { bad, r0, now: reached() });
}
