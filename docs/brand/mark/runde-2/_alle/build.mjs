import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { assertBrowserAllowed } from '../../../../../scripts/lib/no-browser.mjs'

assertBrowserAllowed()   // never on a machine marked no-browser (the Studio); before anything starts

const here = dirname(fileURLToPath(import.meta.url))
const root = dirname(here)
const proposals = [
  { folder: 'hunder', prefix: 'rp', count: 6 },
  { folder: 'skog', prefix: 'ss', count: 6 },
  { folder: 'hav', prefix: 'mr', count: 6 },
  { folder: 'sma-rare', prefix: 'lt', count: 5 },
  { folder: 'system', prefix: 'sp', count: 10 },
]
const columns = [
  { state: 'asleep', label: 'Sover', size: 34 },
  { state: 'working', label: 'Jobber', size: 34 },
  { state: 'waiting', label: 'Venter på deg', size: 34 },
  { state: 'away', label: 'Utilgjengelig', size: 34 },
  { state: 'working', label: 'Jobber', size: 20 },
]
const themes = [
  { name: 'dark', filename: 'alle.svg', label: 'Mørkt tema' },
  { name: 'light', filename: 'alle-lys.svg', label: 'Lyst tema' },
]

// Run inside the source page. The controls have already set its theme and Botfarge.
function collect({ folder, prefix, columns, theme, yellow }) {
  let animals
  if (folder === 'hunder' || folder === 'hav') animals = ANIMALS
  if (folder === 'skog' || folder === 'sma-rare') animals = ORDER.map(key => ({ ...A[key], key }))
  if (folder === 'system') animals = KEYS.map(key => ({ ...ANIMALS[key], key }))

  const keyframes = new Map()
  const rules = []
  function inspectRules(list) {
    for (const rule of list) {
      if (rule instanceof CSSKeyframesRule) keyframes.set(rule.name, rule)
      else if (rule instanceof CSSStyleRule) rules.push(rule)
      else if (rule instanceof CSSMediaRule && matchMedia(rule.conditionText).matches) inspectRules(rule.cssRules)
      else if (rule instanceof CSSSupportsRule && CSS.supports(rule.conditionText)) inspectRules(rule.cssRules)
    }
  }
  for (const sheet of document.styleSheets) inspectRules(sheet.cssRules)

  const css = new Set()
  const used = new Set()
  const clones = new Map()
  const serializer = new XMLSerializer()
  const found = new Map()
  function declarationClass(kind, declarations) {
    const key = `${kind}:${declarations}`
    if (!clones.has(key)) clones.set(key, `${prefix}-${kind}${clones.size}`)
    return clones.get(key)
  }

  function copy(mark, key, size) {
    if (!mark || mark.getAttribute('width') !== String(size) || mark.getAttribute('height') !== String(size)) {
      throw new Error(`Missing ${size} px mark ${key}`)
    }
    found.set(key, mark)
    const clone = mark.cloneNode(true)
    const originals = [mark, ...mark.querySelectorAll('*')]
    const copies = [clone, ...clone.querySelectorAll('*')]
    const idMap = new Map(originals.filter(el => el.id).map(el => [el.id, `${key}-${el.id}`]))
    const ref = id => {
      if (!idMap.has(id)) throw new Error(`${key} references a definition outside its mark: ${id}`)
      return idMap.get(id)
    }
    const rewriteUrls = value => value.replace(/url\(["']?([^"')]+)["']?\)/g, (_, url) => {
      const [path, id] = url.split('#')
      if (!id || (path && path !== location.href)) throw new Error(`${key} uses an external URL: ${url}`)
      return `url(#${ref(id)})`
    })
    for (const [i, source] of originals.entries()) {
      const target = copies[i]
      const computed = getComputedStyle(source)
      const scoped = [...source.classList].map(name => `${prefix}-${name}`)
      const properties = new Set()
      for (const rule of rules) {
        if (source.matches(rule.selectorText)) for (const property of rule.style) properties.add(property)
      }
      const declarations = []
      for (const property of properties) {
        if (property.startsWith('--') || property.startsWith('animation')) continue
        declarations.push(`${property}:${rewriteUrls(computed.getPropertyValue(property))}`)
      }
      if (declarations.length) {
        const rule = declarations.join(';')
        const name = declarationClass('p', rule)
        scoped.push(name)
        css.add(`.${name}{${rule}}`)
      }
      target.removeAttribute('style')
      // An SVG root embedded in HTML has a different default origin from a nested SVG.
      if (i === 0) target.style.setProperty('transform-origin', computed.transformOrigin)
      // Keep transform origins on the exact groups that the source scales or translates.
      for (const property of source.style) {
        if (property.startsWith('--') || property.startsWith('animation')) continue
        target.style.setProperty(property, rewriteUrls(computed.getPropertyValue(property)))
      }
      if (computed.animationName !== 'none') {
        let animation = computed.animation
        if (!animation) throw new Error(`Cannot serialize animation on ${key}`)
        for (const name of new Set(computed.animationName.split(',').map(name => name.trim()))) {
          if (name === 'none') continue
          const rule = keyframes.get(name)
          if (!rule) throw new Error(`Missing keyframes ${name} on ${key}`)
          used.add(rule)
          animation = animation.replace(new RegExp(`(?<![\\w-])${CSS.escape(name)}(?![\\w-])`, 'g'), `${prefix}-${name}`)
        }
        const name = declarationClass('a', animation)
        scoped.push(name)
        css.add(`.${name}{animation:${animation}}`)
      }
      // Preserve the original page's OS-level reduced-motion still frames as well.
      const stillTransform = computed.getPropertyValue('--st').trim()
      const stillOpacity = computed.getPropertyValue('--so').trim()
      let still = ''
      if (source.classList.contains('mv')) still = `transform:${stillTransform}`
      if (source.classList.contains('fx')) still = `opacity:${stillOpacity}`
      if (still) {
        const name = declarationClass('s', still)
        scoped.push(name)
        css.add(`@media (prefers-reduced-motion:reduce){.${name}{${still}}}`)
      }
      if (scoped.length) target.setAttribute('class', scoped.join(' '))
      if (target.id) target.id = ref(target.id)
      for (const { name, value } of [...target.attributes]) {
        if (name === 'style' || name === 'id' || name === 'class') continue
        if (name === 'href' || name === 'xlink:href') {
          if (!value.startsWith('#')) throw new Error(`External href in ${key}`)
          target.setAttribute(name, `#${ref(value.slice(1))}`)
        } else if (value.includes('url(')) target.setAttribute(name, rewriteUrls(value))
      }
    }
    clone.setAttribute('data-mark', key)
    return serializer.serializeToString(clone)
  }

  function grayMark(animal, state, size) {
    if (folder === 'system') {
      const stateLabel = STATES.find(([key]) => key === state)[1]
      return document.querySelector(`#set .spec[data-a="${animal.key}"][data-label="${stateLabel}"] svg.mk[width="${size}"]`)
    }
    const stem = folder === 'skog' || folder === 'sma-rare' ? 'an' : 'a'
    const cell = `#${stem}-${animal.key} [data-state="${state}"][data-size="${size === 34 ? 'rail' : 'work'}"]`
    return document.querySelector(`${cell} svg.mk[width="${size}"]`)
  }

  function amberMark(animal) {
    const mark = 'svg.mk[width="34"]'
    const panels = {
      hunder: `#amber .th-${theme} .row:not(.small)`,
      skog: `#amber [data-name="${animal.name}"]`,
      hav: '#amber .amber-col',
      'sma-rare': '#amber .pair:nth-child(8)',
      system: `#amber .th-${theme === 'light' ? 'l' : 'd'} .amber-row`,
    }
    const panel = document.querySelector(panels[folder])
    return panel?.querySelector(mark)
  }

  const rows = yellow
    ? animals.slice(0, 1).map(animal => ({ animal: animal.name, marks: [copy(amberMark(animal), `${prefix}-yellow`, 34)] }))
    : animals.map(animal => ({
      animal: animal.name,
      marks: columns.map(({ state, size }) => copy(grayMark(animal, state, size), `${prefix}-${animal.key}-${state}-${size}`, size)),
    }))

  for (const rule of used) css.add(rule.cssText.replace(`@keyframes ${rule.name}`, `@keyframes ${prefix}-${rule.name}`))
  css.add(`@media (prefers-reduced-motion:reduce){.${prefix}-mk g{animation:none!important}.${prefix}-fr:not([data-still]){opacity:0}}`)
  window.exportedMarks = found
  const body = getComputedStyle(document.body)
  const palette = Object.fromEntries(['--fg', '--muted-fg', '--card', '--line', '--bb-bg', '--bb-rail'].map(key => [key, body.getPropertyValue(key).trim()]))
  palette.background = body.backgroundColor
  return { name: document.querySelector('h1').textContent.trim(), rows, css: [...css], palette }
}

// Compare the live source and the standalone SVG at the level of the browser's animation effects.
function describeMarks({ prefix = '', reduced = false } = {}) {
  const marks = window.exportedMarks || new Map([...document.querySelectorAll('[data-mark]')].map(el => [el.dataset.mark, el]))
  const paint = ['display', 'overflow', 'fill', 'fill-rule', 'stroke', 'shape-rendering', 'transform-box', 'transform-origin']
  const shape = new Set(['circle', 'ellipse', 'line', 'path', 'polygon', 'polyline', 'rect', 'use'])
  const samples = [0, 217, 700, 1250, 2800, 4900, 6950]
  return Object.fromEntries([...marks].map(([key, mark]) => {
    const nodes = [mark, ...mark.querySelectorAll('*')]
    const animations = mark.getAnimations({ subtree: true })
    const indices = new Map(nodes.map((node, i) => [node, i]))
    const tracks = animations.map(animation => {
      if (!(animation instanceof CSSAnimation)) throw new Error(`Non-CSS animation on ${key}`)
      return {
        node: indices.get(animation.effect.target),
        name: animation.animationName.replace(new RegExp(`^${prefix ? `${prefix}-` : '(?!)'}`), ''),
        timing: animation.effect.getTiming(),
        frames: animation.effect.getKeyframes(),
      }
    })
    if (reduced && tracks.length) throw new Error(`Animation still plays with reduced motion on ${key}`)
    for (const animation of animations) animation.pause()
    const styles = nodes.map(node => {
      const computed = getComputedStyle(node)
      return [node.localName, ...paint.map(property => computed.getPropertyValue(property))]
    })
    const poses = []
    const bounds = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }
    for (const ms of reduced ? [0] : samples) {
      for (const animation of animations) animation.currentTime = ms
      const { e: left, f: top } = mark.getScreenCTM()
      const trackNodes = new Set(tracks.map(track => track.node))
      const visible = new Set()
      const pose = []
      for (const [i, node] of nodes.entries()) {
        const computed = getComputedStyle(node)
        if (trackNodes.has(i) || reduced && node.localName === 'g') pose.push([i, computed.opacity, computed.transform])
        if (computed.display === 'none' || Number(computed.opacity) === 0 || (i && !visible.has(node.parentElement))) continue
        visible.add(node)
        if (!shape.has(node.localName) || computed.fill === 'none' && computed.stroke === 'none') continue
        const rect = node.getBoundingClientRect()
        if (!rect.width || !rect.height) continue
        bounds.left = Math.min(bounds.left, rect.left - left)
        bounds.top = Math.min(bounds.top, rect.top - top)
        bounds.right = Math.max(bounds.right, rect.right - left)
        bounds.bottom = Math.max(bounds.bottom, rect.bottom - top)
      }
      poses.push(pose)
    }
    // A movement group contains every drawing frame. Its geometry at each step
    // bounds the full animation, even when a drawing frame is fully transparent.
    const envelope = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }
    const origin = mark.getScreenCTM()
    for (const group of mark.querySelectorAll(':scope > g > g')) {
      const box = group.getBBox()
      if (!box.width || !box.height) continue
      const movement = animations.find(animation => animation.effect.target === group)
      const times = movement ? movement.effect.getKeyframes().map(frame => {
        const { duration, delay } = movement.effect.getTiming()
        const ms = delay + duration * frame.computedOffset + .01
        return ms < 0 ? ms + duration : ms
      }) : [0]
      for (const time of times) {
        if (movement) movement.currentTime = time
        const matrix = group.getScreenCTM()
        for (const x of [box.x, box.x + box.width]) for (const y of [box.y, box.y + box.height]) {
          const dx = matrix.a * x + matrix.c * y + matrix.e - origin.e
          const dy = matrix.b * x + matrix.d * y + matrix.f - origin.f
          envelope.left = Math.min(envelope.left, dx)
          envelope.top = Math.min(envelope.top, dy)
          envelope.right = Math.max(envelope.right, dx)
          envelope.bottom = Math.max(envelope.bottom, dy)
        }
      }
    }
    for (const animation of animations) {
      animation.currentTime = 0
      animation.play()
    }
    return [key, { styles, tracks, poses, bounds, envelope }]
  }))
}

const escapeXml = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const width = 1030, margin = 28, labelWidth = 274, cellWidth = 140, rowHeight = 56, headingHeight = 29
const innerWidth = width - 2 * margin
const columnStart = margin + labelWidth
const center = i => columnStart + cellWidth * (i + .5)

function draw(theme, gray, amber, expected) {
  const p = gray[0].palette
  const rect = (x, y, w, h, fill, radius = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"${radius ? ` rx="${radius}"` : ''}/>`
  const label = (x, y, cls, value) => `<text x="${x}" y="${y}" class="${cls}">${escapeXml(value)}</text>`
  const content = []
  const frames = new Map()
  const headerTop = 83
  content.push(label(margin, 42, 'page-title', 'Barkbot-merker'))
  content.push(label(margin, 64, 'subtitle', `Runde 2 · ${theme.label}`))
  content.push(rect(margin, headerTop, innerWidth, 46, p['--card'], 7))
  content.push(label(margin + 12, headerTop + 27, 'header-label', 'Stil og dyr'))
  for (const [i, column] of columns.entries()) {
    content.push(label(center(i), headerTop + 19, 'column-label', column.label))
    content.push(label(center(i), headerTop + 35, 'column-size', `${column.size} px`))
  }

  let y = headerTop + 59
  function section(name, rows, isAmber) {
    content.push(`<g role="group" aria-label="${escapeXml(name)}">`)
    content.push(rect(margin, y, innerWidth, headingHeight, p['--card'], 5))
    content.push(label(margin + 12, y + 19, 'section-label', name))
    y += headingHeight + 4
    const rowTop = y
    for (const row of rows) {
      const marks = row.marks.map((svg, i) => {
        const id = svg.match(/ data-mark="([^"]+)"/)[1]
        const index = isAmber ? 2 : i
        return { svg, id, index, envelope: expected.get(id).envelope }
      })
      const height = Math.max(rowHeight, ...marks.map(({ envelope }) => Math.ceil(envelope.bottom) - Math.floor(envelope.top) + 2))
      const title = `${row.style} · ${row.animal}`
      content.push(`<g role="group" aria-label="${escapeXml(title)}">`)
      content.push(rect(margin, y, innerWidth, height, p['--bb-bg']))
      if (!isAmber) content.push(rect(columnStart, y, cellWidth * 4, height, p['--bb-rail']))
      else if (row.style === 'System og personlighet') content.push(rect(center(2) - cellWidth / 2, y, cellWidth, height, p['--bb-rail']))
      content.push(rect(margin, y + height - 1, innerWidth, 1, p['--line']))
      content.push(label(margin + 12, y + height / 2 + 5, 'row-label', title))
      for (const { svg, id, index, envelope } of marks) {
        const { size } = columns[index]
        const minY = Math.ceil(1 - envelope.top)
        const maxY = Math.floor(height - 1 - envelope.bottom)
        const offsetY = Math.max(minY, Math.min(maxY, Math.round((height - size) / 2)))
        content.push(`<g transform="translate(${center(index) - size / 2} ${y + offsetY})">${svg}</g>`)
        frames.set(id, { left: center(index) - cellWidth / 2, top: y, right: center(index) + cellWidth / 2, bottom: y + height })
      }
      content.push('</g>')
      y += height
    }
    for (let i = 0; i < columns.length; i++) content.push(rect(columnStart + i * cellWidth, rowTop, 1, y - rowTop, p['--line']))
    content.push('</g>')
    y += 13
  }
  for (const style of gray) section(style.name, style.rows.map(row => ({ ...row, style: style.name })), false)
  section('Gul bot · Ravregelen', amber.map(style => ({ ...style.rows[0], style: style.name })), true)

  const height = y + 13
  const css = [
    `text{font-family:-apple-system,BlinkMacSystemFont,Helvetica,Arial,sans-serif;fill:${p['--fg']}}`,
    '.page-title{font-size:25px;font-weight:700}',
    `.subtitle,.column-size{font-size:12px;fill:${p['--muted-fg']}}`,
    '.section-label,.header-label,.column-label{font-size:13px;font-weight:650}',
    '.column-label,.column-size{text-anchor:middle}',
    '.row-label{font-size:14px;font-weight:500}',
    ...new Set([...gray, ...amber].flatMap(style => style.css)),
  ].join('\n')
  const svg = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" lang="nb" role="img" aria-labelledby="sheet-title sheet-desc">`,
    `<title id="sheet-title">Barkbot-merker · Runde 2 · ${theme.label}</title>`,
    '<desc id="sheet-desc">Fem stiler med ett dyr per rad og de fire tilstandene på 34 piksler, samt jobber på 20 piksler. De siste fem radene viser ventesignalet på gul bot.</desc>',
    `<style><![CDATA[\n${css}\n]]></style>`,
    rect(0, 0, width, height, p.background),
    ...content,
    '</svg>',
    '',
  ].join('\n')
  return { svg, frames, height }
}

async function control(page, selector) {
  const button = page.locator(selector)
  await button.evaluate(el => el.click())
  assert.equal(await button.getAttribute('aria-pressed'), 'true', selector)
}

async function gather(context, theme, reduced = false) {
  const palettes = { gray: [], amber: [] }
  const expected = new Map()
  for (const proposal of proposals) {
    const { folder, prefix, count } = proposal
    const page = await context.newPage()
    try {
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      await page.goto(pathToFileURL(join(root, folder, 'index.html')).href)
      await control(page, `#theme [data-v="${theme.name}"]`)
      assert.equal(await page.locator('#still').getAttribute('aria-checked'), String(reduced), folder)
      for (const [colour, yellow, list] of [['Grå', false, palettes.gray], ['Gul', true, palettes.amber]]) {
        await control(page, `#colour [aria-label="${colour}"]`)
        const group = await page.evaluate(collect, { folder, prefix: yellow ? `${prefix}-gul` : prefix, columns, theme: theme.name, yellow })
        assert.equal(group.rows.length, yellow ? 1 : count, folder)
        list.push(group)
        const marks = await page.evaluate(describeMarks, { reduced })
        for (const entry of Object.entries(marks)) expected.set(...entry)
      }
      assert.deepEqual(errors, [], folder)
    } finally {
      await page.close()
    }
  }
  return { ...palettes, expected }
}

function sourceChecks(expected, actual) {
  assert.equal(Object.keys(actual).length, expected.size)
  for (const [key, source] of expected) {
    const exported = actual[key]
    assert.ok(exported, key)
    for (const property of ['styles', 'tracks', 'poses']) {
      if (JSON.stringify(exported[property]) !== JSON.stringify(source[property])) {
        const index = source[property].findIndex((value, i) => JSON.stringify(value) !== JSON.stringify(exported[property][i]))
        assert.deepEqual(exported[property][index], source[property][index], `${key} ${property} ${index}`)
        assert.equal(exported[property].length, source[property].length, `${key} ${property} length`)
      }
    }
    for (const edge of Object.keys(source.bounds)) {
      assert.ok(Math.abs(exported.bounds[edge] - source.bounds[edge]) < .07, `${key} ${edge}: ${exported.bounds[edge]} vs ${source.bounds[edge]}`)
    }
  }
}

async function countChangedPixels(page, frames) {
  return page.evaluate(async images => {
    const buffers = []
    for (const image of images) {
      const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(image), n => n.charCodeAt(0))], { type: 'image/png' }))
      const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')
      ctx.drawImage(bitmap, 0, 0)
      buffers.push(ctx.getImageData(0, 0, bitmap.width, bitmap.height).data)
    }
    let changed = 0
    for (let i = 0; i < buffers[0].length; i += 4) {
      if (buffers[0].slice(i, i + 4).some((value, c) => value !== buffers[1][i + c])) changed++
    }
    return changed
  }, frames.map(frame => frame.toString('base64')))
}

async function verify(context, theme, sheet, expected, reduced = false) {
  const page = await context.newPage()
  try {
    await page.setViewportSize({ width, height: sheet.height })
    const requests = []
    const errors = []
    const url = pathToFileURL(join(root, theme.filename)).href
    page.on('request', request => requests.push(request.url()))
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(url)
    const rootState = await page.evaluate(() => ({
      root: document.documentElement.localName,
      styles: document.querySelectorAll('style').length,
      scripts: document.querySelectorAll('script').length,
      parserErrors: document.querySelectorAll('parsererror').length,
      ids: [...document.querySelectorAll('[id]')].map(el => el.id),
      marks: [...document.querySelectorAll('[data-mark]')].map(el => {
        const { e: x, f: y } = el.getScreenCTM()
        return [el.dataset.mark, { x, y, width: el.width.baseVal.value, height: el.height.baseVal.value }]
      }),
      labelsFit: [...document.querySelectorAll('.row-label')].every(el => el.getComputedTextLength() < 250),
    }))
    assert.equal(rootState.root, 'svg')
    assert.equal(rootState.styles, 1)
    assert.equal(rootState.scripts, 0)
    assert.equal(rootState.parserErrors, 0)
    assert.equal(new Set(rootState.ids).size, rootState.ids.length)
    assert.equal(rootState.marks.length, sheet.frames.size)
    assert.ok(rootState.labelsFit)
    const actual = await page.evaluate(describeMarks, { reduced })
    // Strip the per-style prefix only for comparison to the unmodified source effect.
    for (const [key, result] of Object.entries(actual)) {
      const prefix = key.includes('-gul-yellow') ? key.split('-').slice(0, 2).join('-') : key.split('-')[0]
      for (const track of result.tracks) track.name = track.name.slice(prefix.length + 1)
    }
    sourceChecks(expected, actual)
    for (const [id, mark] of rootState.marks) {
      const { x, y, width, height } = mark
      const { envelope: bounds } = actual[id]
      const { left, top, right, bottom } = sheet.frames.get(id)
      assert.equal(width, height, id)
      assert.ok(width === 20 || width === 34, id)
      assert.ok(x + bounds.left >= left && x + bounds.right <= right, `${id} crosses a column edge`)
      assert.ok(y + bounds.top >= top && y + bounds.bottom <= bottom, `${id} crosses a row edge: ${y + bounds.top}–${y + bounds.bottom} vs ${top}–${bottom}`)
    }
    if (!reduced) {
      await page.reload()
      await page.screenshot({ path: join(here, `alle-${theme.name}-full.png`), caret: 'initial' })
      const frames = []
      const clip = { x: margin, y: 175, width: innerWidth, height: rowHeight * 6 }
      const start = Date.now()
      for (const index of [1, 2]) {
        if (index === 2) await page.waitForTimeout(Math.max(0, 700 - (Date.now() - start)))
        frames.push(await page.screenshot({ path: join(here, `alle-${theme.name}-frame-${index}.png`), clip, caret: 'initial' }))
      }
      const changed = await countChangedPixels(page, frames)
      assert.ok(changed > 100, `${theme.name} animation frame difference: ${changed}`)
      console.log(`${theme.filename}: ${rootState.marks.length} marks, ${changed} pixels changed between frames`)
    }
    assert.ok(requests.length > 0 && requests.every(request => request === url), requests.join(', '))
    assert.deepEqual(errors, [])
  } finally {
    await page.close()
  }
}

const load = Number(execFileSync('sysctl', ['-n', 'vm.loadavg'], { encoding: 'utf8' }).match(/[\d.]+/)[0])
assert.ok(load < 24, `One-minute load is ${load}. Start below 24.`)
const tmp = await mkdtemp(join(here, 'chromium-'))
process.env.TMPDIR = tmp
let pendingBrowser
let closing
function closeBrowser() {
  closing ??= pendingBrowser?.then(browser => browser.close({ reason: 'Barkbot SVG export teardown' }), () => {})
  return closing
}
let terminating = false
async function stop(exitCode) {
  if (terminating) return
  terminating = true
  try {
    await closeBrowser()
  } finally {
    await rm(tmp, { recursive: true, force: true })
    process.exit(exitCode)
  }
}
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => void stop(130))
const watchdog = setTimeout(() => { console.error('Barkbot SVG export timed out'); void stop(124) }, 150_000)
try {
  const { chromium } = await import('../../tools/node_modules/playwright/index.mjs')
  pendingBrowser = chromium.launch({ headless: true, timeout: 15_000, handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false })
  const browser = await pendingBrowser
  const viewport = { width: 1500, height: 920 }
  const context = await browser.newContext({ viewport, reducedMotion: 'no-preference' })
  const stillContext = await browser.newContext({ viewport, reducedMotion: 'reduce' })
  for (const theme of themes) {
    const { gray, amber, expected } = await gather(context, theme)
    const sheet = draw(theme, gray, amber, expected)
    assert.doesNotMatch(sheet.svg, /<script\b|<foreignObject\b|var\(|@import|@font-face|\bon[a-z]+="/i)
    assert.doesNotMatch(sheet.svg, /(?:url\(\s*['"]?|\bhref=")(?!#)/i)
    const path = join(root, theme.filename)
    await writeFile(path, sheet.svg)
    assert.equal(await readFile(path, 'utf8'), sheet.svg)
    execFileSync('xmllint', ['--noout', path])
    await verify(context, theme, sheet, expected)
    const still = await gather(stillContext, theme, true)
    await verify(stillContext, theme, sheet, still.expected, true)
    console.log(`${theme.filename}: ${width} × ${sheet.height}, ${Buffer.byteLength(sheet.svg)} bytes, ${gray.map(group => `${group.name} ${group.rows.length}`).join(', ')} + ${amber.length} gul`)
  }
} finally {
  clearTimeout(watchdog)
  if (!terminating) {
    try {
      await closeBrowser()
    } finally {
      await rm(tmp, { recursive: true, force: true })
    }
  }
}
