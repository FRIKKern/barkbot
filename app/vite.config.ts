import {AsyncLocalStorage} from 'node:async_hooks'
import type {ServerResponse} from 'node:http'
import {defineConfig, isRunnableDevEnvironment, loadEnv, type Plugin, type ViteDevServer} from 'vite'
import {tanstackStart} from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import {holdBuild, readBuild, type Build} from './running-build.ts'

// The app's own version and What's new for Settings > Updates (running-build.ts). BARKBOT_VERSION wins as
// the version when set: Gate A and behaviour pin it (scripts/lib/pinned-version.mjs), so a record does not
// move with every commit. A built app says the commit it was built from: both names are constants in it.
// A dev server stays up while git switches the files under it, so there the names are not constants: on the
// server they are read from the commit checked out now, and each page is sent the values its own document was
// drawn with (routes/__root.tsx), which a page keeps until it is loaded again.
const versionOf = (build: Build | null) => process.env.BARKBOT_VERSION || (build?.version ?? null)
const changesOf = (build: Build | null) => build?.changes ?? null

// When the code under an open page changes, the page is loaded again. Vite would put the new code into the page as it stands, one
// file at a time: the message box is then drawn anew and empty while the page counts its draft as read, and words not sent are
// written over. Loaded again, the page finds them where the browser keeps them, and what is typed meanwhile stays in the box
// (Composer.tsx). A stylesheet still goes straight in.
// One rule, however the files come: a document carries the number the code had when its drawing began, and says it when its line
// to the server opens (routes/__root.tsx). When the files have been still for a moment and the page can be drawn, a page with a
// number older than the last change is told to load, whether its line was open at the change or opens later. The page it gets has
// the newest number, so no load comes again without a new change. A document asked for in that moment waits for it. Code that
// cannot be drawn leaves an open page standing.
// A page whose drawing fails, for whatever reason, is answered with a small page in plain words instead of the server's bare one.
// It is told to load when its own address can be drawn again, and only then. The server tries that address after each change, and
// between changes by itself, each wait twice the one before, a minute at most: a fault outside the code passes too, and nothing is asked for in
// quick order.
const STILL_MS = 300
const ANSWER_MS = 5000
const SLOW_MS = 60_000 // a failed page's own address may be slow and good
const RETRY_MS = 1000 // the first wait is twice this
const RETRY_MOST_MS = 60_000 // no wait is longer: after a long fault the page is back within a minute or so
const REASON_MS = 1000
const NOT_A_PAGE = /^\/(api\/|_serverFn\/|src\/|node_modules\/|@)/
const failedPage = (why: string) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light dark"><title>BarkBot can't show this page right now</title>
<main style="font: 15px/1.5 system-ui; margin: 40px 24px; max-width: 80ch"><h1 style="font-size: 20px; margin: 0 0 8px">BarkBot can't show this page right now</h1>
<p style="margin: 0 0 24px">It comes back by itself when BarkBot works again. You don't need to reload.</p>${why && `
<h2 style="font-size: 15px; margin: 0 0 8px">What the server says</h2>
<pre style="margin: 0; white-space: pre-wrap; overflow-wrap: anywhere">${why.replace(/\x1b\[[0-9;]*m/g, '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</pre>`}</main>
<script type="module">import {createHotContext} from '/@vite/client'; createHotContext('/document').send('barkbot:failed', [location.pathname, location.search])</script></html>`
const loadAgain = (): Plugin => {
  let last = 0 // the newest number
  let code = 0 // the last change of code
  let look = 0 // the last change of a stylesheet: an open page has it already, one still loading may not
  let unsure = false // something changed, and the page has not been drawn since
  let soon = () => {}
  const next = () => (last = Math.max(last + 1, Date.now()))
  return {
    name: 'barkbot:load-again',
    apply: 'serve',
    configureServer(server) {
      const {client, ssr} = server.environments
      const had = new WeakMap<object, number>() // each open page's number
      const drawing = new AsyncLocalStorage<number>() // the number when a document was asked for
      // Its own settings changed as well: the server is starting again, and the page loads itself when it answers.
      const starting = () => !!(server as ViteDevServer & {_restartPromise?: unknown})._restartPromise || server.environments.client !== client
      let still: NodeJS.Timeout | undefined // set while files are awaited or the page is being tried
      const failed = new Map<object, [string, string]>() // each open small page, and the address it stands for
      let again: NodeJS.Timeout | undefined // set while the failed pages' next try is awaited or under way
      let pause = RETRY_MS
      let tried = 0
      let waiting: (() => void)[] = []
      // Whether this address can be drawn: null when there was no answer in time.
      const draws = async ([path, search]: [string, string], ms: number) => {
        const to = Object.assign(new URL(server.resolvedUrls?.local[0] ?? server.resolvedUrls?.network[0] ?? 'http://localhost'), {pathname: path, search})
        return fetch(to, {signal: AbortSignal.timeout(ms)}).then((r) => (void r.body?.cancel(), r.status < 500), () => null)
      }
      const reload = (page: object) => {
        had.set(page, last)
        ;(page as {send: (m: object) => void}).send({type: 'full-reload', path: '*'})
      }
      // The server keeps the error of code that failed as it was loaded, also when the package or file it asked for has come since.
      // What failed is forgotten before each try. What was loaded well is not run again, but for code that asks for the failed code on
      // demand, and what asks for that. Vite also remembers what was not there until a file comes in a folder it watches, and it does
      // not watch packages: so it is told that one may have come.
      const forget = async () => {
        if (!isRunnableDevEnvironment(ssr)) return
        const loaded = [...ssr.runner.evaluatedModules.idToModuleMap.values()].filter((m) => m.evaluated)
        await Promise.all(loaded.map((m) => m.promise?.catch(() => {
          const known = ssr.moduleGraph.getModuleById(m.id)
          if (known) ssr.moduleGraph.invalidateModule(known)
        })))
        await Promise.all([client, ssr].map((e) => e.pluginContainer.watchChange(`${server.config.root}/node_modules`, {event: 'create'})))
      }
      const retry = (ms: number) => {
        clearTimeout(again)
        const mine = (again = setTimeout(async () => {
          const open = new Set<object>(server.ws.clients)
          for (const page of failed.keys()) if (!open.has(page)) failed.delete(page)
          // The try is made also when this fails or takes long.
          if (failed.size) await Promise.race([forget().catch(() => {}), new Promise((ok) => setTimeout(ok, ANSWER_MS))])
          await Promise.all([...failed].map(async ([page, address]) => {
            if ((await draws(address, SLOW_MS)) && failed.delete(page)) reload(page)
          }))
          if (again !== mine) return
          again = undefined
          tried = Date.now()
          if (failed.size) retry((pause = Math.min(pause * 2, RETRY_MOST_MS)))
        }, ms).unref())
      }
      // The error in the code, when there is one that says itself soon.
      const reason = async () => {
        const said = isRunnableDevEnvironment(ssr) ? ssr.runner.import('/src/router.tsx').then(() => '', (e) => String(e?.message ?? e)) : ''
        return Promise.race([said, new Promise<string>((ok) => setTimeout(ok, REASON_MS, ''))])
      }
      // The answer to a request for a page: one that says "error" goes nowhere, and the small page goes in its place.
      const orFailedPage = (res: ServerResponse) => {
        const {writeHead, end} = res
        const fail = () => {
          res.write = () => true
          res.end = ((done?: unknown) => (typeof done === 'function' && done(), res)) as typeof end
          void reason().then((why) => {
            for (const name of res.getHeaderNames()) res.removeHeader(name)
            writeHead.call(res, 500, {'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store'})
            end.call(res, failedPage(why), 'utf-8')
          })
          return res
        }
        res.writeHead = ((status: number, ...rest: []) => (status < 500 ? writeHead.call(res, status, ...rest) : fail())) as typeof writeHead
        res.end = ((...all: Parameters<typeof end>) => (res.headersSent || res.statusCode < 500 ? end.apply(res, all) : fail())) as typeof end
      }
      soon = () => {
        clearTimeout(still)
        const mine = (still = setTimeout(async () => {
          // Only an answer that says "error" is a no: a front page that hangs may be slow for another reason.
          const no = (await draws(['/', ''], ANSWER_MS)) === false
          if (still !== mine) return
          still = undefined
          if (!no && !starting()) {
            unsure = false
            for (const page of server.ws.clients) {
              if (failed.has(page) || had.get(page)! >= code) continue
              reload(page)
            }
          }
          const go = waiting
          waiting = []
          for (const answer of go) answer()
          pause = RETRY_MS
          retry(0)
        }, STILL_MS))
      }
      // Higher than any number of the server before it, also when this one took its place in the same process.
      server.httpServer?.once('listening', () => {
        code = last = Math.max(last + 1, Date.now(), ((globalThis as {__DRAWN_FROM__?: number}).__DRAWN_FROM__ ?? 0) + 1)
        Object.defineProperty(globalThis, '__DRAWN_FROM__', {configurable: true, get: () => drawing.getStore() ?? last})
      })
      server.ws.on('vite:client:connect', (_: unknown, page: object) => void had.set(page, last))
      server.ws.on('barkbot:drawn', (number: number, page: object) => {
        had.set(page, number < look ? 0 : number)
        if (had.get(page)! < code) soon()
      })
      server.ws.on('barkbot:failed', (address: [string, string], page: object) => {
        failed.set(page, address)
        if (again) return
        if (Date.now() - tried > pause * 2 + SLOW_MS) pause = RETRY_MS // the fault before this one is long over
        retry((pause = Math.min(pause * 2, RETRY_MOST_MS)))
      })
      server.middlewares.use((req, res, go) => {
        if (req.method !== 'GET' || !req.headers.accept?.includes('text/html')) return go()
        if (!NOT_A_PAGE.test(req.url ?? '')) orFailedPage(res)
        const answer = () => drawing.run(last, go)
        if (still) waiting.push(answer)
        else answer()
      })
    },
    hotUpdate: {
      order: 'post',
      handler({type, file, modules, server, timestamp}) {
        const {client, ssr} = server.environments
        // A file that names a new one may have been drawn before the new one came: the server would keep that error for good.
        const isNew = type === 'create' && file.startsWith(`${server.config.root}/src/`)
        if (isNew) {
          ssr.moduleGraph.invalidateAll()
          if (isRunnableDevEnvironment(ssr)) ssr.runner.clearCache()
        }
        if (modules.length || isNew) unsure = true
        if (unsure) soon()
        if (this.environment !== client || !modules.length) return
        // The document names styles.css by a line of code: that has not changed, and swapping it would draw the page anew.
        if (file.endsWith('.css')) {
          look = next()
          return modules.filter((m) => m.type !== 'js')
        }
        code = next()
        const seen = new Set<(typeof modules)[number]>()
        for (const m of modules) client.moduleGraph.invalidateModule(m, seen, timestamp, true)
        return []
      },
    },
  }
}

export default defineConfig(({command, isPreview, mode}) => {
  // Server-only settings from the repo-root .env. Not VITE_-prefixed, so they never reach the
  // browser bundle: the Barkpark token lives only in server functions (D1, T1).
  Object.assign(process.env, loadEnv(mode, '..', ['BARKPARK_']))
  const dev = command === 'serve' && !isPreview
  const build = dev ? null : readBuild()
  if (dev) {
    const now = holdBuild(() => readBuild())
    Object.defineProperties(globalThis, {
      __BARKBOT_VERSION__: {configurable: true, get: () => versionOf(now())},
      __BARKBOT_CHANGES__: {configurable: true, get: () => changesOf(now())},
    })
  }
  return {
    // The behaviour run's parallel workers (scripts/lib/behaviour-workers.mjs) each start a dev server: each keeps its
    // pre-bundled dependencies in a folder of its own (under node_modules), so one server's re-bundle never swaps the
    // files another is serving. Unset: Vite's own node_modules/.vite.
    ...(process.env.BARKBOT_VITE_CACHE_DIR ? {cacheDir: process.env.BARKBOT_VITE_CACHE_DIR} : {}),
    server: {port: 3170, strictPort: true},
    define: dev ? {} : {__BARKBOT_VERSION__: JSON.stringify(versionOf(build)), __BARKBOT_CHANGES__: JSON.stringify(changesOf(build))},
    // Server-only modules imported into browser code fail the build instead of leaking.
    plugins: [tanstackStart({importProtection: {behavior: 'error', client: {files: ['**/src/server/**']}}}), viteReact(), loadAgain()],
  }
})
