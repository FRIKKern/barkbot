// An upload a page never sends is refused before Barkpark (app/src/chat/api.ts uploadAttachment): an id or
// data that is not a string, or data that is not base64, with the MALFORMED line; more than 3 MB of bytes
// answered as refused, over 3 MB. Before, its validator passed the body on as given, so a number went on
// and a 40 MB paste was shipped whole to Barkpark before its 400 came back. Run inside the stand-in's open
// conversation (behaviour.mjs, beside fnShapes): `session` is our own, so only the shape or size stops it.

const MALFORMED = /not in the shape BarkBot sends/;

export async function uploadShape({ check, precondition, ev, stub, session }) {
  // Every way an upload reaches the stand-in's attachments route: stored, refused by type, failed, held.
  const reached = () => stub.uploads.length + stub.refused.filter((x) => 'upload' in x).length + stub.uploadFailures + stub.heldUploads.length;
  const call = (cases, big = false) => ev(async ({ cases, big, session }) => {
    const m = await import('/src/chat/api.ts'); const out = {};
    // 3 MB and one byte of base64, made in the page: 4,000,000 'A's are 3,000,000 bytes, 'AA==' one more.
    const all = big ? { ...cases, big: { id: session, data: `${'A'.repeat(4_000_000)}AA==` } } : cases;
    for (const [k, data] of Object.entries(all)) { try { out[k] = await m.uploadAttachment({ data }); } catch (e) { out[k] = { threw: String(e?.message ?? e) }; } }
    return out;
  }, { cases, big, session });

  const r0 = reached();
  const bad = await call({
    id: { id: 7, data: 'aGk=' },
    data: { id: session, data: 42 },
    notBase64: { id: session, data: 'not base64!' },
    dataUrl: { id: session, data: 'data:text/plain;base64,aGk=' },
  }, true);
  const r1 = reached();
  const shapes = ['id', 'data', 'notBase64', 'dataUrl'].every((k) => MALFORMED.test(bad[k]?.threw ?? ''));
  const over = /over 3 MB/.test(bad.big?.refused ?? '');

  // Control: a small well-formed upload to our own conversation does reach the route, so the count above
  // would have moved had any of those gone on.
  const ok = await call({ fine: { id: session, data: 'aGk=' } });
  precondition('a small well-formed upload to our own conversation reaches the stand-in\'s attachments route and is stored', typeof ok.fine?.id === 'string' && reached() === r1 + 1, { ok, r1, now: reached() });

  check('an upload with a numeric id or data, or data that is not base64, is refused with the shape line, one of 3 MB and one byte is refused as over 3 MB, and none reaches the stand-in\'s attachments route', shapes && over && r1 === r0, { bad, r0, r1 });
}
