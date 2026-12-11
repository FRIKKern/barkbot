// Screenshots and a short video of ~/scratch/bb-mark/r2/skog/index.html, opened from file://.
// Adapted from ../../tools/shoot.mjs. The browser is closed on every exit path: normal end, error,
// signal, and a hard timeout.
import { chromium } from '../../tools/node_modules/playwright/index.mjs'
import { mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { assertBrowserAllowed } from '../../../../../scripts/lib/no-browser.mjs'

assertBrowserAllowed()   // never on a machine marked no-browser (the Studio); before anything starts

const ROOT = join(homedir(), 'scratch/bb-mark/r2/skog')
const URL = 'file://' + join(ROOT, 'index.html')
const SHOTS = join(ROOT, process.argv[2] === 'dev' ? 'dev' : 'shots')
const EXE = join(homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-mac-arm64/chrome-headless-shell')
const mode = process.argv[2] || 'all' // all | dev | video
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
async function setup(p, theme, { still = false, colour = null } = {}) {
  await p.goto(URL)
  await p.evaluate(([theme, still, colour]) => {
    document.querySelector(`#theme [data-v="${theme}"]`).click()
    if (still) document.getElementById('still').click()
    if (colour) document.querySelector(`#colour [aria-label="${colour}"]`).click()
  }, [theme, still, colour])
  await p.waitForTimeout(700)
}
const ANIMALS = ['spitz', 'stover', 'puddel', 'schnauzer', 'ugle', 'pinnsvin']

try {
  browser = await chromium.launch({ executablePath: EXE, headless: true })
  if (mode === 'dev') {
    for (const theme of ['light', 'dark']) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 4, reducedMotion: 'reduce' })
      const p = await page(ctx)
      await setup(p, theme)
      for (const id of ['overview', 'amber', 'mock-card']) await p.locator('#' + id).screenshot({ path: join(SHOTS, `${id}-${theme}.png`) })
      for (const a of ANIMALS) await p.locator(`#an-${a} .grid`).screenshot({ path: join(SHOTS, `an-${a}-${theme}.png`) })
      await ctx.close()
    }
  }
  if (mode === 'all') {
    for (const w of [1440, 390]) for (const theme of ['light', 'dark']) {
      const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 2, reducedMotion: 'no-preference' })
      const p = await page(ctx)
      await setup(p, theme)
      for (const id of ['overview', 'amber', 'mock-card', 'today', ...ANIMALS.map(a => 'an-' + a)]) await p.locator('#' + id).screenshot({ path: join(SHOTS, `${id}-${theme}-${w}.png`) })
      const sw = await p.evaluate(() => document.documentElement.scrollWidth)
      if (sw > w) console.error(`horizontal scroll at ${w}: ${sw}`)
      await p.screenshot({ path: join(SHOTS, `page-${theme}-${w}.png`), fullPage: true })
      await ctx.close()
      if (w === 1440) {
        // Reduced motion: still frames, by the system setting (no toggle press).
        const c2 = await browser.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 2, reducedMotion: 'reduce' })
        const p2 = await page(c2)
        await setup(p2, theme)
        const on = await p2.evaluate(() => document.documentElement.classList.contains('still'))
        if (!on) console.error('reduced motion not picked up from the system setting')
        await p2.locator('#overview').screenshot({ path: join(SHOTS, `overview-still-${theme}-${w}.png`) })
        for (const a of ANIMALS) await p2.locator(`#an-${a} .grid`).screenshot({ path: join(SHOTS, `an-${a}-still-${theme}-${w}.png`) })
        await c2.close()
        // The Botfarge picker on yellow and orange: the overview's «Venter på deg» row must still read.
        for (const colour of ['Gul', 'Oransje']) {
          const c3 = await browser.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 2, reducedMotion: 'reduce' })
          const p3 = await page(c3)
          await setup(p3, theme, { colour })
          await p3.locator('#overview').screenshot({ path: join(SHOTS, `overview-${colour.toLowerCase()}-${theme}-${w}.png`) })
          await p3.locator('#mock-card').screenshot({ path: join(SHOTS, `mock-${colour.toLowerCase()}-${theme}-${w}.png`) })
          await c3.close()
        }
      }
    }
  }
  if (mode === 'all' || mode === 'video') {
    // ≤12 s: every animal working and waiting (grey, then the picker set to yellow, then orange).
    const vdir = join(SHOTS, 'video-tmp')
    rmSync(vdir, { recursive: true, force: true })
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, recordVideo: { dir: vdir, size: { width: 1280, height: 720 } } })
    const p = await page(ctx)
    await setup(p, 'dark')
    await p.evaluate(() => {
      document.documentElement.style.zoom = '1.5'
      const g = document.querySelector('#overview .grid')
      // Keep only the two rows this video is about: Jobber and Venter på deg.
      const cells = [...g.children]; const per = 7
      cells.forEach((el, i) => { const row = Math.floor(i / per); if (row === 1 || row === 4) el.style.display = 'none' })
      g.style.scrollMarginTop = '6px'; g.scrollIntoView({ block: 'start' })
    })
    await p.waitForTimeout(3200)
    await p.evaluate(() => document.querySelector('#colour [aria-label="Gul"]').click())
    await p.waitForTimeout(3200)
    await p.evaluate(() => document.querySelector('#colour [aria-label="Oransje"]').click())
    await p.waitForTimeout(3200)
    await ctx.close()
    const f = readdirSync(vdir).find((x) => x.endsWith('.webm'))
    renameSync(join(vdir, f), join(SHOTS, 'working-waiting-dark.webm'))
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
