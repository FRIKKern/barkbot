// The top of the bot's own page (BotPage.tsx): a drawing of our own in the bot's colour, behind its picture, Share and X
// (bandHills.ts has it in numbers). Nothing in it is said, pressed or moved. No words lie on it; Share and X have a ground of
// their own. With forced colours it is not drawn (bot-page.css).
import type {CSSProperties} from 'react'
import {MARK} from './mark'
import {HEIGHT, MOON, REACH, RIDGES, line, slope, top} from './bandHills'

const tone = (part: string) => ({stopColor: `color-mix(in srgb, var(--tone) var(--${part}), var(--bg))`}) as CSSProperties
const light = (strength: string | number) => ({stopColor: 'var(--moon)', stopOpacity: strength}) as CSSProperties
const all = {x: -REACH, width: 2 * REACH, height: HEIGHT}
const own = (name: string) => `bot-page-${name}`
const paint = (name: string) => `url(#${own(name)})`
const LIT = [1, 2, 3]   // the nearest hill lies in the dark

// `dog`: the Main Bot's Labrador in its own colour. `--dog` is for the drawing's tones only (bot-page.css, light.css).
export function BotPageBand({dog}: {dog?: boolean}) {
  return (
    <div className="bot-page-band" aria-hidden="true" {...(dog && {'data-dog': '', style: {'--dog': MARK.colour} as CSSProperties})}>
      <svg viewBox={`${-REACH} 0 ${2 * REACH} ${HEIGHT}`} width={2 * REACH} height={HEIGHT} focusable="false">
        <defs>
          <linearGradient id={own('sky')} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={HEIGHT}>
            <stop offset="0" style={tone('sky-1')} />
            <stop offset="0.32" style={tone('sky-2')} />
            <stop offset="0.66" style={tone('sky-3')} />
          </linearGradient>
          <radialGradient id={own('glow')} gradientUnits="userSpaceOnUse" cx={MOON.x} cy={MOON.y} r={MOON.glow}>
            <stop offset="0" style={light('var(--glow-1)')} />
            <stop offset="0.16" style={light('var(--glow-2)')} />
            <stop offset="0.45" style={light('var(--glow-3)')} />
            <stop offset="1" style={light(0)} />
          </radialGradient>
          <radialGradient id={own('moon')} gradientUnits="userSpaceOnUse" cx={MOON.x} cy={MOON.y} r={MOON.r}>
            <stop offset="0" style={light(1)} />
            <stop offset="0.7" style={light(0.94)} />
            <stop offset="1" style={light(0)} />
          </radialGradient>
          {RIDGES.map((ridge, i) => (
            <linearGradient key={i} id={own(`hill-${i + 1}`)} gradientUnits="userSpaceOnUse" x1="0" y1={top(ridge)} x2="0" y2={HEIGHT}>
              <stop offset="0" style={tone(`hill-${i + 1}`)} />
              <stop offset="1" style={tone(`foot-${i + 1}`)} />
            </linearGradient>
          ))}
          {LIT.map((hill) => {
            const {y, r, flat} = slope(hill - 1)
            return (
              <radialGradient key={hill} id={own(`slope-${hill}`)} gradientUnits="userSpaceOnUse" cx={MOON.x} cy={y} r={r} gradientTransform={`translate(0 ${y * (1 - flat)}) scale(1 ${flat})`}>
                <stop offset="0" style={light(`var(--slope-${hill})`)} />
                <stop offset="0.4" style={light(`calc(var(--slope-${hill}) * 0.36)`)} />
                <stop offset="1" style={light(0)} />
              </radialGradient>
            )
          })}
          {LIT.map((hill) => (
            <linearGradient key={hill} id={own(`edge-${hill}`)} gradientUnits="userSpaceOnUse" x1={MOON.x - 380} y1="0" x2={MOON.x + 400} y2="0">
              <stop offset="0" style={light(0)} />
              <stop offset="0.32" style={light(`calc(var(--edge-${hill}) * 0.3)`)} />
              <stop offset="0.5" style={light(`var(--edge-${hill})`)} />
              <stop offset="0.7" style={light(`calc(var(--edge-${hill}) * 0.36)`)} />
              <stop offset="1" style={light(0)} />
            </linearGradient>
          ))}
        </defs>
        <rect {...all} fill={paint('sky')} />
        <rect {...all} fill={paint('glow')} />
        <circle cx={MOON.x} cy={MOON.y} r={MOON.r} fill={paint('moon')} />
        {RIDGES.map((ridge, i) => {
          const hill = i + 1, over = line(ridge), shape = `${over}V${HEIGHT}H${-REACH}z`
          return (
            <g key={hill}>
              <path d={shape} fill={paint(`hill-${hill}`)} />
              {LIT.includes(hill) && (
                <>
                  <path d={shape} fill={paint(`slope-${hill}`)} />
                  <path d={over} fill="none" stroke={paint(`edge-${hill}`)} />
                </>
              )}
            </g>
          )
        })}
      </svg>
    </div>
  )
}
