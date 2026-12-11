// Screenshots and a short video of ./index.html, opened from file://.
// The browser is closed on every exit path: normal end, error, signal, and a hard timeout.
import { chromium } from '../../tools/node_modules/playwright/index.mjs'
import { mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { homedir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { assertBrowserAllowed } from '../../../../../scripts/lib/no-browser.mjs'

assertBrowserAllowed()   // never on a machine marked no-browser (the Studio); before anything starts

const DIR = dirname(fileURLToPath(import.meta.url))
const URL = 'file://' + join(DIR, 'index.html')
const SHOTS = join(DIR, 'shots')
const EXE = join(homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-mac-arm64/chrome-headless-shell')
const mode = process.argv[2] || 'all' // all | peek | video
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
  p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.error('console', m.text()) })
  return p
}
async function setup(p, theme, colour) {
  await p.goto(URL)
  await p.evaluate(([theme, colour]) => {
    document.querySelector(`#theme [data-v="${theme}"]`).click()
    if (colour) document.querySelector(`#colour [aria-label="${colour}"]`).click()
  }, [theme, colour])
  await p.waitForTimeout(700)
}
const SECTIONS = ['today', 'notes', 'roster', 'amber', 'mock', 'a-corgi', 'a-mops', 'a-beagle', 'a-puddel', 'a-sel', 'a-lunde']

try {
  browser = await chromium.launch({ executablePath: EXE, headless: true })
  if (mode === 'peek') {
    for (const theme of ['light', 'dark']) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, reducedMotion: 'reduce' })
      const p = await page(ctx)
      await setup(p, theme)
      for (const id of ['roster', 'amber', 'mock', 'a-corgi']) await p.locator('#' + id).screenshot({ path: join(SHOTS, `peek-${id}-${theme}.png`) })
      await ctx.close()
    }
  }
  if (mode === 'zoom') {
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce' })
    const p = await page(ctx)
    await setup(p, process.argv[3] || 'light', process.argv[4])
    await p.evaluate(() => {
      KF.clear()
      const st = ['asleep', 'working', 'waiting', 'away']
      document.body.innerHTML = `<div id="zst" style="zoom:4;display:grid;grid-template-columns:repeat(8,40px);gap:4px;padding:6px;width:max-content;background:var(--bb-bg)">${ANIMALS.map(A => st.map(s => `<div style="display:grid;place-items:center;height:30px">${mark(A, s, 'work')}</div>`).join('') + st.map(s => `<div style="display:grid;place-items:center;height:30px">${mark(A, s, 'head')}</div>`).join('')).join('')}</div>`
      flush()
    })
    await p.waitForTimeout(300)
    await p.locator('#zst').screenshot({ path: join(SHOTS, `zoom-${process.argv[3] || 'light'}.png`) })
    await ctx.close()
  }
  if (mode === 'all') {
    for (const w of [1440, 390]) for (const theme of ['light', 'dark']) {
      const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 2, reducedMotion: 'no-preference' })
      const p = await page(ctx)
      await setup(p, theme)
      for (const id of SECTIONS) await p.locator('#' + id).screenshot({ path: join(SHOTS, `${id}-${theme}-${w}.png`) })
      const sw = await p.evaluate(() => document.documentElement.scrollWidth)
      if (sw > w) console.error(`horizontal scroll at ${w}: ${sw}`)
      if (w === 1440) await p.screenshot({ path: join(SHOTS, `page-${theme}-${w}.png`), fullPage: true })
      // The colour picker on yellow and orange, roster only.
      if (w === 1440) for (const c of ['Gul', 'Oransje']) {
        await p.evaluate((c) => document.querySelector(`#colour [aria-label="${c}"]`).click(), c)
        await p.waitForTimeout(300)
        await p.locator('#roster').screenshot({ path: join(SHOTS, `roster-${c.toLowerCase()}-${theme}-${w}.png`) })
      }
      await ctx.close()
      // Reduced motion: still frames, by the system setting (no toggle press), at 1440 only.
      if (w === 1440) {
        const c2 = await browser.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 2, reducedMotion: 'reduce' })
        const p2 = await page(c2)
        await setup(p2, theme)
        const on = await p2.evaluate(() => document.documentElement.classList.contains('still'))
        if (!on) console.error('reduced motion not picked up from the system setting')
        await p2.locator('#roster').screenshot({ path: join(SHOTS, `roster-still-${theme}-${w}.png`) })
        for (const id of SECTIONS.filter((x) => x.startsWith('a-'))) await p2.locator(`#${id} .grid`).screenshot({ path: join(SHOTS, `${id}-still-${theme}-${w}.png`) })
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
    // A stage: every animal working and waiting, at 34 px and in the 64×40 tile, zoomed 2×.
    await p.evaluate(() => {
      KF.clear()
      const row = (A) => `<div style="display:flex;gap:10px;align-items:center;height:56px">
        <span style="width:64px;font-size:11px;color:var(--muted-fg)">${A.name}</span>
        <div class="cell rail" style="width:62px;height:54px">${mark(A, 'working', 'rail')}</div>
        <div class="cell" style="width:80px;height:54px"><div class="thumb">${mark(A, 'working', 'tile')}</div></div>
        <div class="cell" style="width:40px;height:54px">${mark(A, 'working', 'work')}</div>
        <span style="width:14px"></span>
        <div class="cell rail" style="width:62px;height:54px">${mark(A, 'waiting', 'rail')}</div>
        <div class="cell" style="width:80px;height:54px"><div class="thumb">${mark(A, 'waiting', 'tile')}</div></div>
        <div class="cell" style="width:40px;height:54px">${mark(A, 'waiting', 'work')}</div></div>`
      const head = `<div style="display:flex;gap:10px;font-size:11px;color:var(--muted-fg);padding-left:74px"><span style="width:202px">Jobber</span><span style="width:14px"></span><span>Venter på deg</span></div>`
      document.body.innerHTML = `<div id="stage" style="padding:8px 12px;zoom:2">${head}${ANIMALS.map(row).join('')}</div>`
      flush()
    })
    await p.waitForTimeout(10500)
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
