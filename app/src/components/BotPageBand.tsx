// The top of the bot's own page (BotPage.tsx): a drawing of our own in the bot's colour, behind its picture, Share and X
// (bandHills.ts has it in numbers). Nothing in it is said, pressed or moved. No words lie on it; Share and X have a ground of
// their own. `picture`: the bot's own place, which hangs at its own part of the page (bandHills.ts). With forced colours it is
// not drawn (bot-page.css).
import type {CSSProperties} from 'react'
import {MARK} from './mark'
import {HEIGHT, REACH, hang, line, slope, top, type Picture} from './bandHills'

const mixed = (part: string, colour = 'tone') => ({stopColor: `color-mix(in srgb, var(--${colour}) var(--${part}), var(--bg))`}) as CSSProperties
const light = (strength: string | number, colour = 'moon') => ({stopColor: `var(--${colour})`, stopOpacity: strength}) as CSSProperties
const all = {x: -REACH, width: 2 * REACH, height: HEIGHT}
const own = (name: string) => `bot-page-${name}`
const paint = (name: string) => `url(#${own(name)})`
const LIT = [1, 2, 3]   // the nearest hill lies in the dark

// `tone`: amber (the Labrador in its own colour, and a bot in Amber, the same) or yellow. `--amber` is for the drawing's tones only
// (bot-page.css, light.css): the page itself has no colour of the bot's while none is picked.
export function BotPageBand({picture, tone}: {picture: Picture; tone?: 'amber' | 'yellow'}) {
  const {name, moon, ridges} = picture
  return (
    <div className="bot-page-band" aria-hidden="true" data-tone={tone} style={tone === 'amber' ? ({'--amber': MARK.colour} as CSSProperties) : undefined}>
      <svg data-picture={name} style={{left: hang(picture)}} viewBox={`${-REACH} 0 ${2 * REACH} ${HEIGHT}`} width={2 * REACH} height={HEIGHT} focusable="false">
        <defs>
          <linearGradient id={own('sky')} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={HEIGHT}>
            <stop offset="0" style={mixed('sky-1')} />
            <stop offset="0.32" style={mixed('sky-2')} />
            <stop offset="0.66" style={mixed('sky-3')} />
          </linearGradient>
          <radialGradient id={own('glow')} gradientUnits="userSpaceOnUse" cx={moon.x} cy={moon.y} r={moon.glow}>
            <stop offset="0" style={light('var(--glow-1)', 'halo')} />
            <stop offset="0.16" style={light('var(--glow-2)', 'halo')} />
            <stop offset="0.45" style={light('var(--glow-3)', 'halo')} />
            <stop offset="1" style={light(0, 'halo')} />
          </radialGradient>
          <radialGradient id={own('moon')} gradientUnits="userSpaceOnUse" cx={moon.x} cy={moon.y} r={moon.r}>
            <stop offset="0" style={light(1, 'sun')} />
            <stop offset={1 - 4.8 / moon.r} style={light(0.94, 'sun')} />
            <stop offset="1" style={light(0, 'sun')} />
          </radialGradient>
          {ridges.map((ridge, i) => (
            <linearGradient key={i} id={own(`hill-${i + 1}`)} gradientUnits="userSpaceOnUse" x1="0" y1={top(ridge)} x2="0" y2={HEIGHT}>
              <stop offset="0" style={mixed(`hill-${i + 1}`, i ? 'land' : 'tone')} />
              <stop offset="1" style={mixed(`foot-${i + 1}`, i ? 'land' : 'tone')} />
            </linearGradient>
          ))}
          {LIT.map((hill) => {
            const {y, r, flat} = slope(moon, hill - 1)
            return (
              <radialGradient key={hill} id={own(`slope-${hill}`)} gradientUnits="userSpaceOnUse" cx={moon.x} cy={y} r={r} gradientTransform={`translate(0 ${y * (1 - flat)}) scale(1 ${flat})`}>
                <stop offset="0" style={light(`var(--slope-${hill})`)} />
                <stop offset="0.4" style={light(`calc(var(--slope-${hill}) * 0.36)`)} />
                <stop offset="1" style={light(0)} />
              </radialGradient>
            )
          })}
          {LIT.map((hill) => (
            <linearGradient key={hill} id={own(`edge-${hill}`)} gradientUnits="userSpaceOnUse" x1={moon.x - 380} y1="0" x2={moon.x + 400} y2="0">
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
        <circle cx={moon.x} cy={moon.y} r={moon.r} fill={paint('moon')} />
        {ridges.map((ridge, i) => {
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
