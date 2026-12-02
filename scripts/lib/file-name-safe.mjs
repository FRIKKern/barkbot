// A file whose name holds a quote, slash or control character downloads under that name with those
// characters made _ (app/src/routes/api/chat.$id.attachments.$aid.ts), never as its 64-hex id with no
// extension; a name left with only _ and dots still gets none. Fetched from node against the
// stand-in's stored note (behaviour.mjs, beside fileNumbers).
import { createHash } from 'node:crypto';

export async function fileNameSafe({ check, base, stub, session }) {
  const NOTE = Buffer.from('a note with an odd name\n');
  const id = createHash('sha256').update(NOTE).digest('hex');
  stub.pictures.set(`${session}/${id}`, { data: NOTE.toString('base64'), media_type: 'text/plain' });
  const get = async (name) => {
    try {
      const r = await fetch(`${base}/api/chat/${session}/attachments/${id}?name=${encodeURIComponent(name)}`, { headers: { accept: '*/*' } });
      const b = Buffer.from(await r.arrayBuffer());
      return { status: r.status, type: r.headers.get('content-type'), disposition: r.headers.get('content-disposition'), same: b.equals(NOTE) };
    } catch (e) {
      return { error: String(e) };
    }
  };
  const [slashed, flipped, quotes] = [await get('a"b/c.txt'), await get('notes‮txt.exe'), await get('""')];
  check('a stored text file fetched with ?name=a"b/c.txt answers a disposition naming a_b_c.txt, a name with a direction override has it as _, and a name of only quotes has no file name',
    [slashed, flipped, quotes].every((r) => r.status === 200 && r.type === 'text/plain; charset=utf-8' && r.same) && slashed.disposition === 'attachment; filename="a_b_c.txt"' && flipped.disposition === 'attachment; filename="notes_txt.exe"' && quotes.disposition === 'attachment',
    { slashed, flipped, quotes });
  stub.pictures.delete(`${session}/${id}`);
}
