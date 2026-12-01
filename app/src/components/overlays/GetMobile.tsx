// Get Grok Bot for mobile (account menu > Get Grok Bot for mobile; fixtures/states/oracle-get-mobile.json):
// a 320 x 471 dialog centred over the scrim (Grok Bot 1.3.0; 1.2.3: 401), the app's mark, a code to
// scan in a white frame, three lines, two pills. The oracle's code and its mark are its own art (O2):
// the mark is not drawn, the body's top padding keeps its place (mobile.css).
// BarkBot is a web app, so the live page (`address`: its own origin) draws a QR code of that address
// (qr.ts), which a phone's camera opens, and Copy link copies it. A gate scene gives no address and
// keeps the plain white frame, its lines and Open App Store, as captured.
import {useMemo, useState} from 'react'
import {Icon} from '../Composer'
import {qr} from './qr'

// One path of the dark runs, row by row, one unit a module.
const runs = (m: boolean[][]) =>
  m
    .flatMap((row, y) => {
      const out: string[] = []
      for (let x = 0; x < row.length; x++) {
        if (!row[x]) continue
        let len = 1
        while (row[x + len]) len++
        out.push(`M${x} ${y}h${len}v1h-${len}z`)
        x += len - 1
      }
      return out
    })
    .join('')

const local = (address: string) => {
  try {
    return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(address).hostname)
  } catch {
    return false
  }
}

export function GetMobile({onClose, address}: {onClose?: () => void; address?: string}) {
  const code = useMemo(() => (address ? qr(address) : null), [address])
  const [copied, setCopied] = useState<string | null>(null)
  const copy = () => {
    if (!address) return
    // No clipboard (a plain-http address that is not this computer's) is a failed copy, said as one.
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(address))
      .then(
        () => setCopied('Copied'),
        () => setCopied('Could not copy the link'),
      )
  }
  return (
    <>
      <div className="scrim" />
      <div role="dialog" tabIndex={-1} aria-modal="true" aria-label="Grok Bot on your phone" className="mobile">
        <button aria-label="Close dialog" className="mobile-close" onClick={onClose}>
          <span>
            <Icon d="M4 4l8 8M12 4l-8 8" />
          </span>
        </button>
        {address ? (
          <div className="mobile-body">
            <div className="mobile-code" role="img" aria-label={`QR code that opens BarkBot at ${address}`}>
              {code && (
                <svg data-modules={code.length} viewBox={`-2 -2 ${code.length + 4} ${code.length + 4}`} shapeRendering="crispEdges" aria-hidden="true">
                  <path d={runs(code)} fill="rgb(0 0 0)" />
                </svg>
              )}
            </div>
            <h2>Grok Bot on your phone</h2>
            <p>Scan with your camera to open BarkBot</p>
            <span className="mobile-note" role="status">
              {copied ?? (local(address) ? 'This address only works on this computer' : 'Works on iPhone and Android')}
            </span>
          </div>
        ) : (
          <div className="mobile-body">
            <div className="mobile-code" role="img" aria-label="QR code that opens Grok Bot in your phone's app store" />
            <h2>Grok Bot on your phone</h2>
            <p>Scan with your camera to get the app</p>
            {/* The stand-in face runs 3 pt wide on these 27 letters at 0.12px. */}
            <span className="mobile-note" style={{letterSpacing: '0.009px'}}>
              Works on iPhone and Android
            </span>
          </div>
        )}
        <div className="mobile-foot">
          <button className="mobile-pill" onClick={address ? copy : undefined}>
            <span>{address ? 'Copy link' : 'Open App Store'}</span>
          </button>
          <button className="mobile-pill primary" onClick={onClose}>
            <span>Done</span>
          </button>
        </div>
      </div>
    </>
  )
}
