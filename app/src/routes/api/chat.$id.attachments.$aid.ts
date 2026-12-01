import {createFileRoute} from '@tanstack/react-router'
import {BarkparkError, bp} from '../../server/barkpark'
import {requireOwnSessionRoute} from '../../server/own-session'

const SHA = /^[0-9a-f]{64}$/
const PICTURES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp'])
// A name goes into the header only if it is plainly safe, else none (Barkpark's
// TicketsAttachmentsController safe_filename): no quotes, no line breaks, no header games.
const SAFE_NAME = /^[A-Za-z0-9][A-Za-z0-9 ._()-]{0,127}$/
// Any other name Barkpark takes (résumé.pdf, or one past 128 characters) goes as RFC 5987 filename*,
// percent-encoded, up to Barkpark's 255 UTF-8 bytes. A control or format character (direction overrides
// too, as the composer refuses), a quote, a slash or a backslash first becomes _ (report "final".txt
// downloads as report _final_.txt); a name left with only _ and dots, or past 255 bytes, gets none.
const UNSAFE_UTF8_NAME = /[\p{Cc}\p{Cf}"/\\]/gu
const cleanName = (name: string) => {
  const clean = name.replace(UNSAFE_UTF8_NAME, '_')
  return new TextEncoder().encode(name).length <= 255 && !/^[_.]*$/.test(clean) ? clean : null
}
const utf8Name = (name: string) => encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
const disposition = (kind: string, sent: string | null) => {
  const name = sent && cleanName(sent)
  if (!name) return kind
  if (SAFE_NAME.test(name)) return `${kind}; filename="${name}"`
  return `${kind}; filename*=UTF-8''${utf8Name(name)}`
}

// GET /api/chat/<session>/attachments/<id>[?name=<file name>]: one picture, text file or PDF of a
// conversation. Barkpark answers the bytes as base64 in JSON with the type it read from them
// (HTML, SVG and script are stored as text/plain), and the bytes go out only as one of these:
//   a picture: inline, as itself (an <img>, or a new tab), saved under its sent name when it has one;
//   a text file: text/plain; charset=utf-8, as a download;
//   a PDF: application/pdf, as a download, never drawn here. Chrome's PDF viewer runs a PDF's own
//     script (dialogs) under this origin and does not apply a CSP sandbox to it (rev299 on #317),
//     and a file can land on a bot's reply as well as on the person's message.
// Each with nosniff, so the browser never guesses a type. The two files also carry a CSP sandbox,
// as Barkpark's ticket route sends; that is not what keeps them from drawing here: the download is.
// Anything else: 415, no bytes. The shape is Barkpark's TicketsAttachmentsController's: only raster
// pictures inline, every other type downloads (task-71ee600273461306).
export const Route = createFileRoute('/api/chat/$id/attachments/$aid')({
  server: {
    handlers: {
      GET: async ({params, request}) => {
        // A malformed file id is refused first, for any conversation, before Barkpark is asked: it
        // names no file anywhere, so the answer says nothing about whose conversation this is.
        if (!SHA.test(params.aid)) return new Response('bad id', {status: 400})
        // One of BarkBot's own conversations only (server/own-session.ts): any other id, a malformed one
        // too, is not found.
        await requireOwnSessionRoute(params.id)
        try {
          // A picture's bytes are not bounded (barkpark.ts READ_MS): a slow link is not a hang.
          const {attachment} = await bp<{attachment: {media_type: string; data: string}}>(`/v1/chat/sessions/${params.id}/attachments/${params.aid}`, {unbounded: true})
          const type = attachment.media_type.split(';')[0].trim().toLowerCase()
          const name = new URL(request.url).searchParams.get('name')
          const named = (kind: string) => disposition(kind, name)
          const bytes = Buffer.from(attachment.data, 'base64')
          const common = {'x-content-type-options': 'nosniff', 'cache-control': 'private, max-age=31536000, immutable'}
          // A picture still draws inline; its sent name, when the header may carry it, is what a
          // Save Image As in its own tab offers, never the 64-hex id. No name: no disposition, as before.
          if (PICTURES.has(type)) {
            const inline = named('inline')
            return new Response(bytes, {headers: {...common, 'content-type': type, ...(inline === 'inline' ? {} : {'content-disposition': inline})}})
          }
          if (type === 'text/plain') return new Response(bytes, {headers: {...common, 'content-type': 'text/plain; charset=utf-8', 'content-disposition': named('attachment'), 'content-security-policy': 'sandbox'}})
          if (type === 'application/pdf') return new Response(bytes, {headers: {...common, 'content-type': 'application/pdf', 'content-disposition': named('attachment'), 'content-security-policy': 'sandbox'}})
          return new Response('not a picture, a text file or a PDF', {status: 415})
        } catch (e) {
          // Only Barkpark's own 404 is a missing file. A 5xx, a refused token or a dropped link is
          // Barkpark failing just now: 502 with no cache header, so a reload fetches it again.
          if (e instanceof BarkparkError && e.status === 404) return new Response('not found', {status: 404})
          return new Response('Barkpark could not give this file just now', {status: 502})
        }
      },
    },
  },
})
