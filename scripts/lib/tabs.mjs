// Several tabs of one browser, in Node: the real outbox, draft-kept, waiting-kept, sent-notes and useConversation.send, a
// module of its own for each tab. Each tab reads its own copy of localStorage, and hears of another's writes as they are
// delivered (`W.lag`: late), as a browser whose tabs are processes may do; locks and IndexedDB are one for all. `W.quota`
// and `W.idbMode` make a store full, slow, stuck or refusing. `server` answers by the send key, and remembers all but a
// 5xx. The page and its box are a small copy of what routes/index.tsx and Composer.tsx do with the modules.
import {readFileSync} from 'node:fs'
import {registerHooks, stripTypeScriptTypes} from 'node:module'
import {pathToFileURL} from 'node:url'
const root = new URL('../../app/src/chat/', import.meta.url).href
/** Another version of these modules, its app/src/chat/ as a folder: OLD=<folder>. A tab may be of it (`tab(…, true)`). */
export const OLD = process.env.OLD && pathToFileURL(`${process.env.OLD}/`).href
const of = (url) => url?.startsWith(root) || (OLD && url?.startsWith(OLD))
const REACT = `export const useState = (v) => [v, () => {}], useRef = (v) => ({current: v}), useCallback = (f) => f, useSyncExternalStore = () => null, useEffect = () => {}`
const API = 'const x = () => { throw Error("api") }; export const answerApproval = x, answerQuestion = x, sendMessage = x, uploadAttachment = x'
const js = (s) => 'data:text/javascript,' + encodeURIComponent(s)
registerHooks({
  resolve(name, c, next) {
    if (name === 'react') return next(js(REACT), c)
    if (name === './api') return next(js(API), c)
    if (of(c.parentURL) && name.startsWith('./') && !name.includes('?')) { const q = new URL(c.parentURL).search; return {url: new URL(name.endsWith('.ts') ? name : name + '.ts', c.parentURL).href + q, shortCircuit: true, format: 'module'} }
    return next(name, c)
  },
  load(url, c, next) {
    if (!of(url)) return next(url, c)
    const n = new URL(url).searchParams.get('page')
    const T = `globalThis.__tabs[${n}]`
    let s = readFileSync(new URL(url.split('?')[0]), 'utf8').replaceAll('import.meta.env.DEV', 'false')
    s = s.replaceAll('window.localStorage', `${T}.ls`).replaceAll('window.indexedDB', `${T}.idb`).replaceAll('window.sessionStorage', `${T}.ss`).replaceAll('window.addEventListener', `${T}.on`).replace(/\bnavigator\b/g, `${T}.nav`)
    return {format: 'module', shortCircuit: true, source: stripTypeScriptTypes(s)}
  },
})
globalThis.document ??= {hidden: false, addEventListener() {}}
globalThis.window ??= {addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout}
globalThis.requestAnimationFrame ??= (f) => setTimeout(f, 1)
export const W = {dbs: {}, clock: 0, tabs: [], locks: new Map(), pages: new Map(), seq: 0, idbMode: () => 'ok', lag: new Set(), quota: () => false, owner: new Map(), disk: {}}
globalThis.__tabs = W.tabs
export const sleep = (ms = 0) => new Promise((r) => setTimeout(r, ms))
export const tick = async (n = 12) => { for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)) }
class LS { getItem(k) { return Object.hasOwn(this, k) ? this[k] : null } }
function ls(tab) {
  const s = new LS()
  const d = (k, f) => Object.defineProperty(s, k, {enumerable: false, value: f})
  const out = (k, v) => { const seq = ++W.seq; tab.own.set(k, seq); if (v === null) delete W.disk[k]; else W.disk[k] = v; for (const o of W.tabs) if (o !== tab && o.open) { o.inbox.push({key: k, newValue: v, seq}); if (W.late) setTimeout(() => o.open && W.deliver(o, seq), W.late(o)); else if (!W.lag.has(o)) queueMicrotask(() => W.deliver(o)) } }
  // A closed tab runs no more: what its code still does here reaches nobody.
  d('setItem', (k, v) => { if (!tab.open) return; if (W.quota(k, v, tab)) throw new Error('QuotaExceeded'); s[k] = String(v); out(k, String(v)) })
  d('removeItem', (k) => { if (!tab.open || !Object.hasOwn(s, k)) return; delete s[k]; out(k, null) })
  return s
}
W.deliver = (o, to = Infinity) => { while (o.inbox.length && o.inbox[0].seq <= to) { const e = o.inbox.shift(); if ((o.own.get(e.key) ?? 0) < e.seq) { if (e.newValue === null) delete o.ls[e.key]; else o.ls[e.key] = e.newValue } o.heard.push(e); o.fire('storage', e); o.onstorage?.(e) } }
/** What a tab has for itself (`tab.ses`), also after it is loaded again. A tab made from another begins with a copy of it. `W.noSes`: the browser refuses it. */
const ss = (tab) => { const may = () => { if (W.noSes) throw new Error('SecurityError') }
  return {getItem: (k) => (may(), tab.ses.get(k) ?? null), setItem: (k, v) => { may(); if (tab.open) tab.ses.set(k, String(v)) }, removeItem: (k) => { may(); if (tab.open) tab.ses.delete(k) }} }
function idb(tab) { // enough of IndexedDB: a transaction is run in order, whole or not at all, and waits for a write begun before it
  return {open(name) {
    const D = (W.dbs[name] ??= {all: new Map(), tail: Promise.resolve(), write: Promise.resolve()}) // one queue for each database
    const r = {}
    setImmediate(() => { r.result = {close() {}, transaction: (_s, mode) => {
      const t = {}; let pending = 0, ended = false; const ch = new Map(); const m = {has: (k) => ch.has(k) ? ch.get(k) !== undefined : D.all.has(k), get: (k) => ch.has(k) ? ch.get(k) : D.all.get(k)}
      const how = W.idbMode(mode, tab, name), before = mode === 'readwrite' ? D.tail : D.write; let over; const end = new Promise((ok) => { over = ok }); D.tail = Promise.all([D.tail, end]); if (mode === 'readwrite') D.write = Promise.all([before, end])
      const soon = (f) => void before.then(() => setImmediate(f))
      const fin = () => { if (ended || pending) return; ended = true; const c = () => { if (tab.open) for (const [k, v] of ch) v === undefined ? D.all.delete(k) : D.all.set(k, v); W.log?.(tab, ch) }
        if (typeof how === 'object' && how.late) { c(); setTimeout(() => { over(); t.oncomplete?.() }, how.late) } else { over(); if (how === 'fail') t.onabort?.(); else { c(); t.oncomplete?.() } } }
      const req = (f) => { const q = {}; pending++; if (how === 'stuck') return q; soon(() => { if (how === 'fail') { pending--; q.onerror?.(); return void setImmediate(fin) } q.result = f(); q.onsuccess?.(); pending--; setImmediate(fin) }); return q }
      t.objectStore = () => ({get: (k) => req(() => structuredClone(m.get(k))), put: (v, k) => { ch.set(k, structuredClone(v)); return req(() => k) }, delete: (k) => { ch.set(k, undefined); return req(() => {}) },
        openCursor: () => { let keys; const q = {}; pending++; let i = 0
          const go = () => soon(() => { keys ??= [...new Set([...D.all.keys(), ...ch.keys()])].filter((k) => m.has(k)).sort(); const k = keys[i++]; q.result = k === undefined ? null : {key: k, value: m.get(k), delete: () => ch.set(k, undefined), continue: () => { pending++; go() }}; q.onsuccess?.(); pending--; setImmediate(fin) }); if (how === 'fail' || how === 'stuck') { if (how === 'fail') setImmediate(() => { pending--; fin() }) } else go(); return q }})
      return t } }; r.onsuccess?.() })
    return r
  }}
}
function nav(tab) { return {locks: {
  request(name, f) { if (name.startsWith('barkbot.page.')) { W.pages.set(name, tab); return new Promise(() => {}) }
    const q = W.locks.get(name) ?? []; W.locks.set(name, q)
    return new Promise((ok, no) => { q.push({tab, run: () => { Promise.resolve().then(f).then(ok, no).finally(() => W.free(name, tab)) }}); if (q.length === 1) setImmediate(() => q[0]?.run()) }) },
  query: async () => ({held: [...W.pages].map(([name]) => ({name}))}),
}} }
/** A browser that has locks and refuses them. */
const refused = () => ({locks: {request: async () => { throw new Error('SecurityError') }, query: async () => ({held: []})}})
W.free = (name, tab) => { const q = W.locks.get(name); if (!q?.length || q[0].tab !== tab) return; q.shift(); if (q.length) setImmediate(() => q[0]?.run()) }
/** A page goes, and says so to itself first; `killed`: it had no moment for that, as on a phone. */
export const close = (tab, killed) => { if (tab.open && !killed) tab.fire('pagehide', {}); tab.open = false; for (const [k, t] of W.pages) if (t === tab) W.pages.delete(k); for (const [name, q] of W.locks) { const mine = q[0]?.tab === tab; const rest = q.filter((x) => x.tab !== tab); W.locks.set(name, rest); if (mine && rest.length) setImmediate(() => rest[0].run()) } }

export const NOANS = 'it may have been sent: look in the conversation before sending it again.'
export const OTHER = `This message was on its way from another tab as well, and what came of it is not known here, so ${NOANS}`
export const BLIND = `This message was not sent now: BarkBot is open in another tab, and this one cannot see what was sent there. From there ${NOANS}`
export const server = {ran: [], asked: [], idem: new Map(), next: [], up: 0,
  /** rules: key holds for one session, 24 h, same body; 5xx not remembered. next: list of 'ok'|'500'|'refuse'|'lost'(ran and remembered, gateway 502)|fn */
  async post(session, content, refs, key, by) {
    const k = `${session}|${key}`, body = JSON.stringify([content, refs]); server.asked.push({session, key, body, by})
    if (by?.end === 'busy') return {s: 429} // refused before its key is looked at
    const was = server.idem.get(k)
    if (was && Date.now() - was.at < 24 * 3600e3) { if (was.body !== body) return {s: 422, c: 'reused'}; return by?.end === 'lost' && server.again ? {s: 502} : {...was.answer, replay: true} }
    let how = server.next.shift() ?? by?.end ?? 'ok'; if (typeof how === 'function') how = await how()
    await sleep(server.ms ?? 0); if (how === 'drop') return {s: 502}; if (how !== 'refuse' && how !== 'kept') server.ran.push({at: Date.now(), session, key, content, refs, by, unheard: by?.unheard()})
    if (how === '500') return {s: 500}
    if (how === 'silent') throw Error('the line died')
    if (how === 'kept') return {s: 409}
    const answer = how === 'refuse' ? {s: 503, c: 'runtime_unavailable'} : {s: 202}
    server.idem.set(k, {body, answer, at: Date.now()})
    return how === 'lost' ? {s: 502} : answer
  }}
// A closed tab sends nothing more.
const stopped = () => new Promise(() => {})
const transport = (by, open) => ({events: () => '/e', upload: async () => { await sleep(server.slow ?? 0); if (!open()) await stopped(); return {id: `F${++server.up}`, media_type: 'text/plain', byte_size: 3} },
  async send(session, content, refs, key0) { let key = key0; for (;;) { if (!open()) await stopped(); const a = await server.post(session, content, refs, key, by())
    if (a.s === 422 && a.c === 'reused' && key === key0) { key = crypto.randomUUID(); continue }
    if (a.s === 202) return {accepted: true, key, ...(a.replay && {replay: true})}
    if (a.s === 500) return {unsure: '500', again: 'look', key}
    if (a.s === 409) return {failed: 'The model was not confirmed.', kept: true, key}
    if (a.s === 429) return {failed: 'rate limit exceeded', kept: true, ...(key !== key0 && {key})}
    if (a.s === 502) return {unsure: '502', again: 'safe', key}
    return {failed: 'This message was not sent (runtime unavailable). Send it again when the computer is reachable.', ...(key !== key0 && {key})} } }})
export const reset = () => { for (const t of W.tabs) t.open = false; W.dbs = {}; W.disk = {}; W.locks.clear(); W.pages.clear(); W.idbMode = () => 'ok'; W.lag.clear(); W.quota = () => false; W.late = null; W.nolocks = W.noSes = false; server.ms = server.slow = 0; Object.assign(server, {ran: [], asked: [], idem: new Map(), next: [], up: 0}) }
export const EARLIER = `An earlier try had no answer, so ${NOANS}`
/** A tab, as routes/index.tsx and Composer.tsx use the modules: one box. `ses`: what the tab had for itself (`t.ses` of its page before: it is loaded again); none: a new tab. */
export async function tab(session = 's', from, old = false, ses = new Map()) {
  const n = W.tabs.length, t = {n, old, ses, open: true, inbox: [], own: new Map(), heard: [], listens: []}
  W.tabs.push(t); t.ls = ls(t); t.ss = ss(t); t.idb = idb(t); t.nav = W.nolocks === 'refused' ? refused() : W.nolocks ? {} : nav(t) // plain http that is not localhost has no locks
  t.on = (kind, f) => void t.listens.push([kind, f]); t.fire = (kind, e) => { for (const [k, f] of t.listens) if (k === kind) f(e) }
  const src = from ?? W.tabs.filter((x) => x.open && x !== t).at(-1); if (src) for (const k of Object.keys(src.ls)) t.ls[k] = src.ls[k]
  W.loading = true // no clock runs meanwhile
  const [o, d, notes, conv, kept, past] = await Promise.all(['outbox', 'draft-kept', 'sent-notes', 'useConversation', 'waiting-kept', 'sent-history'].map((f) => import(`${old ? OLD : root}${f}.ts?page=${n}`)))
  W.loading = false
  Object.assign(t, {o, d, notes, conv, kept, past, session})
  t.box = {id: '', text: '', pictures: [], files: []}
  const LINES = {maybe: `This message was on its way when you left and had no answer yet, so ${NOANS}`, beside: conv.besideOthers}
  t.onstorage = (e) => { const id = o.goingIn(e) ?? notes.takenIn(e); if (id) { o.letGo(id); d.letGo(id); if (t.box.id === id) { t.box = {id: '', text: '', pictures: [], files: []}; t.took = (t.took ?? 0) + 1 } } }
  const hold = () => { const kept = d.hold('ada', {...t.box}, LINES); o.changed('ada', t.box.id, kept); return kept }
  t.prune = () => { notes.prune(); return t.kept.pruneTries?.() }
  t.start = async () => { const f = await d.load('ada', session, undefined, LINES, () => true); if (f) t.box = {id: f.id, text: f.text, pictures: f.pictures, files: f.files, line: f.line}; d.placed('ada', LINES); d.drawn?.('ada'); await tick(); return t }
  t.type = async (text, files = []) => { t.box = {id: o.newId(), text, pictures: [], files}; await hold(); await tick(); return t }
  t.enter = async () => { const h = t.box; if (!h.text && !h.files.length) return 'empty'; t.pressed = {tab: n, old, id: h.id, line: h.line, end: t.end, unheard: () => t.inbox.length > 0};  t.box = {id: '', text: '', pictures: [], files: []}
    o.next?.()
    const send = async () => { const out = o.enter('ada', h, 0, false, h.line); if (out === 'taken') return {why: null}; if (out === 'old') return {why: conv.besideOthers(LINES.maybe), id: h.id};
      if (out.items.length) d.moving('ada')
      const told = {why: ''}; const c = conv.useConversation(t.session, transport(() => t.pressed, () => t.open), null)
      const f = (go) => c.send(out.text, h.files.map((x) => ({data: x.data, name: x.name, file: true})), (w) => ((told.why = w), false), out, () => o.save(out), go)
      if (o.aim) o.aim(out, t.session) // the version before
      const got = await (o.aim ? o.turn(out, f, OTHER) : o.turn(out, t.session, f, {other: OTHER, earlier: EARLIER, blind: BLIND}))
      const why = o.doubted ? o.doubted(out, got, EARLIER, conv.besideOthers) : got
      if (why === null) { o.drop(out); return {why} }
      const line = why || told.why; if (t.open) o.box(out, line); return {why: line, id: out.id, out} }
    const p = send(); void hold(); const r = await p; if (!t.open) return r
    if (r.why !== null) { t.box = {...h, id: r.id, line: r.why}; await hold() } ; return r.why }
  return t
}
export const see = (t) => ({box: t.box.text, line: t.box.line})

/** A tab whose person writes, goes from bot to bot and comes back: what HomePage, Home (routes/index.tsx) and Composer.tsx do with
 *  the modules, for words and files. It opens with what the browser has written (`W.disk`), whoever wrote it. `t.m`: the open bot's
 *  page, with its box. `old`: of the version before (OLD). `ses`: as in `tab`. */
export async function writer(bot = 'ada', old = false, ses) {
  const t = await tab('s', {ls: W.disk}, old, ses), past = t.past, {o, d, conv, notes} = t, drafts = {}
  const maybe = `This message was on its way when you left and had no answer yet, so ${NOANS}`, beside = (why) => (o.asWritten ?? ((x) => x.replace(o.OTHER_TABS ?? '', '').trim()))(conv.besideOthers(why)), LINES = {maybe, beside}
  const empty = () => ({id: '', text: '', pictures: [], files: []}), has = (b) => !!(b.text || b.files.length)
  const hold = (m) => void (m.alive && t.open && o.changed(m.bot, m.box.id, d.hold(m.bot, {...m.box}, LINES)))
  /** The box holds something else now: another message, and a line it had is of words beside others. */
  const now = (m, text, files, line = m.box.line) => { const b = {...empty(), text, files}; m.box = has(b) ? {...b, id: o.newId(), line: (line && beside(line)) || undefined} : empty(); hold(m) }
  const putBack = (m, h, line) => { if (has(m.box)) now(m, [h.text, m.box.text].filter(Boolean).join('\n'), [...h.files, ...m.box.files], [line, m.box.line].find(o.mayHaveGone) ?? line); else { m.box = {...h, line}; hold(m) } }
  const leave = (id) => { o.letGo(id); d.letGo(id); for (const b of Object.keys(drafts)) if (drafts[b].id === id) delete drafts[b]; if (t.m.box.id === id) t.m.box = empty() }
  /** Files that another tab's message took with it leave the open box (Composer.tsx `part`), and what this tab keeps of its other bots. */
  const part = () => { const its = d.wentWith?.(t.m.bot), b = its && t.m.box; if (!b) return; const not = (all) => all.filter((x) => !its.files.includes(x.id)), next = {...b, pictures: not(b.pictures), files: not(b.files), line: (its.line && b.line && beside(o.noDoubt(b.line) ?? '')) || (its.line ? undefined : b.line)}
    if (next.pictures.length + next.files.length !== b.pictures.length + b.files.length) next.id = o.newId(); else if (next.line === b.line) return
    t.m.box = has(next) || next.pictures.length ? next : empty(); hold(t.m) }
  t.onstorage = (e) => { const id = o.goingIn(e) ?? notes.takenIn(e); if (id) { leave(id); part(); for (const [b, x] of d.wentAway?.(t.m.bot, LINES) ?? []) if (has(x)) drafts[b] = {...x}; else delete drafts[b] } t.heardOf?.(e) }
  t.drafts = drafts
  /** What the box says of the words in it that may have gone, whoever wrote them there (Composer.tsx `lost`). */
  t.lost = (bot, b) => (o.lost?.(bot, `s-${bot}`, o.hadOf(b.text, b.files), []) ? EARLIER : '')
  /** The line over the box as it is drawn, with what other tabs have sent of the draft since (Composer.tsx `sentToo`). */
  t.says = () => (o.sentToo ? o.sentToo(t.m.bot, t.m.box.id, t.m.box.line ?? null) : t.m.box.line) || undefined
  /** What is said over a box in use as something is found for it: its line and the one found, as one (Composer.tsx `saySo`). */
  const saySo = (found, still) => (found && o.withTabs(beside(o.asOne([found, still])), [found])) || still
  /** The same if only a line is found: the box's own comes first, and it is said without what it tells of other tabs (Composer.tsx `sayBeside`). */
  const sayBeside = (found, still) => (found && beside(o.asOne([still, found]) ?? '')) || still
  /** `drawn` false: the bot is left before what was found for it is drawn. */
  t.show = async (bot, drawn = true) => {
    const was = t.m
    if (was) { if (has(was.box)) drafts[was.bot] = {...was.box}; else delete drafts[was.bot]; was.alive = false }
    const start = drafts[bot], m = (t.m = {bot, alive: true, box: start ? {...start} : empty()})
    const found = await d.load(bot, `s-${bot}`, start && {...start}, LINES, () => m.alive && t.open)
    if (!m.alive || !t.open) return
    if (!drawn) return d.placed(bot, LINES)
    // Only a line: the box holds the same message still, with its id (Composer.tsx `sayBeside`), and tells of it only if that line is new.
    if (found && has(m.box) && !found.text && !found.files.length) { const line = sayBeside(found.line, m.box.line); d.placed(bot, LINES); d.drawn?.(bot); await sleep(); if (line !== m.box.line) m.box = {...m.box, line}, hold(m) }
    else if (found && has(m.box)) { const b = m.box; const parts = found.pieces ?? [{text: found.text}], later = b.text === (start?.text ?? '') ? parts.filter((p) => p.after) : []; m.box = {...empty(), id: o.newId(), text: [...parts.filter((p) => !later.includes(p)).map((p) => p.text), b.text, ...later.map((p) => p.text)].filter(Boolean).join('\n'), files: [...found.files, ...b.files], line: saySo(found.line, b.line) }; d.placed(bot, LINES); d.drawn?.(bot); await sleep(); hold(m) }
    else { if (found) m.box = {id: found.id, text: found.text, pictures: found.pictures, files: found.files, line: found.line}; d.placed(bot, LINES); d.drawn?.(bot) }
    part() // taken while it was read and drawn
  }
  /** Files are picked, as Composer.tsx `take`: the line asks for them no more. */
  t.write = (text, files = t.m.box.files) => { const {box} = t.m; now(t.m, text, files, files.filter((f) => !box.files.some((x) => x.id === f.id)).reduce((line, f) => (o.addedAgain ? o.addedAgain(line, f.name) : line), box.line) ?? null) }
  t.send = async (end) => {
    const m = t.m, h = m.box
    if (!has(h) || o.going(m.bot, o.mark()) > 0) return // it says that the last one is on its way
    const by = {tab: t.n, names: h.files.map((f) => f.name), id: h.id, line: h.line, end, unheard: () => t.inbox.length > 0}
    m.box = empty(); o.next(); past.addSent(m.bot, h.text)
    const out = o.enter(m.bot, h, 0, false, h.line)
    void sleep().then(() => hold(m))
    if (out === 'taken') return
    if (out.items.length) d.moving(m.bot)
    const told = {why: ''}, c = conv.useConversation(`s-${m.bot}`, transport(() => by, () => t.open), null)
    const f = (go) => c.send(out.text, h.files.map((x) => ({data: x.data, name: x.name, file: true})), (w) => ((told.why = w), false), out, () => o.save(out), go)
    const why = o.doubted(out, await o.turn(out, `s-${m.bot}`, f, {other: OTHER, earlier: EARLIER, blind: BLIND}), EARLIER, beside)
    if (!t.open) return
    if (why === null) { const only = o.unkept(m.bot).some((x) => x.out === out); o.drop(out); if (only) d.again(m.bot, LINES); return }
    const line = why || told.why, held = {...h, id: out.id}
    if (m.alive || t.m.bot === m.bot) { o.box(out, line); putBack(t.m, held, line) } else { o.back(out, line); d.returned(m.bot) }
  }
  await t.show(bot)
  return t
}
