// A tiny Chrome DevTools Protocol client for the oracle: Grok Bot.app started
// with --remote-debugging-port. Node 22's built-in WebSocket, no installs.
// Read-only by design (O1): it reads the page; gestures live in recipes.
export const PORT = Number(process.env.ORACLE_PORT || 9333);
const CONNECT_MS = 5000;
const COMMAND_MS = 30000;

export async function targets(port = PORT) {
  const url = `http://127.0.0.1:${port}/json/list`;
  const res = await fetch(url, { signal: AbortSignal.timeout(CONNECT_MS), redirect: 'error' }).catch((cause) => {
    const hint = port === PORT ? `: open Grok Bot with --remote-debugging-port=${port}` : '';
    throw new Error(`nothing on 127.0.0.1:${port}${hint}`, { cause });
  });
  if (res.ok === false) {
    await res.body?.cancel().catch(() => {});
    throw new Error(`${url} returned HTTP ${res.status}`);
  }
  const list = await res.json().catch((cause) => { throw new Error(`could not read the browser target list on port ${port}`, { cause }); });
  if (!Array.isArray(list)) throw new Error(`the browser target list on port ${port} is not an array`);
  return list;
}

// The app's main window: the first page target that is not DevTools.
export async function mainPage(port = PORT) {
  const page = (await targets(port)).find((t) => t?.type === 'page' && typeof t.url === 'string' && !t.url.startsWith('devtools://'));
  if (!page) throw new Error(`no page on port ${port}: is it running with --remote-debugging-port=${port}?`);
  return page;
}

export async function connect(target, port = PORT) {
  const t = target ?? await mainPage(port);
  const url = typeof t.webSocketDebuggerUrl === 'string' ? URL.parse(t.webSocketDebuggerUrl) : null;
  if (!url || !['ws:', 'wss:'].includes(url.protocol)) throw new Error(`the page on port ${port} has no valid debugger WebSocket URL`);
  const ws = new WebSocket(url.href);
  let id = 0;
  const waiting = new Map();
  const listeners = new Map();
  let closed, rejectOpen, opening;
  const drop = (why) => {
    if (closed) return;
    closed = new Error(why);
    rejectOpen?.(closed);
    for (const { reject, timer } of waiting.values()) {
      clearTimeout(timer);
      reject(closed);
    }
    waiting.clear();
    listeners.clear();
  };
  const close = (why) => {
    if (closed) return;
    drop(why);
    ws.close();
  };
  ws.onclose = () => drop('the browser closed the connection');
  ws.onerror = () => close(rejectOpen ? `could not connect to the browser on port ${port}` : 'the connection to the browser failed');
  ws.onmessage = (m) => {
    if (closed) return;
    let msg;
    try { msg = JSON.parse(m.data); } catch {}
    if (!msg || (!Number.isSafeInteger(msg.id) && typeof msg.method !== 'string')) {
      close('the browser sent an invalid DevTools message');
      return;
    }
    if (Number.isSafeInteger(msg.id)) {
      const call = waiting.get(msg.id);
      if (!call) return;
      waiting.delete(msg.id);
      clearTimeout(call.timer);
      if (msg.error) call.reject(new Error(msg.error.message ?? 'DevTools command failed'));
      else if (!Object.hasOwn(msg, 'result')) call.reject(new Error('the browser reply has no DevTools result'));
      else call.resolve(msg.result);
    } else {
      for (const f of listeners.get(msg.method) ?? []) f(msg.params);
    }
  };
  try {
    await new Promise((resolve, reject) => {
      rejectOpen = reject;
      ws.onopen = resolve;
      opening = setTimeout(() => close(`timed out connecting to the browser on port ${port}`), CONNECT_MS);
    });
  } finally {
    clearTimeout(opening);
    rejectOpen = undefined;
    ws.onopen = null;
  }
  if (closed) throw closed;

  const send = (method, params = {}) => new Promise((resolve, reject) => {
    if (closed) return reject(closed);
    if (ws.readyState !== WebSocket.OPEN) return reject(new Error('the browser connection is closing'));
    const request = ++id;
    const data = JSON.stringify({ id: request, method, params });
    const timer = setTimeout(() => {
      waiting.delete(request);
      reject(new Error(`timed out waiting for ${method} after ${COMMAND_MS / 1000} s`));
    }, COMMAND_MS);
    waiting.set(request, { resolve, reject, timer });
    try { ws.send(data); } catch (error) {
      clearTimeout(timer);
      waiting.delete(request);
      reject(error);
    }
  });
  // Evaluate a function in the page and return its JSON result.
  const evaluate = async (fn, ...args) => {
    const r = await send('Runtime.evaluate', { expression: `(${fn})(...${JSON.stringify(args)})`, returnByValue: true, awaitPromise: true });
    if (r?.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    if (!r?.result) throw new Error('Runtime.evaluate returned no DevTools result');
    return r.result.value;
  };
  const on = (method, f) => {
    if (closed) throw closed;
    listeners.set(method, [...(listeners.get(method) || []), f]);
  };
  return { send, evaluate, on, close: () => close('the browser connection was closed'), target: t };
}
