import {createFileRoute} from '@tanstack/react-router'
import {bpStream, historyCursor, StreamOpenTimeout} from '../../server/barkpark'
import {requireOwnSessionRoute} from '../../server/own-session'

const OPEN = new TextEncoder().encode(': open\nretry: 1000\n\n')

// GET /api/chat/<session>/events: Barkpark's event stream for one conversation, passed through
// with the server's token. History first (event: message, id = seq), then the live run: a bot's
// computer sends its turn as event: runtime (turn_started, text_delta, turn_completed, error).
// event: chat (claude's own stream-json) is the older managed-session shape the page still reads.
// EventSource resends Last-Event-ID on reconnect.
// The cursor is historyCursor's: a first connect asks from 0.
export const Route = createFileRoute('/api/chat/$id/events')({
  server: {
    handlers: {
      GET: async ({request, params}) => {
        // One of BarkBot's own conversations only (server/own-session.ts): any other id, a malformed one
        // too, is not found.
        await requireOwnSessionRoute(params.id)
        // A refused or dropped link throws: 502 in one plain line, as the file route answers, not a 500 page.
        let up: Response
        try {
          up = await bpStream(`/v1/chat/sessions/${params.id}/events`, request.signal, historyCursor(request))
        } catch (e) {
          // No headers within READ_MS: 504, and the page opens it again.
          if (e instanceof StreamOpenTimeout) return new Response('Barkpark did not open this conversation in time', {status: 504, headers: {'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff'}})
          return new Response('Barkpark could not open this conversation just now', {status: 502, headers: {'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff'}})
        }
        // Refused (401, 403, 429…): the same status, the fleet retry reads it, in one plain line;
        // Barkpark's own body (its JSON, request ids) stays here.
        if (!up.ok || !up.body) { await up.body?.cancel(); return new Response('Barkpark did not open this conversation', {status: up.status, headers: {'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff'}}) }
        // 200 with a body that is not an event stream (a JSON error, a gateway's HTML page): EventSource saw no
        // event, the stream ended and the conversation sat empty. 502 in one plain line, and the page opens it again.
        if (!(up.headers.get('content-type') ?? '').toLowerCase().trimStart().startsWith('text/event-stream')) { await up.body.cancel(); return new Response('Barkpark sent something other than this conversation\'s stream', {status: 502, headers: {'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff'}}) }
        // Barkpark sends the headers at once but its first body bytes only with a keepalive, 30 s
        // later on a conversation with no rows, and a passed-through body reaches the browser only
        // with its first chunk: the page's stream opened 30 s late, and a first message gave up at
        // OPEN_MS (task-7ec7bb04a1125c4d). A comment line first opens it now; EventSource ignores it.
        // Its retry line: a dropped stream (a deploy, a reset link) opens again about 1 s later with
        // its Last-Event-ID, not after the browser's default of about 3 s.
        const body = up.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({start: (c) => c.enqueue(OPEN)}))
        return new Response(body, {headers: {'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive'}})
      },
    },
  },
})
