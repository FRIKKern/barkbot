// Screenshots and a short video of ~/scratch/bb-mark/r2/system/index.html, opened from file://.
// The browser is closed on every exit path: normal end, error, signal, and a hard timeout.
import { chromium } from '../../tools/node_modules/playwright/index.mjs'
import { mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { assertBrowserAllowed } from '../../../../../scripts/lib/no-browser.mjs'

assertBrowserAllowed()   // never on a machine marked no-browser (the Studio); before anything starts

const DIR = join(homedir(), 'scratch/bb-mark/r2/system')
const URL = 'file://' + join(DIR, 'index.html')
const SHOTS = join(DIR, 'shots')
const EXE = join(homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-mac-arm64/chrome-headless-shell')
const mode = process.argv[2] || 'all' // all | debug | rows | video
const OUT = (mode === 'debug' || mode === 'rows') ? join(SHOTS, 'dbg') : SHOTS
mkdirSync(OUT, { recursive: true })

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
async function setup(p, theme, hash = '') {
  await p.goto(URL + hash)
  await p.evaluate((theme) => document.querySelector(`#theme [data-v="${theme}"]`)?.click(), theme)
  await p.waitForTimeout(900)
}
const SECTIONS = ['today', 'rail', 'amber', 'mapping', 'set', 'sil', 'verdict']

try {
  browser = await chromium.launch({ executablePath: EXE, headless: true })
  if (mode === 'debug') {
    for (const theme of ['light', 'dark']) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })
      const p = await page(ctx)
      await setup(p, theme)
      for (const id of SECTIONS) await p.locator('#' + id).screenshot({ path: join(OUT, `${id}-${theme}.png`) })
      await ctx.close()
    }
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 4, reducedMotion: 'reduce' })
    const p = await page(ctx)
    await setup(p, 'light')
    await p.locator('#sil .sil-row').screenshot({ path: join(OUT, 'sil-zoom.png') })
    await p.locator('#set').screenshot({ path: join(OUT, 'set-still-x4.png') })
    await ctx.close()
  }
  if (mode === 'rows') {
    for (const theme of ['light', 'dark']) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 3, reducedMotion: 'reduce' })
      const p = await page(ctx)
      await setup(p, theme)
      const keys = await p.evaluate(() => [...new Set([...document.querySelectorAll('.scell')].map(e => e.dataset.a))])
      for (const k of keys) {
        const box = await p.evaluate((k) => { const els = [...document.querySelectorAll(`.scell[data-a="${k}"]`)]; els.unshift(els[0].previousElementSibling); const r = els.map(e => e.getBoundingClientRect()); const x = Math.min(...r.map(b => b.left)), y = Math.min(...r.map(b => b.top)) + scrollY; return { x, y, width: Math.max(...r.map(b => b.right)) - x, height: Math.max(...r.map(b => b.bottom)) + scrollY - y } }, k)
        await p.screenshot({ path: join(OUT, `row-${k}-${theme}.png`), clip: box, fullPage: true })
      }
      await p.locator('#rail .rails').screenshot({ path: join(OUT, `rails-still-${theme}.png`) })
      await ctx.close()
    }
  }
  if (mode === 'all') {
    for (const w of [1440, 390]) for (const theme of ['light', 'dark']) {
      const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 2, reducedMotion: 'no-preference' })
      const p = await page(ctx)
      await setup(p, theme)
      for (const id of SECTIONS) await p.locator('#' + id).screenshot({ path: join(OUT, `${id}-${theme}-${w}.png`) })
      const sw = await p.evaluate(() => document.documentElement.scrollWidth)
      if (sw > w) console.error(`horizontal scroll at ${w}: ${sw}`)
      await p.screenshot({ path: join(OUT, `page-${theme}-${w}.png`), fullPage: true })
      if (w === 1440) {
        // Amber on the picker: the whole set waiting on a yellow, then an orange bot.
        for (const c of ['yellow', 'orange']) {
          await p.evaluate((c) => document.querySelector(`#colour [data-c="${c}"]`).click(), c)
          await p.waitForTimeout(300)
          await p.locator('#set').screenshot({ path: join(OUT, `set-${c}-${theme}-${w}.png`) })
        }
        await p.evaluate(() => document.querySelector('#colour [data-c="own"]').click())
      }
      await ctx.close()
      if (w === 1440) {
        // Reduced motion: the still frames, from the system setting (no toggle press).
        const c2 = await browser.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 2, reducedMotion: 'reduce' })
        const p2 = await page(c2)
        await setup(p2, theme)
        const on = await p2.evaluate(() => document.documentElement.classList.contains('still'))
        if (!on) console.error('reduced motion not picked up from the system setting')
        for (const id of ['set', 'rail', 'amber']) await p2.locator('#' + id).screenshot({ path: join(OUT, `${id}-still-${theme}-${w}.png`) })
        await c2.close()
      }
    }
  }
  if (mode === 'all' || mode === 'video') {
    const vdir = join(SHOTS, 'video-tmp')
    rmSync(vdir, { recursive: true, force: true })
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, recordVideo: { dir: vdir, size: { width: 1280, height: 720 } } })
    const p = await page(ctx)
    await setup(p, 'dark', '#film')
    await p.evaluate(() => { document.documentElement.style.zoom = '1.6' })
    await p.waitForTimeout(11000)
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
