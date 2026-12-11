// Screenshots and a short video of ./index.html, opened from file://. Based on ../../tools/shoot.mjs.
// The browser is closed on every exit path: normal end, error, signal, and a hard timeout.
// Usage: node shoot.mjs [all|quick|video|zoom]
import { chromium } from '../../tools/node_modules/playwright/index.mjs'
import { mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { assertBrowserAllowed } from '../../../../../scripts/lib/no-browser.mjs'

assertBrowserAllowed()   // never on a machine marked no-browser (the Studio); before anything starts

const HERE = dirname(fileURLToPath(import.meta.url))
const URL = 'file://' + join(HERE, 'index.html')
const SHOTS = join(HERE, 'shots')
const EXE = join(homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-mac-arm64/chrome-headless-shell')
const mode = process.argv[2] || 'all'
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
const IDS = ['notes', 'today', 'amber', 'an-lab', 'an-corgi', 'an-pug', 'an-frog', 'an-snail', 'mock']

try {
  browser = await chromium.launch({ executablePath: EXE, headless: true })
  if (mode === 'zoom') {
    // Close-ups at 4x device pixels, to judge the stitches.
    for (const theme of ['light', 'dark']) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 4 })
      const p = await page(ctx)
      await setup(p, theme, { still: true })
      for (const id of ['an-lab', 'an-corgi', 'an-pug', 'an-frog', 'an-snail']) await p.locator(`#${id} .grid`).screenshot({ path: join(SHOTS, `zoom-${id}-${theme}.png`) })
      await p.locator('#amber .amber').screenshot({ path: join(SHOTS, `zoom-amber-${theme}.png`) })
      await ctx.close()
    }
  }
  if (mode === 'all' || mode === 'quick') {
    const widths = mode === 'quick' ? [1440] : [1440, 390]
    for (const w of widths) for (const theme of ['light', 'dark']) {
      const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 2, reducedMotion: 'no-preference' })
      const p = await page(ctx)
      await setup(p, theme)
      for (const id of IDS) await p.locator('#' + id).screenshot({ path: join(SHOTS, `${id}-${theme}-${w}.png`) })
      const sw = await p.evaluate(() => document.documentElement.scrollWidth)
      if (sw > w) console.error(`horizontal scroll at ${w}: ${sw}`)
      await p.screenshot({ path: join(SHOTS, `page-${theme}-${w}.png`), fullPage: true })
      await ctx.close()
      if (w === 1440) {
        // Reduced motion by the system setting (no toggle press).
        const c2 = await browser.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 2, reducedMotion: 'reduce' })
        const p2 = await page(c2)
        await setup(p2, theme)
        const on = await p2.evaluate(() => document.documentElement.classList.contains('still'))
        if (!on) console.error('reduced motion not picked up from the system setting')
        for (const id of ['an-lab', 'an-corgi', 'an-pug', 'an-frog', 'an-snail']) await p2.locator(`#${id} .grid`).screenshot({ path: join(SHOTS, `${id}-still-${theme}-${w}.png`) })
        await c2.close()
        // The Botfarge picker on yellow and on orange: every animal's grid follows the picked colour.
        for (const colour of ['Gul', 'Oransje']) {
          const c3 = await browser.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 2 })
          const p3 = await page(c3)
          await setup(p3, theme, { colour, still: true })
          await p3.locator('header').screenshot({ path: join(SHOTS, `picker-${colour}-${theme}.png`) })
          for (const id of ['an-corgi', 'an-frog']) await p3.locator(`#${id} .grid`).screenshot({ path: join(SHOTS, `${id}-${colour}-${theme}.png`) })
          await c3.close()
        }
      }
    }
  }
  if (mode === 'all' || mode === 'video') {
    // All animals working and waiting, dark, about 11 s.
    const vdir = join(SHOTS, 'video-tmp')
    rmSync(vdir, { recursive: true, force: true })
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, recordVideo: { dir: vdir, size: { width: 1280, height: 800 } } })
    const p = await page(ctx)
    await setup(p, 'dark')
    await p.evaluate(() => {
      // A stage: each animal working and waiting at 34 and 20 px, on a grey, a yellow and an orange bot.
      const {A, ORDER, KF} = window.LT
      const stage = document.createElement('section')
      stage.id = 'stage'
      stage.className = 'card'
      stage.style.cssText = 'position:fixed;inset:0;margin:0;z-index:9;display:grid;grid-template-columns:120px repeat(6,1fr);gap:8px;padding:28px;align-content:center;zoom:1.5'
      const heads = ['', 'Jobber · grå', 'Venter · grå', 'Jobber · gul', 'Venter · gul', 'Jobber · oransje', 'Venter · oransje']
      let h = heads.map(t => `<div class="colhead" style="font-size:12px;color:var(--muted-fg)">${t}</div>`).join('')
      const cols = [[null, 'working'], [null, 'waiting'], ['rgb(246 148 18)', 'working'], ['rgb(246 148 18)', 'waiting'], ['rgb(249 103 14)', 'working'], ['rgb(249 103 14)', 'waiting']]
      for (const key of ORDER) {
        h += `<div class="rowhead" style="display:flex;align-items:center;font-size:13px">${A[key].name}</div>`
        for (const [c, s] of cols) h += `<div class="cell rail" style="height:70px;${c ? `--bot:${c}` : ''}"><div style="display:flex;gap:12px;align-items:center">${window.__mark(key, s, 'rail')}${window.__mark(key, s, 'work')}</div></div>`
      }
      stage.innerHTML = h
      document.body.appendChild(stage)
      document.getElementById('kf').textContent = [...KF].map(([b, n]) => `@keyframes ${n}{${b}}`).join('\n')
    })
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
