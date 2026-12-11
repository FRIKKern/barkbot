// Screenshots and a short video of r2/hunder/index.html, opened from file://.
// The browser is closed on every exit path: normal end, error, signal, and a hard timeout.
import { chromium } from '../../tools/node_modules/playwright/index.mjs'
import { mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { assertBrowserAllowed } from '../../../../../scripts/lib/no-browser.mjs'

assertBrowserAllowed()   // never on a machine marked no-browser (the Studio); before anything starts

const DIR = join(homedir(), 'scratch/bb-mark/r2/hunder')
const URL = 'file://' + join(DIR, 'index.html')
const SHOTS = join(DIR, 'shots')
const EXE = join(homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-mac-arm64/chrome-headless-shell')
const mode = process.argv[2] || 'all' // all | quick | video
mkdirSync(SHOTS, { recursive: true })

let browser
const close = async () => { if (browser) { const b = browser; browser = null; await b.close().catch(() => {}) } }
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, async () => { await close(); process.exit(130) })
const killer = setTimeout(async () => { console.error('timeout'); await close(); process.exit(124) }, 240_000)

const requests = []
async function page(ctx) {
  const p = await ctx.newPage()
  p.on('request', (r) => { if (!r.url().startsWith('file://') && !r.url().startsWith('data:')) requests.push(r.url()) })
  p.on('pageerror', (e) => console.error('pageerror', e.message))
  p.on('console', (m) => { if (m.type() === 'error') console.error('console', m.text()) })
  return p
}
async function setup(p, theme, colour) {
  await p.goto(URL)
  await p.evaluate(([theme, colour]) => {
    document.querySelector(`#theme [data-v="${theme}"]`).click()
    if (colour) document.querySelector(`#colour [aria-label="${colour}"]`).click()
  }, [theme, colour])
  await p.waitForTimeout(900)
}
const SECTIONS = ['lineup', 'a-spiss', 'a-beagle', 'a-puddel', 'a-mops', 'a-katt', 'a-ugle', 'amber', 'mock-card']

try {
  browser = await chromium.launch({ executablePath: EXE, headless: true })
  if (mode === 'quick') {
    for (const theme of ['light', 'dark']) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 3, reducedMotion: 'reduce' })
      const p = await page(ctx)
      await setup(p, theme)
      for (const id of ['lineup', 'a-spiss', 'amber']) await p.locator('#' + id).screenshot({ path: join(SHOTS, `q-${id}-${theme}.png`) })
      await ctx.close()
    }
  }
  if (mode === 'all') {
    for (const w of [1440, 390]) for (const theme of ['light', 'dark']) {
      const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 2, reducedMotion: 'no-preference' })
      const p = await page(ctx)
      await setup(p, theme)
      const sw = await p.evaluate(() => document.documentElement.scrollWidth)
      if (sw > w) console.error(`horizontal scroll at ${w}: ${sw}`)
      for (const id of SECTIONS) await p.locator('#' + id).screenshot({ path: join(SHOTS, `${id}-${theme}-${w}.png`) })
      await p.screenshot({ path: join(SHOTS, `page-${theme}-${w}.png`), fullPage: true })
      // The mock with the yellow and the orange bot open.
      if (w === 1440) for (const i of [1, 4]) { await p.locator(`[data-open="${i}"]`).click(); await p.waitForTimeout(300); await p.locator('#mock-card').screenshot({ path: join(SHOTS, `mock-${i}-${theme}-${w}.png`) }) }
      await ctx.close()
      if (w === 1440) {
        // Reduced motion by the system setting: still frames, and the whole page in yellow and in orange.
        const c2 = await browser.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 2, reducedMotion: 'reduce' })
        const p2 = await page(c2)
        await setup(p2, theme)
        const on = await p2.evaluate(() => document.documentElement.classList.contains('still'))
        if (!on) console.error('reduced motion not picked up from the system setting')
        for (const id of ['lineup', 'a-spiss', 'a-katt', 'a-ugle']) await p2.locator('#' + id).screenshot({ path: join(SHOTS, `still-${id}-${theme}-${w}.png`) })
        for (const colour of ['Gul', 'Oransje']) {
          await p2.evaluate((c) => document.querySelector(`#colour [aria-label="${c}"]`).click(), colour)
          await p2.waitForTimeout(200)
          await p2.locator('#lineup').screenshot({ path: join(SHOTS, `still-lineup-${colour}-${theme}-${w}.png`) })
        }
        await c2.close()
      }
    }
  }
  if (mode === 'all' || mode === 'video') {
    const vdir = join(SHOTS, 'video-tmp')
    rmSync(vdir, { recursive: true, force: true })
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, recordVideo: { dir: vdir, size: { width: 1280, height: 720 } } })
    const p = await page(ctx)
    await setup(p, 'dark')
    await p.evaluate(() => { document.documentElement.style.zoom = '1.6' })
    // The line-up's working and waiting rows, then the yellow and orange panes.
    await p.evaluate(() => { const el = document.querySelectorAll('#lineup .rowhead')[1]; el.style.scrollMarginTop = '8px'; el.scrollIntoView({ block: 'start' }) })
    await p.waitForTimeout(5800)
    await p.evaluate(() => { const el = document.querySelector('#amber .amber'); el.style.scrollMarginTop = '8px'; el.scrollIntoView({ block: 'start' }) })
    await p.waitForTimeout(5600)
    await ctx.close()
    const f = readdirSync(vdir).find((x) => x.endsWith('.webm'))
    renameSync(join(vdir, f), join(SHOTS, 'hunder-working-waiting-dark.webm'))
    rmSync(vdir, { recursive: true, force: true })
  }
} catch (e) {
  console.error('failed', e)
  process.exitCode = 1
} finally {
  await close()
  clearTimeout(killer)
}
console.log('non-file requests:', requests.length ? requests : 'none')
