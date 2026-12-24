import {AsyncLocalStorage} from 'node:async_hooks'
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
// cannot be drawn leaves an open page standing; a new one gets the error, and is told to load when the code is mended.
const STILL_MS = 300
const ANSWER_MS = 5000
const brokenPage = (why: string) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light dark"><title>BarkBot</title>
<p style="font: 15px system-ui; margin: 40px 24px 16px">BarkBot's code cannot be drawn. This page loads by itself when it can.</p>
<pre style="margin: 0 24px; white-space: pre-wrap">${why.replace(/\x1b\[[0-9;]*m/g, '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</pre>
<script type="module">import {createHotContext} from '/@vite/client'; createHotContext('/document').send('barkbot:drawn', 0)</script></html>`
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
      let why = '' // the error, when the page cannot be drawn
      let waiting: (() => void)[] = []
      // Tries the front page. Only an answer that says "error" is a no: one that hangs may be slow for another reason.
      const error = async () => {
        const url = server.resolvedUrls?.local[0] ?? server.resolvedUrls?.network[0]
        const said = await fetch(url!, {signal: AbortSignal.timeout(ANSWER_MS)}).then(async (r) => [r.status, await r.text()] as const).catch(() => null)
        if (!said || said[0] < 500) return ''
        const tried = isRunnableDevEnvironment(ssr) ? ssr.runner.import('/src/router.tsx') : Promise.resolve()
        return tried.then(() => said[1], (e) => String(e?.message ?? e)).then((text) => text || `status ${said[0]}`)
      }
      soon = () => {
        clearTimeout(still)
        const mine = (still = setTimeout(async () => {
          const now = await error()
          if (still !== mine) return
          still = undefined
          why = now
          if (!why && !starting()) {
            unsure = false
            for (const page of server.ws.clients) {
              if (had.get(page)! >= code) continue
              had.set(page, last)
              page.send({type: 'full-reload', path: '*'})
            }
          }
          const go = waiting
          waiting = []
          for (const answer of go) answer()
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
      server.middlewares.use((req, res, go) => {
        if (req.method !== 'GET' || !req.headers.accept?.includes('text/html')) return go()
        const answer = () => (why ? void res.writeHead(500, {'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store'}).end(brokenPage(why)) : drawing.run(last, go))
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
